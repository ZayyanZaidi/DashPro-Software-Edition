import { DEFAULT_ASCII_PYTHON_CODE } from './storage';
import type {
  BulletAuditResult,
  JdGapResult,
  ProofEntry,
  TaskDeadlineItem,
} from './types';

export type PyodideStatus = 'loading' | 'ready' | 'fallback';

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    get: (name: string) => unknown;
    set: (name: string, value: unknown) => void;
  };
}

declare global {
  interface Window {
    loadPyodide?: (config: { indexURL: string }) => Promise<PyodideInstance>;
  }
}

export interface JsonAnalysisResult {
  formatted: string;
  tsInterface: string;
  pyDataclass: string;
  diffs: { path: string; kind: 'added' | 'removed' | 'changed'; left?: string; right?: string }[];
  error?: string;
}

export interface RegexExtractResult {
  matches: { line: number; full: string; groups: string[]; named: Record<string, string> }[];
  pythonSnippet: string;
  error?: string;
}

export interface TaskWorkloadAnalysis {
  studyHoursNext7: number;
  workHoursNext7: number;
  totalHoursNext7: number;
  requiredHoursPerDayNext7: number;
  collisions: {
    windowLabel: string;
    totalHours: number;
    availableHours: number;
    overloadHours: number;
    items: string[];
  }[];
}

export interface ReplRunResult {
  stdout: string;
  stderr: string;
  durationMs: number;
  engine: 'pyodide' | 'fallback';
}

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/';

