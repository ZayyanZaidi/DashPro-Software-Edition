import { BookOpen, X } from 'lucide-react';
import type { ActiveSection } from '../lib/types';

interface UserGuideModalProps {
  open: boolean;
  activePage: ActiveSection;
  onSelectPage: (page: ActiveSection) => void;
  onClose: () => void;
}

interface PageGuideContent {
  id: ActiveSection;
  title: string;
  summary: string;
  sections: { heading: string; points: string[] }[];
}

const GUIDE_CONTENT: PageGuideContent[] = [
  {
    id: 'home',
    title: 'Stage (Home)',
    summary:
      'Open monochrome ASCII backdrop with direct hover-to-open tool launchers and keyboard navigation.',
    sections: [
      {
        heading: 'ASCII Canvas Reactivity',
        points: [
          'Move your pointer over visible mountain/picture characters to illuminate them from grey to pure white; dark sky background stays untouched.',
          'Press G at any time to fire a crisp monochrome glitch transition across the canvas.',
        ],
      },
      {
        heading: 'Navigation & Privacy',
        points: [
          'Hover any launcher pill at the bottom of the Stage—or any icon on the left dock—to jump directly to a sub-page.',
          'Press H to toggle between the open Stage and your active workspace, or Esc to close dialogs and return to the Stage.',
          'Use Lock Workspace in the left dock, footer, or Atmosphere → Vault & Security whenever stepping away to immediately invalidate your in-memory session token on the server.',
        ],
      },
    ],
  },
  {
    id: 'proof',
    title: 'Proof Ledger',
    summary:
      'Capture technical wins from coursework, internships, or personal engineering builds and convert them into XYZ resume bullets.',
    sections: [
      {
        heading: 'Entries & Quick Log',
        points: [
          'Click Quick Log in the top bar (or + Add) to record project name, context, concrete action, measurable metric, and stack tags.',
          'Browser-side Python (Pyodide) automatically scores each entry out of 100, flags weak passive verbs, and formats an XYZ bullet ready to copy.',
        ],
      },
      {
        heading: 'JD Gap Scanner & Export',
        points: [
          'Paste a target SWE or internship job description into JD Scanner to see skill coverage percentage, missing keywords, and best-matching proofs.',
          'Use Export to generate Overleaf-ready LaTeX (\\resumeItem) or Markdown formatted via the authenticated Express /api/export/resume endpoint.',
        ],
      },
    ],
  },
  {
    id: 'devlab',
    title: 'Server Test Lab',
    summary:
      'Run sandboxed pytest suites, verify Express /api/* routes, run live Playwright DOM checks, and download CI configs.',
    sections: [
      {
        heading: 'Pytest Runner (Pyodide)',
        points: [
          'Write standard def test_*() assertions using pytest.raises, pytest.approx, and pytest.fail directly inside browser WebAssembly Python.',
          'Load the Express API Schema, Security Input Fuzz, or Math/Async Logic presets, or export your suite as a .py file.',
        ],
      },
      {
        heading: 'Express HTTP Probes, Playwright E2E & CI',
        points: [
          'HTTP Probes automatically sends your verified session token to protected /api/* routes (and tests that unauthenticated calls are rejected with 401).',
          'Playwright E2E runs live browser checks—including horizontal overflow detection (scrollWidth <= innerWidth)—and generates copyable .spec.ts and pytest-playwright files.',
          'CI Config exports ready-to-commit .github/workflows/ci-test.yml, playwright.config.ts, and pytest.ini files.',
        ],
      },
    ],
  },
  {
    id: 'tasks',
    title: 'Tasks & Logs',
    summary:
      'Manage Study & Work task deadlines, create zero-clutter Overall Logs with reminders, and monitor 7-day overload risk.',
    sections: [
      {
        heading: 'Study & Work Task Deadlines',
        points: [
          'Click New Task to log Study (Assignment, Lab, Exam, Reading) or Work (Feature, Review, Deliverable, Admin) deadlines with exact due timestamps and hour estimates.',
          'Filter by Study vs Work track or Open / Alerts / Done status, snooze items by +2h, edit inline, or check the circle to mark complete.',
        ],
      },
      {
        heading: 'Overall Logs & Alerts Monitor',
        points: [
          'Overall Logs starts clean with zero default entries. Add Progress, Blocker, Decision, Follow-up, or Note entries across Study, Work, or General scopes with optional reminder times.',
          'Reminder statuses evaluate live every 30 seconds (Overdue, Due Soon within 24h, Scheduled, Snoozed, Resolved).',
          'Open Alerts & Load to review every urgent item in one queue and tune your daily focus budget slider so Python flags 72h and 7d workload collisions.',
        ],
      },
    ],
  },
  {
    id: 'atmosphere',
    title: 'Atmosphere & Security',
    summary:
      'Switch ASCII scenes, upload local images, customize the Python ASCII engine, manage backups, and rotate your owner login.',
    sections: [
      {
        heading: 'Scenes, Upload & Python Engine',
        points: [
          'Choose from curated monochrome scenes (default: Lunar Ridge) or upload any local PNG/JPG/WebP image—uploads stay strictly in browser memory.',
          'Switch to Python Engine to edit compute_lut(), glitch_row_profile(), and procedural_field() live in Pyodide WebAssembly.',
        ],
      },
      {
        heading: 'Vault Backup & Custom Owner Login',
        points: [
          'Export or import your entire workspace as a single JSON Vault file (validated by the authenticated /api/vault/validate endpoint).',
          'Rotate your custom login handle and password from the Owner Access panel whenever running with interactive claim mode (requires your current password).',
        ],
      },
    ],
  },
];

export default function UserGuideModal({
  open,
  activePage,
  onSelectPage,
  onClose,
}: UserGuideModalProps) {
  if (!open) return null;

  const current = GUIDE_CONTENT.find((g) => g.id === activePage) || GUIDE_CONTENT[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0B0B0D]/95 border border-white/12 p-5 sm:p-8 space-y-6 shadow-2xl min-w-0">
        <div className="flex items-start justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[#A1A1AA]">
              <BookOpen className="w-3.5 h-3.5 text-[#EAE7E1] shrink-0" />
              <span>Page User Guide</span>
            </div>
            <h2 id="user-guide-title" className="mt-1 text-xl font-bold text-[#FFFFFF] truncate">
              {current.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close user guide"
            className="p-2 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Page Guide Selector */}
        <div className="flex items-center gap-1 rounded-full bg-black/60 border border-white/10 p-1 max-w-full overflow-x-auto">
          {GUIDE_CONTENT.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelectPage(g.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                current.id === g.id
                  ? 'bg-[#FFFFFF] text-black'
                  : 'text-[#A1A1AA] hover:text-[#FFFFFF]'
              }`}
            >
              {g.title}
            </button>
          ))}
        </div>

        <p className="text-sm text-[#EAE7E1] leading-relaxed break-words">{current.summary}</p>

        <div className="divide-y divide-white/10">
          {current.sections.map((sec) => (
            <div key={sec.heading} className="py-4 first:pt-1 last:pb-1 space-y-2 min-w-0">
              <h3 className="text-xs font-semibold text-[#FFFFFF] tracking-wide">
                {sec.heading}
              </h3>
              <ul className="space-y-1.5 text-xs text-[#A1A1AA] leading-relaxed list-disc pl-4">
                {sec.points.map((pt, idx) => (
                  <li key={idx} className="break-words">
                    {pt}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
