import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  FileText,
  FlaskConical,
  LogOut,
  Sliders,
} from 'lucide-react';
import AtmosphereView from './AtmosphereView';
import DevLabView from './DevLabView';
import HoverToolDock from './HoverToolDock';
import type { DockNavTarget } from './HoverToolDock';
import ProofLedgerView from './ProofLedgerView';
import QuickLogModal from './QuickLogModal';
import TasksLogsView from './TasksLogsView';
import UserGuideModal from './UserGuideModal';
import { pyEngine } from '../lib/pyodideEngine';
import type { PyodideStatus } from '../lib/pyodideEngine';
import { loadVault, saveVault } from '../lib/storage';
import { BUILTIN_SCENES } from '../lib/types';
import type {
  ActiveSection,
  AsciiSceneId,
  AtmosphereSettings,
  AtmosphereSubPage,
  DevLabSubPage,
  OverallLogItem,
  OwnerSession,
  ProofEntry,
  ProofSubPage,
  TaskDeadlineItem,
  TasksSubPage,
  VaultData,
} from '../lib/types';

interface WorkspaceShellProps {
  session: OwnerSession;
  customImageName: string | null;
  onSessionChange: (next: OwnerSession | null) => void;
  onAtmosphereSync: (settings: AtmosphereSettings, stageFullBackdrop: boolean) => void;
  onUploadCustomImage: (file: File) => void;
  onTriggerGlitch: () => void;
  onPythonCodeCompiled: () => void;
  onCopyAsciiFrame: () => void;
  onDownloadPng: () => void;
}

const TOP_NAV_ITEMS: { id: ActiveSection; label: string }[] = [
  { id: 'proof', label: 'Proof Ledger' },
  { id: 'devlab', label: 'Test Lab' },
  { id: 'tasks', label: 'Tasks & Logs' },
  { id: 'atmosphere', label: 'Atmosphere' },
];

interface StageLauncher {
  section: ActiveSection;
  label: string;
  icon: typeof FileText;
  quickLinks: { subPage: string; label: string }[];
}

const STAGE_LAUNCHERS: StageLauncher[] = [
  {
    section: 'proof',
    label: 'Proof Ledger',
    icon: FileText,
    quickLinks: [
      { subPage: 'entries', label: 'Win Entries' },
      { subPage: 'scanner', label: 'JD Gap Scanner' },
      { subPage: 'export', label: 'LaTeX Export' },
    ],
  },
  {
    section: 'devlab',
    label: 'Test Lab',
    icon: FlaskConical,
    quickLinks: [
      { subPage: 'pytest', label: 'Pytest Runner' },
      { subPage: 'server', label: 'Express HTTP Probes' },
      { subPage: 'playwright', label: 'Playwright E2E' },
      { subPage: 'ci', label: 'CI Config' },
    ],
  },
  {
    section: 'tasks',
    label: 'Tasks & Logs',
    icon: CalendarClock,
    quickLinks: [
      { subPage: 'deadlines', label: 'Study & Work Deadlines' },
      { subPage: 'logs', label: 'Overall Logs' },
      { subPage: 'alerts', label: 'Alerts & Load' },
    ],
  },
  {
    section: 'atmosphere',
    label: 'Atmosphere',
    icon: Sliders,
    quickLinks: [
      { subPage: 'scenes', label: 'Scenes & Upload' },
      { subPage: 'python', label: 'Python Engine' },
      { subPage: 'vault', label: 'Vault & Security' },
    ],
  },
];

