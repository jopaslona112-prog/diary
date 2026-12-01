import * as THREE from 'three';
import {
  createTwilightStarField,
  stepTwilightStarsVisualState,
} from './twilightStarsMath';

export interface TwilightStarsRig {
  points: THREE.Points;
  setTwilightActive: (active: boolean) => void;
  setBloodMoon: (active: boolean) => void;
  setPixelRatio: (pixelRatio: number) => void;
  update: (dt: number, elapsedSec: number) => void;
  isVisible: () => boolean;
  disposables: Array<{ dispose: () => void }>;
}

const TWILIGHT_STARS_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aTwinkleDepth;
  attribute vec3 aColor;
  attribute float aKind;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vKind;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float camDist = max(2.5, -mvPosition.z);

    // Dual-harmonic soft atmospheric scintillation (organic breathing pulse, never harsh strobe)
    float waveA = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
    float waveB = 0.5 + 0.5 * sin(uTime * aSpeed * 1.63 + aPhase * 2.17);
    float smoothWave = waveA * 0.68 + waveB * 0.32;
    float shaped = smoothWave * smoothWave * (3.0 - 2.0 * smoothWave);
    float peakGlint = pow(smoothWave, 4.0) * 0.24;
    float twinkle = (1.0 - aTwinkleDepth) + aTwinkleDepth * shaped + peakGlint;

    vTwinkle = twinkle;
    vColor = aColor;
    vKind = aKind;

    // Gentle size breathing coupled with luminance swell so starlight feels softly alive
    float sizePulse = 0.86 + 0.34 * twinkle;
    float pixelSize = aSize * sizePulse * (190.0 / camDist) * uPixelRatio;
    gl_PointSize = clamp(pixelSize, 2.8 * uPixelRatio, 30.0 * uPixelRatio);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const TWILIGHT_STARS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform float uBloodBlend;

  varying vec3 vColor;
  varying float vTwinkle;
  varying float vKind;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    // Smooth circular edge falloff eliminates any square point boundary
    float edgeMask = smoothstep(1.0, 0.72, d);

    // 1. Crisp luminous pinpoint star core
    float core = exp(-d * d * 24.0);
    // 2. Soft breathing inner glow halo
    float innerHalo = exp(-d * d * 6.2) * (0.42 + 0.58 * vTwinkle);
    // 3. Delicate wide atmospheric aureole pulsing gently with scintillation
    float outerBloom = exp(-d * d * 2.3) * (0.14 + 0.24 * vTwinkle);

    // 4. Subtle 4-point starlight diffraction shimmer on brighter hero stars
    float spikeH = exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 4.6);
    float spikeV = exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 4.6);
    float flare = (spikeH + spikeV) * vKind * (0.18 + 0.44 * vTwinkle) * smoothstep(1.0, 0.35, d);

    float lightProfile = (core * 1.15 + innerHalo * 0.68 + outerBloom + flare) * edgeMask;

    // Shift harmoniously into ruby-crimson twilight starlight during Blood Moon mode
    vec3 crimsonTint = vec3(1.0, 0.34, 0.32);
    vec3 starTint = mix(vColor, crimsonTint, uBloodBlend * 0.88);
    vec3 hotCenterTint = mix(vec3(1.0, 0.99, 1.0), vec3(1.0, 0.76, 0.72), uBloodBlend);
    vec3 finalColor = mix(starTint, hotCenterTint, clamp(core * 0.72, 0.0, 1.0));

    float alpha = clamp(lightProfile * (0.52 + 0.62 * vTwinkle) * uOpacity, 0.0, 1.0);
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

/**
 * Builds the single-draw-call custom-GLSL twinkling twilight starfield spanning both
 * window sky vistas and the upper 360° winter night dome.
 */
export function createTwilightStarsRig(pixelRatio: number = 1): TwilightStarsRig {
  const field = createTwilightStarField(20261201);
  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute('position', new THREE.BufferAttribute(field.positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(field.sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(field.phases, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(field.speeds, 1));
  geometry.setAttribute('aTwinkleDepth', new THREE.BufferAttribute(field.twinkleDepths, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(field.colors, 3));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(field.kinds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.max(1, pixelRatio) },
      uOpacity: { value: 0 },
      uBloodBlend: { value: 0 },
    },
    vertexShader: TWILIGHT_STARS_VERTEX_SHADER,
    fragmentShader: TWILIGHT_STARS_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'twilight-shimmering-stars';
  points.frustumCulled = false;
  points.renderOrder = 1;
  points.visible = false;

  let twilightActive = false;
  let bloodMoonActive = false;
  let opacity = 0;
  let bloodBlend = 0;

  const setTwilightActive = (active: boolean) => {
    twilightActive = active;
    if (!active) {
      bloodMoonActive = false;
    }
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active && twilightActive;
  };

  const setPixelRatio = (dpr: number) => {
    material.uniforms.uPixelRatio.value = Math.max(1, dpr);
  };

  const update = (dt: number, elapsedSec: number) => {
    const visual = stepTwilightStarsVisualState(
      opacity,
      bloodBlend,
      twilightActive,
      bloodMoonActive,
      dt,
    );
    opacity = visual.opacity;
    bloodBlend = visual.bloodBlend;
    points.visible = visual.visible;
    if (!visual.visible) return;

    material.uniforms.uTime.value = elapsedSec;
    material.uniforms.uOpacity.value = opacity;
    material.uniforms.uBloodBlend.value = bloodBlend;
  };

  return {
    points,
    setTwilightActive,
    setBloodMoon,
    setPixelRatio,
    update,
    isVisible: () => points.visible,
    disposables: [geometry, material],
  };
}
