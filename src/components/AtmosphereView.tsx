import { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Play,
  RotateCcw,
  Upload,
  Zap,
} from 'lucide-react';
import { DEFAULT_ASCII_PYTHON_CODE, PYTHON_VISUAL_PRESETS } from '../lib/storage';
import type { PyodideStatus } from '../lib/pyodideEngine';
import { BUILTIN_SCENES, RAMP_PRESETS } from '../lib/types';
import type {
  AsciiSceneId,
  AtmosphereSettings,
  AtmosphereSubPage,
  MouseMode,
  OwnerSession,
  VaultData,
} from '../lib/types';

interface AtmosphereViewProps {
  subPage: AtmosphereSubPage;
  onChangeSubPage: (sub: AtmosphereSubPage) => void;
  settings: AtmosphereSettings;
  pyodideStatus: PyodideStatus;
  customImageName: string | null;
  vault: VaultData;
  session: OwnerSession;
  onUpdateSettings: (patch: Partial<AtmosphereSettings>, triggerGlitch?: boolean) => void;
  onUploadCustomImage: (file: File) => void;
  onTriggerGlitch: () => void;
  onRunPythonVisual: (code: string) => Promise<{ ok: boolean; error?: string; durationMs: number }>;
  onCopyAsciiFrame: () => void;
  onDownloadPng: () => void;
  onImportVault: (next: VaultData) => void;
  onSessionRotated: (next: OwnerSession) => void;
  onLogout: () => void;
  onOpenGuide: () => void;
}

const MOUSE_MODES: { id: MouseMode; label: string }[] = [
  { id: 'illuminate', label: 'Picture Grey → White' },
  { id: 'subtle', label: 'Subtle Highlight' },
];