const CORE_UTILITY_PYTHON = `
import json, math, re, io, sys, time
from datetime import date, datetime

WEAK_VERBS = {"helped", "worked", "assisted", "made", "did", "handled", "responsible", "tried", "used"}

SKILL_LEXICON = [
    "python", "typescript", "javascript", "react", "node.js", "node", "express",
    "next.js", "sql", "postgresql", "postgres", "mongodb", "redis", "docker",
    "kubernetes", "aws", "gcp", "ci/cd", "github actions", "graphql", "rest",
    "git", "linux", "c++", "java", "go", "rust", "microservices", "testing",
    "jest", "pytest", "algorithms", "data structures", "system design",
    "performance", "security", "vite", "tailwind", "html", "css", "websockets"
]

def forge_xyz_bullet(project: str, action: str, metric: str, stack_json: str) -> str:
    stack = json.loads(stack_json)
    clean_action = action.strip().rstrip(".")
    clean_metric = metric.strip().rstrip(".")
    words = re.findall(r"[a-zA-Z]+", clean_action.lower())
    weak_found = sorted(list({w for w in words[:4] if w in WEAK_VERBS}))
    has_metric = bool(re.search(r"\\d+|%|ms|s\\b|x\\b|kb|mb|gb", clean_metric.lower()))
    score = 52
    if has_metric:
        score += 28
    if len(stack) >= 2:
        score += 10
    if not weak_found and len(clean_action) >= 24:
        score += 10
    score = max(15, min(100, score - len(weak_found) * 14))

    stack_clause = f" using {', '.join(stack[:4])}" if stack else ""
    if clean_metric:
        bullet = f"{clean_action}, {clean_metric}{stack_clause}."
    else:
        bullet = f"{clean_action}{stack_clause}."
    if bullet:
        bullet = bullet[0].upper() + bullet[1:]

    tips = []
    if weak_found:
        tips.append(f"Replace weak opener ({', '.join(weak_found)}) with an ownership verb like Engineered, Architected, or Reduced.")
    if not has_metric:
        tips.append("Add a concrete number (latency, % speedup, users, or test coverage) to anchor impact.")
    if len(stack) == 0:
        tips.append("Tag 2-4 concrete technologies so JD matching can surface this entry.")
    if not tips:
        tips.append("Strong XYZ structure with clear technical ownership and measurable outcome.")

    return json.dumps({
        "xyzBullet": bullet,
        "score": score,
        "hasMetric": has_metric,
        "weakVerbs": weak_found,
        "tips": tips
    })

def analyze_jd_gap(jd_text: str, proofs_json: str) -> str:
    jd_lower = jd_text.lower()
    proofs = json.loads(proofs_json)
    jd_skills = [s for s in SKILL_LEXICON if re.search(r"(?<![a-z0-9])" + re.escape(s) + r"(?![a-z0-9])", jd_lower)]
    proof_corpus = {}
    all_proof_skills = set()
    for p in proofs:
        blob = f"{p.get('project','')} {p.get('action','')} {p.get('metric','')} {' '.join(p.get('stack',[]))}".lower()
        matched_here = [s for s in jd_skills if s in blob]
        proof_corpus[p["id"]] = len(matched_here)
        for s in matched_here:
            all_proof_skills.add(s)

    matched = sorted(list(all_proof_skills))
    missing = [s for s in jd_skills if s not in all_proof_skills]
    pct = int(round((len(matched) / len(jd_skills)) * 100)) if jd_skills else 0
    ranked_ids = [pid for pid, cnt in sorted(proof_corpus.items(), key=lambda kv: kv[1], reverse=True) if cnt > 0]
    return json.dumps({
        "matchPercent": pct,
        "matchedSkills": matched,
        "missingSkills": missing,
        "recommendedProofIds": ranked_ids[:4]
    })

def _ts_type(val, name="Root"):
    if val is None:
        return "null"
    if isinstance(val, bool):
        return "boolean"
    if isinstance(val, (int, float)):
        return "number"
    if isinstance(val, str):
        return "string"
    if isinstance(val, list):
        if not val:
            return "unknown[]"
        inner = _ts_type(val[0], name + "Item")
        return f"{inner}[]"
    if isinstance(val, dict):
        return name
    return "unknown"

def _py_type(val, name="Root"):
    if val is None:
        return "Optional[Any]"
    if isinstance(val, bool):
        return "bool"
    if isinstance(val, int):
        return "int"
    if isinstance(val, float):
        return "float"
    if isinstance(val, str):
        return "str"
    if isinstance(val, list):
        if not val:
            return "list[Any]"
        return f"list[{_py_type(val[0], name + 'Item')}]"
    if isinstance(val, dict):
        return name
    return "Any"

def _to_pascal(s: str) -> str:
    parts = re.split(r"[^a-zA-Z0-9]+", s)
    out = "".join(p[:1].upper() + p[1:] for p in parts if p)
    return out or "Record"

def _diff_json(a, b, path="$", diffs=None):
    if diffs is None:
        diffs = []
    if type(a) != type(b):
        diffs.append({"path": path, "kind": "changed", "left": json.dumps(a), "right": json.dumps(b)})
        return diffs
    if isinstance(a, dict):
        keys = sorted(set(a.keys()) | set(b.keys()))
        for k in keys:
            np = f"{path}.{k}"
            if k not in a:
                diffs.append({"path": np, "kind": "added", "right": json.dumps(b[k])})
            elif k not in b:
                diffs.append({"path": np, "kind": "removed", "left": json.dumps(a[k])})
            else:
                _diff_json(a[k], b[k], np, diffs)
    elif isinstance(a, list):
        m = max(len(a), len(b))
        for i in range(m):
            np = f"{path}[{i}]"
            if i >= len(a):
                diffs.append({"path": np, "kind": "added", "right": json.dumps(b[i])})
            elif i >= len(b):
                diffs.append({"path": np, "kind": "removed", "left": json.dumps(a[i])})
            else:
                _diff_json(a[i], b[i], np, diffs)
    elif a != b:
        diffs.append({"path": path, "kind": "changed", "left": json.dumps(a), "right": json.dumps(b)})
    return diffs

def analyze_json_payload(left_str: str, right_str: str, root_name: str = "ApiResponse") -> str:
    try:
        left = json.loads(left_str)
    except Exception as exc:
        return json.dumps({"formatted": "", "tsInterface": "", "pyDataclass": "", "diffs": [], "error": f"Primary JSON error: {exc}"})

    formatted = json.dumps(left, indent=2)
    ts_blocks = []
    py_blocks = []
    seen = set()

    def build_types(obj, name):
        if not isinstance(obj, dict) or name in seen:
            return
        seen.add(name)
        ts_lines = [f"export interface {name} {{"]
        py_lines = ["@dataclass", f"class {name}:"]
        if not obj:
            py_lines.append("    pass")
        for k, v in obj.items():
            sub_name = _to_pascal(k)
            if isinstance(v, dict):
                build_types(v, sub_name)
                ts_t = sub_name
                py_t = sub_name
            elif isinstance(v, list) and v and isinstance(v[0], dict):
                build_types(v[0], sub_name + "Item")
                ts_t = f"{sub_name}Item[]"
                py_t = f"list[{sub_name}Item]"
            else:
                ts_t = _ts_type(v, sub_name)
                py_t = _py_type(v, sub_name)
            safe_k = k if re.match(r"^[a-zA-Z_$][a-zA-Z0-9_$]*$", k) else json.dumps(k)
            safe_py_k = re.sub(r"[^a-zA-Z0-9_]", "_", k)
            ts_lines.append(f"  {safe_k}: {ts_t};")
            py_lines.append(f"    {safe_py_k}: {py_t}")
        ts_lines.append("}")
        ts_blocks.append("\\n".join(ts_lines))
        py_blocks.append("\\n".join(py_lines))

    sample = left[0] if isinstance(left, list) and left and isinstance(left[0], dict) else left
    if isinstance(sample, dict):
        build_types(sample, _to_pascal(root_name))
    else:
        ts_blocks.append(f"export type {_to_pascal(root_name)} = {_ts_type(left)};")
        py_blocks.append(f"{_to_pascal(root_name)} = {_py_type(left)}")

    diffs = []
    if right_str.strip():
        try:
            right = json.loads(right_str)
            diffs = _diff_json(left, right)
        except Exception as exc:
            return json.dumps({
                "formatted": formatted,
                "tsInterface": "\\n\\n".join(ts_blocks),
                "pyDataclass": "from dataclasses import dataclass\\nfrom typing import Any, Optional\\n\\n" + "\\n\\n".join(py_blocks),
                "diffs": [],
                "error": f"Comparison JSON error: {exc}"
            })

    return json.dumps({
        "formatted": formatted,
        "tsInterface": "\\n\\n".join(ts_blocks),
        "pyDataclass": "from dataclasses import dataclass\\nfrom typing import Any, Optional\\n\\n" + "\\n\\n".join(py_blocks),
        "diffs": diffs[:60]
    })

def run_regex_extract(pattern: str, text: str, flags_str: str = "m") -> str:
    if not pattern:
        return json.dumps({"matches": [], "pythonSnippet": ""})
    flags = 0
    if "i" in flags_str:
        flags |= re.IGNORECASE
    if "m" in flags_str:
        flags |= re.MULTILINE
    if "s" in flags_str:
        flags |= re.DOTALL
    try:
        rx = re.compile(pattern, flags)
    except re.error as exc:
        return json.dumps({"matches": [], "pythonSnippet": "", "error": str(exc)})

    matches = []
    for idx, line in enumerate(text.splitlines(), start=1):
        for m in rx.finditer(line):
            matches.append({
                "line": idx,
                "full": m.group(0),
                "groups": [g if g is not None else "" for g in m.groups()],
                "named": {k: (v if v is not None else "") for k, v in m.groupdict().items()}
            })
            if len(matches) >= 80:
                break
        if len(matches) >= 80:
            break

    flag_parts = []
    if "i" in flags_str:
        flag_parts.append("re.IGNORECASE")
    if "m" in flags_str:
        flag_parts.append("re.MULTILINE")
    if "s" in flags_str:
        flag_parts.append("re.DOTALL")
    flag_arg = f", {' | '.join(flag_parts)}" if flag_parts else ""
    snippet = f"import re\\n\\npattern = re.compile(r{json.dumps(pattern)}{flag_arg})\\nfor match in pattern.finditer(log_text):\\n    print(match.group(0), match.groupdict() or match.groups())"
    return json.dumps({"matches": matches, "pythonSnippet": snippet})

def compute_task_workload(tasks_json: str, capacity_hours: float) -> str:
    now = datetime.now()
    tasks = json.loads(tasks_json)
    active = [t for t in tasks if t.get("alertState") != "Resolved"]

    study_hours_7 = 0.0
    work_hours_7 = 0.0
    next3_hours = 0.0
    next7_hours = 0.0
    next3_items = []
    next7_items = []

    for t in active:
        raw_due = str(t.get("dueAt", "")).strip()
        delta_hours = 168.0
        if raw_due:
            try:
                due_dt = datetime.fromisoformat(raw_due)
                delta_hours = (due_dt - now).total_seconds() / 3600.0
            except Exception:
                delta_hours = 168.0
        hrs = max(0.0, float(t.get("estimatedHours", 1.0)))
        if delta_hours <= 72.0:
            next3_hours += hrs
            next3_items.append(t.get("title", "Task"))
        if delta_hours <= 168.0:
            next7_hours += hrs
            next7_items.append(t.get("title", "Task"))
            if t.get("track") == "Study":
                study_hours_7 += hrs
            else:
                work_hours_7 += hrs

    collisions = []
    cap3 = max(1.0, capacity_hours * 3.0)
    if next3_hours > cap3 * 0.85 and len(next3_items) >= 1:
        collisions.append({
            "windowLabel": "Next 72 Hours",
            "totalHours": round(next3_hours, 1),
            "availableHours": round(cap3, 1),
            "overloadHours": round(max(0.0, next3_hours - cap3), 1),
            "items": next3_items
        })
    cap7 = max(1.0, capacity_hours * 7.0)
    if next7_hours > cap7 * 0.85 and len(next7_items) >= 2:
        collisions.append({
            "windowLabel": "Next 7 Days",
            "totalHours": round(next7_hours, 1),
            "availableHours": round(cap7, 1),
            "overloadHours": round(max(0.0, next7_hours - cap7), 1),
            "items": next7_items
        })

    return json.dumps({
        "studyHoursNext7": round(study_hours_7, 1),
        "workHoursNext7": round(work_hours_7, 1),
        "totalHoursNext7": round(next7_hours, 1),
        "requiredHoursPerDayNext7": round(next7_hours / 7.0, 1),
        "collisions": collisions
    })

def run_user_repl(code: str) -> str:
    out_buf = io.StringIO()
    err_buf = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out_buf, err_buf
    t0 = time.perf_counter()
    try:
        ns = {"__name__": "__main__", "math": math, "json": json, "re": re, "time": time}
        exec(compile(code, "<dashpro_repl>", "exec"), ns, ns)
    except Exception:
        import traceback
        err_buf.write(traceback.format_exc())
    finally:
        sys.stdout, sys.stderr = old_out, old_err
    elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
    return json.dumps({
        "stdout": out_buf.getvalue(),
        "stderr": err_buf.getvalue(),
        "durationMs": elapsed,
        "engine": "pyodide"
    })

class _PytestRaisesCtx:
    def __init__(self, expected_exc):
        self.expected_exc = expected_exc
        self.value = None
    def __enter__(self):
        return self
    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type is None:
            raise AssertionError(f"DID NOT RAISE {self.expected_exc}")
        if issubclass(exc_type, self.expected_exc):
            self.value = exc_val
            return True
        return False

class _PytestShim:
    @staticmethod
    def raises(expected_exc):
        return _PytestRaisesCtx(expected_exc)
    @staticmethod
    def approx(expected, rel=1e-6, abs_tol=1e-12):
        class _Approx:
            def __eq__(self, other):
                return math.isclose(float(other), float(expected), rel_tol=rel, abs_tol=abs_tol)
            def __repr__(self):
                return f"approx({expected})"
        return _Approx()
    @staticmethod
    def fail(msg="pytest.fail() invoked"):
        raise AssertionError(msg)

def run_pytest_suite(code: str) -> str:
    import traceback
    suite_t0 = time.perf_counter()
    ns = {
        "__name__": "test_server",
        "pytest": _PytestShim(),
        "math": math,
        "json": json,
        "re": re,
        "time": time,
    }
    cases = []
    compile_err = ""
    try:
        exec(compile(code, "test_server.py", "exec"), ns, ns)
    except Exception:
        compile_err = traceback.format_exc()

    if compile_err:
        return json.dumps({
            "passed": 0,
            "failed": 1,
            "totalMs": round((time.perf_counter() - suite_t0) * 1000.0, 2),
            "engine": "pyodide",
            "cases": [{
                "name": "collection",
                "status": "error",
                "durationMs": 0,
                "stdout": "",
                "error": compile_err
            }]
        })

    test_fns = [(k, v) for k, v in ns.items() if k.startswith("test_") and callable(v)]
    passed = 0
    failed = 0
    for name, fn in test_fns:
        out_buf = io.StringIO()
        old_out = sys.stdout
        sys.stdout = out_buf
        t0 = time.perf_counter()
        err_text = ""
        status = "passed"
        try:
            fn()
            passed += 1
        except AssertionError:
            status = "failed"
            failed += 1
            err_text = traceback.format_exc()
        except Exception:
            status = "error"
            failed += 1
            err_text = traceback.format_exc()
        finally:
            sys.stdout = old_out
        cases.append({
            "name": name,
            "status": status,
            "durationMs": round((time.perf_counter() - t0) * 1000.0, 2),
            "stdout": out_buf.getvalue(),
            "error": err_text
        })

    return json.dumps({
        "passed": passed,
        "failed": failed,
        "totalMs": round((time.perf_counter() - suite_t0) * 1000.0, 2),
        "engine": "pyodide",
        "cases": cases
    })
`;

