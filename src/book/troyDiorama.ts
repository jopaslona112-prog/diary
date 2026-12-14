import * as THREE from 'three';
import {
  ACHAEAN_SHIP_PLACEMENTS,
  DIORAMA_SKY_ENCLOSURE,
  TROY_DIORAMA_PLACEMENT,
  evaluateTroyTerrainY,
  type FactionId,
} from './troyDioramaMath';
import { createTroyBattleEffects } from './troyBattleEffects';
import { buildSculptedTrojanHorse, buildSculptedWarChariot } from './troySculptedModels';
import {
  WARRIOR_SHADOW_MOOD_STYLE,
  computeTroyShadowLightOffset,
} from './troyWarriorShadowMath';
import {
  WEATHER_MOOD_PALETTES,
  type WeatherOverlayMode,
} from './weatherOverlayMath';
import { createDioramaBirdsRig } from './dioramaBirds';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';

export type TroyLightingMood = 'lamp' | 'daylight' | 'twilight';

export interface TroyDioramaRig {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  update: (elapsedSec: number, dt?: number) => void;
  setMood: (mood: TroyLightingMood) => void;
  setBloodMoon: (active: boolean) => void;
  setWeather: (mode: WeatherOverlayMode) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Generates a hand-painted museum diorama Mediterranean sky cyclorama texture:
 * warm sunlit Aegean horizon glow, soft distant Anatolian foothills, cerulean mid-sky,
 * delicate high cirrus brush strokes, and deep zenith framing the sky headroom above Troy.
 */
function createDioramaSkyBackdropTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth vertical Mediterranean sky gradient (zenith -> horizon)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#44638c');
  skyGrad.addColorStop(0.28, '#6588b3');
  skyGrad.addColorStop(0.58, '#95b2cf');
  skyGrad.addColorStop(0.80, '#d8c8b4');
  skyGrad.addColorStop(0.92, '#e6cfb2');
  skyGrad.addColorStop(1.0, '#c8b093');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit atmospheric glow toward the Aegean horizon right side
  const sunGlow = ctx.createRadialGradient(w * 0.72, h * 0.78, 8, w * 0.72, h * 0.78, w * 0.42);
  sunGlow.addColorStop(0.0, 'rgba(255, 241, 212, 0.42)');
  sunGlow.addColorStop(0.45, 'rgba(255, 224, 178, 0.16)');
  sunGlow.addColorStop(1.0, 'rgba(255, 224, 178, 0.0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Delicate painted high-altitude wispy cirrus streaks
  const wisps: Array<{ x: number; y: number; rx: number; ry: number; a: number }> = [
    { x: 0.22, y: 0.24, rx: 0.15, ry: 0.024, a: 0.14 },
    { x: 0.46, y: 0.18, rx: 0.18, ry: 0.020, a: 0.12 },
    { x: 0.76, y: 0.26, rx: 0.16, ry: 0.022, a: 0.13 },
    { x: 0.34, y: 0.38, rx: 0.14, ry: 0.018, a: 0.10 },
    { x: 0.64, y: 0.42, rx: 0.13, ry: 0.018, a: 0.10 },
  ];
  for (const wisp of wisps) {
    ctx.save();
    ctx.translate(wisp.x * w, wisp.y * h);
    ctx.scale(1, (wisp.ry * h) / (wisp.rx * w));
    const wg = ctx.createRadialGradient(0, 0, 2, 0, 0, wisp.rx * w);
    wg.addColorStop(0, `rgba(255, 250, 240, ${wisp.a})`);
    wg.addColorStop(1, 'rgba(255, 250, 240, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, wisp.rx * w, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Distant atmospheric Anatolian mountain ridges fading into horizon haze
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.85);
  ctx.bezierCurveTo(w * 0.14, h * 0.78, w * 0.26, h * 0.81, w * 0.40, h * 0.86);
  ctx.bezierCurveTo(w * 0.56, h * 0.90, w * 0.68, h * 0.84, w * 0.82, h * 0.88);
  ctx.bezierCurveTo(w * 0.90, h * 0.90, w * 0.96, h * 0.89, w, h * 0.90);
  ctx.lineTo(w, h);
  ctx.closePath();
  const ridgeGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
  ridgeGrad.addColorStop(0, 'rgba(130, 128, 138, 0.34)');
  ridgeGrad.addColorStop(1, 'rgba(148, 132, 112, 0.50)');
  ctx.fillStyle = ridgeGrad;
  ctx.fill();

  // Subtle fine painted linen canvas weave so the backdrop feels handcrafted
  for (let i = 0; i < 2200; i++) {
    const px = (i * 97) % w;
    const py = (i * 53) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,242,0.03)' : 'rgba(30,40,60,0.03)';
    ctx.fillRect(px, py, 2, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Generates a warm Mediterranean tabletop diorama terrain texture: sun-baked ochre Pergamon
 * limestone hillside on the left, dusty Scamander battlefield plain with chariot tracks in
 * the center, and golden Aegean sand sloping into shallow turquoise water on the right.
 */
function createTroyTerrainTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Horizontal Mediterranean topography gradient (rich sun-baked Anatolian ochre -> dusty battlefield -> wet beach sand)
  const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0.0, '#856e4c');
  baseGrad.addColorStop(0.24, '#9b7f54');
  baseGrad.addColorStop(0.54, '#b89460');
  baseGrad.addColorStop(0.74, '#caa672');
  baseGrad.addColorStop(0.84, '#9e835a');
  baseGrad.addColorStop(1.0, '#4f6d73');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft dry olive-sage scrub, terracotta battle dust & limestone hillside outcrops
  const patches: Array<{ x: number; y: number; rx: number; ry: number; color: string }> = [
    { x: 0.14, y: 0.22, rx: 0.20, ry: 0.16, color: 'rgba(84, 92, 54, 0.42)' },
    { x: 0.18, y: 0.78, rx: 0.18, ry: 0.15, color: 'rgba(92, 98, 58, 0.38)' },
    { x: 0.32, y: 0.16, rx: 0.16, ry: 0.12, color: 'rgba(104, 102, 64, 0.32)' },
    { x: 0.42, y: 0.86, rx: 0.20, ry: 0.12, color: 'rgba(116, 98, 62, 0.34)' },
    { x: 0.50, y: 0.48, rx: 0.26, ry: 0.22, color: 'rgba(134, 88, 48, 0.38)' },
    { x: 0.54, y: 0.56, rx: 0.16, ry: 0.14, color: 'rgba(92, 56, 34, 0.34)' },
    { x: 0.44, y: 0.34, rx: 0.14, ry: 0.12, color: 'rgba(84, 54, 34, 0.28)' },
    { x: 0.24, y: 0.46, rx: 0.16, ry: 0.13, color: 'rgba(196, 174, 134, 0.30)' },
    { x: 0.62, y: 0.24, rx: 0.16, ry: 0.14, color: 'rgba(170, 132, 82, 0.26)' },
  ];
  for (const p of patches) {
    const cx = p.x * w;
    const cy = p.y * h;
    const rx = p.rx * w;
    const ry = p.ry * h;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const rg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    rg.addColorStop(0, p.color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Worn sandy road leading straight out of the Scaean Gate toward the Trojan Horse & plain
  ctx.save();
  ctx.strokeStyle = 'rgba(216, 188, 140, 0.42)';
  ctx.lineWidth = 36;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.42);
  ctx.quadraticCurveTo(w * 0.44, h * 0.44, w * 0.68, h * 0.56);
  ctx.stroke();

  // Twin chariot & Trojan Horse rolling tracks curving through the dust
  ctx.strokeStyle = 'rgba(96, 68, 38, 0.30)';
  ctx.lineWidth = 2.6;
  for (const offset of [-9, 9]) {
    ctx.beginPath();
    ctx.moveTo(w * 0.24, h * 0.42 + offset);
    ctx.quadraticCurveTo(w * 0.45, h * 0.45 + offset, w * 0.66, h * 0.56 + offset);
    ctx.stroke();
  }
  ctx.restore();

  // Organic deterministic mulberry32 sand grain & miniature pebbles (zero lattice lines)
  let seed = 0x51f29a3b;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8200; i++) {
    const px = Math.floor(rand() * w);
    const py = Math.floor(rand() * h);
    const sz = rand() > 0.84 ? 3 : 2;
    const light = rand() > 0.48;
    ctx.fillStyle = light ? 'rgba(242, 224, 184, 0.14)' : 'rgba(72, 48, 26, 0.14)';
    ctx.fillRect(px, py, sz, sz);

    const bx = px >> 1;
    const by = py >> 1;
    const bv = light ? 150 : 106;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(bx, by, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = Math.min(anisotropy, 4);

  return { map, bumpMap };
}

/**
 * Generates warm cyclopean Anatolian limestone ashlar masonry + bump map for Troy's walls & towers.
 */
function createLimestoneAshlarTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#8f7b5d';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#484848';
  bCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.45);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const tone = ((r * 17 + c * 31) & 15) - 8;
      const cr = Math.min(255, Math.max(0, 204 + tone * 2));
      const cg = Math.min(255, Math.max(0, 184 + tone * 2));
      const cb = Math.min(255, Math.max(0, 148 + tone * 1.5));
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      const bv = Math.min(230, Math.max(135, 178 + tone * 3));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }

  for (let i = 0; i < 1800; i++) {
    const px = (i * 79) % size;
    const py = (i * 151) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 246, 224, 0.08)' : 'rgba(68, 52, 34, 0.09)';
    ctx.fillRect(px, py, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(anisotropy, 4);

  return { map, bumpMap };
}

/**
 * Generates handcrafted timber plank wood texture with dark plank seams & bronze nail studs
 * for the legendary wooden Trojan Horse.
 */
function createTrojanPlankTexture(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#8d5b34';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const planks = 8;
  const pH = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * pH;
    const shift = ((p * 29) % 24) - 12;
    ctx.fillStyle = `rgb(${150 + shift},${98 + Math.round(shift * 0.7)},${56 + Math.round(shift * 0.5)})`;
    ctx.fillRect(0, y + 1, size, pH - 2);

    // Subtle timber grain streaks per plank
    for (let s = 0; s < 14; s++) {
      const sy = y + 3 + (s * 7) % Math.max(4, pH - 5);
      ctx.fillStyle = s % 2 === 0 ? 'rgba(64, 34, 16, 0.14)' : 'rgba(222, 168, 108, 0.10)';
      ctx.fillRect(0, sy, size, 1.5);
    }

    // Plank seam groove
    ctx.fillStyle = '#3b2110';
    ctx.fillRect(0, y, size, 2);
    bCtx.fillStyle = '#2c2c2c';
    bCtx.fillRect(0, y, size, 2);

    // Staggered vertical plank butt-joint & tiny bronze rivet nails
    const jointX = ((p * 89 + 42) % (size - 40)) + 20;
    ctx.fillStyle = '#3d2211';
    ctx.fillRect(jointX, y, 2, pH);
    bCtx.fillStyle = '#343434';
    bCtx.fillRect(jointX, y, 2, pH);

    ctx.fillStyle = '#c89b52';
    for (const dx of [-6, 7]) {
      ctx.beginPath();
      ctx.arc(jointX + dx, y + pH * 0.32, 1.8, 0, Math.PI * 2);
      ctx.arc(jointX + dx, y + pH * 0.70, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(anisotropy, 4);

  return { map, bumpMap };
}

/**
 * Generates crisp circular hoplite shield emblem textures differentiating Trojans & Achaeans.
 */
function createShieldEmblemTexture(faction: FactionId): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  // Burnished bronze rim
  ctx.fillStyle = '#cfa04e';
  ctx.fillRect(0, 0, size, size);

  // Inner painted shield field
  ctx.fillStyle = faction === 'troy' ? '#8c1f24' : '#1d3c74';
  ctx.beginPath();
  ctx.arc(c, c, c * 0.80, 0, Math.PI * 2);
  ctx.fill();

  // Golden border ring
  ctx.strokeStyle = '#e5bf6e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  if (faction === 'troy') {
    // Trojan 8-ray radiant golden sun/star emblem
    ctx.fillStyle = '#f0cc78';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? c * 0.50 : c * 0.20;
      const px = c + Math.cos(ang) * r;
      const py = c + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // Achaean iconic golden-ivory Greek Lambda (Λ) chevron emblem
    ctx.strokeStyle = '#f2e0b6';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(c - 22, c + 24);
    ctx.lineTo(c, c - 26);
    ctx.lineTo(c + 22, c + 24);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an engraved antique-brass museum nameplate ("ТРОЯ · ИЛИАДА") for the plinth front.
 */
function createBrassPlaqueTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0.0, '#b98f44');
  grad.addColorStop(0.5, '#e2be72');
  grad.addColorStop(1.0, '#a67d37');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#4c3412';
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Corner brass pins
  ctx.fillStyle = '#4c3412';
  for (const [px, py] of [
    [13, 13],
    [w - 13, 13],
    [13, h - 13],
    [w - 13, h - 13],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#2d1c08';
  ctx.font = '700 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ТРОЯ · ИЛИАДА', w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Generates a soft translucent Aegean coastal water texture with gentle white shore foam.
 */
function createAegeanWaterTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, 'rgba(220, 242, 244, 0.62)');
  grad.addColorStop(0.16, 'rgba(62, 148, 168, 0.78)');
  grad.addColorStop(0.55, 'rgba(28, 96, 134, 0.88)');
  grad.addColorStop(1.0, 'rgba(16, 58, 96, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Delicate curved Mediterranean wavelets & soft shore foam arcs
  ctx.strokeStyle = 'rgba(226, 246, 252, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let row = 0; row < 18; row++) {
    const baseY = (row + 0.5) * (h / 18);
    const startX = 20 + ((row * 53) % (w - 90));
    const len = 26 + (row % 3) * 14;
    ctx.beginPath();
    ctx.moveTo(startX, baseY);
    ctx.quadraticCurveTo(startX + len * 0.5, baseY - 3.5, startX + len, baseY + 1);
    ctx.stroke();
  }

  // Soft translucent white sea-foam ribbons curling along the beach edge
  for (let s = 0; s < 3; s++) {
    ctx.strokeStyle = `rgba(244, 251, 252, ${0.34 - s * 0.09})`;
    ctx.lineWidth = 3.2 - s * 0.7;
    ctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      const fx = 10 + s * 11 + Math.sin(y * 0.048 + s * 1.4) * 5;
      if (y === 0) ctx.moveTo(fx, y);
      else ctx.lineTo(fx, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a warm radial fire glow texture for the Trojan watchtower braziers & Achaean campfire.
 */
function createFireGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 244, 200, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 162, 56, 0.72)');
  grad.addColorStop(0.75, 'rgba(235, 92, 24, 0.18)');
  grad.addColorStop(1, 'rgba(220, 68, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}



/**
 * Builds a miniature black-hulled Achaean Greek pentekonter warship beached on the golden sand,
 * with curved upturned prow/stern, bronze waterline ram, miniature oars, and billowing striped sail.
 */
function buildAchaeanGalley(
  hullMat: THREE.Material,
  deckMat: THREE.Material,
  sailMat: THREE.Material,
  bronzeMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): { group: THREE.Group; sail: THREE.Mesh } {
  const ship = new THREE.Group();

  // Tapered curved galley hull
  const hullGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.068, 0.52, 2, 2, 10));
  const hPos = hullGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const nz = z / 0.26; // -1..+1
    const pinch = Math.max(0.14, 1 - nz * nz * 0.86);
    const keelPinch = y < 0 ? 0.62 : 1.0;
    const sheerLift = nz * nz * 0.042;
    hPos.setXYZ(i, x * pinch * keelPinch, y + sheerLift, z);
  }
  hPos.needsUpdate = true;
  hullGeo.computeVertexNormals();

  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.042;
  hull.castShadow = true;
  ship.add(hull);

  // Bronze naval ram prow (+Z) & graceful curved stern horn (-Z)
  const ram = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.082, 6)), bronzeMat);
  ram.rotation.x = Math.PI / 2;
  ram.position.set(0, 0.036, 0.29);
  ship.add(ram);

