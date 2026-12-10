import { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, Play, Plus, Trash2 } from 'lucide-react';
import { pyEngine } from '../lib/pyodideEngine';
import type { PyodideStatus, PytestSuiteResult } from '../lib/pyodideEngine';
import type { DevLabSubPage } from '../lib/types';

interface DevLabViewProps {
  subPage: DevLabSubPage;
  onChangeSubPage: (sub: DevLabSubPage) => void;
  pyodideStatus: PyodideStatus;
  authToken: string;
  onOpenGuide: () => void;
}

const PYTEST_PRESETS: { id: string; label: string; code: string }[] = [
  {
    id: 'api_contract',
    label: 'API Contract & Validation',
    code: `# DashPro: Software Edition — Pytest Server Contract Suite
# Runs directly in Pyodide Python 3 (supports pytest.raises & pytest.approx)

def escape_latex(text: str) -> str:
    for ch in ["&", "%", "$", "#", "_", "{", "}"]:
        text = text.replace(ch, f"\\\\{ch}")
    return text

def validate_vault_payload(payload: dict) -> dict:
    if not isinstance(payload, dict):
        raise ValueError("Vault payload must be an object")
    if "proofs" not in payload or not isinstance(payload["proofs"], list):
        raise ValueError("Missing proofs list")
    return {"valid": True, "count": len(payload["proofs"])}

def test_latex_escapes_special_chars():
    raw = "Cut p95 latency by 45% & saved $120_monthly"
    escaped = escape_latex(raw)
    assert "\\%" in escaped
    assert "\\&" in escaped
    assert "\\$" in escaped
    assert "\\_" in escaped

def test_vault_validation_accepts_valid_schema():
    res = validate_vault_payload({"proofs": [{"project": "Cache Lab"}]})
    assert res["valid"] is True
    assert res["count"] == 1

def test_vault_validation_rejects_bad_input():
    with pytest.raises(ValueError):
        validate_vault_payload({"proofs": "not-a-list"})

def test_latency_budget_approx():
    samples = [14.2, 18.8, 21.0, 26.0]
    mean_ms = sum(samples) / len(samples)
    assert mean_ms == pytest.approx(20.0, rel=1e-3)
`,
  },
  {
    id: 'rate_limiter',
    label: 'Rate Limiter & Auth Edge Cases',
    code: `# Token-bucket rate limiter unit tests

class TokenBucket:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.tokens = capacity

    def allow(self, cost: int = 1) -> bool:
        if cost <= 0:
            raise ValueError("Cost must be positive")
        if self.tokens >= cost:
            self.tokens -= cost
            return True
        return False

def test_allows_within_capacity():
    bucket = TokenBucket(3)
    assert bucket.allow() is True
    assert bucket.allow(2) is True
    assert bucket.allow() is False

def test_rejects_non_positive_cost():
    bucket = TokenBucket(2)
    with pytest.raises(ValueError):
        bucket.allow(0)
`,
  },
  {
    id: 'failing_demo',
    label: 'Assertion Diff Demo',
    code: `# Demonstrates structured failure traceback reporting

def normalize_slug(name: str) -> str:
    return name.strip().lower().replace(" ", "-")

def test_slug_basic():
    assert normalize_slug("DashPro Software") == "dashpro-software"

def test_slug_collapses_double_spaces():
    # Intentionally failing example to inspect pytest traceback
    assert normalize_slug("DashPro   Edition") == "dashpro-edition"
`,
  },
];

interface ServerProbeCase {
  id: string;
  name: string;
  method: 'GET' | 'POST';
  path: string;
  body: string;
  expectedStatus: number;
  maxLatencyMs: number;
  assertKey: string;
  assertEquals: string;
  sendAuth?: boolean;
}

interface ServerProbeResult {
  id: string;
  name: string;
  passed: boolean;
  status: number;
  latencyMs: number;
  detail: string;
  preview: string;
}