// Native TypeScript fallbacks so UI & Canvas work at 0ms while Pyodide boots
export function fallbackComputeLut(ramp: string, contrast = 1.25, gamma = 0.92): string[] {
  const chars = ramp.length >= 2 ? ramp : ' .:-=+*#%@';
  const n = chars.length - 1;
  const lut: string[] = new Array(256);
  for (let i = 0; i < 256; i++) {
    const norm = i / 255;
    if (norm < 0.08) {
      lut[i] = ' ';
      continue;
    }
    const shaped = (norm - 0.5) * contrast + 0.5;
    const clamped = Math.max(0, Math.min(1, shaped));
    const curved = Math.pow(clamped, gamma);
    const idx = Math.max(1, Math.min(n, Math.round(curved * n)));
    lut[i] = chars[idx];
  }
  return lut;
}

export function fallbackGlitchProfile(
  rows: number,
  progress: number,
  intensity = 0.75,
  seed = 1
): [number, number, number][] {
  const env = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
  const out: [number, number, number][] = new Array(rows);
  for (let r = 0; r < rows; r++) {
    const h = Math.sin(r * 12.9898 + seed * 78.233 + progress * 31.7) * 43758.5453;
    const frac = h - Math.floor(h);
    const tearChance = 0.26 * intensity * env;
    if (frac < tearChance) {
      const shift = Math.trunc(((frac / Math.max(tearChance, 1e-4)) - 0.5) * 22 * intensity * env);
      const corrupt = Math.min(1, 0.72 * intensity * env);
      const invert = frac < tearChance * 0.24 ? 1 : 0;
      out[r] = [shift, corrupt, invert];
    } else {
      out[r] = [0, 0.14 * intensity * env, 0];
    }
  }
  return out;
}