export default function WorkspaceShell({
  session,
  customImageName,
  onSessionChange,
  onAtmosphereSync,
  onUploadCustomImage,
  onTriggerGlitch,
  onPythonCodeCompiled,
  onCopyAsciiFrame,
  onDownloadPng,
}: WorkspaceShellProps) {
  const [vault, setVault] = useState<VaultData>(() => loadVault());
  const [activeSection, setActiveSection] = useState<ActiveSection>('home');
  const [proofSub, setProofSub] = useState<ProofSubPage>('entries');
  const [devSub, setDevSub] = useState<DevLabSubPage>('pytest');
  const [tasksSub, setTasksSub] = useState<TasksSubPage>('deadlines');
  const [atmSub, setAtmSub] = useState<AtmosphereSubPage>('scenes');
  const [hoveredStageIcon, setHoveredStageIcon] = useState<ActiveSection | null>(null);

  const [pyodideStatus, setPyodideStatus] = useState<PyodideStatus>('loading');
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guidePage, setGuidePage] = useState<ActiveSection>('home');

  useEffect(() => {
    const unsub = pyEngine.subscribe(setPyodideStatus);
    pyEngine.init(vault.atmosphere.pythonVisualCode).then(() => {
      onPythonCodeCompiled();
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveVault(vault);
  }, [vault]);

  useEffect(() => {
    onAtmosphereSync(vault.atmosphere, activeSection === 'home');
  }, [vault.atmosphere, activeSection, onAtmosphereSync]);

  useEffect(() => {
    const secs = vault.atmosphere.autoMorphSeconds;
    if (!secs || secs <= 0) return;
    const ids = BUILTIN_SCENES.map((s) => s.id);
    const id = window.setInterval(() => {
      setVault((prev) => {
        const idx = ids.indexOf(prev.atmosphere.sceneId);
        const nextId = ids[(idx + 1) % ids.length] as AsciiSceneId;
        return { ...prev, atmosphere: { ...prev.atmosphere, sceneId: nextId } };
      });
      onTriggerGlitch();
    }, secs * 1000);
    return () => window.clearInterval(id);
  }, [vault.atmosphere.autoMorphSeconds, onTriggerGlitch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (guideOpen) setGuideOpen(false);
        else if (quickLogOpen) setQuickLogOpen(false);
        else if (activeSection !== 'home') {
          setActiveSection('home');
          onTriggerGlitch();
        }
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'g' || e.key === 'G') {
        onTriggerGlitch();
      } else if (e.key === 'h' || e.key === 'H') {
        setActiveSection((curr) => (curr === 'home' ? 'proof' : 'home'));
        onTriggerGlitch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen, quickLogOpen, activeSection, onTriggerGlitch]);

  const navigate = useCallback(
    (target: DockNavTarget) => {
      setActiveSection(target.section);
      if (target.section === 'proof' && target.subPage) setProofSub(target.subPage as ProofSubPage);
      if (target.section === 'devlab' && target.subPage) setDevSub(target.subPage as DevLabSubPage);
      if (target.section === 'tasks' && target.subPage) setTasksSub(target.subPage as TasksSubPage);
      if (target.section === 'atmosphere' && target.subPage)
        setAtmSub(target.subPage as AtmosphereSubPage);
      setHoveredStageIcon(null);
      onTriggerGlitch();
    },
    [onTriggerGlitch]
  );

  const openGuideFor = useCallback((page: ActiveSection) => {
    setGuidePage(page);
    setGuideOpen(true);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      });
    } catch {
      // Clear local in-memory session regardless
    }
    onSessionChange(null);
    onTriggerGlitch();
  }, [session.token, onSessionChange, onTriggerGlitch]);

  const currentSubPage =
    activeSection === 'proof'
      ? proofSub
      : activeSection === 'devlab'
      ? devSub
      : activeSection === 'tasks'
      ? tasksSub
      : activeSection === 'atmosphere'
      ? atmSub
      : 'stage';

  const handleUpdateAtmosphere = useCallback(
    (patch: Partial<AtmosphereSettings>, triggerGlitch = false) => {
      setVault((prev) => ({
        ...prev,
        atmosphere: { ...prev.atmosphere, ...patch },
      }));
      if (triggerGlitch) onTriggerGlitch();
    },
    [onTriggerGlitch]
  );

  const handleUploadCustomImage = (file: File) => {
    onUploadCustomImage(file);
    handleUpdateAtmosphere({ sceneId: 'custom' }, true);
  };

  const handleRunPythonVisual = async (code: string) => {
    const res = await pyEngine.compileVisualPython(code);
    if (res.ok) {
      onPythonCodeCompiled();
      onTriggerGlitch();
    }
    return res;
  };

  // Proof CRUD
  const handleAddProof = (entry: Omit<ProofEntry, 'id' | 'createdAt'>) => {
    const next: ProofEntry = {
      ...entry,
      id: `proof-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setVault((prev) => ({ ...prev, proofs: [next, ...prev.proofs] }));
    navigate({ section: 'proof', subPage: 'entries' });
  };

  const handleDeleteProof = (id: string) => {
    setVault((prev) => ({ ...prev, proofs: prev.proofs.filter((p) => p.id !== id) }));
  };

  // Study & Work Task Deadlines CRUD
  const handleAddTask = (item: Omit<TaskDeadlineItem, 'id' | 'updatedAt'>) => {
    const today = new Date().toISOString().slice(0, 10);
    setVault((prev) => ({
      ...prev,
      taskDeadlines: [{ ...item, id: `task-${Date.now()}`, updatedAt: today }, ...prev.taskDeadlines],
    }));
  };

  const handleUpdateTask = (id: string, patch: Partial<TaskDeadlineItem>) => {
    const today = new Date().toISOString().slice(0, 10);
    setVault((prev) => ({
      ...prev,
      taskDeadlines: prev.taskDeadlines.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: today } : t
      ),
    }));
  };

  const handleDeleteTask = (id: string) => {
    setVault((prev) => ({
      ...prev,
      taskDeadlines: prev.taskDeadlines.filter((t) => t.id !== id),
    }));
  };

  // Overall Logs CRUD
  const handleAddLog = (item: Omit<OverallLogItem, 'id' | 'updatedAt'>) => {
    const today = new Date().toISOString().slice(0, 10);
    setVault((prev) => ({
      ...prev,
      overallLogs: [{ ...item, id: `log-${Date.now()}`, updatedAt: today }, ...prev.overallLogs],
    }));
  };

  const handleUpdateLog = (id: string, patch: Partial<OverallLogItem>) => {
    const today = new Date().toISOString().slice(0, 10);
    setVault((prev) => ({
      ...prev,
      overallLogs: prev.overallLogs.map((l) =>
        l.id === id ? { ...l, ...patch, updatedAt: today } : l
      ),
    }));
  };

  const handleDeleteLog = (id: string) => {
    setVault((prev) => ({
      ...prev,
      overallLogs: prev.overallLogs.filter((l) => l.id !== id),
    }));
  };

  return (
    <>
      <HoverToolDock
        activeSection={activeSection}
        activeSubPage={currentSubPage}
        onNavigate={navigate}
        onTriggerGlitch={onTriggerGlitch}
        onOpenGuide={() => openGuideFor(activeSection)}
        onLogout={handleLogout}
      />

      <div className="relative z-10 min-h-screen w-full max-w-full flex flex-col">
        {/* Strict 3-Zone Top Navigation Bar */}
        <header className="sticky top-0 z-20 w-full bg-black/40 backdrop-blur-md border-b border-white/10">
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4 sm:gap-8 min-w-0">
            <button
              type="button"
              onClick={() => navigate({ section: 'home' })}
              className="text-sm sm:text-lg font-bold tracking-tight text-[#EAE7E1] whitespace-nowrap truncate min-w-0 cursor-pointer font-[var(--font-display)]"
            >
              DashPro: Software Edition
            </button>

            <nav
              aria-label="Primary sections"
              className="hidden md:flex items-center gap-6 overflow-x-auto min-w-0"
            >
              {TOP_NAV_ITEMS.map((item) => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate({ section: item.id })}
                    className={`py-1 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-[#FFFFFF] font-medium'
                        : 'text-[#A1A1AA] hover:text-[#EAE7E1]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setQuickLogOpen(true)}
                className="px-4 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Quick Log
              </button>
            </div>
          </div>
        </header>

        {/* Open Stage or Focused Multi-Page Workspace */}
        <main className="flex-1 w-full max-w-full md:pl-20 pb-20 md:pb-10 min-w-0">
          {activeSection === 'home' ? (
            <section className="max-w-6xl w-full mx-auto px-5 sm:px-10 min-h-[calc(100vh-8.5rem)] flex flex-col justify-end pb-12 min-w-0">
              <div className="max-w-xl w-full space-y-6 min-w-0">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#FFFFFF] leading-[1.08] break-words">
                  DashPro: Software Edition
                </h1>
                <p className="text-sm text-[#A1A1AA] max-w-md leading-relaxed">
                  Hover any tool icon to open a focused workspace. Glide across the ridge to illuminate the ASCII surface.
                </p>

                <div
                  className="flex flex-wrap items-center gap-2.5 pt-2"
                  onMouseLeave={() => setHoveredStageIcon(null)}
                >
                  {STAGE_LAUNCHERS.map((tool) => {
                    const Icon = tool.icon;
                    const open = hoveredStageIcon === tool.section;
                    return (
                      <div
                        key={tool.section}
                        className="relative"
                        onMouseEnter={() => setHoveredStageIcon(tool.section)}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            navigate({
                              section: tool.section,
                              subPage: tool.quickLinks[0]?.subPage as DockNavTarget['subPage'],
                            })
                          }
                          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full border backdrop-blur-xl transition-all duration-150 whitespace-nowrap cursor-pointer ${
                            open
                              ? 'bg-[#FFFFFF] text-black border-[#FFFFFF]'
                              : 'bg-black/55 text-[#EAE7E1] border-white/15 hover:border-white/40'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-medium">{tool.label}</span>
                        </button>

                        <div
                          className={`absolute left-0 bottom-14 pb-2 transition-all duration-150 z-20 ${
                            open
                              ? 'opacity-100 translate-y-0 pointer-events-auto'
                              : 'opacity-0 translate-y-2 pointer-events-none'
                          }`}
                        >
                          <div className="min-w-[188px] max-w-[calc(100vw-3rem)] rounded-2xl bg-black/86 backdrop-blur-2xl border border-white/15 p-2 shadow-2xl">
                            {tool.quickLinks.map((ql) => (
                              <button
                                key={ql.subPage}
                                type="button"
                                onClick={() =>
                                  navigate({
                                    section: tool.section,
                                    subPage: ql.subPage as DockNavTarget['subPage'],
                                  })
                                }
                                className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs text-[#EAE7E1] hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <span className="truncate">{ql.label}</span>
                                <ArrowUpRight className="w-3 h-3 text-[#A1A1AA] shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => openGuideFor('home')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/15 bg-black/55 backdrop-blur-xl text-xs font-medium text-[#A1A1AA] hover:text-[#FFFFFF] hover:border-white/40 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>User Guide</span>
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <div className="max-w-6xl w-full mx-auto px-4 sm:px-10 py-6 sm:py-8 min-w-0">
              {activeSection === 'proof' && (
                <ProofLedgerView
                  subPage={proofSub}
                  onChangeSubPage={(sub) => {
                    setProofSub(sub);
                    onTriggerGlitch();
                  }}
                  proofs={vault.proofs}
                  authToken={session.token}
                  onDeleteProof={handleDeleteProof}
                  onOpenQuickLog={() => setQuickLogOpen(true)}
                  onOpenGuide={() => openGuideFor('proof')}
                />
              )}
              {activeSection === 'devlab' && (
                <DevLabView
                  subPage={devSub}
                  onChangeSubPage={(sub) => {
                    setDevSub(sub);
                    onTriggerGlitch();
                  }}
                  pyodideStatus={pyodideStatus}
                  authToken={session.token}
                  onOpenGuide={() => openGuideFor('devlab')}
                />
              )}
              {activeSection === 'tasks' && (
                <TasksLogsView
                  subPage={tasksSub}
                  onChangeSubPage={(sub) => {
                    setTasksSub(sub);
                    onTriggerGlitch();
                  }}
                  taskDeadlines={vault.taskDeadlines}
                  overallLogs={vault.overallLogs}
                  dailyCapacityHours={vault.dailyCapacityHours}
                  onChangeCapacity={(hours) =>
                    setVault((prev) => ({ ...prev, dailyCapacityHours: hours }))
                  }
                  onAddTask={handleAddTask}
                  onUpdateTask={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onAddLog={handleAddLog}
                  onUpdateLog={handleUpdateLog}
                  onDeleteLog={handleDeleteLog}
                  onOpenGuide={() => openGuideFor('tasks')}
                />
              )}
              {activeSection === 'atmosphere' && (
                <AtmosphereView
                  subPage={atmSub}
                  onChangeSubPage={(sub) => {
                    setAtmSub(sub);
                    onTriggerGlitch();
                  }}
                  settings={vault.atmosphere}
                  pyodideStatus={pyodideStatus}
                  customImageName={customImageName}
                  vault={vault}
                  session={session}
                  onUpdateSettings={handleUpdateAtmosphere}
                  onUploadCustomImage={handleUploadCustomImage}
                  onTriggerGlitch={onTriggerGlitch}
                  onRunPythonVisual={handleRunPythonVisual}
                  onCopyAsciiFrame={onCopyAsciiFrame}
                  onDownloadPng={onDownloadPng}
                  onImportVault={(next) => {
                    setVault({
                      ...vault,
                      ...next,
                      taskDeadlines: Array.isArray(next.taskDeadlines)
                        ? next.taskDeadlines
                        : vault.taskDeadlines,
                      overallLogs: Array.isArray(next.overallLogs)
                        ? next.overallLogs
                        : vault.overallLogs,
                      atmosphere: { ...vault.atmosphere, ...(next.atmosphere || {}) },
                    });
                    onTriggerGlitch();
                  }}
                  onSessionRotated={(next) => onSessionChange(next)}
                  onLogout={handleLogout}
                  onOpenGuide={() => openGuideFor('atmosphere')}
                />
              )}
            </div>
          )}
        </main>

        {/* Quiet Minimal Footer */}
        <footer className="hidden md:block md:pl-20 w-full max-w-full">
          <div className="max-w-6xl mx-auto px-10 py-4 flex items-center justify-between gap-4 text-xs text-[#71717A] min-w-0">
            <span className="truncate">
              DashPro: Software Edition · Signed in as {session.owner}
            </span>
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => openGuideFor(activeSection)}
                className="inline-flex items-center gap-1.5 hover:text-[#EAE7E1] transition-colors whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                User Guide
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 hover:text-[#EAE7E1] transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Lock
              </button>
              <button
                type="button"
                onClick={() => navigate({ section: activeSection === 'home' ? 'proof' : 'home' })}
                className="hover:text-[#EAE7E1] transition-colors whitespace-nowrap cursor-pointer"
              >
                {activeSection === 'home' ? 'Open Workspace (H)' : 'Return to Stage (H)'}
              </button>
            </div>
          </div>
        </footer>
      </div>

      <QuickLogModal
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        onSave={handleAddProof}
      />

      <UserGuideModal
        open={guideOpen}
        activePage={guidePage}
        onSelectPage={setGuidePage}
        onClose={() => setGuideOpen(false)}
      />
    </>
  );
}
