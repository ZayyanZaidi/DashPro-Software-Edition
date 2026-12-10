# DashPro: Software Edition

**DashPro: Software Edition** is an owner-gated, zero-database **ERN (Express + React + Node)** personal software engineering workbench built for software engineering students and working engineers. It pairs high-leverage daily engineering tools powered by **browser-side Python (Pyodide WebAssembly)** with a minimalist monochrome **ASCII canvas** where cursor movement smoothly illuminates only foreground picture characters from silver-grey to pure white, with crisp glitch transitions between views and scenes.

---

## Key Modules & Features

1. **Private Owner Login & Custom Credentials**
   - Protected by server-verified authentication with **zero credentials or signing secrets in client code**.
   - Supports locked environment variables (`DASHPRO_OWNER_USERNAME`, `DASHPRO_OWNER_PASSWORD`) or a **one-time custom handle + password claim** directly on first unlock, plus credential rotation and instant workspace locking.
   - Sessions live strictly in browser memory and are verified via HMAC-signed `Authorization: Bearer` tokens on protected Express routes with per-IP brute-force rate limiting.
2. **Proof Ledger** *(Entries · JD Scanner · Export)*
   - Log technical accomplishments from coursework, internships, personal builds, or open-source work.
   - Browser-side Python audits entries into quantified **XYZ resume bullets**, flags weak passive verbs, scans pasted job descriptions for skill gaps, and exports Overleaf-ready **LaTeX (`\resumeItem`)** or **Markdown**.
3. **Server Test Lab** *(Pytest Runner · Express HTTP Probes · Playwright E2E · CI Config)*
   - **Pytest Runner**: Write and execute Python `test_*` suites directly in browser Pyodide WebAssembly with `pytest.raises`, `pytest.approx`, stdout capture, per-test timing, tracebacks, and `.py` export.
   - **Express HTTP Probes**: Run live authenticated HTTP probes against `/api/health`, `/api/auth/session`, `/api/export/resume`, `/api/vault/validate` (plus an automated `401` unauthenticated gate test) and generate `pytest` + `httpx` scripts.
   - **Playwright E2E**: Execute live browser DOM and overflow smoke tests and export complete **Playwright TypeScript** (`dashpro.spec.ts`) or **`pytest-playwright` Python** (`test_dashpro_e2e.py`) suites.
   - **CI Config**: Ready-to-download `.github/workflows/ci-test.yml`, `playwright.config.ts`, and `pytest.ini`.
4. **Tasks & Logs** *(Study & Work Deadlines · Overall Logs · Alerts & Load)*
   - **Study & Work Task Deadlines**: Create, inline-edit, delete, snooze (+2h), and complete Study (`Assignment`, `Lab`, `Exam`, `Reading`) and Work (`Feature`, `Review`, `Deliverable`, `Admin`) deadlines with due timestamps, hour estimates, live reminder alerts (`Overdue`, `Due Soon`, `Scheduled`, `Snoozed`, `Resolved`), and Python overload collision detection.
   - **Overall Logs**: Starts completely clean with zero default entries. Create, edit, delete, snooze, and resolve logs spanning `Study`, `Work`, and `General` scopes with optional reminder timestamps and live alert filtering.
   - **Alerts & Load**: Unified urgency feed across both task deadlines and overall logs plus a 7-day Study vs. Work focus budget monitor.
5. **Atmosphere & User Guide** *(Scenes & Upload · Python Engine · Vault & Security)*
   - Curated monochrome ASCII scenes (default: **Lunar Ridge**), custom local image upload, live editable Pyodide ASCII engine, JSON Vault backup/restore, and an interactive **User Guide** button available on every page.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, Lucide Icons
- **Server (ERN without MongoDB)**: Express 4 + Node.js (`server.ts`) enforcing owner authentication (`scrypt` + HMAC Bearer tokens + rate limiting), resume export, and vault validation
- **Client Python Engine**: Pyodide v0.27.5 (WebAssembly Python 3) with zero-wait native TypeScript mirrors
- **Persistence**: Local-first browser `localStorage` + portable JSON Vault export/import (zero database hosting required)
- **Layout Containment**: Viewport-bounded responsive layouts with global `overflow-x: clip`, `min-w-0` flex/grid discipline, and automated Playwright horizontal-overflow checks

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. (Recommended) Configure your fixed owner login in .env
# DASHPRO_OWNER_USERNAME="your_handle"
# DASHPRO_OWNER_PASSWORD="a-long-private-passphrase"

# 3. Start Express + Vite dev server on http://localhost:3000
npm run dev

# 4. Type-check and build production bundle
npm run lint
npm run build
```

If you do not set `DASHPRO_OWNER_USERNAME` and `DASHPRO_OWNER_PASSWORD`, opening the app prompts you once to claim your custom owner login handle and password in server memory (and you can rotate them anytime under **Atmosphere → Vault & Security**).

---

## Deployment Notes

For private, server-enforced owner authentication (`GET /api/auth/*`, `/api/export/resume`, `/api/vault/validate`), deploy the Node/Express server (`npm run build` followed by `NODE_ENV=production PORT=3000 npm start`) and set `DASHPRO_OWNER_USERNAME`, `DASHPRO_OWNER_PASSWORD`, and `DASHPRO_SESSION_SECRET` in your host's environment secrets.

See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for GitHub + production server / Vercel deployment instructions and [`CONTEXT.md`](./CONTEXT.md) for architecture and security details.

---

## Keyboard Shortcuts

- `G` — Trigger a monochrome glitch pulse across the ASCII canvas
- `H` — Toggle between the open ASCII Stage and the active tool workspace
- `Esc` — Close open modals (Quick Log or User Guide) or return to the open Stage
