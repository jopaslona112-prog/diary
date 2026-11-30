import * as THREE from 'three';

export interface LockCrossSection {
  /** Radius perpendicular to curve along the hair surface (ribbon width half) */
  width: number;
  /** Radius perpendicular to the hair surface (ribbon thickness half) */
  thickness: number;
}

/**
 * Builds a smooth, organic tapered lock of hair along a 3D Catmull-Rom curve.
 * Uses a plump elliptical cross-section that swells through the body and tapers
 * softly to a rounded plush point at the tip, with clean UVs along length (v)
 * and around perimeter (u) for directional brushed-fleece textures.
 */
export function createTaperedHairLockGeometry(
  controlPoints: THREE.Vector3[],
  baseWidth: number,
  baseThickness: number,
  tubularSegments: number = 22,
  radialSegments: number = 10,
  tipTaperPower: number = 0.72,
  crownCenterY: number = 0.34,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal', 0.5);
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const ringStride = radialSegments + 1;
  const vertCount = (tubularSegments + 1) * ringStride;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  // Reference outward direction keeps the elliptical ribbon flat against both the crown dome and draped sides
  const pos = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const out = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pos);
    curve.getTangentAt(t, tangent).normalize();

    // Above head equator, orient radially outward from skull center (0, crownCenterY, 0)
    // so hair locks lie wide and plush flat across the crown instead of twisting edge-on;
    // below equator, orient radially in XZ so hanging waves drape smoothly.
    const dy = Math.max(0, pos.y - crownCenterY);
    out.set(pos.x, dy, pos.z);
    if (out.lengthSq() < 1e-5) {
      out.copy(frames.normals[i]);
    } else {
      out.normalize();
    }
    // Orthogonalize `side` and `out` against `tangent`
    side.crossVectors(tangent, out);
    if (side.lengthSq() < 1e-5) {
      side.crossVectors(tangent, upRef);
    }
    side.normalize();
    out.crossVectors(side, tangent).normalize();

    // Organic plush lock profile: smoothly tapered root (tucks cleanly into crown with zero spikes),
    // plump wavy body, and soft rounded plush point at the tip
    const rootEase = Math.min(1, 0.08 + Math.pow(Math.sin(Math.min(1, t * 5.2) * Math.PI * 0.5), 0.72) * 0.92);
    const tipEase = t > 0.995 ? 0.04 : Math.pow(Math.max(0.001, 1 - Math.pow(t, 2.2)), tipTaperPower);
    const wavePinch = 1 + Math.sin(t * Math.PI * 3.0) * 0.07;

    const rx = baseWidth * rootEase * tipEase * wavePinch;
    const ry = baseThickness * rootEase * Math.pow(tipEase, 0.85);

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const angle = u * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Subtle ridge pinch on outer crest for sculptural plush hair strands
      const ridge = 1 + Math.max(0, sinA) * 0.14;

      const vx = pos.x + side.x * cosA * rx + out.x * sinA * ry * ridge;
      const vy = pos.y + side.y * cosA * rx + out.y * sinA * ry * ridge;
      const vz = pos.z + side.z * cosA * rx + out.z * sinA * ry * ridge;

      const vIdx = i * ringStride + j;
      positions[vIdx * 3] = vx;
      positions[vIdx * 3 + 1] = vy;
      positions[vIdx * 3 + 2] = vz;

      uvs[vIdx * 2] = u;
      uvs[vIdx * 2 + 1] = t;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sculpted sinusoidal Victorian fabric ruffle ring (used for high collar & wrist cuffs).
 * Generates a double-walled thick plush frill with undulating pleated outer edge.
 */