export function fallbackProceduralField(
  cols: number,
  rows: number,
  t: number,
  mode: string
): Float32Array {
  const grid = new Float32Array(cols * rows);
  const cx = cols * 0.5;
  const cy = rows * 0.5;
  for (let y = 0; y < rows; y++) {
    const ny = (y - cy) / Math.max(rows * 0.5, 1);
    for (let x = 0; x < cols; x++) {
      const nx = (x - cx) / Math.max(cols * 0.5, 1);
      const dist = Math.sqrt(nx * nx * 1.45 + ny * ny);
      let val: number;
      if (mode === 'proc_tunnel') {
        const ring = Math.sin(dist * 14 - t * 2.2);
        const angle = Math.atan2(ny, nx);
        const spoke = Math.cos(angle * 6 + t * 0.65);
        val = 0.5 + 0.34 * ring + 0.2 * spoke * Math.max(0, 1 - dist * 0.55);
      } else {
        const w1 = Math.sin(nx * 4.4 + t * 0.9) * Math.cos(ny * 3.8 - t * 0.6);
        const w2 = Math.sin((nx + ny) * 5.2 - t * 1.15);
        const w3 = Math.cos(dist * 8.5 - t * 1.4);
        val = 0.45 + 0.24 * w1 + 0.18 * w2 + 0.22 * w3;
      }
      grid[y * cols + x] = Math.max(0, Math.min(1, val));
    }
  }
  return grid;
}