const DEFAULT_SERVER_PROBES: ServerProbeCase[] = [
  {
    id: 'probe-health',
    name: 'Health endpoint returns zero-DB ERN status',
    method: 'GET',
    path: '/api/health',
    body: '',
    expectedStatus: 200,
    maxLatencyMs: 500,
    assertKey: 'ok',
    assertEquals: 'true',
  },
  {
    id: 'probe-export-ok',
    name: 'Resume LaTeX export escapes valid proof payload',
    method: 'POST',
    path: '/api/export/resume',
    body: JSON.stringify(
      {
        format: 'latex',
        items: [{ project: 'Cache Lab', action: 'Cut p95 by 50%', metric: '19ms', stack: ['Node'] }],
      },
      null,
      2
    ),
    expectedStatus: 200,
    maxLatencyMs: 600,
    assertKey: 'format',
    assertEquals: 'latex',
  },
  {
    id: 'probe-export-reject',
    name: 'Resume export rejects empty payload with 400',
    method: 'POST',
    path: '/api/export/resume',
    body: JSON.stringify({ format: 'latex', items: [] }),
    expectedStatus: 400,
    maxLatencyMs: 500,
    assertKey: 'error',
    assertEquals: '',
  },
  {
    id: 'probe-vault',
    name: 'Vault validator accepts structured backup JSON',
    method: 'POST',
    path: '/api/vault/validate',
    body: JSON.stringify({ proofs: [], taskDeadlines: [], overallLogs: [] }),
    expectedStatus: 200,
    maxLatencyMs: 500,
    assertKey: 'valid',
    assertEquals: 'true',
    sendAuth: true,
  },
  {
    id: 'probe-unauth-gate',
    name: 'Unauthenticated /api/auth/session request blocked (401)',
    method: 'GET',
    path: '/api/auth/session',
    body: '',
    expectedStatus: 401,
    maxLatencyMs: 500,
    assertKey: 'authenticated',
    assertEquals: 'false',
    sendAuth: false,
  },
];

interface PlaywrightCheckSpec {
  id: string;
  title: string;
  kind: 'title' | 'no_overflow' | 'canvas' | 'header' | 'api_health' | 'vault_storage';
  enabled: boolean;
}

interface PlaywrightRunItem {
  id: string;
  title: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

const DEFAULT_PW_CHECKS: PlaywrightCheckSpec[] = [
  { id: 'pw-1', title: 'Tab title matches DashPro: Software Edition', kind: 'title', enabled: true },
  { id: 'pw-2', title: 'Zero horizontal document overflow', kind: 'no_overflow', enabled: true },
  { id: 'pw-3', title: 'ASCII canvas renders full viewport dimensions', kind: 'canvas', enabled: true },
  { id: 'pw-4', title: 'Top bar landmarks & Quick Log control visible', kind: 'header', enabled: true },
  { id: 'pw-5', title: 'Express /api/health returns HTTP 200', kind: 'api_health', enabled: true },
  { id: 'pw-6', title: 'LocalStorage Vault persists cleanly', kind: 'vault_storage', enabled: true },
];

function isSafeRelativeApiPath(pathStr: string): boolean {
  const trimmed = pathStr.trim();
  return /^\/api\/[a-zA-Z0-9/_-]*$/.test(trimmed) && !trimmed.includes('..');
}

export default function DevLabView({
  subPage,
  onChangeSubPage,
  pyodideStatus,
  authToken,
  onOpenGuide,
}: DevLabViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sub-page 1: Pytest runner
  const [pytestCode, setPytestCode] = useState(PYTEST_PRESETS[0].code);
  const [pytestResult, setPytestResult] = useState<PytestSuiteResult | null>(null);
  const [pytestBusy, setPytestBusy] = useState(false);

  // Sub-page 2: Live Server Probe
  const [probes, setProbes] = useState<ServerProbeCase[]>(DEFAULT_SERVER_PROBES);
  const [probeResults, setProbeResults] = useState<ServerProbeResult[]>([]);
  const [probeBusy, setProbeBusy] = useState(false);
  const [newProbeName, setNewProbeName] = useState('');
  const [newProbeMethod, setNewProbeMethod] = useState<'GET' | 'POST'>('GET');
  const [newProbePath, setNewProbePath] = useState('/api/health');
  const [newProbeStatus, setNewProbeStatus] = useState('200');
  const [probeFormErr, setProbeFormErr] = useState<string | null>(null);

  // Sub-page 3: Playwright E2E
  const [pwChecks, setPwChecks] = useState<PlaywrightCheckSpec[]>(DEFAULT_PW_CHECKS);
  const [pwResults, setPwResults] = useState<PlaywrightRunItem[]>([]);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwLang, setPwLang] = useState<'ts' | 'py'>('ts');
  const [pwBaseUrl, setPwBaseUrl] = useState('http://localhost:3000');

