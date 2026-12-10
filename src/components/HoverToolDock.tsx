import { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  FileText,
  FlaskConical,
  Home,
  LogOut,
  Sliders,
  Zap,
} from 'lucide-react';
import type {
  ActiveSection,
  AtmosphereSubPage,
  DevLabSubPage,
  ProofSubPage,
  TasksSubPage,
} from '../lib/types';

export interface DockNavTarget {
  section: ActiveSection;
  subPage?: ProofSubPage | DevLabSubPage | TasksSubPage | AtmosphereSubPage;
}

interface HoverToolDockProps {
  activeSection: ActiveSection;
  activeSubPage: string;
  onNavigate: (target: DockNavTarget) => void;
  onTriggerGlitch: () => void;
  onOpenGuide: () => void;
  onLogout: () => void;
}

interface DockGroup {
  id: ActiveSection;
  label: string;
  icon: typeof Home;
  subPages: { id: string; label: string }[];
}

const DOCK_GROUPS: DockGroup[] = [
  {
    id: 'home',
    label: 'Stage',
    icon: Home,
    subPages: [{ id: 'stage', label: 'Open Canvas' }],
  },
  {
    id: 'proof',
    label: 'Proof Ledger',
    icon: FileText,
    subPages: [
      { id: 'entries', label: 'Win Entries' },
      { id: 'scanner', label: 'JD Gap Scanner' },
      { id: 'export', label: 'LaTeX & MD Export' },
    ],
  },
  {
    id: 'devlab',
    label: 'Server Test Lab',
    icon: FlaskConical,
    subPages: [
      { id: 'pytest', label: 'Pytest Runner' },
      { id: 'server', label: 'Express HTTP Probes' },
      { id: 'playwright', label: 'Playwright E2E' },
      { id: 'ci', label: 'CI Config' },
    ],
  },
  {
    id: 'tasks',
    label: 'Tasks & Logs',
    icon: CalendarClock,
    subPages: [
      { id: 'deadlines', label: 'Study & Work Deadlines' },
      { id: 'logs', label: 'Overall Logs' },
      { id: 'alerts', label: 'Alerts & Load' },
    ],
  },
  {
    id: 'atmosphere',
    label: 'Atmosphere',
    icon: Sliders,
    subPages: [
      { id: 'scenes', label: 'Scenes & Upload' },
      { id: 'python', label: 'Python ASCII Engine' },
      { id: 'vault', label: 'Vault & Security' },
    ],
  },
];

