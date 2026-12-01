import * as THREE from 'three';
import {
  createDustField,
  DUST_ROOM_BOUNDS,
  LAMP_LIGHT_BEAM,
  stepDustField,
  type DustFieldData,
} from './dustMath';
import type { RoomLightingMood } from './cozyWindowRoom';
import { BLOOD_MOON_SCENE_PALETTE } from './twilightMoonMath';

export interface AmbientDustRig {
  points: THREE.Points;
  update: (dt: number, elapsedSec: number) => void;
  setMood: (mood: RoomLightingMood) => void;
  setBloodMoon: (active: boolean) => void;
  setPixelRatio: (pixelRatio: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

const MOOD_DUST_PALETTE: Record<
  RoomLightingMood,
  {
    warmColor: number;
    ambientColor: number;
    lampPos: [number, number, number];
    opacity: number;
    beamBoost: number;
  }
> = {
  lamp: {
    warmColor: 0xffd58e,
    ambientColor: 0xdab996,
    lampPos: [LAMP_LIGHT_BEAM.origin.x, LAMP_LIGHT_BEAM.origin.y, LAMP_LIGHT_BEAM.origin.z],
    opacity: 0.94,
    beamBoost: 1.08,
  },
  daylight: {
    warmColor: 0xfff5df,
    ambientColor: 0xe3e9f4,
    lampPos: [-2.2, 4.4, 2.2],
    opacity: 0.72,
    beamBoost: 0.85,
  },
  twilight: {
    warmColor: 0xffc472,
    ambientColor: 0xb9b0ee,
    lampPos: [LAMP_LIGHT_BEAM.origin.x + 0.4, LAMP_LIGHT_BEAM.origin.y - 0.15, LAMP_LIGHT_BEAM.origin.z],
    opacity: 0.96,
    beamBoost: 1.15,
  },
};

const DUST_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uLampPos;
  uniform vec3 uLampTarget;
  uniform vec3 uCandleLeft;
  uniform vec3 uCandleRight;
  uniform vec3 uBoundsMin;
  uniform vec3 uBoundsMax;
  uniform float uBeamBoost;

  attribute float aSize;
  attribute float aPhase;
  attribute float aTwinkleFreq;
  attribute float aKind;

  varying float vAlpha;
  varying float vKind;
  varying float vWarmth;

  float computeLampLight(vec3 p) {
    vec3 axis = uLampTarget - uLampPos;
    float axisLenSq = max(0.0001, dot(axis, axis));
    vec3 rel = p - uLampPos;
    float t = clamp(dot(rel, axis) / axisLenSq, 0.0, 1.25);
    vec3 closest = uLampPos + axis * t;
    float radialDist = length(p - closest);
    float coneRadius = 1.05 + t * 2.15;
    float radialFalloff = 1.0 - smoothstep(coneRadius * 0.25, coneRadius * 1.45, radialDist);

    float lampDist = length(rel);
    float distAtten = 1.0 - smoothstep(0.6, 7.2, lampDist);
    float lampCone = radialFalloff * (0.45 + 0.55 * distAtten);

    float cLeft = 1.0 - smoothstep(0.4, 2.35, length(p - uCandleLeft));
    float cRight = 1.0 - smoothstep(0.4, 2.35, length(p - uCandleRight));
    float candleGlow = max(cLeft, cRight) * 0.64;

    return clamp(max(lampCone, candleGlow), 0.0, 1.0);
  }

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec4 mvPosition = viewMatrix * worldPos;
    float camDist = max(0.25, -mvPosition.z);

    // Smooth boundary fade near the 6 faces of the room air volume so wrapping is completely seamless
    vec3 span = max(vec3(0.001), uBoundsMax - uBoundsMin);
    vec3 normPos = (position - uBoundsMin) / span;
    vec3 edgeDist = min(normPos, 1.0 - normPos);
    float boxFade = smoothstep(0.0, 0.11, min(edgeDist.x, min(edgeDist.y, edgeDist.z)));

    // Smoothly fade motes right in front of the lens so they never flash large or obstruct reading
    float nearCamFade = smoothstep(0.85, 2.05, camDist);
    float farCamFade = 1.0 - smoothstep(10.5, 16.5, camDist);

    // Keep particles floating directly above the open journal pages extra delicate so ink stays 100% crisp
    float bookDistXZ = length((position.xz - vec2(0.0, 0.08)) / vec2(2.15, 1.35));
    float overBookLow = (1.0 - smoothstep(0.45, 1.15, bookDistXZ)) * (1.0 - smoothstep(0.55, 1.15, position.y));
    float readingClearance = 1.0 - overBookLow * 0.55;

    // Warm lamp-cone & candle-updraft illumination catches passing dust motes
    float beamLight = computeLampLight(position);

    // Asynchronous calm breathing + subtle specular glint as dust tumbles in the warm lamp beam
    float breath = 0.54 + 0.46 * sin(uTime * aTwinkleFreq + aPhase);
    float glint = pow(max(0.0, sin(uTime * (aTwinkleFreq * 0.62) + aPhase * 1.9)), 6.0);
    float shimmer = breath + glint * (0.45 + beamLight * 0.55);

    // Fine specks vs soft bokeh light orbs have distinct opacity & optical softness
    float isBokeh = smoothstep(0.42, 0.62, aKind);
    float baseVisibility = mix(0.32, 0.25, isBokeh) + beamLight * mix(0.68, 0.54, isBokeh) * uBeamBoost;

    vKind = isBokeh;
    vWarmth = clamp(0.22 + beamLight * 0.86 + glint * 0.18, 0.0, 1.0);
    vAlpha = clamp(baseVisibility * shimmer * boxFade * nearCamFade * farCamFade * readingClearance, 0.0, 1.0);

    // Perspective point sizing with gentle depth-of-field bokeh softening in the foreground
    float bokehExpand = 1.0 + isBokeh * (1.0 - smoothstep(1.8, 5.4, camDist)) * 0.48;
    float pixelSize = aSize * bokehExpand * (340.0 / camDist) * uPixelRatio;
    gl_PointSize = clamp(pixelSize, 2.2 * uPixelRatio, 34.0 * uPixelRatio);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uWarmColor;
  uniform vec3 uAmbientColor;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vKind;
  varying float vWarmth;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float r2 = dot(centered, centered) * 4.0;
    if (r2 > 1.0) discard;

    float inv = 1.0 - r2;
    float inv2 = inv * inv;
    float inv4 = inv2 * inv2;
    float inv8 = inv4 * inv4;

    // Fine dust specks: crisp warm pinpoint core with soft airy halo
    float speckShape = inv8 * 0.92 + inv2 * 0.32;

    // Soft bokeh light orbs: velvety dreamy circular disc with gentle halo falloff
    float bokehShape = inv2 * 0.62 + inv4 * 0.36;

    float radialAlpha = mix(speckShape, bokehShape, vKind);

    // Blend between warm lamp-lit honey-gold and softly muted ambient room dust
    vec3 tint = mix(uAmbientColor, uWarmColor, vWarmth);
    // Warm incandescent core lift at the center of bright motes
    vec3 coreLift = mix(tint, vec3(1.0, 0.96, 0.88), inv8 * vWarmth * 0.62);

    float finalAlpha = radialAlpha * vAlpha * uOpacity;
    if (finalAlpha < 0.004) discard;

    gl_FragColor = vec4(coreLift, finalAlpha);
  }
`;

/**
 * Builds the indoor floating dust motes & warm lamp-lit air particles layer as a single
 * high-efficiency custom-shader THREE.Points draw call.
 */
export function createAmbientDustMotes(pixelRatio: number = 1, count: number = 190): AmbientDustRig {
  const field: DustFieldData = createDustField(count, DUST_ROOM_BOUNDS);
  const geometry = new THREE.BufferGeometry();

  const posAttr = new THREE.BufferAttribute(field.positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aSize', new THREE.BufferAttribute(field.sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(field.phases, 1));
  geometry.setAttribute('aTwinkleFreq', new THREE.BufferAttribute(field.twinkleFreqs, 1));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(field.kinds, 1));

  const initialMood = MOOD_DUST_PALETTE.lamp;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.max(1, pixelRatio) },
      uWarmColor: { value: new THREE.Color(initialMood.warmColor) },
      uAmbientColor: { value: new THREE.Color(initialMood.ambientColor) },
      uOpacity: { value: initialMood.opacity },
      uBeamBoost: { value: initialMood.beamBoost },
      uLampPos: { value: new THREE.Vector3(...initialMood.lampPos) },
      uLampTarget: {
        value: new THREE.Vector3(
          LAMP_LIGHT_BEAM.target.x,
          LAMP_LIGHT_BEAM.target.y,
          LAMP_LIGHT_BEAM.target.z,
        ),
      },
      uCandleLeft: {
        value: new THREE.Vector3(
          LAMP_LIGHT_BEAM.candleLeft.x,
          LAMP_LIGHT_BEAM.candleLeft.y,
          LAMP_LIGHT_BEAM.candleLeft.z,
        ),
      },
      uCandleRight: {
        value: new THREE.Vector3(
          LAMP_LIGHT_BEAM.candleRight.x,
          LAMP_LIGHT_BEAM.candleRight.y,
          LAMP_LIGHT_BEAM.candleRight.z,
        ),
      },
      uBoundsMin: {
        value: new THREE.Vector3(
          DUST_ROOM_BOUNDS.xMin,
          DUST_ROOM_BOUNDS.yMin,
          DUST_ROOM_BOUNDS.zMin,
        ),
      },
      uBoundsMax: {
        value: new THREE.Vector3(
          DUST_ROOM_BOUNDS.xMax,
          DUST_ROOM_BOUNDS.yMax,
          DUST_ROOM_BOUNDS.zMax,
        ),
      },
    },
    vertexShader: DUST_VERTEX_SHADER,
    fragmentShader: DUST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.name = 'ambient-room-dust-motes';

  const update = (dt: number, elapsedSec: number) => {
    stepDustField(field, dt, elapsedSec);
    posAttr.needsUpdate = true;
    material.uniforms.uTime.value = elapsedSec;
  };

  let currentMood: RoomLightingMood = 'lamp';
  let bloodMoonActive = false;

  const applyDustPalette = () => {
    const cfg = MOOD_DUST_PALETTE[currentMood];
    const isBlood = bloodMoonActive && currentMood === 'twilight';
    material.uniforms.uWarmColor.value.setHex(
      isBlood ? BLOOD_MOON_SCENE_PALETTE.dustWarmColor : cfg.warmColor,
    );
    material.uniforms.uAmbientColor.value.setHex(
      isBlood ? BLOOD_MOON_SCENE_PALETTE.dustAmbientColor : cfg.ambientColor,
    );
    material.uniforms.uOpacity.value = isBlood ? 0.98 : cfg.opacity;
    material.uniforms.uBeamBoost.value = isBlood ? 1.28 : cfg.beamBoost;
    material.uniforms.uLampPos.value.set(...cfg.lampPos);
  };

  const setMood = (mood: RoomLightingMood) => {
    currentMood = mood;
    if (mood !== 'twilight') {
      bloodMoonActive = false;
    }
    applyDustPalette();
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active && currentMood === 'twilight';
    applyDustPalette();
  };

  const setPixelRatio = (dpr: number) => {
    material.uniforms.uPixelRatio.value = Math.max(1, dpr);
  };

  return {
    points,
    update,
    setMood,
    setBloodMoon,
    setPixelRatio,
    disposables: [geometry, material],
  };
}