  // Sub-page 4: CI Config tab
  const [ciTab, setCiTab] = useState<'gh' | 'pw_cfg' | 'pytest_ini'>('gh');

  const copyVal = (key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1400);
    });
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunPytest = async () => {
    setPytestBusy(true);
    const res = await pyEngine.runPytestSuite(pytestCode);
    setPytestResult(res);
    setPytestBusy(false);
  };

  const handleAddProbe = (e: React.FormEvent) => {
    e.preventDefault();
    setProbeFormErr(null);
    if (!newProbeName.trim()) {
      setProbeFormErr('Enter a test name.');
      return;
    }
    if (!isSafeRelativeApiPath(newProbePath)) {
      setProbeFormErr('Only relative same-origin /api/* paths are allowed.');
      return;
    }
    setProbes((prev) => [
      ...prev,
      {
        id: `probe-${Date.now()}`,
        name: newProbeName.trim(),
        method: newProbeMethod,
        path: newProbePath.trim(),
        body: newProbeMethod === 'POST' ? '{}' : '',
        expectedStatus: Number(newProbeStatus) || 200,
        maxLatencyMs: 600,
        assertKey: '',
        assertEquals: '',
      },
    ]);
    setNewProbeName('');
  };

  const handleRunServerProbes = async () => {
    setProbeBusy(true);
    const results: ServerProbeResult[] = [];
    for (const p of probes) {
      if (!isSafeRelativeApiPath(p.path)) {
        results.push({
          id: p.id,
          name: p.name,
          passed: false,
          status: 0,
          latencyMs: 0,
          detail: 'Blocked: path must start with /api/',
          preview: '',
        });
        continue;
      }
      const t0 = performance.now();
      try {
        const headers: Record<string, string> = {};
        if (p.method === 'POST') headers['Content-Type'] = 'application/json';
        if (p.sendAuth !== false && authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }
        const resp = await fetch(p.path, {
          method: p.method,
          headers: Object.keys(headers).length > 0 ? headers : undefined,
          body: p.method === 'POST' ? p.body || '{}' : undefined,
        });
        const latencyMs = Number((performance.now() - t0).toFixed(1));
        const text = await resp.text();
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
        const statusOk = resp.status === p.expectedStatus;
        const speedOk = latencyMs <= p.maxLatencyMs;
        let keyOk = true;
        let keyMsg = '';
        if (p.assertKey) {
          const val = parsed ? parsed[p.assertKey] : undefined;
          if (p.assertEquals) {
            keyOk = String(val) === p.assertEquals;
            if (!keyOk) keyMsg = `Expected ${p.assertKey}=${p.assertEquals}, got ${String(val)}`;
          } else {
            keyOk = val !== undefined;
            if (!keyOk) keyMsg = `Missing key "${p.assertKey}"`;
          }
        }
        const passed = statusOk && speedOk && keyOk;
        const detail = passed
          ? `HTTP ${resp.status} in ${latencyMs}ms`
          : !statusOk
          ? `Expected HTTP ${p.expectedStatus}, got ${resp.status}`
          : !speedOk
          ? `Latency ${latencyMs}ms > ${p.maxLatencyMs}ms`
          : keyMsg;
        results.push({
          id: p.id,
          name: p.name,
          passed,
          status: resp.status,
          latencyMs,
          detail,
          preview: text.slice(0, 180),
        });
      } catch (err) {
        results.push({
          id: p.id,
          name: p.name,
          passed: false,
          status: 0,
          latencyMs: Number((performance.now() - t0).toFixed(1)),
          detail: err instanceof Error ? err.message : 'Network error',
          preview: '',
        });
      }
    }
    setProbeResults(results);
    setProbeBusy(false);
  };

  const generatedPytestHttpCode = useMemo(() => {
    const blocks = probes.map((p, idx) => {
      const fnName = `test_server_${idx + 1}_${p.path.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
      const reqLine =
        p.method === 'POST'
          ? `    resp = httpx.post(f"{BASE_URL}${p.path}", json=${p.body.trim() || '{}'}, timeout=5.0)`
          : `    resp = httpx.get(f"{BASE_URL}${p.path}", timeout=5.0)`;
      const keyAssert = p.assertKey
        ? p.assertEquals
          ? `\n    assert str(resp.json().get("${p.assertKey}")).lower() == "${p.assertEquals.toLowerCase()}"`
          : `\n    assert "${p.assertKey}" in resp.json()`
        : '';
      return `def ${fnName}():\n${reqLine}\n    assert resp.status_code == ${p.expectedStatus}${keyAssert}`;
    });
    return `import os\nimport httpx\n\nBASE_URL = os.getenv("TEST_BASE_URL", "http://localhost:3000")\n\n${blocks.join(
      '\n\n'
    )}\n`;
  }, [probes]);

  const handleRunPlaywrightLive = async () => {
    setPwBusy(true);
    const out: PlaywrightRunItem[] = [];
    for (const check of pwChecks.filter((c) => c.enabled)) {
      const t0 = performance.now();
      let passed = false;
      let detail = '';
      if (check.kind === 'title') {
        passed = document.title === 'DashPro: Software Edition';
        detail = `document.title = "${document.title}"`;
      } else if (check.kind === 'no_overflow') {
        const sw = document.documentElement.scrollWidth;
        const iw = window.innerWidth;
        passed = sw <= iw + 1;
        detail = `scrollWidth=${sw}px <= innerWidth=${iw}px`;
      } else if (check.kind === 'canvas') {
        const canvas = document.querySelector('canvas');
        const rect = canvas?.getBoundingClientRect();
        passed = Boolean(rect && rect.width >= window.innerWidth - 2 && rect.height >= window.innerHeight - 2);
        detail = rect ? `${Math.round(rect.width)}x${Math.round(rect.height)}px` : 'Canvas missing';
      } else if (check.kind === 'header') {
        const header = document.querySelector('header');
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent?.includes('Quick Log')
        );
        passed = Boolean(header && btn);
        detail = passed ? 'Header & Quick Log rendered' : 'Missing header landmark';
      } else if (check.kind === 'api_health') {
        try {
          const r = await fetch('/api/health');
          passed = r.ok;
          detail = `GET /api/health -> HTTP ${r.status}`;
        } catch {
          passed = false;
          detail = 'Express server unreachable';
        }
      } else if (check.kind === 'vault_storage') {
        const raw = window.localStorage.getItem('dashpro_software_edition_vault_v1');
        passed = Boolean(raw && raw.startsWith('{'));
        detail = passed ? `${raw!.length} bytes in localStorage` : 'Vault key not found';
      }
      out.push({
        id: check.id,
        title: check.title,
        passed,
        durationMs: Number((performance.now() - t0).toFixed(1)),
        detail,
      });
    }
    setPwResults(out);
    setPwBusy(false);
  };

  const generatedPlaywrightCode = useMemo(() => {
    const enabled = pwChecks.filter((c) => c.enabled);
    const safeUrl = pwBaseUrl.trim() || 'http://localhost:3000';
    if (pwLang === 'ts') {
      const tests = enabled.map((c) => {
        if (c.kind === 'title') {
          return `test('${c.title}', async ({ page }) => {\n  await page.goto(BASE_URL);\n  await expect(page).toHaveTitle('DashPro: Software Edition');\n});`;
        }
        if (c.kind === 'no_overflow') {
          return `test('${c.title}', async ({ page }) => {\n  await page.goto(BASE_URL);\n  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);\n  expect(overflow).toBe(false);\n});`;
        }
        if (c.kind === 'canvas') {
          return `test('${c.title}', async ({ page }) => {\n  await page.goto(BASE_URL);\n  await expect(page.locator('canvas')).toBeVisible();\n});`;
        }
        if (c.kind === 'header') {
          return `test('${c.title}', async ({ page }) => {\n  await page.goto(BASE_URL);\n  await expect(page.getByRole('button', { name: 'Quick Log' })).toBeVisible();\n});`;
        }
        if (c.kind === 'api_health') {
          return `test('${c.title}', async ({ request }) => {\n  const res = await request.get(\`\${BASE_URL}/api/health\`);\n  expect(res.status()).toBe(200);\n  expect((await res.json()).ok).toBe(true);\n});`;
        }
        return `test('${c.title}', async ({ page }) => {\n  await page.goto(BASE_URL);\n  const hasVault = await page.evaluate(() => Boolean(localStorage.getItem('dashpro_software_edition_vault_v1')));\n  expect(hasVault).toBe(true);\n});`;
      });
      return `import { test, expect } from '@playwright/test';\n\nconst BASE_URL = process.env.BASE_URL || '${safeUrl}';\n\n${tests.join(
        '\n\n'
      )}\n`;
    }

    const pyTests = enabled.map((c, i) => {
      const fn = `test_e2e_${i + 1}_${c.kind}`;
      if (c.kind === 'title') {
        return `def ${fn}(page: Page):\n    page.goto(BASE_URL)\n    expect(page).to_have_title("DashPro: Software Edition")`;
      }
      if (c.kind === 'no_overflow') {
        return `def ${fn}(page: Page):\n    page.goto(BASE_URL)\n    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")`;
      }
      if (c.kind === 'canvas') {
        return `def ${fn}(page: Page):\n    page.goto(BASE_URL)\n    expect(page.locator("canvas")).to_be_visible()`;
      }
      if (c.kind === 'header') {
        return `def ${fn}(page: Page):\n    page.goto(BASE_URL)\n    expect(page.get_by_role("button", name="Quick Log")).to_be_visible()`;
      }
      if (c.kind === 'api_health') {
        return `def ${fn}(playwright):\n    ctx = playwright.request.new_context(base_url=BASE_URL)\n    res = ctx.get("/api/health")\n    assert res.status == 200\n    assert res.json()["ok"] is True`;
      }
      return `def ${fn}(page: Page):\n    page.goto(BASE_URL)\n    assert page.evaluate("Boolean(localStorage.getItem('dashpro_software_edition_vault_v1'))")`;
    });
    return `import os\nfrom playwright.sync_api import Page, expect\n\nBASE_URL = os.getenv("BASE_URL", "${safeUrl}")\n\n${pyTests.join(
      '\n\n'
    )}\n`;
  }, [pwChecks, pwLang, pwBaseUrl]);

  const ciSnippets: Record<'gh' | 'pw_cfg' | 'pytest_ini', { filename: string; content: string }> = {
    gh: {
      filename: 'ci-test.yml',
      content: `name: DashPro Server & E2E Tests
on: [push, pull_request]

jobs:
  pytest-and-playwright:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: npm ci && npm run build
      - run: pip install pytest httpx pytest-playwright && playwright install chromium
      - name: Start ERN server & run suites
        run: |
          NODE_ENV=production PORT=3000 npm start &
          npx wait-on http://localhost:3000/api/health
          pytest -v --base-url http://localhost:3000
`,
    },
    pw_cfg: {
      filename: 'playwright.config.ts',
      content: `import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000/api/health',
    reuseExistingServer: !process.env.CI,
  },
});
`,
    },
    pytest_ini: {
      filename: 'pytest.ini',
      content: `[pytest]
testpaths = tests
python_files = test_*.py
addopts = -v --tb=short
markers =
    server: Express server HTTP contract tests
    e2e: Playwright browser integration tests
`,
    },
  };

  return (
    <div className="max-w-5xl w-full mx-auto space-y-6 min-w-0">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[#EAE7E1] truncate">
            Server Test Lab
          </h1>
          <div className="mt-1 text-xs text-[#A1A1AA] font-mono truncate">
            Pytest · Express HTTP Probes · Playwright E2E
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          <div className="flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-xl border border-white/10 p-1 max-w-full overflow-x-auto">
            {(
              [
                ['pytest', 'Pytest'],
                ['server', 'Server Probes'],
                ['playwright', 'Playwright E2E'],
                ['ci', 'CI Config'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeSubPage(id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subPage === id
                    ? 'bg-[#FFFFFF] text-black'
                    : 'text-[#A1A1AA] hover:text-[#FFFFFF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs text-[#A1A1AA] hover:text-[#FFFFFF] bg-black/60 border border-white/10 hover:border-white/30 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            User Guide
          </button>
        </div>
      </header>

      {/* Sub-Page 1: Pytest Runner (Live Browser Pyodide) */}
      {subPage === 'pytest' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0 overflow-hidden">
          <div className="lg:col-span-7 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 min-w-0">
                {PYTEST_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPytestCode(p.code)}
                    className="px-3 py-1 rounded-full text-xs bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 whitespace-nowrap cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadFile('test_server.py', pytestCode)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 text-[#EAE7E1] hover:bg-white/15 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  .py
                </button>
                <button
                  type="button"
                  onClick={handleRunPytest}
                  disabled={pytestBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {pytestBusy ? 'Running...' : 'Run Pytest'}
                </button>
              </div>
            </div>

            <textarea
              value={pytestCode}
              onChange={(e) => setPytestCode(e.target.value)}
              rows={16}
              spellCheck={false}
              aria-label="Pytest test suite code"
              className="w-full max-w-full rounded-2xl bg-white/5 border border-white/10 p-4 text-xs font-mono text-[#EAE7E1] leading-relaxed focus:outline-none focus:border-white/40"
            />
          </div>

          <div className="lg:col-span-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA]">
              <span className="truncate">Pytest Report</span>
              <span className="font-mono tabular-nums shrink-0">
                {pytestResult
                  ? `${pytestResult.passed} passed · ${pytestResult.failed} failed · ${pytestResult.totalMs}ms`
                  : pyodideStatus === 'ready'
                  ? 'Pyodide ready'
                  : 'Loading Pyodide...'}
              </span>
            </div>

            <div className="rounded-2xl bg-black/65 border border-white/10 divide-y divide-white/10 max-h-[380px] overflow-y-auto overflow-x-hidden">
              {!pytestResult ? (
                <div className="p-6 text-xs text-[#A1A1AA] text-center">
                  Click <strong className="text-[#EAE7E1]">Run Pytest</strong> to discover and execute all{' '}
                  <code className="text-[#EAE7E1]">test_*</code> functions in Pyodide.
                </div>
              ) : pytestResult.cases.length === 0 ? (
                <div className="p-6 text-xs text-[#A1A1AA] text-center">
                  No <code>def test_*()</code> functions collected.
                </div>
              ) : (
                pytestResult.cases.map((c) => (
                  <div key={c.name} className="p-3.5 space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono min-w-0">
                      <span className="text-[#EAE7E1] truncate">{c.name}</span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          c.status === 'passed' ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {c.status.toUpperCase()} · {c.durationMs}ms
                      </span>
                    </div>
                    {c.stdout && (
                      <pre className="text-[11px] font-mono text-[#A1A1AA] whitespace-pre-wrap break-words max-w-full">
                        {c.stdout}
                      </pre>
                    )}
                    {c.error && (
                      <pre className="rounded-xl bg-red-950/30 border border-red-900/50 p-2.5 text-[11px] font-mono text-red-300 whitespace-pre-wrap break-words overflow-x-auto max-w-full">
                        {c.error}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* Sub-Page 2: Live Express Server HTTP Probes */}
      {subPage === 'server' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-6 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#A1A1AA]">
              Live assertions against local Express <code className="text-[#EAE7E1]">/api/*</code> endpoints
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => copyVal('httpx', generatedPytestHttpCode)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 text-[#EAE7E1] hover:bg-white/15 whitespace-nowrap cursor-pointer"
              >
                {copiedKey === 'httpx' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'httpx' ? 'Copied' : 'Copy pytest httpx'}
              </button>
              <button
                type="button"
                onClick={handleRunServerProbes}
                disabled={probeBusy}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {probeBusy ? 'Probing...' : 'Run Server Suite'}
              </button>
            </div>
          </div>

          <form onSubmit={handleAddProbe} className="grid grid-cols-1 sm:grid-cols-12 gap-2 min-w-0">
            <input
              type="text"
              value={newProbeName}
              onChange={(e) => setNewProbeName(e.target.value)}
              placeholder="Probe description..."
              className="sm:col-span-5 min-w-0 rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
            />
            <select
              value={newProbeMethod}
              onChange={(e) => setNewProbeMethod(e.target.value as 'GET' | 'POST')}
              className="sm:col-span-2 min-w-0 rounded-full bg-white/5 border border-white/10 px-3 py-2 text-xs font-mono text-[#EAE7E1]"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
            </select>
            <input
              type="text"
              value={newProbePath}
              onChange={(e) => setNewProbePath(e.target.value)}
              placeholder="/api/health"
              className="sm:col-span-3 min-w-0 rounded-full bg-white/5 border border-white/10 px-3.5 py-2 text-xs font-mono text-[#EAE7E1]"
            />
            <div className="sm:col-span-2 flex gap-1.5 min-w-0">
              <input
                type="number"
                value={newProbeStatus}
                onChange={(e) => setNewProbeStatus(e.target.value)}
                aria-label="Expected status"
                className="w-16 min-w-0 rounded-full bg-white/5 border border-white/10 px-2.5 py-2 text-xs font-mono tabular-nums text-[#EAE7E1]"
              />
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center rounded-full bg-white/15 text-[#FFFFFF] hover:bg-white/25 text-xs px-2 cursor-pointer"
                aria-label="Add probe"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          {probeFormErr && <div className="text-xs text-red-300">{probeFormErr}</div>}

          <div className="divide-y divide-white/10">
            {probes.map((p) => {
              const res = probeResults.find((r) => r.id === p.id);
              return (
                <div key={p.id} className="py-3.5 space-y-1.5 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-sm text-[#EAE7E1] truncate">{p.name}</div>
                      <div className="text-xs font-mono text-[#A1A1AA] truncate">
                        {p.method} {p.path} · expect HTTP {p.expectedStatus}
                        {p.assertKey ? ` · key "${p.assertKey}"` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {res && (
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            res.passed ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          {res.passed ? 'PASS' : 'FAIL'} · {res.detail}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setProbes((prev) => prev.filter((item) => item.id !== p.id))}
                        aria-label={`Remove ${p.name}`}
                        className="p-1 text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {res?.preview && (
                    <pre className="rounded-xl bg-black/60 border border-white/10 px-3 py-2 text-[11px] font-mono text-[#A1A1AA] overflow-x-auto max-w-full">
                      {res.preview}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Sub-Page 3: Playwright E2E Spec Builder & Live Smoke Runner */}
      {subPage === 'playwright' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0 overflow-hidden">
          <div className="lg:col-span-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#A1A1AA]">Live DOM & E2E Checks</span>
              <button
                type="button"
                onClick={handleRunPlaywrightLive}
                disabled={pwBusy}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {pwBusy ? 'Testing...' : 'Run Smoke E2E'}
              </button>
            </div>

            <div className="divide-y divide-white/10">
              {pwChecks.map((check) => {
                const res = pwResults.find((r) => r.id === check.id);
                return (
                  <label
                    key={check.id}
                    className="py-3 flex items-start gap-3 cursor-pointer min-w-0"
                  >
                    <input
                      type="checkbox"
                      checked={check.enabled}
                      onChange={() =>
                        setPwChecks((prev) =>
                          prev.map((c) => (c.id === check.id ? { ...c, enabled: !c.enabled } : c))
                        )
                      }
                      className="mt-1 accent-[#FFFFFF] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-[#EAE7E1] break-words">{check.title}</div>
                      {res && (
                        <div
                          className={`mt-0.5 text-[11px] font-mono break-words tabular-nums ${
                            res.passed ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          {res.passed ? 'PASS' : 'FAIL'} ({res.durationMs}ms) · {res.detail}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPwLang('ts')}
                  className={`px-3 py-1 rounded-full text-xs cursor-pointer ${
                    pwLang === 'ts' ? 'bg-white/15 text-[#FFFFFF] font-medium' : 'text-[#A1A1AA]'
                  }`}
                >
                  Playwright TS
                </button>
                <button
                  type="button"
                  onClick={() => setPwLang('py')}
                  className={`px-3 py-1 rounded-full text-xs cursor-pointer ${
                    pwLang === 'py' ? 'bg-white/15 text-[#FFFFFF] font-medium' : 'text-[#A1A1AA]'
                  }`}
                >
                  pytest-playwright
                </button>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="text"
                  value={pwBaseUrl}
                  onChange={(e) => setPwBaseUrl(e.target.value)}
                  aria-label="Playwright base URL"
                  className="w-40 min-w-0 rounded-full bg-white/5 border border-white/10 px-3 py-1 text-xs font-mono text-[#EAE7E1]"
                />
                <button
                  type="button"
                  onClick={() => copyVal('pw', generatedPlaywrightCode)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs bg-white/5 text-[#EAE7E1] hover:bg-white/15 whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'pw' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'pw' ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      pwLang === 'ts' ? 'dashpro.spec.ts' : 'test_dashpro_e2e.py',
                      generatedPlaywrightCode
                    )
                  }
                  className="p-1.5 rounded-full bg-white/5 text-[#EAE7E1] hover:bg-white/15 cursor-pointer"
                  aria-label="Download Playwright spec"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <pre className="rounded-2xl bg-black/65 border border-white/10 p-4 text-xs font-mono text-[#EAE7E1] overflow-x-auto max-h-[380px] leading-relaxed max-w-full">
              {generatedPlaywrightCode}
            </pre>
          </div>
        </section>
      )}

      {/* Sub-Page 4: CI Config Export */}
      {subPage === 'ci' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-4 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['gh', 'GitHub Actions'],
                  ['pw_cfg', 'playwright.config.ts'],
                  ['pytest_ini', 'pytest.ini'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCiTab(id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs cursor-pointer whitespace-nowrap ${
                    ciTab === id
                      ? 'bg-[#FFFFFF] text-black font-medium'
                      : 'bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyVal('ci', ciSnippets[ciTab].content)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 text-[#EAE7E1] hover:bg-white/15 whitespace-nowrap cursor-pointer"
              >
                {copiedKey === 'ci' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'ci' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadFile(ciSnippets[ciTab].filename, ciSnippets[ciTab].content)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 text-[#EAE7E1] hover:bg-white/15 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <pre className="rounded-2xl bg-black/65 border border-white/10 p-4 text-xs font-mono text-[#EAE7E1] overflow-x-auto max-w-full leading-relaxed">
            {ciSnippets[ciTab].content}
          </pre>
        </section>
      )}
    </div>
  );
}
