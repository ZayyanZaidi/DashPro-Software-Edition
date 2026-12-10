# CONTEXT.md — DashPro: Software Edition

This file provides concise architectural and design context for maintaining, extending, or collaborating on **DashPro: Software Edition**.

---

## Product Purpose

**DashPro: Software Edition** is a private, owner-gated, zero-database personal workbench tailored for a software engineering student transitioning into professional SWE roles. It targets four domain-specific workflows:
1. Converting daily technical wins into quantified career proof (**Proof Ledger**).
2. Running browser-side `pytest` suites, authenticated Express `/api/*` HTTP endpoint probes, and Playwright E2E smoke checks & spec generation (**Server Test Lab**).
3. Tracking **Study & Work Task Deadlines** and **Overall Logs** with dynamic CRUD, live reminder/alert statuses, and Python workload collision detection (**Tasks & Logs**).
4. Curating monochrome interactive ASCII atmospheres powered by editable browser-side Python plus owner credential management (**Atmosphere**).

---

## Aesthetic, Layout & Overflow Contract

- **Palette**: Minimalist monochrome — pure black (`#000000`), bone white (`#EAE7E1`), stark white (`#FFFFFF`), and brushed silver (`#A1A1AA`) with translucent rounded glass surfaces (`rounded-3xl`, `backdrop-blur-xl`, `border-white/10`).
- **Typography**: `Bricolage Grotesque` (display headings), `Plus Jakarta Sans` (UI copy), `IBM Plex Mono` (ASCII canvas, test logs, code editors, tabular metrics).
- **Strict Overflow Containment**:
  - Global `box-sizing: border-box` and `max-width: 100%; overflow-x: clip` enforced on `html`, `body`, and `#root` (`src/index.css`).
  - All primary view containers, grid items, flex rows, and cards use `min-w-0`, `max-w-full`, `overflow-hidden`, `break-words`, and `truncate` where appropriate; code blocks (`<pre>`) and tab strips scroll safely inside their own bounds (`overflow-x-auto`) without widening the viewport.
  - Hover dock flyouts (`HoverToolDock.tsx`), `OwnerAuthGate.tsx`, `UserGuideModal.tsx`, and `QuickLogModal.tsx` clamp cleanly to viewport bounds (`max-w-[calc(100vw-6rem)]`, `max-h-[90vh] overflow-y-auto`).
  - Built-in Playwright E2E smoke checks directly assert `document.documentElement.scrollWidth <= window.innerWidth` at runtime.
- **ASCII Canvas Behavior (`src/components/AsciiBackdrop.tsx`)**:
  - Samples curated monochrome photography (default: **Lunar Ridge**) or user-uploaded local images onto an offscreen canvas.
  - Enforces a strict luminance picture mask (`< 0.085` maps to empty space `' '`).
  - **Mouse reactivity occurs exclusively on visible picture characters**: hovered picture characters smoothly interpolate from muted grey (`rgb(104..158)`) to pure white (`rgb(255, 255, 255)`) with zero coordinate displacement, zero glyph scrambling, and zero illumination of pure black negative space.
  - **Glitch transitions** execute strictly on login unlock, view/sub-page switches, scene changes, or explicit trigger (`G`).
- **Navigation & User Guide**:
  - Floating left **Icon Hover Dock** (`src/components/HoverToolDock.tsx`) opens sub-page flyout menus smoothly on hover plus one-click triggers for **Glitch (`G`)**, **Page User Guide**, and **Lock Workspace**.
  - Every page (**Stage**, **Proof Ledger**, **Server Test Lab**, **Tasks & Logs**, **Atmosphere**) exposes a **User Guide** button opening `UserGuideModal.tsx` tailored to the active page with interactive tab switching across all five guides.
  - Top bar preserves the 3-zone layout: brand name (`DashPro: Software Edition`), top-level links, and the single primary action (`Quick Log`).

---

## Module Breakdown

### 0. Owner Login Gate & Lazy Shell (`src/components/OwnerAuthGate.tsx`, `src/components/WorkspaceShell.tsx`)
- Renders strictly over the live ASCII backdrop until the server verifies owner identity.
- Supports two owner modes controlled entirely by `server.ts`:
  - **Environment Secret Mode (`env`)**: Uses server-side `DASHPRO_OWNER_USERNAME` and `DASHPRO_OWNER_PASSWORD` (or `DASHPRO_OWNER_PASSWORD_HASH`) env vars.
  - **One-Time Custom Claim Mode (`setup_required` → `claimed`)**: If env secrets are unset, the owner claims a custom handle + password (min 10 characters) on first open; `/api/auth/setup` hashes with per-owner random 16-byte salt + `scrypt` in server memory and rejects subsequent claim attempts with `409 Conflict`.
- `WorkspaceShell.tsx` is code-split via `React.lazy()` and does not mount or load the local vault until `OwnerAuthGate` verifies `GET /api/auth/session`.

### 1. Proof Ledger (`src/components/ProofLedgerView.tsx`)
- **Entries**: Searchable, filterable technical wins audited by Python into XYZ resume bullets with weak-verb and metric checks.
- **JD Scanner**: Compares pasted job descriptions against logged stack keywords and recommends matching proofs.
- **Export**: Bundles entries into Overleaf-ready LaTeX (`\resumeItem`) or Markdown via authenticated `POST /api/export/resume`.

