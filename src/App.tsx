import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookScene,
  type CameraPresetId,
  type LightingMoodId,
  type OwlWingFlapSource,
  type TroyAudioProximityState,
  type TwilightOwlState,
  type WeatherOverlayMode,
} from './book/BookScene';
import { buildSpreadMetas, INITIAL_LEAVES, type BookLeafSpec } from './book/bookData';
import { isPortraitMobileViewport } from './book/bookMath';
import { cycleWeatherOverlayMode } from './book/weatherOverlayMath';
import {
  deleteSavedCustomLeaf,
  loadSavedCustomLeaves,
  saveCustomLeaf,
} from './book/customStorage';
import { AddContentModal } from './components/AddContentModal';
import { ControlDock } from './components/ControlDock';

const INITIAL_SPREAD = 2; // Start open on the cinema diary spread («Мне не больно» & «Служебный роман»)

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BookScene | null>(null);

  const [leaves, setLeaves] = useState<BookLeafSpec[]>(INITIAL_LEAVES);
  const [currentSpread, setCurrentSpread] = useState<number>(INITIAL_SPREAD);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>(() =>
    typeof window !== 'undefined' && isPortraitMobileViewport(window.innerWidth, window.innerHeight)
      ? 'reading-left'
      : 'studio',
  );
  const [lightingMood, setLightingMood] = useState<LightingMoodId>('lamp');
  const [bloodMoon, setBloodMoon] = useState<boolean>(false);
  const [weatherMode, setWeatherMode] = useState<WeatherOverlayMode>('none');
  const [curtainsClosed, setCurtainsClosed] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [pageAudioCount, setPageAudioCount] = useState<number>(0);
  const [troyAudioState, setTroyAudioState] = useState<TroyAudioProximityState>('silent');
  const [twilightOwlState, setTwilightOwlState] = useState<TwilightOwlState>('away');
  const [owlIdleAttention, setOwlIdleAttention] = useState<boolean>(false);
  const [owlWingFlapping, setOwlWingFlapping] = useState<boolean>(false);
  const [owlWingFlapCount, setOwlWingFlapCount] = useState<number>(0);
  const [owlWingFlapSource, setOwlWingFlapSource] = useState<OwlWingFlapSource>('none');
  const [owlInteractionCount, setOwlInteractionCount] = useState<number>(0);
  const [lastOwlReaction, setLastOwlReaction] = useState<string>('none');
  const [rightShadeAlive, setRightShadeAlive] = useState<boolean>(false);
  const [rightShadeClicks, setRightShadeClicks] = useState<number>(0);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const canEditPages = useMemo(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('edit') === '1',
    [],
  );

  const spreadMetas = useMemo(() => buildSpreadMetas(leaves), [leaves]);
  const activeMeta = spreadMetas[currentSpread] ?? spreadMetas[0];

  const customLeaves = useMemo(
    () =>
      leaves
        .map((spec, idx) => ({ spec, spreadIndex: idx }))
        .filter(({ spec }) => Boolean(spec.isCustom)),
    [leaves],
  );

  // Mount Three.js WebGLRenderer and scene exactly once, then restore any IndexedDB custom pages
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    let cancelled = false;

    const bookScene = new BookScene(mount, INITIAL_LEAVES, INITIAL_SPREAD, {
      onSpreadChange: (spread) => {
        setCurrentSpread(spread);
      },
      onCameraPresetChange: (preset) => {
        setCameraPreset(preset);
      },
      onLightingMoodChange: (mood) => {
        setLightingMood(mood);
      },
      onBloodMoonChange: (active) => {
        setBloodMoon(active);
      },
      onCurtainsChange: (closed) => {
        setCurtainsClosed(closed);
      },
      onTroyAudioStateChange: (state) => {
        setTroyAudioState(state);
      },
      onTwilightOwlStateChange: (state) => {
        setTwilightOwlState(state);
      },
      onOwlIdleAttentionChange: (attentive) => {
        setOwlIdleAttention(attentive);
      },
      onOwlWingFlapChange: (active, count, source) => {
        setOwlWingFlapping(active);
        setOwlWingFlapCount(count);
        setOwlWingFlapSource(source);
      },
      onOwlInteraction: (count, kind) => {
        setOwlInteractionCount(count);
        setLastOwlReaction(kind);
      },
      onRightShadeAliveChange: (alive, clicks) => {
        setRightShadeAlive(alive);
        setRightShadeClicks(clicks);
      },
      onPageAudioPlay: (count) => {
        setPageAudioCount(count);
      },
      onWebGLContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    sceneRef.current = bookScene;

    void loadSavedCustomLeaves().then((saved) => {
      if (cancelled || saved.length === 0) return;
      saved.forEach((spec) => {
        bookScene.insertLeaf(spec, false);
      });
      setLeaves((prev) => {
        const copy = [...prev];
        const insertAt = Math.max(1, copy.length - 1);
        copy.splice(insertAt, 0, ...saved);
        return copy;
      });
    });

    return () => {
      cancelled = true;
      bookScene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleSelectSpread = useCallback((spread: number) => {
    sceneRef.current?.goToSpread(spread, true);
  }, []);

  const handlePrev = useCallback(() => {
    sceneRef.current?.stepReadingPage('prev');
  }, []);

  const handleNext = useCallback(() => {
    sceneRef.current?.stepReadingPage('next');
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPresetId) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const handleLightingMood = useCallback((mood: LightingMoodId) => {
    setLightingMood(mood);
    sceneRef.current?.setLightingMood(mood);
  }, []);

  const handleWeatherMode = useCallback((mode: WeatherOverlayMode) => {
    setWeatherMode(mode);
    sceneRef.current?.setWeatherOverlay(mode);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      sceneRef.current?.setAudioEnabled(next);
      return next;
    });
  }, []);

  const handleToggleCurtains = useCallback(() => {
    const next = sceneRef.current?.toggleCurtains();
    if (typeof next === 'boolean') {
      setCurtainsClosed(next);
    }
  }, []);

  const handleCreateCustomLeaf = useCallback((spec: BookLeafSpec) => {
    sceneRef.current?.insertLeaf(spec, true);
    setLeaves((prev) => {
      const copy = [...prev];
      copy.splice(Math.max(1, copy.length - 1), 0, spec);
      return copy;
    });
    void saveCustomLeaf(spec);
  }, []);

  const handleRemoveCustomLeaf = useCallback((id: string) => {
    const removed = sceneRef.current?.removeLeafById(id);
    if (removed) {
      setLeaves((prev) => prev.filter((leaf) => leaf.id !== id));
      void deleteSavedCustomLeaf(id);
    }
  }, []);

  // Global keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (addModalOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        sceneRef.current?.nextSpread();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        sceneRef.current?.prevSpread();
      } else if (e.key === 'Home') {
        e.preventDefault();
        sceneRef.current?.goToSpread(0, true);
      } else if (e.key === 'End') {
        e.preventDefault();
        sceneRef.current?.goToSpread(leaves.length, true);
      } else if (e.key === '1') {
        handleCameraPreset('studio');
      } else if (e.key === '2') {
        handleCameraPreset('reading');
      } else if (e.key === '3') {
        handleCameraPreset('binding');
      } else if (e.key === '4') {
        handleCameraPreset('plush');
      } else if (e.key === '5') {
        handleCameraPreset('frame');
      } else if (e.key === '6') {
        handleCameraPreset('troy');
      } else if (e.key === '7') {
        handleCameraPreset('window-right');
      } else if (e.key === '8') {
        handleCameraPreset('owl');
      } else if (e.key === '9') {
        handleCameraPreset('moon');
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'с' || e.key === 'С') {
        handleToggleCurtains();
      } else if (e.key === 'w' || e.key === 'W' || e.key === 'ц' || e.key === 'Ц') {
        setWeatherMode((prev) => {
          const next = cycleWeatherOverlayMode(prev);
          sceneRef.current?.setWeatherOverlay(next);
          return next;
        });
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        setHudCollapsed((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addModalOpen, handleCameraPreset, handleToggleCurtains, leaves.length]);

  return (
    <main
      className="relative w-full h-full overflow-hidden bg-[#150f0c]"
      data-spread={currentSpread}
      data-total-spreads={spreadMetas.length - 1}
      data-camera-preset={cameraPreset}
      data-lighting={lightingMood}
      data-moon-visible={String(lightingMood === 'twilight')}
      data-twilight-stars={String(lightingMood === 'twilight')}
      data-blood-moon={String(bloodMoon)}
      data-right-window-shade={String(lightingMood === 'twilight' && bloodMoon)}
      data-right-shade-alive={String(rightShadeAlive)}
      data-right-shade-clicks={rightShadeClicks}
      data-weather={weatherMode}
      data-troy-audio={troyAudioState}
      data-twilight-owl={twilightOwlState}
      data-owl-idle-attention={String(owlIdleAttention)}
      data-owl-wing-flap={String(owlWingFlapping)}
      data-owl-wing-flap-count={owlWingFlapCount}
      data-owl-wing-flap-source={owlWingFlapSource}
      data-owl-interactions={owlInteractionCount}
      data-owl-reaction={lastOwlReaction}
      data-audio-enabled={String(audioEnabled)}
      data-page-audio-count={pageAudioCount}
      data-curtains={curtainsClosed ? 'closed' : 'open'}
      data-hud-collapsed={String(hudCollapsed)}
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full touch-none"
        aria-label="Интерактивная 3D-книга. Листайте страницы касанием, клавишами стрелок или перетаскивайте сцену."
      />

      {/* Subtle crimson Blood Moon atmosphere vignette (pointer-events-none, zero backdrop-filter) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[5] transition-opacity duration-500 ${
          bloodMoon ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(165, 16, 22, 0.08) 0%, rgba(128, 10, 18, 0.24) 64%, rgba(56, 3, 8, 0.52) 100%)',
        }}
      />

      {/* Minimal Top-Left Editorial Title (clean, zero clutter) */}
      <header
        className={`fixed top-0 left-0 right-0 z-10 pointer-events-none px-3.5 sm:px-6 pb-5 bg-gradient-to-b from-[#140e0a]/62 via-[#140e0a]/24 to-transparent transition-opacity duration-200 ${
          hudCollapsed ? 'opacity-0' : 'opacity-100'
        }`}
        style={{ paddingTop: 'max(0.65rem, env(safe-area-inset-top))' }}
      >
        <h1 className="font-editorial text-lg sm:text-3xl font-semibold tracking-tight text-[#f7f1e7] leading-tight drop-shadow-[0_2px_10px_rgba(12,8,5,0.92)] truncate">
          Дневник впечатлений
        </h1>
        <p className="mt-0.5 text-[11px] sm:text-[13px] text-[#e3d6c5] tracking-wide drop-shadow-[0_1px_8px_rgba(12,8,5,0.95)] truncate">
          <span>{activeMeta?.title}</span>
          <span className="hidden sm:inline mx-2 text-[#b9a792]" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline">{activeMeta?.subtitle}</span>
        </p>
      </header>

      {/* Subtle WebGL Context Lost Notice */}
      {contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#150f0c]/95 px-6 text-center"
        >
          <div className="max-w-sm">
            <h2 className="font-editorial text-2xl font-semibold text-[#f4ede2]">
              Контекст WebGL временно недоступен
            </h2>
            <p className="mt-2 text-sm text-[#bfb1a0]">
              Подождите секунду для восстановления 3D-сцены или обновите страницу.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <ControlDock
        currentSpread={currentSpread}
        spreadMetas={spreadMetas}
        cameraPreset={cameraPreset}
        lightingMood={lightingMood}
        weatherMode={weatherMode}
        curtainsClosed={curtainsClosed}
        audioEnabled={audioEnabled}
        collapsed={hudCollapsed}
        showAddPage={canEditPages}
        onSelectSpread={handleSelectSpread}
        onPrev={handlePrev}
        onNext={handleNext}
        onCameraPreset={handleCameraPreset}
        onLightingMood={handleLightingMood}
        onWeatherMode={handleWeatherMode}
        onToggleCurtains={handleToggleCurtains}
        onToggleAudio={handleToggleAudio}
        onToggleCollapsed={() => setHudCollapsed((prev) => !prev)}
        onOpenAddModal={() => {
          if (canEditPages) setAddModalOpen(true);
        }}
      />

      {/* New Page & Photo Content Creator Modal (hidden for guests) */}
      {canEditPages && (
        <AddContentModal
          open={addModalOpen}
          customLeaves={customLeaves}
          onClose={() => setAddModalOpen(false)}
          onCreateLeaf={handleCreateCustomLeaf}
          onJumpToSpread={handleSelectSpread}
          onRemoveCustomLeaf={handleRemoveCustomLeaf}
        />
      )}
    </main>
  );
}