  const sternCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.078, -0.24),
    new THREE.Vector3(0, 0.14, -0.28),
    new THREE.Vector3(0, 0.175, -0.245),
  ]);
  const sternPost = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(sternCurve, 8, 0.011, 6, false)),
    hullMat,
  );
  ship.add(sternPost);

  // Timber deck & central mast + yardarm
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.10, 0.014, 0.34)), deckMat);
  deck.position.set(0, 0.072, 0);
  ship.add(deck);

  const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.010, 0.36, 7)), deckMat);
  mast.position.set(0, 0.245, 0.01);
  ship.add(mast);

  const yard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 7)), deckMat);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, 0.355, 0.02);
  ship.add(yard);

  // Billowing curved square Greek linen sail
  const sailGeo = trackGeo(new THREE.PlaneGeometry(0.22, 0.19, 8, 8));
  const sPos = sailGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const sx = sPos.getX(i);
    const sy = sPos.getY(i);
    const billow = Math.cos((sx / 0.11) * Math.PI * 0.48) * Math.cos((sy / 0.095) * Math.PI * 0.45) * 0.045;
    sPos.setZ(i, billow);
  }
  sPos.needsUpdate = true;
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0, 0.262, 0.025);
  ship.add(sail);

  // Miniature rowing oars projecting along both flanks
  const oarGeo = trackGeo(new THREE.CylinderGeometry(0.0025, 0.0025, 0.15, 4));
  for (let o = -2; o <= 2; o++) {
    for (const side of [-1, 1]) {
      const oar = new THREE.Mesh(oarGeo, deckMat);
      oar.position.set(side * 0.095, 0.048, o * 0.056);
      oar.rotation.z = side * 1.18;
      ship.add(oar);
    }
  }

  return { group: ship, sail };
}

