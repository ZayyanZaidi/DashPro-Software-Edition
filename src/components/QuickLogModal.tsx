import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { pyEngine } from '../lib/pyodideEngine';
import type { BulletAuditResult, ProofEntry } from '../lib/types';

interface QuickLogModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (entry: Omit<ProofEntry, 'id' | 'createdAt'>) => void;
}

export default function QuickLogModal({ open, onClose, onSave }: QuickLogModalProps) {
  const [project, setProject] = useState('');
  const [context, setContext] = useState<ProofEntry['context']>('Coursework');
  const [action, setAction] = useState('');
  const [metric, setMetric] = useState('');
  const [stackInput, setStackInput] = useState('');
  const [preview, setPreview] = useState<BulletAuditResult | null>(null);

  useEffect(() => {
    if (!open || !action.trim()) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const stack = stackInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const t = window.setTimeout(() => {
      pyEngine.forgeBullet(project || 'Project', action, metric, stack).then((res) => {
        if (!cancelled) setPreview(res);
      });
    }, 140);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [open, project, action, metric, stackInput]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project.trim() || !action.trim()) return;
    const stack = stackInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    onSave({
      project: project.trim(),
      context,
      action: action.trim(),
      metric: metric.trim(),
      stack,
    });
    setProject('');
    setAction('');
    setMetric('');
    setStackInput('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-log-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0B0B0D]/95 border border-white/12 p-5 sm:p-7 space-y-5 shadow-2xl min-w-0">
        <div className="flex items-center justify-between gap-4">
          <h2 id="quick-log-title" className="text-lg font-semibold text-[#EAE7E1]">
            Quick Log Win
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={project}
              onChange={(e) => setProject(e.target.value)}
              placeholder="Project or course..."
              className="sm:col-span-2 rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1] focus:outline-none focus:border-white/40"
            />
            <select
              value={context}
              onChange={(e) => setContext(e.target.value as ProofEntry['context'])}
              className="rounded-full bg-white/5 border border-white/10 px-3 py-2 text-xs text-[#EAE7E1]"
            >
              <option value="Coursework">Coursework</option>
              <option value="Internship">Internship</option>
              <option value="Personal">Personal</option>
              <option value="Open Source">Open Source</option>
            </select>
          </div>

          <textarea
            required
            rows={2}
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="What did you build, debug, or optimize?"
            className="w-full rounded-2xl bg-white/5 border border-white/10 p-3.5 text-xs text-[#EAE7E1] focus:outline-none focus:border-white/40"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              placeholder="Metric (e.g. p95 620ms -> 24ms)"
              className="rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1] focus:outline-none focus:border-white/40"
            />
            <input
              type="text"
              value={stackInput}
              onChange={(e) => setStackInput(e.target.value)}
              placeholder="Stack (TypeScript, Redis...)"
              className="rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1] focus:outline-none focus:border-white/40"
            />
          </div>

          {preview && (
            <div className="rounded-2xl bg-black/60 border border-white/10 p-3.5 space-y-1">
              <div className="flex justify-between text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                <span>XYZ Preview</span>
                <span className="text-[#EAE7E1]">{preview.score}/100</span>
              </div>
              <p className="text-xs font-mono text-[#EAE7E1] leading-relaxed">{preview.xyzBullet}</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
