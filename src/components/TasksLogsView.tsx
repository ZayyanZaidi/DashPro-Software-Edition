import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Check,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { pyEngine } from '../lib/pyodideEngine';
import type { TaskWorkloadAnalysis } from '../lib/pyodideEngine';
import type {
  ItemPriority,
  OverallLogCategory,
  OverallLogItem,
  OverallLogScope,
  ReminderAlertState,
  TaskCategory,
  TaskDeadlineItem,
  TasksSubPage,
  TaskTrack,
} from '../lib/types';

interface TasksLogsViewProps {
  subPage: TasksSubPage;
  onChangeSubPage: (sub: TasksSubPage) => void;
  taskDeadlines: TaskDeadlineItem[];
  overallLogs: OverallLogItem[];
  dailyCapacityHours: number;
  onChangeCapacity: (hours: number) => void;
  onAddTask: (item: Omit<TaskDeadlineItem, 'id' | 'updatedAt'>) => void;
  onUpdateTask: (id: string, patch: Partial<TaskDeadlineItem>) => void;
  onDeleteTask: (id: string) => void;
  onAddLog: (item: Omit<OverallLogItem, 'id' | 'updatedAt'>) => void;
  onUpdateLog: (id: string, patch: Partial<OverallLogItem>) => void;
  onDeleteLog: (id: string) => void;
  onOpenGuide: () => void;
}

const STUDY_CATEGORIES: TaskCategory[] = ['Assignment', 'Lab', 'Exam', 'Reading'];
const WORK_CATEGORIES: TaskCategory[] = ['Feature', 'Review', 'Deliverable', 'Admin'];
const LOG_SCOPES: OverallLogScope[] = ['Study', 'Work', 'General'];
const LOG_CATEGORIES: OverallLogCategory[] = ['Progress', 'Blocker', 'Decision', 'Follow-up', 'Note'];

