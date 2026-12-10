export type ActiveSection = 'home' | 'proof' | 'devlab' | 'tasks' | 'atmosphere';

export type ProofSubPage = 'entries' | 'scanner' | 'export';
export type DevLabSubPage = 'pytest' | 'server' | 'playwright' | 'ci';
export type TasksSubPage = 'deadlines' | 'logs' | 'alerts';
export type AtmosphereSubPage = 'scenes' | 'python' | 'vault';

export type AuthMode = 'env' | 'claimed' | 'setup_required';

export interface OwnerSession {
  token: string;
  owner: string;
  mode: 'env' | 'claimed';
}

export type AsciiSceneId =
  | 'lunar_ridge'
  | 'obsidian_prism'
  | 'monolith'
  | 'waves'
  | 'orbital'
  | 'proc_interference'
  | 'proc_tunnel'
  | 'custom';

export type MouseMode = 'illuminate' | 'subtle';

export interface SceneDescriptor {
  id: AsciiSceneId;
  label: string;
  kind: 'image' | 'procedural' | 'upload';
  subtitle: string;
  imageUrl?: string;
}

export const BUILTIN_SCENES: SceneDescriptor[] = [
  {
    id: 'lunar_ridge',
    label: 'Lunar Ridge',
    kind: 'image',
    subtitle: 'Alpine monochrome silhouette',
    imageUrl: '/src/assets/images/dashpro_lunar_ridge_1796936231146.jpg',
  },
  {
    id: 'obsidian_prism',
    label: 'Obsidian Prism',
    kind: 'image',
    subtitle: 'Faceted studio polyhedron',
    imageUrl: '/src/assets/images/dashpro_obsidian_prism_1796936232692.jpg',
  },
  {
    id: 'monolith',
    label: 'Brutalist Monolith',
    kind: 'image',
    subtitle: 'Architectural chiaroscuro',
    imageUrl: '/src/assets/images/ascii_brutalist_monolith_1796935524442.jpg',
  },
  {
    id: 'waves',
    label: 'Silver Topography',
    kind: 'image',
    subtitle: 'Sculptural metallic contours',
    imageUrl: '/src/assets/images/ascii_kinetic_waves_1796935523777.jpg',
  },
  {
    id: 'orbital',
    label: 'Orbital Rings',
    kind: 'image',
    subtitle: 'Brushed steel geometry',
    imageUrl: '/src/assets/images/ascii_orbital_sculpture_1796935525539.jpg',
  },
  {
    id: 'proc_interference',
    label: 'Wave Interference',
    kind: 'procedural',
    subtitle: 'Python trigonometric field',
  },
  {
    id: 'proc_tunnel',
    label: 'Lattice Horizon',
    kind: 'procedural',
    subtitle: 'Python radial grid',
  },
];

export const RAMP_PRESETS: { id: string; label: string; ramp: string }[] = [
  { id: 'editorial', label: 'Editorial Silver', ramp: ' .,:;i1tfLCG08@' },
  {
    id: 'dense',
    label: 'High Density',
    ramp: ' .\'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  },
  { id: 'minimal', label: 'Minimalist Dot', ramp: ' ·:-=+*#%@' },
  { id: 'blocks', label: 'Halftone Blocks', ramp: ' ░▒▓█' },
  { id: 'binary', label: 'Binary Signal', ramp: ' .01' },
];

export interface ProofEntry {
  id: string;
  project: string;
  context: 'Coursework' | 'Internship' | 'Personal' | 'Open Source';
  action: string;
  metric: string;
  stack: string[];
  createdAt: string;
}

export interface BulletAuditResult {
  xyzBullet: string;
  score: number;
  hasMetric: boolean;
  weakVerbs: string[];
  tips: string[];
}

export interface JdGapResult {
  matchPercent: number;
  matchedSkills: string[];
  missingSkills: string[];
  recommendedProofIds: string[];
}

export type TaskTrack = 'Study' | 'Work';
export type TaskCategory =
  | 'Assignment'
  | 'Exam'
  | 'Lab'
  | 'Reading'
  | 'Feature'
  | 'Review'
  | 'Deliverable'
  | 'Admin';
export type ItemPriority = 'Normal' | 'High';
export type ReminderAlertState = 'Active' | 'Snoozed' | 'Resolved';

export interface TaskDeadlineItem {
  id: string;
  title: string;
  track: TaskTrack;
  category: TaskCategory;
  dueAt: string; // YYYY-MM-DDTHH:mm
  estimatedHours: number;
  priority: ItemPriority;
  notes: string;
  alertState: ReminderAlertState; // 'Resolved' marks task complete
  updatedAt: string;
}

export type OverallLogScope = 'Study' | 'Work' | 'General';
export type OverallLogCategory = 'Progress' | 'Blocker' | 'Decision' | 'Follow-up' | 'Note';

export interface OverallLogItem {
  id: string;
  title: string;
  scope: OverallLogScope;
  category: OverallLogCategory;
  notes: string;
  priority: ItemPriority;
  reminderAt: string; // YYYY-MM-DDTHH:mm or empty
  alertState: ReminderAlertState;
  updatedAt: string;
}

export interface AtmosphereSettings {
  sceneId: AsciiSceneId;
  ramp: string;
  cellSize: number; // 9 to 18
  contrast: number; // 0.6 to 2.2
  gamma: number; // 0.5 to 2.0
  mouseMode: MouseMode;
  mouseRadius: number; // 80 to 280
  glitchIntensity: number; // 0.2 to 1.0
  autoMorphSeconds: number; // 0 = off, else interval
  backdropOpacity: number; // 0.3 to 1.0
  pythonVisualCode: string;
}

export interface VaultData {
  version: number;
  proofs: ProofEntry[];
  taskDeadlines: TaskDeadlineItem[];
  overallLogs: OverallLogItem[];
  dailyCapacityHours: number;
  atmosphere: AtmosphereSettings;
}
