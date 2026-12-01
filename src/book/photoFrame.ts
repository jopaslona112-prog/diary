import * as THREE from 'three';
import framedCatPortraitUrl from '../assets/images/framed_cat_portrait_1795985498490.jpg';
import { resolvePublicAssetUrl } from './assetUrl';
import {
  computeFrameStandSpec,
  FRAME_DESK_PLACEMENT,
  isFramePlacementClearOfBook,
  type DeskFramePlacement,
  type FrameStandGeometrySpec,
} from './photoFrameGeometry';

export {
  computeFrameStandSpec,
  FRAME_DESK_PLACEMENT,
  isFramePlacementClearOfBook,
  type DeskFramePlacement,
  type FrameStandGeometrySpec,
};

const BLOOD_MOON_PORTRAIT_URL = resolvePublicAssetUrl('assets/aistudio/image_259d7c81.png');

export interface PhotoFrameRig {
  root: THREE.Group;
  framePivot: THREE.Group;
  hitProxy: THREE.Mesh;
  setBloodMoon: (active: boolean) => void;
  disposables: Array<{ dispose: () => void }>;
}

function createFrameWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#332117';
  ctx.fillRect(0, 0, 256, 256);

  // Fine dark walnut wood grain streaks
  for (let y = 0; y < 256; y += 2) {
    const shade = Math.sin(y * 0.18) * 10 + Math.cos(y * 0.43) * 6;
    const r = Math.max(24, Math.min(80, Math.round(52 + shade)));
    const g = Math.max(15, Math.min(54, Math.round(33 + shade * 0.65)));
    const b = Math.max(10, Math.min(38, Math.round(23 + shade * 0.45)));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, 256, 2);
  }

  // Subtle warm patina highlights
  ctx.fillStyle = 'rgba(180, 134, 86, 0.08)';
  for (let i = 0; i < 40; i++) {
    const y = (i * 29) % 256;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Builds a handcrafted vintage walnut & antique-brass tabletop picture frame
 * with recessed cream museum mat, subtle protective glass, dark velvet backboard,
 * swivel brass clips, limiter ribbon, and hinged rear easel stand resting flush at y = 0.
 */
export function createDeskPhotoFrame(
  maxAnisotropy: number,
  onTextureReady?: () => void,
): PhotoFrameRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = 'deskPhotoFrame';

  // Exact 4:3 portrait aperture inside a stepped vintage frame
  const photoW = 0.88;
  const photoH = 0.66;
  const matBorder = 0.065;
  const innerW = photoW + matBorder * 2; // 1.01
  const innerH = photoH + matBorder * 2; // 0.79
  const moldingW = 0.085;
  const outerW = innerW + moldingW * 2; // 1.18
  const outerH = innerH + moldingW * 2; // 0.96
  const frameDepth = 0.072;

  const spec = computeFrameStandSpec(outerW, outerH, frameDepth, 0.24, 0.34);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials
  const woodTex = createFrameWoodTexture(maxAnisotropy);
  disposables.push(woodTex);

  const frameWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodTex,
      roughness: 0.52,
      metalness: 0.06,
      envMapIntensity: 0.45,
    }),
  );
  const antiqueBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a152,
      roughness: 0.30,
      metalness: 0.84,
      envMapIntensity: 0.9,
    }),
  );
  const creamMatBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8dfd0,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.14,
    }),
  );
  const innerBevelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261e1a,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const backingVelvetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1715,
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.12,
    }),
  );
  const ribbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x221b18,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  // Portrait textures: standard cat portrait + eerie Blood Moon replacement portrait
  const textureLoader = new THREE.TextureLoader();
  const portraitTex = textureLoader.load(framedCatPortraitUrl, () => {
    onTextureReady?.();
  });
  portraitTex.colorSpace = THREE.SRGBColorSpace;
  portraitTex.anisotropy = maxAnisotropy;
  disposables.push(portraitTex);

  const bloodMoonPortraitTex = textureLoader.load(BLOOD_MOON_PORTRAIT_URL, () => {
    onTextureReady?.();
  });
  bloodMoonPortraitTex.colorSpace = THREE.SRGBColorSpace;
  bloodMoonPortraitTex.anisotropy = maxAnisotropy;
  disposables.push(bloodMoonPortraitTex);

  const portraitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: portraitTex,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.18,
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08,
      roughness: 0.1,
      metalness: 0.04,
      reflectivity: 0.6,
      depthWrite: false,
    }),
  );

  // ── 1. Tilted Frame Assembly (pivoted at bottom-back edge y = 0, z = 0) ──
  const framePivot = new THREE.Group();
  framePivot.rotation.x = -spec.tiltRad;
  root.add(framePivot);

  const centerY = outerH * 0.5;
  const centerZ = frameDepth * 0.5;

  // Four solid outer walnut frame rails (top, bottom, left, right)
  const hRailGeo = trackGeo(new THREE.BoxGeometry(outerW, moldingW, frameDepth));
  const vRailGeo = trackGeo(new THREE.BoxGeometry(moldingW, innerH, frameDepth));

  const topRail = new THREE.Mesh(hRailGeo, frameWoodMat);
  topRail.position.set(0, outerH - moldingW * 0.5, centerZ);
  topRail.castShadow = true;
  topRail.receiveShadow = true;
  framePivot.add(topRail);

  const bottomRail = new THREE.Mesh(hRailGeo, frameWoodMat);
  bottomRail.position.set(0, moldingW * 0.5, centerZ);
  bottomRail.castShadow = true;
  bottomRail.receiveShadow = true;
  framePivot.add(bottomRail);

  const leftRail = new THREE.Mesh(vRailGeo, frameWoodMat);
  leftRail.position.set(-(innerW * 0.5 + moldingW * 0.5), centerY, centerZ);
  leftRail.castShadow = true;
  leftRail.receiveShadow = true;
  framePivot.add(leftRail);

  const rightRail = new THREE.Mesh(vRailGeo, frameWoodMat);
  rightRail.position.set(innerW * 0.5 + moldingW * 0.5, centerY, centerZ);
  rightRail.castShadow = true;
  rightRail.receiveShadow = true;
  framePivot.add(rightRail);

  // Raised stepped outer lip molding for crisp vintage profile
  const lipDepth = 0.018;
  const lipWidth = 0.032;
  const hLipGeo = trackGeo(new THREE.BoxGeometry(outerW + 0.016, lipWidth, lipDepth));
  const vLipGeo = trackGeo(new THREE.BoxGeometry(lipWidth, outerH - lipWidth * 2 + 0.016, lipDepth));

  for (const ly of [outerH - lipWidth * 0.5 + 0.008, lipWidth * 0.5 - 0.008]) {
    const lip = new THREE.Mesh(hLipGeo, frameWoodMat);
    lip.position.set(0, ly, frameDepth + lipDepth * 0.35);
    framePivot.add(lip);
  }
  for (const lx of [-(outerW * 0.5 - lipWidth * 0.5 + 0.008), outerW * 0.5 - lipWidth * 0.5 + 0.008]) {
    const lip = new THREE.Mesh(vLipGeo, frameWoodMat);
    lip.position.set(lx, centerY, frameDepth + lipDepth * 0.35);
    framePivot.add(lip);
  }

  // Antique brass inner fillet trim around the aperture
  const filletT = 0.014;
  const filletZ = frameDepth - 0.008;
  const hFilletGeo = trackGeo(new THREE.BoxGeometry(innerW + filletT * 2, filletT, 0.02));
  const vFilletGeo = trackGeo(new THREE.BoxGeometry(filletT, innerH, 0.02));

  for (const fy of [centerY + innerH * 0.5 + filletT * 0.5, centerY - innerH * 0.5 - filletT * 0.5]) {
    const fillet = new THREE.Mesh(hFilletGeo, antiqueBrassMat);
    fillet.position.set(0, fy, filletZ);
    framePivot.add(fillet);
  }
  for (const fx of [-(innerW * 0.5 + filletT * 0.5), innerW * 0.5 + filletT * 0.5]) {
    const fillet = new THREE.Mesh(vFilletGeo, antiqueBrassMat);
    fillet.position.set(fx, centerY, filletZ);
    framePivot.add(fillet);
  }

  // Subtle decorative corner brass pins on the front face
  const cornerPinGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.028, 0.008));
  const cX = outerW * 0.5 - moldingW * 0.5;
  const cYTop = outerH - moldingW * 0.5;
  const cYBot = moldingW * 0.5;
  for (const [px, py] of [
    [-cX, cYTop],
    [cX, cYTop],
    [-cX, cYBot],
    [cX, cYBot],
  ]) {
    const pin = new THREE.Mesh(cornerPinGeo, antiqueBrassMat);
    pin.position.set(px, py, frameDepth + 0.003);
    pin.rotation.z = Math.PI / 4;
    framePivot.add(pin);
  }

  // Cream museum mat board (паспарту) recessed inside molding
  const matZ = frameDepth - 0.024;
  const hMatGeo = trackGeo(new THREE.BoxGeometry(innerW + 0.01, matBorder + 0.006, 0.012));
  const vMatGeo = trackGeo(new THREE.BoxGeometry(matBorder + 0.006, photoH + 0.006, 0.012));

  for (const my of [centerY + photoH * 0.5 + matBorder * 0.5, centerY - photoH * 0.5 - matBorder * 0.5]) {
    const m = new THREE.Mesh(hMatGeo, creamMatBoardMat);
    m.position.set(0, my, matZ);
    m.receiveShadow = true;
    framePivot.add(m);
  }
  for (const mx of [-(photoW * 0.5 + matBorder * 0.5), photoW * 0.5 + matBorder * 0.5]) {
    const m = new THREE.Mesh(vMatGeo, creamMatBoardMat);
    m.position.set(mx, centerY, matZ);
    m.receiveShadow = true;
    framePivot.add(m);
  }

  // Thin dark bevel hairline outlining the portrait inside the mat
  const bevelPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(photoW + 0.014, photoH + 0.014)),
    innerBevelMat,
  );
  bevelPlane.position.set(0, centerY, matZ - 0.005);
  framePivot.add(bevelPlane);

  // The Framed Portrait Artwork (facing +Z)
  const photoPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(photoW, photoH)),
    portraitMat,
  );
  photoPlane.position.set(0, centerY, matZ - 0.002);
  photoPlane.receiveShadow = true;
  framePivot.add(photoPlane);

  // Subtle Museum Glass Pane in front of the mat & portrait
  const glassPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(innerW - 0.006, innerH - 0.006)),
    glassMat,
  );
  glassPlane.position.set(0, centerY, frameDepth - 0.012);
  framePivot.add(glassPlane);

  // Solid Dark Velvet Rear Backboard
  const backboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(innerW + 0.03, innerH + 0.03, 0.022)),
    backingVelvetMat,
  );
  backboard.position.set(0, centerY, 0.014);
  backboard.castShadow = true;
  backboard.receiveShadow = true;
  framePivot.add(backboard);

  // 4 Tiny Brushed-Brass Turn-Button Swivel Clips holding the backboard
  const clipGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.022, 0.01));
  const clipPositions: Array<[number, number, number]> = [
    [-innerW * 0.34, centerY + innerH * 0.5 + 0.01, 0.08],
    [innerW * 0.34, centerY + innerH * 0.5 + 0.01, -0.08],
    [-innerW * 0.34, centerY - innerH * 0.5 - 0.01, -0.08],
    [innerW * 0.34, centerY - innerH * 0.5 - 0.01, 0.08],
  ];
  for (const [cx, cy, rz] of clipPositions) {
    const clip = new THREE.Mesh(clipGeo, antiqueBrassMat);
    clip.position.set(cx, cy, 0.002);
    clip.rotation.z = rz;
    framePivot.add(clip);
  }

  // Brass Hinge Plate mounted at the top of the easel leg on the back of the frame
  const hingePlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.055, 0.014)),
    antiqueBrassMat,
  );
  hingePlate.position.set(0, spec.hingeLocalY, -0.002);
  framePivot.add(hingePlate);

  const hingePin = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.165, 10)).rotateZ(Math.PI / 2),
    antiqueBrassMat,
  );
  hingePin.position.set(0, spec.hingeLocalY - 0.012, -0.012);
  framePivot.add(hingePin);

  // ── 2. Hinged Rear Tabletop Easel Stand (подставка) grounded flush at y = 0 ──
  const easelGroup = new THREE.Group();
  easelGroup.position.set(0, spec.hingeWorldY, spec.hingeWorldZ);
  easelGroup.rotation.x = spec.legAngleX;
  root.add(easelGroup);

  // Tapered classic velvet-backed easel leg (wider at top hinge, sleek tapered foot touching y = 0)
  const easelShape = new THREE.Shape();
  const topHalfW = 0.105;
  const footHalfW = 0.072;
  easelShape.moveTo(-topHalfW, 0);
  easelShape.lineTo(topHalfW, 0);
  easelShape.lineTo(footHalfW, -spec.legLength);
  easelShape.lineTo(-footHalfW, -spec.legLength);
  easelShape.closePath();

  const easelGeo = trackGeo(
    new THREE.ExtrudeGeometry(easelShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    }),
  );
  easelGeo.translate(0, 0, -0.012);

  const easelLeg = new THREE.Mesh(easelGeo, backingVelvetMat);
  easelLeg.castShadow = true;
  easelLeg.receiveShadow = true;
  easelGroup.add(easelLeg);

  // Subtle walnut trim stripe down the back of the easel leg for visual richness
  const easelTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.042, spec.legLength * 0.84, 0.008)),
    frameWoodMat,
  );
  easelTrim.position.set(0, -spec.legLength * 0.5, -0.014);
  easelGroup.add(easelTrim);

  // ── 3. Black Woven Limiter Ribbon tying the frame back to the easel leg ──
  const tieLocalY = outerH * 0.24;
  const tieFrameY = tieLocalY * Math.cos(spec.tiltRad);
  const tieFrameZ = -tieLocalY * Math.sin(spec.tiltRad);
  // Point along easel leg at matching height tieFrameY
  const legFrac = (spec.hingeWorldY - tieFrameY) / spec.hingeWorldY;
  const tieLegZ = spec.hingeWorldZ - (spec.hingeWorldZ - spec.footWorldZ) * legFrac;
  const ribbonLen = Math.abs(tieFrameZ - tieLegZ);

  const limiterRibbon = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.036, ribbonLen)),
    ribbonMat,
  );
  limiterRibbon.rotation.x = Math.PI / 2;
  limiterRibbon.position.set(0, tieFrameY, (tieFrameZ + tieLegZ) * 0.5);
  root.add(limiterRibbon);

  // ── 4. Invisible Click Hit Proxy for gentle interactive tap / focus ──
  const hitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(outerW + 0.08, outerH + 0.06, 0.45)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitProxy.position.set(0, outerH * 0.5, -0.10);
  hitProxy.name = 'photoFrameHitProxy';
  root.add(hitProxy);

  const setBloodMoon = (active: boolean) => {
    if (active) {
      portraitMat.map = bloodMoonPortraitTex;
      portraitMat.emissive.setHex(0x8a1014);
      portraitMat.emissiveMap = bloodMoonPortraitTex;
      portraitMat.emissiveIntensity = 0.55;
    } else {
      portraitMat.map = portraitTex;
      portraitMat.emissive.setHex(0x000000);
      portraitMat.emissiveMap = null;
      portraitMat.emissiveIntensity = 0;
    }
    portraitMat.needsUpdate = true;
  };

  return {
    root,
    framePivot,
    hitProxy,
    setBloodMoon,
    disposables,
  };
}