function defaultDateTimeInput(hoursAhead = 6): string {
  const d = new Date(Date.now() + hoursAhead * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

type ComputedAlertKind =
  | 'Overdue'
  | 'Due Soon'
  | 'Scheduled'
  | 'Snoozed'
  | 'Resolved'
  | 'No Reminder';

interface EvaluatedAlert {
  kind: ComputedAlertKind;
  detail: string;
  diffMins: number;
}

function evaluateReminderAlert(
  timestamp: string,
  alertState: ReminderAlertState,
  nowMs: number,
  resolvedLabel: string
): EvaluatedAlert {
  if (alertState === 'Resolved') {
    return { kind: 'Resolved', detail: resolvedLabel, diffMins: Number.POSITIVE_INFINITY };
  }
  if (!timestamp) {
    return { kind: 'No Reminder', detail: 'No reminder', diffMins: Number.POSITIVE_INFINITY };
  }
  const target = Date.parse(timestamp);
  if (Number.isNaN(target)) {
    return { kind: 'No Reminder', detail: 'No reminder', diffMins: Number.POSITIVE_INFINITY };
  }
  const diffMins = Math.round((target - nowMs) / 60000);
  if (alertState === 'Snoozed' && diffMins > 0) {
    return {
      kind: 'Snoozed',
      detail: diffMins < 60 ? `${diffMins}m left` : `${Math.round(diffMins / 60)}h left`,
      diffMins,
    };
  }
  if (diffMins <= 0) {
    const absMins = Math.abs(diffMins);
    const label = absMins < 60 ? `${absMins}m overdue` : `${Math.round(absMins / 60)}h overdue`;
    return { kind: 'Overdue', detail: label, diffMins };
  }
  if (diffMins <= 24 * 60) {
    const label = diffMins < 60 ? `In ${diffMins}m` : `In ${Math.round(diffMins / 60)}h`;
    return { kind: 'Due Soon', detail: label, diffMins };
  }
  return { kind: 'Scheduled', detail: timestamp.replace('T', ' '), diffMins };
}

export default function TasksLogsView({
  subPage,
  onChangeSubPage,
  taskDeadlines,
  overallLogs,
  dailyCapacityHours,
  onChangeCapacity,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  onOpenGuide,
}: TasksLogsViewProps) {
  const [workload, setWorkload] = useState<TaskWorkloadAnalysis | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every 30s so live due/overdue reminders stay accurate
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    pyEngine.computeTaskWorkload(taskDeadlines, dailyCapacityHours).then((res) => {
      if (!cancelled) setWorkload(res);
    });
    return () => {
      cancelled = true;
    };
  }, [taskDeadlines, dailyCapacityHours]);

  // Task Deadlines filter & CRUD state
  const [taskTrackFilter, setTaskTrackFilter] = useState<'All' | TaskTrack>('All');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'Open' | 'Alerts' | 'Done'>('Open');
  const [taskSearch, setTaskSearch] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskTrack, setTaskTrack] = useState<TaskTrack>('Study');
  const [taskCategory, setTaskCategory] = useState<TaskCategory>('Assignment');
  const [taskPriority, setTaskPriority] = useState<ItemPriority>('Normal');
  const [taskDueAt, setTaskDueAt] = useState(() => defaultDateTimeInput(24));
  const [taskHours, setTaskHours] = useState('2.5');
  const [taskNotes, setTaskNotes] = useState('');

  // Overall Logs filter & CRUD state
  const [logScopeFilter, setLogScopeFilter] = useState<'All' | OverallLogScope>('All');
  const [logStateFilter, setLogStateFilter] = useState<'All' | 'Alerts' | 'Resolved'>('All');
  const [logSearch, setLogSearch] = useState('');
  const [showLogForm, setShowLogForm] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [logTitle, setLogTitle] = useState('');
  const [logScope, setLogScope] = useState<OverallLogScope>('Study');
  const [logCategory, setLogCategory] = useState<OverallLogCategory>('Progress');
  const [logPriority, setLogPriority] = useState<ItemPriority>('Normal');
  const [logReminder, setLogReminder] = useState(() => defaultDateTimeInput(6));
  const [logNotes, setLogNotes] = useState('');

  const evaluatedTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return taskDeadlines
      .map((item) => ({
        item,
        alert: evaluateReminderAlert(item.dueAt, item.alertState, nowMs, 'Completed'),
      }))
      .filter(({ item, alert }) => {
        if (taskTrackFilter !== 'All' && item.track !== taskTrackFilter) return false;
        if (taskStatusFilter === 'Open' && alert.kind === 'Resolved') return false;
        if (
          taskStatusFilter === 'Alerts' &&
          alert.kind !== 'Overdue' &&
          alert.kind !== 'Due Soon'
        ) {
          return false;
        }
        if (taskStatusFilter === 'Done' && alert.kind !== 'Resolved') return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.alert.diffMins - b.alert.diffMins);
  }, [taskDeadlines, nowMs, taskTrackFilter, taskStatusFilter, taskSearch]);

  const evaluatedLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return overallLogs
      .map((item) => ({
        item,
        alert: evaluateReminderAlert(item.reminderAt, item.alertState, nowMs, 'Resolved'),
      }))
      .filter(({ item, alert }) => {
        if (logScopeFilter !== 'All' && item.scope !== logScopeFilter) return false;
        if (
          logStateFilter === 'Alerts' &&
          alert.kind !== 'Overdue' &&
          alert.kind !== 'Due Soon'
        ) {
          return false;
        }
        if (logStateFilter === 'Resolved' && alert.kind !== 'Resolved') return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.alert.diffMins - b.alert.diffMins);
  }, [overallLogs, nowMs, logScopeFilter, logStateFilter, logSearch]);

  const activeAlertsFeed = useMemo(() => {
    const taskAlerts = taskDeadlines
      .map((t) => ({
        source: 'Task' as const,
        id: t.id,
        title: t.title,
        tag: `${t.track} · ${t.category}`,
        priority: t.priority,
        notes: t.notes,
        hours: t.estimatedHours,
        alert: evaluateReminderAlert(t.dueAt, t.alertState, nowMs, 'Completed'),
      }))
      .filter((entry) => entry.alert.kind === 'Overdue' || entry.alert.kind === 'Due Soon');

    const logAlerts = overallLogs
      .map((l) => ({
        source: 'Log' as const,
        id: l.id,
        title: l.title,
        tag: `${l.scope} · ${l.category}`,
        priority: l.priority,
        notes: l.notes,
        hours: null as number | null,
        alert: evaluateReminderAlert(l.reminderAt, l.alertState, nowMs, 'Resolved'),
      }))
      .filter((entry) => entry.alert.kind === 'Overdue' || entry.alert.kind === 'Due Soon');

    return [...taskAlerts, ...logAlerts].sort((a, b) => a.alert.diffMins - b.alert.diffMins);
  }, [taskDeadlines, overallLogs, nowMs]);

  const openTaskCount = useMemo(
    () => taskDeadlines.filter((t) => t.alertState !== 'Resolved').length,
    [taskDeadlines]
  );

  // Task Form Helpers
  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTaskTitle('');
    setTaskTrack('Study');
    setTaskCategory('Assignment');
    setTaskPriority('Normal');
    setTaskDueAt(defaultDateTimeInput(24));
    setTaskHours('2.5');
    setTaskNotes('');
    setShowTaskForm(false);
  };

  const handleTrackChange = (nextTrack: TaskTrack) => {
    setTaskTrack(nextTrack);
    const valid = nextTrack === 'Study' ? STUDY_CATEGORIES : WORK_CATEGORIES;
    if (!valid.includes(taskCategory)) {
      setTaskCategory(valid[0]);
    }
  };

  const startEditTask = (task: TaskDeadlineItem) => {
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskTrack(task.track);
    setTaskCategory(task.category);
    setTaskPriority(task.priority);
    setTaskDueAt(task.dueAt);
    setTaskHours(String(task.estimatedHours));
    setTaskNotes(task.notes);
    setShowTaskForm(true);
  };

  const submitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const hrs = Math.max(0.5, Number(taskHours) || 1);
    if (editingTaskId) {
      onUpdateTask(editingTaskId, {
        title: taskTitle.trim(),
        track: taskTrack,
        category: taskCategory,
        priority: taskPriority,
        dueAt: taskDueAt,
        estimatedHours: hrs,
        notes: taskNotes.trim(),
      });
    } else {
      onAddTask({
        title: taskTitle.trim(),
        track: taskTrack,
        category: taskCategory,
        priority: taskPriority,
        dueAt: taskDueAt,
        estimatedHours: hrs,
        notes: taskNotes.trim(),
        alertState: 'Active',
      });
    }
    resetTaskForm();
  };

  const snoozeTask = (id: string) => {
    onUpdateTask(id, {
      dueAt: defaultDateTimeInput(2),
      alertState: 'Snoozed',
    });
  };

  // Log Form Helpers
  const resetLogForm = () => {
    setEditingLogId(null);
    setLogTitle('');
    setLogScope('Study');
    setLogCategory('Progress');
    setLogPriority('Normal');
    setLogReminder(defaultDateTimeInput(6));
    setLogNotes('');
    setShowLogForm(false);
  };

  const startEditLog = (log: OverallLogItem) => {
    setEditingLogId(log.id);
    setLogTitle(log.title);
    setLogScope(log.scope);
    setLogCategory(log.category);
    setLogPriority(log.priority);
    setLogReminder(log.reminderAt);
    setLogNotes(log.notes);
    setShowLogForm(true);
  };

  const submitLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logTitle.trim()) return;
    if (editingLogId) {
      onUpdateLog(editingLogId, {
        title: logTitle.trim(),
        scope: logScope,
        category: logCategory,
        priority: logPriority,
        reminderAt: logReminder,
        notes: logNotes.trim(),
      });
    } else {
      onAddLog({
        title: logTitle.trim(),
        scope: logScope,
        category: logCategory,
        priority: logPriority,
        reminderAt: logReminder,
        notes: logNotes.trim(),
        alertState: 'Active',
      });
    }
    resetLogForm();
  };

  const snoozeLog = (id: string) => {
    onUpdateLog(id, {
      reminderAt: defaultDateTimeInput(2),
      alertState: 'Snoozed',
    });
  };

  const activeCategoryChoices = taskTrack === 'Study' ? STUDY_CATEGORIES : WORK_CATEGORIES;

  return (
    <div className="max-w-4xl w-full mx-auto space-y-6 min-w-0">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[#EAE7E1] truncate">
            Tasks & Logs
          </h1>
          <div className="mt-1 text-xs text-[#A1A1AA] font-mono tabular-nums truncate">
            {openTaskCount} open deadlines · {activeAlertsFeed.length} alerts ·{' '}
            {workload?.requiredHoursPerDayNext7 ?? 0}h/d pace
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          <div className="flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-xl border border-white/10 p-1 max-w-full overflow-x-auto">
            {(
              [
                ['deadlines', 'Task Deadlines'],
                ['logs', 'Overall Logs'],
                ['alerts', 'Alerts & Load'],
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

      {/* Sub-Page 1: Study & Work Task Deadlines */}
      {subPage === 'deadlines' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-5 min-w-0 overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="flex items-center gap-1">
                {(['All', 'Study', 'Work'] as const).map((track) => (
                  <button
                    key={track}
                    type="button"
                    onClick={() => setTaskTrackFilter(track)}
                    className={`px-3 py-1 rounded-full text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      taskTrackFilter === track
                        ? 'bg-white/15 text-[#FFFFFF] font-medium'
                        : 'text-[#A1A1AA] hover:text-[#EAE7E1]'
                    }`}
                  >
                    {track}
                  </button>
                ))}
              </div>

              <span className="text-white/15 hidden sm:inline" aria-hidden="true">
                |
              </span>

              <div className="flex items-center gap-1">
                {(['Open', 'Alerts', 'Done'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTaskStatusFilter(st)}
                    className={`px-3 py-1 rounded-full text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      taskStatusFilter === st
                        ? 'bg-white/15 text-[#FFFFFF] font-medium'
                        : 'text-[#A1A1AA] hover:text-[#EAE7E1]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex-1 sm:w-44 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Filter tasks..."
                  aria-label="Filter task deadlines"
                  className="w-full min-w-0 rounded-full bg-white/5 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-[#EAE7E1] placeholder:text-[#71717A] focus:outline-none focus:border-white/40"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (showTaskForm) resetTaskForm();
                  else setShowTaskForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showTaskForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {showTaskForm ? 'Close' : 'New Task'}
              </button>
            </div>
          </div>

          {workload && workload.collisions.length > 0 && (
            <div className="rounded-2xl bg-amber-950/25 border border-amber-400/30 p-4 space-y-1.5 text-xs min-w-0">
              <div className="flex items-center gap-2 font-medium text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Workload Collision Detected
              </div>
              {workload.collisions.map((c) => (
                <p key={c.windowLabel} className="text-[#EAE7E1] break-words">
                  <span className="font-mono text-amber-300">{c.windowLabel}:</span>{' '}
                  <span className="font-mono tabular-nums">{c.totalHours}h</span> scheduled vs{' '}
                  <span className="font-mono tabular-nums">{c.availableHours}h</span> budget ·{' '}
                  {c.items.join(' · ')}
                </p>
              ))}
            </div>
          )}

          {showTaskForm && (
            <form
              onSubmit={submitTask}
              className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3 min-w-0"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-w-0">
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Study or work task deadline..."
                  className="sm:col-span-5 min-w-0 rounded-full bg-black/60 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <select
                  value={taskTrack}
                  onChange={(e) => handleTrackChange(e.target.value as TaskTrack)}
                  aria-label="Task track"
                  className="sm:col-span-2 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
                >
                  <option value="Study">Study</option>
                  <option value="Work">Work</option>
                </select>
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as TaskCategory)}
                  aria-label="Task category"
                  className="sm:col-span-3 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
                >
                  {activeCategoryChoices.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as ItemPriority)}
                  aria-label="Task priority"
                  className="sm:col-span-2 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-w-0">
                <input
                  type="datetime-local"
                  required
                  value={taskDueAt}
                  onChange={(e) => setTaskDueAt(e.target.value)}
                  aria-label="Due date and time"
                  className="sm:col-span-4 min-w-0 rounded-full bg-black/60 border border-white/10 px-3.5 py-2 text-xs font-mono text-[#EAE7E1]"
                />
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="80"
                  value={taskHours}
                  onChange={(e) => setTaskHours(e.target.value)}
                  aria-label="Estimated hours"
                  placeholder="Hours"
                  className="sm:col-span-2 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-[#EAE7E1]"
                />
                <input
                  type="text"
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder="Deliverable details or next step..."
                  className="sm:col-span-4 min-w-0 rounded-full bg-black/60 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-full bg-[#FFFFFF] text-black text-xs font-medium py-2 hover:bg-[#EAE7E1] whitespace-nowrap cursor-pointer"
                >
                  {editingTaskId ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          )}

          {evaluatedTasks.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="text-xs text-[#A1A1AA]">No task deadlines match this view.</div>
              <button
                type="button"
                onClick={() => setShowTaskForm(true)}
                className="px-4 py-1.5 rounded-full text-xs font-medium bg-white/10 text-[#EAE7E1] hover:bg-white/20 cursor-pointer"
              >
                Add Study or Work Task
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {evaluatedTasks.map(({ item, alert }) => {
                const isOverdue = alert.kind === 'Overdue';
                const isDueSoon = alert.kind === 'Due Soon';
                const isDone = alert.kind === 'Resolved';
                return (
                  <article key={item.id} className="py-4 first:pt-1 last:pb-1 space-y-2 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTask(item.id, {
                              alertState: isDone ? 'Active' : 'Resolved',
                            })
                          }
                          aria-label={isDone ? `Reopen ${item.title}` : `Complete ${item.title}`}
                          className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer ${
                            isDone
                              ? 'bg-[#FFFFFF] border-[#FFFFFF] text-black'
                              : 'border-white/30 hover:border-white'
                          }`}
                        >
                          {isDone && <Check className="w-3 h-3" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <h2
                            className={`text-sm font-medium break-words ${
                              isDone ? 'line-through text-[#71717A]' : 'text-[#EAE7E1]'
                            }`}
                          >
                            {item.title}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
                            <span className="text-[#EAE7E1]">{item.track}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{item.estimatedHours}h</span>
                            {item.priority === 'High' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#EAE7E1]">High</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                isOverdue
                                  ? 'text-red-300'
                                  : isDueSoon
                                  ? 'text-amber-300'
                                  : isDone
                                  ? 'text-[#71717A]'
                                  : 'text-[#EAE7E1]'
                              }`}
                            >
                              {isOverdue || isDueSoon ? (
                                <Bell className="w-3 h-3 shrink-0" />
                              ) : (
                                <Clock className="w-3 h-3 shrink-0" />
                              )}
                              {alert.kind}: {alert.detail}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => snoozeTask(item.id)}
                            className="px-2.5 py-1 rounded-full text-[11px] bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 whitespace-nowrap cursor-pointer"
                          >
                            Snooze 2h
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditTask(item)}
                          aria-label={`Edit ${item.title}`}
                          className="p-1.5 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="p-1.5 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {item.notes && (
                      <p className="pl-7 text-xs text-[#A1A1AA] leading-relaxed break-words">
                        {item.notes}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Sub-Page 2: Overall Logs with Dynamic CRUD & Reminders */}
      {subPage === 'logs' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-5 min-w-0 overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="flex items-center gap-1">
                {(['All', 'Study', 'Work', 'General'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setLogScopeFilter(sc)}
                    className={`px-3 py-1 rounded-full text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      logScopeFilter === sc
                        ? 'bg-white/15 text-[#FFFFFF] font-medium'
                        : 'text-[#A1A1AA] hover:text-[#EAE7E1]'
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>

              <span className="text-white/15 hidden sm:inline" aria-hidden="true">
                |
              </span>

              <div className="flex items-center gap-1">
                {(['All', 'Alerts', 'Resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLogStateFilter(st)}
                    className={`px-3 py-1 rounded-full text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      logStateFilter === st
                        ? 'bg-white/15 text-[#FFFFFF] font-medium'
                        : 'text-[#A1A1AA] hover:text-[#EAE7E1]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex-1 sm:w-44 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search logs..."
                  aria-label="Search overall logs"
                  className="w-full min-w-0 rounded-full bg-white/5 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-[#EAE7E1] placeholder:text-[#71717A] focus:outline-none focus:border-white/40"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (showLogForm) resetLogForm();
                  else setShowLogForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showLogForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {showLogForm ? 'Close' : 'New Log'}
              </button>
            </div>
          </div>

          {showLogForm && (
            <form
              onSubmit={submitLog}
              className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3 min-w-0"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-w-0">
                <input
                  type="text"
                  required
                  value={logTitle}
                  onChange={(e) => setLogTitle(e.target.value)}
                  placeholder="Log headline, follow-up, or blocker..."
                  className="sm:col-span-5 min-w-0 rounded-full bg-black/60 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <select
                  value={logScope}
                  onChange={(e) => setLogScope(e.target.value as OverallLogScope)}
                  aria-label="Log scope"
                  className="sm:col-span-2 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
                >
                  {LOG_SCOPES.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
                <select
                  value={logCategory}
                  onChange={(e) => setLogCategory(e.target.value as OverallLogCategory)}
                  aria-label="Log category"
                  className="sm:col-span-3 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
                >
                  {LOG_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={logPriority}
                  onChange={(e) => setLogPriority(e.target.value as ItemPriority)}
                  aria-label="Log priority"
                  className="sm:col-span-2 min-w-0 rounded-full bg-black/60 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-w-0">
                <input
                  type="datetime-local"
                  value={logReminder}
                  onChange={(e) => setLogReminder(e.target.value)}
                  aria-label="Reminder date and time"
                  className="sm:col-span-4 min-w-0 rounded-full bg-black/60 border border-white/10 px-3.5 py-2 text-xs font-mono text-[#EAE7E1]"
                />
                <input
                  type="text"
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Details, links, or next step..."
                  className="sm:col-span-6 min-w-0 rounded-full bg-black/60 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-full bg-[#FFFFFF] text-black text-xs font-medium py-2 hover:bg-[#EAE7E1] whitespace-nowrap cursor-pointer"
                >
                  {editingLogId ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          )}

          {evaluatedLogs.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="text-xs text-[#A1A1AA]">No overall logs match this filter.</div>
              <button
                type="button"
                onClick={() => setShowLogForm(true)}
                className="px-4 py-1.5 rounded-full text-xs font-medium bg-white/10 text-[#EAE7E1] hover:bg-white/20 cursor-pointer"
              >
                Create First Log
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {evaluatedLogs.map(({ item, alert }) => {
                const isOverdue = alert.kind === 'Overdue';
                const isDueSoon = alert.kind === 'Due Soon';
                const isResolved = alert.kind === 'Resolved';
                return (
                  <article key={item.id} className="py-4 first:pt-1 last:pb-1 space-y-2 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <h2
                          className={`text-sm font-medium break-words ${
                            isResolved ? 'line-through text-[#71717A]' : 'text-[#EAE7E1]'
                          }`}
                        >
                          {item.title}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
                          <span className="text-[#EAE7E1]">{item.scope}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.category}</span>
                          {item.priority === 'High' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#EAE7E1]">High</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                              isOverdue
                                ? 'text-red-300'
                                : isDueSoon
                                ? 'text-amber-300'
                                : isResolved
                                ? 'text-[#71717A]'
                                : 'text-[#EAE7E1]'
                            }`}
                          >
                            {isOverdue || isDueSoon ? (
                              <Bell className="w-3 h-3 shrink-0" />
                            ) : (
                              <Clock className="w-3 h-3 shrink-0" />
                            )}
                            {alert.kind}: {alert.detail}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {!isResolved && (
                          <button
                            type="button"
                            onClick={() => snoozeLog(item.id)}
                            className="px-2.5 py-1 rounded-full text-[11px] bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 whitespace-nowrap cursor-pointer"
                          >
                            Snooze 2h
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLog(item.id, {
                              alertState: isResolved ? 'Active' : 'Resolved',
                            })
                          }
                          className="px-2.5 py-1 rounded-full text-[11px] bg-white/10 text-[#EAE7E1] hover:bg-white/20 whitespace-nowrap cursor-pointer"
                        >
                          {isResolved ? 'Reopen' : 'Resolve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditLog(item)}
                          aria-label={`Edit ${item.title}`}
                          className="p-1.5 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLog(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="p-1.5 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {item.notes && (
                      <p className="text-xs text-[#A1A1AA] leading-relaxed break-words">
                        {item.notes}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Sub-Page 3: Unified Alerts & Study/Work Load Monitor */}
      {subPage === 'alerts' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-6 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10 min-w-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#EAE7E1]">7-Day Focus Load</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#A1A1AA]">
                <span>
                  Study <strong className="text-[#EAE7E1]">{workload?.studyHoursNext7 ?? 0}h</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Work <strong className="text-[#EAE7E1]">{workload?.workHoursNext7 ?? 0}h</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total <strong className="text-[#FFFFFF]">{workload?.totalHoursNext7 ?? 0}h</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Pace{' '}
                  <strong className="text-[#FFFFFF]">
                    {workload?.requiredHoursPerDayNext7 ?? 0}h/d
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label htmlFor="daily-budget" className="text-xs text-[#A1A1AA] whitespace-nowrap">
                Daily budget
              </label>
              <input
                id="daily-budget"
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={dailyCapacityHours}
                onChange={(e) => onChangeCapacity(Number(e.target.value))}
                className="w-24 accent-[#FFFFFF] cursor-pointer"
              />
              <span className="text-xs font-mono tabular-nums text-[#EAE7E1]">
                {dailyCapacityHours}h/d
              </span>
            </div>
          </div>

          {workload && workload.collisions.length > 0 && (
            <div className="rounded-2xl bg-amber-950/25 border border-amber-400/30 p-4 space-y-1.5 text-xs min-w-0">
              <div className="flex items-center gap-2 font-medium text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Overload Warning
              </div>
              {workload.collisions.map((c) => (
                <p key={c.windowLabel} className="text-[#EAE7E1] break-words">
                  <span className="font-mono text-amber-300">{c.windowLabel}:</span>{' '}
                  <span className="font-mono tabular-nums">{c.totalHours}h</span> vs{' '}
                  <span className="font-mono tabular-nums">{c.availableHours}h</span> budget ·{' '}
                  {c.items.join(' · ')}
                </p>
              ))}
            </div>
          )}

          <div className="space-y-2 min-w-0">
            <div className="text-xs text-[#A1A1AA]">
              Active Reminders & Deadlines (Overdue or Due Within 24h)
            </div>

            {activeAlertsFeed.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#A1A1AA]">
                All clear — no overdue or urgent study/work deadlines or log reminders right now.
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {activeAlertsFeed.map((entry) => {
                  const isOverdue = entry.alert.kind === 'Overdue';
                  return (
                    <article
                      key={`${entry.source}-${entry.id}`}
                      className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-sm font-medium text-[#EAE7E1] break-words">
                          {entry.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A1A1AA]">
                          <span className="text-[#EAE7E1]">{entry.source}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.tag}</span>
                          {entry.hours !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{entry.hours}h</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                              isOverdue ? 'text-red-300' : 'text-amber-300'
                            }`}
                          >
                            <Bell className="w-3 h-3 shrink-0" />
                            {entry.alert.kind}: {entry.alert.detail}
                          </span>
                        </div>
                        {entry.notes && (
                          <p className="text-xs text-[#A1A1AA] break-words">{entry.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            entry.source === 'Task' ? snoozeTask(entry.id) : snoozeLog(entry.id)
                          }
                          className="px-2.5 py-1 rounded-full text-[11px] bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 whitespace-nowrap cursor-pointer"
                        >
                          Snooze 2h
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            entry.source === 'Task'
                              ? onUpdateTask(entry.id, { alertState: 'Resolved' })
                              : onUpdateLog(entry.id, { alertState: 'Resolved' })
                          }
                          className="px-2.5 py-1 rounded-full text-[11px] bg-[#FFFFFF] text-black font-medium hover:bg-[#EAE7E1] whitespace-nowrap cursor-pointer"
                        >
                          {entry.source === 'Task' ? 'Complete' : 'Resolve'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