const WEAK_VERBS = new Set([
  'helped',
  'worked',
  'assisted',
  'made',
  'did',
  'handled',
  'responsible',
  'tried',
  'used',
]);

const SKILL_LEXICON = [
  'python',
  'typescript',
  'javascript',
  'react',
  'node.js',
  'node',
  'express',
  'next.js',
  'sql',
  'postgresql',
  'postgres',
  'mongodb',
  'redis',
  'docker',
  'kubernetes',
  'aws',
  'gcp',
  'ci/cd',
  'github actions',
  'graphql',
  'rest',
  'git',
  'linux',
  'c++',
  'java',
  'go',
  'rust',
  'microservices',
  'testing',
  'jest',
  'pytest',
  'algorithms',
  'data structures',
  'system design',
  'performance',
  'security',
  'vite',
  'tailwind',
  'html',
  'css',
  'websockets',
];

function fallbackForgeBullet(
  _project: string,
  action: string,
  metric: string,
  stack: string[]
): BulletAuditResult {
  const cleanAction = action.trim().replace(/\.$/, '');
  const cleanMetric = metric.trim().replace(/\.$/, '');
  const words = (cleanAction.toLowerCase().match(/[a-z]+/g) || []).slice(0, 4);
  const weakVerbs = Array.from(new Set(words.filter((w) => WEAK_VERBS.has(w))));
  const hasMetric = /\d+|%|ms|\bs\b|\bx\b|kb|mb|gb/i.test(cleanMetric);
  let score = 52;
  if (hasMetric) score += 28;
  if (stack.length >= 2) score += 10;
  if (weakVerbs.length === 0 && cleanAction.length >= 24) score += 10;
  score = Math.max(15, Math.min(100, score - weakVerbs.length * 14));

  const stackClause = stack.length > 0 ? ` using ${stack.slice(0, 4).join(', ')}` : '';
  let bullet = cleanMetric
    ? `${cleanAction}, ${cleanMetric}${stackClause}.`
    : `${cleanAction}${stackClause}.`;
  if (bullet) bullet = bullet[0].toUpperCase() + bullet.slice(1);

  const tips: string[] = [];
  if (weakVerbs.length > 0) {
    tips.push(
      `Replace weak opener (${weakVerbs.join(', ')}) with an ownership verb like Engineered, Architected, or Reduced.`
    );
  }
  if (!hasMetric) {
    tips.push('Add a concrete number (latency, % speedup, users, or test coverage) to anchor impact.');
  }
  if (stack.length === 0) {
    tips.push('Tag 2–4 concrete technologies so JD matching can surface this entry.');
  }
  if (tips.length === 0) {
    tips.push('Strong XYZ structure with clear technical ownership and measurable outcome.');
  }

  return { xyzBullet: bullet, score, hasMetric, weakVerbs, tips };
}