export default function AtmosphereView({
  subPage,
  onChangeSubPage,
  settings,
  pyodideStatus,
  customImageName,
  vault,
  session,
  onUpdateSettings,
  onUploadCustomImage,
  onTriggerGlitch,
  onRunPythonVisual,
  onCopyAsciiFrame,
  onDownloadPng,
  onImportVault,
  onSessionRotated,
  onLogout,
  onOpenGuide,
}: AtmosphereViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const vaultInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pyFeedback, setPyFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [runningPy, setRunningPy] = useState(false);
  const [copiedAscii, setCopiedAscii] = useState(false);
  const [vaultFeedback, setVaultFeedback] = useState<string | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  // Custom login rotation state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(session.owner);
  const [newPassword, setNewPassword] = useState('');
  const [credFeedback, setCredFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [rotatingCreds, setRotatingCreds] = useState(false);

  const handleImageSelection = (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setUploadError('Choose a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Image must be 8 MB or smaller.');
      return;
    }
    onUploadCustomImage(file);
  };

  const handleRunPython = async () => {
    setRunningPy(true);
    const res = await onRunPythonVisual(settings.pythonVisualCode);
    setRunningPy(false);
    setPyFeedback({
      ok: res.ok,
      message: res.ok
        ? res.error || `Applied in Pyodide (${res.durationMs}ms).`
        : res.error || 'Python error.',
    });
  };

  const handleResetPython = async () => {
    onUpdateSettings({ pythonVisualCode: DEFAULT_ASCII_PYTHON_CODE });
    const res = await onRunPythonVisual(DEFAULT_ASCII_PYTHON_CODE);
    setPyFeedback({
      ok: res.ok,
      message: res.ok ? 'Default Python engine restored.' : res.error || 'Reset failed.',
    });
  };

  const handleCopyAscii = () => {
    onCopyAsciiFrame();
    setCopiedAscii(true);
    window.setTimeout(() => setCopiedAscii(false), 1500);
  };

  const handleExportVault = () => {
    const blob = new Blob([JSON.stringify(vault, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashpro-software-edition-vault-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setVaultFeedback('Exported DashPro Vault JSON.');
  };

  const handleImportVaultFile = async (file: File | undefined) => {
    if (!file) return;
    setVaultFeedback(null);
    if (file.size > 512 * 1024) {
      setVaultFeedback('Vault exceeds 512 KB.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as VaultData;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.proofs)) {
        setVaultFeedback('Invalid Vault JSON.');
        return;
      }
      try {
        const resp = await fetch('/api/vault/validate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: text,
        });
        if (!resp.ok) {
          setVaultFeedback('Vault validation failed.');
          return;
        }
      } catch {
        // Pure static deploy continues with client validation
      }
      onImportVault(parsed);
      setVaultFeedback(
        `Restored ${parsed.proofs.length} proofs, ${parsed.taskDeadlines?.length ?? 0} task deadlines, and ${parsed.overallLogs?.length ?? 0} logs.`
      );
    } catch {
      setVaultFeedback('Invalid JSON file.');
    }
  };

  const handleRotateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rotatingCreds) return;
    setCredFeedback(null);
    setRotatingCreds(true);
    try {
      const resp = await fetch('/api/auth/credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          currentPassword,
          newUsername: newUsername.trim(),
          newPassword,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        authenticated?: boolean;
        token?: string;
        owner?: string;
        mode?: 'env' | 'claimed';
        error?: string;
      };
      if (!resp.ok || !data.authenticated || !data.token || !data.owner) {
        setCredFeedback({ ok: false, text: data.error || 'Could not update credentials.' });
      } else {
        onSessionRotated({
          token: data.token,
          owner: data.owner,
          mode: data.mode || 'claimed',
        });
        setCurrentPassword('');
        setNewPassword('');
        setCredFeedback({ ok: true, text: 'Custom owner login updated and previous tokens invalidated.' });
      }
    } catch {
      setCredFeedback({ ok: false, text: 'Network error updating credentials.' });
    } finally {
      setRotatingCreds(false);
    }
  };

  return (
    <div className="max-w-5xl w-full mx-auto space-y-6 min-w-0">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-[#EAE7E1] truncate">Atmosphere</h1>
          <div className="mt-1 text-xs text-[#A1A1AA] font-mono truncate">
            Picture-only grey → white hover · Pyodide ASCII engine
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          <div className="flex items-center gap-1 rounded-full bg-black/60 backdrop-blur-xl border border-white/10 p-1 max-w-full overflow-x-auto">
            {(
              [
                ['scenes', 'Scenes & Upload'],
                ['python', 'Python Engine'],
                ['vault', 'Vault & Security'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeSubPage(id)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

      {/* Sub-Page 1: Scenes & Custom Upload */}
      {subPage === 'scenes' && (
        <section className="rounded-3xl bg-black/56 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-6 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#A1A1AA]">
              Switch scene or drop any image to convert into monochrome ASCII
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => handleImageSelection(e.target.files?.[0])}
                className="hidden"
              />
              <button
                type="button"
                onClick={onTriggerGlitch}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs bg-white/10 text-[#EAE7E1] hover:bg-white/15 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                Glitch
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Image
              </button>
            </div>
          </div>

          {uploadError && <div className="text-xs text-red-300">{uploadError}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BUILTIN_SCENES.map((scene) => {
              const active = settings.sceneId === scene.id;
              const imgFailed = failedThumbIds[scene.id];
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => onUpdateSettings({ sceneId: scene.id as AsciiSceneId }, true)}
                  className={`text-left rounded-2xl overflow-hidden border transition-all cursor-pointer ${
                    active
                      ? 'border-[#FFFFFF] bg-white/10'
                      : 'border-white/10 bg-black/45 hover:border-white/30'
                  }`}
                >
                  <div className="aspect-video bg-black overflow-hidden">
                    {scene.imageUrl && !imgFailed ? (
                      <img
                        src={scene.imageUrl}
                        alt={scene.label}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedThumbIds((p) => ({ ...p, [scene.id]: true }))}
                        className="w-full h-full object-cover opacity-90"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-white/10 via-black to-black font-mono text-[10px] text-[#A1A1AA] px-3 text-center">
                        {scene.kind === 'procedural' ? 'procedural_field()' : scene.label}
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <div className="text-xs font-medium text-[#EAE7E1] truncate">{scene.label}</div>
                    <div className="text-[11px] text-[#A1A1AA] truncate">{scene.subtitle}</div>
                  </div>
                </button>
              );
            })}

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleImageSelection(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-2xl border border-dashed p-4 flex flex-col justify-between ${
                settings.sceneId === 'custom'
                  ? 'border-[#FFFFFF] bg-white/10'
                  : 'border-white/15 bg-black/40 hover:border-white/35'
              }`}
            >
              <div>
                <div className="text-xs font-medium text-[#EAE7E1]">Custom Upload</div>
                <p className="mt-1 text-[11px] text-[#A1A1AA] truncate">
                  {customImageName || 'Drop PNG / JPG / WebP'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 w-full py-1.5 rounded-full text-xs bg-white/10 text-[#EAE7E1] hover:bg-white/20 cursor-pointer"
              >
                {customImageName ? 'Replace' : 'Browse'}
              </button>
            </div>
          </div>

          {/* Quick Fine-Tuning Strip */}
          <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="flex justify-between mb-1 text-[#A1A1AA]">
                <span>Cell Size</span>
                <span className="font-mono tabular-nums text-[#EAE7E1]">{settings.cellSize}px</span>
              </div>
              <input
                type="range"
                min={9}
                max={18}
                step={1}
                value={settings.cellSize}
                onChange={(e) => onUpdateSettings({ cellSize: Number(e.target.value) })}
                className="w-full accent-[#FFFFFF] cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1 text-[#A1A1AA]">
                <span>Hover Radius</span>
                <span className="font-mono tabular-nums text-[#EAE7E1]">{settings.mouseRadius}px</span>
              </div>
              <input
                type="range"
                min={80}
                max={280}
                step={5}
                value={settings.mouseRadius}
                onChange={(e) => onUpdateSettings({ mouseRadius: Number(e.target.value) })}
                className="w-full accent-[#FFFFFF] cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1 text-[#A1A1AA]">
                <span>Visibility</span>
                <span className="font-mono tabular-nums text-[#EAE7E1]">
                  {Math.round(settings.backdropOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.05}
                value={settings.backdropOpacity}
                onChange={(e) => onUpdateSettings({ backdropOpacity: Number(e.target.value) })}
                className="w-full accent-[#FFFFFF] cursor-pointer"
              />
            </div>
            <div className="flex items-end justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyAscii}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-[#EAE7E1] hover:bg-white/15 cursor-pointer"
              >
                {copiedAscii ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedAscii ? 'Copied' : 'ASCII'}
              </button>
              <button
                type="button"
                onClick={onDownloadPng}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-[#EAE7E1] hover:bg-white/15 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Sub-Page 2: Python Engine & Ramp Controls */}
      {subPage === 'python' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0 overflow-hidden">
          <div className="lg:col-span-4 space-y-5 min-w-0">
            <div className="space-y-2 min-w-0">
              <div className="text-xs text-[#A1A1AA]">Hover Mode</div>
              <div className="flex flex-col gap-1.5 min-w-0">
                {MOUSE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateSettings({ mouseMode: m.id })}
                    className={`px-3.5 py-2 rounded-full text-left text-xs transition-colors truncate cursor-pointer ${
                      settings.mouseMode === m.id
                        ? 'bg-[#FFFFFF] text-black font-medium'
                        : 'bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 text-xs min-w-0">
              <div>
                <div className="flex justify-between gap-2 mb-1 text-[#A1A1AA]">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums text-[#EAE7E1]">
                    {settings.contrast.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={2.2}
                  step={0.05}
                  value={settings.contrast}
                  onChange={(e) => onUpdateSettings({ contrast: Number(e.target.value) })}
                  className="w-full accent-[#FFFFFF] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between gap-2 mb-1 text-[#A1A1AA]">
                  <span>Gamma</span>
                  <span className="font-mono tabular-nums text-[#EAE7E1]">
                    {settings.gamma.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={settings.gamma}
                  onChange={(e) => onUpdateSettings({ gamma: Number(e.target.value) })}
                  className="w-full accent-[#FFFFFF] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between gap-2 mb-1 text-[#A1A1AA]">
                  <span>Glitch Strength</span>
                  <span className="font-mono tabular-nums text-[#EAE7E1]">
                    {Math.round(settings.glitchIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={settings.glitchIntensity}
                  onChange={(e) => onUpdateSettings({ glitchIntensity: Number(e.target.value) })}
                  className="w-full accent-[#FFFFFF] cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[#A1A1AA]">Auto-Morph</span>
                <select
                  value={settings.autoMorphSeconds}
                  onChange={(e) => onUpdateSettings({ autoMorphSeconds: Number(e.target.value) })}
                  className="rounded-full bg-white/5 border border-white/10 px-3 py-1 text-xs font-mono text-[#EAE7E1]"
                >
                  <option value={0}>Manual</option>
                  <option value={15}>15s</option>
                  <option value={30}>30s</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10 min-w-0">
              <div className="text-xs text-[#A1A1AA]">Character Ramp</div>
              <div className="flex flex-wrap gap-1.5">
                {RAMP_PRESETS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ramp: r.ramp })}
                    className={`px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap cursor-pointer ${
                      settings.ramp === r.ramp
                        ? 'bg-[#FFFFFF] text-black font-medium'
                        : 'bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={settings.ramp}
                onChange={(e) => onUpdateSettings({ ramp: e.target.value })}
                spellCheck={false}
                className="w-full min-w-0 rounded-full bg-white/5 border border-white/10 px-3.5 py-1.5 text-xs font-mono text-[#EAE7E1]"
              />
            </div>
          </div>

          <div className="lg:col-span-8 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap gap-1.5 min-w-0">
                {PYTHON_VISUAL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={async () => {
                      onUpdateSettings({ pythonVisualCode: preset.code }, true);
                      const res = await onRunPythonVisual(preset.code);
                      setPyFeedback({
                        ok: res.ok,
                        message: res.ok ? `Loaded ${preset.label}` : res.error || 'Error',
                      });
                    }}
                    className="px-3 py-1 rounded-full text-xs bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF] whitespace-nowrap cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetPython}
                  aria-label="Restore default Python"
                  className="p-2 rounded-full bg-white/5 text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRunPython}
                  disabled={runningPy}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {runningPy ? 'Running...' : 'Run Python'}
                </button>
              </div>
            </div>

            <textarea
              value={settings.pythonVisualCode}
              onChange={(e) => onUpdateSettings({ pythonVisualCode: e.target.value })}
              rows={15}
              spellCheck={false}
              className="w-full max-w-full min-w-0 rounded-2xl bg-black/65 border border-white/10 p-4 text-xs font-mono text-[#EAE7E1] leading-relaxed focus:outline-none focus:border-white/40"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono min-w-0">
              <span className="text-[#A1A1AA] truncate">
                {pyodideStatus === 'ready'
                  ? 'Pyodide Python 3 active'
                  : pyodideStatus === 'loading'
                  ? 'Loading Pyodide...'
                  : 'Offline mirror'}
              </span>
              {pyFeedback && (
                <span className={`break-words ${pyFeedback.ok ? 'text-[#EAE7E1]' : 'text-red-300'}`}>
                  {pyFeedback.message}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Sub-Page 3: Vault, Security & GitHub/Vercel Deploy */}
      {subPage === 'vault' && (
        <section className="rounded-3xl bg-black/58 backdrop-blur-xl border border-white/10 p-5 sm:p-8 space-y-8 min-w-0 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 min-w-0">
            <div className="space-y-4 min-w-0">
              <h2 className="text-base font-semibold text-[#EAE7E1]">Local Vault Backup</h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed break-words">
                Zero database required. Export or restore your entire DashPro: Software Edition workspace as a single JSON file.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportVault}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-[#FFFFFF] text-black hover:bg-[#EAE7E1] whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <input
                  ref={vaultInputRef}
                  type="file"
                  accept="application/json"
                  onChange={(e) => handleImportVaultFile(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => vaultInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs bg-white/10 text-[#EAE7E1] hover:bg-white/15 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import JSON
                </button>
              </div>
              {vaultFeedback && <div className="text-xs font-mono text-[#EAE7E1] break-words">{vaultFeedback}</div>}
            </div>

            <div className="space-y-4 lg:border-l lg:border-white/10 lg:pl-8 min-w-0">
              <h2 className="text-base font-semibold text-[#EAE7E1]">GitHub & Node Deploy</h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed break-words">
                Includes <code className="text-[#EAE7E1]">README.md</code>,{' '}
                <code className="text-[#EAE7E1]">CONTEXT.md</code>,{' '}
                <code className="text-[#EAE7E1]">DEPLOYMENT.md</code>, and{' '}
                <code className="text-[#EAE7E1]">server.ts</code>.
              </p>
              <pre className="w-full max-w-full rounded-2xl bg-black/65 border border-white/10 p-3.5 text-xs font-mono text-[#EAE7E1] overflow-x-auto">
{`npm run build
DASHPRO_OWNER_USERNAME=you DASHPRO_OWNER_PASSWORD=... NODE_ENV=production npm start`}
              </pre>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#EAE7E1] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 shrink-0" />
                  Owner Access & Custom Login
                </h2>
                <div className="mt-1 text-xs text-[#A1A1AA] font-mono break-words">
                  Signed in as <span className="text-[#EAE7E1]">{session.owner}</span> ·{' '}
                  {session.mode === 'env' ? 'Environment secrets enforced' : 'Interactive claimed login'}
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs bg-white/10 text-[#EAE7E1] hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Lock Workspace
              </button>
            </div>

            {session.mode === 'env' ? (
              <p className="text-xs text-[#A1A1AA] leading-relaxed break-words">
                Credentials are managed via server environment variables (<code className="text-[#EAE7E1]">DASHPRO_OWNER_USERNAME</code> and <code className="text-[#EAE7E1]">DASHPRO_OWNER_PASSWORD</code>) and cannot be altered from the browser.
              </p>
            ) : (
              <form
                onSubmit={handleRotateCredentials}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-w-0"
                autoComplete="off"
              >
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  aria-label="Current password"
                  className="sm:col-span-3 min-w-0 rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="New login handle"
                  aria-label="New login handle"
                  className="sm:col-span-3 min-w-0 rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 10 chars)"
                  aria-label="New password"
                  className="sm:col-span-4 min-w-0 rounded-full bg-white/5 border border-white/10 px-4 py-2 text-xs text-[#EAE7E1]"
                />
                <button
                  type="submit"
                  disabled={rotatingCreds}
                  className="sm:col-span-2 rounded-full bg-[#FFFFFF] text-black text-xs font-medium py-2 hover:bg-[#EAE7E1] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {rotatingCreds ? 'Saving...' : 'Update'}
                </button>
              </form>
            )}

            {credFeedback && (
              <div
                className={`text-xs font-mono break-words ${
                  credFeedback.ok ? 'text-[#EAE7E1]' : 'text-red-300'
                }`}
              >
                {credFeedback.text}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
