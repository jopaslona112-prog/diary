import * as THREE from 'three';
import {
  TWILIGHT_MOON_LAYOUT,
  stepTwilightMoonVisualState,
} from './twilightMoonMath';

export interface TwilightMoonRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  setTwilightActive: (active: boolean) => void;
  setBloodMoon: (active: boolean) => void;
  setHovered: (hovered: boolean) => void;
  update: (dt: number, elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Paints a high-contrast procedural full-moon lunar disc texture with organic dark maria basins,
 * bright crater highlands, and soft atmospheric limb shading so it reads unmistakably as a
 * luminous winter moon (and transforms seamlessly into a fiery crimson Blood Moon when tinted).
 */
function createMoonSurfaceTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.46;

  ctx.clearRect(0, 0, size, size);

  // Clip strictly to crisp circular lunar disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  // Warm silvery-ivory lunar highlands base gradient with gentle spherical limb darkening
  const baseGrad = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.22, r * 0.08, cx, cy, r * 1.05);
  baseGrad.addColorStop(0.0, '#fffdf6');
  baseGrad.addColorStop(0.52, '#f2eee0');
  baseGrad.addColorStop(0.84, '#d8d5c8');
  baseGrad.addColorStop(1.0, '#a8adc0');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Iconic dark lunar maria (Imbrium, Serenitatis, Tranquillitatis, Procellarum, Crisium)
  const maria: Array<[number, number, number, number, number, number]> = [
    [-0.24, -0.22, 0.28, 0.24, -0.25, 0.30], // Mare Imbrium
    [-0.36, 0.06, 0.22, 0.30, 0.18, 0.26],   // Oceanus Procellarum
    [0.08, -0.20, 0.18, 0.16, 0.12, 0.27],   // Mare Serenitatis
    [0.24, 0.02, 0.21, 0.17, -0.18, 0.28],   // Mare Tranquillitatis
    [0.34, 0.20, 0.14, 0.13, 0.22, 0.24],    // Mare Fecunditatis
    [0.44, -0.14, 0.10, 0.09, -0.10, 0.26],  // Mare Crisium
    [-0.10, 0.26, 0.19, 0.13, 0.08, 0.21],   // Mare Nubium
    [-0.34, 0.28, 0.12, 0.10, -0.28, 0.20],  // Mare Humorum
  ];

  for (const [mx, my, rx, ry, rot, alpha] of maria) {
    ctx.save();
    ctx.translate(cx + mx * r, cy + my * r);
    ctx.rotate(rot);
    const mg = ctx.createRadialGradient(0, 0, rx * r * 0.12, 0, 0, Math.max(rx, ry) * r);
    mg.addColorStop(0, `rgba(92, 98, 118, ${alpha})`);
    mg.addColorStop(0.65, `rgba(104, 108, 128, ${alpha * 0.65})`);
    mg.addColorStop(1, 'rgba(110, 114, 134, 0)');
    ctx.scale(1, ry / rx);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, rx * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Deterministic subtle craters & bright highland ejecta rings (Tycho, Copernicus, Kepler)
  const craters: Array<[number, number, number, boolean]> = [
    [-0.12, 0.56, 0.068, true],   // Tycho (bright southern ray crater)
    [-0.20, -0.02, 0.056, true],  // Copernicus
    [-0.44, -0.06, 0.036, true],  // Kepler
    [0.14, 0.36, 0.044, false],
    [0.32, -0.34, 0.042, false],
    [-0.04, -0.44, 0.048, false],
    [0.06, 0.14, 0.032, false],
    [-0.34, -0.40, 0.038, false],
    [0.42, 0.38, 0.034, false],
    [0.24, -0.08, 0.028, false],
  ];

  for (const [ux, uy, cr, hasRays] of craters) {
    const px = cx + ux * r;
    const py = cy + uy * r;
    const rad = cr * r;

    if (hasRays) {
      const rayGrad = ctx.createRadialGradient(px, py, rad * 0.5, px, py, rad * 3.8);
      rayGrad.addColorStop(0, 'rgba(255, 254, 248, 0.32)');
      rayGrad.addColorStop(0.45, 'rgba(255, 252, 242, 0.11)');
      rayGrad.addColorStop(1, 'rgba(255, 252, 242, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.arc(px, py, rad * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shadowed crater basin
    const bowlGrad = ctx.createRadialGradient(px - rad * 0.25, py - rad * 0.25, rad * 0.1, px, py, rad);
    bowlGrad.addColorStop(0, 'rgba(84, 88, 108, 0.34)');
    bowlGrad.addColorStop(0.78, 'rgba(110, 114, 132, 0.18)');
    bowlGrad.addColorStop(1, 'rgba(255, 254, 248, 0.38)');
    ctx.fillStyle = bowlGrad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine lunar surface grain for crisp photographic realism
  for (let i = 0; i < 1600; i++) {
    const angle = ((i * 2654435761) >>> 0) / 0xffffffff * Math.PI * 2;
    const dist = Math.sqrt((((i * 1664525 + 1013904223) >>> 0) / 0xffffffff)) * r;
    const gx = cx + Math.cos(angle) * dist;
    const gy = cy + Math.sin(angle) * dist;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(65, 70, 90, 0.08)';
    ctx.fillRect(gx, gy, 2.2, 2.2);
  }

  // Subtle soft luminous rim edge
  const rimGrad = ctx.createRadialGradient(cx, cy, r * 0.86, cx, cy, r);
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  rimGrad.addColorStop(0.82, 'rgba(255, 252, 240, 0.16)');
  rimGrad.addColorStop(1, 'rgba(255, 252, 240, 0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createMoonHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.24, 'rgba(255, 252, 245, 0.56)');
  grad.addColorStop(0.55, 'rgba(224, 232, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(200, 215, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _silverDiscColor = new THREE.Color(0xf6f5ee);
const _bloodDiscColor = new THREE.Color(0xff2c1f);
const _silverHaloColor = new THREE.Color(0xb8c8ff);
const _bloodHaloColor = new THREE.Color(0xff1e24);
const _silverCoreHalo = new THREE.Color(0xf4f2ff);
const _bloodCoreHalo = new THREE.Color(0xff4228);

/**
 * Builds the interactive 3D Twilight Moon hanging in the winter sky above the courtyard rooftops.
 * Appears only in Twilight mood; clicking it toggles dramatic Blood Moon mode across the scene.
 */
export function createTwilightMoonRig(anisotropy: number): TwilightMoonRig {
  const group = new THREE.Group();
  group.name = 'twilightMoon';
  group.position.set(
    TWILIGHT_MOON_LAYOUT.worldX,
    TWILIGHT_MOON_LAYOUT.worldY,
    TWILIGHT_MOON_LAYOUT.worldZ,
  );
  group.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];
  const moonTex = createMoonSurfaceTexture(anisotropy);
  const haloTex = createMoonHaloTexture();
  disposables.push(moonTex, haloTex);

  const diameter = TWILIGHT_MOON_LAYOUT.radius * 2;
  const discGeo = new THREE.PlaneGeometry(diameter, diameter);
  disposables.push(discGeo);

  const discMat = new THREE.MeshBasicMaterial({
    color: _silverDiscColor.clone(),
    map: moonTex,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  disposables.push(discMat);

  const discMesh = new THREE.Mesh(discGeo, discMat);
  discMesh.renderOrder = 1;
  group.add(discMesh);

  // Soft wide outer atmospheric lunar aureole
  const outerHaloMat = new THREE.SpriteMaterial({
    color: _silverHaloColor.clone(),
    map: haloTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  disposables.push(outerHaloMat);

  const outerHalo = new THREE.Sprite(outerHaloMat);
  outerHalo.position.set(0, 0, -0.06);
  outerHalo.scale.set(3.15, 3.15, 1);
  outerHalo.renderOrder = 0;
  group.add(outerHalo);

  // Tight inner lunar limb bloom
  const innerHaloMat = new THREE.SpriteMaterial({
    color: _silverCoreHalo.clone(),
    map: haloTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  disposables.push(innerHaloMat);

  const innerHalo = new THREE.Sprite(innerHaloMat);
  innerHalo.position.set(0, 0, 0.03);
  innerHalo.scale.set(1.55, 1.55, 1);
  innerHalo.renderOrder = 1;
  group.add(innerHalo);

  // Generous invisible click & hover raycast proxy sphere
  const hitGeo = new THREE.SphereGeometry(TWILIGHT_MOON_LAYOUT.hitRadius, 14, 10);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(hitGeo, hitMat);
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.name = 'TwilightMoonHitProxy';
  hitProxy.visible = false;
  group.add(hitProxy);

  let twilightActive = false;
  let bloodMoonActive = false;
  let hovered = false;
  let bloodBlend = 0;
  let hoverBlend = 0;

  const setTwilightActive = (active: boolean) => {
    twilightActive = active;
    group.visible = active;
    hitProxy.visible = active;
    if (!active) {
      bloodMoonActive = false;
      hovered = false;
      bloodBlend = 0;
      hoverBlend = 0;
    }
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active;
  };

  const setHovered = (isHovered: boolean) => {
    hovered = isHovered;
  };

  const update = (dt: number, elapsedSec: number) => {
    const visual = stepTwilightMoonVisualState(
      bloodBlend,
      hoverBlend,
      twilightActive,
      bloodMoonActive,
      hovered,
      dt,
      elapsedSec,
    );
    bloodBlend = visual.bloodBlend;
    hoverBlend = visual.hoverBlend;
    group.visible = visual.visible;
    hitProxy.visible = visual.visible;
    if (!visual.visible) return;

    discMesh.scale.setScalar(visual.discScale);
    discMat.color.copy(_silverDiscColor).lerp(_bloodDiscColor, bloodBlend);

    outerHaloMat.color.copy(_silverHaloColor).lerp(_bloodHaloColor, bloodBlend);
    outerHaloMat.opacity = visual.haloOpacity;
    outerHalo.scale.set(visual.haloScale, visual.haloScale, 1);

    innerHaloMat.color.copy(_silverCoreHalo).lerp(_bloodCoreHalo, bloodBlend);
    innerHaloMat.opacity = 0.36 + bloodBlend * 0.34 + hoverBlend * 0.14;
    const innerScale = 1.48 * visual.discScale + bloodBlend * 0.22;
    innerHalo.scale.set(innerScale, innerScale, 1);
  };

  return {
    group,
    hitProxy,
    setTwilightActive,
    setBloodMoon,
    setHovered,
    update,
    disposables,
  };
}