/**
 * Builds a miniature striped cream-and-terracotta Greek galley sail texture.
 */
function createGreekSailTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#efe2c8';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#9e3528';
  ctx.fillRect(0, 14, size, 16);
  ctx.fillRect(0, size - 30, size, 16);

  // Aegean royal-blue Greek wave border stripe across the center
  ctx.fillStyle = '#254a84';
  ctx.fillRect(0, size * 0.45, size, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}



/**
 * Assembles the handcrafted museum-style tabletop miniature diorama of the Battle of Troy,
 * the Achaean army & ships, the walls & Scaean Gate of Troy, and the wooden Trojan Horse.
 */
export function createTroyDiorama(
  anisotropy: number,
  enableRealTimeShadows = true,
  shadowMapSize = 1024,
): TroyDioramaRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  const { width, depth, baseHeight, seaLevelY, horseLocalPos, gateLocalPos } = TROY_DIORAMA_PLACEMENT;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  // === SHARED PBR MATERIALS ===
  const plinthWalnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x352014,
      roughness: 0.46,
      metalness: 0.06,
      envMapIntensity: 0.55,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8b15f,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 0.95,
    }),
  );
  const bronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc28f48,
      roughness: 0.34,
      metalness: 0.82,
      envMapIntensity: 0.85,
    }),
  );
  const ironBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x36322f,
      roughness: 0.52,
      metalness: 0.72,
      envMapIntensity: 0.6,
    }),
  );

  const { map: terrainMap, bumpMap: terrainBump } = createTroyTerrainTexture(anisotropy);
  trackTex(terrainMap);
  trackTex(terrainBump);
  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terrainMap,
      bumpMap: terrainBump,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const { map: stoneMap, bumpMap: stoneBump } = createLimestoneAshlarTexture(anisotropy);
  trackTex(stoneMap);
  trackTex(stoneBump);
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stoneMap,
      bumpMap: stoneBump,
      bumpScale: 0.022,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebe0cc,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );
  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa6492d,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  const { map: plankMap, bumpMap: plankBump } = createTrojanPlankTexture(anisotropy);
  trackTex(plankMap);
  trackTex(plankBump);
  const trojanPlankMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plankMap,
      bumpMap: plankBump,
      bumpScale: 0.024,
      roughness: 0.76,
      metalness: 0.04,
    }),
  );
  const darkTimberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2b17,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const ropeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc5a36e,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const troyClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c2128,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const achaeanClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x204788,
      roughness: 0.76,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a882,
      roughness: 0.74,
      metalness: 0.0,
    }),
  );
  const cypressMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d4a2b,
      roughness: 0.90,
      metalness: 0.0,
    }),
  );

  // === 1. HANDCRAFTED WALNUT & BRASS MUSEUM DIORAMA PLINTH ===
  const plinthBottom = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.14, 0.036, depth + 0.14)),
    plinthWalnutMat,
  );
  plinthBottom.position.y = 0.018;
  plinthBottom.receiveShadow = true;
  plinthBottom.castShadow = true;
  root.add(plinthBottom);

  const plinthBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.06, baseHeight - 0.018, depth + 0.06)),
    plinthWalnutMat,
  );
  plinthBody.position.y = 0.036 + (baseHeight - 0.018) * 0.5;
  plinthBody.receiveShadow = true;
  plinthBody.castShadow = true;
  root.add(plinthBody);

  // Thin inlaid antique-brass trim rails framing the diorama board
  const railLongGeo = trackGeo(new THREE.BoxGeometry(width + 0.08, 0.012, 0.014));
  const railShortGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.012, depth + 0.08));
  for (const rz of [-(halfD + 0.032), halfD + 0.032]) {
    const rail = new THREE.Mesh(railLongGeo, brassMat);
    rail.position.set(0, baseHeight + 0.008, rz);
    root.add(rail);
  }
  for (const rx of [-(halfW + 0.032), halfW + 0.032]) {
    const rail = new THREE.Mesh(railShortGeo, brassMat);
    rail.position.set(rx, baseHeight + 0.008, 0);
    root.add(rail);
  }

  // Engraved miniature brass nameplate on the front lip of the plinth
  const plaqueTex = trackTex(createBrassPlaqueTexture(anisotropy));
  const plaqueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plaqueTex,
      roughness: 0.34,
      metalness: 0.72,
    }),
  );
  const plaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.056, 0.012)), plaqueMat);
  plaque.position.set(0, 0.048, halfD + 0.038);
  root.add(plaque);

  // === 1b. MUSEUM DIORAMA SKY BOUNDARY FRAME & PAINTED SKY BACKDROPS ===
  const { frameHalfW, frameHalfD, skyTopY } = DIORAMA_SKY_ENCLOSURE;
  const skyHeight = skyTopY - baseHeight;
  const skyMidY = baseHeight + skyHeight * 0.5;

  const skyTex = trackTex(createDioramaSkyBackdropTexture(anisotropy));
  const initialSkyTint = WEATHER_MOOD_PALETTES.lamp.skyBackdropTint.none;
  const skyBackdropMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkyTint,
      map: skyTex,
      emissive: new THREE.Color(initialSkyTint),
      emissiveMap: skyTex,
      emissiveIntensity: 0.58,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  // Four slender antique-brass corner columns rising from plinth corners to the sky cornice
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.015, skyHeight, 10));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.032, 10));
  const finialGeo = trackGeo(new THREE.SphereGeometry(0.020, 10, 8));
  const corners: Array<[number, number]> = [
    [-frameHalfW, -frameHalfD],
    [frameHalfW, -frameHalfD],
    [-frameHalfW, frameHalfD],
    [frameHalfW, frameHalfD],
  ];
  for (const [cx, cz] of corners) {
    const pillar = new THREE.Mesh(pillarGeo, brassMat);
    pillar.position.set(cx, skyMidY, cz);
    root.add(pillar);

    const baseCollar = new THREE.Mesh(collarGeo, brassMat);
    baseCollar.position.set(cx, baseHeight + 0.02, cz);
    root.add(baseCollar);

    const topCollar = new THREE.Mesh(collarGeo, brassMat);
    topCollar.position.set(cx, skyTopY - 0.022, cz);
    root.add(topCollar);

    const finial = new THREE.Mesh(finialGeo, brassMat);
    finial.position.set(cx, skyTopY + 0.026, cz);
    root.add(finial);
  }

  // Four-sided upper walnut & brass cornice framing the top sky boundary (open center for natural light)
  const corniceLongWalnutGeo = trackGeo(new THREE.BoxGeometry(frameHalfW * 2 + 0.044, 0.036, 0.034));
  const corniceShortWalnutGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.036, frameHalfD * 2 + 0.044));
  const corniceLongBrassGeo = trackGeo(new THREE.BoxGeometry(frameHalfW * 2 + 0.052, 0.009, 0.040));
  const corniceShortBrassGeo = trackGeo(new THREE.BoxGeometry(0.040, 0.009, frameHalfD * 2 + 0.052));
  for (const cz of [-frameHalfD, frameHalfD]) {
    const beam = new THREE.Mesh(corniceLongWalnutGeo, plinthWalnutMat);
    beam.position.set(0, skyTopY, cz);
    root.add(beam);

    const trim = new THREE.Mesh(corniceLongBrassGeo, brassMat);
    trim.position.set(0, skyTopY - 0.020, cz);
    root.add(trim);
  }
  for (const cx of [-frameHalfW, frameHalfW]) {
    const beam = new THREE.Mesh(corniceShortWalnutGeo, plinthWalnutMat);
    beam.position.set(cx, skyTopY, 0);
    root.add(beam);

    const trim = new THREE.Mesh(corniceShortBrassGeo, brassMat);
    trim.position.set(cx, skyTopY - 0.020, 0);
    root.add(trim);
  }

  // L-shaped hand-painted Mediterranean sky cyclorama panels on Back (-Z) and Left (-X) sides
  // with finished dark walnut exterior backing so the diorama reads as a bespoke shadowbox stage
  const backSkyPanel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(width + 0.04, skyHeight - 0.02)),
    skyBackdropMat,
  );
  backSkyPanel.position.set(0, skyMidY - 0.005, -(halfD + 0.012));
  root.add(backSkyPanel);

  const backWalnutBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.08, skyHeight, 0.020)),
    plinthWalnutMat,
  );
  backWalnutBacking.position.set(0, skyMidY, -(halfD + 0.026));
  root.add(backWalnutBacking);

  const leftSkyPanel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(depth + 0.04, skyHeight - 0.02)),
    skyBackdropMat,
  );
  leftSkyPanel.rotation.y = Math.PI * 0.5;
  leftSkyPanel.position.set(-(halfW + 0.012), skyMidY - 0.005, 0);
  root.add(leftSkyPanel);

  const leftWalnutBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.020, skyHeight, depth + 0.08)),
    plinthWalnutMat,
  );
  leftWalnutBacking.position.set(-(halfW + 0.026), skyMidY, 0);
  root.add(leftWalnutBacking);

  // Subtle brass corner joinery strip at the inner back-left sky seam
  const innerSkySeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.012, skyHeight - 0.02, 0.012)),
    brassMat,
  );
  innerSkySeam.position.set(-(halfW + 0.010), skyMidY - 0.005, -(halfD + 0.010));
  root.add(innerSkySeam);

  // === 2. SCULPTED MEDITERRANEAN COASTAL TERRAIN & SHIMMERING AEGEAN WATER ===
  const terrainGeo = trackGeo(new THREE.BoxGeometry(width, 1, depth, 42, 1, 34));
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tUv = terrainGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const ly = tPos.getY(i);
    const lz = tPos.getZ(i);
    const topY = evaluateTroyTerrainY(lx, lz, width, depth);
    const finalY = ly > 0 ? topY : baseHeight - 0.004;
    tPos.setY(i, finalY);
    if (ly > 0) {
      tUv.setXY(i, (lx + halfW) / width, 1 - (lz + halfD) / depth);
    }
  }
  tPos.needsUpdate = true;
  tUv.needsUpdate = true;
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Translucent shimmering Aegean Sea cove hugging the right/front-right shoreline
  const waterTex = trackTex(createAegeanWaterTexture());
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: waterTex,
      transparent: true,
      opacity: 0.86,
      roughness: 0.16,
      metalness: 0.12,
      envMapIntensity: 0.8,
    }),
  );
  const waterW = width * 0.36;
  const waterPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(waterW, depth - 0.02, 12, 12)),
    waterMat,
  );
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(halfW - waterW * 0.5 - 0.005, seaLevelY + 0.015, 0);
  waterPlane.receiveShadow = true;
  root.add(waterPlane);

  // === 3. FORTIFIED WALLS OF TROY, SCAEAN GATE, WATCHTOWERS & ACROPOLIS TEMPLE ===
  const citadelGroup = new THREE.Group();
  const wallX = gateLocalPos.x;

  // North & South cyclopean stone rampart walls flanking the Scaean Gate
  const addRampartSegment = (x: number, z: number, lenZ: number, wallH: number, rotY = 0): number => {
    const seg = new THREE.Group();
    const baseY = evaluateTroyTerrainY(x, z, width, depth) - 0.03;
    seg.position.set(x, baseY, z);
    seg.rotation.y = rotY;

    const wallBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.15, wallH, lenZ)),
      stoneMat,
    );
    wallBody.position.y = wallH * 0.5;
    wallBody.castShadow = true;
    wallBody.receiveShadow = true;
    seg.add(wallBody);

    // Individual stone merlon crenellations along the parapet edge
    const merlonCount = Math.max(3, Math.floor(lenZ / 0.105));
    const merlonGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.056, 0.055));
    for (let m = 0; m < merlonCount; m++) {
      const mz = -lenZ * 0.44 + (m / Math.max(1, merlonCount - 1)) * lenZ * 0.88;
      const merlon = new THREE.Mesh(merlonGeo, stoneMat);
      merlon.position.set(0.048, wallH + 0.026, mz);
      merlon.castShadow = true;
      merlon.receiveShadow = true;
      seg.add(merlon);
    }

    citadelGroup.add(seg);
    return baseY + wallH;
  };

  const northRampartTopY = addRampartSegment(wallX - 0.04, -0.82, 0.64, 0.34, 0.10);
  const southRampartTopY = addRampartSegment(wallX + 0.01, 0.58, 0.96, 0.33, -0.08);

  // Scaean Gate archway + heavy stone lintel + twin slightly open bronze-studded timber gates
  const gateBaseY = evaluateTroyTerrainY(wallX, gateLocalPos.z, width, depth) - 0.02;
  const gateLintel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.20, 0.13, 0.44)),
    stoneMat,
  );
  gateLintel.position.set(wallX, gateBaseY + 0.33, gateLocalPos.z);
  gateLintel.castShadow = true;
  citadelGroup.add(gateLintel);

  const gateDarkPortal = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.27, 0.30)),
    ironBandMat,
  );
  gateDarkPortal.position.set(wallX - 0.02, gateBaseY + 0.135, gateLocalPos.z);
  citadelGroup.add(gateDarkPortal);

  // Slightly ajar double timber gate leaves inviting the Trojan Horse in
  const gateLeafGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.25, 0.145));
  const leftGateDoor = new THREE.Mesh(gateLeafGeo, darkTimberMat);
  leftGateDoor.position.set(wallX - 0.04, gateBaseY + 0.13, gateLocalPos.z - 0.12);
  leftGateDoor.rotation.y = 0.52;
  citadelGroup.add(leftGateDoor);

  const rightGateDoor = new THREE.Mesh(gateLeafGeo, darkTimberMat);
  rightGateDoor.position.set(wallX - 0.04, gateBaseY + 0.13, gateLocalPos.z + 0.12);
  rightGateDoor.rotation.y = -0.45;
  citadelGroup.add(rightGateDoor);

  // Twin flanking watchtowers with battlements, fluttering crimson Trojan banners & fire braziers
  const animatedBanners: THREE.Mesh[] = [];
  const animatedFlames: Array<{ flame: THREE.Mesh; halo: THREE.Sprite; phase: number; baseScale: number }> = [];
  const fireGlowTex = trackTex(createFireGlowTexture());
  const fireHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: fireGlowTex,
      color: 0xffa63a,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const flameMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd97d }));

  const addBrazier = (parent: THREE.Object3D, x: number, y: number, z: number, phase: number, scale = 1.0) => {
    const bowl = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036 * scale, 0.022 * scale, 0.03 * scale, 8)),
      ironBandMat,
    );
    bowl.position.set(x, y + 0.015 * scale, z);
    parent.add(bowl);

    const flame = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.022 * scale, 0.062 * scale, 7)),
      flameMat,
    );
    flame.position.set(x, y + 0.052 * scale, z);
    parent.add(flame);

    const halo = new THREE.Sprite(fireHaloMat);
    halo.position.set(x, y + 0.058 * scale, z);
    const baseScale = 0.22 * scale;
    halo.scale.set(baseScale, baseScale, 1);
    parent.add(halo);

    animatedFlames.push({ flame, halo, phase, baseScale });
  };

  const smokeSources: Array<{ x: number; y: number; z: number; maxRise: number; scale: number; count: number }> = [];
  const towerSpecs: Array<{ x: number; z: number; h: number; phase: number }> = [
    { x: wallX + 0.02, z: gateLocalPos.z - 0.28, h: 0.48, phase: 0.4 },
    { x: wallX + 0.02, z: gateLocalPos.z + 0.28, h: 0.48, phase: 2.3 },
  ];
  for (const t of towerSpecs) {
    const tBaseY = evaluateTroyTerrainY(t.x, t.z, width, depth) - 0.03;
    const tower = new THREE.Group();
    tower.position.set(t.x, tBaseY, t.z);

    const shaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, t.h, 0.24)), stoneMat);
    shaft.position.y = t.h * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tower.add(shaft);

    const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.27, 0.052, 0.27)), stoneMat);
    crown.position.y = t.h + 0.026;
    tower.add(crown);

    // Corner tower merlons
    const cMerlonGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.052, 0.06));
    for (const [mx, mz] of [
      [-0.10, -0.10],
      [0.10, -0.10],
      [-0.10, 0.10],
      [0.10, 0.10],
    ]) {
      const m = new THREE.Mesh(cMerlonGeo, stoneMat);
      m.position.set(mx, t.h + 0.072, mz);
      tower.add(m);
    }

    // Trojan crimson-and-gold war banner mast
    const mast = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.006, 0.007, 0.26, 6)),
      brassMat,
    );
    mast.position.set(0.06, t.h + 0.16, 0.04);
    tower.add(mast);

    const banner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.14, 0.075, 4, 1)), troyClothMat);
    banner.position.set(0.13, t.h + 0.24, 0.04);
    tower.add(banner);
    animatedBanners.push(banner);

    // Flickering signal fire brazier atop each watchtower + rising dark smoke trail
    addBrazier(tower, -0.02, t.h + 0.052, -0.02, t.phase, 0.95);
    smokeSources.push({
      x: t.x - 0.02,
      y: tBaseY + t.h + 0.11,
      z: t.z - 0.02,
      maxRise: 0.42,
      scale: 0.12,
      count: 4,
    });
    citadelGroup.add(tower);
  }

  // Hilltop Acropolis Temple of Athena crowning Pergamon behind the ramparts
  const templeX = -1.18;
  const templeZ = -0.34;
  const templeBaseY = evaluateTroyTerrainY(templeX, templeZ, width, depth) - 0.015;
  const temple = new THREE.Group();
  temple.position.set(templeX, templeBaseY, templeZ);
  temple.rotation.y = 0.08;

  const stylobate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.052, 0.50)), marbleMat);
  stylobate.position.y = 0.026;
  stylobate.castShadow = true;
  temple.add(stylobate);

  const cella = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.20, 0.17, 0.34)), stoneMat);
  cella.position.y = 0.052 + 0.085;
  temple.add(cella);

  const colGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.017, 0.18, 8));
  for (const cx of [-0.135, 0.135]) {
    for (const cz of [-0.19, -0.065, 0.065, 0.19]) {
      const col = new THREE.Mesh(colGeo, marbleMat);
      col.position.set(cx, 0.052 + 0.09, cz);
      temple.add(col);
    }
  }

  const entablature = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.032, 0.48)), marbleMat);
  entablature.position.y = 0.052 + 0.18 + 0.016;
  temple.add(entablature);

  // Pitched terracotta temple roof & gable pediment
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.185, 0);
  roofShape.lineTo(0.185, 0);
  roofShape.lineTo(0, 0.095);
  roofShape.closePath();
  const roofGeo = trackGeo(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 0.50,
      bevelEnabled: false,
    }),
  );
  roofGeo.translate(0, 0, -0.25);
  const roof = new THREE.Mesh(roofGeo, terracottaMat);
  roof.position.y = 0.052 + 0.21;
  roof.castShadow = true;
  temple.add(roof);
  citadelGroup.add(temple);

  // Sculpted multi-tier Mediterranean cypress trees & limestone outcrops framing the Pergamon hillside
  const cypressTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.016, 0.085, 6));
  const cypressTier1Geo = trackGeo(new THREE.ConeGeometry(0.052, 0.13, 8));
  const cypressTier2Geo = trackGeo(new THREE.ConeGeometry(0.042, 0.13, 8));
  const cypressTier3Geo = trackGeo(new THREE.ConeGeometry(0.028, 0.11, 8));
  const cypressDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x223a21,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const cypressPositions: Array<[number, number, number]> = [
    [-1.16, 0.42, 1.06],
    [-1.24, 0.62, 0.88],
    [-1.12, -0.92, 0.96],
    [-1.26, 0.14, 0.82],
  ];
  for (const [cx, cz, sc] of cypressPositions) {
    const cy = evaluateTroyTerrainY(cx, cz, width, depth) - 0.01;
    const tree = new THREE.Group();
    tree.position.set(cx, cy, cz);
    tree.scale.setScalar(sc);
    const trunk = new THREE.Mesh(cypressTrunkGeo, darkTimberMat);
    trunk.position.y = 0.042;
    tree.add(trunk);

    const t1 = new THREE.Mesh(cypressTier1Geo, cypressDarkMat);
    t1.position.y = 0.115;
    t1.castShadow = true;
    tree.add(t1);

    const t2 = new THREE.Mesh(cypressTier2Geo, cypressMat);
    t2.position.set(0.004, 0.185, -0.003);
    t2.rotation.y = 0.5;
    t2.castShadow = true;
    tree.add(t2);

    const t3 = new THREE.Mesh(cypressTier3Geo, cypressDarkMat);
    t3.position.y = 0.25;
    t3.castShadow = true;
    tree.add(t3);
    citadelGroup.add(tree);
  }

  // Scattered Anatolian limestone boulders along the Pergamon ridge & shore margin
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.042, 0));
  const boulderSpecs: Array<[number, number, number, number, number]> = [
    [-1.08, 0.78, 1.2, 0.65, 0.9],
    [-0.98, 0.88, 0.8, 0.55, 0.8],
    [-1.04, -1.04, 1.1, 0.6, 1.0],
    [0.12, -0.96, 0.9, 0.5, 0.75],
    [-0.58, 1.06, 0.85, 0.45, 0.85],
  ];
  for (const [bx, bz, sx, sy, sz] of boulderSpecs) {
    const by = evaluateTroyTerrainY(bx, bz, width, depth) - 0.008;
    const rock = new THREE.Mesh(boulderGeo, stoneMat);
    rock.position.set(bx, by + 0.012 * sy, bz);
    rock.scale.set(sx, sy, sz);
    rock.rotation.set(bx * 2.1, bz * 3.3, 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    citadelGroup.add(rock);
  }
  root.add(citadelGroup);

  // === 4. HERO CENTERPIECE: THE SCULPTED WOODEN TROJAN HORSE ===
  const trojanHorse = buildSculptedTrojanHorse(
    trojanPlankMat,
    darkTimberMat,
    ironBandMat,
    brassMat,
    ropeMat,
    achaeanClothMat,
    trackGeo,
  );
  const horseGroundY = evaluateTroyTerrainY(horseLocalPos.x, horseLocalPos.z, width, depth) - 0.005;
  trojanHorse.position.set(horseLocalPos.x, horseGroundY, horseLocalPos.z);
  trojanHorse.rotation.y = horseLocalPos.rotationY;
  root.add(trojanHorse);

  // === 5. REALISTIC ARTICULATED FIGHTING WARRIORS + LIVE BATTLEFIELD EFFECTS ===
  const troyShieldTex = trackTex(createShieldEmblemTexture('troy'));
  const achaeanShieldTex = trackTex(createShieldEmblemTexture('achaean'));
  const troyShieldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: troyShieldTex,
      roughness: 0.34,
      metalness: 0.58,
    }),
  );
  const achaeanShieldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: achaeanShieldTex,
      roughness: 0.34,
      metalness: 0.58,
    }),
  );

  // === 6. SCULPTED MINIATURE BRONZE WAR CHARIOT CHARGING ON THE SOUTHERN FLANK ===
  const chariotHorseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5d3922,
      roughness: 0.68,
      metalness: 0.06,
    }),
  );
  const chariotSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      roughness: 0.24,
      metalness: 0.90,
    }),
  );
  const chariot = buildSculptedWarChariot(
    bronzeMat,
    darkTimberMat,
    chariotHorseMat,
    troyClothMat,
    skinMat,
    chariotSteelMat,
    trackGeo,
  );
  const chariotX = -0.34;
  const chariotZ = 0.92;
  const chariotBaseY = evaluateTroyTerrainY(chariotX, chariotZ, width, depth) - 0.004;
  chariot.position.set(chariotX, chariotBaseY, chariotZ);
  chariot.rotation.y = 0.24;
  root.add(chariot);

  // === 7. TWO BEACHED ACHAEAN GREEK GALLEYS ALONG THE AEGEAN SHORELINE ===
  const sailTex = trackTex(createGreekSailTexture());
  const sailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sailTex,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const galleyHullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a1c15,
      roughness: 0.74,
      metalness: 0.08,
    }),
  );

  const animatedSails: THREE.Mesh[] = [];
  for (const s of ACHAEAN_SHIP_PLACEMENTS) {
    const galley = buildAchaeanGalley(galleyHullMat, darkTimberMat, sailMat, bronzeMat, trackGeo);
    const sy = Math.max(seaLevelY - 0.008, evaluateTroyTerrainY(s.x, s.z, width, depth) - 0.012);
    galley.group.position.set(s.x, sy, s.z);
    galley.group.rotation.y = s.rotationY;
    galley.group.scale.setScalar(s.scale);
    galley.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    root.add(galley.group);
    animatedSails.push(galley.sail);
  }

  // Achaean coastal commander's linen pavilion tent & beachhead campfire strictly on dry sand
  const tentX = 0.42;
  const tentZ = -0.96;
  const tentY = evaluateTroyTerrainY(tentX, tentZ, width, depth) - 0.006;
  const tentGroup = new THREE.Group();
  tentGroup.position.set(tentX, tentY, tentZ);
  tentGroup.rotation.y = -0.32;

  const tentShape = new THREE.Shape();
  tentShape.moveTo(-0.11, 0);
  tentShape.lineTo(0.11, 0);
  tentShape.lineTo(0, 0.155);
  tentShape.closePath();
  const tentGeo = trackGeo(
    new THREE.ExtrudeGeometry(tentShape, {
      depth: 0.24,
      bevelEnabled: false,
    }),
  );
  tentGeo.translate(0, 0, -0.12);
  const tentBody = new THREE.Mesh(tentGeo, marbleMat);
  tentBody.castShadow = true;
  tentGroup.add(tentBody);

  const tentBanner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.048, 0.246)),
    achaeanClothMat,
  );
  tentBanner.position.set(0, 0.138, 0);
  tentGroup.add(tentBanner);

  const tentPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.20, 6)),
    brassMat,
  );
  tentPole.position.set(0, 0.10, 0.122);
  tentGroup.add(tentPole);
  root.add(tentGroup);

  // Campfire brazier nestled cleanly on dry sand beside the Achaean pavilion tent
  const campX = 0.62;
  const campZ = -0.86;
  const campY = evaluateTroyTerrainY(campX, campZ, width, depth);
  addBrazier(root, campX, campY - 0.005, campZ, 4.1, 1.05);
  smokeSources.push({
    x: campX,
    y: campY + 0.06,
    z: campZ,
    maxRise: 0.44,
    scale: 0.12,
    count: 4,
  });

  // Mount articulated fighting soldiers, flaming arrow volleys, clash sparks, burning wreckage, smoke, dust & embers
  const battleEffects = createTroyBattleEffects({
    northRampartTopY,
    southRampartTopY,
    smokeSources,
    bronzeMat,
    goldMat: brassMat,
    skinMat,
    troyClothMat,
    achaeanClothMat,
    troyShieldMat,
    achaeanShieldMat,
    darkTimberMat,
    ironBandMat,
    fireHaloMat,
    flameMat,
  });
  root.add(battleEffects.group);
  disposables.push(...battleEffects.disposables);

  // Mount dynamic soaring miniature Aegean gulls & Anatolian eagles inside the diorama sky boundary
  const birdsRig = createDioramaBirdsRig();
  root.add(birdsRig.group);
  disposables.push(...birdsRig.disposables);

  // Dedicated tight-frustum SpotLight aligned along the exact book-spread keyLight direction
  // so miniature warriors cast crisp, high-resolution dynamic shadows across the battlefield & walls.
  const initialShadowMood = WARRIOR_SHADOW_MOOD_STYLE.lamp;
  const troyKeyShadowLight = new THREE.SpotLight(
    initialShadowMood.spotColorHex,
    initialShadowMood.spotIntensity,
    7.4,
    0.44,
    0.68,
    1.0,
  );
  troyKeyShadowLight.position.set(...computeTroyShadowLightOffset('lamp', 4.4));
  troyKeyShadowLight.target.position.set(0, 0.14, 0);
  troyKeyShadowLight.castShadow = enableRealTimeShadows;
  troyKeyShadowLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  troyKeyShadowLight.shadow.camera.near = 1.8;
  troyKeyShadowLight.shadow.camera.far = 7.2;
  troyKeyShadowLight.shadow.bias = -0.00025;
  troyKeyShadowLight.shadow.normalBias = 0.004;
  troyKeyShadowLight.shadow.radius = 2.2;
  root.add(troyKeyShadowLight);
  root.add(troyKeyShadowLight.target);

  // Warm tabletop miniature firelight balanced with troyKeyShadowLight so exposure harmonizes with the book spread
  const dioramaLight = new THREE.PointLight(
    0xffa042,
    initialShadowMood.fireLightIntensity,
    4.0,
    1.65,
  );
  dioramaLight.position.set(-0.22, 0.92, 0.04);
  root.add(dioramaLight);

  // Simplified invisible bounding-box click/hover proxy covering the diorama stage + sky frame
  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.14, skyTopY, depth + 0.14)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.position.set(0, skyTopY * 0.5, 0);
  hitProxy.userData.isTroyDiorama = true;
  root.add(hitProxy);

  let baseLightIntensity = initialShadowMood.fireLightIntensity;
  let activeMood: TroyLightingMood = 'lamp';
  let activeWeather: WeatherOverlayMode = 'none';
  let bloodMoonActive = false;
  const targetSkyColor = new THREE.Color(initialSkyTint);

  const syncSkyBackdropMood = () => {
    if (bloodMoonActive && activeMood === 'twilight') {
      targetSkyColor.setHex(BLOOD_MOON_SCENE_PALETTE.troySkyTint);
      return;
    }
    const skyTintHex = WEATHER_MOOD_PALETTES[activeMood].skyBackdropTint[activeWeather];
    targetSkyColor.setHex(skyTintHex);
  };

  const applyTroyLighting = () => {
    const mood = activeMood;
    const isBlood = bloodMoonActive && mood === 'twilight';
    const moodStyle = WARRIOR_SHADOW_MOOD_STYLE[mood];
    troyKeyShadowLight.position.set(...computeTroyShadowLightOffset(mood, 4.4));

    if (isBlood) {
      troyKeyShadowLight.color.setHex(BLOOD_MOON_SCENE_PALETTE.troyLightColor);
      troyKeyShadowLight.intensity = moodStyle.spotIntensity * 1.18;
      baseLightIntensity = moodStyle.fireLightIntensity * 1.25;
      dioramaLight.color.setHex(BLOOD_MOON_SCENE_PALETTE.troyLightColor);
      waterMat.color.setHex(BLOOD_MOON_SCENE_PALETTE.troyWaterTint);
      skyBackdropMat.emissiveIntensity = 0.62;
    } else {
      troyKeyShadowLight.color.setHex(moodStyle.spotColorHex);
      troyKeyShadowLight.intensity = moodStyle.spotIntensity;
      baseLightIntensity = moodStyle.fireLightIntensity;
      if (mood === 'daylight') {
        dioramaLight.color.setHex(0xffcf88);
        waterMat.color.setHex(0xffffff);
        skyBackdropMat.emissiveIntensity = 0.66;
      } else if (mood === 'twilight') {
        dioramaLight.color.setHex(0xff9536);
        waterMat.color.setHex(0xb8c4f2);
        skyBackdropMat.emissiveIntensity = 0.44;
      } else {
        dioramaLight.color.setHex(0xffa042);
        waterMat.color.setHex(0xdcebf7);
        skyBackdropMat.emissiveIntensity = 0.58;
      }
    }
    dioramaLight.intensity = baseLightIntensity;
    syncSkyBackdropMood();
  };

  const setMood = (mood: TroyLightingMood) => {
    activeMood = mood;
    if (mood !== 'twilight') {
      bloodMoonActive = false;
    }
    applyTroyLighting();
    battleEffects.setMood(mood);
    birdsRig.setMood(mood);
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active && activeMood === 'twilight';
    applyTroyLighting();
  };

  const setWeather = (mode: WeatherOverlayMode) => {
    activeWeather = mode;
    syncSkyBackdropMood();
    birdsRig.setWeather(mode);
  };

  const update = (elapsedSec: number, dt: number = 0.016) => {
    // Smoothly transition painted diorama sky tint between lighting moods and weather states
    const skyAlpha = 1 - Math.exp(-8 * Math.min(Math.max(dt, 0), 0.25));
    skyBackdropMat.color.lerp(targetSkyColor, skyAlpha);
    skyBackdropMat.emissive.lerp(targetSkyColor, skyAlpha);

    // Organic fire flicker on Troy's watchtower braziers, battlefield wrecks & Achaean campfire
    const lightFlicker =
      Math.sin(elapsedSec * 7.6) * 0.09 + Math.sin(elapsedSec * 13.4 + 0.8) * 0.06;
    dioramaLight.intensity = baseLightIntensity * (1 + lightFlicker);

    for (let i = 0; i < animatedFlames.length; i++) {
      const f = animatedFlames[i];
      const pulse =
        Math.sin(elapsedSec * 8.2 + f.phase) * 0.12 +
        Math.sin(elapsedSec * 14.1 + f.phase * 1.6) * 0.06;
      f.flame.scale.set(1 + pulse * 0.35, 1 + pulse * 0.78, 1 + pulse * 0.35);
      const hs = f.baseScale * (1 + pulse * 0.16);
      f.halo.scale.set(hs, hs, 1);
    }

    // Subtle charging rumble on the bronze war chariot
    chariot.position.y = chariotBaseY + Math.abs(Math.sin(elapsedSec * 8.5)) * 0.005;
    chariot.rotation.z = Math.sin(elapsedSec * 6.2) * 0.028;

    // Gentle Mediterranean coastal breeze fluttering Trojan banners & Greek galley sails
    for (let i = 0; i < animatedBanners.length; i++) {
      animatedBanners[i].rotation.y = Math.sin(elapsedSec * 2.8 + i * 1.4) * 0.14;
    }
    for (let i = 0; i < animatedSails.length; i++) {
      animatedSails[i].rotation.y = Math.sin(elapsedSec * 1.9 + i * 1.1) * 0.04;
    }

    // Advance all fighting warriors, flaming arrows, clash sparks, smoke plumes, dust, embers & sky birds
    battleEffects.update(elapsedSec);
    birdsRig.update(elapsedSec);
  };

  return {
    root,
    hitProxy,
    update,
    setMood,
    setBloodMoon,
    setWeather,
    disposables,
  };
}
