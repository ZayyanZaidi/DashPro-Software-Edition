# DEPLOYMENT.md — GitHub, Node/Express & Vercel Deployment Guide

Follow this checklist to publish **DashPro: Software Edition** from GitHub with full server-verified owner login and zero database setup.

---

## 1. Pre-Flight Verification (Local)

Run a clean type-check and production build before pushing:

```bash
npm install
npm run lint
npm run build
```

Verify that `dist/index.html` and `dist/src/assets/images/` exist after `npm run build`.

---

## 2. Configure Private Owner Secrets

Because **DashPro: Software Edition** enforces server-verified authentication (`server.ts`) without exposing credentials in browser DevTools, configure server-only environment variables on your host (never prefix them with `VITE_`):

- `DASHPRO_OWNER_USERNAME` — your private login handle
- `DASHPRO_OWNER_PASSWORD` — strong passphrase (recommended 10+ chars)
- `DASHPRO_SESSION_SECRET` — random 32+ char hex secret for signing in-memory session tokens

> **Important**: If `DASHPRO_OWNER_USERNAME` / `DASHPRO_OWNER_PASSWORD` are not pre-set, the first visitor can claim the workspace once per server boot via **Private Owner Setup**. Always set environment secrets before hosting on a public URL so only you can sign in.

---

## 3. Push Repository to GitHub

```bash
git init
git add .
git commit -m "Release DashPro: Software Edition"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

Make sure `.gitignore` excludes `node_modules/`, `dist/`, and local `.env` files.

---

## 4. Deploy on Vercel or Node/Express

### Option A: Vercel (Frontend + Serverless `/api/*` Auth)

The repository includes `/api/[...path].ts`, which mounts the Express auth and API routes (`/api/auth/*`, `/api/health`, `/api/export/resume`, `/api/vault/validate`) as a Vercel Serverless Function alongside the Vite frontend (`vercel.json`):

1. Add `DASHPRO_OWNER_USERNAME`, `DASHPRO_OWNER_PASSWORD`, and `DASHPRO_SESSION_SECRET` (32+ random characters) under **Project Settings → Environment Variables**.
2. Push to GitHub and click **Deploy** on Vercel (`npm install`, `npm run build`, output `dist`).

*(Setting all three environment variables is essential on Vercel so owner credentials and token verification remain consistent across serverless cold starts.)*

### Option B: Self-Hosting with Node / Express

Run the built SPA alongside the Express server (`server.ts`) on Railway, Render, Fly.io, or Cloud Run:

```bash
npm run build
NODE_ENV=production PORT=3000 npm start
```

Set `DASHPRO_OWNER_USERNAME`, `DASHPRO_OWNER_PASSWORD`, and `DASHPRO_SESSION_SECRET` in your provider's secret manager.

---

## 5. Production Smoke-Test Checklist

Once deployed, open your URL and verify:

- [ ] Browser tab displays **DashPro: Software Edition**.
- [ ] **Owner Login** blocks access cleanly until you sign in with your server credentials (and rejects unauthenticated `/api/auth/session` calls with `401`).
- [ ] After unlock, **Lunar Ridge** monochrome ASCII renders behind the Stage and illuminates picture characters from grey to white on hover.
- [ ] Every page (**Stage**, **Proof Ledger**, **Server Test Lab**, **Tasks & Logs**, **Atmosphere**) opens its tailored **User Guide** modal.
- [ ] **Tasks & Logs → Overall Logs** starts completely empty (`0` default logs) and creates, edits, snoozes, resolves, and deletes logs cleanly.
- [ ] **Server Test Lab → Pytest Runner** and **Express HTTP Probes** (including `401` auth gate probe) pass cleanly.
- [ ] **Server Test Lab → Playwright E2E** live smoke check passes (`scrollWidth <= innerWidth` zero horizontal overflow).
- [ ] **Lock Workspace** invalidates your server session immediately and returns to the Owner Login gate.
