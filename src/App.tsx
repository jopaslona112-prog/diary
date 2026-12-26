import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookScene,
  type CameraPresetId,
  type GraphicsQualityMode,
  type LightingMoodId,
  type LivingAudioSourceMode,
  type LivingSpreadProfile,
  type OwlWingFlapSource,
  type SnowfallAmbientState,
  type TroyAudioProximityState,
  type TwilightOwlState,
  type WeatherOverlayMode,
  type WinterGardenBirdAudioState,
} from './book/BookScene';
import { loadSavedGraphicsQuality } from './book/performanceProfile';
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
import { getCameraViewHeading } from './components/dockState';
import { DeskGardenHud } from './components/DeskGardenHud';
import { SnowGlobeStudioHud } from './components/SnowGlobeStudioHud';
import { TroyWeatherHud } from './components/TroyWeatherHud';
import { WindowBirdHud } from './components/WindowBirdHud';
import {
  applyWindowBirdCareAction,
  decayWindowBirdCareState,
  getWindowBirdMoodSummary,
  loadWindowBirdCageStyle,
  loadWindowBirdCareState,
  loadWindowBirdCovered,
  loadWindowBirdSpecies,
  saveWindowBirdCareState,
  type BirdCageStyleId,
  type WindowBirdCareAction,
  type WindowBirdCareState,
  type WindowBirdSpeciesId,
} from './book/windowBirdMath';
import {
  loadWindowBirdAudioEnabled,
  loadWindowBirdLullabyEnabled,
} from './book/winterGardenBirdAudioMath';
import {
  loadDeskGardenState,
  setDeskGardenStickBugEnabled,
  setGardenSlotGlaze,
  setGardenSlotPlant,
  type DeskGardenState,
  type GardenSlotIndex,
  type PlantSpeciesId,
  type PotGlazeId,
} from './book/deskGardenMath';
import { getStickBugPetReactionMeta } from './book/stickBugMath';
import { resolveLivingSpreadProfile } from './book/livingPagesMath';
import { clampAudioVolume, DEFAULT_AUDIO_VOLUME } from './book/paperAudioMath';
import {
  MAX_TREE_ORNAMENTS,
  ORNAMENT_PALETTE,
  generateBalancedOrnamentSlot,
  loadSnowGlobeState,
  type OrnamentKind,
  type SnowGlobeState,
  type SnowmanAccessoryId,
  type SnowmanArmsId,
  type SnowmanEyesId,
  type SnowmanHatId,
  type SnowmanNoseId,
  type SnowmanScarfId,
  type SnowmanStage,
  type TreeBeadsId,
  type TreeGarlandId,
  type TreeSkirtId,
  type TreeStage,
  type TreeTopperId,
} from './book/snowGlobeMath';

const INITIAL_SPREAD = 2; // Start open on the cinema diary spread («Мне не больно» & «Служебный роман»)
const VOLUME_STORAGE_KEY = 'diary-master-volume';

function loadSavedAudioVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_AUDIO_VOLUME;
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return DEFAULT_AUDIO_VOLUME;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampAudioVolume(parsed) : DEFAULT_AUDIO_VOLUME;
  } catch {
    return DEFAULT_AUDIO_VOLUME;
  }
}

