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
- `DASHPRO_OWNER_PASSWORD` — strong passphrase (recommended 12+ chars)
- `DASHPRO_SESSION_SECRET` — random 32+ char hex secret for signing in-memory session tokens (optional; auto-generated per boot if omitted)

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

## 4. Deploy with Express Backend (Recommended for Full Owner Auth)

Run the built SPA alongside the Express auth & API server (`server.ts`) on Railway, Render, Fly.io, Cloud Run, or a Node VPS:

```bash
npm run build
NODE_ENV=production PORT=3000 npm start
```

Set `DASHPRO_OWNER_USERNAME`, `DASHPRO_OWNER_PASSWORD`, and `DASHPRO_SESSION_SECRET` in your provider's secret manager.

### Static-Only Vercel Note

`vercel.json` builds the Vite frontend (`npm run build` → `dist`), which does not run the Express `server.ts` backend automatically. Since **Owner Login** strictly refuses to unlock without `/api/auth/status` and `/api/auth/session` verification, host the full Express app (via a Node deployment or serverless `/api` adapter) whenever you want the workspace accessible online.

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
