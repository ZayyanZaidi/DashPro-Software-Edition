import type {
  AtmosphereSettings,
  OverallLogItem,
  TaskDeadlineItem,
  VaultData,
} from './types';

export const VAULT_STORAGE_KEY = 'dashpro_software_edition_vault_v1';
const LEGACY_VAULT_KEY = 'ern_forge_vault_v1';

export const DEFAULT_ASCII_PYTHON_CODE = `# DashPro: Software Edition — Live Python ASCII & Glitch Engine (Pyodide)
# Edit any function below and click "Run Python" to update the live canvas.

import math

def compute_lut(ramp: str, contrast: float = 1.25, gamma: float = 0.92) -> list[str]:
    """Maps 0..255 pixel luminance into characters from the active ASCII ramp."""
    chars = ramp if len(ramp) >= 2 else " .:-=+*#%@"
    n = len(chars) - 1
    lut = []
    for i in range(256):
        norm = i / 255.0
        if norm < 0.08:
            lut.append(" ")
            continue
        shaped = ((norm - 0.5) * contrast) + 0.5
        clamped = max(0.0, min(1.0, shaped))
        curved = clamped ** gamma
        idx = int(round(curved * n))
        lut.append(chars[max(1, min(n, idx))])
    return lut


def glitch_row_profile(rows: int, progress: float, intensity: float = 0.75, seed: int = 1):
    """Generates horizontal tear offsets & glyph corruption masks during scene changes."""
    envelope = math.sin(max(0.0, min(1.0, progress)) * math.pi)
    profile = []
    for r in range(rows):
        h = math.sin(r * 12.9898 + seed * 78.233 + progress * 31.7) * 43758.5453
        frac = h - math.floor(h)
        tear_chance = 0.24 * intensity * envelope
        if frac < tear_chance:
            shift = int(((frac / max(tear_chance, 1e-4)) - 0.5) * 20 * intensity * envelope)
            corrupt = min(1.0, 0.68 * intensity * envelope)
            invert = frac < (tear_chance * 0.22)
        else:
            shift = 0
            corrupt = 0.12 * intensity * envelope
            invert = False
        profile.append([shift, round(corrupt, 3), 1 if invert else 0])
    return profile


def procedural_field(cols: int, rows: int, t: float, mode: str = "proc_interference"):
    """Computes normalized 0..1 brightness grid for generative ASCII scenes."""
    grid = []
    cx = cols * 0.5
    cy = rows * 0.5
    for y in range(rows):
        ny = (y - cy) / max(rows * 0.5, 1.0)
        for x in range(cols):
            nx = (x - cx) / max(cols * 0.5, 1.0)
            dist = math.sqrt(nx * nx * 1.45 + ny * ny)
            if mode == "proc_tunnel":
                ring = math.sin(dist * 14.0 - t * 2.2)
                angle = math.atan2(ny, nx)
                spoke = math.cos(angle * 6.0 + t * 0.65)
                val = 0.5 + 0.34 * ring + 0.2 * spoke * max(0.0, 1.0 - dist * 0.55)
            else:
                w1 = math.sin(nx * 4.4 + t * 0.9) * math.cos(ny * 3.8 - t * 0.6)
                w2 = math.sin((nx + ny) * 5.2 - t * 1.15)
                w3 = math.cos(dist * 8.5 - t * 1.4)
                val = 0.45 + 0.24 * w1 + 0.18 * w2 + 0.22 * w3
            grid.append(max(0.0, min(1.0, val)))
    return grid
`;

