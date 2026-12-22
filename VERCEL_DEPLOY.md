# Deploying CreaseHQ to Vercel

This project is pre-configured to deploy **both the React/Vite frontend and the Express API** directly to Vercel using `vercel.json` and `/api/index.js`.

## 1. Push to GitHub (or use Vercel CLI)
- Push this repository to GitHub/GitLab/Bitbucket and import it into Vercel, **or**
- Run `npx vercel --prod` directly from the project folder.

Vercel automatically runs `npm run build` (`vite build && npm run build:api`), outputs the frontend from `dist/`, and deploys the Express backend at `/api/*` via `/api/index.js`.

## 2. Configure PostgreSQL Database
Vercel cannot connect directly to an internal AI Studio Cloud SQL socket, so point Vercel to an accessible PostgreSQL database (such as **Neon**, **Supabase**, **Vercel Postgres**, or a public **Cloud SQL** instance).

1. Copy your PostgreSQL connection string (`postgresql://...`).
2. In **Vercel → Project → Settings → Environment Variables**, add:
   - `DATABASE_URL` = your PostgreSQL connection string (SSL is enabled automatically for cloud hosts).
3. Push the 20-table schema once to your target database:
   ```bash
   DATABASE_URL="your_connection_string" npm run db:push
   ```

*(Alternatively, you can set `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, and `SQL_SSL=true`.)*

## 3. Authorize Your Vercel Domain in Firebase Auth
Because CreaseHQ uses Google Sign-In via Firebase Auth:
1. Open **Firebase Console → Authentication → Settings → Authorized domains**.
2. Add your deployed Vercel domain (e.g. `your-app.vercel.app` and any custom domain).

*(Optional: If you want to switch to your own Firebase project instead of `firebase-applet-config.json`, add `VITE_FIREBASE_*` and `FIREBASE_PROJECT_ID` in Vercel Environment Variables.)*

## 4. Deploy / Redeploy
Trigger a deploy in Vercel (or run `npx vercel --prod`).

- Verify API health: `https://your-app.vercel.app/api/health` → `{ "ok": true }`
- Sign in with Google on the app to automatically initialize your 10 IPL franchises and Season 1 workspace.
