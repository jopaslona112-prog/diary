import * as THREE from 'three';
import {
  DIORAMA_CLOUD_CLUSTERS,
  WEATHER_MOOD_PALETTES,
  WEATHER_OVERLAY_BOUNDS,
  applyRainMoodColors,
  createWeatherRainState,
  createWeatherSnowState,
  evaluateCloudClusterPosition,
  stepWeatherRainState,
  stepWeatherSnowState,
  type WeatherLightingMood,
  type WeatherOverlayMode,
} from './weatherOverlayMath';

export interface WeatherOverlayRig {
  group: THREE.Group;
  setMode: (mode: WeatherOverlayMode) => void;
  getMode: () => WeatherOverlayMode;
  setMood: (mood: WeatherLightingMood) => void;
  update: (dt: number, elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

const _targetTopColor = new THREE.Color();
const _targetBellyColor = new THREE.Color();

/**
 * Generates a delicate crystalline snowflake sprite texture with a soft cool-blue outer rim
 * and crisp white 6-spoke frost core so snowflakes remain clearly readable over both pale sand
 * and sky inside the Troy diorama.
 */
function createSubtleSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  // Faint cool ice-slate contrast rim so bright white flakes read cleanly against sunlit sand
  const rimGrad = ctx.createRadialGradient(c, c, c * 0.28, c, c, c * 0.94);
  rimGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  rimGrad.addColorStop(0.46, 'rgba(232, 244, 255, 0.88)');
  rimGrad.addColorStop(0.76, 'rgba(138, 168, 206, 0.36)');
  rimGrad.addColorStop(1.0, 'rgba(138, 168, 206, 0.0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let a = 0; a < 3; a++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft translucent mist droplet sprite for subtle rain-air sheen under the diorama cloud.
 */
function createMistSpeckTexture(): THREE.CanvasTexture {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.86)');
  grad.addColorStop(0.45, 'rgba(220, 236, 255, 0.34)');
  grad.addColorStop(1.0, 'rgba(220, 236, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Battle of Troy diorama-confined weather system ('none' | 'snow' | 'rain'):
 * sculpted drifting miniature clouds ("тучки") floating inside the diorama's sky frame
 * with localized falling snowflakes or glistening diagonal rain streaks strictly bounded
 * inside the diorama (zero particles in the surrounding room).
 */
export function createWeatherOverlayRig(): WeatherOverlayRig {
  const group = new THREE.Group();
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

  let currentMode: WeatherOverlayMode = 'none';
  let currentMood: WeatherLightingMood = 'lamp';
  let snowFade = 0;
  let rainFade = 0;
  let cloudFade = 0;

  const initialPalette = WEATHER_MOOD_PALETTES[currentMood];

  // === 1. SCULPTED MINIATURE DIORAMA CLOUD CLUSTERS ("ТУЧКИ") ===
  // Solid depth-writing matte cotton puffs scale smoothly 0 -> 1 with zero overlapping-sphere sorting glitches
  const puffGeo = trackGeo(new THREE.IcosahedronGeometry(1, 2));
  const cloudTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPalette.snowCloudTopHex,
      emissive: new THREE.Color(initialPalette.snowCloudTopHex),
      emissiveIntensity: 0.22,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0,
      depthWrite: true,
    }),
  );
  const cloudBellyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPalette.snowCloudBellyHex,
      emissive: new THREE.Color(initialPalette.snowCloudBellyHex),
      emissiveIntensity: 0.14,
      roughness: 0.99,
      metalness: 0.0,
      transparent: true,
      opacity: 0,
      depthWrite: true,
    }),
  );

  const cloudRoot = new THREE.Group();
  cloudRoot.visible = false;
  group.add(cloudRoot);

  const cloudGroups: THREE.Group[] = DIORAMA_CLOUD_CLUSTERS.map((cluster) => {
    const cg = new THREE.Group();
    const initPos = evaluateCloudClusterPosition(cluster, 0, WEATHER_OVERLAY_BOUNDS);
    cg.position.set(initPos.x, initPos.y, initPos.z);

    for (const puff of cluster.puffs) {
      const mesh = new THREE.Mesh(puffGeo, puff.isBelly ? cloudBellyMat : cloudTopMat);
      mesh.position.set(puff.x, puff.y, puff.z);
      mesh.scale.set(puff.rx, puff.ry, puff.rz);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      cg.add(mesh);
    }

    cloudRoot.add(cg);
    return cg;
  });

  // === 2. DIORAMA-CONFINED FALLING SNOWFLAKES (1 POINTS DRAW CALL) ===
  const snowState = createWeatherSnowState(230, WEATHER_OVERLAY_BOUNDS);
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  const snowPosAttr = new THREE.BufferAttribute(snowState.positions, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);

  const snowTex = trackTex(createSubtleSnowflakeTexture());
  const snowMat = trackMat(
    new THREE.PointsMaterial({
      color: initialPalette.snowColorHex,
      map: snowTex,
      size: 0.070,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = false;
  snowPoints.frustumCulled = false;
  snowPoints.renderOrder = 9;
  group.add(snowPoints);

  // === 3. DIORAMA-CONFINED DIAGONAL RAIN STREAKS + CLOUD MIST (2 DRAW CALLS) ===
  const rainState = createWeatherRainState(210, WEATHER_OVERLAY_BOUNDS);
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  const rainPosAttr = new THREE.BufferAttribute(rainState.segmentPositions, 3);
  rainPosAttr.setUsage(THREE.DynamicDrawUsage);
  const rainColAttr = new THREE.BufferAttribute(rainState.segmentColors, 3);
  rainGeo.setAttribute('position', rainPosAttr);
  rainGeo.setAttribute('color', rainColAttr);

  const rainMat = trackMat(
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
    }),
  );
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  rainLines.frustumCulled = false;
  rainLines.renderOrder = 9;
  group.add(rainLines);

  const mistState = createWeatherSnowState(44, WEATHER_OVERLAY_BOUNDS, 773123);
  const mistGeo = trackGeo(new THREE.BufferGeometry());
  const mistPosAttr = new THREE.BufferAttribute(mistState.positions, 3);
  mistPosAttr.setUsage(THREE.DynamicDrawUsage);
  mistGeo.setAttribute('position', mistPosAttr);

  const mistTex = trackTex(createMistSpeckTexture());
  const mistMat = trackMat(
    new THREE.PointsMaterial({
      color: initialPalette.mistColorHex,
      map: mistTex,
      size: 0.036,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: false,
    }),
  );
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.visible = false;
  mistPoints.frustumCulled = false;
  mistPoints.renderOrder = 8;
  group.add(mistPoints);

  const syncCloudPalette = (blendAlpha: number) => {
    const palette = WEATHER_MOOD_PALETTES[currentMood];
    const rainWeight = rainFade / Math.max(0.001, rainFade + snowFade);
    const useRain = currentMode === 'rain' || (currentMode === 'none' && rainWeight > 0.5);

    _targetTopColor.setHex(useRain ? palette.rainCloudTopHex : palette.snowCloudTopHex);
    _targetBellyColor.setHex(useRain ? palette.rainCloudBellyHex : palette.snowCloudBellyHex);
    const targetTopEmissive = useRain ? 0.05 : 0.22;
    const targetBellyEmissive = useRain ? 0.03 : 0.14;

    if (blendAlpha >= 0.999) {
      cloudTopMat.color.copy(_targetTopColor);
      cloudTopMat.emissive.copy(_targetTopColor);
      cloudTopMat.emissiveIntensity = targetTopEmissive;
      cloudBellyMat.color.copy(_targetBellyColor);
      cloudBellyMat.emissive.copy(_targetBellyColor);
      cloudBellyMat.emissiveIntensity = targetBellyEmissive;
    } else {
      cloudTopMat.color.lerp(_targetTopColor, blendAlpha);
      cloudTopMat.emissive.lerp(_targetTopColor, blendAlpha);
      cloudTopMat.emissiveIntensity +=
        (targetTopEmissive - cloudTopMat.emissiveIntensity) * blendAlpha;
      cloudBellyMat.color.lerp(_targetBellyColor, blendAlpha);
      cloudBellyMat.emissive.lerp(_targetBellyColor, blendAlpha);
      cloudBellyMat.emissiveIntensity +=
        (targetBellyEmissive - cloudBellyMat.emissiveIntensity) * blendAlpha;
    }
  };

  const applyOpacities = () => {
    const palette = WEATHER_MOOD_PALETTES[currentMood];

    const cloudVis = cloudFade > 0.015;
    cloudRoot.visible = cloudVis;
    cloudTopMat.opacity = Math.min(1, cloudFade * 1.15);
    cloudBellyMat.opacity = Math.min(1, cloudFade * 1.18);
    const cloudScale = Math.max(0.01, cloudFade);
    for (let i = 0; i < cloudGroups.length; i++) {
      cloudGroups[i].scale.setScalar(cloudScale);
    }

    snowMat.opacity = palette.snowOpacity * snowFade;
    snowPoints.visible = snowFade > 0.01;

    rainMat.opacity = palette.rainOpacity * rainFade;
    mistMat.opacity = palette.mistOpacity * rainFade;
    const rainVis = rainFade > 0.01;
    rainLines.visible = rainVis;
    mistPoints.visible = rainVis;
  };

  const setMode = (mode: WeatherOverlayMode) => {
    currentMode = mode;
    if (mode === 'snow') {
      if (snowFade < 0.24) snowFade = 0.24;
      if (cloudFade < 0.30) cloudFade = 0.30;
      syncCloudPalette(0.65);
    } else if (mode === 'rain') {
      if (rainFade < 0.24) rainFade = 0.24;
      if (cloudFade < 0.30) cloudFade = 0.30;
      syncCloudPalette(0.65);
    }
    applyOpacities();
  };

  const setMood = (mood: WeatherLightingMood) => {
    currentMood = mood;
    const palette = WEATHER_MOOD_PALETTES[mood];
    snowMat.color.setHex(palette.snowColorHex);
    mistMat.color.setHex(palette.mistColorHex);
    applyRainMoodColors(rainState, mood);
    rainColAttr.needsUpdate = true;
    syncCloudPalette(1);
    applyOpacities();
  };

  const update = (dt: number, elapsedSec: number) => {
    const targetSnow = currentMode === 'snow' ? 1 : 0;
    const targetRain = currentMode === 'rain' ? 1 : 0;
    const targetCloud = currentMode === 'none' ? 0 : 1;
    const fadeLambda = 9.5;

    if (Math.abs(snowFade - targetSnow) > 0.004) {
      snowFade = THREE.MathUtils.damp(snowFade, targetSnow, fadeLambda, dt);
      if (Math.abs(snowFade - targetSnow) <= 0.004) snowFade = targetSnow;
    }
    if (Math.abs(rainFade - targetRain) > 0.004) {
      rainFade = THREE.MathUtils.damp(rainFade, targetRain, fadeLambda, dt);
      if (Math.abs(rainFade - targetRain) <= 0.004) rainFade = targetRain;
    }
    if (Math.abs(cloudFade - targetCloud) > 0.004) {
      cloudFade = THREE.MathUtils.damp(cloudFade, targetCloud, fadeLambda, dt);
      if (Math.abs(cloudFade - targetCloud) <= 0.004) cloudFade = targetCloud;
    }

    const colorBlend = 1 - Math.exp(-10 * Math.min(dt, 0.25));
    syncCloudPalette(colorBlend);
    applyOpacities();

    if (cloudRoot.visible) {
      for (let i = 0; i < DIORAMA_CLOUD_CLUSTERS.length; i++) {
        const pos = evaluateCloudClusterPosition(
          DIORAMA_CLOUD_CLUSTERS[i],
          elapsedSec,
          WEATHER_OVERLAY_BOUNDS,
        );
        cloudGroups[i].position.set(pos.x, pos.y, pos.z);
      }
    }

    if (snowPoints.visible) {
      stepWeatherSnowState(snowState, dt, elapsedSec);
      snowPosAttr.needsUpdate = true;
    }

    if (rainLines.visible) {
      stepWeatherRainState(rainState, dt, elapsedSec);
      rainPosAttr.needsUpdate = true;
      stepWeatherSnowState(mistState, dt * 1.9, elapsedSec);
      mistPosAttr.needsUpdate = true;
    }
  };

  return {
    group,
    setMode,
    getMode: () => currentMode,
    setMood,
    update,
    disposables,
  };
}
