import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import AsciiBackdrop from './components/AsciiBackdrop';
import type { AsciiSnapshotApi } from './components/AsciiBackdrop';
import OwnerAuthGate from './components/OwnerAuthGate';
import { DEFAULT_ATMOSPHERE } from './lib/storage';
import type { AtmosphereSettings, OwnerSession } from './lib/types';

const LazyWorkspaceShell = lazy(() => import('./components/WorkspaceShell'));

export default function App() {
  // Strictly in-memory session token — never persisted to localStorage or sessionStorage
  const [session, setSession] = useState<OwnerSession | null>(null);
  const [atmosphere, setAtmosphere] = useState<AtmosphereSettings>(DEFAULT_ATMOSPHERE);
  const [stageFullBackdrop, setStageFullBackdrop] = useState(true);
  const [glitchSignal, setGlitchSignal] = useState(0);
  const [pythonCodeVersion, setPythonCodeVersion] = useState(0);
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [customImageName, setCustomImageName] = useState<string | null>(null);
  const snapshotApiRef = useRef<AsciiSnapshotApi | null>(null);

  useEffect(() => {
    document.title = 'DashPro: Software Edition';
  }, []);

  useEffect(() => {
    return () => {
      if (customImageUrl) URL.revokeObjectURL(customImageUrl);
    };
  }, [customImageUrl]);

  const handleAuthenticated = useCallback((nextSession: OwnerSession) => {
    setSession(nextSession);
    setGlitchSignal((n) => n + 1);
  }, []);

  const handleSessionChange = useCallback((next: OwnerSession | null) => {
    setSession(next);
    if (!next) {
      setAtmosphere(DEFAULT_ATMOSPHERE);
      setStageFullBackdrop(true);
    }
  }, []);

  const handleAtmosphereSync = useCallback(
    (nextSettings: AtmosphereSettings, isStage: boolean) => {
      setAtmosphere(nextSettings);
      setStageFullBackdrop(isStage);
    },
    []
  );

  const handleUploadCustomImage = useCallback((file: File) => {
    const nextUrl = URL.createObjectURL(file);
    setCustomImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setCustomImageName(file.name);
  }, []);

  const handleTriggerGlitch = useCallback(() => {
    setGlitchSignal((n) => n + 1);
  }, []);

  const handlePythonCodeCompiled = useCallback(() => {
    setPythonCodeVersion((v) => v + 1);
  }, []);

  const handleCopyAsciiFrame = useCallback(() => {
    const txt = snapshotApiRef.current?.captureText() || '';
    if (txt) navigator.clipboard.writeText(txt);
  }, []);

  const handleDownloadPng = useCallback(() => {
    const url = snapshotApiRef.current?.capturePngDataUrl();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashpro-software-edition-${atmosphere.sceneId}.png`;
    a.click();
  }, [atmosphere.sceneId]);

  const effectiveSettings =
    !session || stageFullBackdrop
      ? { ...atmosphere, backdropOpacity: Math.max(0.84, atmosphere.backdropOpacity) }
      : atmosphere;

  return (
    <div className="min-h-screen w-full max-w-full bg-black text-[#EAE7E1] relative overflow-x-clip">
      <AsciiBackdrop
        settings={effectiveSettings}
        customImageUrl={session ? customImageUrl : null}
        glitchSignal={glitchSignal}
        pythonCodeVersion={pythonCodeVersion}
        onRegisterSnapshot={(api) => {
          snapshotApiRef.current = api;
        }}
      />

      {!session ? (
        <OwnerAuthGate onAuthenticated={handleAuthenticated} />
      ) : (
        <Suspense
          fallback={
            <div className="relative z-10 min-h-screen w-full flex items-center justify-center px-4 text-xs font-mono text-[#A1A1AA]">
              Unlocking DashPro: Software Edition...
            </div>
          }
        >
          <LazyWorkspaceShell
            session={session}
            customImageName={customImageName}
            onSessionChange={handleSessionChange}
            onAtmosphereSync={handleAtmosphereSync}
            onUploadCustomImage={handleUploadCustomImage}
            onTriggerGlitch={handleTriggerGlitch}
            onPythonCodeCompiled={handlePythonCodeCompiled}
            onCopyAsciiFrame={handleCopyAsciiFrame}
            onDownloadPng={handleDownloadPng}
          />
        </Suspense>
      )}
    </div>
  );
}
