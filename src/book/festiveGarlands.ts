import * as THREE from 'three';
import {
  buildFestiveRoomGarlandsLayout,
  evaluateFestiveBulbTwinkle,
  type FestiveGarlandMood,
} from './festiveGarlandsMath';

export interface FestiveRoomGarlandsRig {
  root: THREE.Group;
  setMood: (mood: FestiveGarlandMood) => void;
  setBloodMoon: (active: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  update: (elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

const BULB_PALETTE_WARM = [
  new THREE.Color(0xffe19c), // Champagne gold
  new THREE.Color(0xffbe5e), // Warm honey amber
  new THREE.Color(0xfff0c8), // Soft candle pearl
];

const BULB_PALETTE_BLOOD = [
  new THREE.Color(0xff5246),
  new THREE.Color(0xff3834),
  new THREE.Color(0xff8462),
];

const PINE_PALETTE = [
  new THREE.Color(0x1b3d28), // Deep winter spruce
  new THREE.Color(0x255135), // Rich evergreen fir
  new THREE.Color(0x6e8c7d), // Softly snow-frosted pine tip
];

const BAUBLE_PALETTE = [
  new THREE.Color(0xb8222e), // Vintage ruby crimson
  new THREE.Color(0xe5b855), // Antique satin gold
  new THREE.Color(0xf2e4c8), // Warm champagne pearl
];

/**
 * Builds a crisp 3D 5-pointed faceted Scandinavian paper star geometry with raised front/back
 * pleated ridges so each hanging New Year lantern catches warm interior light organically.
 */
function createPleatedStarGeometry(outerR: number, innerR: number, depthZ: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const points = 5;
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points + Math.PI * 0.5;
    const r = i % 2 === 0 ? outerR : innerR;
    ring.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % n];
    // Front pyramid facet
    positions.push(0, 0, depthZ, x0, y0, 0, x1, y1, 0);
    // Back pyramid facet
    positions.push(0, 0, -depthZ, x1, y1, 0, x0, y0, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds lush, GPU-instanced New Year evergreen garlands, miniature satin ornaments,
 * and multi-zone twinkling warm fairy-light strands across the front panoramic window,
 * windowsill, left connecting wall, and right winter window.
 */
export function createFestiveRoomGarlands(params: {
  warmGlowTex: THREE.Texture;
  fairyWireMat: THREE.Material;
  compactMode?: boolean;
}): FestiveRoomGarlandsRig {
  const { warmGlowTex, fairyWireMat, compactMode = false } = params;
  const root = new THREE.Group();
  root.name = 'FestiveNewYearGarlands';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const layout = buildFestiveRoomGarlandsLayout(compactMode);

  // 1. Garland cord / pine-branch spine tubes
  for (let s = 0; s < layout.wireStrands.length; s++) {
    const pts = layout.wireStrands[s];
    if (pts.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
    const isValance = s === 0 || s === layout.wireStrands.length - 1;
    const tubeGeo = track(
      new THREE.TubeGeometry(curve, Math.max(18, pts.length), isValance ? 0.014 : 0.0055, 6, false),
    );
    const tubeMesh = new THREE.Mesh(tubeGeo, fairyWireMat);
    root.add(tubeMesh);
  }

  // 2. Instanced Evergreen Pine Needle Tufts (single draw call!)
  const dummy = new THREE.Object3D();
  const pineGeo = track(new THREE.ConeGeometry(0.056, 0.165, 5));
  const pineMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, Math.max(1, layout.pineTufts.length));
  for (let i = 0; i < layout.pineTufts.length; i++) {
    const tuft = layout.pineTufts[i];
    dummy.position.set(tuft.x, tuft.y, tuft.z);
    dummy.rotation.set(tuft.rotX, tuft.rotY, tuft.rotZ);
    dummy.scale.set(tuft.scale, tuft.scale * 1.15, tuft.scale);
    dummy.updateMatrix();
    pineMesh.setMatrixAt(i, dummy.matrix);
    pineMesh.setColorAt(i, PINE_PALETTE[tuft.shadeIndex % PINE_PALETTE.length]);
  }
  pineMesh.instanceMatrix.needsUpdate = true;
  if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
  root.add(pineMesh);

  // 3. Instanced Vintage Glass Bauble Ornaments (single draw call!)
  const baubleGeo = track(new THREE.SphereGeometry(1, 12, 10));
  const baubleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.58,
      envMapIntensity: 1.1,
    }),
  );
  const baubleMesh = new THREE.InstancedMesh(baubleGeo, baubleMat, Math.max(1, layout.baubles.length));
  for (let i = 0; i < layout.baubles.length; i++) {
    const b = layout.baubles[i];
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(b.radius);
    dummy.updateMatrix();
    baubleMesh.setMatrixAt(i, dummy.matrix);
    baubleMesh.setColorAt(i, BAUBLE_PALETTE[b.colorIndex % BAUBLE_PALETTE.length]);
  }
  baubleMesh.instanceMatrix.needsUpdate = true;
  if (baubleMesh.instanceColor) baubleMesh.instanceColor.needsUpdate = true;
  root.add(baubleMesh);

  // 4. Instanced Warm Twinkling Fairy-Light Bulbs (single draw call, zero-GC per-frame twinkle!)
  const bulbGeo = track(new THREE.SphereGeometry(1, 8, 7));
  const bulbMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
    }),
  );
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, layout.bulbs.length));
  for (let i = 0; i < layout.bulbs.length; i++) {
    const b = layout.bulbs[i];
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(b.radius);
    dummy.updateMatrix();
    bulbMesh.setMatrixAt(i, dummy.matrix);
    bulbMesh.setColorAt(i, BULB_PALETTE_WARM[b.tintIndex % BULB_PALETTE_WARM.length]);
  }
  bulbMesh.instanceMatrix.needsUpdate = true;
  if (bulbMesh.instanceColor) bulbMesh.instanceColor.needsUpdate = true;
  root.add(bulbMesh);

  // 5. Selective Additive Warm Glow Halos on key accent bulbs for dreamy winter bokeh
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffc66e,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const haloSprites: Array<{ sprite: THREE.Sprite; bulbIndex: number; baseScale: number }> = [];
  for (let i = 0; i < layout.bulbs.length; i++) {
    const b = layout.bulbs[i];
    if (!b.hasHalo) continue;
    const sprite = new THREE.Sprite(haloMat);
    sprite.position.set(b.x, b.y, b.z + 0.008);
    const baseScale = b.radius * 12.2;
    sprite.scale.set(baseScale, baseScale, 1);
    root.add(sprite);
    haloSprites.push({ sprite, bulbIndex: i, baseScale });
  }

  // 6. Composite 3D Hanging Pleated Paper New Year Star Lanterns (cord + brass cap + faceted origami star + gilt ribs + glow halo)
  const starGeo = track(createPleatedStarGeometry(1.0, 0.42, 0.28));
  const starEdgesGeo = track(new THREE.EdgesGeometry(starGeo, 8));
  const starPaperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4c878,
      emissive: new THREE.Color(0xd68428),
      emissiveIntensity: 0.58,
      roughness: 0.62,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  const starRibMat = track(
    new THREE.LineBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.62,
      fog: false,
    }),
  );
  const starCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.28,
      metalness: 0.84,
    }),
  );
  const starCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfff4c8,
      fog: false,
    }),
  );
  const starHaloMat = track(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffbe5e,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  const starCapGeo = track(new THREE.CylinderGeometry(0.016, 0.022, 0.032, 8));
  const starCoreGeo = track(new THREE.SphereGeometry(0.028, 8, 8));

  const starLanternRigs: Array<{
    pivot: THREE.Group;
    halo: THREE.Sprite;
    baseHaloScale: number;
    phase: number;
  }> = [];

  for (let i = 0; i < layout.starLanterns.length; i++) {
    const spec = layout.starLanterns[i];
    const cordLen = Math.max(0.25, spec.cordTopY - spec.y);

    // Anchor pivot at cordTopY so pendulum sway feels physically natural
    const pivot = new THREE.Group();
    pivot.position.set(spec.x, spec.cordTopY, spec.z);

    const cordGeo = track(new THREE.CylinderGeometry(0.0035, 0.0035, cordLen, 5));
    const cordMesh = new THREE.Mesh(cordGeo, fairyWireMat);
    cordMesh.position.set(0, -cordLen * 0.5, 0);
    pivot.add(cordMesh);

    const capMesh = new THREE.Mesh(starCapGeo, starCapMat);
    capMesh.position.set(0, -cordLen + spec.radius * 0.88, 0);
    pivot.add(capMesh);

    const starMesh = new THREE.Mesh(starGeo, starPaperMat);
    starMesh.position.set(0, -cordLen, 0);
    starMesh.scale.setScalar(spec.radius);
    pivot.add(starMesh);

    const starRibs = new THREE.LineSegments(starEdgesGeo, starRibMat);
    starRibs.position.set(0, -cordLen, 0);
    starRibs.scale.setScalar(spec.radius * 1.005);
    pivot.add(starRibs);

    const coreMesh = new THREE.Mesh(starCoreGeo, starCoreMat);
    coreMesh.position.set(0, -cordLen, 0);
    pivot.add(coreMesh);

    const halo = new THREE.Sprite(starHaloMat);
    halo.position.set(0, -cordLen, 0.02);
    const baseHaloScale = spec.radius * 4.6;
    halo.scale.set(baseHaloScale, baseHaloScale, 1);
    pivot.add(halo);

    root.add(pivot);
    starLanternRigs.push({ pivot, halo, baseHaloScale, phase: spec.phase });
  }

  let currentMood: FestiveGarlandMood = 'lamp';
  let bloodMoonActive = false;
  let reducedMotion = false;
  const scratchColor = new THREE.Color();

  const syncPaletteMood = () => {
    const isBlood = bloodMoonActive && currentMood === 'twilight';
    if (isBlood) {
      haloMat.color.setHex(0xff3830);
      haloMat.opacity = 0.78;
      pineMat.color.setHex(0xc88284);
      starPaperMat.color.setHex(0xf2968e);
      starPaperMat.emissive.setHex(0xd42622);
      starPaperMat.emissiveIntensity = 0.72;
      starRibMat.color.setHex(0xffa496);
      starHaloMat.color.setHex(0xff3830);
      starHaloMat.opacity = 0.64;
    } else if (currentMood === 'daylight') {
      haloMat.color.setHex(0xffd78e);
      haloMat.opacity = 0.34;
      pineMat.color.setHex(0xffffff);
      starPaperMat.color.setHex(0xf5dfae);
      starPaperMat.emissive.setHex(0xd99b44);
      starPaperMat.emissiveIntensity = 0.24;
      starRibMat.color.setHex(0xcfa35a);
      starHaloMat.color.setHex(0xffdca0);
      starHaloMat.opacity = 0.22;
    } else if (currentMood === 'twilight') {
      haloMat.color.setHex(0xffc668);
      haloMat.opacity = 0.86;
      pineMat.color.setHex(0xd8deee);
      starPaperMat.color.setHex(0xf2c272);
      starPaperMat.emissive.setHex(0xd98022);
      starPaperMat.emissiveIntensity = 0.76;
      starRibMat.color.setHex(0xffe5a8);
      starHaloMat.color.setHex(0xffc060);
      starHaloMat.opacity = 0.66;
    } else {
      haloMat.color.setHex(0xffcc74);
      haloMat.opacity = 0.76;
      pineMat.color.setHex(0xf2ebe2);
      starPaperMat.color.setHex(0xf4c878);
      starPaperMat.emissive.setHex(0xd68428);
      starPaperMat.emissiveIntensity = 0.60;
      starRibMat.color.setHex(0xffe4a8);
      starHaloMat.color.setHex(0xffc66a);
      starHaloMat.opacity = 0.54;
    }
  };

  syncPaletteMood();

  const update = (elapsedSec: number) => {
    const isBlood = bloodMoonActive && currentMood === 'twilight';
    const palette = isBlood ? BULB_PALETTE_BLOOD : BULB_PALETTE_WARM;

    for (let i = 0; i < layout.bulbs.length; i++) {
      const b = layout.bulbs[i];
      const twinkle = evaluateFestiveBulbTwinkle(
        i,
        b.phase,
        elapsedSec,
        currentMood,
        isBlood,
        reducedMotion,
      );
      scratchColor.copy(palette[b.tintIndex % palette.length]).multiplyScalar(twinkle);
      bulbMesh.setColorAt(i, scratchColor);
    }
    if (bulbMesh.instanceColor) {
      bulbMesh.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < haloSprites.length; i++) {
      const h = haloSprites[i];
      const b = layout.bulbs[h.bulbIndex];
      const twinkle = evaluateFestiveBulbTwinkle(
        h.bulbIndex,
        b.phase,
        elapsedSec,
        currentMood,
        isBlood,
        reducedMotion,
      );
      const s = h.baseScale * (0.78 + twinkle * 0.24);
      h.sprite.scale.set(s, s, 1);
    }

    for (let i = 0; i < starLanternRigs.length; i++) {
      const rig = starLanternRigs[i];
      if (reducedMotion) {
        rig.pivot.rotation.z = 0;
        rig.pivot.rotation.y = 0;
        rig.halo.scale.set(rig.baseHaloScale, rig.baseHaloScale, 1);
      } else {
        rig.pivot.rotation.z = Math.sin(elapsedSec * 0.72 + rig.phase) * 0.024;
        rig.pivot.rotation.y = Math.sin(elapsedSec * 0.45 + rig.phase * 1.4) * 0.14;
        const pulse = 0.94 + Math.sin(elapsedSec * 1.9 + rig.phase) * 0.09;
        const hs = rig.baseHaloScale * pulse;
        rig.halo.scale.set(hs, hs, 1);
      }
    }
  };

  return {
    root,
    setMood: (mood) => {
      currentMood = mood;
      if (mood !== 'twilight') bloodMoonActive = false;
      syncPaletteMood();
    },
    setBloodMoon: (active) => {
      bloodMoonActive = active && currentMood === 'twilight';
      syncPaletteMood();
    },
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
    },
    update,
    disposables,
  };
}
