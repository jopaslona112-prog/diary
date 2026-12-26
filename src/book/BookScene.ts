import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PaperAudioSynth } from './audioSynth';
import { resolvePageTurnAudioTrigger } from './paperAudioMath';
import type { BookLeafSpec } from './bookData';
import {
  BOOK_DIMENSIONS,
  clampSpread,
  computeBookCenterShiftX,
  computeBookOpenFactor,
  computeBookStackMetrics,
  computeLeafStackY,
  computeLeafTargetTurn,
  computeResponsiveCameraFrame,
  computeResponsiveFov,
  evaluatePageCurlVertex,
  isPortraitMobileViewport,
  stepMobileReadingPage,
  stepSpring,
} from './bookMath';
import {
  createBookHardware,
  createBrassCornerGuards,
  createGelPen,
  createTealBinderClip,
  type BookHardware,
} from './deskProps';
import { createPlushDoll, type PlushDollRig } from './plushDoll';
import { PLUSH_DESK_PLACEMENT } from './plushGeometry';
import {
  createDeskPhotoFrame,
  FRAME_DESK_PLACEMENT,
  type PhotoFrameRig,
} from './photoFrame';
import { createCozyWindowRoom, type CozyWindowRoomRig } from './cozyWindowRoom';
import { STUDIO_BOOKSHELF_PLACEMENT } from './bookshelfGarlandMath';
import type { CourtyardTrafficSnapshot } from './courtyardTrafficRig';
import {
  CAMERA_CONTROL_LIMITS,
  evaluateTwoFingerTwistDelta,
  orbitPositionAroundTargetYaw,
  type TouchPoint2D,
} from './cameraTouchMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import {
  loadSavedGraphicsQuality,
  resolveBrowserPerformanceBudget,
  resolveGraphicsQualityBudget,
  saveGraphicsQuality,
  type GraphicsQualityMode,
  type PerformanceTier,
  type ScenePerformanceBudget,
} from './performanceProfile';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import { createTroyDiorama, type TroyDioramaRig } from './troyDiorama';
import { EXTENDED_DESK_METRICS, TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';
import { createWeatherOverlayRig, type WeatherOverlayRig } from './weatherOverlay';
import type { WeatherOverlayMode } from './weatherOverlayMath';
import { TroyBattleSpatialAudio } from './troySpatialAudio';
import type { TroyAudioProximityState } from './troySpatialAudioMath';
import {
  OWL_CAMERA_PRESET,
  STREETLAMP_LAYOUT,
  type OwlInteractionKind,
  type OwlWingFlapSource,
  type TwilightOwlState,
} from './twilightOwlMath';
import {
  BLOOD_MOON_SCENE_PALETTE,
  MOON_CAMERA_PRESET,
  resolveBloodMoonForMood,
} from './twilightMoonMath';
import type { StickBugPetReactionKind } from './stickBugMath';

export type {
  OwlInteractionKind,
  OwlWingFlapSource,
  StickBugPetReactionKind,
  TroyAudioProximityState,
  TwilightOwlState,
  WeatherOverlayMode,
};
import {
  createBookPBRTextureBundle,
  createCoverFoilPBRMaps,
  type BookPBRTextureBundle,
} from './bookPbrTextures';
import { computeGutterCreaseOcclusion, computeLeafForeEdgeTrim } from './bookRealismMath';
import {
  createContactShadowTexture,
  createFaceTexture,
  createWoodDeskTextures,
} from './proceduralTextures';
import {
  LivingPagesMusicEngine,
  type LivingAudioSourceMode,
} from './livingPagesAudio';
import {
  resolveLivingSpreadProfile,
  type CinemaTrackVariant,
  type LivingSpreadProfile,
} from './livingPagesMath';
import { createLivingPagesRig, type LivingPagesRig } from './livingPagesRig';
import { createDeskSnowGlobeRig, type DeskSnowGlobeRig } from './deskSnowGlobe';
import {
  createSnowGlobeSanctuaryRig,
  type SnowGlobeSanctuaryRig,
} from './snowGlobeSanctuary';
import {
  MAX_TREE_ORNAMENTS,
  ORNAMENT_PALETTE,
  SANCTUARY_LAYOUT,
  SNOWGLOBE_DESK_PLACEMENT,
  isCloseEnoughToEnterSnowGlobe,
  loadSnowGlobeState,
  projectLocalHitToOrnament,
  removeOrnamentById,
  saveSnowGlobeState,
  type OrnamentKind,
  type SnowGlobeState,
} from './snowGlobeMath';

import { SnowfallAmbientAudio } from './snowfallAmbientAudio';
import type { SnowfallAmbientState } from './snowfallAmbientAudioMath';
import { createDeskGardenRig, type DeskGardenRig } from './deskGarden';
import {
  CORNER_WING_METRICS,
  GARDEN_CAMERA_PRESET,
  loadDeskGardenState,
  saveDeskGardenState,
  type DeskGardenState,
  type GardenSlotIndex,
} from './deskGardenMath';
import { createWindowBirdRig, type CageInteractiveZone, type WindowBirdRig } from './windowBirdRig';
import {
  getWindowBirdMoodSummary,
  loadWindowBirdCageStyle,
  loadWindowBirdCareState,
  loadWindowBirdCovered,
  loadWindowBirdSpecies,
  saveWindowBirdCageStyle,
  saveWindowBirdCovered,
  saveWindowBirdSpecies,
  type BirdCageStyleId,
  type WindowBirdCareAction,
  type WindowBirdSpeciesId,
} from './windowBirdMath';
import { WinterGardenBirdAudio } from './winterGardenBirdAudio';
import {
  loadWindowBirdAudioEnabled,
  loadWindowBirdLullabyEnabled,
  saveWindowBirdAudioEnabled,
  saveWindowBirdLullabyEnabled,
  type BirdJoyfulTrillKind,
  type WinterGardenBirdAudioState,
} from './winterGardenBirdAudioMath';

export type {
  BirdCageStyleId,
  BirdJoyfulTrillKind,
  CinemaTrackVariant,
  DeskGardenState,
  GardenSlotIndex,
  GraphicsQualityMode,
  LivingAudioSourceMode,
  LivingSpreadProfile,
  OrnamentKind,
  SnowfallAmbientState,
  SnowGlobeState,
  WindowBirdSpeciesId,
  WinterGardenBirdAudioState,
};

export type CameraPresetId =
  | 'studio'
  | 'reading'
  | 'reading-left'
  | 'reading-right'
  | 'binding'
  | 'plush'
  | 'snowglobe'
  | 'frame'
  | 'troy'
  | 'garden'
  | 'window-right'
  | 'bird'
  | 'owl'
  | 'moon';
export type LightingMoodId = 'lamp' | 'daylight' | 'twilight';

export interface BookSceneCallbacks {
  onSpreadChange: (spread: number, totalLeaves: number) => void;
  onCameraPresetChange?: (preset: CameraPresetId) => void;
  onLightingMoodChange?: (mood: LightingMoodId) => void;
  onBloodMoonChange?: (active: boolean) => void;
  onCurtainsChange?: (closed: boolean) => void;
  onTroyAudioStateChange?: (state: TroyAudioProximityState) => void;
  onTwilightOwlStateChange?: (state: TwilightOwlState) => void;
  onOwlIdleAttentionChange?: (attentive: boolean) => void;
  onOwlWingFlapChange?: (active: boolean, count: number, source: OwlWingFlapSource) => void;
  onOwlInteraction?: (count: number, kind: Exclude<OwlInteractionKind, 'none'>) => void;
  onRightShadeAliveChange?: (alive: boolean, clickCount: number) => void;
  onPageAliveChange?: (alive: boolean, profile: LivingSpreadProfile | null) => void;
  onLivingMusicStep?: (stepCount: number, sourceMode: LivingAudioSourceMode) => void;
  onPageAudioPlay?: (count: number) => void;
  onSnowGlobeModeChange?: (open: boolean) => void;
  onSnowGlobeStateChange?: (state: SnowGlobeState) => void;
  onSnowGlobeFocusTab?: (tab: 'tree' | 'snowman') => void;
  onSnowfallAmbientStateChange?: (state: SnowfallAmbientState) => void;
  onGardenPotSelect?: (slotIndex: GardenSlotIndex) => void;
  onStickBugPet?: (count: number, reaction: StickBugPetReactionKind) => void;
  onWindowBirdClick?: () => void;
  onWindowBirdDirectPet?: () => void;
  onWindowBirdCoveredChange?: (covered: boolean) => void;
  onWindowBirdDoorChange?: (open: boolean) => void;
  onWindowBirdAudioStateChange?: (state: WinterGardenBirdAudioState) => void;
  onWindowBirdAudioPhrase?: (count: number, species: WindowBirdSpeciesId) => void;
  onWindowBirdTrill?: (
    count: number,
    kind: BirdJoyfulTrillKind,
    species: WindowBirdSpeciesId,
  ) => void;
  onWindowBirdFloorDishCare?: (action: 'feed' | 'groom') => void;
  onCourtyardTrafficChange?: (snapshot: CourtyardTrafficSnapshot) => void;
  onRoomEasterEgg?: (event: {
    source: 'napoleon' | 'bookshelf' | 'santa';
    caption: string;
    detail: string;
  }) => void;
  onWebGLContextLost?: (lost: boolean) => void;
}

interface LeafRuntime {
  spec: BookLeafSpec;
  root: THREE.Object3D;
  turn: number;
  velocity: number;
  targetTurn: number;
  hoverLift: number;
  targetHoverLift: number;
  hitMesh: THREE.Mesh;
  // Paper-only dynamic BufferGeometry references
  geometry?: THREE.BufferGeometry;
  frontMat: THREE.MeshStandardMaterial;
  backMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

const SEG_X = 28;
const SEG_Z = 14;
const VERTS_PER_SIDE = (SEG_X + 1) * (SEG_Z + 1);

/**
 * Builds a rounded-corner beveled hardcover board ExtrudeGeometry centered at
 * x in [0, coverW], y in [-thickness/2, +thickness/2], z in [-coverH/2, +coverH/2].
 */
function createRoundedCoverBoardGeometry(
  coverW: number,
  coverH: number,
  thickness: number,
): THREE.BufferGeometry {
  const bevel = 0.0055;
  const r = 0.028;
  const innerW = coverW - bevel * 2;
  const halfH = coverH * 0.5 - bevel;
  const shape = new THREE.Shape();

  // Sharp square inner spine edge (x = bevel), gently rounded outer corners (x = bevel + innerW)
  shape.moveTo(bevel, -halfH);
  shape.lineTo(bevel + innerW - r, -halfH);
  shape.quadraticCurveTo(bevel + innerW, -halfH, bevel + innerW, -halfH + r);
  shape.lineTo(bevel + innerW, halfH - r);
  shape.quadraticCurveTo(bevel + innerW, halfH, bevel + innerW - r, halfH);
  shape.lineTo(bevel, halfH);
  shape.closePath();

  const extrudeDepth = Math.max(0.01, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Rotate so shape XY lies flat in XZ and extrusion depth spans Y centered on 0
  geo.rotateX(Math.PI / 2);
  geo.translate(0, extrudeDepth * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  studio: {
    pos: [...STUDIO_BOOKSHELF_PLACEMENT.studioCameraPos],
    target: [...STUDIO_BOOKSHELF_PLACEMENT.studioCameraTarget],
  },
  reading: {
    pos: [0.0, 6.22, 0.52],
    target: [0.0, 0.10, 0.12],
  },
  'reading-left': {
    pos: [-1.10, 4.95, 0.56],
    target: [-1.10, 0.14, 0.12],
  },
  'reading-right': {
    pos: [1.10, 4.95, 0.56],
    target: [1.10, 0.14, 0.12],
  },
  binding: {
    pos: [-2.85, 2.25, 3.35],
    target: [-0.08, 0.16, 0.12],
  },
  plush: {
    pos: [1.34, 1.32, 1.72],
    target: [2.62, 0.54, -0.64],
  },
  snowglobe: {
    pos: [...SNOWGLOBE_DESK_PLACEMENT.inspectCameraPos],
    target: [...SNOWGLOBE_DESK_PLACEMENT.inspectCameraTarget],
  },
  frame: {
    pos: [-1.42, 1.08, 1.08],
    target: [-2.84, 0.48, -0.96],
  },
  troy: {
    pos: [...TROY_DIORAMA_PLACEMENT.cameraPos],
    target: [...TROY_DIORAMA_PLACEMENT.cameraTarget],
  },
  garden: {
    pos: [...GARDEN_CAMERA_PRESET.pos],
    target: [...GARDEN_CAMERA_PRESET.target],
  },
  'window-right': {
    pos: [...RIGHT_WINDOW_BOUNDS.cameraPos],
    target: [...RIGHT_WINDOW_BOUNDS.cameraTarget],
  },
  bird: {
    pos: [4.9, 0.94, 0.18],
    target: [5.96, 0.77, -1.24],
  },
  owl: {
    pos: [...OWL_CAMERA_PRESET.pos],
    target: [...OWL_CAMERA_PRESET.target],
  },
  moon: {
    pos: [...MOON_CAMERA_PRESET.pos],
    target: [...MOON_CAMERA_PRESET.target],
  },
};

const _owlNdcScratch = new THREE.Vector3();
const _owlPresetCamScratch = new THREE.Vector3(...OWL_CAMERA_PRESET.pos);

const LIGHTING_MOODS: Record<
  LightingMoodId,
  {
    bg: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    keyPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimColor: number;
    rimIntensity: number;
    exposure: number;
  }
> = {
  lamp: {
    bg: 0x1a120d,
    fogDensity: 0.022,
    keyColor: 0xffd7a8,
    keyIntensity: 1.92,
    keyPos: [3.6, 5.8, 3.6],
    hemiSky: 0xdcb48c,
    hemiGround: 0x352014,
    hemiIntensity: 0.78,
    rimColor: 0x9ec0ec,
    rimIntensity: 0.62,
    exposure: 1.04,
  },
  daylight: {
    bg: 0x2a231e,
    fogDensity: 0.016,
    keyColor: 0xfff6ea,
    keyIntensity: 2.08,
    keyPos: [-2.5, 6.8, 2.8],
    hemiSky: 0xdce8fa,
    hemiGround: 0x5c4b3d,
    hemiIntensity: 0.96,
    rimColor: 0xe6efff,
    rimIntensity: 0.58,
    exposure: 1.05,
  },
  twilight: {
    bg: 0x15101c,
    fogDensity: 0.025,
    keyColor: 0xf6b97a,
    keyIntensity: 1.72,
    keyPos: [4.2, 5.0, 2.6],
    hemiSky: 0x8286c4,
    hemiGround: 0x2b192d,
    hemiIntensity: 0.76,
    rimColor: 0x9ca4f2,
    rimIntensity: 0.88,
    exposure: 1.02,
  },
};

// Reusable module-scope math helpers (zero per-frame GC allocation)
const _mouse = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetControlsPos = new THREE.Vector3();
const _birdNdcScratch = new THREE.Vector3();
const _birdWorldCenterScratch = new THREE.Vector3();
const _birdPetCamDir = new THREE.Vector3();
const _birdPetPlane = new THREE.Plane();
const _birdPetHitScratch = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BookScene {
  private container: HTMLElement;
  private callbacks: BookSceneCallbacks;
  private isSoftwareGl: boolean;
  private detectedTier: PerformanceTier = 'desktop';
  private graphicsQualityMode: GraphicsQualityMode = 'auto';
  private maxHardwareAnisotropy = 8;
  private perfBudget!: ScenePerformanceBudget;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private audio = new PaperAudioSynth();
  private livingMusic: LivingPagesMusicEngine;
  private troyAudio = new TroyBattleSpatialAudio();
  private snowfallAmbientAudio = new SnowfallAmbientAudio();
  private winterGardenBirdAudio: WinterGardenBirdAudio;
  private userAudioEnabled = true;
  private readonly camRightVec = new THREE.Vector3();
  private lastTroyAudioState: TroyAudioProximityState = 'silent';
  private lastSnowfallAmbientState: SnowfallAmbientState = 'silent';
  private lastBirdAudioState: WinterGardenBirdAudioState = 'silent';
  private lastOwlState: TwilightOwlState = 'away';
  private lastOwlIdleAttentive = false;
  private lastOwlWingFlapping = false;
  private lastOwlWingFlapCount = 0;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private gardenLight!: THREE.PointLight;
  private fog!: THREE.FogExp2;
  private bgColor = new THREE.Color(LIGHTING_MOODS.lamp.bg);

  private bookRoot = new THREE.Group();
  private hardware!: BookHardware;
  private bookContactShadow!: THREE.Mesh;
  private plushRig?: PlushDollRig;
  private plushSquish = 0;
  private plushSquishVel = 0;
  private plushNod = 0;
  private photoFrameRig?: PhotoFrameRig;
  private windowRoomRig?: CozyWindowRoomRig;
  private troyRig?: TroyDioramaRig;
  private deskGardenRig?: DeskGardenRig;
  private windowBirdRig?: WindowBirdRig;
  private weatherRig?: WeatherOverlayRig;
  private livingRig?: LivingPagesRig;
  private deskSnowGlobeRig?: DeskSnowGlobeRig;
  private snowGlobeSanctuaryRig?: SnowGlobeSanctuaryRig;
  private snowGlobeState: SnowGlobeState = loadSnowGlobeState();
  private snowGlobeOpen = false;
  private hoveringSnowGlobe = false;
  private hoveringSanctuaryTarget = false;
  private hoveringGarden = false;
  private hoveringWindowBird = false;
  private hoveringWindowBirdRing = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private boundReducedMotionChange?: () => void;
  private ornamentBrushKind: OrnamentKind = 'bauble';
  private ornamentBrushColor: string = ORNAMENT_PALETTE[0].hex;
  private ornamentToolMode: 'place' | 'remove' = 'place';
  private ornamentIdCounter = 0;
  private pageAlive = false;
  private cinemaVariant: CinemaTrackVariant = 0;
  private lastOpenSpread = 2;
  private lastTrafficKey = '';
  private elapsedSec = 0;
  private leaves: LeafRuntime[] = [];
  private hitMeshes: THREE.Object3D[] = [];

  private bookPbr!: BookPBRTextureBundle;
  private paperRimMat!: THREE.MeshStandardMaterial;
  private ribbonSwayImpulse = 0;
  private maxAnisotropy = 4;

  private currentSpread: number;
  private lastBookOpenFactor = -1;
  private activeCameraPreset: CameraPresetId = 'studio';
  private activeLightingMood: LightingMoodId = 'lamp';
  private bloodMoonActive = false;
  private userHasOrbited = false;
  private cameraTransitionActive = false;
  private windowSweepActive = false;
  private windowSweepElapsed = 0;
  private windowSweepDuration = 0.85;
  private windowSweepStartPos = new THREE.Vector3();
  private windowSweepStartTarget = new THREE.Vector3();
  private rightWindowParallaxTarget = { x: 0, y: 0 };
  private rightWindowParallaxCurrent = { x: 0, y: 0 };
  private windowShaderParallaxTarget = { x: 0, y: 0 };
  private windowShaderParallaxCurrent = { x: 0, y: 0 };
  private rightWindowBaseCamPos = new THREE.Vector3();
  private rightWindowBaseTarget = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverRaycast = 0;
  private hoveredLeafIndex = -1;
  private hoveringPlush = false;
  private hoveringFrame = false;
  private hoveringTroy = false;
  private hoveringCurtain = false;
  private hoveringRightWindow = false;
  private hoveringOwl = false;
  private hoveringMoon = false;
  private hoveringSanta = false;
  private hoveringNapoleon = false;
  private hoveringBookshelf = false;
  private hoveringSpotify = false;
  private hoveringVinyl = false;
  private hoveringWindowBirdDirect = false;
  private pettingBird = false;
  private pettingPointerId = -1;
  private pettingDragMoved = 0;
  private pettingLastClientX = 0;
  private pettingLastClientY = 0;
  private pettingLastWorldPt = new THREE.Vector3();
  private activeTouchPts = new Map<number, TouchPoint2D>();
  private hadMultiTouch = false;

  // On-demand render scheduler with afterDraw pacing on software WebGL
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTickTime = 0;
  private disposed = false;
  private pageHidden = false;
  private leafChangedFlags = new Uint8Array(0);

  // Bound event listeners for clean teardown
  private boundResize: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerCancel: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;
  private boundVisibilityChange: () => void;

  constructor(
    container: HTMLElement,
    initialLeaves: BookLeafSpec[],
    initialSpread: number,
    callbacks: BookSceneCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio.setOnPageTurnPlayed((count) => {
      this.callbacks.onPageAudioPlay?.(count);
    });
    this.livingMusic = new LivingPagesMusicEngine(
      () => this.audio.getContext(),
      () => this.audio.unlock(),
    );
    this.livingMusic.setOnStepScheduled((count, mode) => {
      this.callbacks.onLivingMusicStep?.(count, mode);
    });
    const initialWindowBirdSpecies = loadWindowBirdSpecies();
    const initialWindowBirdAudioEnabled = loadWindowBirdAudioEnabled();
    const initialWindowBirdCovered = loadWindowBirdCovered();
    const initialWindowBirdLullaby = loadWindowBirdLullabyEnabled();
    this.winterGardenBirdAudio = new WinterGardenBirdAudio(
      initialWindowBirdSpecies,
      initialWindowBirdAudioEnabled,
      initialWindowBirdCovered,
      initialWindowBirdLullaby,
    );
    this.winterGardenBirdAudio.setOnPhraseScheduled((count, species) => {
      this.callbacks.onWindowBirdAudioPhrase?.(count, species);
    });
    this.winterGardenBirdAudio.setOnTrillPlayed((count, kind, species) => {
      this.callbacks.onWindowBirdTrill?.(count, kind, species);
    });
    this.isSoftwareGl = detectSoftwareGl();
    this.currentSpread = clampSpread(initialSpread, initialLeaves.length);
    if (this.currentSpread > 0 && this.currentSpread < initialLeaves.length) {
      this.lastOpenSpread = this.currentSpread;
    }

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.graphicsQualityMode = loadSavedGraphicsQuality();
    const detectedPreBudget = resolveBrowserPerformanceBudget(this.isSoftwareGl, width, height, 8);
    this.detectedTier = detectedPreBudget.tier;
    const preBudget = resolveGraphicsQualityBudget(
      this.graphicsQualityMode,
      this.detectedTier,
      dpr,
      8,
    );

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: preBudget.antialias,
        powerPreference: 'high-performance',
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    }
    this.maxHardwareAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.perfBudget = resolveGraphicsQualityBudget(
      this.graphicsQualityMode,
      this.detectedTier,
      dpr,
      this.maxHardwareAnisotropy,
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_MOODS.lamp.exposure;
    this.renderer.setPixelRatio(this.perfBudget.pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = this.perfBudget.enableShadows;
    this.renderer.shadowMap.type =
      this.perfBudget.shadowMapType === 'pcf' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.perfBudget.maxAnisotropy;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'book-webgl-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.FogExp2(LIGHTING_MOODS.lamp.bg, LIGHTING_MOODS.lamp.fogDensity);
    this.scene.fog = this.fog;

    // Mandatory Studio PMREM Environment Map on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Camera & Controls: portrait phones start in full-screen single-page reading focus
    // so handwritten spreads are large and legible immediately, while desktop opens on studio.
    const aspect = width / height;
    const startPortraitMobile = isPortraitMobileViewport(width, height);
    this.activeCameraPreset = startPortraitMobile ? 'reading-left' : 'studio';
    const initialClosed = this.currentSpread === 0 || this.currentSpread === initialLeaves.length;
    const initialCfg = CAMERA_PRESETS[this.activeCameraPreset];
    const initialCam = computeResponsiveCameraFrame(
      this.activeCameraPreset,
      initialCfg.pos,
      initialCfg.target,
      aspect,
      initialClosed,
    );
    this.camera = new THREE.PerspectiveCamera(initialCam.fov, aspect, 0.1, 70);
    this.camera.position.set(...initialCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialCam.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = CAMERA_CONTROL_LIMITS.minDistance;
    this.controls.maxDistance = startPortraitMobile
      ? CAMERA_CONTROL_LIMITS.maxDistancePortrait
      : CAMERA_CONTROL_LIMITS.maxDistanceDesktop;
    this.controls.minPolarAngle = CAMERA_CONTROL_LIMITS.minPolar;
    this.controls.maxPolarAngle = CAMERA_CONTROL_LIMITS.maxPolar;
    this.controls.minAzimuthAngle = CAMERA_CONTROL_LIMITS.minAzimuth;
    this.controls.maxAzimuthAngle = CAMERA_CONTROL_LIMITS.maxAzimuth;
    this.applyTouchControlsForPreset(this.activeCameraPreset, width, height);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      // Cancel scripted camera transition immediately so user orbit/pan never fights
      this.cameraTransitionActive = false;
      this.windowSweepActive = false;
      this.userHasOrbited = true;
    });
    this.controls.addEventListener('change', () => {
      if (this.snowGlobeOpen) {
        // Keep orbit cleanly framed inside the shaded snowy alcove clearing
        this.controls.target.x = Math.max(-2.1, Math.min(2.1, this.controls.target.x));
        this.controls.target.y = Math.max(0.35, Math.min(2.35, this.controls.target.y));
        this.controls.target.z = Math.max(-2.1, Math.min(2.1, this.controls.target.z));
        this.camera.position.y = Math.max(0.42, Math.min(4.8, this.camera.position.y));
        this.requestRender();
        return;
      }
      // Keep orbit target & camera safely inside the cozy study room while allowing full panoramic rotation
      this.controls.target.x = Math.max(
        CAMERA_CONTROL_LIMITS.targetXMin,
        Math.min(CAMERA_CONTROL_LIMITS.targetXMax, this.controls.target.x),
      );
      this.controls.target.y = Math.max(
        CAMERA_CONTROL_LIMITS.targetYMin,
        Math.min(CAMERA_CONTROL_LIMITS.targetYMax, this.controls.target.y),
      );
      this.controls.target.z = Math.max(
        CAMERA_CONTROL_LIMITS.targetZMin,
        Math.min(CAMERA_CONTROL_LIMITS.targetZMax, this.controls.target.z),
      );
      this.camera.position.x = Math.max(
        CAMERA_CONTROL_LIMITS.camXMin,
        Math.min(CAMERA_CONTROL_LIMITS.camXMax, this.camera.position.x),
      );
      this.camera.position.y = Math.max(
        CAMERA_CONTROL_LIMITS.camYMin,
        Math.min(CAMERA_CONTROL_LIMITS.camYMax, this.camera.position.y),
      );
      this.camera.position.z = Math.max(
        Math.max(WINDOW_ROOM_BOUNDS.wallFrontZ + 0.55, CAMERA_CONTROL_LIMITS.camZMin),
        Math.min(CAMERA_CONTROL_LIMITS.camZMax, this.camera.position.z),
      );
      this.requestRender();
    });

    this.setupLighting();
    this.setupDeskAndProps();
    this.buildBook(initialLeaves);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundPointerCancel = this.handlePointerCancel.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLContextLost?.(true);
    };
    this.boundContextRestored = () => {
      this.callbacks.onWebGLContextLost?.(false);
      this.requestRender();
    };
    this.boundVisibilityChange = () => {
      this.pageHidden = typeof document !== 'undefined' && document.hidden;
      if (this.pageHidden) {
        cancelAnimationFrame(this.frameId);
        window.clearTimeout(this.frameId);
        this.renderBusy = false;
        this.lastTickTime = 0;
      } else {
        this.lastTickTime = 0;
        this.requestRender();
      }
    };

    window.addEventListener('resize', this.boundResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.container);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibilityChange);
    }
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown, { capture: true });
    this.renderer.domElement.addEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.boundPointerCancel);
    this.renderer.domElement.addEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.requestRender();
  }

  private setupLighting(): void {
    const mood = LIGHTING_MOODS.lamp;

    this.hemiLight = new THREE.HemisphereLight(mood.hemiSky, mood.hemiGround, mood.hemiIntensity);
    this.hemiLight.position.set(0, 12, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(mood.keyColor, mood.keyIntensity);
    this.keyLight.position.set(...mood.keyPos);
    this.keyLight.castShadow = this.perfBudget.enableShadows;
    this.keyLight.shadow.mapSize.set(
      this.perfBudget.keyShadowMapSize,
      this.perfBudget.keyShadowMapSize,
    );
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 20;
    this.keyLight.shadow.camera.left = -8.4;
    this.keyLight.shadow.camera.right = 5.6;
    this.keyLight.shadow.camera.top = 7.4;
    this.keyLight.shadow.camera.bottom = -6.8;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.012;
    this.keyLight.shadow.radius = this.perfBudget.isMobile ? 1.5 : 2.5;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(mood.rimColor, mood.rimIntensity);
    this.rimLight.position.set(-4.2, 3.6, -4.4);
    this.scene.add(this.rimLight);

    // Warm unshadowed botanical corner fill illuminating the L-shaped walnut wing & planters
    this.gardenLight = new THREE.PointLight(0xffdfad, 2.2, 8.2, 1.35);
    this.gardenLight.position.set(-4.65, 2.05, 4.45);
    this.scene.add(this.gardenLight);
  }

  private setupDeskAndProps(): void {
    // 1. Warm walnut study desk extended leftward all the way flush to the left room wall
    const { map: woodMap, bumpMap: woodBump } = createWoodDeskTextures(this.maxAnisotropy);
    const deskWidth = EXTENDED_DESK_METRICS.deskWidth;
    const deskDepth = EXTENDED_DESK_METRICS.deskDepth;
    const deskThickness = EXTENDED_DESK_METRICS.deskThickness;
    const deskCenterX = EXTENDED_DESK_METRICS.deskCenterX;
    const deskCenterZ = EXTENDED_DESK_METRICS.deskCenterZ;
    const woodRepeatX = 1.65 * (deskWidth / WINDOW_ROOM_BOUNDS.deskWidth);
    woodMap.repeat.set(woodRepeatX, 1.0);
    woodBump.repeat.set(woodRepeatX, 1.0);
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.026,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(deskWidth, deskThickness, deskDepth), deskMat);
    desk.position.set(deskCenterX, -deskThickness * 0.5, deskCenterZ);
    desk.receiveShadow = true;
    this.scene.add(desk);

    // Recessed wooden desk apron & dark room floor beneath the extended walnut desktop
    const deskApronMat = new THREE.MeshStandardMaterial({
      color: 0x261710,
      roughness: 0.88,
      metalness: 0.02,
    });
    const deskApron = new THREE.Mesh(
      new THREE.BoxGeometry(deskWidth - 0.24, 0.34, deskDepth - 0.32),
      deskApronMat,
    );
    deskApron.position.set(deskCenterX, -deskThickness - 0.17, deskCenterZ);
    this.scene.add(deskApron);

    // 1a. Seamless L-shaped corner wing extending forward on the left (Troy side)
    const wingWoodMap = woodMap.clone();
    wingWoodMap.needsUpdate = true;
    wingWoodMap.center.set(0.5, 0.5);
    wingWoodMap.rotation = Math.PI / 2;
    wingWoodMap.repeat.set(0.95, 0.72);
    const wingWoodBump = woodBump.clone();
    wingWoodBump.needsUpdate = true;
    wingWoodBump.center.set(0.5, 0.5);
    wingWoodBump.rotation = Math.PI / 2;
    wingWoodBump.repeat.set(0.95, 0.72);

    const wingDeskMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wingWoodMap,
      bumpMap: wingWoodBump,
      bumpScale: 0.026,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    const wingDesk = new THREE.Mesh(
      new THREE.BoxGeometry(
        CORNER_WING_METRICS.wingWidth,
        CORNER_WING_METRICS.deskThickness,
        CORNER_WING_METRICS.wingLength,
      ),
      wingDeskMat,
    );
    wingDesk.position.set(
      CORNER_WING_METRICS.wingCenterX,
      -CORNER_WING_METRICS.deskThickness * 0.5,
      CORNER_WING_METRICS.wingCenterZ,
    );
    wingDesk.receiveShadow = true;
    this.scene.add(wingDesk);

    // Subtle handcrafted dark-walnut joinery seam molding at the L-junction
    const seamStrip = new THREE.Mesh(
      new THREE.BoxGeometry(CORNER_WING_METRICS.wingWidth - 0.02, 0.005, 0.024),
      new THREE.MeshStandardMaterial({ color: 0x3b2517, roughness: 0.72, metalness: 0.06 }),
    );
    seamStrip.position.set(CORNER_WING_METRICS.wingCenterX, 0.001, CORNER_WING_METRICS.wingBackZ);
    this.scene.add(seamStrip);

    // Matching recessed apron & front corner legs under the L-wing down to the floor (y = -1.04)
    const wingApron = new THREE.Mesh(
      new THREE.BoxGeometry(
        CORNER_WING_METRICS.wingWidth - 0.28,
        0.34,
        CORNER_WING_METRICS.wingLength - 0.22,
      ),
      deskApronMat,
    );
    wingApron.position.set(
      CORNER_WING_METRICS.wingCenterX,
      -CORNER_WING_METRICS.deskThickness - 0.17,
      CORNER_WING_METRICS.wingCenterZ - 0.06,
    );
    this.scene.add(wingApron);

    const wingLegGeo = new THREE.BoxGeometry(0.14, 0.9, 0.14);
    for (const lx of [CORNER_WING_METRICS.wingLeftX + 0.16, CORNER_WING_METRICS.wingRightX - 0.16]) {
      const wingLeg = new THREE.Mesh(wingLegGeo, deskApronMat);
      wingLeg.position.set(lx, -CORNER_WING_METRICS.deskThickness - 0.45, CORNER_WING_METRICS.wingFrontZ - 0.18);
      this.scene.add(wingLeg);
    }

    // 1a-ii. Three interactive handcrafted planters on the L-wing with bonsai in the center
    const deskGardenRig = createDeskGardenRig({
      maxAnisotropy: this.maxAnisotropy,
      isSoftwareGl: !this.perfBudget.enableDetailedPropShadows,
      initialState: loadDeskGardenState(),
    });
    this.scene.add(deskGardenRig.root);
    this.deskGardenRig = deskGardenRig;

    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(16.4, 14.0),
      new THREE.MeshStandardMaterial({
        color: 0x1d130e,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0.0, -1.04, 2.6);
    this.scene.add(floorMesh);

    // 1a-iii. Interactive floor-standing domed bronze & walnut birdcage between the desk and right window
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const initialBirdCovered = loadWindowBirdCovered();
    const initialBirdLullaby = loadWindowBirdLullabyEnabled();
    const initialBirdMood = getWindowBirdMoodSummary(
      loadWindowBirdCareState(),
      initialBirdCovered,
      initialBirdLullaby,
    );
    const windowBirdRig = createWindowBirdRig({
      initialSpecies: loadWindowBirdSpecies(),
      initialCageStyle: loadWindowBirdCageStyle(),
      initialCovered: initialBirdCovered,
      initialLullabyEnabled: initialBirdLullaby,
      initialSeedFillLevel: initialBirdMood.seedFillLevel,
      initialWaterSparkle: initialBirdMood.waterSparkle,
      maxAnisotropy: this.maxAnisotropy,
      reducedMotion: prefersReducedMotion,
      castShadows: this.perfBudget.enableDetailedPropShadows,
    });
    if (!this.perfBudget.enableDetailedPropShadows) {
      windowBirdRig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
        }
      });
    }
    this.scene.add(windowBirdRig.root);
    this.windowBirdRig = windowBirdRig;

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotionQuery = mq;
      this.boundReducedMotionChange = () => {
        this.windowBirdRig?.setReducedMotion(mq.matches);
        this.windowRoomRig?.setReducedMotion(mq.matches);
        this.requestRender();
      };
      mq.addEventListener?.('change', this.boundReducedMotionChange);
    }

    // 1b. Cozy warm-lit interior study room wall, recessed wooden window, falling snow & floating dust motes
    const windowRoomRig = createCozyWindowRoom(
      this.maxAnisotropy,
      () => {
        if (!this.disposed) this.requestRender();
      },
      this.renderer.getPixelRatio(),
      this.isSoftwareGl,
      this.perfBudget,
    );
    windowRoomRig.setStudioMode(this.activeCameraPreset === 'studio');
    windowRoomRig.setReducedMotion(prefersReducedMotion);
    this.scene.add(windowRoomRig.root);
    this.windowRoomRig = windowRoomRig;

    // 2. Contact shadow grounding beneath the book (offset +0.006 above desk so zero Z-fighting)
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.bookContactShadow = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.1), shadowMat);
    this.bookContactShadow.rotation.x = -Math.PI / 2;
    this.bookContactShadow.position.set(0, 0.006, 0.04);
    this.scene.add(this.bookContactShadow);

    // 3. Vintage tabletop photo frame with hinged rear easel stand in the upper-left corner
    const photoFrameRig = createDeskPhotoFrame(this.maxAnisotropy, () => {
      if (!this.disposed) this.requestRender();
    });
    photoFrameRig.root.position.set(FRAME_DESK_PLACEMENT.x, 0, FRAME_DESK_PLACEMENT.z);
    photoFrameRig.root.rotation.y = FRAME_DESK_PLACEMENT.rotationY;
    this.scene.add(photoFrameRig.root);
    this.photoFrameRig = photoFrameRig;

    const frameShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 0.95),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    frameShadow.rotation.x = -Math.PI / 2;
    frameShadow.rotation.z = -FRAME_DESK_PLACEMENT.rotationY;
    frameShadow.position.set(
      FRAME_DESK_PLACEMENT.x - Math.sin(FRAME_DESK_PLACEMENT.rotationY) * 0.2,
      0.007,
      FRAME_DESK_PLACEMENT.z - Math.cos(FRAME_DESK_PLACEMENT.rotationY) * 0.2,
    );
    this.scene.add(frameShadow);

    // 3b. Handcrafted miniature Battle of Troy & Trojan Horse tabletop diorama on the extended left wing
    const troyRig = createTroyDiorama(
      this.maxAnisotropy,
      this.perfBudget.enableTroySpotShadow,
      this.perfBudget.troyShadowMapSize,
    );
    troyRig.root.position.set(TROY_DIORAMA_PLACEMENT.centerX, 0, TROY_DIORAMA_PLACEMENT.centerZ);
    this.scene.add(troyRig.root);
    this.troyRig = troyRig;

    // 3c. Diorama-confined weather clouds & precipitation (none | snow | rain) mounted strictly inside Troy
    const weatherRig = createWeatherOverlayRig();
    troyRig.root.add(weatherRig.group);
    this.weatherRig = weatherRig;

    const troyShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(TROY_DIORAMA_PLACEMENT.width + 0.34, TROY_DIORAMA_PLACEMENT.depth + 0.34),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    troyShadow.rotation.x = -Math.PI / 2;
    troyShadow.position.set(TROY_DIORAMA_PLACEMENT.centerX, 0.007, TROY_DIORAMA_PLACEMENT.centerZ);
    this.scene.add(troyShadow);

    // 4. Handcrafted seated 3D chibi plush figurine nestled beside the upper-right corner of the book
    const plushRig = createPlushDoll(this.maxAnisotropy);
    plushRig.root.scale.setScalar(0.92);
    plushRig.root.position.set(PLUSH_DESK_PLACEMENT.x, 0, PLUSH_DESK_PLACEMENT.z);
    plushRig.root.rotation.y = PLUSH_DESK_PLACEMENT.rotationY;
    this.scene.add(plushRig.root);
    this.plushRig = plushRig;

    const plushShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.56, 28),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    plushShadow.rotation.x = -Math.PI / 2;
    plushShadow.position.set(PLUSH_DESK_PLACEMENT.x - 0.05, 0.007, PLUSH_DESK_PLACEMENT.z + 0.08);
    this.scene.add(plushShadow);

    // 4b. Handcrafted walnut-and-brass glass snow globe sitting cleanly to the right of the plush figurine
    const deskSnowGlobeRig = createDeskSnowGlobeRig({
      isSoftwareGl: this.isSoftwareGl,
      flakeCount: this.perfBudget.domeSnowCount,
      castShadow: this.perfBudget.enableDetailedPropShadows,
    });
    deskSnowGlobeRig.syncState(this.snowGlobeState);
    this.scene.add(deskSnowGlobeRig.group);
    this.deskSnowGlobeRig = deskSnowGlobeRig;

    // 5. Matte black gel pen resting on the lower-left desk flank
    const gelPen = createGelPen();
    gelPen.position.set(-2.78, 0, 0.72);
    gelPen.rotation.y = 0.22;
    this.scene.add(gelPen);

    const penShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 2.45),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );
    penShadow.rotation.x = -Math.PI / 2;
    penShadow.rotation.z = -0.22;
    penShadow.position.set(-2.78, 0.007, 0.72);
    this.scene.add(penShadow);

    // 6. Teal metal binder clip resting on the lower-right desk flank (homage to Photo 5)
    const binderClip = createTealBinderClip();
    binderClip.scale.setScalar(0.76);
    binderClip.position.set(2.64, 0, 0.94);
    binderClip.rotation.y = -0.46;
    this.scene.add(binderClip);

    const clipShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 24),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
    );
    clipShadow.rotation.x = -Math.PI / 2;
    clipShadow.position.set(2.64, 0.007, 0.94);
    this.scene.add(clipShadow);

    // Add book root group
    this.scene.add(this.bookRoot);
  }

  private buildBook(leafSpecs: BookLeafSpec[]): void {
    this.bookPbr = createBookPBRTextureBundle(this.maxAnisotropy);
    this.paperRimMat = new THREE.MeshStandardMaterial({
      color: 0xe6ddcc,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.14,
    });

    this.hardware = createBookHardware(this.bookPbr);
    this.bookRoot.add(this.hardware.spineGroup);

    leafSpecs.forEach((spec, idx) => {
      const runtime = this.createLeafRuntime(spec, idx, leafSpecs.length);
      this.leaves.push(runtime);
      this.bookRoot.add(runtime.root);
      this.hitMeshes.push(runtime.hitMesh);
    });

    this.livingRig = createLivingPagesRig();
    this.bookRoot.add(this.livingRig.root);

    this.syncBookTransformAndBlocks(true);
    const initialProfile = resolveLivingSpreadProfile(
      this.currentSpread,
      this.leaves.length,
      this.cinemaVariant,
    );
    this.callbacks.onPageAliveChange?.(false, initialProfile);
  }

  private createLeafRuntime(spec: BookLeafSpec, index: number, totalLeaves: number): LeafRuntime {
    const initialTurn = computeLeafTargetTurn(index, this.currentSpread);
    const disposables: Array<{ dispose: () => void }> = [];

    const onTexReady = () => {
      if (!this.disposed) this.requestRender();
    };

    const frontTex = createFaceTexture(spec.front, this.maxAnisotropy, onTexReady);
    const backTex = createFaceTexture(spec.back, this.maxAnisotropy, onTexReady);
    if (this.isSoftwareGl) {
      frontTex.generateMipmaps = false;
      frontTex.minFilter = THREE.LinearFilter;
      backTex.generateMipmaps = false;
      backTex.minFilter = THREE.LinearFilter;
    }
    disposables.push(frontTex, backTex);

    const buildFaceMaterial = (
      faceKind: BookLeafSpec['front']['kind'],
      tex: THREE.CanvasTexture,
    ): THREE.MeshStandardMaterial => {
      if (spec.isCover) {
        const hasFoil = faceKind === 'front-cover' || faceKind === 'back-cover';
        const foilMaps = hasFoil ? createCoverFoilPBRMaps(faceKind, this.maxAnisotropy) : null;
        if (foilMaps) {
          disposables.push(foilMaps.metalnessMap, foilMaps.roughnessMap);
        }
        return new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: tex,
          normalMap: this.bookPbr.linenNormal,
          normalScale: new THREE.Vector2(0.62, 0.62),
          metalnessMap: foilMaps?.metalnessMap ?? null,
          metalness: hasFoil ? 0.9 : 0.04,
          roughnessMap: foilMaps?.roughnessMap ?? this.bookPbr.linenRoughness,
          roughness: 1.0,
          sheen: 0.18,
          sheenRoughness: 0.85,
          sheenColor: new THREE.Color(0x6e418a),
          envMapIntensity: hasFoil ? 0.68 : 0.28,
          side: THREE.FrontSide,
        });
      }

      return new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        normalMap: this.bookPbr.paperNormal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: this.bookPbr.paperRoughness,
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.16,
        vertexColors: true,
        side: THREE.FrontSide,
      });
    };

    const frontMat = buildFaceMaterial(spec.front.kind, frontTex);
    const backMat = buildFaceMaterial(spec.back.kind, backTex);
    disposables.push(frontMat, backMat);

    if (spec.isCover) {
      const { pageWidth, pageHeight, coverOverhangX, coverOverhangZ, coverThickness } =
        BOOK_DIMENSIONS;
      const coverW = pageWidth + coverOverhangX;
      const coverH = pageHeight + coverOverhangZ * 2;

      const pivot = new THREE.Group();
      const boardCoreMat = new THREE.MeshPhysicalMaterial({
        color: 0x3a144f,
        normalMap: this.bookPbr.linenNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: this.bookPbr.linenRoughness,
        roughness: 0.94,
        metalness: 0.04,
        sheen: 0.18,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color(0x6e418a),
        envMapIntensity: 0.28,
      });
      disposables.push(boardCoreMat);

      const coreGeo = createRoundedCoverBoardGeometry(coverW, coverH, coverThickness);
      disposables.push(coreGeo);
      const coreMesh = new THREE.Mesh(coreGeo, boardCoreMat);
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      coreMesh.userData.leafIndex = index;
      pivot.add(coreMesh);

      // Front cover face (+Y, upright when turn = 0), inset cleanly inside beveled edge
      const faceGeo = new THREE.PlaneGeometry(coverW - 0.022, coverH - 0.022);
      disposables.push(faceGeo);

      const frontPlane = new THREE.Mesh(faceGeo, frontMat);
      frontPlane.rotation.x = -Math.PI / 2;
      frontPlane.position.set(coverW * 0.5, coverThickness * 0.5 + 0.0014, 0);
      frontPlane.receiveShadow = true;
      frontPlane.userData.leafIndex = index;
      pivot.add(frontPlane);

      // Back cover face (-Y, rotated so it becomes upright +Y when turned to PI)
      const backPlane = new THREE.Mesh(faceGeo, backMat);
      backPlane.rotation.order = 'ZYX';
      backPlane.rotation.x = -Math.PI / 2;
      backPlane.rotation.z = Math.PI;
      backPlane.position.set(coverW * 0.5, -(coverThickness * 0.5 + 0.0014), 0);
      backPlane.receiveShadow = true;
      backPlane.userData.leafIndex = index;
      pivot.add(backPlane);

      // Subtle sculpted French-joint cloth hinge ridge strictly on the outer cover face
      const outerSign = spec.front.kind === 'front-cover' ? 1 : -1;
      const jointBeadGeo = new THREE.CylinderGeometry(0.0045, 0.0045, coverH - 0.04, 8);
      jointBeadGeo.rotateX(Math.PI / 2);
      disposables.push(jointBeadGeo);
      const jointBead = new THREE.Mesh(jointBeadGeo, boardCoreMat);
      jointBead.position.set(0.092, outerSign * (coverThickness * 0.49), 0);
      pivot.add(jointBead);

      // Ornate brushed-brass corner protectors with rivets on outer corners
      const corners = createBrassCornerGuards(coverW, coverH, coverThickness, this.bookPbr);
      pivot.add(corners);

      const stackY = computeLeafStackY(index, initialTurn, totalLeaves);
      pivot.position.y = stackY;
      pivot.rotation.z = initialTurn * Math.PI;

      return {
        spec,
        root: pivot,
        turn: initialTurn,
        velocity: 0,
        targetTurn: initialTurn,
        hoverLift: 0,
        targetHoverLift: 0,
        hitMesh: coreMesh,
        frontMat,
        backMat,
        disposables,
      };
    }

    // Flexible 3D Paper Leaf with dual-face curved BufferGeometry + stitched cream edge rim
    const geometry = this.createPaperBufferGeometry();
    disposables.push(geometry);

    const mesh = new THREE.Mesh(geometry, [frontMat, backMat, this.paperRimMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.leafIndex = index;

    const runtime: LeafRuntime = {
      spec,
      root: mesh,
      turn: initialTurn,
      velocity: 0,
      targetTurn: initialTurn,
      hoverLift: 0,
      targetHoverLift: 0,
      hitMesh: mesh,
      geometry,
      frontMat,
      backMat,
      disposables,
    };

    const initialFrontTurn = computeLeafTargetTurn(0, this.currentSpread);
    const initialBackTurn = computeLeafTargetTurn(totalLeaves - 1, this.currentSpread);
    const initialOpenFactor = computeBookOpenFactor(initialFrontTurn, initialBackTurn);
    this.deformPaperLeaf(runtime, index, totalLeaves, initialOpenFactor);
    return runtime;
  }

  private createPaperBufferGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    const totalVerts = VERTS_PER_SIDE * 2;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    colors.fill(1);

    for (let iz = 0; iz <= SEG_Z; iz++) {
      const v = iz / SEG_Z;
      for (let ix = 0; ix <= SEG_X; ix++) {
        const u = ix / SEG_X;
        const idx = iz * (SEG_X + 1) + ix;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
        const bIdx = VERTS_PER_SIDE + idx;
        uvs[bIdx * 2] = 1 - u;
        uvs[bIdx * 2 + 1] = v;
      }
    }

    const indicesPerSide = SEG_X * SEG_Z * 6;
    // Closed paper perimeter rim along outer fore-edge (SEG_Z), head edge (SEG_X), tail edge (SEG_X)
    const rimIndicesCount = (SEG_Z + SEG_X * 2) * 6;
    const indices = new Uint16Array(indicesPerSide * 2 + rimIndicesCount);
    let ptr = 0;

    // Group 0: Front face triangles (+Y upward winding)
    for (let iz = 0; iz < SEG_Z; iz++) {
      for (let ix = 0; ix < SEG_X; ix++) {
        const a = iz * (SEG_X + 1) + ix;
        const b = a + 1;
        const c = a + (SEG_X + 1);
        const d = c + 1;
        indices[ptr++] = a;
        indices[ptr++] = b;
        indices[ptr++] = d;
        indices[ptr++] = a;
        indices[ptr++] = d;
        indices[ptr++] = c;
      }
    }

    // Group 1: Back face triangles (-Y winding, becomes +Y when turned onto left stack)
    for (let iz = 0; iz < SEG_Z; iz++) {
      for (let ix = 0; ix < SEG_X; ix++) {
        const a = VERTS_PER_SIDE + iz * (SEG_X + 1) + ix;
        const b = a + 1;
        const c = a + (SEG_X + 1);
        const d = c + 1;
        indices[ptr++] = a;
        indices[ptr++] = d;
        indices[ptr++] = b;
        indices[ptr++] = a;
        indices[ptr++] = c;
        indices[ptr++] = d;
      }
    }

    // Group 2: Stitched paper thickness rim connecting front & back edges
    const rimStart = ptr;
    // 2a. Outer fore-edge (ix = SEG_X)
    for (let iz = 0; iz < SEG_Z; iz++) {
      const f0 = iz * (SEG_X + 1) + SEG_X;
      const f1 = (iz + 1) * (SEG_X + 1) + SEG_X;
      const b0 = VERTS_PER_SIDE + f0;
      const b1 = VERTS_PER_SIDE + f1;
      indices[ptr++] = f0;
      indices[ptr++] = b0;
      indices[ptr++] = b1;
      indices[ptr++] = f0;
      indices[ptr++] = b1;
      indices[ptr++] = f1;
    }
    // 2b. Tail edge (iz = 0)
    for (let ix = 0; ix < SEG_X; ix++) {
      const f0 = ix;
      const f1 = ix + 1;
      const b0 = VERTS_PER_SIDE + f0;
      const b1 = VERTS_PER_SIDE + f1;
      indices[ptr++] = f0;
      indices[ptr++] = f1;
      indices[ptr++] = b1;
      indices[ptr++] = f0;
      indices[ptr++] = b1;
      indices[ptr++] = b0;
    }
    // 2c. Head edge (iz = SEG_Z)
    for (let ix = 0; ix < SEG_X; ix++) {
      const f0 = SEG_Z * (SEG_X + 1) + ix;
      const f1 = f0 + 1;
      const b0 = VERTS_PER_SIDE + f0;
      const b1 = VERTS_PER_SIDE + f1;
      indices[ptr++] = f0;
      indices[ptr++] = b1;
      indices[ptr++] = f1;
      indices[ptr++] = f0;
      indices[ptr++] = b0;
      indices[ptr++] = b1;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.clearGroups();
    geometry.addGroup(0, indicesPerSide, 0);
    geometry.addGroup(indicesPerSide, indicesPerSide, 1);
    geometry.addGroup(rimStart, ptr - rimStart, 2);
    return geometry;
  }

  private getBookOpenFactor(): number {
    if (this.leaves.length < 2) return 1;
    return computeBookOpenFactor(this.leaves[0].turn, this.leaves[this.leaves.length - 1].turn);
  }

  private deformPaperLeaf(
    leaf: LeafRuntime,
    leafIndex: number,
    totalLeaves: number,
    openFactor: number,
  ): void {
    const geometry = leaf.geometry;
    if (!geometry) return;

    const { pageWidth, pageHeight, paperHalfThickness } = BOOK_DIMENSIONS;
    const effectiveWidth = pageWidth + computeLeafForeEdgeTrim(leafIndex);
    const posAttr = geometry.attributes.position as THREE.BufferAttribute;
    const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
    const colorAttr = geometry.attributes.color as THREE.BufferAttribute;
    const stackY = computeLeafStackY(leafIndex, leaf.turn, totalLeaves);

    for (let iz = 0; iz <= SEG_Z; iz++) {
      const v = iz / SEG_Z;
      for (let ix = 0; ix <= SEG_X; ix++) {
        const u = ix / SEG_X;
        const pt = evaluatePageCurlVertex(
          u,
          v,
          leaf.turn,
          effectiveWidth,
          pageHeight,
          false,
          leaf.hoverLift,
          openFactor,
        );

        const ao = computeGutterCreaseOcclusion(u, leaf.turn, openFactor);
        // Subtle warm paper crease tint (slightly deeper sepia in the inner binding shadow)
        const aoR = ao;
        const aoG = ao * (0.985 + 0.015 * ao);
        const aoB = ao * (0.965 + 0.035 * ao);

        const idx = iz * (SEG_X + 1) + ix;
        const bIdx = VERTS_PER_SIDE + idx;

        posAttr.setXYZ(
          idx,
          pt.x + pt.nx * paperHalfThickness,
          stackY + pt.y + pt.ny * paperHalfThickness,
          pt.z,
        );
        normAttr.setXYZ(idx, pt.nx, pt.ny, pt.nz);
        colorAttr.setXYZ(idx, aoR, aoG, aoB);

        posAttr.setXYZ(
          bIdx,
          pt.x - pt.nx * paperHalfThickness,
          stackY + pt.y - pt.ny * paperHalfThickness,
          pt.z,
        );
        normAttr.setXYZ(bIdx, -pt.nx, -pt.ny, -pt.nz);
        colorAttr.setXYZ(bIdx, aoR, aoG, aoB);
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  private syncBookTransformAndBlocks(_instant: boolean): void {
    if (this.leaves.length === 0) return;
    const totalLeaves = this.leaves.length;
    const frontCoverTurn = this.leaves[0].turn;
    const backCoverTurn = this.leaves[totalLeaves - 1].turn;
    const metrics = computeBookStackMetrics(totalLeaves);
    const openFactor = computeBookOpenFactor(frontCoverTurn, backCoverTurn);

    const targetX = computeBookCenterShiftX(frontCoverTurn, backCoverTurn, BOOK_DIMENSIONS.pageWidth);
    this.bookRoot.position.x = targetX;

    // Keep contact shadow centered under the book body and scaled when closed vs open
    const openAmount = Math.max(0, Math.min(1, frontCoverTurn - backCoverTurn));
    this.bookContactShadow.position.x =
      this.bookRoot.position.x + (1 - frontCoverTurn) * 1.05 - backCoverTurn * 1.05;
    this.bookContactShadow.scale.set(0.56 + openAmount * 0.44, 1, 1);

    // Dynamically hinge the curved spine so it seals top-to-bottom cover edges when closed
    const midTurn = (frontCoverTurn + backCoverTurn) * 0.5;
    const openSpineY = metrics.bottomCoverY + 0.014;
    this.hardware.spinePivot.rotation.z = midTurn * Math.PI;
    this.hardware.spinePivot.position.y =
      metrics.closedMidY * (1 - openAmount) + openSpineY * openAmount;
    this.hardware.spinePivot.scale.y = metrics.closedThickness / this.hardware.spineBaseThickness;

    // Soft recessed gutter AO plane visible only when the book lies open
    this.hardware.gutterShadowMesh.visible = openFactor > 0.08;
    if (this.hardware.gutterShadowMesh.visible) {
      const mat = this.hardware.gutterShadowMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.56 * openFactor;
      this.hardware.gutterShadowMesh.position.y = metrics.firstPaperY - 0.004;
    }

    // Update arched left & right stacked page blocks strictly inside the physical cavity
    let leftSettled = 0;
    let rightSettled = 0;
    for (let i = 1; i < totalLeaves - 1; i++) {
      const t = this.leaves[i].turn;
      if (t > 0.94) leftSettled += (t - 0.94) / 0.06;
      if (t < 0.06) rightSettled += (0.06 - t) / 0.06;
    }

    const frontFlatOpen = frontCoverTurn > 0.96;
    const backFlatOpen = backCoverTurn < 0.04;
    const blockBottomY = metrics.bottomCoverTopY + 0.001;
    const maxBlockTopY = metrics.topCoverBottomY - 0.006;

    const leftTopY = Math.min(
      maxBlockTopY,
      metrics.firstPaperY + Math.max(0, leftSettled - 1) * metrics.paperPitch - 0.004,
    );
    const leftHeight = leftTopY - blockBottomY;
    const leftVisible = frontFlatOpen && leftSettled > 0.25 && leftHeight > 0.003;

    const rightTopY = Math.min(
      maxBlockTopY,
      metrics.firstPaperY + Math.max(0, rightSettled - 1) * metrics.paperPitch - 0.004,
    );
    const rightHeight = rightTopY - blockBottomY;
    const rightVisible = backFlatOpen && rightSettled > 0.25 && rightHeight > 0.003;

    this.hardware.updatePageBlocks(
      leftVisible,
      blockBottomY,
      Math.max(0.004, leftHeight),
      rightVisible,
      blockBottomY,
      Math.max(0.004, rightHeight),
      openFactor,
    );
  }

  public goToSpread(targetSpread: number, playAudio: boolean = true): boolean {
    const clamped = clampSpread(targetSpread, this.leaves.length);
    if (clamped === this.currentSpread) return false;

    const prevSpread = this.currentSpread;
    const audioTrigger = resolvePageTurnAudioTrigger(
      prevSpread,
      clamped,
      this.leaves.length,
      playAudio,
    );

    const movingCover =
      clamped === 0 ||
      prevSpread === 0 ||
      clamped === this.leaves.length ||
      prevSpread === this.leaves.length;

    this.currentSpread = clamped;
    if (clamped > 0 && clamped < this.leaves.length) {
      this.lastOpenSpread = clamped;
    }
    this.ribbonSwayImpulse = Math.min(1.25, this.ribbonSwayImpulse + 0.72);
    this.windowRoomRig?.notifyBookInteraction();
    this.leaves.forEach((leaf, idx) => {
      leaf.targetTurn = computeLeafTargetTurn(idx, clamped);
      leaf.targetHoverLift = 0;
    });

    if (audioTrigger) {
      this.audio.playPageTurn(audioTrigger);
    }

    // Sync living-page music & Spotify scanner across spread transitions
    const nextProfile = resolveLivingSpreadProfile(
      clamped,
      this.leaves.length,
      this.cinemaVariant,
    );
    if (!nextProfile) {
      if (this.pageAlive) {
        this.pageAlive = false;
      }
      this.livingMusic.setProfileState(false, null, false);
      this.callbacks.onPageAliveChange?.(false, null);
    } else if (this.pageAlive) {
      this.livingMusic.setProfileState(true, nextProfile, playAudio);
      if (nextProfile.hasSpotifyCode) {
        this.livingRig?.triggerSpotifyScan();
        if (playAudio) {
          this.livingMusic.playSpotifyScanChime(nextProfile.themeId);
        }
      }
      this.callbacks.onPageAliveChange?.(true, nextProfile);
    } else {
      this.callbacks.onPageAliveChange?.(false, nextProfile);
    }

    // Re-center single-page reading camera when opening/closing the book covers
    if (
      movingCover &&
      (this.activeCameraPreset === 'reading-left' || this.activeCameraPreset === 'reading-right')
    ) {
      this.glideToActivePreset();
    }

    this.callbacks.onSpreadChange(this.currentSpread, this.leaves.length);
    this.requestRender();
    return true;
  }

  public nextSpread(): boolean {
    return this.goToSpread(this.currentSpread + 1, true);
  }

  public prevSpread(): boolean {
    return this.goToSpread(this.currentSpread - 1, true);
  }

  public stepReadingPage(direction: 'next' | 'prev'): void {
    const next = stepMobileReadingPage(
      this.currentSpread,
      this.leaves.length,
      this.activeCameraPreset,
      direction,
    );
    const spreadChanged = next.spread !== this.currentSpread;
    const presetChanged = next.preset !== this.activeCameraPreset;

    if (spreadChanged) {
      this.goToSpread(next.spread, true);
    }
    if (presetChanged || (spreadChanged && (next.preset === 'reading-left' || next.preset === 'reading-right'))) {
      this.setCameraPreset(next.preset);
    }
  }

  private applyTouchControlsForPreset(_preset: CameraPresetId, width: number, height: number): void {
    const isPortrait = isPortraitMobileViewport(width, height);
    this.controls.maxDistance = isPortrait
      ? CAMERA_CONTROL_LIMITS.maxDistancePortrait
      : CAMERA_CONTROL_LIMITS.maxDistanceDesktop;
    this.controls.rotateSpeed = isPortrait ? 1.25 : 1.08;
    this.controls.panSpeed = isPortrait ? 1.05 : 0.86;
    // Always keep 1-finger orbit rotation active across every preset;
    // 2 fingers perform pan + pinch-zoom (DOLLY_PAN) AND simultaneous 2-finger twist rotation.
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
  }

  private glideToActivePreset(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    const bookClosed = this.currentSpread === 0 || this.currentSpread === this.leaves.length;
    const cfg = CAMERA_PRESETS[this.activeCameraPreset];
    const responsive = computeResponsiveCameraFrame(
      this.activeCameraPreset,
      cfg.pos,
      cfg.target,
      aspect,
      bookClosed,
    );
    this.camera.fov = responsive.fov;
    this.camera.updateProjectionMatrix();
    _targetCamPos.set(...responsive.pos);
    _targetControlsPos.set(...responsive.target);
    if (this.activeCameraPreset === 'window-right') {
      this.rightWindowBaseCamPos.copy(_targetCamPos);
      this.rightWindowBaseTarget.copy(_targetControlsPos);
    }
    this.cameraTransitionActive = true;
    this.applyTouchControlsForPreset(this.activeCameraPreset, width, height);
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.audio.unlock();
    if (this.snowGlobeOpen) {
      this.exitSnowGlobe(false);
    }
    if (preset === 'owl' || preset === 'moon') {
      if (this.activeLightingMood !== 'twilight') {
        this.setLightingMood('twilight');
        this.callbacks.onLightingMoodChange?.('twilight');
      }
      if (this.windowRoomRig?.isCurtainsClosed()) {
        this.setCurtainsClosed(false);
      }
    }
    if (preset === 'snowglobe') {
      this.deskSnowGlobeRig?.triggerShake(0.82);
    }
    if (preset === 'bird' || preset === 'window-right') {
      this.windowBirdRig?.triggerFeatherActivation(0.95);
    }
    const prevPreset = this.activeCameraPreset;
    const changed = prevPreset !== preset;
    this.activeCameraPreset = preset;
    this.windowRoomRig?.setStudioMode(preset === 'studio');
    this.userHasOrbited = false;
    this.rightWindowParallaxTarget.x = 0;
    this.rightWindowParallaxTarget.y = 0;
    this.rightWindowParallaxCurrent.x = 0;
    this.rightWindowParallaxCurrent.y = 0;
    this.glideToActivePreset();
    // Smooth curved cinematic sweep specifically between Window 1 ('studio') and Window 2 ('window-right')
    const isWindowToWindowSweep =
      (prevPreset === 'studio' && preset === 'window-right') ||
      (prevPreset === 'window-right' && preset === 'studio');
    if (isWindowToWindowSweep) {
      this.windowSweepActive = true;
      this.windowSweepElapsed = 0;
      this.windowSweepStartPos.copy(this.camera.position);
      this.windowSweepStartTarget.copy(this.controls.target);
    } else {
      this.windowSweepActive = false;
    }
    if (changed) {
      this.callbacks.onCameraPresetChange?.(preset);
    }
    this.requestRender();
  }

  public getSnowGlobeState(): SnowGlobeState {
    return this.snowGlobeState;
  }

  public isSnowGlobeOpen(): boolean {
    return this.snowGlobeOpen;
  }

  public setOrnamentBrush(kind: OrnamentKind, color: string): void {
    this.ornamentBrushKind = kind;
    this.ornamentBrushColor = color;
  }

  public setOrnamentToolMode(mode: 'place' | 'remove'): void {
    this.ornamentToolMode = mode;
  }

  private emitSnowfallAmbientState(state: SnowfallAmbientState): void {
    if (state !== this.lastSnowfallAmbientState) {
      this.lastSnowfallAmbientState = state;
      this.callbacks.onSnowfallAmbientStateChange?.(state);
    }
  }

  public updateSnowGlobeState(
    next: SnowGlobeState,
    options?: { playSound?: 'none' | 'snow' | 'chime'; bounceSnowman?: boolean; scoopMound?: boolean },
  ): void {
    const prevSnowfall = this.snowGlobeState.snowfallEnabled;
    this.snowGlobeState = next;
    saveSnowGlobeState(next);
    this.deskSnowGlobeRig?.syncState(next);
    this.snowGlobeSanctuaryRig?.syncState(next);
    if (next.snowfallEnabled && !prevSnowfall && this.snowGlobeOpen && this.userAudioEnabled) {
      this.audio.unlock();
    }
    this.emitSnowfallAmbientState(this.snowfallAmbientAudio.setSnowfallEnabled(next.snowfallEnabled));
    if (options?.scoopMound) {
      this.snowGlobeSanctuaryRig?.triggerMoundScoop();
    }
    if (options?.bounceSnowman) {
      this.snowGlobeSanctuaryRig?.triggerSnowmanCheer();
    }
    if (options?.playSound === 'snow') {
      this.audio.playSnowCrunch();
    } else if (options?.playSound === 'chime') {
      this.audio.playOrnamentChime(next.tree.ornaments.length + next.tree.stage);
    }
    this.callbacks.onSnowGlobeStateChange?.(next);
    this.requestRender();
  }

  public enterSnowGlobe(): void {
    if (this.snowGlobeOpen) return;
    this.audio.unlock();
    this.snowGlobeOpen = true;
    this.cameraTransitionActive = false;
    this.userHasOrbited = false;
    this.hoveringSnowGlobe = false;
    this.deskSnowGlobeRig?.setHovered(false);

    // Pause desk-specific audio cleanly when stepping into the quiet winter alcove
    this.troyAudio.setEnabled(false);
    this.winterGardenBirdAudio.setSnowGlobeOpen(true);
    this.emitWindowBirdAudioState('silent');
    this.snowfallAmbientAudio.setSnowfallEnabled(this.snowGlobeState.snowfallEnabled);
    this.emitSnowfallAmbientState(this.snowfallAmbientAudio.setSnowGlobeOpen(true));

    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    const isPortrait = isPortraitMobileViewport(width, height);

    this.camera.fov = isPortrait ? 54 : 44;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 8.4;
    this.controls.minPolarAngle = 0.28;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;

    const camPos = SANCTUARY_LAYOUT.cameraDefaultPos;
    const camTgt = SANCTUARY_LAYOUT.cameraDefaultTarget;
    this.camera.position.set(camPos[0], camPos[1], isPortrait ? camPos[2] + 1.35 : camPos[2]);
    this.controls.target.set(camTgt[0], camTgt[1], camTgt[2]);
    this.controls.update();

    if (!this.snowGlobeSanctuaryRig) {
      this.snowGlobeSanctuaryRig = createSnowGlobeSanctuaryRig({
        environment: this.scene.environment,
        isSoftwareGl: this.isSoftwareGl,
      });
    }
    this.snowGlobeSanctuaryRig.syncState(this.snowGlobeState);
    this.audio.playGlobePortal(true);
    this.callbacks.onSnowGlobeModeChange?.(true);
    this.requestRender();
  }

  public exitSnowGlobe(focusDeskGlobe = true): void {
    if (!this.snowGlobeOpen) return;
    this.snowGlobeOpen = false;
    this.hoveringSanctuaryTarget = false;
    this.cameraTransitionActive = false;
    this.userHasOrbited = false;
    this.emitSnowfallAmbientState(this.snowfallAmbientAudio.setSnowGlobeOpen(false));

    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const startPortraitMobile = isPortraitMobileViewport(width, height);

    this.controls.minDistance = CAMERA_CONTROL_LIMITS.minDistance;
    this.controls.maxDistance = startPortraitMobile
      ? CAMERA_CONTROL_LIMITS.maxDistancePortrait
      : CAMERA_CONTROL_LIMITS.maxDistanceDesktop;
    this.controls.minPolarAngle = CAMERA_CONTROL_LIMITS.minPolar;
    this.controls.maxPolarAngle = CAMERA_CONTROL_LIMITS.maxPolar;
    this.controls.minAzimuthAngle = CAMERA_CONTROL_LIMITS.minAzimuth;
    this.controls.maxAzimuthAngle = CAMERA_CONTROL_LIMITS.maxAzimuth;

    // Ensure the desk snow globe miniature immediately reflects every decoration made inside
    this.deskSnowGlobeRig?.syncState(this.snowGlobeState);
    this.deskSnowGlobeRig?.triggerShake(0.9);
    this.troyAudio.setEnabled(this.userAudioEnabled);
    this.winterGardenBirdAudio.setSnowGlobeOpen(false);
    this.syncTroySpatialAudio();
    this.audio.playGlobePortal(false);
    this.callbacks.onSnowGlobeModeChange?.(false);

    if (focusDeskGlobe) {
      const prevPreset = this.activeCameraPreset;
      this.activeCameraPreset = 'snowglobe';
      const aspect = width / height;
      const bookClosed = this.currentSpread === 0 || this.currentSpread === this.leaves.length;
      const cfg = CAMERA_PRESETS.snowglobe;
      const responsive = computeResponsiveCameraFrame('snowglobe', cfg.pos, cfg.target, aspect, bookClosed);
      this.camera.fov = responsive.fov;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(...responsive.pos);
      this.controls.target.set(...responsive.target);
      _targetCamPos.set(...responsive.pos);
      _targetControlsPos.set(...responsive.target);
      this.controls.update();
      if (prevPreset !== 'snowglobe') {
        this.callbacks.onCameraPresetChange?.('snowglobe');
      }
    }

    this.requestRender();
  }

  private applyLightingAndBloodMoon(): void {
    const moodId = this.activeLightingMood;
    const isBlood = this.bloodMoonActive && moodId === 'twilight';

    if (isBlood) {
      const p = BLOOD_MOON_SCENE_PALETTE;
      this.bgColor.setHex(p.bg);
      this.fog.color.setHex(p.bg);
      this.fog.density = p.fogDensity;

      this.keyLight.color.setHex(p.keyColor);
      this.keyLight.intensity = p.keyIntensity;
      this.keyLight.position.set(p.keyPos[0], p.keyPos[1], p.keyPos[2]);

      this.hemiLight.color.setHex(p.hemiSky);
      this.hemiLight.groundColor.setHex(p.hemiGround);
      this.hemiLight.intensity = p.hemiIntensity;

      this.rimLight.color.setHex(p.rimColor);
      this.rimLight.intensity = p.rimIntensity;

      this.scene.environmentIntensity = 0.22;
      this.renderer.toneMappingExposure = p.exposure;
      if (this.gardenLight) {
        this.gardenLight.color.setHex(0xb8424a);
        this.gardenLight.intensity = 1.45;
      }
    } else {
      const mood = LIGHTING_MOODS[moodId];
      this.bgColor.setHex(mood.bg);
      this.fog.color.setHex(mood.bg);
      this.fog.density = mood.fogDensity;

      this.keyLight.color.setHex(mood.keyColor);
      this.keyLight.intensity = mood.keyIntensity;
      this.keyLight.position.set(...mood.keyPos);

      this.hemiLight.color.setHex(mood.hemiSky);
      this.hemiLight.groundColor.setHex(mood.hemiGround);
      this.hemiLight.intensity = mood.hemiIntensity;

      this.rimLight.color.setHex(mood.rimColor);
      this.rimLight.intensity = mood.rimIntensity;

      this.scene.environmentIntensity = 1.0;
      this.renderer.toneMappingExposure = mood.exposure;
      if (this.gardenLight) {
        if (moodId === 'daylight') {
          this.gardenLight.color.setHex(0xfff5e4);
          this.gardenLight.intensity = 2.6;
        } else if (moodId === 'twilight') {
          this.gardenLight.color.setHex(0xc8d8ff);
          this.gardenLight.intensity = 1.65;
        } else {
          this.gardenLight.color.setHex(0xffdfad);
          this.gardenLight.intensity = 2.2;
        }
      }
    }

    this.windowRoomRig?.setBloodMoon(isBlood);
    this.troyRig?.setBloodMoon(isBlood);
    this.photoFrameRig?.setBloodMoon(isBlood);
  }

  public updateDeskGardenState(
    nextState: DeskGardenState,
    changedSlotIndex: GardenSlotIndex | null = null,
    playSound = true,
  ): void {
    saveDeskGardenState(nextState);
    this.deskGardenRig?.applyState(nextState, changedSlotIndex);
    if (playSound && changedSlotIndex !== null) {
      this.audio.playPlantSoil();
    }
    this.requestRender();
  }

  public setSelectedGardenSlot(slotIndex: GardenSlotIndex | null): void {
    this.deskGardenRig?.setSelectedSlot(slotIndex);
    this.requestRender();
  }

  public setWindowBirdSpecies(species: WindowBirdSpeciesId): void {
    saveWindowBirdSpecies(species);
    this.windowBirdRig?.setSpecies(species);
    this.audio.unlock();
    this.winterGardenBirdAudio.setSpecies(species, true);
    this.requestRender();
  }

  public setWindowBirdCageStyle(style: BirdCageStyleId): void {
    saveWindowBirdCageStyle(style);
    this.windowBirdRig?.setCageStyle(style);
    this.requestRender();
  }

  public setWindowBirdAudioEnabled(enabled: boolean): void {
    saveWindowBirdAudioEnabled(enabled);
    if (enabled) {
      this.audio.unlock();
    }
    this.winterGardenBirdAudio.setBirdSongEnabled(enabled);
    if (!enabled && !this.winterGardenBirdAudio.isLullabyEnabled()) {
      this.emitWindowBirdAudioState('silent');
    }
    this.requestRender();
  }

  public setWindowBirdLullabyEnabled(enabled: boolean): void {
    saveWindowBirdLullabyEnabled(enabled);
    if (enabled) {
      this.audio.unlock();
    }
    this.windowBirdRig?.setLullabyMode(enabled);
    this.winterGardenBirdAudio.setLullabyEnabled(enabled);
    if (enabled && this.audio.getContext()) {
      this.emitWindowBirdAudioState('lullaby');
    } else if (!enabled && !this.winterGardenBirdAudio.isBirdSongEnabled()) {
      this.emitWindowBirdAudioState('silent');
    }
    this.requestRender();
  }

  public setWindowBirdCovered(covered: boolean): void {
    saveWindowBirdCovered(covered);
    this.audio.unlock();
    this.audio.playCurtainSwish();
    this.windowBirdRig?.setCovered(covered);
    this.winterGardenBirdAudio.setCageCovered(covered);
    if (covered && !this.winterGardenBirdAudio.isLullabyEnabled()) {
      this.emitWindowBirdAudioState('silent');
    }
    this.callbacks.onWindowBirdCoveredChange?.(covered);
    this.callbacks.onWindowBirdDoorChange?.(this.windowBirdRig?.isCageDoorOpen() ?? false);
    this.requestRender();
  }

  public toggleWindowBirdCovered(): boolean {
    const nextCovered = !(this.windowBirdRig?.getCovered() ?? loadWindowBirdCovered());
    this.setWindowBirdCovered(nextCovered);
    return nextCovered;
  }

  public toggleWindowBirdDoor(): boolean {
    if (!this.windowBirdRig || this.windowBirdRig.getCovered()) return false;
    this.audio.unlock();
    const isOpen = this.windowBirdRig.toggleCageDoor();
    this.winterGardenBirdAudio.playCageDoorSound(isOpen, this.audio.getContext());
    this.callbacks.onWindowBirdDoorChange?.(isOpen);
    this.requestRender();
    return isOpen;
  }

  public ringWindowBirdBell(): void {
    if (!this.windowBirdRig || this.windowBirdRig.getCovered()) return;
    this.audio.unlock();
    this.windowBirdRig.ringBell();
    this.winterGardenBirdAudio.playCageBellChime(this.audio.getContext());
    this.requestRender();
  }

  public pushWindowBirdSwing(): void {
    if (!this.windowBirdRig || this.windowBirdRig.getCovered()) return;
    this.audio.unlock();
    this.windowBirdRig.pushSwing();
    this.winterGardenBirdAudio.triggerCareChirp();
    this.requestRender();
  }

  public triggerWindowBirdTreat(): void {
    if (!this.windowBirdRig || this.windowBirdRig.getCovered()) return;
    this.audio.unlock();
    this.windowBirdRig.triggerTreat();
    this.winterGardenBirdAudio.triggerCareChirp();
    this.requestRender();
  }

  public triggerWindowBirdBath(): void {
    if (!this.windowBirdRig || this.windowBirdRig.getCovered()) return;
    this.audio.unlock();
    this.windowBirdRig.triggerBath();
    const ctx = this.audio.getContext();
    this.winterGardenBirdAudio.playWaterBathSplash(ctx);
    this.winterGardenBirdAudio.playJoyfulTrill('water', ctx, this.elapsedSec);
    this.requestRender();
  }

  public triggerWindowBirdActivation(): void {
    this.windowBirdRig?.triggerFeatherActivation(1.0);
    this.requestRender();
  }

  public performWindowBirdCare(
    action: WindowBirdCareAction,
    seedFillLevel: number,
    waterSparkle: number,
  ): void {
    this.windowBirdRig?.setCareVisuals(seedFillLevel, waterSparkle);
    this.windowBirdRig?.triggerCareAction(action);
    this.audio.unlock();
    const ctx = this.audio.getContext();
    if (action === 'feed') {
      this.winterGardenBirdAudio.playSeedScatterFoley(ctx);
      this.winterGardenBirdAudio.playJoyfulTrill('feeder', ctx, this.elapsedSec);
    } else if (action === 'groom') {
      this.winterGardenBirdAudio.playWaterBathSplash(ctx);
      this.winterGardenBirdAudio.playJoyfulTrill('water', ctx, this.elapsedSec);
    } else {
      this.winterGardenBirdAudio.triggerCareChirp();
    }
    this.requestRender();
  }

  public syncWindowBirdCareVisuals(seedFillLevel: number, waterSparkle: number): void {
    this.windowBirdRig?.setCareVisuals(seedFillLevel, waterSparkle);
    this.requestRender();
  }

  public triggerWindowBirdFlight(): void {
    this.windowBirdRig?.triggerFlight();
    this.audio.unlock();
    this.winterGardenBirdAudio.triggerCareChirp();
    this.requestRender();
  }

  public setBloodMoon(active: boolean): void {
    const next = resolveBloodMoonForMood(this.activeLightingMood, active);
    const changed = next !== this.bloodMoonActive;
    this.bloodMoonActive = next;
    this.applyLightingAndBloodMoon();
    if (changed) {
      this.callbacks.onBloodMoonChange?.(next);
      if (!next) {
        this.callbacks.onRightShadeAliveChange?.(false, 0);
      }
    }
    this.requestRender();
  }

  public toggleBloodMoon(): boolean {
    if (this.activeLightingMood !== 'twilight') return false;
    this.setBloodMoon(!this.bloodMoonActive);
    this.audio.playBloodMoonToggle(this.bloodMoonActive);
    return this.bloodMoonActive;
  }

  public setLightingMood(moodId: LightingMoodId): void {
    this.activeLightingMood = moodId;
    const prevBlood = this.bloodMoonActive;
    this.bloodMoonActive = resolveBloodMoonForMood(moodId, this.bloodMoonActive);
    this.windowRoomRig?.setMood(moodId);
    this.troyRig?.setMood(moodId);
    this.weatherRig?.setMood(moodId);
    this.applyLightingAndBloodMoon();
    if (prevBlood !== this.bloodMoonActive) {
      this.callbacks.onBloodMoonChange?.(this.bloodMoonActive);
      if (!this.bloodMoonActive) {
        this.callbacks.onRightShadeAliveChange?.(false, 0);
      }
    }
    this.requestRender();
  }

  public setGraphicsQuality(mode: GraphicsQualityMode): void {
    if (this.disposed) return;
    this.graphicsQualityMode = mode;
    saveGraphicsQuality(mode);
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const nextBudget = resolveGraphicsQualityBudget(
      mode,
      this.detectedTier,
      dpr,
      this.maxHardwareAnisotropy,
    );
    this.perfBudget = nextBudget;
    this.maxAnisotropy = nextBudget.maxAnisotropy;
    this.renderer.setPixelRatio(nextBudget.pixelRatio);
    this.windowRoomRig?.setPixelRatio(nextBudget.pixelRatio);
    this.renderer.shadowMap.enabled = nextBudget.enableShadows;
    if (this.keyLight) {
      this.keyLight.castShadow = nextBudget.enableShadows;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender();
  }

  public getGraphicsQuality(): GraphicsQualityMode {
    return this.graphicsQualityMode;
  }

  public setWeatherOverlay(mode: WeatherOverlayMode): void {
    this.weatherRig?.setMode(mode);
    this.troyRig?.setWeather(mode);
    this.requestRender();
  }

  public setAudioEnabled(enabled: boolean, unlockNow: boolean = true): void {
    this.userAudioEnabled = enabled;
    this.audio.setEnabled(enabled);
    this.livingMusic.setAudioEnabled(enabled);
    this.troyAudio.setEnabled(this.snowGlobeOpen ? false : enabled);
    this.winterGardenBirdAudio.setAudioEnabled(enabled);
    if (enabled && unlockNow) {
      this.audio.unlock();
    }
    this.emitSnowfallAmbientState(this.snowfallAmbientAudio.setAudioEnabled(enabled));
    this.syncTroySpatialAudio();
    this.requestRender();
  }

  public setAudioVolume(volume: number): void {
    this.audio.setVolume(volume);
    this.livingMusic.setVolume(volume);
    this.troyAudio.setVolume(volume);
    this.winterGardenBirdAudio.setVolume(volume);
    this.emitSnowfallAmbientState(this.snowfallAmbientAudio.setVolume(volume));
    this.syncTroySpatialAudio();
    this.requestRender();
  }

  public isPageAlive(): boolean {
    return this.pageAlive;
  }

  public setPageAlive(alive: boolean): boolean {
    this.audio.unlock();
    if (alive && (this.currentSpread <= 0 || this.currentSpread >= this.leaves.length)) {
      const openTarget = Math.max(1, Math.min(this.leaves.length - 1, this.lastOpenSpread || 2));
      this.goToSpread(openTarget, true);
    }

    const profile = resolveLivingSpreadProfile(
      this.currentSpread,
      this.leaves.length,
      this.cinemaVariant,
    );
    if (alive && profile) {
      this.pageAlive = true;
      this.livingMusic.setProfileState(true, profile, true);
      if (profile.hasSpotifyCode) {
        this.livingRig?.triggerSpotifyScan();
        this.livingMusic.playSpotifyScanChime(profile.themeId);
      }
      this.callbacks.onPageAliveChange?.(true, profile);
    } else {
      this.pageAlive = false;
      this.livingMusic.setProfileState(false, null, false);
      this.callbacks.onPageAliveChange?.(false, profile);
    }

    this.windowRoomRig?.notifyBookInteraction();
    this.requestRender();
    return this.pageAlive;
  }

  public togglePageAlive(): boolean {
    return this.setPageAlive(!this.pageAlive);
  }

  public toggleCinemaTrack(): CinemaTrackVariant {
    this.audio.unlock();
    this.cinemaVariant = this.cinemaVariant === 0 ? 1 : 0;
    const profile = resolveLivingSpreadProfile(
      this.currentSpread,
      this.leaves.length,
      this.cinemaVariant,
    );
    if (!this.pageAlive && profile) {
      this.setPageAlive(true);
      this.livingMusic.playVinylNeedleDrop();
      return this.cinemaVariant;
    }
    this.livingMusic.playVinylNeedleDrop();
    if (this.pageAlive && profile) {
      this.livingMusic.setProfileState(true, profile, true);
      this.callbacks.onPageAliveChange?.(true, profile);
    } else {
      this.callbacks.onPageAliveChange?.(this.pageAlive, profile);
    }
    this.windowRoomRig?.notifyBookInteraction();
    this.requestRender();
    return this.cinemaVariant;
  }

  public setSpotifyEmbedOpen(open: boolean): void {
    this.livingMusic.setExternalEmbedActive(open);
    this.requestRender();
  }

  private emitWindowBirdAudioState(state: WinterGardenBirdAudioState): void {
    if (state !== this.lastBirdAudioState) {
      this.lastBirdAudioState = state;
      this.callbacks.onWindowBirdAudioStateChange?.(state);
    }
  }

  private syncTroySpatialAudio(): void {
    if (!this.troyRig) return;
    this.camera.updateMatrixWorld();
    this.camRightVec.setFromMatrixColumn(this.camera.matrixWorld, 0);
    const audioParams = this.troyAudio.update(
      this.audio.getContext(),
      this.camera.position,
      this.camRightVec,
      this.elapsedSec,
    );
    if (audioParams.state !== this.lastTroyAudioState) {
      this.lastTroyAudioState = audioParams.state;
      this.callbacks.onTroyAudioStateChange?.(audioParams.state);
    }
  }

  private syncWinterGardenBirdAudio(dt: number): void {
    this.camera.updateMatrixWorld();
    this.camRightVec.setFromMatrixColumn(this.camera.matrixWorld, 0);
    const birdState = this.winterGardenBirdAudio.update({
      ctx: this.audio.getContext(),
      dt,
      elapsedSec: this.elapsedSec,
      cameraPreset: this.activeCameraPreset,
      cameraPos: this.camera.position,
      cameraRight: this.camRightVec,
      pageAlive: this.pageAlive,
    });
    this.emitWindowBirdAudioState(birdState);
    this.windowBirdRig?.setSingingIntensity(
      this.winterGardenBirdAudio.getSingingIntensity(this.elapsedSec),
    );
  }

  public setCurtainsClosed(closed: boolean): void {
    if (!this.windowRoomRig) return;
    if (this.windowRoomRig.isCurtainsClosed() === closed) return;
    this.windowRoomRig.setCurtainsClosed(closed);
    this.audio.playCurtainSwish();
    this.callbacks.onCurtainsChange?.(closed);
    this.requestRender();
  }

  public toggleCurtains(): boolean {
    if (!this.windowRoomRig) return false;
    const nextClosed = this.windowRoomRig.toggleCurtains();
    this.audio.playCurtainSwish();
    this.callbacks.onCurtainsChange?.(nextClosed);
    this.requestRender();
    return nextClosed;
  }

  /**
   * Dynamically binds a new BookLeafSpec right before the back cover and optionally flips straight to it.
   */
  public insertLeaf(spec: BookLeafSpec, flipToNew: boolean = true): number {
    const insertIndex = Math.max(1, this.leaves.length - 1);
    const newTotal = this.leaves.length + 1;
    const runtime = this.createLeafRuntime(spec, insertIndex, newTotal);

    // Position consistently relative to currentSpread
    const initialTurn = flipToNew ? 0 : computeLeafTargetTurn(insertIndex, this.currentSpread);
    runtime.turn = initialTurn;
    runtime.targetTurn = initialTurn;

    this.leaves.splice(insertIndex, 0, runtime);
    this.bookRoot.add(runtime.root);
    this.reindexAndRefreshLeaves();

    if (flipToNew) {
      this.goToSpread(insertIndex, true);
    } else {
      this.callbacks.onSpreadChange(this.currentSpread, this.leaves.length);
      this.requestRender();
    }
    return insertIndex;
  }

  /**
   * Removes a custom leaf by ID, disposes its GPU resources, and clamps current spread cleanly.
   */
  public removeLeafById(id: string): boolean {
    const idx = this.leaves.findIndex((l) => l.spec.id === id && !l.spec.isCover);
    if (idx < 0) return false;

    const [removed] = this.leaves.splice(idx, 1);
    this.bookRoot.remove(removed.root);
    removed.disposables.forEach((d) => d.dispose());

    const nextSpread = clampSpread(
      this.currentSpread > idx ? this.currentSpread - 1 : this.currentSpread,
      this.leaves.length,
    );
    this.currentSpread = nextSpread;
    this.leaves.forEach((leaf, i) => {
      leaf.targetTurn = computeLeafTargetTurn(i, nextSpread);
      leaf.targetHoverLift = 0;
    });

    this.reindexAndRefreshLeaves();
    this.callbacks.onSpreadChange(this.currentSpread, this.leaves.length);
    this.requestRender();
    return true;
  }

  private reindexAndRefreshLeaves(): void {
    this.hitMeshes = [];
    const openFactor = this.getBookOpenFactor();
    this.lastBookOpenFactor = openFactor;
    this.leaves.forEach((leaf, idx) => {
      leaf.hitMesh.userData.leafIndex = idx;
      if (leaf.spec.isCover) {
        leaf.root.traverse((child) => {
          child.userData.leafIndex = idx;
        });
        leaf.root.position.y = computeLeafStackY(idx, leaf.turn, this.leaves.length);
      } else {
        this.deformPaperLeaf(leaf, idx, this.leaves.length, openFactor);
      }
      this.hitMeshes.push(leaf.hitMesh);
    });
    this.syncBookTransformAndBlocks(false);
  }

  private handlePointerDown(e: PointerEvent): void {
    this.audio.unlock();
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    if (e.pointerType === 'touch') {
      this.activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPts.size >= 2) {
        this.hadMultiTouch = true;
        if (this.pettingBird) {
          this.pettingBird = false;
          this.pettingPointerId = -1;
          this.controls.enabled = true;
          this.windowBirdRig?.endBirdStroke();
        }
        return;
      }
    }

    // Begin direct 3D bird stroking when pressing directly on the uncovered perched bird
    // (capture-phase disables OrbitControls before OrbitControls starts a camera rotation!).
    if (
      !this.snowGlobeOpen &&
      this.windowBirdRig &&
      !this.windowBirdRig.getCovered() &&
      (e.pointerType !== 'mouse' || e.button === 0)
    ) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      this.raycaster.setFromCamera(_mouse, this.camera);

      const hitRing =
        this.raycaster.intersectObject(this.windowBirdRig.ringHitProxy, false).length > 0;
      const hitBook = this.raycaster.intersectObjects(this.hitMeshes, false).length > 0;
      if (!hitRing && !hitBook) {
        const birdHits = this.raycaster.intersectObject(this.windowBirdRig.birdHitProxy, false);
        if (birdHits.length > 0) {
          this.pettingBird = true;
          this.pettingPointerId = e.pointerId;
          this.pettingDragMoved = 0;
          this.pettingLastClientX = e.clientX;
          this.pettingLastClientY = e.clientY;
          this.pettingLastWorldPt.copy(birdHits[0].point);
          this.controls.enabled = false;
          this.cameraTransitionActive = false;

          // Build a camera-facing stroke plane through the bird's center for silky drag tracking
          this.windowBirdRig.getBirdWorldCenter(_birdWorldCenterScratch);
          this.camera.getWorldDirection(_birdPetCamDir).negate();
          _birdPetPlane.setFromNormalAndCoplanarPoint(_birdPetCamDir, _birdWorldCenterScratch);

          const res = this.windowBirdRig.strokeBird(birdHits[0].point, 0.04);
          if (res.awardedCareCredit) {
            this.callbacks.onWindowBirdDirectPet?.();
          }
          this.renderer.domElement.style.cursor = 'grabbing';
          this.requestRender();
        }
      }
    }
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (this.pettingBird && e.pointerId === this.pettingPointerId) {
      this.pettingBird = false;
      this.pettingPointerId = -1;
      this.controls.enabled = true;
      this.windowBirdRig?.endBirdStroke();
      this.renderer.domElement.style.cursor = 'grab';
      this.requestRender();
    }
    if (e.pointerType === 'touch') {
      this.activeTouchPts.delete(e.pointerId);
      if (this.activeTouchPts.size === 0) {
        this.hadMultiTouch = false;
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    const maxTapMove = e.pointerType === 'touch' ? 14 : 8;
    if (this.pettingBird && e.pointerId === this.pettingPointerId) {
      const wasQuickTap = this.pettingDragMoved <= maxTapMove;
      this.pettingBird = false;
      this.pettingPointerId = -1;
      this.controls.enabled = true;
      this.windowBirdRig?.endBirdStroke();
      this.renderer.domElement.style.cursor = this.hoveringWindowBirdDirect ? 'pointer' : 'grab';

      if (e.pointerType === 'touch') {
        this.activeTouchPts.delete(e.pointerId);
        if (this.activeTouchPts.size === 0) {
          this.hadMultiTouch = false;
        }
      }

      if (wasQuickTap) {
        if (this.activeCameraPreset === 'bird') {
          // Close-up tap directly on the bird gives an affectionate scritch + care credit
          this.windowBirdRig?.triggerCareAction('pet');
          this.callbacks.onWindowBirdDirectPet?.();
        } else {
          // Distant tap opens the «Птица у окна» panel seamlessly
          this.callbacks.onWindowBirdClick?.();
        }
      }
      this.requestRender();
      return;
    }

    if (e.pointerType === 'touch') {
      this.activeTouchPts.delete(e.pointerId);
      if (this.hadMultiTouch) {
        if (this.activeTouchPts.size === 0) {
          this.hadMultiTouch = false;
        }
        return;
      }
    }

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > maxTapMove) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_mouse, this.camera);

    // Interactive direct 3D clicks when inside the shaded snowy alcove
    if (this.snowGlobeOpen && this.snowGlobeSanctuaryRig) {
      const sanctuaryHit = this.snowGlobeSanctuaryRig.raycast(this.raycaster, this.ornamentToolMode);
      if (sanctuaryHit?.target === 'ornament') {
        this.callbacks.onSnowGlobeFocusTab?.('tree');
        const curTree = this.snowGlobeState.tree;
        const nextOrnaments = removeOrnamentById(curTree.ornaments, sanctuaryHit.ornamentId);
        if (nextOrnaments.length !== curTree.ornaments.length) {
          this.updateSnowGlobeState(
            {
              ...this.snowGlobeState,
              tree: { ...curTree, ornaments: nextOrnaments },
            },
            { playSound: 'chime' },
          );
        }
        return;
      }
      if (sanctuaryHit?.target === 'mound') {
        this.callbacks.onSnowGlobeFocusTab?.('snowman');
        const curStage = this.snowGlobeState.snowman.stage;
        if (curStage < 3) {
          const nextState: SnowGlobeState = {
            ...this.snowGlobeState,
            snowman: {
              ...this.snowGlobeState.snowman,
              stage: (curStage + 1) as 1 | 2 | 3,
            },
          };
          this.updateSnowGlobeState(nextState, {
            playSound: 'snow',
            scoopMound: true,
            bounceSnowman: true,
          });
        } else {
          this.snowGlobeSanctuaryRig.triggerMoundScoop();
          this.snowGlobeSanctuaryRig.triggerSnowmanCheer();
          this.audio.playSnowCrunch();
          this.requestRender();
        }
        return;
      }
      if (sanctuaryHit?.target === 'snowman') {
        this.callbacks.onSnowGlobeFocusTab?.('snowman');
        this.snowGlobeSanctuaryRig.triggerSnowmanCheer();
        this.audio.playSnowCrunch();
        this.requestRender();
        return;
      }
      if (sanctuaryHit?.target === 'tree') {
        this.callbacks.onSnowGlobeFocusTab?.('tree');
        if (this.ornamentToolMode === 'remove') {
          return;
        }
        const curTree = this.snowGlobeState.tree;
        if (curTree.stage === 0) {
          const nextState: SnowGlobeState = {
            ...this.snowGlobeState,
            tree: { ...curTree, stage: 1 },
          };
          this.updateSnowGlobeState(nextState, { playSound: 'chime' });
          return;
        }
        if (curTree.ornaments.length < MAX_TREE_ORNAMENTS) {
          const coords = projectLocalHitToOrnament(
            sanctuaryHit.localPoint.x,
            sanctuaryHit.localPoint.y,
            sanctuaryHit.localPoint.z,
            curTree.stage,
          );
          const id = `orn-${Date.now()}-${++this.ornamentIdCounter}`;
          const nextState: SnowGlobeState = {
            ...this.snowGlobeState,
            tree: {
              ...curTree,
              ornaments: [
                ...curTree.ornaments,
                {
                  id,
                  kind: this.ornamentBrushKind,
                  color: this.ornamentBrushColor,
                  heightNorm: coords.heightNorm,
                  angleRad: coords.angleRad,
                  scale: 0.94 + (this.ornamentIdCounter % 4) * 0.06,
                },
              ],
            },
          };
          this.updateSnowGlobeState(nextState, { playSound: 'chime' });
        }
        return;
      }
      return;
    }

    // Two-step Snow Globe desk interaction:
    // Click 1 (from afar): glide up to inspect the glass snow globe & swirl its snow
    // Click 2 (when already zoomed in close): step inside the shaded snowy alcove!
    if (
      this.deskSnowGlobeRig &&
      this.raycaster.intersectObject(this.deskSnowGlobeRig.hitProxy, false).length > 0
    ) {
      const closeEnough = isCloseEnoughToEnterSnowGlobe(
        [this.camera.position.x, this.camera.position.y, this.camera.position.z],
        this.activeCameraPreset,
      );
      if (closeEnough) {
        this.enterSnowGlobe();
      } else {
        this.deskSnowGlobeRig.triggerShake(1.0);
        this.setCameraPreset('snowglobe');
      }
      return;
    }

    // Clicking the plush figurine triggers a gentle plush squish & head nod
    if (this.plushRig && this.raycaster.intersectObject(this.plushRig.hitProxy, false).length > 0) {
      this.plushSquishVel = 5.4;
      this.plushNod = 1.0;
      this.requestRender();
      return;
    }

    // Clicking the tabletop photo frame glides the camera for a close-up look
    if (
      this.photoFrameRig &&
      this.raycaster.intersectObject(this.photoFrameRig.hitProxy, false).length > 0
    ) {
      this.setCameraPreset('frame');
      return;
    }

    // Clicking the Battle of Troy miniature diorama glides the camera over to inspect it
    if (
      this.troyRig &&
      this.raycaster.intersectObject(this.troyRig.hitProxy, false).length > 0
    ) {
      this.setCameraPreset('troy');
      return;
    }

    // Clicking or tapping the 3D stick bug perched atop the bonsai pets it with a tactile animation & random reaction
    if (
      this.deskGardenRig &&
      this.deskGardenRig.isStickBugActive() &&
      this.raycaster.intersectObject(this.deskGardenRig.stickBugHitProxy, false).length > 0
    ) {
      const reaction = this.deskGardenRig.petStickBug();
      if (reaction) {
        this.audio.playStickBugPetReaction(reaction);
        this.callbacks.onStickBugPet?.(this.deskGardenRig.getStickBugPetCount(), reaction);
      }
      if (this.activeCameraPreset !== 'garden') {
        this.setCameraPreset('garden');
      }
      this.requestRender();
      return;
    }

    // Clicking any of the 3 pots on the L-shaped corner wing focuses the garden & selects that pot
    if (this.deskGardenRig) {
      const gardenHits = this.raycaster.intersectObjects(this.deskGardenRig.hitProxies, false);
      if (gardenHits.length > 0) {
        const slotIdx = (gardenHits[0].object.userData.gardenSlotIndex ?? 1) as GardenSlotIndex;
        this.deskGardenRig.setSelectedSlot(slotIdx);
        this.setCameraPreset('garden');
        this.callbacks.onGardenPotSelect?.(slotIdx);
        return;
      }
    }

    // Clicking directly on a pasted Spotify Code sticker scans & toggles living music on that spread
    if (
      this.livingRig &&
      this.livingRig.isSpotifyHitActive() &&
      this.raycaster.intersectObject(this.livingRig.spotifyHitProxy, false).length > 0
    ) {
      this.windowRoomRig?.notifyBookInteraction();
      this.togglePageAlive();
      return;
    }

    // Clicking the 3D spinning vinyl turntable on the Cinema spread switches between the two film songs
    if (
      this.livingRig &&
      this.livingRig.isVinylHitActive() &&
      this.raycaster.intersectObject(this.livingRig.vinylHitProxy, false).length > 0
    ) {
      this.toggleCinemaTrack();
      return;
    }

    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) {
      // Clicking or tapping the top hanging bronze ring directly toggles the velvet night cover open/closed
      if (
        this.windowBirdRig &&
        this.raycaster.intersectObject(this.windowBirdRig.ringHitProxy, false).length > 0
      ) {
        this.toggleWindowBirdCovered();
        return;
      }
      // When zoomed in on the uncovered cage, clicking interior features (swing, tray floor, perch,
      // seed/water bowls, or ajar door) directly commands the bird or nudges the door!
      if (
        this.windowBirdRig &&
        !this.windowBirdRig.getCovered() &&
        (this.activeCameraPreset === 'bird' || this.activeCameraPreset === 'window-right')
      ) {
        const zoneHits = this.raycaster.intersectObjects(
          this.windowBirdRig.cageZoneHitProxies,
          false,
        );
        if (zoneHits.length > 0) {
          const zone = zoneHits[0].object.userData.cageZone as CageInteractiveZone | undefined;
          if (zone && this.windowBirdRig.interactWithCageZone(zone, zoneHits[0].point)) {
            this.audio.unlock();
            const ctx = this.audio.getContext();
            if (zone === 'bell') {
              this.winterGardenBirdAudio.playCageBellChime(ctx);
            } else if (zone === 'door') {
              const isOpen = this.windowBirdRig.isCageDoorOpen();
              this.winterGardenBirdAudio.playCageDoorSound(isOpen, ctx);
              this.callbacks.onWindowBirdDoorChange?.(isOpen);
            } else if (zone === 'floor-feeder') {
              this.winterGardenBirdAudio.playSeedScatterFoley(ctx);
              this.winterGardenBirdAudio.playJoyfulTrill('feeder', ctx, this.elapsedSec);
              this.callbacks.onWindowBirdFloorDishCare?.('feed');
            } else if (zone === 'floor-water') {
              this.winterGardenBirdAudio.playWaterBathSplash(ctx);
              this.winterGardenBirdAudio.playJoyfulTrill('water', ctx, this.elapsedSec);
              this.callbacks.onWindowBirdFloorDishCare?.('groom');
            } else if (zone === 'swing' || zone === 'treat') {
              this.winterGardenBirdAudio.triggerCareChirp();
            }
            this.requestRender();
            return;
          }
        }
      }
      // Clicking or tapping the floor-standing birdcage opens the «Птица у окна» panel & triggers feather unfurl
      if (
        this.windowBirdRig &&
        this.raycaster.intersectObject(this.windowBirdRig.hitProxy, false).length > 0
      ) {
        if (this.activeCameraPreset === 'bird' && !this.windowBirdRig.getCovered()) {
          // Already zoomed into the uncovered cage: prompt a graceful feather unfurl & lively hop/flight!
          this.windowBirdRig.triggerFeatherActivation(0.88);
          this.windowBirdRig.triggerFlight();
          this.requestRender();
          return;
        }
        if (!this.windowBirdRig.getCovered()) {
          this.windowBirdRig.triggerFeatherActivation(0.95);
        }
        this.callbacks.onWindowBirdClick?.();
        this.requestRender();
        return;
      }
      // Clicking or tapping directly on either draped curtain smoothly opens or closes them
      if (
        this.windowRoomRig &&
        this.raycaster.intersectObjects(this.windowRoomRig.curtainHitMeshes, false).length > 0
      ) {
        this.toggleCurtains();
        return;
      }
      // Clicking the twilight Eagle-Owl on the outdoor streetlamp triggers expressive hoot/wing/tilt reactions
      if (
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        (this.windowRoomRig.getOwlState() === 'perched' ||
          this.windowRoomRig.getOwlState() === 'arriving') &&
        this.raycaster.intersectObject(this.windowRoomRig.owlHitProxy, false).length > 0
      ) {
        const triggered = this.windowRoomRig.triggerOwlInteraction();
        if (triggered) {
          this.audio.playOwlInteraction(triggered);
          this.callbacks.onOwlInteraction?.(
            this.windowRoomRig.getOwlInteractionCount(),
            triggered,
          );
        }
        // If clicked from far away in the room, smoothly glide up to the window close-up
        if (
          this.activeCameraPreset !== 'owl' &&
          this.camera.position.distanceTo(_owlPresetCamScratch) > 2.2
        ) {
          this.setCameraPreset('owl');
        } else {
          this.requestRender();
        }
        return;
      }
      // Clicking Santa Claus & reindeer flying across the twilight sky plays sleigh bells & golden stardust burst
      if (
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.activeLightingMood === 'twilight' &&
        this.windowRoomRig.isSantaVisible() &&
        this.raycaster.intersectObject(this.windowRoomRig.santaHitProxy, false).length > 0
      ) {
        const res = this.windowRoomRig.triggerSantaEasterEgg();
        this.audio.playSantaSleighBells();
        this.callbacks.onRoomEasterEgg?.({
          source: 'santa',
          caption: res.caption,
          detail: `flight-${res.clickCount}`,
        });
        this.requestRender();
        return;
      }
      // Clicking the twilight Full Moon toggles crimson Blood Moon mode & swaps the desk portrait
      if (
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.activeLightingMood === 'twilight' &&
        this.raycaster.intersectObject(this.windowRoomRig.moonHitProxy, false).length > 0
      ) {
        this.toggleBloodMoon();
        return;
      }
      // Clicking the cardboard Napoleon in the illuminated 3rd-floor apartment window triggers an Easter egg
      if (
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.raycaster.intersectObject(this.windowRoomRig.napoleonHitProxy, false).length > 0
      ) {
        const res = this.windowRoomRig.triggerNapoleonEasterEgg();
        this.audio.playNapoleonEasterEgg(res.kind);
        this.callbacks.onRoomEasterEgg?.({
          source: 'napoleon',
          caption: res.caption,
          detail: res.kind,
        });
        this.requestRender();
        return;
      }
      // Clicking the studio bookshelf cycles garland light patterns and nudges a secret book
      if (
        this.windowRoomRig &&
        this.raycaster.intersectObject(this.windowRoomRig.bookshelfHitProxy, false).length > 0
      ) {
        const res = this.windowRoomRig.triggerBookshelfEasterEgg();
        this.audio.playBookshelfEasterEgg(res.mode);
        this.callbacks.onRoomEasterEgg?.({
          source: 'bookshelf',
          caption: `Книжная полка · ${res.label}`,
          detail: res.mode,
        });
        this.requestRender();
        return;
      }
      // Clicking the right winter window either brings the Blood Moon picture to life
      // (with playful "Бу!" lunge, eye tracking & sound) or glides the camera to frame the window.
      if (
        this.windowRoomRig &&
        this.raycaster.intersectObject(this.windowRoomRig.rightWindowHitProxy, false).length > 0
      ) {
        if (this.windowRoomRig.isRightBloodShadeActive()) {
          const res = this.windowRoomRig.triggerRightBloodShadeAlive();
          if (res) {
            this.audio.playBloodShadeAlive(res.isWakeUp);
            this.callbacks.onRightShadeAliveChange?.(res.alive, res.clickCount);
          }
          if (this.activeCameraPreset !== 'window-right') {
            this.setCameraPreset('window-right');
          } else {
            this.requestRender();
          }
        } else {
          this.setCameraPreset('window-right');
        }
      }
      return;
    }

    // On touch screens in single-page reading mode, only outer screen edge taps step pages
    // so tapping/panning the center of a handwritten page never accidentally flips away.
    if (
      e.pointerType === 'touch' &&
      (this.activeCameraPreset === 'reading-left' || this.activeCameraPreset === 'reading-right')
    ) {
      const relX = (e.clientX - rect.left) / Math.max(rect.width, 1);
      if (relX >= 0.78) {
        this.stepReadingPage('next');
      } else if (relX <= 0.22) {
        this.stepReadingPage('prev');
      }
      return;
    }

    this.windowRoomRig?.notifyBookInteraction();

    const hitPoint = hits[0].point;
    const localX = hitPoint.x - this.bookRoot.position.x;

    // Closed front cover -> open to Spread 1
    if (this.currentSpread === 0) {
      this.nextSpread();
      return;
    }
    // Closed back cover -> open back to previous spread
    if (this.currentSpread === this.leaves.length) {
      this.prevSpread();
      return;
    }

    // Open book: click right half to go forward, left half to go backward
    if (localX >= 0) {
      this.nextSpread();
    } else {
      this.prevSpread();
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    // Active direct 3D stroking of the perched bird (works smoothly for both mouse & touch!)
    if (this.pettingBird && e.pointerId === this.pettingPointerId && this.windowBirdRig) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      this.raycaster.setFromCamera(_mouse, this.camera);

      const dxPx = e.clientX - this.pettingLastClientX;
      const dyPx = e.clientY - this.pettingLastClientY;
      this.pettingDragMoved += Math.hypot(dxPx, dyPx);
      this.pettingLastClientX = e.clientX;
      this.pettingLastClientY = e.clientY;

      let gotPoint = false;
      const directHits = this.raycaster.intersectObject(this.windowBirdRig.birdHitProxy, false);
      if (directHits.length > 0) {
        _birdPetHitScratch.copy(directHits[0].point);
        gotPoint = true;
      } else if (this.raycaster.ray.intersectPlane(_birdPetPlane, _birdPetHitScratch)) {
        // Clamp softly around bird center so sweeping slightly off-edge keeps stroking responsive
        this.windowBirdRig.getBirdWorldCenter(_birdWorldCenterScratch);
        const offsetLen = _birdPetHitScratch.distanceTo(_birdWorldCenterScratch);
        if (offsetLen > 0.42) {
          _birdPetHitScratch
            .sub(_birdWorldCenterScratch)
            .multiplyScalar(0.42 / offsetLen)
            .add(_birdWorldCenterScratch);
        }
        gotPoint = true;
      }

      if (gotPoint) {
        const deltaDist = Math.min(0.35, _birdPetHitScratch.distanceTo(this.pettingLastWorldPt));
        this.pettingLastWorldPt.copy(_birdPetHitScratch);
        const res = this.windowBirdRig.strokeBird(_birdPetHitScratch, deltaDist);
        if (res.awardedCareCredit) {
          this.callbacks.onWindowBirdDirectPet?.();
        }
        this.requestRender();
      }
      return;
    }

    // Support smooth two-finger twist rotation alongside OrbitControls' two-finger pan & pinch zoom
    if (e.pointerType === 'touch') {
      if (this.activeTouchPts.has(e.pointerId)) {
        if (this.activeTouchPts.size === 2) {
          const entries = Array.from(this.activeTouchPts.entries());
          const prevA = entries[0][1];
          const prevB = entries[1][1];
          const nextPt: TouchPoint2D = { x: e.clientX, y: e.clientY };
          this.activeTouchPts.set(e.pointerId, nextPt);
          const currA = entries[0][0] === e.pointerId ? nextPt : prevA;
          const currB = entries[1][0] === e.pointerId ? nextPt : prevB;

          const twistRad = evaluateTwoFingerTwistDelta(prevA, prevB, currA, currB);
          if (twistRad !== 0) {
            const nextPos = orbitPositionAroundTargetYaw(
              [this.camera.position.x, this.camera.position.y, this.camera.position.z],
              [this.controls.target.x, this.controls.target.y, this.controls.target.z],
              twistRad * 1.2,
              CAMERA_CONTROL_LIMITS.minAzimuth,
              CAMERA_CONTROL_LIMITS.maxAzimuth,
            );
            this.cameraTransitionActive = false;
            this.userHasOrbited = true;
            this.camera.position.set(nextPos[0], nextPos[1], nextPos[2]);
            this.controls.update();
            this.requestRender();
          }
        } else {
          this.activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
      }
      return;
    }

    // Exterior courtyard and windows stay stationary on mouse hover (no artificial house drift)
    this.windowShaderParallaxTarget.x = 0;
    this.windowShaderParallaxTarget.y = 0;
    this.rightWindowParallaxTarget.x = 0;
    this.rightWindowParallaxTarget.y = 0;

    const now = performance.now();
    if (now - this.lastHoverRaycast < this.perfBudget.pointerHoverThrottleMs) return;
    this.lastHoverRaycast = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_mouse, this.camera);

    if (this.snowGlobeOpen && this.snowGlobeSanctuaryRig) {
      const hit = this.snowGlobeSanctuaryRig.raycast(this.raycaster, this.ornamentToolMode);
      const overSanctuary =
        hit !== null &&
        !(this.ornamentToolMode === 'remove' && hit.target === 'tree');
      if (overSanctuary !== this.hoveringSanctuaryTarget) {
        this.hoveringSanctuaryTarget = overSanctuary;
        this.renderer.domElement.style.cursor = overSanctuary ? 'pointer' : 'grab';
      }
      return;
    }

    const overSnowGlobe = Boolean(
      this.deskSnowGlobeRig &&
        this.raycaster.intersectObject(this.deskSnowGlobeRig.hitProxy, false).length > 0,
    );
    this.deskSnowGlobeRig?.setHovered(overSnowGlobe);

    const overPlush = Boolean(
      !overSnowGlobe &&
        this.plushRig &&
        this.raycaster.intersectObject(this.plushRig.hitProxy, false).length > 0,
    );
    const overFrame = Boolean(
      !overSnowGlobe &&
        !overPlush &&
        this.photoFrameRig &&
        this.raycaster.intersectObject(this.photoFrameRig.hitProxy, false).length > 0,
    );
    const overTroy = Boolean(
      !overSnowGlobe &&
        !overPlush &&
        !overFrame &&
        this.troyRig &&
        this.raycaster.intersectObject(this.troyRig.hitProxy, false).length > 0,
    );
    const overStickBug = Boolean(
      !overSnowGlobe &&
        !overPlush &&
        !overFrame &&
        !overTroy &&
        this.deskGardenRig &&
        this.deskGardenRig.isStickBugActive() &&
        this.raycaster.intersectObject(this.deskGardenRig.stickBugHitProxy, false).length > 0,
    );
    this.deskGardenRig?.setStickBugHovered(overStickBug);

    const overGarden = Boolean(
      overStickBug ||
        (!overSnowGlobe &&
          !overPlush &&
          !overFrame &&
          !overTroy &&
          this.deskGardenRig &&
          this.raycaster.intersectObjects(this.deskGardenRig.hitProxies, false).length > 0),
    );
    const overSpotify = Boolean(
      !overSnowGlobe &&
        !overPlush &&
        !overFrame &&
        !overTroy &&
        !overGarden &&
        this.livingRig &&
        this.livingRig.isSpotifyHitActive() &&
        this.raycaster.intersectObject(this.livingRig.spotifyHitProxy, false).length > 0,
    );
    this.livingRig?.setSpotifyHovered(overSpotify);

    const overVinyl = Boolean(
      !overSnowGlobe &&
        !overPlush &&
        !overFrame &&
        !overTroy &&
        !overGarden &&
        !overSpotify &&
        this.livingRig &&
        this.livingRig.isVinylHitActive() &&
        this.raycaster.intersectObject(this.livingRig.vinylHitProxy, false).length > 0,
    );
    this.livingRig?.setVinylHovered(overVinyl);

    const hits =
      overSnowGlobe || overPlush || overFrame || overTroy || overGarden || overSpotify || overVinyl
        ? []
        : this.raycaster.intersectObjects(this.hitMeshes, false);

    let nextHovered = -1;
    if (hits.length > 0) {
      const localX = hits[0].point.x - this.bookRoot.position.x;
      if (this.currentSpread === 0) {
        nextHovered = 0;
      } else if (this.currentSpread === this.leaves.length) {
        nextHovered = this.leaves.length - 1;
      } else if (localX >= 0 && this.currentSpread < this.leaves.length) {
        nextHovered = this.currentSpread;
      } else if (localX < 0 && this.currentSpread > 0) {
        nextHovered = this.currentSpread - 1;
      }
    }

    const overCurtain = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        hits.length === 0 &&
        this.windowRoomRig &&
        this.raycaster.intersectObjects(this.windowRoomRig.curtainHitMeshes, false).length > 0,
    );

    const owlInteractive = Boolean(
      this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        (this.windowRoomRig.getOwlState() === 'perched' ||
          this.windowRoomRig.getOwlState() === 'arriving'),
    );

    const overOwl = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        hits.length === 0 &&
        owlInteractive &&
        this.windowRoomRig &&
        this.raycaster.intersectObject(this.windowRoomRig.owlHitProxy, false).length > 0,
    );

    // Live pointer gaze tracking whenever the owl is perched and pointer moves near/over it
    if (this.windowRoomRig) {
      if (owlInteractive && this.windowRoomRig.getOwlState() === 'perched') {
        _owlNdcScratch.set(
          STREETLAMP_LAYOUT.perchWorldX,
          STREETLAMP_LAYOUT.perchWorldY + 0.36,
          STREETLAMP_LAYOUT.perchWorldZ,
        );
        _owlNdcScratch.project(this.camera);
        const dxNdc = _mouse.x - _owlNdcScratch.x;
        const dyNdc = _mouse.y - _owlNdcScratch.y;
        const nearOwl = overOwl || Math.hypot(dxNdc, dyNdc) < 0.45;
        if (nearOwl) {
          const pYaw = Math.max(-1, Math.min(1, dxNdc / 0.36));
          const pPitch = Math.max(-1, Math.min(1, dyNdc / 0.32));
          this.windowRoomRig.setOwlHover(true, pYaw, pPitch, overOwl);
        } else {
          this.windowRoomRig.setOwlHover(false, 0, 0, false);
        }
      } else {
        this.windowRoomRig.setOwlHover(false, 0, 0, false);
      }
    }

    const overSanta = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        hits.length === 0 &&
        this.activeLightingMood === 'twilight' &&
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.windowRoomRig.isSantaVisible() &&
        this.raycaster.intersectObject(this.windowRoomRig.santaHitProxy, false).length > 0,
    );
    this.windowRoomRig?.setSantaHovered(overSanta);

    const overMoon = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        !overSanta &&
        hits.length === 0 &&
        this.activeLightingMood === 'twilight' &&
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.raycaster.intersectObject(this.windowRoomRig.moonHitProxy, false).length > 0,
    );
    this.windowRoomRig?.setMoonHovered(overMoon);

    const overWindowBirdRing = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        !overMoon &&
        hits.length === 0 &&
        this.windowBirdRig &&
        this.raycaster.intersectObject(this.windowBirdRig.ringHitProxy, false).length > 0,
    );
    this.windowBirdRig?.setRingHovered(overWindowBirdRing);

    const overWindowBirdDirect = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        !overMoon &&
        !overWindowBirdRing &&
        hits.length === 0 &&
        this.windowBirdRig &&
        !this.windowBirdRig.getCovered() &&
        this.raycaster.intersectObject(this.windowBirdRig.birdHitProxy, false).length > 0,
    );
    this.windowBirdRig?.setBirdHovered(overWindowBirdDirect);

    const overWindowBird = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        !overMoon &&
        !overWindowBirdRing &&
        hits.length === 0 &&
        this.windowBirdRig &&
        (overWindowBirdDirect ||
          this.raycaster.intersectObject(this.windowBirdRig.hitProxy, false).length > 0),
    );
    this.windowBirdRig?.setHovered(overWindowBird);

    // Subtle live avian cursor curiosity tracking whenever pointer moves near the uncovered cage
    if (this.windowBirdRig) {
      if (!this.windowBirdRig.getCovered()) {
        this.windowBirdRig.getBirdWorldCenter(_birdNdcScratch);
        _birdNdcScratch.project(this.camera);
        const dxNdc = _mouse.x - _birdNdcScratch.x;
        const dyNdc = _mouse.y - _birdNdcScratch.y;
        const nearBird = overWindowBird || Math.hypot(dxNdc, dyNdc) < 0.52;
        if (nearBird) {
          this.windowBirdRig.setBirdCursorLook(
            Math.max(-1, Math.min(1, dxNdc / 0.42)),
            Math.max(-1, Math.min(1, dyNdc / 0.36)),
            true,
          );
        } else {
          this.windowBirdRig.setBirdCursorLook(0, 0, false);
        }
      } else {
        this.windowBirdRig.setBirdCursorLook(0, 0, false);
      }
    }

    const overNapoleon = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        !overMoon &&
        !overWindowBirdRing &&
        !overWindowBird &&
        hits.length === 0 &&
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.raycaster.intersectObject(this.windowRoomRig.napoleonHitProxy, false).length > 0,
    );
    this.windowRoomRig?.setNapoleonHovered(overNapoleon);

    const overBookshelf = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        !overMoon &&
        !overNapoleon &&
        !overWindowBirdRing &&
        !overWindowBird &&
        hits.length === 0 &&
        this.windowRoomRig &&
        this.raycaster.intersectObject(this.windowRoomRig.bookshelfHitProxy, false).length > 0,
    );
    this.windowRoomRig?.setBookshelfHovered(overBookshelf);

    const rightWindowHits =
      !overPlush &&
      !overFrame &&
      !overTroy &&
      !overCurtain &&
      !overOwl &&
      !overMoon &&
      !overNapoleon &&
      !overBookshelf &&
      !overWindowBirdRing &&
      !overWindowBird &&
      hits.length === 0 &&
      this.windowRoomRig
        ? this.raycaster.intersectObject(this.windowRoomRig.rightWindowHitProxy, false)
        : [];
    const overRightWindow = rightWindowHits.length > 0;
    if (this.windowRoomRig) {
      if (overRightWindow && this.windowRoomRig.isRightBloodShadeActive() && rightWindowHits[0].uv) {
        this.windowRoomRig.setRightBloodShadePointer(
          true,
          rightWindowHits[0].uv.x,
          rightWindowHits[0].uv.y,
        );
      } else {
        this.windowRoomRig.setRightBloodShadePointer(false);
      }
    }

    if (
      nextHovered !== this.hoveredLeafIndex ||
      overSnowGlobe !== this.hoveringSnowGlobe ||
      overPlush !== this.hoveringPlush ||
      overFrame !== this.hoveringFrame ||
      overTroy !== this.hoveringTroy ||
      overGarden !== this.hoveringGarden ||
      overSpotify !== this.hoveringSpotify ||
      overVinyl !== this.hoveringVinyl ||
      overCurtain !== this.hoveringCurtain ||
      overOwl !== this.hoveringOwl ||
      overSanta !== this.hoveringSanta ||
      overMoon !== this.hoveringMoon ||
      overNapoleon !== this.hoveringNapoleon ||
      overBookshelf !== this.hoveringBookshelf ||
      overWindowBirdRing !== this.hoveringWindowBirdRing ||
      overWindowBird !== this.hoveringWindowBird ||
      overWindowBirdDirect !== this.hoveringWindowBirdDirect ||
      overRightWindow !== this.hoveringRightWindow
    ) {
      if (
        (nextHovered >= 0 && nextHovered !== this.hoveredLeafIndex) ||
        overSpotify ||
        overVinyl
      ) {
        this.windowRoomRig?.notifyBookInteraction();
      }
      this.hoveredLeafIndex = nextHovered;
      this.hoveringSnowGlobe = overSnowGlobe;
      this.hoveringPlush = overPlush;
      this.hoveringFrame = overFrame;
      this.hoveringTroy = overTroy;
      this.hoveringGarden = overGarden;
      this.hoveringSpotify = overSpotify;
      this.hoveringVinyl = overVinyl;
      this.hoveringCurtain = overCurtain;
      this.hoveringOwl = overOwl;
      this.hoveringSanta = overSanta;
      this.hoveringMoon = overMoon;
      this.hoveringNapoleon = overNapoleon;
      this.hoveringBookshelf = overBookshelf;
      this.hoveringWindowBirdRing = overWindowBirdRing;
      this.hoveringWindowBird = overWindowBird;
      this.hoveringWindowBirdDirect = overWindowBirdDirect;
      this.hoveringRightWindow = overRightWindow;
      this.renderer.domElement.style.cursor =
        nextHovered >= 0 ||
        overSnowGlobe ||
        overPlush ||
        overFrame ||
        overTroy ||
        overGarden ||
        overSpotify ||
        overVinyl ||
        overCurtain ||
        overOwl ||
        overSanta ||
        overMoon ||
        overNapoleon ||
        overBookshelf ||
        overWindowBirdRing ||
        overWindowBird ||
        overRightWindow
          ? 'pointer'
          : 'grab';

      this.leaves.forEach((leaf, idx) => {
        const shouldLift = idx === nextHovered && !leaf.spec.isCover;
        leaf.targetHoverLift = shouldLift ? 1 : 0;
      });
      this.requestRender();
    }
  }

  private handleResize(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    const portraitMobile = isPortraitMobileViewport(width, height);

    // Smoothly adapt default reading preset when rotating/resizing between desktop & mobile
    if (!this.userHasOrbited) {
      if (portraitMobile && (this.activeCameraPreset === 'studio' || this.activeCameraPreset === 'reading')) {
        this.activeCameraPreset = 'reading-left';
        this.callbacks.onCameraPresetChange?.('reading-left');
      } else if (
        !portraitMobile &&
        (this.activeCameraPreset === 'reading-left' || this.activeCameraPreset === 'reading-right')
      ) {
        this.activeCameraPreset = 'studio';
        this.callbacks.onCameraPresetChange?.('studio');
      }
      this.windowRoomRig?.setStudioMode(this.activeCameraPreset === 'studio');
    }

    const nextPixelRatio = resolveGraphicsQualityBudget(
      this.graphicsQualityMode,
      this.detectedTier,
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      this.maxHardwareAnisotropy,
    ).pixelRatio;
    if (Math.abs(this.renderer.getPixelRatio() - nextPixelRatio) > 0.01) {
      this.renderer.setPixelRatio(nextPixelRatio);
      this.windowRoomRig?.setPixelRatio(nextPixelRatio);
    }
    this.camera.fov = computeResponsiveFov(aspect);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.applyTouchControlsForPreset(this.activeCameraPreset, width, height);

    if (!this.userHasOrbited) {
      const bookClosed = this.currentSpread === 0 || this.currentSpread === this.leaves.length;
      const cfg = CAMERA_PRESETS[this.activeCameraPreset];
      const responsive = computeResponsiveCameraFrame(
        this.activeCameraPreset,
        cfg.pos,
        cfg.target,
        aspect,
        bookClosed,
      );
      this.camera.fov = responsive.fov;
      this.camera.updateProjectionMatrix();
      this.cameraTransitionActive = false;
      this.camera.position.set(...responsive.pos);
      this.controls.target.set(...responsive.target);
      _targetCamPos.set(...responsive.pos);
      _targetControlsPos.set(...responsive.target);
      if (this.activeCameraPreset === 'window-right') {
        this.rightWindowBaseCamPos.copy(_targetCamPos);
        this.rightWindowBaseTarget.copy(_targetControlsPos);
      }
      this.controls.update();
    }

    const activeScene =
      this.snowGlobeOpen && this.snowGlobeSanctuaryRig
        ? this.snowGlobeSanctuaryRig.scene
        : this.scene;
    if (this.snowGlobeOpen) {
      this.camera.fov = portraitMobile ? 54 : 44;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.render(activeScene, this.camera);
    this.requestRender();
  }

  private stepSimulation(dt: number, rawDt: number = dt): boolean {
    if (this.snowGlobeOpen && this.snowGlobeSanctuaryRig) {
      this.elapsedSec += dt;
      this.snowGlobeSanctuaryRig.update(dt, this.elapsedSec);
      this.emitSnowfallAmbientState(
        this.snowfallAmbientAudio.update(this.audio.getContext(), dt, this.elapsedSec),
      );
      this.controls.update();
      return true;
    }

    let anyActive = false;
    const totalLeaves = this.leaves.length;
    if (this.leafChangedFlags.length !== totalLeaves) {
      this.leafChangedFlags = new Uint8Array(totalLeaves);
    } else {
      this.leafChangedFlags.fill(0);
    }
    const changedFlags = this.leafChangedFlags;
    let anyLeafChanged = false;

    // 1. Advance spring turns & hover curl for every leaf first (paper turns faster than covers)
    for (let i = 0; i < totalLeaves; i++) {
      const leaf = this.leaves[i];
      const stiffness = leaf.spec.isCover ? 28 : 58;
      const damping = leaf.spec.isCover ? 10.4 : 14.2;

      if (Math.abs(leaf.targetTurn - leaf.turn) > 0.0004 || Math.abs(leaf.velocity) > 0.001) {
        const res = stepSpring(leaf.turn, leaf.targetTurn, leaf.velocity, stiffness, damping, dt);
        leaf.turn = res.value;
        leaf.velocity = res.velocity;
        changedFlags[i] = 1;
        anyLeafChanged = true;
        if (!res.settled) anyActive = true;
      }

      if (Math.abs(leaf.targetHoverLift - leaf.hoverLift) > 0.002) {
        leaf.hoverLift = THREE.MathUtils.damp(leaf.hoverLift, leaf.targetHoverLift, 11, dt);
        changedFlags[i] = 1;
        anyLeafChanged = true;
        anyActive = true;
      } else if (leaf.hoverLift !== leaf.targetHoverLift) {
        leaf.hoverLift = leaf.targetHoverLift;
        changedFlags[i] = 1;
        anyLeafChanged = true;
      }
    }

    // 2. Recompute book openness after cover springs advance so stationary resting paper leaves
    // flatten smoothly beneath a closing cover and re-arch cleanly when opened
    const openFactor = this.getBookOpenFactor();
    const openFactorChanged = Math.abs(openFactor - this.lastBookOpenFactor) > 0.0004;
    this.lastBookOpenFactor = openFactor;

    if (anyLeafChanged || openFactorChanged) {
      for (let i = 0; i < totalLeaves; i++) {
        const leaf = this.leaves[i];
        if (leaf.spec.isCover) {
          if (changedFlags[i]) {
            leaf.root.position.y = computeLeafStackY(i, leaf.turn, totalLeaves);
            leaf.root.rotation.z = leaf.turn * Math.PI;
          }
        } else if (changedFlags[i] || openFactorChanged) {
          this.deformPaperLeaf(leaf, i, totalLeaves, openFactor);
        }
      }
      this.syncBookTransformAndBlocks(false);
    }

    // 2. Smooth camera preset / curved window-to-window sweep transition
    if (this.cameraTransitionActive && this.windowSweepActive) {
      this.windowSweepElapsed = Math.min(this.windowSweepDuration, this.windowSweepElapsed + dt);
      const rawT = this.windowSweepElapsed / Math.max(0.01, this.windowSweepDuration);
      const eased =
        rawT < 0.5
          ? 4 * rawT * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      const arc = Math.sin(eased * Math.PI);

      // Glide smoothly along a gentle indoor arc while steering gaze past the corner courtyard layers
      this.camera.position.lerpVectors(this.windowSweepStartPos, _targetCamPos, eased);
      this.camera.position.x += arc * 0.42;
      this.camera.position.y += arc * 0.16;

      this.controls.target.lerpVectors(this.windowSweepStartTarget, _targetControlsPos, eased);
      this.controls.target.x += arc * 1.45;
      this.controls.target.y += arc * 0.22;
      this.controls.target.z -= arc * 1.85;

      if (rawT >= 1.0) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetControlsPos);
        this.windowSweepActive = false;
        this.cameraTransitionActive = false;
      } else {
        anyActive = true;
      }
    } else if (this.cameraTransitionActive) {
      const lambda = 6.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, lambda, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _targetControlsPos.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _targetControlsPos.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _targetControlsPos.z, lambda, dt);

      const posDist = this.camera.position.distanceTo(_targetCamPos);
      const tgtDist = this.controls.target.distanceTo(_targetControlsPos);
      if (posDist < 0.01 && tgtDist < 0.01) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetControlsPos);
        this.cameraTransitionActive = false;
      } else {
        anyActive = true;
      }
    } else if (
      this.activeCameraPreset === 'window-right' &&
      !this.userHasOrbited &&
      !this.snowGlobeOpen
    ) {
      // Physical 3D head-shift parallax revealing full multi-depth layer separation through Window 2
      const pLambda = 5.0;
      this.rightWindowParallaxCurrent.x = THREE.MathUtils.damp(
        this.rightWindowParallaxCurrent.x,
        this.rightWindowParallaxTarget.x,
        pLambda,
        dt,
      );
      this.rightWindowParallaxCurrent.y = THREE.MathUtils.damp(
        this.rightWindowParallaxCurrent.y,
        this.rightWindowParallaxTarget.y,
        pLambda,
        dt,
      );
      this.camera.position.set(
        this.rightWindowBaseCamPos.x + Math.abs(this.rightWindowParallaxCurrent.x) * 0.06,
        this.rightWindowBaseCamPos.y + this.rightWindowParallaxCurrent.y * 0.14,
        this.rightWindowBaseCamPos.z + this.rightWindowParallaxCurrent.x * 0.44,
      );
      this.controls.target.set(
        this.rightWindowBaseTarget.x,
        this.rightWindowBaseTarget.y + this.rightWindowParallaxCurrent.y * 0.03,
        this.rightWindowBaseTarget.z - this.rightWindowParallaxCurrent.x * 0.08,
      );
      if (
        Math.abs(this.rightWindowParallaxCurrent.x - this.rightWindowParallaxTarget.x) > 0.004 ||
        Math.abs(this.rightWindowParallaxCurrent.y - this.rightWindowParallaxTarget.y) > 0.004
      ) {
        anyActive = true;
      }
    }

    // 3. Soft spring squish & gentle head nod when clicking the plush figurine
    if (this.plushRig && (Math.abs(this.plushSquish) > 0.001 || Math.abs(this.plushSquishVel) > 0.002 || this.plushNod > 0.002)) {
      const k = 140;
      const c = 11.5;
      const acc = -k * this.plushSquish - c * this.plushSquishVel;
      this.plushSquishVel += acc * dt;
      this.plushSquish += this.plushSquishVel * dt;
      this.plushNod = THREE.MathUtils.damp(this.plushNod, 0, 5.2, dt);

      if (Math.abs(this.plushSquish) < 0.001 && Math.abs(this.plushSquishVel) < 0.002 && this.plushNod < 0.002) {
        this.plushSquish = 0;
        this.plushSquishVel = 0;
        this.plushNod = 0;
      } else {
        anyActive = true;
      }

      const sy = 1 - this.plushSquish * 0.14;
      const sxz = 1 + this.plushSquish * 0.08;
      this.plushRig.bodyGroup.scale.set(sxz, sy, sxz);
      this.plushRig.headGroup.rotation.z = Math.sin(this.plushNod * Math.PI * 2.5) * 0.08 * this.plushNod;
      this.plushRig.headGroup.rotation.x = this.plushSquish * 0.22;
    }

    // 4. Advance falling snow outside the cozy window, candle shimmer, miniature Troy, living pages & weather
    if (this.windowRoomRig || this.troyRig || this.weatherRig || this.livingRig) {
      this.elapsedSec += dt;
      if (this.windowRoomRig) {
        this.windowShaderParallaxCurrent.x = 0;
        this.windowShaderParallaxCurrent.y = 0;
        this.windowRoomRig.setWindowParallax(
          0,
          0,
          this.activeCameraPreset === 'window-right',
        );
        this.windowRoomRig.setOwlCameraPosition(
          this.camera.position.x,
          this.camera.position.y,
          this.camera.position.z,
        );
        this.windowRoomRig.update(dt, this.elapsedSec, rawDt);
      }
      this.troyRig?.update(this.elapsedSec, dt);
      this.deskGardenRig?.update(dt, this.elapsedSec);
      this.windowBirdRig?.update(dt);
      this.weatherRig?.update(dt, this.elapsedSec);
      this.deskSnowGlobeRig?.update(dt, this.elapsedSec);

      if (this.livingRig) {
        const leftIdx = Math.max(0, this.currentSpread - 1);
        const rightIdx = Math.min(totalLeaves - 1, this.currentSpread);
        const leftLeaf = this.leaves[leftIdx];
        const rightLeaf = this.leaves[rightIdx];
        const leftLeafTurn = leftLeaf?.turn ?? 1;
        const rightLeafTurn = rightLeaf?.turn ?? 0;
        const leftLeafHoverLift = leftLeaf?.hoverLift ?? 0;
        const rightLeafHoverLift = rightLeaf?.hoverLift ?? 0;
        const activeLeavesSettled =
          this.currentSpread > 0 &&
          this.currentSpread < totalLeaves &&
          leftLeafTurn > 0.78 &&
          rightLeafTurn < 0.22;
        const leftPageTex = leftLeaf?.backMat.map ?? null;
        const rightPageTex = rightLeaf?.frontMat.map ?? null;
        const audioMetrics = this.livingMusic.sampleLiveAudioMetrics(dt, this.elapsedSec);
        this.livingRig.update({
          dt,
          elapsedSec: this.elapsedSec,
          spreadIndex: this.currentSpread,
          totalLeaves,
          openFactor,
          leftLeafTurn,
          rightLeafTurn,
          leftLeafHoverLift,
          rightLeafHoverLift,
          activeLeavesSettled,
          isPageAlive: this.pageAlive,
          cinemaVariant: this.cinemaVariant,
          leftPageTex,
          rightPageTex,
          audioMetrics,
        });
      }

      if (this.hardware) {
        this.ribbonSwayImpulse = THREE.MathUtils.damp(this.ribbonSwayImpulse, 0, 2.8, dt);
        this.hardware.updateRibbonSway(this.elapsedSec, this.ribbonSwayImpulse);
      }
      if (this.windowRoomRig) {
        const owlState = this.windowRoomRig.getOwlState();
        if (owlState !== this.lastOwlState) {
          this.lastOwlState = owlState;
          this.callbacks.onTwilightOwlStateChange?.(owlState);
        }
        const owlIdleAttentive = this.windowRoomRig.isOwlIdleAttentive();
        if (owlIdleAttentive !== this.lastOwlIdleAttentive) {
          this.lastOwlIdleAttentive = owlIdleAttentive;
          this.callbacks.onOwlIdleAttentionChange?.(owlIdleAttentive);
        }
        const owlWingFlapping = this.windowRoomRig.isOwlWingFlapping();
        const owlWingFlapCount = this.windowRoomRig.getOwlWingFlapCount();
        if (
          owlWingFlapping !== this.lastOwlWingFlapping ||
          owlWingFlapCount !== this.lastOwlWingFlapCount
        ) {
          const flapSource = this.windowRoomRig.getOwlWingFlapSource();
          if (owlWingFlapCount > this.lastOwlWingFlapCount && flapSource === 'hover') {
            this.audio.playOwlWingFlap();
          }
          this.lastOwlWingFlapping = owlWingFlapping;
          this.lastOwlWingFlapCount = owlWingFlapCount;
          this.callbacks.onOwlWingFlapChange?.(owlWingFlapping, owlWingFlapCount, flapSource);
        }
        const traffic = this.windowRoomRig.getCourtyardTrafficSnapshot();
        const trafficKey = `${traffic.activeCount}:${traffic.backWindowCount}:${traffic.rightWindowCount}:${traffic.leadCarId}:${traffic.leadCarZone}`;
        if (trafficKey !== this.lastTrafficKey) {
          this.lastTrafficKey = trafficKey;
          this.callbacks.onCourtyardTrafficChange?.(traffic);
        }
      }
      anyActive = true;
    }

    // 5. Update OrbitControls damping
    const controlsMoved = this.controls.update();
    if (controlsMoved && !this.isSoftwareGl) {
      anyActive = true;
    }

    // 6. Update spatialized miniature battle audio & winter garden birdsong synchronized with the cage bird
    this.syncTroySpatialAudio();
    this.syncWinterGardenBirdAudio(dt);

    // 7. Complete any smooth fade-out tail of the snow globe ambient wind after exiting
    if (this.snowfallAmbientAudio.isFadingOrActive()) {
      this.emitSnowfallAmbientState(
        this.snowfallAmbientAudio.update(this.audio.getContext(), dt, this.elapsedSec),
      );
      anyActive = true;
    }

    return anyActive;
  }

  private hasLeafOrCameraInFlight(): boolean {
    if (this.cameraTransitionActive) return true;
    for (let i = 0; i < this.leaves.length; i++) {
      const leaf = this.leaves[i];
      if (Math.abs(leaf.targetTurn - leaf.turn) > 0.002 || Math.abs(leaf.velocity) > 0.005) {
        return true;
      }
    }
    return false;
  }

  private afterDraw(cb: () => void): void {
    const settleDelayMs = this.hasLeafOrCameraInFlight() ? 45 : 140;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, settleDelayMs);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } else {
      this.frameId = window.setTimeout(cb, settleDelayMs);
    }
  }

  public requestRender(): void {
    if (this.disposed || this.pageHidden) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame((now) => {
      if (this.disposed || this.pageHidden) {
        this.renderBusy = false;
        return;
      }
      this.renderDirty = false;
      const rawDt = this.lastTickTime > 0 ? Math.max(0, (now - this.lastTickTime) / 1000) : 1 / 60;
      const dt = Math.min(rawDt, 0.5);
      this.lastTickTime = now;

      const stillMoving = this.stepSimulation(dt, rawDt);
      const renderScene =
        this.snowGlobeOpen && this.snowGlobeSanctuaryRig
          ? this.snowGlobeSanctuaryRig.scene
          : this.scene;
      this.renderer.render(renderScene, this.camera);
      this.renderer.domElement.dataset.renderedSpread = String(this.currentSpread);
      this.renderer.domElement.dataset.leavesSettled = this.hasLeafOrCameraInFlight() ? '0' : '1';
      this.renderer.domElement.dataset.snowglobeOpen = String(this.snowGlobeOpen);
      if (this.livingRig) {
        this.renderer.domElement.dataset.livingPresence = this.livingRig.getPresence().toFixed(2);
      }

      const done = () => {
        if (this.disposed) return;
        this.renderBusy = false;
        if ((stillMoving || this.renderDirty) && !this.pageHidden) {
          this.requestRender();
        } else {
          this.lastTickTime = 0;
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    }
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown, { capture: true });
    this.renderer.domElement.removeEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.boundPointerCancel);
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.controls.dispose();
    this.livingMusic.dispose();
    this.troyAudio.dispose();
    this.snowfallAmbientAudio.dispose();
    this.winterGardenBirdAudio.dispose();
    this.audio.dispose();

    this.leaves.forEach((leaf) => {
      leaf.disposables.forEach((d) => d.dispose());
    });
    this.plushRig?.disposables.forEach((d) => d.dispose());
    this.photoFrameRig?.disposables.forEach((d) => d.dispose());
    this.windowRoomRig?.disposables.forEach((d) => d.dispose());
    this.troyRig?.disposables.forEach((d) => d.dispose());
    if (this.reducedMotionQuery && this.boundReducedMotionChange) {
      this.reducedMotionQuery.removeEventListener?.('change', this.boundReducedMotionChange);
    }
    this.deskGardenRig?.dispose();
    this.windowBirdRig?.dispose();
    this.weatherRig?.disposables.forEach((d) => d.dispose());
    this.livingRig?.disposables.forEach((d) => d.dispose());
    this.deskSnowGlobeRig?.dispose();
    this.snowGlobeSanctuaryRig?.dispose();
    if (this.bookPbr) {
      Object.values(this.bookPbr).forEach((tex) => tex.dispose());
    }
    this.paperRimMat?.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