export function createPlushRuffleRingGeometry(
  innerRadius: number,
  outerRadius: number,
  height: number,
  pleatCount: number = 14,
  pleatAmp: number = 0.022,
  radialSegs: number = 72,
): THREE.BufferGeometry {
  const rings = 4; // inner-bottom, outer-bottom, outer-top, inner-top (closed plush ribbon profile)
  const stride = radialSegs + 1;
  const positions = new Float32Array((rings + 1) * stride * 3);
  const uvs = new Float32Array((rings + 1) * stride * 2);
  const indices: number[] = [];

  const profileR = [innerRadius, outerRadius, outerRadius, innerRadius, innerRadius];
  const profileY = [-height * 0.45, -height * 0.5, height * 0.5, height * 0.45, -height * 0.45];
  const profilePleat = [0.15, 1.0, 1.0, 0.15, 0.15];

  for (let r = 0; r <= rings; r++) {
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const theta = u * Math.PI * 2;
      const wave = Math.sin(theta * pleatCount);
      const wave2 = Math.cos(theta * pleatCount * 2) * 0.25;

      const rad = profileR[r] + (wave * 0.7 + wave2 * 0.3) * pleatAmp * profilePleat[r];
      const y = profileY[r] + wave * pleatAmp * 0.72 * profilePleat[r];

      const idx = r * stride + i;
      positions[idx * 3] = Math.cos(theta) * rad;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Math.sin(theta) * rad;

      uvs[idx * 2] = u * 3;
      uvs[idx * 2 + 1] = r / rings;
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = r * stride + i;
      const b = (r + 1) * stride + i;
      const c = (r + 1) * stride + (i + 1);
      const d = r * stride + (i + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a vertical pleated jabot ruffle strip for the Victorian blouse chest placket.
 */
export function createPlushRuffleStripGeometry(
  length: number,
  width: number,
  thickness: number,
  pleatCount: number = 7,
  segments: number = 40,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, length, thickness, 2, segments, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y / length) + 0.5; // 0..1 bottom to top
    const outerWeight = Math.max(0, (x + width * 0.5) / width); // inner edge stays stitched flat
    const pleat = Math.sin(t * Math.PI * 2 * pleatCount);
    const flare = 0.85 + Math.sin(t * Math.PI) * 0.25;

    pos.setXYZ(
      i,
      x * flare,
      y,
      z + pleat * width * 0.36 * outerWeight,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted chibi plush head geometry with subtly plumper lower cheeks, gently
 * tapered chin, and smooth front face plane so embroidered features sit naturally.
 */
export function createPlushHeadGeometry(radius: number = 0.43): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 48, 36);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / radius;
    const ny = y / radius;
    const nz = z / radius;

    // Slightly wider adorable chibi head
    x *= 1.04;
    y *= 0.96;
    z *= 0.97;

    // Soft chubby plush cheeks below eye level (ny in [-0.65, -0.05])
    if (ny < 0.05) {
      const cheekBell = Math.exp(-Math.pow((ny + 0.34) / 0.32, 2));
      const sideFactor = Math.min(1, Math.abs(nx) * 1.15);
      x += Math.sign(x) * radius * 0.055 * cheekBell * sideFactor;
      if (nz > 0) {
        z += radius * 0.032 * cheekBell * Math.exp(-Math.pow((Math.abs(nx) - 0.42) / 0.35, 2));
      }
    }

    // Subtle soft forehead rounding & slightly flattened front face center
    if (nz > 0.45 && Math.abs(nx) < 0.55 && ny > -0.45 && ny < 0.35) {
      const centerWeight = (1 - Math.abs(nx) / 0.55) * (nz - 0.45) / 0.55;
      z -= radius * 0.025 * centerWeight;
    }

    // Soft tiny chin tuck at very bottom
    if (ny < -0.72) {
      const chinT = (-ny - 0.72) / 0.28;
      y += radius * 0.035 * chinT;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a plush hair crown dome with seamless planar top-down XZ UVs
 * (completely eliminating SphereGeometry north-pole UV pinching/swirl on the crown).
 */
export function createPlushCrownCapGeometry(
  radius: number = 0.456,
  thetaLength: number = Math.PI * 0.56,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 40, 28, 0, Math.PI * 2, 0, thetaLength);
  geo.scale(1.035, 0.965, 1.02);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const span = radius * 2.12;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = Math.max(0.01, Math.min(0.99, 0.5 + x / span));
    const v = Math.max(0.01, Math.min(0.99, 0.5 + z / span));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export interface DeskPlacementCheck {
  x: number;
  z: number;
  footprintRadius: number;
  rotationY: number;
}

/**
 * Default placement of the seated plush figurine right beside the upper-right corner
 * of the book, angled gently inward toward the open pages and viewer.
 */
export const PLUSH_DESK_PLACEMENT: DeskPlacementCheck = {
  x: 2.66,
  z: -0.68,
  footprintRadius: 0.38,
  rotationY: -0.54,
};

/**
 * Verifies that a circular prop footprint on the desk does not intersect
 * the open hardcover book bounding rectangle.
 */
export function isDeskPropClearOfBook(
  propX: number,
  propZ: number,
  propRadius: number,
  bookHalfWidth: number = 2.22,
  bookHalfDepth: number = 1.52,
): boolean {
  const nearestX = Math.max(-bookHalfWidth, Math.min(bookHalfWidth, propX));
  const nearestZ = Math.max(-bookHalfDepth, Math.min(bookHalfDepth, propZ));
  const dist = Math.hypot(propX - nearestX, propZ - nearestZ);
  return dist >= propRadius + 0.04;
}