function fallbackJdGap(jdText: string, proofs: ProofEntry[]): JdGapResult {
  const lower = jdText.toLowerCase();
  const jdSkills = SKILL_LEXICON.filter((s) => {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(lower);
  });
  const matchedSet = new Set<string>();
  const scores: { id: string; count: number }[] = [];
  for (const p of proofs) {
    const blob = `${p.project} ${p.action} ${p.metric} ${p.stack.join(' ')}`.toLowerCase();
    const hits = jdSkills.filter((s) => blob.includes(s));
    hits.forEach((h) => matchedSet.add(h));
    scores.push({ id: p.id, count: hits.length });
  }
  const matchedSkills = Array.from(matchedSet).sort();
  const missingSkills = jdSkills.filter((s) => !matchedSet.has(s));
  const matchPercent = jdSkills.length > 0 ? Math.round((matchedSkills.length / jdSkills.length) * 100) : 0;
  const recommendedProofIds = scores
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map((s) => s.id);
  return { matchPercent, matchedSkills, missingSkills, recommendedProofIds };
}

function fallbackTaskWorkload(
  tasks: TaskDeadlineItem[],
  capacityHours: number
): TaskWorkloadAnalysis {
  const nowMs = Date.now();
  const active = tasks.filter((t) => t.alertState !== 'Resolved');
  let studyHours7 = 0;
  let workHours7 = 0;
  let next3Hours = 0;
  let next7Hours = 0;
  const next3Items: string[] = [];
  const next7Items: string[] = [];

  for (const t of active) {
    const dueMs = Date.parse(t.dueAt);
    const deltaHours = Number.isNaN(dueMs) ? 168 : (dueMs - nowMs) / 3600000;
    const hrs = Math.max(0, t.estimatedHours || 0);
    if (deltaHours <= 72) {
      next3Hours += hrs;
      next3Items.push(t.title);
    }
    if (deltaHours <= 168) {
      next7Hours += hrs;
      next7Items.push(t.title);
      if (t.track === 'Study') studyHours7 += hrs;
      else workHours7 += hrs;
    }
  }

  const collisions: TaskWorkloadAnalysis['collisions'] = [];
  const cap3 = Math.max(1, capacityHours * 3);
  if (next3Hours > cap3 * 0.85 && next3Items.length >= 1) {
    collisions.push({
      windowLabel: 'Next 72 Hours',
      totalHours: Number(next3Hours.toFixed(1)),
      availableHours: Number(cap3.toFixed(1)),
      overloadHours: Number(Math.max(0, next3Hours - cap3).toFixed(1)),
      items: next3Items,
    });
  }
  const cap7 = Math.max(1, capacityHours * 7);
  if (next7Hours > cap7 * 0.85 && next7Items.length >= 2) {
    collisions.push({
      windowLabel: 'Next 7 Days',
      totalHours: Number(next7Hours.toFixed(1)),
      availableHours: Number(cap7.toFixed(1)),
      overloadHours: Number(Math.max(0, next7Hours - cap7).toFixed(1)),
      items: next7Items,
    });
  }

  return {
    studyHoursNext7: Number(studyHours7.toFixed(1)),
    workHoursNext7: Number(workHours7.toFixed(1)),
    totalHoursNext7: Number(next7Hours.toFixed(1)),
    requiredHoursPerDayNext7: Number((next7Hours / 7).toFixed(1)),
    collisions,
  };
}

class PyodideRuntimeManager {
  private pyodide: PyodideInstance | null = null;
  private status: PyodideStatus = 'loading';
  private initPromise: Promise<void> | null = null;
  private listeners = new Set<(status: PyodideStatus) => void>();
  private visualReady = false;

  getStatus(): PyodideStatus {
    return this.status;
  }