export default function HoverToolDock({
  activeSection,
  activeSubPage,
  onNavigate,
  onTriggerGlitch,
  onOpenGuide,
  onLogout,
}: HoverToolDockProps) {
  const [hoveredId, setHoveredId] = useState<ActiveSection | null>(null);

  return (
    <>
      {/* Desktop Floating Icon Rail with Bounded Hover Flyouts */}
      <aside
        aria-label="Tool dock"
        onMouseLeave={() => setHoveredId(null)}
        className="hidden md:flex fixed left-4 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-2 py-3 px-2 rounded-full bg-black/55 backdrop-blur-xl border border-white/10"
      >
        {DOCK_GROUPS.map((group) => {
          const Icon = group.icon;
          const isActive = activeSection === group.id;
          const isHovered = hoveredId === group.id;

          return (
            <div
              key={group.id}
              className="relative flex items-center"
              onMouseEnter={() => setHoveredId(group.id)}
            >
              <button
                type="button"
                aria-label={group.label}
                onClick={() =>
                  onNavigate({
                    section: group.id,
                    subPage: group.subPages[0]?.id as DockNavTarget['subPage'],
                  })
                }
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-[#FFFFFF] text-black scale-105'
                    : isHovered
                    ? 'bg-white/15 text-[#FFFFFF] scale-105'
                    : 'text-[#A1A1AA] hover:text-[#FFFFFF]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>

              <div
                className={`absolute left-14 top-1/2 -translate-y-1/2 pl-2 transition-all duration-150 ${
                  isHovered
                    ? 'opacity-100 translate-x-0 pointer-events-auto'
                    : 'opacity-0 -translate-x-2 pointer-events-none'
                }`}
              >
                <div className="min-w-[188px] max-w-[calc(100vw-6rem)] rounded-2xl bg-black/86 backdrop-blur-2xl border border-white/12 p-2.5 shadow-2xl">
                  <div className="px-2.5 py-1 text-xs font-medium text-[#EAE7E1] border-b border-white/10 mb-1.5 truncate">
                    {group.label}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {group.subPages.map((sub) => {
                      const subSelected = isActive && activeSubPage === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            onNavigate({
                              section: group.id,
                              subPage: sub.id as DockNavTarget['subPage'],
                            });
                            setHoveredId(null);
                          }}
                          className={`text-left px-2.5 py-1.5 rounded-xl text-xs transition-colors truncate cursor-pointer ${
                            subSelected
                              ? 'bg-white/15 text-[#FFFFFF] font-medium'
                              : 'text-[#A1A1AA] hover:bg-white/10 hover:text-[#FFFFFF]'
                          }`}
                        >
                          {sub.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <div className="w-5 h-px bg-white/10 my-1" />

        <div className="relative flex items-center group">
          <button
            type="button"
            onClick={onTriggerGlitch}
            aria-label="Trigger glitch transition"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 transition-all duration-150 cursor-pointer"
          >
            <Zap className="w-4 h-4" />
          </button>
          <div className="absolute left-14 top-1/2 -translate-y-1/2 pl-2 opacity-0 -translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
            <div className="px-3 py-1.5 rounded-xl bg-black/86 backdrop-blur-xl border border-white/12 text-xs text-[#EAE7E1] whitespace-nowrap">
              Trigger Glitch (G)
            </div>
          </div>
        </div>

        <div className="relative flex items-center group">
          <button
            type="button"
            onClick={onOpenGuide}
            aria-label="Open page user guide"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 transition-all duration-150 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <div className="absolute left-14 top-1/2 -translate-y-1/2 pl-2 opacity-0 -translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
            <div className="px-3 py-1.5 rounded-xl bg-black/86 backdrop-blur-xl border border-white/12 text-xs text-[#EAE7E1] whitespace-nowrap">
              Page User Guide
            </div>
          </div>
        </div>

        <div className="relative flex items-center group">
          <button
            type="button"
            onClick={onLogout}
            aria-label="Lock workspace"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 transition-all duration-150 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <div className="absolute left-14 top-1/2 -translate-y-1/2 pl-2 opacity-0 -translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
            <div className="px-3 py-1.5 rounded-xl bg-black/86 backdrop-blur-xl border border-white/12 text-xs text-[#EAE7E1] whitespace-nowrap">
              Lock Workspace
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Bottom Icon Bar (strictly bounded within viewport) */}
      <nav
        aria-label="Mobile tool dock"
        className="md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-1.5rem)] flex items-center gap-0.5 px-2 py-1.5 rounded-full bg-black/85 backdrop-blur-xl border border-white/12 overflow-x-auto"
      >
        {DOCK_GROUPS.map((group) => {
          const Icon = group.icon;
          const isActive = activeSection === group.id;
          return (
            <button
              key={group.id}
              type="button"
              aria-label={group.label}
              onClick={() =>
                onNavigate({
                  section: group.id,
                  subPage: group.subPages[0]?.id as DockNavTarget['subPage'],
                })
              }
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isActive ? 'bg-[#FFFFFF] text-black' : 'text-[#A1A1AA] hover:text-[#FFFFFF]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Trigger glitch"
          onClick={onTriggerGlitch}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
        >
          <Zap className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Page user guide"
          onClick={onOpenGuide}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
        >
          <BookOpen className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Lock workspace"
          onClick={onLogout}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </nav>
    </>
  );
}
