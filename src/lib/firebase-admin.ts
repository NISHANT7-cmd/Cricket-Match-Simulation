import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface DecodedFirebaseUser {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
  auth_time?: number;
  [key: string]: unknown;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiryMs = 0;

function getExpectedProjectId(): string {
  const fromEnv =
    process.env['FIREBASE_PROJECT_ID']?.trim() ||
    process.env['VITE_FIREBASE_PROJECT_ID']?.trim();
  if (fromEnv) return fromEnv;

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId?.trim()) return parsed.projectId.trim();
    }
  } catch (err) {
    console.warn('Could not read firebase-applet-config.json:', err);
  }
  throw new Error('FIREBASE_PROJECT_ID is not configured.');
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiryMs) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google Firebase public keys (${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = certs;
  cachedCertsExpiryMs = now + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

function decodeJsonSegment<T>(segment: string): T {
  return JSON.parse(base64UrlToBuffer(segment).toString('utf8')) as T;
}

/**
 * Verifies a Firebase Auth ID token using Google's official x509 public certs
 * and Node's built-in crypto module (zero external dependencies, Vercel-safe).
 */
export async function verifyFirebaseIdToken(token: string): Promise<DecodedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format.');
  }

  const [headerSeg, payloadSeg, sigSeg] = parts as [string, string, string];
  const header = decodeJsonSegment<{ alg?: string; kid?: string }>(headerSeg);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid JWT header algorithm or missing kid.');
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown Firebase signing key ID.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerSeg}.${payloadSeg}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, base64UrlToBuffer(sigSeg));
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = decodeJsonSegment<Record<string, unknown>>(payloadSeg);
  const projectId = getExpectedProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewSec = 10;

  const exp = typeof payload['exp'] === 'number' ? payload['exp'] : 0;
  const iat = typeof payload['iat'] === 'number' ? payload['iat'] : 0;
  const authTime = typeof payload['auth_time'] === 'number' ? payload['auth_time'] : 0;
  const aud = typeof payload['aud'] === 'string' ? payload['aud'] : '';
  const iss = typeof payload['iss'] === 'string' ? payload['iss'] : '';
  const sub = typeof payload['sub'] === 'string' ? payload['sub'] : '';

  if (exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (iat > nowSec + clockSkewSec) {
    throw new Error('Firebase ID token issued-at time is in the future.');
  }
  if (authTime && authTime > nowSec + clockSkewSec) {
    throw new Error('Firebase auth_time is in the future.');
  }
  if (aud !== projectId) {
    throw new Error(`Firebase token audience mismatch (expected ${projectId}, got ${aud}).`);
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase token issuer mismatch.');
  }
  if (!sub || sub.length > 128) {
    throw new Error('Firebase token missing valid subject (uid).');
  }

  return {
    ...payload,
    uid: sub,
    sub,
    aud,
    iss,
    exp,
    iat,
    auth_time: authTime || undefined,
    email: typeof payload['email'] === 'string' ? payload['email'] : undefined,
    name: typeof payload['name'] === 'string' ? payload['name'] : undefined,
    picture: typeof payload['picture'] === 'string' ? payload['picture'] : undefined,
  };
}

export const adminAuth = {
  verifyIdToken: verifyFirebaseIdToken,
};
