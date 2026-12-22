import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function loadFallbackProjectId(): string | undefined {
  if (process.env['FIREBASE_PROJECT_ID']) {
    return process.env['FIREBASE_PROJECT_ID'];
  }
  if (process.env['VITE_FIREBASE_PROJECT_ID']) {
    return process.env['VITE_FIREBASE_PROJECT_ID'];
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      return parsed.projectId;
    }
  } catch (err) {
    console.warn('Could not read firebase-applet-config.json:', err);
  }
  return undefined;
}

function initAdminApp() {
  if (getApps().length > 0) return getApp();

  const rawServiceAccount = process.env['FIREBASE_SERVICE_ACCOUNT_KEY'];
  if (rawServiceAccount) {
    try {
      const sa = JSON.parse(rawServiceAccount) as ServiceAccount;
      return initializeApp({
        credential: cert(sa),
        projectId: sa.projectId ?? loadFallbackProjectId(),
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON:', err);
    }
  }

  const projectId = loadFallbackProjectId();
  return initializeApp(projectId ? { projectId } : {});
}

export const adminAuth = getAuth(initAdminApp());
