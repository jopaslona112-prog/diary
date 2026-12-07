import * as THREE from 'three';

export interface SculptedPetalOptions {
  length: number;
  width: number;
  /** Positive cups inward toward +Z (flower center); negative domes outward */
  cupDepth?: number;
  /** Outward tip reflex curl along -Z at the petal apex */
  tipCurl?: number;
  /** Width taper exponent (0.65 = broad rounded rose/tulip petal, 1.35 = slender pointed daisy/sunflower petal) */
  widthCurve?: number;
  /** Subtle V-notch at the petal tip (e.g. cherry blossom / rose petal) */
  tipNotch?: number;
  lengthSegments?: number;
  widthSegments?: number;
}

/**
 * Generates a realistic 3D sculpted botanical petal BufferGeometry anchored at its base (0, 0, 0)
 * extending upward along +Y, with width along X, transverse cupping, central vein rib, and gentle
 * apical reflex curl. Designed for DoubleSide rendering with smooth vertex normals.
 */
export function createSculptedPetalGeometry(options: SculptedPetalOptions): THREE.BufferGeometry {
  const {
    length,
    width,
    cupDepth = width * 0.22,
    tipCurl = length * 0.14,
    widthCurve = 0.78,
    tipNotch = 0,
    lengthSegments = 7,
    widthSegments = 4,
  } = options;

  const cols = widthSegments + 1;
  const rows = lengthSegments + 1;
  const vertCount = cols * rows;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  let ptr = 0;
  let uvPtr = 0;

  for (let iy = 0; iy <= lengthSegments; iy++) {
    const v = iy / lengthSegments; // 0 = base attachment, 1 = petal tip
    // Natural teardrop/obovate botanical silhouette peaking around v = 0.58..0.66
    const rawSpan = Math.sin(Math.pow(v, widthCurve) * Math.PI);
    // Keep a narrow sturdy claw at the petal base so it attaches cleanly without pinching to zero
    const baseClaw = (1 - v) * (1 - v) * 0.18;
    const halfW = width * 0.5 * Math.min(1, rawSpan * 1.06 + baseClaw);

    // Gentle forward arch then delicate outward tip reflex
    const archZ = Math.sin(v * Math.PI) * cupDepth * 0.68 - Math.pow(v, 2.35) * tipCurl;

    for (let ix = 0; ix <= widthSegments; ix++) {
      const u = ix / widthSegments; // 0..1 across width
      const s = u * 2 - 1; // -1..+1
      const absS = Math.abs(s);

      // Transverse spoon-like cupping (edges curl gently inward toward +Z)
      const transverseCup = (1 - s * s) * (-cupDepth * 0.85) * Math.sin(v * Math.PI);
      // Subtle central midrib groove
      const midrib = Math.exp(-absS * 5.0) * cupDepth * 0.14 * Math.sin(v * Math.PI);
      // Optional apical cleft notch (for sakura / wild rose petals)
      const notchPull = tipNotch > 0 ? Math.pow(v, 5) * (1 - absS) * tipNotch * length : 0;

      const x = s * halfW;
      const y = v * length - notchPull;
      const z = archZ + transverseCup + midrib;

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      uvs[uvPtr++] = u;
      uvs[uvPtr++] = v;
    }
  }

  const indices: number[] = [];
  for (let iy = 0; iy < lengthSegments; iy++) {
    for (let ix = 0; ix < widthSegments; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface CurvedLeafOptions {
  length: number;
  width: number;
  /** Outward droop/arch along +Z as leaf grows along +Y */
  archOut?: number;
  /** Downward tip droop along -Y at outer tip */
  tipDroop?: number;
  /** V-fold dihedral ridge along central midrib */
  foldDepth?: number;
  /** 0.55 = broad heart/ovate leaf, 0.85 = lanceolate tulip/rose leaf, 1.15 = slender grass/lavender blade */
  taper?: number;
  lengthSegments?: number;
  widthSegments?: number;
}

/**
 * Generates an organic arching V-folded 3D leaf blade anchored at the petiole base (0, 0, 0)
 * growing upward along +Y and arching outward along +Z.
 */
export function createCurvedLeafGeometry(options: CurvedLeafOptions): THREE.BufferGeometry {
  const {
    length,
    width,
    archOut = length * 0.42,
    tipDroop = length * 0.16,
    foldDepth = width * 0.16,
    taper = 0.82,
    lengthSegments = 8,
    widthSegments = 4,
  } = options;

  const cols = widthSegments + 1;
  const rows = lengthSegments + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  let ptr = 0;
  let uvPtr = 0;

  for (let iy = 0; iy <= lengthSegments; iy++) {
    const v = iy / lengthSegments;
    const profile = Math.sin(Math.pow(v, taper) * Math.PI);
    const halfW = width * 0.5 * (profile + (1 - v) * (1 - v) * 0.08);

    const centerY = v * length - Math.pow(v, 2.4) * tipDroop;
    const centerZ = Math.pow(v, 1.55) * archOut;

    for (let ix = 0; ix <= widthSegments; ix++) {
      const u = ix / widthSegments;
      const s = u * 2 - 1;
      const absS = Math.abs(s);

      // Natural V-shaped leaf channel lifting edges gently upward/inward
      const vFold = absS * foldDepth * Math.sin(v * Math.PI);
      const x = s * halfW;
      const y = centerY + vFold * 0.45;
      const z = centerZ - vFold * 0.72;

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;

      uvs[uvPtr++] = u;
      uvs[uvPtr++] = v;
    }
  }

  const indices: number[] = [];
  for (let iy = 0; iy < lengthSegments; iy++) {
    for (let ix = 0; ix < widthSegments; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = (iy + 1) * cols + ix;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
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
 * Builds a thickened fleshy spoon-shaped Echeveria succulent leaf with pointed apex,
 * plump underside keel, and slightly concave upper face.
 */
export function createSucculentLeafGeometry(
  length: number,
  width: number,
  thickness: number,
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 10, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Remap y from [-1, 1] -> t in [0, 1] along leaf length
    const t = (v.y + 1) * 0.5;
    // Broaden toward 0.65 then sharpen gracefully to a succulent mucronate tip
    const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const tipSharp = t > 0.72 ? 1 - ((t - 0.72) / 0.28) * 0.35 : 1;
    const x = v.x * width * 0.5 * (0.28 + 0.85 * widthProfile) * tipSharp;
    const y = t * length;
    // Flatten upper face (+Z) slightly while keeping plump keel on underside (-Z)
    const thickFactor = v.z > 0 ? 0.52 : 1.08;
    const spoonCurl = Math.pow(t, 1.8) * length * 0.14;
    const z = v.z * thickness * 0.5 * thickFactor * (0.45 + 0.65 * widthProfile) + spoonCurl;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an authentically fluted radial-ribbed cactus body with sinusoidal longitudinal ribs,
 * narrowed crown dimple, and organic fullness.
 */
export function createFlutedCactusGeometry(
  radius: number,
  height: number,
  ribCount: number,
): THREE.BufferGeometry {
  const radialSegs = ribCount * 4;
  const heightSegs = 14;
  const geo = new THREE.SphereGeometry(1, radialSegs, heightSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (v.y + 1) * 0.5; // 0 = base, 1 = top crown
    const angle = Math.atan2(v.z, v.x);
    const rHoriz = Math.hypot(v.x, v.z);

    // Sinusoidal sharp-crested cactus fluting strongest across mid-body
    const ribWave = Math.cos(angle * ribCount);
    const ribDepth = 0.18 * Math.sin(t * Math.PI);
    const radialScale = 1 + (ribWave > 0 ? Math.pow(ribWave, 0.75) : -Math.pow(-ribWave, 1.15)) * ribDepth;

    // Slightly barrel-shaped cylinder with gently flattened crown
    const barrelProfile = Math.pow(Math.sin(Math.min(1, t * 0.94 + 0.04) * Math.PI), 0.42);
    const outR = radius * barrelProfile * radialScale * (rHoriz > 1e-5 ? 1 : 0);
    const x = rHoriz > 1e-5 ? (v.x / rHoriz) * outR : 0;
    const z = rHoriz > 1e-5 ? (v.z / rHoriz) * outR : 0;
    // Slight indented crown apex
    const crownDimple = t > 0.92 ? -((t - 0.92) / 0.08) * height * 0.045 : 0;
    const y = t * height + crownDimple;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural velvety petal texture with subtle throat shading & fine longitudinal botanical veins.
 */
export function createPetalVeinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Vertical luminance gradient: slightly richer/deeper at petal throat (bottom v=0), luminous at tip (v=1)
  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, '#c8c0ba');
  grad.addColorStop(0.24, '#e6e2de');
  grad.addColorStop(0.75, '#faf8f6');
  grad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate radiating petal veins
  ctx.strokeStyle = 'rgba(130, 118, 114, 0.14)';
  ctx.lineWidth = 1.2;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + i * 3.5, size);
    ctx.quadraticCurveTo(size * 0.5 + i * 7.5, size * 0.5, size * 0.5 + i * 11.5, 0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Procedural botanical leaf texture with central midrib & feathered lateral veins.
 */
export function createLeafVeinTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, '#c6d2c0');
  grad.addColorStop(0.45, '#e8efe4');
  grad.addColorStop(1, '#f4f8ef');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Central midrib
  ctx.strokeStyle = 'rgba(255, 255, 240, 0.34)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size);
  ctx.lineTo(size * 0.5, 6);
  ctx.stroke();

  // Paired lateral veins angling toward tip
  ctx.strokeStyle = 'rgba(70, 96, 58, 0.18)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 7; i++) {
    const y0 = size * (1 - i / 8.5);
    const y1 = Math.max(4, y0 - 18);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, y0);
    ctx.quadraticCurveTo(size * 0.25, y0 - 6, 8, y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(size * 0.5, y0);
    ctx.quadraticCurveTo(size * 0.75, y0 - 6, size - 8, y1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}
