import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PaperAudioSynth } from './audioSynth';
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
import {
  CAMERA_CONTROL_LIMITS,
  evaluateTwoFingerTwistDelta,
  orbitPositionAroundTargetYaw,
  type TouchPoint2D,
} from './cameraTouchMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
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

export type {
  OwlInteractionKind,
  OwlWingFlapSource,
  TroyAudioProximityState,
  TwilightOwlState,
  WeatherOverlayMode,
};
import {
  createContactShadowTexture,
  createFaceTexture,
  createLinenBumpTexture,
  createPageEdgeTexture,
  createPaperBumpTexture,
  createSpineTexture,
  createWoodDeskTextures,
} from './proceduralTextures';

export type CameraPresetId =
  | 'studio'
  | 'reading'
  | 'reading-left'
  | 'reading-right'
  | 'binding'
  | 'plush'
  | 'frame'
  | 'troy'
  | 'window-right'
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
  onPageAudioPlay?: (count: number) => void;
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

const CAMERA_PRESETS: Record<CameraPresetId, { pos: [number, number, number]; target: [number, number, number] }> = {
  studio: {
    pos: [-0.52, 4.24, 5.96],
    target: [-0.58, 0.40, -0.24],
  },
  reading: {
    pos: [0.0, 5.45, 0.45],
    target: [0.0, 0.10, 0.04],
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
  frame: {
    pos: [-1.42, 1.08, 1.08],
    target: [-2.84, 0.48, -0.96],
  },
  troy: {
    pos: [...TROY_DIORAMA_PLACEMENT.cameraPos],
    target: [...TROY_DIORAMA_PLACEMENT.cameraTarget],
  },
  'window-right': {
    pos: [...RIGHT_WINDOW_BOUNDS.cameraPos],
    target: [...RIGHT_WINDOW_BOUNDS.cameraTarget],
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

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private audio = new PaperAudioSynth();
  private troyAudio = new TroyBattleSpatialAudio();
  private readonly camRightVec = new THREE.Vector3();
  private lastTroyAudioState: TroyAudioProximityState = 'silent';
  private lastOwlState: TwilightOwlState = 'away';
  private lastOwlIdleAttentive = false;
  private lastOwlWingFlapping = false;
  private lastOwlWingFlapCount = 0;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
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
  private weatherRig?: WeatherOverlayRig;
  private elapsedSec = 0;
  private leaves: LeafRuntime[] = [];
  private hitMeshes: THREE.Object3D[] = [];

  private linenBump!: THREE.CanvasTexture;
  private paperBump!: THREE.CanvasTexture;
  private maxAnisotropy = 4;

  private currentSpread: number;
  private lastBookOpenFactor = -1;
  private activeCameraPreset: CameraPresetId = 'studio';
  private activeLightingMood: LightingMoodId = 'lamp';
  private bloodMoonActive = false;
  private userHasOrbited = false;
  private cameraTransitionActive = false;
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
  private activeTouchPts = new Map<number, TouchPoint2D>();
  private hadMultiTouch = false;

  // On-demand render scheduler with afterDraw pacing on software WebGL
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTickTime = 0;
  private disposed = false;

  // Bound event listeners for clean teardown
  private boundResize: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerCancel: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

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
    this.isSoftwareGl = detectSoftwareGl();
    this.currentSpread = clampSpread(initialSpread, initialLeaves.length);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_MOODS.lamp.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);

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
      this.userHasOrbited = true;
    });
    this.controls.addEventListener('change', () => {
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

    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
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
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 20;
    this.keyLight.shadow.camera.left = -8.4;
    this.keyLight.shadow.camera.right = 5.6;
    this.keyLight.shadow.camera.top = 5.5;
    this.keyLight.shadow.camera.bottom = -5.5;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.012;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(mood.rimColor, mood.rimIntensity);
    this.rimLight.position.set(-4.2, 3.6, -4.4);
    this.scene.add(this.rimLight);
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

    // 1b. Cozy warm-lit interior study room wall, recessed wooden window, falling snow & floating dust motes
    const windowRoomRig = createCozyWindowRoom(
      this.maxAnisotropy,
      () => {
        if (!this.disposed) this.requestRender();
      },
      this.renderer.getPixelRatio(),
    );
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
    const troyRig = createTroyDiorama(this.maxAnisotropy, !this.isSoftwareGl);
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
    this.linenBump = createLinenBumpTexture(this.maxAnisotropy);
    this.paperBump = createPaperBumpTexture(this.maxAnisotropy);
    const spineTex = createSpineTexture(this.maxAnisotropy);
    const pageEdgeTex = createPageEdgeTexture(this.maxAnisotropy);

    this.hardware = createBookHardware(spineTex, this.linenBump, pageEdgeTex);
    this.bookRoot.add(this.hardware.spineGroup);

    leafSpecs.forEach((spec, idx) => {
      const runtime = this.createLeafRuntime(spec, idx, leafSpecs.length);
      this.leaves.push(runtime);
      this.bookRoot.add(runtime.root);
      this.hitMeshes.push(runtime.hitMesh);
    });

    this.syncBookTransformAndBlocks(true);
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

    const frontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: frontTex,
      bumpMap: spec.isCover ? this.linenBump : this.paperBump,
      bumpScale: spec.isCover ? 0.014 : 0.005,
      roughness: spec.isCover ? 0.88 : 0.94,
      metalness: spec.isCover ? 0.04 : 0.0,
      envMapIntensity: spec.isCover ? 0.35 : 0.18,
      side: THREE.FrontSide,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: backTex,
      bumpMap: spec.isCover ? this.linenBump : this.paperBump,
      bumpScale: spec.isCover ? 0.014 : 0.005,
      roughness: spec.isCover ? 0.88 : 0.94,
      metalness: spec.isCover ? 0.04 : 0.0,
      envMapIntensity: spec.isCover ? 0.35 : 0.18,
      side: THREE.FrontSide,
    });
    disposables.push(frontMat, backMat);

    if (spec.isCover) {
      const { pageWidth, pageHeight, coverOverhangX, coverOverhangZ, coverThickness } =
        BOOK_DIMENSIONS;
      const coverW = pageWidth + coverOverhangX;
      const coverH = pageHeight + coverOverhangZ * 2;

      const pivot = new THREE.Group();
      const boardCoreMat = new THREE.MeshStandardMaterial({
        color: 0x4b1d64,
        bumpMap: this.linenBump,
        bumpScale: 0.012,
        roughness: 0.88,
        metalness: 0.04,
      });
      disposables.push(boardCoreMat);

      const coreGeo = new THREE.BoxGeometry(coverW, coverThickness, coverH);
      disposables.push(coreGeo);
      const coreMesh = new THREE.Mesh(coreGeo, boardCoreMat);
      coreMesh.position.set(coverW * 0.5, 0, 0);
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      coreMesh.userData.leafIndex = index;
      pivot.add(coreMesh);

      // Front cover face (+Y, upright when turn = 0)
      const faceGeo = new THREE.PlaneGeometry(coverW - 0.01, coverH - 0.01);
      disposables.push(faceGeo);

      const frontPlane = new THREE.Mesh(faceGeo, frontMat);
      frontPlane.rotation.x = -Math.PI / 2;
      frontPlane.position.set(coverW * 0.5, coverThickness * 0.5 + 0.0018, 0);
      frontPlane.receiveShadow = true;
      frontPlane.userData.leafIndex = index;
      pivot.add(frontPlane);

      // Back cover face (-Y, rotated so it becomes upright +Y when turned to PI)
      const backPlane = new THREE.Mesh(faceGeo, backMat);
      backPlane.rotation.order = 'ZYX';
      backPlane.rotation.x = -Math.PI / 2;
      backPlane.rotation.z = Math.PI;
      backPlane.position.set(coverW * 0.5, -(coverThickness * 0.5 + 0.0018), 0);
      backPlane.receiveShadow = true;
      backPlane.userData.leafIndex = index;
      pivot.add(backPlane);

      // Brass corner protectors on outer corners of hardcover board
      const corners = createBrassCornerGuards(coverW, coverH, coverThickness);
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

    // Flexible 3D Paper Leaf with dual-face curved BufferGeometry
    const geometry = this.createPaperBufferGeometry();
    disposables.push(geometry);

    const mesh = new THREE.Mesh(geometry, [frontMat, backMat]);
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
    const uvs = new Float32Array(totalVerts * 2);

    for (let iz = 0; iz <= SEG_Z; iz++) {
      const v = iz / SEG_Z;
      for (let ix = 0; ix <= SEG_X; ix++) {
        const u = ix / SEG_X;
        const idx = iz * (SEG_X + 1) + ix;
        // Front face UV
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
        // Back face UV (mirrored u so verso is upright when turned 180 deg)
        const bIdx = VERTS_PER_SIDE + idx;
        uvs[bIdx * 2] = 1 - u;
        uvs[bIdx * 2 + 1] = v;
      }
    }

    const indicesPerSide = SEG_X * SEG_Z * 6;
    const indices = new Uint16Array(indicesPerSide * 2);
    let ptr = 0;

    // Front face triangles (+Y upward winding)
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

    // Back face triangles (-Y winding, becomes +Y when turned onto left stack)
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

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.clearGroups();
    geometry.addGroup(0, indicesPerSide, 0);
    geometry.addGroup(indicesPerSide, indicesPerSide, 1);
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
    const posAttr = geometry.attributes.position as THREE.BufferAttribute;
    const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
    const stackY = computeLeafStackY(leafIndex, leaf.turn, totalLeaves);

    for (let iz = 0; iz <= SEG_Z; iz++) {
      const v = iz / SEG_Z;
      for (let ix = 0; ix <= SEG_X; ix++) {
        const u = ix / SEG_X;
        const pt = evaluatePageCurlVertex(
          u,
          v,
          leaf.turn,
          pageWidth,
          pageHeight,
          false,
          leaf.hoverLift,
          openFactor,
        );

        const idx = iz * (SEG_X + 1) + ix;
        const bIdx = VERTS_PER_SIDE + idx;

        // Front vertex displaced +halfThickness along normal
        posAttr.setXYZ(
          idx,
          pt.x + pt.nx * paperHalfThickness,
          stackY + pt.y + pt.ny * paperHalfThickness,
          pt.z,
        );
        normAttr.setXYZ(idx, pt.nx, pt.ny, pt.nz);

        // Back vertex displaced -halfThickness along normal (reversed normal)
        posAttr.setXYZ(
          bIdx,
          pt.x - pt.nx * paperHalfThickness,
          stackY + pt.y - pt.ny * paperHalfThickness,
          pt.z,
        );
        normAttr.setXYZ(bIdx, -pt.nx, -pt.ny, -pt.nz);
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  private syncBookTransformAndBlocks(_instant: boolean): void {
    if (this.leaves.length === 0) return;
    const totalLeaves = this.leaves.length;
    const frontCoverTurn = this.leaves[0].turn;
    const backCoverTurn = this.leaves[totalLeaves - 1].turn;
    const metrics = computeBookStackMetrics(totalLeaves);

    const targetX = computeBookCenterShiftX(frontCoverTurn, backCoverTurn, BOOK_DIMENSIONS.pageWidth);
    this.bookRoot.position.x = targetX;

    // Keep contact shadow centered under the book body and scaled when closed vs open
    const openAmount = Math.max(0, Math.min(1, frontCoverTurn - backCoverTurn));
    this.bookContactShadow.position.x =
      this.bookRoot.position.x + (1 - frontCoverTurn) * 1.05 - backCoverTurn * 1.05;
    this.bookContactShadow.scale.set(0.56 + openAmount * 0.44, 1, 1);

    // Dynamically hinge the curved spine so it seals top-to-bottom cover edges when closed
    // (left side on closed front, right side on closed back) and tucks beneath the gutter when open
    const midTurn = (frontCoverTurn + backCoverTurn) * 0.5;
    const openSpineY = metrics.bottomCoverY + 0.014;
    this.hardware.spinePivot.rotation.z = midTurn * Math.PI;
    this.hardware.spinePivot.position.y =
      metrics.closedMidY * (1 - openAmount) + openSpineY * openAmount;
    this.hardware.spinePivot.scale.y = metrics.closedThickness / this.hardware.spineBaseThickness;

    // Update left & right stacked page block thickness strictly inside the physical cavity
    // between bottomCoverTopY and the settled paper stack so it never pokes through any cover or leaf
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
    this.hardware.leftBlock.visible = frontFlatOpen && leftSettled > 0.25 && leftHeight > 0.003;
    if (this.hardware.leftBlock.visible) {
      this.hardware.leftBlock.scale.y = leftHeight / this.hardware.blockBaseHeight;
      this.hardware.leftBlock.position.y = blockBottomY + leftHeight * 0.5;
    }

    const rightTopY = Math.min(
      maxBlockTopY,
      metrics.firstPaperY + Math.max(0, rightSettled - 1) * metrics.paperPitch - 0.004,
    );
    const rightHeight = rightTopY - blockBottomY;
    this.hardware.rightBlock.visible = backFlatOpen && rightSettled > 0.25 && rightHeight > 0.003;
    if (this.hardware.rightBlock.visible) {
      this.hardware.rightBlock.scale.y = rightHeight / this.hardware.blockBaseHeight;
      this.hardware.rightBlock.position.y = blockBottomY + rightHeight * 0.5;
    }
  }

  public goToSpread(targetSpread: number, playAudio: boolean = true): void {
    const clamped = clampSpread(targetSpread, this.leaves.length);
    if (clamped === this.currentSpread) return;

    const prevSpread = this.currentSpread;
    const direction = clamped > prevSpread ? 1 : -1;
    const pageCount = Math.abs(clamped - prevSpread);

    const movingCover =
      clamped === 0 ||
      prevSpread === 0 ||
      clamped === this.leaves.length ||
      prevSpread === this.leaves.length;

    this.currentSpread = clamped;
    this.windowRoomRig?.notifyBookInteraction();
    this.leaves.forEach((leaf, idx) => {
      leaf.targetTurn = computeLeafTargetTurn(idx, clamped);
      leaf.targetHoverLift = 0;
    });

    if (playAudio) {
      this.audio.playPageTurn({
        isCover: movingCover,
        direction,
        pageCount,
      });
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
  }

  public nextSpread(): void {
    this.goToSpread(this.currentSpread + 1, true);
  }

  public prevSpread(): void {
    this.goToSpread(this.currentSpread - 1, true);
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
    this.cameraTransitionActive = true;
    this.applyTouchControlsForPreset(this.activeCameraPreset, width, height);
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.audio.unlock();
    if (preset === 'owl' || preset === 'moon') {
      if (this.activeLightingMood !== 'twilight') {
        this.setLightingMood('twilight');
        this.callbacks.onLightingMoodChange?.('twilight');
      }
      if (this.windowRoomRig?.isCurtainsClosed()) {
        this.setCurtainsClosed(false);
      }
    }
    const changed = this.activeCameraPreset !== preset;
    this.activeCameraPreset = preset;
    this.userHasOrbited = false;
    this.glideToActivePreset();
    if (changed) {
      this.callbacks.onCameraPresetChange?.(preset);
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
    }

    this.windowRoomRig?.setBloodMoon(isBlood);
    this.troyRig?.setBloodMoon(isBlood);
    this.photoFrameRig?.setBloodMoon(isBlood);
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

  public setWeatherOverlay(mode: WeatherOverlayMode): void {
    this.weatherRig?.setMode(mode);
    this.troyRig?.setWeather(mode);
    this.requestRender();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
    this.troyAudio.setEnabled(enabled);
    if (enabled) {
      this.audio.unlock();
    }
    this.syncTroySpatialAudio();
    this.requestRender();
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
      }
    }
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      this.activeTouchPts.delete(e.pointerId);
      if (this.activeTouchPts.size === 0) {
        this.hadMultiTouch = false;
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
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
    if (Math.hypot(dx, dy) > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_mouse, this.camera);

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

    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) {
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

    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_mouse, this.camera);
    const overPlush = Boolean(
      this.plushRig && this.raycaster.intersectObject(this.plushRig.hitProxy, false).length > 0,
    );
    const overFrame = Boolean(
      !overPlush &&
        this.photoFrameRig &&
        this.raycaster.intersectObject(this.photoFrameRig.hitProxy, false).length > 0,
    );
    const overTroy = Boolean(
      !overPlush &&
        !overFrame &&
        this.troyRig &&
        this.raycaster.intersectObject(this.troyRig.hitProxy, false).length > 0,
    );
    const hits =
      overPlush || overFrame || overTroy ? [] : this.raycaster.intersectObjects(this.hitMeshes, false);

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

    const overMoon = Boolean(
      !overPlush &&
        !overFrame &&
        !overTroy &&
        !overCurtain &&
        !overOwl &&
        hits.length === 0 &&
        this.activeLightingMood === 'twilight' &&
        this.windowRoomRig &&
        !this.windowRoomRig.isCurtainsClosed() &&
        this.raycaster.intersectObject(this.windowRoomRig.moonHitProxy, false).length > 0,
    );
    this.windowRoomRig?.setMoonHovered(overMoon);

    const rightWindowHits =
      !overPlush &&
      !overFrame &&
      !overTroy &&
      !overCurtain &&
      !overOwl &&
      !overMoon &&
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
      overPlush !== this.hoveringPlush ||
      overFrame !== this.hoveringFrame ||
      overTroy !== this.hoveringTroy ||
      overCurtain !== this.hoveringCurtain ||
      overOwl !== this.hoveringOwl ||
      overMoon !== this.hoveringMoon ||
      overRightWindow !== this.hoveringRightWindow
    ) {
      if (nextHovered >= 0 && nextHovered !== this.hoveredLeafIndex) {
        this.windowRoomRig?.notifyBookInteraction();
      }
      this.hoveredLeafIndex = nextHovered;
      this.hoveringPlush = overPlush;
      this.hoveringFrame = overFrame;
      this.hoveringTroy = overTroy;
      this.hoveringCurtain = overCurtain;
      this.hoveringOwl = overOwl;
      this.hoveringMoon = overMoon;
      this.hoveringRightWindow = overRightWindow;
      this.renderer.domElement.style.cursor =
        nextHovered >= 0 ||
        overPlush ||
        overFrame ||
        overTroy ||
        overCurtain ||
        overOwl ||
        overMoon ||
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
      this.camera.position.set(...responsive.pos);
      this.controls.target.set(...responsive.target);
      this.controls.update();
    }

    this.requestRender();
  }

  private stepSimulation(dt: number, rawDt: number = dt): boolean {
    let anyActive = false;
    const totalLeaves = this.leaves.length;
    const changedFlags = new Uint8Array(totalLeaves);

    // 1. Advance spring turns & hover curl for every leaf first (paper turns faster than covers)
    for (let i = 0; i < totalLeaves; i++) {
      const leaf = this.leaves[i];
      const stiffness = leaf.spec.isCover ? 24 : 44;
      const damping = leaf.spec.isCover ? 9.6 : 11.6;

      if (Math.abs(leaf.targetTurn - leaf.turn) > 0.0004 || Math.abs(leaf.velocity) > 0.001) {
        const res = stepSpring(leaf.turn, leaf.targetTurn, leaf.velocity, stiffness, damping, dt);
        leaf.turn = res.value;
        leaf.velocity = res.velocity;
        changedFlags[i] = 1;
        if (!res.settled) anyActive = true;
      }

      if (Math.abs(leaf.targetHoverLift - leaf.hoverLift) > 0.002) {
        leaf.hoverLift = THREE.MathUtils.damp(leaf.hoverLift, leaf.targetHoverLift, 11, dt);
        changedFlags[i] = 1;
        anyActive = true;
      } else if (leaf.hoverLift !== leaf.targetHoverLift) {
        leaf.hoverLift = leaf.targetHoverLift;
        changedFlags[i] = 1;
      }
    }

    // 2. Recompute book openness after cover springs advance so stationary resting paper leaves
    // flatten smoothly beneath a closing cover and re-arch cleanly when opened
    const openFactor = this.getBookOpenFactor();
    const openFactorChanged = Math.abs(openFactor - this.lastBookOpenFactor) > 0.0004;
    this.lastBookOpenFactor = openFactor;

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

    // 2. Smooth exponential camera preset / focus transition
    if (this.cameraTransitionActive) {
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

    // 4. Advance falling snow outside the cozy window, candle shimmer, miniature Troy & weather overlay
    if (this.windowRoomRig || this.troyRig || this.weatherRig) {
      this.elapsedSec += dt;
      if (this.windowRoomRig) {
        this.windowRoomRig.setOwlCameraPosition(
          this.camera.position.x,
          this.camera.position.y,
          this.camera.position.z,
        );
        this.windowRoomRig.update(dt, this.elapsedSec, rawDt);
      }
      this.troyRig?.update(this.elapsedSec, dt);
      this.weatherRig?.update(dt, this.elapsedSec);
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
      }
      anyActive = true;
    }

    // 5. Update OrbitControls damping
    const controlsMoved = this.controls.update();
    if (controlsMoved && !this.isSoftwareGl) {
      anyActive = true;
    }

    // 6. Update spatialized miniature battle audio inside the Troy diorama
    this.syncTroySpatialAudio();

    return anyActive;
  }

  private afterDraw(cb: () => void): void {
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
          this.frameId = window.setTimeout(cb, 140);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } else {
      this.frameId = window.setTimeout(cb, 140);
    }
  }

  public requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame((now) => {
      if (this.disposed) return;
      this.renderDirty = false;
      const rawDt = this.lastTickTime > 0 ? Math.max(0, (now - this.lastTickTime) / 1000) : 1 / 60;
      const dt = Math.min(rawDt, 0.25);
      this.lastTickTime = now;

      const stillMoving = this.stepSimulation(dt, rawDt);
      this.renderer.render(this.scene, this.camera);

      const done = () => {
        if (this.disposed) return;
        this.renderBusy = false;
        if (stillMoving || this.renderDirty) {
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
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.boundPointerCancel);
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.controls.dispose();
    this.troyAudio.dispose();
    this.audio.dispose();

    this.leaves.forEach((leaf) => {
      leaf.disposables.forEach((d) => d.dispose());
    });
    this.plushRig?.disposables.forEach((d) => d.dispose());
    this.photoFrameRig?.disposables.forEach((d) => d.dispose());
    this.windowRoomRig?.disposables.forEach((d) => d.dispose());
    this.troyRig?.disposables.forEach((d) => d.dispose());
    this.weatherRig?.disposables.forEach((d) => d.dispose());
    this.linenBump?.dispose();
    this.paperBump?.dispose();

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