  subscribe(fn: (status: PyodideStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private setStatus(next: PyodideStatus) {
    this.status = next;
    this.listeners.forEach((fn) => fn(next));
  }

  async init(initialVisualCode = DEFAULT_ASCII_PYTHON_CODE): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      try {
        if (!window.loadPyodide) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = `${PYODIDE_INDEX_URL}pyodide.js`;
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Failed to load Pyodide script'));
            document.head.appendChild(script);
          });
        }
        if (!window.loadPyodide) throw new Error('Pyodide loader unavailable');
        const py = await window.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
        await py.runPythonAsync(CORE_UTILITY_PYTHON);
        await py.runPythonAsync(initialVisualCode);
        this.pyodide = py;
        this.visualReady = true;
        this.setStatus('ready');
      } catch {
        this.setStatus('fallback');
      }
    })();
    return this.initPromise;
  }

  async compileVisualPython(code: string): Promise<{ ok: boolean; error?: string; durationMs: number }> {
    const t0 = performance.now();
    if (!this.pyodide) {
      return {
        ok: true,
        error:
          this.status === 'loading'
            ? 'Pyodide is still warming up in the background—your code will execute as soon as Python finishes loading.'
            : undefined,
        durationMs: Number((performance.now() - t0).toFixed(1)),
      };
    }
    try {
      await this.pyodide.runPythonAsync(code);
      // Smoke-test required entrypoints
      await this.pyodide.runPythonAsync('compute_lut(" .:#@", 1.2, 1.0)\nglitch_row_profile(8, 0.5, 0.8, 1)');
      this.visualReady = true;
      return { ok: true, durationMs: Number((performance.now() - t0).toFixed(1)) };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        durationMs: Number((performance.now() - t0).toFixed(1)),
      };
    }
  }

  async computeLut(ramp: string, contrast: number, gamma: number): Promise<string[]> {
    if (this.pyodide && this.visualReady) {
      try {
        this.pyodide.globals.set('_ern_ramp', ramp);
        this.pyodide.globals.set('_ern_contrast', contrast);
        this.pyodide.globals.set('_ern_gamma', gamma);
        const res = await this.pyodide.runPythonAsync(
          'json.dumps(compute_lut(_ern_ramp, float(_ern_contrast), float(_ern_gamma)))'
        );
        const parsed = JSON.parse(String(res)) as string[];
        if (Array.isArray(parsed) && parsed.length === 256) return parsed;
      } catch {
        // fall through to native mirror
      }
    }
    return fallbackComputeLut(ramp, contrast, gamma);
  }

  async computeGlitchProfile(
    rows: number,
    progress: number,
    intensity: number,
    seed: number
  ): Promise<[number, number, number][]> {
    if (this.pyodide && this.visualReady) {
      try {
        this.pyodide.globals.set('_ern_g_rows', rows);
        this.pyodide.globals.set('_ern_g_prog', progress);
        this.pyodide.globals.set('_ern_g_int', intensity);
        this.pyodide.globals.set('_ern_g_seed', seed);
        const res = await this.pyodide.runPythonAsync(
          'json.dumps(glitch_row_profile(int(_ern_g_rows), float(_ern_g_prog), float(_ern_g_int), int(_ern_g_seed)))'
        );
        const parsed = JSON.parse(String(res)) as [number, number, number][];
        if (Array.isArray(parsed) && parsed.length === rows) return parsed;
      } catch {
        // fallback
      }
    }
    return fallbackGlitchProfile(rows, progress, intensity, seed);
  }

  async computeProceduralField(
    cols: number,
    rows: number,
    t: number,
    mode: string
  ): Promise<Float32Array> {
    if (this.pyodide && this.visualReady) {
      try {
        this.pyodide.globals.set('_ern_p_cols', cols);
        this.pyodide.globals.set('_ern_p_rows', rows);
        this.pyodide.globals.set('_ern_p_t', t);
        this.pyodide.globals.set('_ern_p_mode', mode);
        const res = await this.pyodide.runPythonAsync(
          'json.dumps(procedural_field(int(_ern_p_cols), int(_ern_p_rows), float(_ern_p_t), str(_ern_p_mode)))'
        );
        const arr = JSON.parse(String(res)) as number[];
        if (Array.isArray(arr) && arr.length === cols * rows) {
          return Float32Array.from(arr);
        }
      } catch {
        // fallback
      }
    }
    return fallbackProceduralField(cols, rows, t, mode);
  }

  async forgeBullet(
    project: string,
    action: string,
    metric: string,
    stack: string[]
  ): Promise<BulletAuditResult> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_b_proj', project);
        this.pyodide.globals.set('_b_act', action);
        this.pyodide.globals.set('_b_met', metric);
        this.pyodide.globals.set('_b_stk', JSON.stringify(stack));
        const res = await this.pyodide.runPythonAsync(
          'forge_xyz_bullet(_b_proj, _b_act, _b_met, _b_stk)'
        );
        return JSON.parse(String(res)) as BulletAuditResult;
      } catch {
        // fallback
      }
    }
    return fallbackForgeBullet(project, action, metric, stack);
  }

  async analyzeJdGap(jdText: string, proofs: ProofEntry[]): Promise<JdGapResult> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_jd_txt', jdText);
        this.pyodide.globals.set('_jd_proofs', JSON.stringify(proofs));
        const res = await this.pyodide.runPythonAsync('analyze_jd_gap(_jd_txt, _jd_proofs)');
        return JSON.parse(String(res)) as JdGapResult;
      } catch {
        // fallback
      }
    }
    return fallbackJdGap(jdText, proofs);
  }

  async analyzeJson(leftStr: string, rightStr: string, rootName: string): Promise<JsonAnalysisResult> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_j_left', leftStr);
        this.pyodide.globals.set('_j_right', rightStr);
        this.pyodide.globals.set('_j_root', rootName || 'ApiResponse');
        const res = await this.pyodide.runPythonAsync('analyze_json_payload(_j_left, _j_right, _j_root)');
        return JSON.parse(String(res)) as JsonAnalysisResult;
      } catch {
        // fallback below
      }
    }
    try {
      const parsed = JSON.parse(leftStr);
      const formatted = JSON.stringify(parsed, null, 2);
      const keys =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? Object.entries(parsed as Record<string, unknown>)
          : [];
      const tsInterface = `export interface ${rootName || 'ApiResponse'} {\n${keys
        .map(([k, v]) => `  ${k}: ${typeof v};`)
        .join('\n')}\n}`;
      const pyDataclass = `from dataclasses import dataclass\n\n@dataclass\nclass ${
        rootName || 'ApiResponse'
      }:\n${keys.map(([k, v]) => `    ${k}: ${typeof v === 'number' ? 'float' : typeof v === 'boolean' ? 'bool' : 'str'}`).join('\n') || '    pass'}`;
      return { formatted, tsInterface, pyDataclass, diffs: [] };
    } catch (err) {
      return {
        formatted: '',
        tsInterface: '',
        pyDataclass: '',
        diffs: [],
        error: err instanceof Error ? err.message : 'Invalid JSON',
      };
    }
  }

  async extractRegex(pattern: string, text: string, flags: string): Promise<RegexExtractResult> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_rx_pat', pattern);
        this.pyodide.globals.set('_rx_txt', text);
        this.pyodide.globals.set('_rx_flg', flags);
        const res = await this.pyodide.runPythonAsync('run_regex_extract(_rx_pat, _rx_txt, _rx_flg)');
        return JSON.parse(String(res)) as RegexExtractResult;
      } catch {
        // fallback below
      }
    }
    if (!pattern) return { matches: [], pythonSnippet: '' };
    try {
      const rx = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);
      const matches: RegexExtractResult['matches'] = [];
      text.split('\n').forEach((line, idx) => {
        for (const m of line.matchAll(rx)) {
          matches.push({
            line: idx + 1,
            full: m[0],
            groups: m.slice(1).map((g) => g ?? ''),
            named: (m.groups as Record<string, string>) || {},
          });
        }
      });
      return {
        matches: matches.slice(0, 80),
        pythonSnippet: `import re\npattern = re.compile(r${JSON.stringify(pattern)})\nfor m in pattern.finditer(log_text):\n    print(m.group(0), m.groups())`,
      };
    } catch (err) {
      return {
        matches: [],
        pythonSnippet: '',
        error: err instanceof Error ? err.message : 'Invalid regex pattern',
      };
    }
  }

  async computeTaskWorkload(
    tasks: TaskDeadlineItem[],
    capacityHours: number
  ): Promise<TaskWorkloadAnalysis> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_tw_tasks', JSON.stringify(tasks));
        this.pyodide.globals.set('_tw_cap', capacityHours);
        const res = await this.pyodide.runPythonAsync(
          'compute_task_workload(_tw_tasks, float(_tw_cap))'
        );
        return JSON.parse(String(res)) as TaskWorkloadAnalysis;
      } catch {
        // fallback
      }
    }
    return fallbackTaskWorkload(tasks, capacityHours);
  }

  async runRepl(code: string): Promise<ReplRunResult> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_repl_code', code);
        const res = await this.pyodide.runPythonAsync('run_user_repl(_repl_code)');
        return JSON.parse(String(res)) as ReplRunResult;
      } catch (err) {
        return {
          stdout: '',
          stderr: err instanceof Error ? err.message : String(err),
          durationMs: 0,
          engine: 'pyodide',
        };
      }
    }
    return {
      stdout: '',
      stderr:
        this.status === 'loading'
          ? 'Python WebAssembly runtime (Pyodide) is still initializing. Try running again in a few seconds.'
          : 'Pyodide could not load from CDN in this offline environment.',
      durationMs: 0,
      engine: 'fallback',
    };
  }

  async runPytestSuite(code: string): Promise<PytestSuiteResult> {
    if (this.pyodide) {
      try {
        this.pyodide.globals.set('_pytest_code', code);
        const res = await this.pyodide.runPythonAsync('run_pytest_suite(_pytest_code)');
        return JSON.parse(String(res)) as PytestSuiteResult;
      } catch (err) {
        return {
          passed: 0,
          failed: 1,
          totalMs: 0,
          engine: 'pyodide',
          cases: [
            {
              name: 'runtime',
              status: 'error',
              durationMs: 0,
              stdout: '',
              error: err instanceof Error ? err.message : String(err),
            },
          ],
        };
      }
    }
    return {
      passed: 0,
      failed: 0,
      totalMs: 0,
      engine: 'fallback',
      cases: [
        {
          name: 'pyodide_init',
          status: 'error',
          durationMs: 0,
          stdout: '',
          error:
            this.status === 'loading'
              ? 'Pyodide Python 3 is still initializing in the background. Click Run Pytest again in a moment.'
              : 'Pyodide could not load from CDN in this offline environment.',
        },
      ],
    };
  }
}

export interface PytestCaseResult {
  name: string;
  status: 'passed' | 'failed' | 'error';
  durationMs: number;
  stdout: string;
  error: string;
}

export interface PytestSuiteResult {
  passed: number;
  failed: number;
  totalMs: number;
  engine: 'pyodide' | 'fallback';
  cases: PytestCaseResult[];
}

export const pyEngine = new PyodideRuntimeManager();