### 2. Server Test Lab (`src/components/DevLabView.tsx`)
- **Pytest Runner**: Executes Python `test_*` functions directly inside browser Pyodide WebAssembly (`pyEngine.runPytestSuite`) with `pytest.raises`, `pytest.approx`, `pytest.fail`, stdout capture, per-test timing, tracebacks, 3 ready-made presets, and `.py` export.
- **Express HTTP Probes**: Sends live same-origin authenticated `fetch` probes against running Express `/api/*` routes (`/api/health`, `/api/auth/session`, `/api/export/resume`, `/api/vault/validate`), plus an explicit unauthenticated rejection probe verifying `401` on `/api/auth/session`.
- **Playwright E2E**: Runs live in-browser DOM & layout smoke assertions and generates copyable/downloadable **Playwright TypeScript** (`dashpro.spec.ts`) and **Python `pytest-playwright`** (`test_dashpro_e2e.py`) suites.
- **CI Config**: Provides copy/downloadable `.github/workflows/ci-test.yml`, `playwright.config.ts`, and `pytest.ini`.

### 3. Tasks & Logs (`src/components/TasksLogsView.tsx`)
- **Study & Work Deadlines**: Full dynamic CRUD (create, inline edit, delete, snooze +2h, toggle complete) for both **Study** (`Assignment`, `Lab`, `Exam`, `Reading`) and **Work** (`Feature`, `Review`, `Deliverable`, `Admin`) task deadlines with due timestamps, hour estimates, search, track/status filters, and live 30-second evaluated alert statuses (`Overdue`, `Due Soon`, `Scheduled`, `Snoozed`, `Resolved`).
- **Overall Logs**: Starts **completely empty** (`overallLogs: []` — zero pre-populated default logs) and supports full dynamic CRUD across `Study`, `Work`, and `General` scopes with categories (`Progress`, `Blocker`, `Decision`, `Follow-up`, `Note`), optional reminder timestamps, search, and live alert filtering.
- **Alerts & Load**: Unified urgency feed merging all active **Overdue** and **Due Soon** items across Task Deadlines and Overall Logs alongside the Python 7-day Study/Work workload breakdown, daily focus budget slider, and 72h / 7d overload collision warnings.

### 4. Atmosphere & Security (`src/components/AtmosphereView.tsx`)
- **Scenes & Upload**: Built-in monochrome gallery + drag-and-drop local image upload, cell size / hover radius / visibility sliders, ASCII text copy, and PNG snapshot export.
- **Python Engine**: Live editable Pyodide scripts controlling LUT contrast/gamma, glitch profiles, and procedural fields.
- **Vault & Security**: One-click JSON Vault backup/restore (authenticated `/api/vault/validate`), **Lock Workspace** (`POST /api/auth/logout`), and custom owner handle/password rotation (`POST /api/auth/credentials` when in `claimed` mode).

---

## Architecture & Runtime

- **Stack**: ERN (Express + React + Node) without MongoDB.
- **Browser-Side Python (`src/lib/pyodideEngine.ts`)**:
  - Loads Pyodide v0.27.5 lazily from jsDelivr CDN so first paint is instantaneous.
  - Exposes `runPytestSuite(code)` and `computeTaskWorkload(tasks, capacityHours)` plus deterministic TypeScript mirrors (`compute_lut`, `glitch_row_profile`, `procedural_field`, `forge_xyz_bullet`, `analyze_jd_gap`, `compute_task_workload`).
- **Persistence (`src/lib/storage.ts`)**:
  - User records (`proofs`, `taskDeadlines`, `overallLogs`, `dailyCapacityHours`, `atmosphere`) persist in `localStorage` under `dashpro_software_edition_vault_v1` (schema `version: 5`, migrating legacy seeded log entries cleanly to empty `[]`).
  - Uploaded custom images stay strictly in browser memory via `URL.createObjectURL`.
- **Express API (`server.ts`)**:
  - `GET /api/health` — runtime summary
  - `GET /api/auth/status` — returns auth configuration mode (`env`, `claimed`, or `setup_required`) without exposing secrets
  - `POST /api/auth/setup` — one-time custom owner claim (409 locked once configured)
  - `POST /api/auth/login` — verifies owner credentials with constant-time comparison + IP lockout rate limiting, returning a 2h HMAC-signed Bearer token
  - `GET /api/auth/session` *(auth required)* — confirms active Bearer token & revocation epoch
  - `POST /api/auth/logout` *(auth required)* — revokes active token `jti` and increments `sessionEpoch`
  - `POST /api/auth/credentials` *(auth required, `claimed` mode)* — rotates owner handle & password after verifying current password
  - `POST /api/export/resume` *(auth required)* — validates and formats Overleaf LaTeX / Markdown exports
  - `POST /api/vault/validate` *(auth required)* — schema check reporting counts across `proofs`, `taskDeadlines`, and `overallLogs`

---

## Security Boundaries

- **No Client-Side Credentials or Bypass**: Usernames, password hashes, and HMAC signing secrets live strictly in server memory / `process.env` — zero credentials exist in `src/*` or `VITE_*` variables.
- **In-Memory Session Only**: The signed `Authorization: Bearer` token is held exclusively in React state memory (never stored in `localStorage`, `sessionStorage`, or non-HttpOnly cookies) and is cleared on page reload or explicit Lock.
- **Brute-Force Protection**: Repeated failed login attempts trigger a 15-minute per-IP lockout (`HTTP 429` + `Retry-After`) after 5 failures, with `crypto.scryptSync` + `crypto.timingSafeEqual` verification.
- **Zero Server Code Execution**: All `pytest` suites and Python visual scripts run strictly inside sandboxed browser WebAssembly (Pyodide), never on Node/Express.
- **SSRF & Input Validation**: `isSafeRelativeApiPath()` restricts server probes to relative `/api/*` paths; client image uploads check MIME type and `<= 8 MB`; Express enforces a `256kb` JSON cap and escapes LaTeX control characters.