export const PYTHON_VISUAL_PRESETS: { id: string; label: string; code: string }[] = [
  {
    id: 'editorial',
    label: 'Editorial S-Curve (Default)',
    code: DEFAULT_ASCII_PYTHON_CODE,
  },
  {
    id: 'high_edge',
    label: 'High-Contrast Quantized',
    code: `# Quantized Stepped Luminance + Sharp Tear Bands
import math

def compute_lut(ramp: str, contrast: float = 1.38, gamma: float = 0.86) -> list[str]:
    chars = ramp if len(ramp) >= 2 else " .:-=+*#%@"
    n = len(chars) - 1
    steps = min(6, len(chars))
    lut = []
    for i in range(256):
        if i / 255.0 < 0.08:
            lut.append(" ")
            continue
        norm = max(0.0, min(1.0, ((i / 255.0 - 0.5) * contrast) + 0.5)) ** gamma
        quant = math.floor(norm * steps) / max(steps - 1, 1)
        idx = int(round(quant * n))
        lut.append(chars[max(1, min(n, idx))])
    return lut

def glitch_row_profile(rows: int, progress: float, intensity: float = 0.85, seed: int = 1):
    env = math.sin(max(0.0, min(1.0, progress)) * math.pi)
    out = []
    for r in range(rows):
        band = (r // 3)
        h = math.sin(band * 19.19 + seed * 41.3 + progress * 24.0) * 19283.1
        f = h - math.floor(h)
        if f < 0.34 * intensity * env:
            shift = int((f - 0.17) * 52 * intensity * env)
            out.append([shift, round(0.75 * env * intensity, 3), 1 if f < 0.08 else 0])
        else:
            out.append([0, round(0.1 * env, 3), 0])
    return out

def procedural_field(cols: int, rows: int, t: float, mode: str = "proc_interference"):
    grid = []
    for y in range(rows):
        ny = (y / max(rows - 1, 1)) * 2.0 - 1.0
        for x in range(cols):
            nx = (x / max(cols - 1, 1)) * 2.0 - 1.0
            r = math.sqrt(nx * nx * 1.5 + ny * ny)
            val = 0.5 + 0.45 * math.sin(r * 16.0 - t * 2.5) * math.cos(nx * 3.0 + ny * 3.0)
            grid.append(max(0.0, min(1.0, val)))
    return grid
`,
  },
  {
    id: 'contour_focus',
    label: 'Ridge Contour Boost',
    code: `# Ridge Contour Highlighting for Monochrome Photography
import math

def compute_lut(ramp: str, contrast: float = 1.45, gamma: float = 0.82) -> list[str]:
    chars = ramp if len(ramp) >= 2 else " .:-=+*#%@"
    n = len(chars) - 1
    lut = []
    for i in range(256):
        norm = i / 255.0
        if norm < 0.1:
            lut.append(" ")
            continue
        boosted = max(0.0, min(1.0, (norm ** gamma) * contrast))
        idx = int(round(boosted * n))
        lut.append(chars[max(1, min(n, idx))])
    return lut

def glitch_row_profile(rows: int, progress: float, intensity: float = 0.7, seed: int = 1):
    env = math.sin(max(0.0, min(1.0, progress)) * math.pi)
    return [[int(math.sin(r * 0.6 + progress * 20) * 10 * intensity * env), round(0.45 * env * intensity, 3), 0] for r in range(rows)]

def procedural_field(cols: int, rows: int, t: float, mode: str = "proc_interference"):
    grid = []
    for y in range(rows):
        for x in range(cols):
            v = 0.5 + 0.35 * math.sin(x * 0.14 + t) * math.sin(y * 0.22 - t * 0.8)
            grid.append(max(0.0, min(1.0, v)))
    return grid
`,
  },
];

function daysAgoIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function hoursOffsetLocalInput(hoursDelta: number): string {
  const d = new Date(Date.now() + hoursDelta * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export const DEFAULT_ATMOSPHERE: AtmosphereSettings = {
  sceneId: 'lunar_ridge',
  ramp: ' .,:;i1tfLCG08@',
  cellSize: 11,
  contrast: 1.25,
  gamma: 0.92,
  mouseMode: 'illuminate',
  mouseRadius: 175,
  glitchIntensity: 0.78,
  autoMorphSeconds: 0,
  backdropOpacity: 0.72,
  pythonVisualCode: DEFAULT_ASCII_PYTHON_CODE,
};

function defaultTaskDeadlines(): TaskDeadlineItem[] {
  return [
    {
      id: 'task-1',
      title: 'Operating Systems Lab 4: Virtual Memory Pager',
      track: 'Study',
      category: 'Lab',
      dueAt: hoursOffsetLocalInput(18),
      estimatedHours: 5.5,
      priority: 'High',
      notes: 'Finish clock eviction unit tests and submit tarball before 11:59 PM.',
      alertState: 'Active',
      updatedAt: daysAgoIso(0),
    },
    {
      id: 'task-2',
      title: 'Ship Express /api/export/resume pytest coverage PR',
      track: 'Work',
      category: 'Feature',
      dueAt: hoursOffsetLocalInput(-3),
      estimatedHours: 2.5,
      priority: 'High',
      notes: 'Verify LaTeX escaping edge cases and attach Playwright overflow report.',
      alertState: 'Active',
      updatedAt: daysAgoIso(0),
    },
    {
      id: 'task-3',
      title: 'Distributed Systems Midterm Review (Raft & Lamport Clocks)',
      track: 'Study',
      category: 'Exam',
      dueAt: hoursOffsetLocalInput(52),
      estimatedHours: 6,
      priority: 'High',
      notes: 'Walk through leader election edge cases and past exam problem 3.',
      alertState: 'Active',
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'task-4',
      title: 'Code Review: Auth Session Refresh Middleware',
      track: 'Work',
      category: 'Review',
      dueAt: hoursOffsetLocalInput(28),
      estimatedHours: 1.5,
      priority: 'Normal',
      notes: 'Check token rotation race condition and error status mapping.',
      alertState: 'Active',
      updatedAt: daysAgoIso(0),
    },
    {
      id: 'task-5',
      title: 'Database Indexing Reading & Query Plan Notes',
      track: 'Study',
      category: 'Reading',
      dueAt: hoursOffsetLocalInput(96),
      estimatedHours: 2,
      priority: 'Normal',
      notes: 'Summarize B+ tree vs LSM write amplification trade-offs.',
      alertState: 'Active',
      updatedAt: daysAgoIso(2),
    },
  ];
}

export function createInitialVault(): VaultData {
  return {
    version: 5,
    dailyCapacityHours: 5,
    taskDeadlines: defaultTaskDeadlines(),
    overallLogs: [],
    proofs: [
      {
        id: 'proof-1',
        project: 'Distributed Cache Lab (CS-410)',
        context: 'Coursework',
        action: 'Implemented consistent hashing with virtual nodes and LRU eviction in TypeScript & Node',
        metric: 'cut p95 lookup latency from 142ms to 19ms across 50k simulated keys',
        stack: ['TypeScript', 'Node.js', 'Express', 'Redis', 'Docker'],
        createdAt: daysAgoIso(5),
      },
      {
        id: 'proof-2',
        project: 'Campus Transit API Refactor',
        context: 'Personal',
        action: 'Engineered batch GTFS ingestion pipeline with indexed geospatial bounding queries',
        metric: 'reduced server memory usage by 61% and served 1,200 daily student requests',
        stack: ['Python', 'PostgreSQL', 'REST', 'React', 'CI/CD'],
        createdAt: daysAgoIso(14),
      },
      {
        id: 'proof-3',
        project: 'Frontend Telemetry Profiler',
        context: 'Internship',
        action: 'Built zero-dependency Web Vitals capture hook and automated regression checks in GitHub Actions',
        metric: 'flagged 4 bundle regressions before release and improved LCP by 340ms',
        stack: ['React', 'TypeScript', 'Vite', 'GitHub Actions', 'Performance'],
        createdAt: daysAgoIso(29),
      },
    ],
    atmosphere: { ...DEFAULT_ATMOSPHERE },
  };
}

const LEGACY_SEEDED_LOG_IDS = new Set(['log-1', 'log-2', 'log-3']);

export function loadVault(): VaultData {
  try {
    const raw =
      window.localStorage.getItem(VAULT_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_VAULT_KEY);
    if (!raw) return createInitialVault();
    const parsed = JSON.parse(raw) as Partial<VaultData>;
    const defaults = createInitialVault();
    const isLegacy = !window.localStorage.getItem(VAULT_STORAGE_KEY);
    const savedAtm: Partial<AtmosphereSettings> = parsed.atmosphere || {};
    const mouseMode =
      savedAtm.mouseMode === 'illuminate' || savedAtm.mouseMode === 'subtle'
        ? savedAtm.mouseMode
        : DEFAULT_ATMOSPHERE.mouseMode;
    const rawLogs = Array.isArray(parsed.overallLogs) ? parsed.overallLogs : [];
    const shouldStripSeeded = (parsed.version ?? 0) < 5;
    const overallLogs = shouldStripSeeded
      ? rawLogs.filter((item) => !LEGACY_SEEDED_LOG_IDS.has(item.id))
      : rawLogs;
    return {
      version: 5,
      dailyCapacityHours:
        typeof parsed.dailyCapacityHours === 'number' && parsed.dailyCapacityHours > 0
          ? parsed.dailyCapacityHours
          : defaults.dailyCapacityHours,
      taskDeadlines: Array.isArray(parsed.taskDeadlines)
        ? parsed.taskDeadlines
        : defaults.taskDeadlines,
      overallLogs,
      proofs: Array.isArray(parsed.proofs) ? parsed.proofs : defaults.proofs,
      atmosphere: {
        ...DEFAULT_ATMOSPHERE,
        ...savedAtm,
        mouseMode,
        sceneId:
          isLegacy || !savedAtm.sceneId || savedAtm.sceneId === 'custom'
            ? DEFAULT_ATMOSPHERE.sceneId
            : savedAtm.sceneId,
        cellSize: isLegacy ? DEFAULT_ATMOSPHERE.cellSize : savedAtm.cellSize || DEFAULT_ATMOSPHERE.cellSize,
      },
    };
  } catch {
    return createInitialVault();
  }
}

export function saveVault(vault: VaultData): void {
  try {
    const toPersist: VaultData = {
      ...vault,
      atmosphere: {
        ...vault.atmosphere,
        sceneId: vault.atmosphere.sceneId === 'custom' ? 'lunar_ridge' : vault.atmosphere.sceneId,
      },
    };
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(toPersist));
  } catch {
    // Storage quota exceeded or unavailable; keep state in memory
  }
}