function persistAudioVolume(volume: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, clampAudioVolume(volume).toFixed(2));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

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
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQualityMode>(() =>
    loadSavedGraphicsQuality(),
  );
  const [bloodMoon, setBloodMoon] = useState<boolean>(false);
  const [weatherMode, setWeatherMode] = useState<WeatherOverlayMode>('none');
  const [curtainsClosed, setCurtainsClosed] = useState<boolean>(false);
  const [napoleonClickCount, setNapoleonClickCount] = useState<number>(0);
  const [bookshelfClickCount, setBookshelfClickCount] = useState<number>(0);
  const [santaClickCount, setSantaClickCount] = useState<number>(0);
  const [bookshelfGarlandMode, setBookshelfGarlandMode] = useState<string>('cozy-twinkle');
  const [roomEasterEggToast, setRoomEasterEggToast] = useState<{
    id: number;
    source: 'napoleon' | 'bookshelf' | 'santa';
    caption: string;
  } | null>(null);
  const roomToastTimerRef = useRef<number | null>(null);
  const roomToastSeqRef = useRef<number>(0);
  const [audioVolume, setAudioVolume] = useState<number>(() => loadSavedAudioVolume());
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => loadSavedAudioVolume() > 0.005);
  const lastNonZeroVolumeRef = useRef<number>(
    audioVolume > 0.05 ? audioVolume : DEFAULT_AUDIO_VOLUME,
  );
  const initialAudioRef = useRef<{ volume: number; enabled: boolean }>({
    volume: audioVolume,
    enabled: audioEnabled,
  });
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
  const [pageAlive, setPageAlive] = useState<boolean>(false);
  const [livingProfile, setLivingProfile] = useState<LivingSpreadProfile | null>(() =>
    resolveLivingSpreadProfile(INITIAL_SPREAD, INITIAL_LEAVES.length, 0),
  );
  const [livingMusicSteps, setLivingMusicSteps] = useState<number>(0);
  const [livingAudioSource, setLivingAudioSource] = useState<LivingAudioSourceMode>('silent');
  const [spotifyEmbedOpen, setSpotifyEmbedOpen] = useState<boolean>(false);
  const [snowGlobeOpen, setSnowGlobeOpen] = useState<boolean>(false);
  const [snowfallAmbientState, setSnowfallAmbientState] = useState<SnowfallAmbientState>('silent');
  const [snowGlobeState, setSnowGlobeState] = useState<SnowGlobeState>(() => loadSnowGlobeState());
  const [snowGlobeTab, setSnowGlobeTab] = useState<'tree' | 'snowman'>('tree');
  const [ornamentToolMode, setOrnamentToolMode] = useState<'place' | 'remove'>('place');
  const [ornamentKind, setOrnamentKind] = useState<OrnamentKind>('bauble');
  const [ornamentColor, setOrnamentColor] = useState<string>(ORNAMENT_PALETTE[0].hex);
  const ornamentSeqRef = useRef<number>(0);
  const [deskGardenState, setDeskGardenState] = useState<DeskGardenState>(() =>
    loadDeskGardenState(),
  );
  const [selectedGardenSlot, setSelectedGardenSlot] = useState<GardenSlotIndex>(1);
  const [gardenPanelOpen, setGardenPanelOpen] = useState<boolean>(false);
  const [gardenPotClickSeq, setGardenPotClickSeq] = useState<number>(0);
  const [stickBugPetCount, setStickBugPetCount] = useState<number>(0);
  const [stickBugReaction, setStickBugReaction] = useState<string>('idle');
  const [stickBugCaption, setStickBugCaption] = useState<string | null>(null);
  const stickBugCaptionTimerRef = useRef<number | null>(null);
  const [windowBirdSpecies, setWindowBirdSpecies] = useState<WindowBirdSpeciesId>(() =>
    loadWindowBirdSpecies(),
  );
  const [windowBirdCageStyle, setWindowBirdCageStyle] = useState<BirdCageStyleId>(() =>
    loadWindowBirdCageStyle(),
  );
  const [windowBirdAudioEnabled, setWindowBirdAudioEnabled] = useState<boolean>(() =>
    loadWindowBirdAudioEnabled(),
  );
  const [windowBirdLullabyEnabled, setWindowBirdLullabyEnabled] = useState<boolean>(() =>
    loadWindowBirdLullabyEnabled(),
  );
  const [windowBirdCovered, setWindowBirdCovered] = useState<boolean>(() =>
    loadWindowBirdCovered(),
  );
  const [windowBirdDoorOpen, setWindowBirdDoorOpen] = useState<boolean>(() => !loadWindowBirdCovered());
  const [windowBirdCare, setWindowBirdCare] = useState<WindowBirdCareState>(() =>
    loadWindowBirdCareState(),
  );
  const [birdAudioState, setBirdAudioState] = useState<WinterGardenBirdAudioState>('silent');
  const [birdPhraseCount, setBirdPhraseCount] = useState<number>(0);
  const [birdTrillCount, setBirdTrillCount] = useState<number>(0);
  const [birdLastTrillKind, setBirdLastTrillKind] = useState<string>('none');
  const [birdAudioSpecies, setBirdAudioSpecies] = useState<WindowBirdSpeciesId>(() =>
    loadWindowBirdSpecies(),
  );
  const [windowBirdPanelOpen, setWindowBirdPanelOpen] = useState<boolean>(false);
  const [trafficActiveCount, setTrafficActiveCount] = useState<number>(1);
  const [trafficBackCount, setTrafficBackCount] = useState<number>(0);
  const [trafficRightCount, setTrafficRightCount] = useState<number>(0);
  const [trafficLeadZone, setTrafficLeadZone] = useState<string>('approach-back');
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [sceneInitError, setSceneInitError] = useState<string | null>(null);
  const [cameraTransitionSeq, setCameraTransitionSeq] = useState<number>(0);
  const prevViewStateRef = useRef<{ preset: CameraPresetId; snowGlobeOpen: boolean }>({
    preset: cameraPreset,
    snowGlobeOpen: false,
  });

  useEffect(() => {
    const prev = prevViewStateRef.current;
    if (prev.preset !== cameraPreset || (prev.snowGlobeOpen && !snowGlobeOpen)) {
      setCameraTransitionSeq((seq) => seq + 1);
    }
    prevViewStateRef.current = { preset: cameraPreset, snowGlobeOpen };
  }, [cameraPreset, snowGlobeOpen]);

  const canEditPages = useMemo(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('edit') === '1',
    [],
  );

  const spreadMetas = useMemo(() => buildSpreadMetas(leaves), [leaves]);
  const activeMeta = spreadMetas[currentSpread] ?? spreadMetas[0];
  const viewHeading = useMemo(
    () => getCameraViewHeading(cameraPreset, activeMeta),
    [cameraPreset, activeMeta],
  );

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
    setSceneInitError(null);

    let bookScene: BookScene;
    try {
      bookScene = new BookScene(mount, INITIAL_LEAVES, INITIAL_SPREAD, {
      onSpreadChange: (spread) => {
        setCurrentSpread(spread);
      },
      onCameraPresetChange: (preset) => {
        setCameraPreset(preset);
        if (preset !== 'garden') {
          setGardenPanelOpen(false);
          sceneRef.current?.setSelectedGardenSlot(null);
        }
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
      onPageAliveChange: (alive, profile) => {
        setPageAlive(alive);
        setLivingProfile(profile);
        if (!alive || !profile?.spotifyEmbedUrl) {
          setSpotifyEmbedOpen(false);
          sceneRef.current?.setSpotifyEmbedOpen(false);
        }
      },
      onLivingMusicStep: (stepCount, sourceMode) => {
        setLivingMusicSteps(stepCount);
        setLivingAudioSource(sourceMode);
      },
      onPageAudioPlay: (count) => {
        setPageAudioCount(count);
      },
      onSnowGlobeModeChange: (open) => {
        setSnowGlobeOpen(open);
        if (open) {
          setWindowBirdPanelOpen(false);
        }
      },
      onSnowGlobeStateChange: (nextState) => {
        setSnowGlobeState(nextState);
      },
      onSnowGlobeFocusTab: (tab) => {
        setSnowGlobeTab(tab);
      },
      onSnowfallAmbientStateChange: (state) => {
        setSnowfallAmbientState(state);
      },
      onGardenPotSelect: (slotIndex) => {
        setSelectedGardenSlot(slotIndex);
        setGardenPanelOpen(true);
        setWindowBirdPanelOpen(false);
        setGardenPotClickSeq((n) => n + 1);
      },
      onStickBugPet: (count, reaction) => {
        setStickBugPetCount(count);
        setStickBugReaction(reaction);
        setStickBugCaption(getStickBugPetReactionMeta(reaction).labelRu);
        if (stickBugCaptionTimerRef.current !== null) {
          window.clearTimeout(stickBugCaptionTimerRef.current);
        }
        stickBugCaptionTimerRef.current = window.setTimeout(() => {
          setStickBugCaption(null);
          stickBugCaptionTimerRef.current = null;
        }, 2500);
      },
      onWindowBirdClick: () => {
        setGardenPanelOpen(false);
        sceneRef.current?.setSelectedGardenSlot(null);
        setWindowBirdPanelOpen((prev) => !prev);
      },
      onWindowBirdDirectPet: () => {
        setWindowBirdCare((prev) => {
          const next = applyWindowBirdCareAction(prev, 'pet');
          saveWindowBirdCareState(next);
          const mood = getWindowBirdMoodSummary(next, false);
          sceneRef.current?.syncWindowBirdCareVisuals(mood.seedFillLevel, mood.waterSparkle);
          return next;
        });
      },
      onWindowBirdCoveredChange: (covered) => {
        setWindowBirdCovered(covered);
      },
      onWindowBirdDoorChange: (open) => {
        setWindowBirdDoorOpen(open);
      },
      onWindowBirdAudioStateChange: (state) => {
        setBirdAudioState(state);
      },
      onWindowBirdAudioPhrase: (count, species) => {
        setBirdPhraseCount(count);
        setBirdAudioSpecies(species);
      },
      onWindowBirdTrill: (count, kind, species) => {
        setBirdTrillCount(count);
        setBirdLastTrillKind(kind);
        setBirdAudioSpecies(species);
      },
      onWindowBirdFloorDishCare: (action) => {
        setWindowBirdCare((prev) => {
          const next = applyWindowBirdCareAction(prev, action);
          saveWindowBirdCareState(next);
          const mood = getWindowBirdMoodSummary(next, false);
          sceneRef.current?.syncWindowBirdCareVisuals(mood.seedFillLevel, mood.waterSparkle);
          return next;
        });
      },
      onCourtyardTrafficChange: (snapshot) => {
        setTrafficActiveCount(snapshot.activeCount);
        setTrafficBackCount(snapshot.backWindowCount);
        setTrafficRightCount(snapshot.rightWindowCount);
        setTrafficLeadZone(snapshot.leadCarZone);
      },
      onRoomEasterEgg: ({ source, caption, detail }) => {
        if (source === 'napoleon') {
          setNapoleonClickCount((n) => n + 1);
        } else if (source === 'santa') {
          setSantaClickCount((n) => n + 1);
        } else {
          setBookshelfClickCount((n) => n + 1);
          setBookshelfGarlandMode(detail);
        }
        const id = ++roomToastSeqRef.current;
        setRoomEasterEggToast({ id, source, caption });
        if (roomToastTimerRef.current !== null) {
          window.clearTimeout(roomToastTimerRef.current);
        }
        roomToastTimerRef.current = window.setTimeout(() => {
          setRoomEasterEggToast(null);
          roomToastTimerRef.current = null;
        }, 3400);
      },
      onWebGLContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось инициализировать 3D-сцену WebGL';
      setSceneInitError(msg);
      return;
    }
    sceneRef.current = bookScene;
    bookScene.setAudioVolume(initialAudioRef.current.volume);
    bookScene.setAudioEnabled(initialAudioRef.current.enabled, false);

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
      if (stickBugCaptionTimerRef.current !== null) {
        window.clearTimeout(stickBugCaptionTimerRef.current);
        stickBugCaptionTimerRef.current = null;
      }
      if (roomToastTimerRef.current !== null) {
        window.clearTimeout(roomToastTimerRef.current);
        roomToastTimerRef.current = null;
      }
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
    if (preset === 'garden') {
      setGardenPanelOpen(true);
      sceneRef.current?.setSelectedGardenSlot(selectedGardenSlot);
    } else {
      setGardenPanelOpen(false);
      sceneRef.current?.setSelectedGardenSlot(null);
    }
  }, [selectedGardenSlot]);

  const handleSelectGardenSlot = useCallback((slot: GardenSlotIndex) => {
    setSelectedGardenSlot(slot);
    sceneRef.current?.setSelectedGardenSlot(slot);
  }, []);

  const handleGardenPlantChange = useCallback(
    (slot: GardenSlotIndex, plant: PlantSpeciesId) => {
      setDeskGardenState((prev) => {
        const next = setGardenSlotPlant(prev, slot, plant);
        sceneRef.current?.updateDeskGardenState(next, slot, true);
        return next;
      });
    },
    [],
  );

  const handleGardenGlazeChange = useCallback(
    (slot: GardenSlotIndex, glaze: PotGlazeId) => {
      setDeskGardenState((prev) => {
        const next = setGardenSlotGlaze(prev, slot, glaze);
        sceneRef.current?.updateDeskGardenState(next, slot, true);
        return next;
      });
    },
    [],
  );

  const handleToggleStickBug = useCallback(() => {
    setDeskGardenState((prev) => {
      const next = setDeskGardenStickBugEnabled(prev, !prev.stickBugEnabled);
      sceneRef.current?.updateDeskGardenState(next, null, false);
      return next;
    });
  }, []);

  const handleOpenGardenPanel = useCallback(() => {
    setWindowBirdPanelOpen(false);
    setGardenPanelOpen(true);
    sceneRef.current?.setSelectedGardenSlot(selectedGardenSlot);
  }, [selectedGardenSlot]);

  const handleCloseGardenPanel = useCallback(() => {
    setGardenPanelOpen(false);
    sceneRef.current?.setSelectedGardenSlot(null);
  }, []);

  const handleSelectWindowBirdSpecies = useCallback((species: WindowBirdSpeciesId) => {
    setWindowBirdSpecies(species);
    setBirdAudioSpecies(species);
    sceneRef.current?.setWindowBirdSpecies(species);
  }, []);

  const handleSelectWindowBirdCageStyle = useCallback((style: BirdCageStyleId) => {
    setWindowBirdCageStyle(style);
    sceneRef.current?.setWindowBirdCageStyle(style);
  }, []);

  const handleToggleWindowBirdAudio = useCallback(() => {
    setWindowBirdAudioEnabled((prev) => {
      const next = !prev;
      sceneRef.current?.setWindowBirdAudioEnabled(next);
      return next;
    });
  }, []);

  const handleToggleWindowBirdLullaby = useCallback(() => {
    setWindowBirdLullabyEnabled((prev) => {
      const next = !prev;
      sceneRef.current?.setWindowBirdLullabyEnabled(next);
      return next;
    });
  }, []);

  const handleToggleWindowBirdCover = useCallback(() => {
    setWindowBirdCovered((prev) => {
      const next = !prev;
      sceneRef.current?.setWindowBirdCovered(next);
      return next;
    });
  }, []);

  const handleToggleWindowBirdDoor = useCallback(() => {
    if (windowBirdCovered) return;
    const isOpen = sceneRef.current?.toggleWindowBirdDoor();
    if (typeof isOpen === 'boolean') {
      setWindowBirdDoorOpen(isOpen);
    }
  }, [windowBirdCovered]);

  const handleRingWindowBirdBell = useCallback(() => {
    if (windowBirdCovered) return;
    sceneRef.current?.ringWindowBirdBell();
  }, [windowBirdCovered]);

  const handlePushWindowBirdSwing = useCallback(() => {
    if (windowBirdCovered) return;
    sceneRef.current?.pushWindowBirdSwing();
  }, [windowBirdCovered]);

  const handleTriggerWindowBirdTreat = useCallback(() => {
    if (windowBirdCovered) return;
    setWindowBirdCare((prev) => {
      const next = applyWindowBirdCareAction(prev, 'feed');
      saveWindowBirdCareState(next);
      const mood = getWindowBirdMoodSummary(next, false, windowBirdLullabyEnabled);
      sceneRef.current?.syncWindowBirdCareVisuals(mood.seedFillLevel, mood.waterSparkle);
      return next;
    });
    sceneRef.current?.triggerWindowBirdTreat();
  }, [windowBirdCovered, windowBirdLullabyEnabled]);

  const handleTriggerWindowBirdBath = useCallback(() => {
    if (windowBirdCovered) return;
    setWindowBirdCare((prev) => {
      const next = applyWindowBirdCareAction(prev, 'groom');
      saveWindowBirdCareState(next);
      const mood = getWindowBirdMoodSummary(next, false, windowBirdLullabyEnabled);
      sceneRef.current?.syncWindowBirdCareVisuals(mood.seedFillLevel, mood.waterSparkle);
      return next;
    });
    sceneRef.current?.triggerWindowBirdBath();
  }, [windowBirdCovered, windowBirdLullabyEnabled]);

  const handleWindowBirdCareAction = useCallback(
    (action: WindowBirdCareAction) => {
      if (windowBirdCovered) return;
      setWindowBirdCare((prev) => {
        const next = applyWindowBirdCareAction(prev, action);
        saveWindowBirdCareState(next);
        const mood = getWindowBirdMoodSummary(next, false, windowBirdLullabyEnabled);
        sceneRef.current?.performWindowBirdCare(action, mood.seedFillLevel, mood.waterSparkle);
        return next;
      });
    },
    [windowBirdCovered, windowBirdLullabyEnabled],
  );

  // Ultra-gentle background care drift while the bird is awake
  useEffect(() => {
    if (windowBirdCovered) return;
    const intervalId = window.setInterval(() => {
      setWindowBirdCare((prev) => {
        const next = decayWindowBirdCareState(prev, 60, false);
        if (next === prev) return prev;
        saveWindowBirdCareState(next);
        const mood = getWindowBirdMoodSummary(next, false, windowBirdLullabyEnabled);
        sceneRef.current?.syncWindowBirdCareVisuals(mood.seedFillLevel, mood.waterSparkle);
        return next;
      });
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [windowBirdCovered, windowBirdLullabyEnabled]);

  const handleCloseWindowBirdPanel = useCallback(() => {
    setWindowBirdPanelOpen(false);
  }, []);

  const handleFocusWindowBird = useCallback(() => {
    handleCameraPreset('bird');
  }, [handleCameraPreset]);

  const handleTriggerWindowBirdFlight = useCallback(() => {
    if (windowBirdCovered) return;
    sceneRef.current?.triggerWindowBirdFlight();
  }, [windowBirdCovered]);

  const handleLightingMood = useCallback((mood: LightingMoodId) => {
    setLightingMood(mood);
    sceneRef.current?.setLightingMood(mood);
  }, []);

  const handleGraphicsQualityChange = useCallback((mode: GraphicsQualityMode) => {
    setGraphicsQuality(mode);
    sceneRef.current?.setGraphicsQuality(mode);
  }, []);

  const handleWeatherMode = useCallback((mode: WeatherOverlayMode) => {
    setWeatherMode(mode);
    sceneRef.current?.setWeatherOverlay(mode);
  }, []);

  const handleVolumeChange = useCallback((nextVolume: number) => {
    const clamped = clampAudioVolume(nextVolume);
    if (clamped > 0.005) {
      lastNonZeroVolumeRef.current = clamped;
    }
    const enabled = clamped > 0.005;
    setAudioVolume(clamped);
    setAudioEnabled(enabled);
    persistAudioVolume(clamped);
    sceneRef.current?.setAudioVolume(clamped);
    sceneRef.current?.setAudioEnabled(enabled);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next && audioVolume <= 0.005) {
        const restored =
          lastNonZeroVolumeRef.current > 0.05 ? lastNonZeroVolumeRef.current : DEFAULT_AUDIO_VOLUME;
        setAudioVolume(restored);
        persistAudioVolume(restored);
        sceneRef.current?.setAudioVolume(restored);
      }
      sceneRef.current?.setAudioEnabled(next);
      return next;
    });
  }, [audioVolume]);

  const handleToggleCurtains = useCallback(() => {
    const next = sceneRef.current?.toggleCurtains();
    if (typeof next === 'boolean') {
      setCurtainsClosed(next);
    }
  }, []);

  const handleTogglePageAlive = useCallback(() => {
    const next = sceneRef.current?.togglePageAlive();
    if (typeof next === 'boolean') {
      setPageAlive(next);
      if (!next) {
        setSpotifyEmbedOpen(false);
        sceneRef.current?.setSpotifyEmbedOpen(false);
      }
    }
  }, []);

  const handleToggleSpotifyEmbed = useCallback(() => {
    setSpotifyEmbedOpen((prev) => {
      const next = !prev;
      sceneRef.current?.setSpotifyEmbedOpen(next);
      return next;
    });
  }, []);

  const handleToggleCinemaTrack = useCallback(() => {
    sceneRef.current?.toggleCinemaTrack();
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

  const handleEnterSnowGlobe = useCallback(() => {
    sceneRef.current?.enterSnowGlobe();
  }, []);

  const handleExitSnowGlobe = useCallback(() => {
    sceneRef.current?.exitSnowGlobe(true);
  }, []);

  const commitSnowGlobeUpdate = useCallback(
    (
      updater: (prev: SnowGlobeState) => SnowGlobeState,
      options?: { playSound?: 'none' | 'snow' | 'chime'; bounceSnowman?: boolean; scoopMound?: boolean },
    ) => {
      setSnowGlobeState((prev) => {
        const next = updater(prev);
        sceneRef.current?.updateSnowGlobeState(next, options);
        return next;
      });
    },
    [],
  );

  const handleChangeOrnamentToolMode = useCallback((mode: 'place' | 'remove') => {
    setOrnamentToolMode(mode);
    sceneRef.current?.setOrnamentToolMode(mode);
  }, []);

  const handleSelectOrnamentBrush = useCallback((kind: OrnamentKind, color: string) => {
    setOrnamentKind(kind);
    setOrnamentColor(color);
    sceneRef.current?.setOrnamentBrush(kind, color);
  }, []);

  const handleSetTreeStage = useCallback(
    (stage: TreeStage) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, tree: { ...prev.tree, stage } }),
        { playSound: 'chime' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetTreeSkirt = useCallback(
    (skirt: TreeSkirtId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, tree: { ...prev.tree, skirt } }),
        { playSound: 'snow' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleAddAutoOrnament = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => {
        if (prev.tree.stage === 0 || prev.tree.ornaments.length >= MAX_TREE_ORNAMENTS) return prev;
        const seq = ++ornamentSeqRef.current;
        const slot = generateBalancedOrnamentSlot(prev.tree.ornaments, prev.tree.ornaments.length + seq);
        return {
          ...prev,
          tree: {
            ...prev.tree,
            ornaments: [
              ...prev.tree.ornaments,
              {
                id: `hud-orn-${Date.now()}-${seq}`,
                kind: ornamentKind,
                color: ornamentColor,
                heightNorm: slot.heightNorm,
                angleRad: slot.angleRad,
                scale: 0.96 + (seq % 3) * 0.07,
              },
            ],
          },
        };
      },
      { playSound: 'chime' },
    );
  }, [commitSnowGlobeUpdate, ornamentColor, ornamentKind]);

  const handleUndoOrnament = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => ({
        ...prev,
        tree: { ...prev.tree, ornaments: prev.tree.ornaments.slice(0, -1) },
      }),
      { playSound: 'none' },
    );
  }, [commitSnowGlobeUpdate]);

  const handleClearOrnaments = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => ({ ...prev, tree: { ...prev.tree, ornaments: [] } }),
      { playSound: 'none' },
    );
  }, [commitSnowGlobeUpdate]);

  const handleSetTopper = useCallback(
    (topper: TreeTopperId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, tree: { ...prev.tree, topper } }),
        { playSound: 'chime' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetGarland = useCallback(
    (garland: TreeGarlandId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, tree: { ...prev.tree, garland } }),
        { playSound: 'chime' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetBeads = useCallback(
    (beads: TreeBeadsId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, tree: { ...prev.tree, beads } }),
        { playSound: 'chime' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleToggleSnowDusting = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => ({ ...prev, tree: { ...prev.tree, snowDusting: !prev.tree.snowDusting } }),
      { playSound: 'snow' },
    );
  }, [commitSnowGlobeUpdate]);

  const handleToggleGifts = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => ({ ...prev, tree: { ...prev.tree, gifts: !prev.tree.gifts } }),
      { playSound: 'chime' },
    );
  }, [commitSnowGlobeUpdate]);

  const handleSetSnowmanStage = useCallback(
    (stage: SnowmanStage) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, stage } }),
        { playSound: 'snow', scoopMound: stage > 0, bounceSnowman: stage > 0 },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanHat = useCallback(
    (hat: SnowmanHatId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, hat } }),
        { playSound: 'snow', bounceSnowman: true },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanHatColor = useCallback(
    (hatColor: string) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, hatColor } }),
        { playSound: 'none' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanScarf = useCallback(
    (scarf: SnowmanScarfId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, scarf } }),
        { playSound: 'snow', bounceSnowman: true },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanNose = useCallback(
    (nose: SnowmanNoseId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, nose } }),
        { playSound: 'snow', bounceSnowman: true },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanEyes = useCallback(
    (eyes: SnowmanEyesId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, eyes } }),
        { playSound: 'snow', bounceSnowman: true },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanArms = useCallback(
    (arms: SnowmanArmsId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, arms } }),
        { playSound: 'snow', bounceSnowman: true },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanAccessory = useCallback(
    (accessory: SnowmanAccessoryId) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, accessory } }),
        { playSound: 'chime', bounceSnowman: true },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleSetSnowmanButtonColor = useCallback(
    (buttonColor: string) => {
      commitSnowGlobeUpdate(
        (prev) => ({ ...prev, snowman: { ...prev.snowman, buttonColor } }),
        { playSound: 'none' },
      );
    },
    [commitSnowGlobeUpdate],
  );

  const handleToggleRosyCheeks = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => ({ ...prev, snowman: { ...prev.snowman, rosyCheeks: !prev.snowman.rosyCheeks } }),
      { playSound: 'none' },
    );
  }, [commitSnowGlobeUpdate]);

  const handleToggleSnowfall = useCallback(() => {
    commitSnowGlobeUpdate(
      (prev) => ({ ...prev, snowfallEnabled: !prev.snowfallEnabled }),
      { playSound: 'snow' },
    );
  }, [commitSnowGlobeUpdate]);

  // Global keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (addModalOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (snowGlobeOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleExitSnowGlobe();
        }
        return;
      }

      if (e.key === 'Escape' && windowBirdPanelOpen) {
        e.preventDefault();
        setWindowBirdPanelOpen(false);
        return;
      }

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
      } else if (e.key === '0') {
        handleCameraPreset('bird');
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'с' || e.key === 'С') {
        handleToggleCurtains();
      } else if (e.key === 'w' || e.key === 'W' || e.key === 'ц' || e.key === 'Ц') {
        setWeatherMode((prev) => {
          const next = cycleWeatherOverlayMode(prev);
          sceneRef.current?.setWeatherOverlay(next);
          return next;
        });
      } else if (e.key === 'l' || e.key === 'L' || e.key === 'д' || e.key === 'Д') {
        handleTogglePageAlive();
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        setHudCollapsed((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addModalOpen,
    handleCameraPreset,
    handleExitSnowGlobe,
    handleToggleCurtains,
    handleTogglePageAlive,
    leaves.length,
    snowGlobeOpen,
    windowBirdPanelOpen,
  ]);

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
      data-audio-volume={Math.round((audioEnabled ? audioVolume : 0) * 100)}
      data-page-alive={String(pageAlive)}
      data-spotify-spread={String(Boolean(livingProfile?.hasSpotifyCode))}
      data-spotify-uri={pageAlive ? (livingProfile?.spotifyUri ?? 'none') : 'none'}
      data-living-track={pageAlive ? (livingProfile?.trackTitle ?? 'none') : 'none'}
      data-living-audio-source={livingAudioSource}
      data-living-music-steps={livingMusicSteps}
      data-page-audio-count={pageAudioCount}
      data-curtains={curtainsClosed ? 'closed' : 'open'}
      data-snowglobe-open={String(snowGlobeOpen)}
      data-snowglobe-snowfall={snowGlobeState.snowfallEnabled ? 'on' : 'off'}
      data-snowfall-ambient={snowfallAmbientState}
      data-snowglobe-tool={ornamentToolMode}
      data-snowglobe-tree-stage={snowGlobeState.tree.stage}
      data-snowglobe-ornaments={snowGlobeState.tree.ornaments.length}
      data-snowglobe-topper={snowGlobeState.tree.topper}
      data-snowglobe-garland={snowGlobeState.tree.garland}
      data-snowglobe-beads={snowGlobeState.tree.beads}
      data-snowglobe-snowman-stage={snowGlobeState.snowman.stage}
      data-snowglobe-hat={snowGlobeState.snowman.hat}
      data-garden-open={String(gardenPanelOpen)}
      data-garden-slot={selectedGardenSlot}
      data-garden-plants={deskGardenState.slots.map((s) => s.plant).join(',')}
      data-garden-glazes={deskGardenState.slots.map((s) => s.glaze).join(',')}
      data-garden-stickbug={deskGardenState.stickBugEnabled ? 'on' : 'off'}
      data-stickbug-pets={stickBugPetCount}
      data-stickbug-reaction={stickBugReaction}
      data-window-bird={windowBirdSpecies}
      data-window-bird-cage={windowBirdCageStyle}
      data-window-bird-open={String(windowBirdPanelOpen)}
      data-window-bird-covered={String(windowBirdCovered)}
      data-window-bird-door={windowBirdDoorOpen && !windowBirdCovered ? 'open' : 'closed'}
      data-window-bird-lullaby={String(windowBirdLullabyEnabled)}
      data-window-bird-feeds={windowBirdCare.feedCount}
      data-window-bird-pets={windowBirdCare.petCount}
      data-window-bird-cares={windowBirdCare.careCount}
      data-bird-audio={birdAudioState}
      data-bird-audio-enabled={String(windowBirdAudioEnabled)}
      data-bird-audio-species={birdAudioSpecies}
      data-bird-phrase-count={birdPhraseCount}
      data-bird-trill-count={birdTrillCount}
      data-bird-last-trill={birdLastTrillKind}
      data-traffic-active={trafficActiveCount}
      data-traffic-back={trafficBackCount}
      data-traffic-right={trafficRightCount}
      data-traffic-lead-zone={trafficLeadZone}
      data-graphics-quality={graphicsQuality}
      data-napoleon-clicks={napoleonClickCount}
      data-bookshelf-clicks={bookshelfClickCount}
      data-santa-clicks={santaClickCount}
      data-bookshelf-garland-mode={bookshelfGarlandMode}
      data-view-heading={viewHeading.title}
      data-camera-transition-seq={cameraTransitionSeq}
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

      {/* Minimal Top-Left Editorial Title (hidden while inside the snow globe alcove) */}
      {!snowGlobeOpen && (
      <header
        className={`fixed top-0 left-0 right-0 z-10 pointer-events-none px-3.5 sm:px-5 pb-3 bg-gradient-to-b from-[#120c08]/85 via-[#120c08]/42 to-transparent transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hudCollapsed ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'
        }`}
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <h1
          key={`${viewHeading.transitionKey}-${cameraTransitionSeq}`}
          className="hud-heading-enter font-editorial text-lg sm:text-2xl font-semibold tracking-tight text-[#f7f1e7] leading-tight drop-shadow-[0_2px_10px_rgba(10,6,4,0.96)] truncate"
        >
          {viewHeading.title}
        </h1>
        <p
          key={`sub-${viewHeading.transitionKey}-${cameraTransitionSeq}-${viewHeading.isBookView ? currentSpread : 'room'}`}
          className="hud-subtitle-enter mt-0.5 text-[11px] sm:text-xs text-[#ebe0d1] tracking-wide drop-shadow-[0_1px_8px_rgba(10,6,4,0.98)] flex items-center gap-1.5 min-w-0"
        >
          <span className="truncate">{viewHeading.subtitle}</span>
          {viewHeading.detail && (
            <>
              <span className="hidden md:inline text-[#c4b29d] shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="hidden md:inline truncate text-[#dfd2c0]">{viewHeading.detail}</span>
            </>
          )}
          {pageAlive && livingProfile?.trackTitle && (
            <>
              <span className="text-[#c4b29d] shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-[#7ef2a8] font-medium min-w-0 shrink">
                <svg
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className="w-3 h-3 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M13 2v8.2a2.5 2.5 0 1 1-1.5-2.3V4.6L6 5.9v5.3a2.5 2.5 0 1 1-1.5-2.3V4.5L13 2z" />
                </svg>
                <span className="truncate">{livingProfile.trackTitle}</span>
                {livingProfile.themeId === 'cinema' && (
                  <button
                    type="button"
                    onClick={handleToggleCinemaTrack}
                    aria-label="Сменить пластинку на киноразвороте"
                    className="pointer-events-auto ml-1 shrink-0 underline decoration-[#d4ad5a]/60 underline-offset-2 text-[#f0d084] hover:text-[#fff3d1] transition-colors focus-visible:outline-2 focus-visible:outline-[#d4ad5a] rounded-sm"
                  >
                    другая сторона пластинки
                  </button>
                )}
              </span>
            </>
          )}
        </p>
      </header>
      )}

      {/* Brief auto-fading poetic reaction caption when petting the stick bug (zero backdrop-filter) */}
      {stickBugCaption && deskGardenState.stickBugEnabled && !snowGlobeOpen && (
        <div
          role="status"
          aria-live="polite"
          data-testid="stickbug-reaction-caption"
          className="hud-popover-enter pointer-events-none fixed z-20 top-14 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:top-4 sm:right-5 max-w-[90vw] sm:max-w-xs rounded-xl bg-[#1a120d]/92 border border-[#d4ad5a]/35 px-3.5 py-2 text-xs sm:text-[13px] font-medium text-[#f5ebd8] shadow-[0_8px_24px_rgba(0,0,0,0.55)] text-center sm:text-left"
        >
          {stickBugCaption}
        </div>
      )}

      {/* Subtle auto-fading room Easter egg toast for Napoleon window & bookshelf (zero backdrop-filter) */}
      {roomEasterEggToast && !snowGlobeOpen && (
        <div
          key={roomEasterEggToast.id}
          role="status"
          aria-live="polite"
          data-testid="room-easter-egg-toast"
          data-easter-egg-source={roomEasterEggToast.source}
          className="hud-popover-enter pointer-events-none fixed z-20 bottom-[5.25rem] md:bottom-20 left-1/2 -translate-x-1/2 max-w-[90vw] sm:max-w-md rounded-xl bg-[#17110e]/95 border border-[#d8b878]/40 px-4 py-2 text-xs sm:text-[13px] font-medium text-[#f5ebd8] shadow-[0_10px_28px_rgba(6,4,3,0.68)] text-center"
        >
          {roomEasterEggToast.caption}
        </div>
      )}

      {/* Subtle WebGL Context Lost / Initialization Failure Notice */}
      {(contextLost || sceneInitError) && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#150f0c]/95 px-6 text-center"
        >
          <div className="max-w-sm">
            <h2 className="font-editorial text-2xl font-semibold text-[#f4ede2]">
              {sceneInitError ? 'Не удалось запустить 3D-сцену' : 'Контекст WebGL временно недоступен'}
            </h2>
            <p className="mt-2 text-sm text-[#bfb1a0]">
              {sceneInitError
                ? 'Проверьте, что в браузере включено аппаратное ускорение WebGL, и обновите страницу.'
                : 'Подождите секунду для восстановления 3D-сцены или обновите страницу.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 h-9 px-4 rounded-xl bg-[#3a2a1e] hover:bg-[#4b3626] border border-[#d6b062]/50 text-xs font-medium text-[#fbf0db] transition-colors cursor-pointer"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      )}

      {/* Contextual Enter Action when Inspecting the Desk Snow Globe Close-Up */}
      {!snowGlobeOpen && cameraPreset === 'snowglobe' && !hudCollapsed && (
        <div className="fixed inset-x-0 bottom-[5.25rem] z-20 pointer-events-none flex justify-center px-4">
          <button
            type="button"
            onClick={handleEnterSnowGlobe}
            className="hud-contextual-enter pointer-events-auto h-10 md:h-9 px-4 rounded-xl bg-[#16100d]/95 border border-[#d8b878]/55 text-[#f7eedf] hover:bg-[#2a2018] active:bg-[#32251d] text-xs font-medium tracking-wide shadow-[0_10px_28px_rgba(6,4,3,0.68)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#d6b062]"
          >
            Войти в снежный шар
          </button>
        </div>
      )}

      {/* Contextual Weather Control Strictly for the Battle of Troy Diorama */}
      {!snowGlobeOpen && cameraPreset === 'troy' && !hudCollapsed && (
        <TroyWeatherHud weatherMode={weatherMode} onWeatherMode={handleWeatherMode} />
      )}

      {/* Contextual Botanical Planting Panel when Inspecting the L-Shaped Corner Desk Garden */}
      {!snowGlobeOpen && cameraPreset === 'garden' && !hudCollapsed && (
        <DeskGardenHud
          open={gardenPanelOpen}
          state={deskGardenState}
          selectedSlot={selectedGardenSlot}
          potClickSeq={gardenPotClickSeq}
          onSelectSlot={handleSelectGardenSlot}
          onPlantChange={handleGardenPlantChange}
          onGlazeChange={handleGardenGlazeChange}
          onToggleStickBug={handleToggleStickBug}
          onOpen={handleOpenGardenPanel}
          onClose={handleCloseGardenPanel}
        />
      )}

      {/* Contextual Window Bird Species, Cage Variants, Actions & Lullaby Panel */}
      {!snowGlobeOpen && !hudCollapsed && (
        <WindowBirdHud
          open={windowBirdPanelOpen}
          species={windowBirdSpecies}
          cageStyle={windowBirdCageStyle}
          birdSongEnabled={windowBirdAudioEnabled}
          lullabyEnabled={windowBirdLullabyEnabled}
          cageCovered={windowBirdCovered}
          doorOpen={windowBirdDoorOpen && !windowBirdCovered}
          careState={windowBirdCare}
          onSelectSpecies={handleSelectWindowBirdSpecies}
          onSelectCageStyle={handleSelectWindowBirdCageStyle}
          onToggleBirdSong={handleToggleWindowBirdAudio}
          onToggleLullaby={handleToggleWindowBirdLullaby}
          onToggleCageCover={handleToggleWindowBirdCover}
          onToggleDoor={handleToggleWindowBirdDoor}
          onRingBell={handleRingWindowBirdBell}
          onPushSwing={handlePushWindowBirdSwing}
          onTriggerTreat={handleTriggerWindowBirdTreat}
          onTriggerBath={handleTriggerWindowBirdBath}
          onCareAction={handleWindowBirdCareAction}
          onTriggerFlight={handleTriggerWindowBirdFlight}
          onFocusBird={handleFocusWindowBird}
          onClose={handleCloseWindowBirdPanel}
        />
      )}

      {/* Snow Globe Alcove Customization Studio vs Desk Book Control Dock */}
      {snowGlobeOpen ? (
        <SnowGlobeStudioHud
          state={snowGlobeState}
          activeTab={snowGlobeTab}
          ornamentToolMode={ornamentToolMode}
          selectedOrnamentKind={ornamentKind}
          selectedOrnamentColor={ornamentColor}
          onChangeTab={setSnowGlobeTab}
          onChangeOrnamentToolMode={handleChangeOrnamentToolMode}
          onSelectOrnamentBrush={handleSelectOrnamentBrush}
          onSetTreeStage={handleSetTreeStage}
          onSetTreeSkirt={handleSetTreeSkirt}
          onAddAutoOrnament={handleAddAutoOrnament}
          onUndoOrnament={handleUndoOrnament}
          onClearOrnaments={handleClearOrnaments}
          onSetTopper={handleSetTopper}
          onSetGarland={handleSetGarland}
          onSetBeads={handleSetBeads}
          onToggleSnowDusting={handleToggleSnowDusting}
          onToggleGifts={handleToggleGifts}
          onSetSnowmanStage={handleSetSnowmanStage}
          onSetSnowmanHat={handleSetSnowmanHat}
          onSetSnowmanHatColor={handleSetSnowmanHatColor}
          onSetSnowmanScarf={handleSetSnowmanScarf}
          onSetSnowmanNose={handleSetSnowmanNose}
          onSetSnowmanEyes={handleSetSnowmanEyes}
          onSetSnowmanArms={handleSetSnowmanArms}
          onSetSnowmanAccessory={handleSetSnowmanAccessory}
          onSetSnowmanButtonColor={handleSetSnowmanButtonColor}
          onToggleRosyCheeks={handleToggleRosyCheeks}
          onToggleSnowfall={handleToggleSnowfall}
          onExit={handleExitSnowGlobe}
        />
      ) : (
        <ControlDock
          currentSpread={currentSpread}
          spreadMetas={spreadMetas}
          cameraPreset={cameraPreset}
          lightingMood={lightingMood}
          graphicsQuality={graphicsQuality}
          curtainsClosed={curtainsClosed}
          audioEnabled={audioEnabled}
          audioVolume={audioVolume}
          pageAlive={pageAlive}
          hasSpotifyOnSpread={Boolean(livingProfile?.hasSpotifyCode)}
          spotifyEmbedUrl={livingProfile?.spotifyEmbedUrl ?? null}
          spotifyEmbedOpen={spotifyEmbedOpen}
          collapsed={hudCollapsed}
          viewTransitionSeq={cameraTransitionSeq}
          showAddPage={canEditPages}
          onSelectSpread={handleSelectSpread}
          onPrev={handlePrev}
          onNext={handleNext}
          onTogglePageAlive={handleTogglePageAlive}
          onToggleSpotifyEmbed={handleToggleSpotifyEmbed}
          onCameraPreset={handleCameraPreset}
          onLightingMood={handleLightingMood}
          onGraphicsQualityChange={handleGraphicsQualityChange}
          onToggleCurtains={handleToggleCurtains}
          onToggleAudio={handleToggleAudio}
          onVolumeChange={handleVolumeChange}
          onToggleCollapsed={() => setHudCollapsed((prev) => !prev)}
          onOpenAddModal={() => {
            if (canEditPages) setAddModalOpen(true);
          }}
        />
      )}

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
