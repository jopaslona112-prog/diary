import * as THREE from 'three';
import {
  createPlushCrownCapGeometry,
  createPlushHeadGeometry,
  createPlushRuffleRingGeometry,
  createPlushRuffleStripGeometry,
  createTaperedHairLockGeometry,
} from './plushGeometry';

export interface PlushDollRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  hitProxy: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates a fine minky/velboa plush micro-fleece bump map so every fabric
 * surface catches warm desk light with a soft fuzzy nap.
 */
function createPlushFleeceBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = seededRand(411);

  for (let i = 0; i < img.data.length; i += 4) {
    const v = 104 + Math.floor(rand() * 52);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Soft directional micro-tufts
  ctx.strokeStyle = 'rgba(215, 215, 215, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 5;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates brushed cream-platinum plush hair color and bump textures with
 * fine longitudinal fur fibers and gentle root-to-tip tonal depth.
 */
function createPlushHairTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base warm cream-champagne blonde gradient (holds rich sculptural shading under studio lamp)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#d7c5aa');
  grad.addColorStop(0.24, '#e6d7be');
  grad.addColorStop(0.72, '#dfceae');
  grad.addColorStop(1, '#cbb697');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const rand = seededRand(823);

  // Soft longitudinal velvety hair grain fibers
  for (let i = 0; i < 760; i++) {
    const x = rand() * w;
    const y0 = rand() * h * 0.7;
    const len = 60 + rand() * 220;
    const light = rand() > 0.48;
    ctx.strokeStyle = light
      ? `rgba(255, 248, 236, ${0.14 + rand() * 0.22})`
      : `rgba(164, 140, 110, ${0.16 + rand() * 0.24})`;
    ctx.lineWidth = 0.9 + rand() * 2.1;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.bezierCurveTo(
      x + (rand() - 0.5) * 6,
      y0 + len * 0.33,
      x + (rand() - 0.5) * 6,
      y0 + len * 0.66,
      x + (rand() - 0.5) * 4,
      y0 + len,
    );
    ctx.stroke();

    bCtx.strokeStyle = light ? 'rgba(225,225,225,0.28)' : 'rgba(55,55,55,0.26)';
    bCtx.lineWidth = ctx.lineWidth;
    bCtx.beginPath();
    bCtx.moveTo(x, y0);
    bCtx.lineTo(x + (rand() - 0.5) * 4, y0 + len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates a planar top-down parted plush hair texture (512x512) mapped onto the
 * pinch-free crown dome. Draws a soft cream-blonde center part along u = 0.5 with
 * fine brushed fleece hair fibers fanning naturally left & right across the crown.
 */
function createPlushHairCrownTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#e8dac0';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const rand = seededRand(811);

  // Soft brushed plush hair strands sweeping cleanly left and right from the center part
  for (let i = 0; i < 680; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const startY = rand() * size;
    const startX = cx + side * (2 + rand() * 14);
    const endX = cx + side * (size * 0.48);
    const sweepY = startY + (rand() - 0.42) * 74;
    const ctrlX = cx + side * (size * 0.22);
    const ctrlY = startY + (sweepY - startY) * 0.35 + (rand() - 0.5) * 18;

    const bright = rand() > 0.46;
    ctx.strokeStyle = bright ? 'rgba(255, 248, 234, 0.36)' : 'rgba(184, 162, 130, 0.28)';
    ctx.lineWidth = 1.6 + rand() * 3.0;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, sweepY);
    ctx.stroke();

    bCtx.strokeStyle = bright ? 'rgba(218, 218, 218, 0.32)' : 'rgba(72, 72, 72, 0.28)';
    bCtx.lineWidth = 1.6 + rand() * 2.8;
    bCtx.beginPath();
    bCtx.moveTo(startX, startY);
    bCtx.quadraticCurveTo(ctrlX, ctrlY, endX, sweepY);
    bCtx.stroke();
  }

  // Subtle warm depth shading right along the center parting seam (u = 0.5)
  const partGrad = ctx.createLinearGradient(cx - 22, 0, cx + 22, 0);
  partGrad.addColorStop(0, 'rgba(176, 152, 118, 0)');
  partGrad.addColorStop(0.42, 'rgba(166, 140, 108, 0.32)');
  partGrad.addColorStop(0.5, 'rgba(148, 122, 92, 0.46)');
  partGrad.addColorStop(0.58, 'rgba(166, 140, 108, 0.32)');
  partGrad.addColorStop(1, 'rgba(176, 152, 118, 0)');
  ctx.fillStyle = partGrad;
  ctx.fillRect(cx - 24, 0, 48, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates the high-resolution equirectangular embroidered face texture (1536x768)
 * mapped onto the plush head sphere (+Z front sits cleanly at u = 0.25, x = 384).
 * Faithfully reproduces the reference doll's ice-blue heavy-lidded eyes, rose-crimson
 * eyelid blush, fine lashes, pale blond embroidered brows, tiny serious rose mouth,
 * and distinctive dark-brown beauty mark under the right eye (viewer's left).
 */
function createPlushFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1536;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Warm porcelain-peach minky plush skin base
  ctx.fillStyle = '#ebd4c8';
  ctx.fillRect(0, 0, w, h);

  // Subtle plush nap speckles across skin
  const rand = seededRand(515);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 246, 240, 0.14)' : 'rgba(202, 170, 158, 0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Front center of SphereGeometry (+Z) is at u = 0.25 -> cx = w * 0.25 = 384
  const cx = w * 0.25;
  const eyeY = h * 0.535;
  const eyeOffsetX = 94; // symmetric distance from nose center

  // 2. Soft airbrushed rosy cheek & chin warmth
  for (const side of [-1, 1]) {
    const bx = cx + side * 124;
    const by = eyeY + 62;
    const blush = ctx.createRadialGradient(bx, by, 6, bx, by, 78);
    blush.addColorStop(0, 'rgba(222, 148, 146, 0.36)');
    blush.addColorStop(0.55, 'rgba(224, 158, 152, 0.16)');
    blush.addColorStop(1, 'rgba(242, 223, 213, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(bx - 85, by - 85, 170, 170);
  }

  // Subtle nose bridge warmth
  const noseGrad = ctx.createRadialGradient(cx, eyeY + 34, 2, cx, eyeY + 34, 24);
  noseGrad.addColorStop(0, 'rgba(212, 162, 150, 0.24)');
  noseGrad.addColorStop(1, 'rgba(242, 223, 213, 0)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 28, eyeY + 8, 56, 54);

  // 3. Embroidered Eyes (left = -1 is viewer's left / character's right; right = +1 is viewer's right)
  const drawEmbroideredEye = (side: -1 | 1) => {
    ctx.save();
    ctx.translate(cx + side * eyeOffsetX, eyeY);
    // Mirror horizontally for viewer's left vs right so outer wings point outward symmetrically
    ctx.scale(side, 1);

    // Soft dusty-crimson/rose upper & lower eyelid eyeshadow halo
    const upperGlow = ctx.createRadialGradient(4, -14, 6, 4, -10, 62);
    upperGlow.addColorStop(0, 'rgba(196, 108, 118, 0.56)');
    upperGlow.addColorStop(0.6, 'rgba(208, 130, 136, 0.24)');
    upperGlow.addColorStop(1, 'rgba(242, 223, 213, 0)');
    ctx.fillStyle = upperGlow;
    ctx.fillRect(-66, -70, 138, 118);

    const lowerGlow = ctx.createRadialGradient(2, 24, 4, 2, 24, 52);
    lowerGlow.addColorStop(0, 'rgba(194, 100, 112, 0.52)');
    lowerGlow.addColorStop(0.65, 'rgba(206, 126, 132, 0.18)');
    lowerGlow.addColorStop(1, 'rgba(242, 223, 213, 0)');
    ctx.fillStyle = lowerGlow;
    ctx.fillRect(-58, -10, 120, 74);

    // Almond eye sclera path (inner corner at -x, outer corner at +x)
    const defineEyePath = () => {
      ctx.beginPath();
      ctx.moveTo(-48, 8);
      ctx.bezierCurveTo(-30, -19, 18, -21, 51, -8); // slightly heavy aristocratic upper lid
      ctx.bezierCurveTo(38, 22, -16, 28, -48, 8); // rounded lower lid
      ctx.closePath();
    };

    // Clip to sclera for crisp iris & shading
    ctx.save();
    defineEyePath();
    ctx.fillStyle = '#f2eef0';
    ctx.fill();
    ctx.clip();

    // Subtle upper-lid shadow cast onto sclera
    const scleraShadow = ctx.createLinearGradient(0, -22, 0, 12);
    scleraShadow.addColorStop(0, 'rgba(128, 114, 128, 0.36)');
    scleraShadow.addColorStop(0.65, 'rgba(128, 114, 128, 0.08)');
    scleraShadow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = scleraShadow;
    ctx.fillRect(-56, -26, 116, 40);

    // Cool ice-blue embroidered iris (slightly tucked beneath upper lid for calm gaze)
    const irisX = 2;
    const irisY = 2;
    const irisR = 27.5;

    const irisGrad = ctx.createRadialGradient(irisX, irisY + 7, 4, irisX, irisY, irisR);
    irisGrad.addColorStop(0, '#c0d2e3');
    irisGrad.addColorStop(0.55, '#9cb3cb');
    irisGrad.addColorStop(0.88, '#6f859d');
    irisGrad.addColorStop(1, '#4d5d70');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(irisX, irisY, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Fine vertical embroidery stitch lines inside iris
    ctx.strokeStyle = 'rgba(222, 236, 248, 0.30)';
    ctx.lineWidth = 1.4;
    for (let sx = -irisR + 3; sx <= irisR - 3; sx += 3.2) {
      ctx.beginPath();
      ctx.moveTo(irisX + sx, irisY - irisR);
      ctx.lineTo(irisX + sx, irisY + irisR);
      ctx.stroke();
    }

    // Dark slate-charcoal pupil
    ctx.fillStyle = '#252d38';
    ctx.beginPath();
    ctx.arc(irisX, irisY + 1, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper iris shadow band
    const irisShade = ctx.createLinearGradient(0, -18, 0, 6);
    irisShade.addColorStop(0, 'rgba(35, 42, 56, 0.42)');
    irisShade.addColorStop(1, 'rgba(35, 42, 56, 0)');
    ctx.fillStyle = irisShade;
    ctx.fillRect(irisX - irisR, -20, irisR * 2, 26);

    // Crisp embroidered white catchlight highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(irisX - 9, irisY - 7, 4.4, 3.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(240, 248, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(irisX + 8, irisY + 9, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Rosy-crimson lower lash rim embroidery
    ctx.strokeStyle = '#b96470';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-47, 8);
    ctx.bezierCurveTo(-16, 27, 37, 22, 50, -6);
    ctx.stroke();

    // Delicate fine lower lashes (just like the reference close-up!)
    ctx.strokeStyle = 'rgba(138, 72, 82, 0.62)';
    ctx.lineWidth = 1.6;
    for (let lx = -24; lx <= 36; lx += 7.5) {
      const ly = 21 - Math.pow((lx - 4) / 36, 2) * 14;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + (lx + 10) * 0.08, ly + 6.5);
      ctx.stroke();
    }

    // Crisp dark espresso/black upper eyeliner with sleek tapered outer wing
    ctx.fillStyle = '#291c18';
    ctx.beginPath();
    ctx.moveTo(-50, 8);
    ctx.bezierCurveTo(-30, -24, 22, -26, 58, -11);
    ctx.lineTo(50, -5);
    ctx.bezierCurveTo(18, -18, -28, -16, -47, 10);
    ctx.closePath();
    ctx.fill();

    // Soft rose double-eyelid crease line directly above upper lash
    ctx.strokeStyle = 'rgba(176, 98, 106, 0.65)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-40, -11);
    ctx.bezierCurveTo(-14, -27, 20, -27, 47, -15);
    ctx.stroke();

    // Pale golden-cream embroidered eyebrow (slightly angled inward for noble expression)
    ctx.save();
    ctx.strokeStyle = '#c1a67e';
    ctx.lineWidth = 7.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-44, -36);
    ctx.quadraticCurveTo(0, -49, 44, -55);
    ctx.stroke();

    // Fine stitched highlight threads along eyebrow
    ctx.strokeStyle = '#dfcca9';
    ctx.lineWidth = 2.0;
    for (let t = 0; t <= 1; t += 0.08) {
      const bx = -42 + t * 84;
      const by = -36 - t * 18 - Math.sin(t * Math.PI) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 3, by + 3);
      ctx.lineTo(bx + 4, by - 4);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  };

  drawEmbroideredEye(-1);
  drawEmbroideredEye(1);

  // 4. Distinctive dark-brown embroidered beauty mark under viewer's left eye (character's right cheek)
  const moleX = cx - eyeOffsetX - 24;
  const moleY = eyeY + 46;
  ctx.fillStyle = 'rgba(62, 41, 34, 0.92)';
  ctx.beginPath();
  ctx.arc(moleX, moleY, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(110, 78, 66, 0.45)';
  ctx.beginPath();
  ctx.arc(moleX - 1.2, moleY - 1.2, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // 5. Tiny delicate embroidered straight/slightly serene dusty-rose mouth
  const mouthY = eyeY + 84;
  ctx.strokeStyle = '#b9696b';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 17, mouthY + 1);
  ctx.quadraticCurveTo(cx, mouthY - 2, cx + 17, mouthY + 1);
  ctx.stroke();

  // Subtle lower lip shadow
  ctx.strokeStyle = 'rgba(184, 114, 116, 0.30)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 10, mouthY + 6);
  ctx.quadraticCurveTo(cx, mouthY + 8, cx + 10, mouthY + 6);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates the embossed antique-gold oval medallion texture featuring the
 * 8-pointed Gothic star / compass rose relief from the reference close-up.
 */
function createMedallionTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Antique brass/gold medallion field
  const grad = ctx.createRadialGradient(size * 0.45, size * 0.38, 12, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, '#e8c978');
  grad.addColorStop(0.65, '#c4983f');
  grad.addColorStop(1, '#8c6522');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Raised beaded rim
  ctx.strokeStyle = '#f2d98e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  bCtx.strokeStyle = '#ffffff';
  bCtx.lineWidth = 12;
  bCtx.beginPath();
  bCtx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
  bCtx.stroke();

  // Inner engraved recessed ring
  ctx.strokeStyle = '#765319';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  // 8-pointed Gothic star motif in center
  const drawStar = (targetCtx: CanvasRenderingContext2D, fill: string, stroke: string) => {
    targetCtx.save();
    targetCtx.translate(cx, cy);
    targetCtx.beginPath();
    const rays = 8;
    for (let i = 0; i < rays * 2; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / rays;
      const isMain = i % 4 === 0;
      const isSecondary = i % 2 === 0 && !isMain;
      const r = isMain ? size * 0.30 : isSecondary ? size * 0.19 : size * 0.065;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) targetCtx.moveTo(px, py);
      else targetCtx.lineTo(px, py);
    }
    targetCtx.closePath();
    targetCtx.fillStyle = fill;
    targetCtx.fill();
    targetCtx.strokeStyle = stroke;
    targetCtx.lineWidth = 3;
    targetCtx.stroke();
    targetCtx.restore();
  };

  drawStar(ctx, '#f2d98e', '#6f4e18');
  drawStar(bCtx, '#ffffff', '#303030');

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates dark espresso plush boot suede texture with crisp tan-cream dashed
 * welt & toe-cap contrast stitching matching the reference boot close-up.
 */
function createBootStitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4c362a';
  ctx.fillRect(0, 0, w, h);

  const rand = seededRand(619);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(98, 72, 56, 0.22)' : 'rgba(42, 28, 20, 0.26)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  // Horizontal dashed contrast stitching along lower welt seam
  ctx.strokeStyle = '#c8ad8a';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  ctx.lineTo(w, h * 0.84);
  ctx.stroke();

  // Vertical side seam stitches
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.12);
  ctx.lineTo(w * 0.25, h * 0.82);
  ctx.moveTo(w * 0.75, h * 0.12);
  ctx.lineTo(w * 0.75, h * 0.82);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Creates a tiny sewn cream-ivory 4-hole plush blouse button.
 */
function createSewnButton(mat: THREE.Material, threadMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.009, 14), mat);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);

  // Subtle cross-stitch thread in button center
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.003, 0.004), threadMat);
  t1.position.z = 0.005;
  t1.rotation.z = Math.PI / 4;
  const t2 = t1.clone();
  t2.rotation.z = -Math.PI / 4;
  g.add(t1, t2);
  return g;
}

/**
 * Builds the complete handcrafted chibi plush figurine resting flush at y = 0.0
 * (bottom-center pivot), faithfully recreating the user's turnaround sheet:
 * sculpted wavy cream-blonde hair, embroidered ice-blue eyes & right-cheek beauty mark,
 * dusty-mauve ruffled Victorian blouse with buttons & gold star medallion, dark-brown
 * gathered trousers, and contrast-stitched suede plush boots.
 */
export function createPlushDoll(maxAnisotropy: number): PlushDollRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.name = 'PlushDollRoot';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'PlushBody';
  root.add(bodyGroup);

  // Shared plush textures
  const fleeceBump = track(createPlushFleeceBumpTexture(maxAnisotropy));
  const hairTex = createPlushHairTextures(maxAnisotropy);
  track(hairTex.map);
  track(hairTex.bumpMap);
  const hairCrownTex = createPlushHairCrownTextures(maxAnisotropy);
  track(hairCrownTex.map);
  track(hairCrownTex.bumpMap);
  const faceTex = track(createPlushFaceTexture(maxAnisotropy));
  const medallionTex = createMedallionTextures(maxAnisotropy);
  track(medallionTex.map);
  track(medallionTex.bumpMap);
  const bootStitchTex = track(createBootStitchTexture(maxAnisotropy));

  // Tactile PBR Plush Materials (MeshPhysicalMaterial with soft velvet sheen)
  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xebd4c8,
      bumpMap: fleeceBump,
      bumpScale: 0.006,
      roughness: 0.93,
      metalness: 0.0,
      sheen: 0.56,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xfae8de),
      envMapIntensity: 0.20,
    }),
  );

  const faceMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: faceTex,
      bumpMap: fleeceBump,
      bumpScale: 0.005,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(0xfae9e0),
      envMapIntensity: 0.20,
    }),
  );

  const hairMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: hairTex.map,
      bumpMap: hairTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xf5ead5),
      envMapIntensity: 0.22,
    }),
  );

  // Planar top-down parted plush crown material (seamless center-part hair fibers with zero pole pinch)
  const hairCrownMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: hairCrownTex.map,
      bumpMap: hairCrownTex.bumpMap,
      bumpScale: 0.016,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xf5ead5),
      envMapIntensity: 0.22,
    }),
  );

  const blouseMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb79aa8,
      bumpMap: fleeceBump,
      bumpScale: 0.010,
      roughness: 0.93,
      metalness: 0.0,
      sheen: 0.66,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xdec7d3),
      envMapIntensity: 0.20,
    }),
  );

  const ruffleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbea1af,
      bumpMap: fleeceBump,
      bumpScale: 0.009,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.72,
      sheenRoughness: 0.64,
      sheenColor: new THREE.Color(0xe6d2dc),
      envMapIntensity: 0.22,
    }),
  );

  const pantsMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x422d22,
      bumpMap: fleeceBump,
      bumpScale: 0.012,
      roughness: 0.95,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(0x735646),
      envMapIntensity: 0.16,
    }),
  );

  const bootMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xeae0d8,
      map: bootStitchTex,
      bumpMap: fleeceBump,
      bumpScale: 0.012,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(0x705445),
      envMapIntensity: 0.16,
    }),
  );

  const soleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x332219,
      bumpMap: fleeceBump,
      bumpScale: 0.008,
      roughness: 0.93,
      metalness: 0.02,
      envMapIntensity: 0.14,
    }),
  );

  const stitchMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb69570,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const buttonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1e7d9,
      roughness: 0.58,
      metalness: 0.04,
    }),
  );

  const threadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa48c78,
      roughness: 0.88,
    }),
  );

  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd3a74c,
      roughness: 0.26,
      metalness: 0.88,
      envMapIntensity: 1.05,
    }),
  );

  const medallionFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: medallionTex.map,
      bumpMap: medallionTex.bumpMap,
      bumpScale: 0.014,
      roughness: 0.28,
      metalness: 0.84,
      envMapIntensity: 1.05,
    }),
  );

  const enableShadows = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // =========================================================================
  // 1. SEATED PELVIS, EXTENDED TROUSER LEGS & CHUNKY STITCHED BOOTS (Flush at y = 0.0)
  // =========================================================================
  // Seated pelvis / bottom resting softly on the walnut desk surface (y >= 0.0)
  const hipGeo = track(new THREE.SphereGeometry(0.225, 24, 18));
  hipGeo.scale(1.08, 0.66, 0.94);
  const hips = enableShadows(new THREE.Mesh(hipGeo, pantsMat));
  hips.position.set(0, 0.148, -0.02);
  bodyGroup.add(hips);

  // Waistband button detail
  const waistButton = createSewnButton(buttonMat, threadMat);
  waistButton.scale.setScalar(0.85);
  waistButton.position.set(0, 0.225, 0.182);
  bodyGroup.add(waistButton);

  // Seated gathered trouser legs extending forward (+Z) in a cozy splayed chibi sitting V-pose
  const legPoints = [
    new THREE.Vector2(0.095, 0.0),
    new THREE.Vector2(0.116, 0.04),
    new THREE.Vector2(0.118, 0.15),
    new THREE.Vector2(0.110, 0.25),
    new THREE.Vector2(0.096, 0.28),
  ];
  const legGeo = track(new THREE.LatheGeometry(legPoints, 22));
  legGeo.rotateX(Math.PI / 2); // Orient along +Z (forward sitting leg!)
  const legCuffGeo = track(new THREE.TorusGeometry(0.105, 0.021, 10, 22));

  const bootShaftGeo = track(new THREE.CylinderGeometry(0.098, 0.106, 0.16, 20));
  bootShaftGeo.rotateX(Math.PI / 2);
  const bootToeGeo = track(new THREE.SphereGeometry(0.102, 20, 16));
  bootToeGeo.scale(1.0, 1.22, 0.72);
  const bootSoleGeo = track(new THREE.CylinderGeometry(0.114, 0.112, 0.042, 22));
  bootSoleGeo.scale(0.98, 1.0, 1.30);
  bootSoleGeo.rotateX(Math.PI / 2); // Sole faces forward (+Z) when sitting!

  // Fine dashed thread stitch around boot sole welt
  const stitchDotGeo = track(new THREE.BoxGeometry(0.011, 0.0042, 0.0045));

  for (const side of [-1, 1]) {
    const legRig = new THREE.Group();
    legRig.position.set(side * 0.125, 0.114, 0.04);
    legRig.rotation.y = side * 0.26; // Natural splayed seated V-angle!

    const thigh = enableShadows(new THREE.Mesh(legGeo, pantsMat));
    legRig.add(thigh);

    // Puffed trouser cuff overhanging the boot opening
    const cuff = enableShadows(new THREE.Mesh(legCuffGeo, pantsMat));
    cuff.position.set(0, 0, 0.265);
    legRig.add(cuff);

    // Chunky stitched boot extending from ankle with heel resting on desk and toe tilted up
    const boot = new THREE.Group();
    boot.position.set(0, 0.004, 0.305);
    boot.rotation.x = -0.10; // Slight playful upward tilt of seated feet

    const shaft = enableShadows(new THREE.Mesh(bootShaftGeo, bootMat));
    shaft.position.set(0, 0, 0.03);
    boot.add(shaft);

    const toe = enableShadows(new THREE.Mesh(bootToeGeo, bootMat));
    toe.position.set(0, 0.056, 0.095);
    boot.add(toe);

    const sole = enableShadows(new THREE.Mesh(bootSoleGeo, soleMat));
    sole.position.set(0, 0.022, 0.158);
    boot.add(sole);

    // Contrast tan-cream welt stitch dashes around sole perimeter
    const weltCount = 16;
    for (let k = 0; k < weltCount; k++) {
      const ang = (k / weltCount) * Math.PI * 2;
      const sx = Math.cos(ang) * 0.110;
      const sy = 0.022 + Math.sin(ang) * 0.142;
      const dash = new THREE.Mesh(stitchDotGeo, stitchMat);
      dash.position.set(sx, sy, 0.136);
      dash.rotation.z = ang + Math.PI / 2;
      boot.add(dash);
    }

    // Curved toe-cap stitch arc on top of seated boot
    for (let k = 0; k < 7; k++) {
      const t = -0.82 + (k / 6) * 1.64;
      const dash = new THREE.Mesh(stitchDotGeo, stitchMat);
      dash.position.set(Math.sin(t) * 0.094, 0.064 + Math.cos(t) * 0.048, 0.072 + Math.cos(t) * 0.036);
      dash.rotation.z = -t * 0.7;
      boot.add(dash);
    }

    legRig.add(boot);
    bodyGroup.add(legRig);
  }

  // =========================================================================
  // 2. DUSTY-MAUVE VICTORIAN RUFFLED BLOUSE (Seated torso: y = 0.20 .. 0.59)
  // =========================================================================
  const seatOffsetY = -0.34;
  const torsoPts = [
    new THREE.Vector2(0.165, 0.0),
    new THREE.Vector2(0.225, 0.055),
    new THREE.Vector2(0.228, 0.155),
    new THREE.Vector2(0.204, 0.265),
    new THREE.Vector2(0.155, 0.345),
    new THREE.Vector2(0.105, 0.385),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoPts, 28));
  torsoGeo.scale(1.02, 1.0, 0.84);
  const torso = enableShadows(new THREE.Mesh(torsoGeo, blouseMat));
  torso.position.set(0, 0.54 + seatOffsetY, -0.005);
  bodyGroup.add(torso);

  // Soft bloused hem puff where shirt tucks into brown trousers
  const hemPuffGeo = track(new THREE.TorusGeometry(0.195, 0.036, 12, 28));
  hemPuffGeo.rotateX(Math.PI / 2);
  hemPuffGeo.scale(1.04, 0.85, 0.84);
  const hemPuff = enableShadows(new THREE.Mesh(hemPuffGeo, blouseMat));
  hemPuff.position.set(0, 0.578 + seatOffsetY, -0.004);
  bodyGroup.add(hemPuff);

  // Front center button placket strip
  const placketGeo = track(new THREE.BoxGeometry(0.054, 0.31, 0.026));
  const placket = enableShadows(new THREE.Mesh(placketGeo, ruffleMat));
  placket.position.set(0, 0.725 + seatOffsetY, 0.172);
  placket.rotation.x = -0.14;
  bodyGroup.add(placket);

  // 3 center front ivory buttons + 2 tiny collar buttons (matching close-up!)
  for (const [bx, by, bz] of [
    [0, 0.605 + seatOffsetY, 0.197],
    [0, 0.708 + seatOffsetY, 0.188],
    [0, 0.806 + seatOffsetY, 0.174],
    [-0.032, 0.878 + seatOffsetY, 0.148],
    [0.032, 0.878 + seatOffsetY, 0.148],
  ]) {
    const btn = createSewnButton(buttonMat, threadMat);
    btn.position.set(bx, by, bz);
    btn.rotation.x = -0.14;
    if (by > 0.85 + seatOffsetY) btn.scale.setScalar(0.75);
    bodyGroup.add(btn);
  }

  // Two vertical sculpted jabot ruffle strips flanking the placket
  const jabotGeo = track(createPlushRuffleStripGeometry(0.285, 0.064, 0.016, 7, 36));
  for (const side of [-1, 1]) {
    const jabot = enableShadows(new THREE.Mesh(jabotGeo, ruffleMat));
    jabot.position.set(side * 0.056, 0.725 + seatOffsetY, 0.172);
    jabot.rotation.x = -0.14;
    jabot.rotation.y = side * 0.24;
    if (side === -1) jabot.scale.x = -1;
    bodyGroup.add(jabot);
  }

  // High Victorian ruffled collar ring around neck
  const collarGeo = track(createPlushRuffleRingGeometry(0.105, 0.185, 0.062, 14, 0.019, 64));
  const collar = enableShadows(new THREE.Mesh(collarGeo, ruffleMat));
  collar.position.set(0, 0.905 + seatOffsetY, -0.002);
  collar.rotation.x = 0.08;
  bodyGroup.add(collar);

  // =========================================================================
  // 3. GOLD STAR MEDALLION NECKLACE
  // =========================================================================
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.082, 0.888 + seatOffsetY, 0.118),
    new THREE.Vector3(-0.068, 0.818 + seatOffsetY, 0.178),
    new THREE.Vector3(-0.032, 0.742 + seatOffsetY, 0.204),
    new THREE.Vector3(0.0, 0.698 + seatOffsetY, 0.211),
    new THREE.Vector3(0.032, 0.742 + seatOffsetY, 0.204),
    new THREE.Vector3(0.068, 0.818 + seatOffsetY, 0.178),
    new THREE.Vector3(0.082, 0.888 + seatOffsetY, 0.118),
  ]);
  const chainGeo = track(new THREE.TubeGeometry(chainCurve, 34, 0.0085, 8, false));
  const chainMesh = enableShadows(new THREE.Mesh(chainGeo, goldMat));
  bodyGroup.add(chainMesh);

  const bailGeo = track(new THREE.TorusGeometry(0.014, 0.0045, 8, 16));
  const bail = new THREE.Mesh(bailGeo, goldMat);
  bail.position.set(0, 0.692 + seatOffsetY, 0.214);
  bodyGroup.add(bail);

  const medallionRimGeo = track(new THREE.CylinderGeometry(0.044, 0.044, 0.016, 24));
  medallionRimGeo.rotateX(Math.PI / 2);
  medallionRimGeo.scale(0.82, 1.15, 1.0);
  const medallion = enableShadows(
    new THREE.Mesh(medallionRimGeo, [goldMat, medallionFaceMat, goldMat]),
  );
  medallion.position.set(0, 0.638 + seatOffsetY, 0.216);
  medallion.rotation.x = -0.10;
  bodyGroup.add(medallion);

  // =========================================================================
  // 4. SEATED PUFFY SLEEVES, RUFFLED WRIST CUFFS & CHUBBY PLUSH HANDS
  // =========================================================================
  const sleevePts = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.106, 0.05),
    new THREE.Vector2(0.114, 0.12),
    new THREE.Vector2(0.095, 0.20),
    new THREE.Vector2(0.064, 0.25),
  ];
  const sleeveGeo = track(new THREE.LatheGeometry(sleevePts, 20));
  const cuffRuffleGeo = track(createPlushRuffleRingGeometry(0.056, 0.112, 0.048, 11, 0.015, 48));
  const handGeo = track(new THREE.SphereGeometry(0.064, 18, 14));
  handGeo.scale(0.95, 1.06, 0.92);
  const thumbGeo = track(new THREE.SphereGeometry(0.025, 12, 10));

  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.208, 0.845 + seatOffsetY, 0.012);
    arm.rotation.z = side * 0.44; // Relaxed seated arm posture resting beside thighs
    arm.rotation.x = -0.34; // Angled softly forward over lap

    const sleeve = enableShadows(new THREE.Mesh(sleeveGeo, blouseMat));
    sleeve.position.y = -0.245;
    arm.add(sleeve);

    const wristCuff = enableShadows(new THREE.Mesh(cuffRuffleGeo, ruffleMat));
    wristCuff.position.y = -0.242;
    arm.add(wristCuff);

    const hand = enableShadows(new THREE.Mesh(handGeo, skinMat));
    hand.position.set(0, -0.305, 0.012);
    arm.add(hand);

    const thumb = enableShadows(new THREE.Mesh(thumbGeo, skinMat));
    thumb.position.set(-side * 0.044, -0.285, 0.036);
    arm.add(thumb);

    bodyGroup.add(arm);
  }

  // =========================================================================
  // 5. HEAD GROUP (Neck, Sculpted Chibi Head, Ears & Clean Sculpted Wavy Hair)
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.name = 'PlushHead';
  headGroup.position.set(0, 0.92 + seatOffsetY, 0.0);
  headGroup.rotation.x = 0.04; // Gentle cozy seated head angle
  bodyGroup.add(headGroup);

  const neckGeo = track(new THREE.CylinderGeometry(0.095, 0.105, 0.14, 16));
  const neck = enableShadows(new THREE.Mesh(neckGeo, skinMat));
  neck.position.set(0, 0.03, 0);
  headGroup.add(neck);

  // Sculpted plush head centered at local y = 0.34 (world y = 0.92 when seated)
  const headGeo = track(createPlushHeadGeometry(0.435));
  const headMesh = enableShadows(new THREE.Mesh(headGeo, faceMat));
  headMesh.position.set(0, 0.34, 0);
  headGroup.add(headMesh);

  // Soft plush ears tucked on sides of head
  const earGeo = track(new THREE.SphereGeometry(0.078, 16, 14));
  earGeo.scale(0.58, 1.05, 0.86);
  for (const side of [-1, 1]) {
    const ear = enableShadows(new THREE.Mesh(earGeo, skinMat));
    ear.position.set(side * 0.425, 0.275, -0.02);
    ear.rotation.z = -side * 0.14;
    headGroup.add(ear);
  }

  // =========================================================================
  // 6. SCULPTED WAVY PLATINUM-CREAM HAIR (Pinch-Free Crown + Seated Desk-Safe Drape)
  // =========================================================================
  const hairGroup = new THREE.Group();
  hairGroup.name = 'PlushHair';
  headGroup.add(hairGroup);

  // Pinch-free planar-UV parted plush crown dome (tucks neatly behind the front parted curtain bangs)
  const capGeo = track(createPlushCrownCapGeometry(0.452, Math.PI * 0.54));
  const hairCap = enableShadows(new THREE.Mesh(capGeo, hairCrownMat));
  hairCap.position.set(0, 0.346, -0.014);
  hairCap.rotation.x = -0.34;
  hairGroup.add(hairCap);

  // Seamless closed rear-skull plush filler tucked cleanly inside the mane
  const backCapGeo = track(new THREE.SphereGeometry(0.432, 32, 22));
  backCapGeo.scale(1.01, 0.93, 0.98);
  const backCap = enableShadows(new THREE.Mesh(backCapGeo, hairCrownMat));
  backCap.position.set(0, 0.334, -0.036);
  hairGroup.add(backCap);

  const addLock = (
    coords: Array<[number, number, number]>,
    width: number,
    thickness: number,
    tubularSegs: number = 24,
    taperPower: number = 0.72,
  ) => {
    const pts = coords.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const geo = track(createTaperedHairLockGeometry(pts, width, thickness, tubularSegs, 10, taperPower, 0.34));
    const mesh = enableShadows(new THREE.Mesh(geo, hairMat));
    hairGroup.add(mesh);
  };

  const addSymmetricLockPair = (
    rightCoords: Array<[number, number, number]>,
    width: number,
    thickness: number,
    tubularSegs: number = 24,
    taperPower: number = 0.72,
  ) => {
    addLock(rightCoords, width, thickness, tubularSegs, taperPower);
    addLock(
      rightCoords.map(([x, y, z]) => [-x, y, z]),
      width,
      thickness,
      tubularSegs,
      taperPower,
    );
  };

  // Full center-part-to-nape overlapping wavy plush hair locks:
  // Roots start right at x = 0 along the entire parting line and arch smoothly outward
  // so left & right plush waves kiss tightly along the center part with zero bald gap!

  // 1. Front hairline center-part curtain bangs (clean inverted-V parting right above forehead)
  addSymmetricLockPair(
    [
      [0.0, 0.615, 0.312],
      [0.078, 0.618, 0.374],
      [0.255, 0.505, 0.372],
      [0.415, 0.275, 0.280],
      [0.435, 0.025, 0.210],
      [0.465, -0.220, 0.145],
      [0.425, -0.440, 0.080],
    ],
    0.118,
    0.056,
    24,
    0.72,
  );

  // 2. Front-upper crown arch waves (lush parted volume directly behind front bangs)
  addSymmetricLockPair(
    [
      [0.0, 0.692, 0.215],
      [0.088, 0.728, 0.268],
      [0.315, 0.575, 0.285],
      [0.462, 0.285, 0.205],
      [0.450, 0.010, 0.155],
      [0.485, -0.255, 0.095],
      [0.435, -0.465, 0.035],
    ],
    0.132,
    0.062,
    24,
    0.70,
  );

  // 3. Top-front crown apex waves (sweeps wide and plush across the front crown)
  addSymmetricLockPair(
    [
      [0.0, 0.746, 0.105],
      [0.098, 0.774, 0.132],
      [0.360, 0.592, 0.155],
      [0.486, 0.280, 0.105],
      [0.462, -0.015, 0.065],
      [0.495, -0.275, 0.015],
      [0.440, -0.485, -0.035],
    ],
    0.138,
    0.064,
    24,
    0.70,
  );

  // 4. Top-center apex crown waves (covers the very middle of the top of the head seamlessly)
  addSymmetricLockPair(
    [
      [0.0, 0.766, -0.018],
      [0.105, 0.774, -0.006],
      [0.398, 0.562, 0.012],
      [0.486, 0.245, -0.018],
      [0.468, -0.055, -0.050],
      [0.488, -0.305, -0.098],
      [0.415, -0.505, -0.148],
    ],
    0.140,
    0.064,
    24,
    0.68,
  );

  // 5. Top-rear crown waves (drapes behind the ears and fills the upper-back crown)
  addSymmetricLockPair(
    [
      [0.0, 0.752, -0.135],
      [0.115, 0.735, -0.138],
      [0.415, 0.472, -0.138],
      [0.455, 0.165, -0.168],
      [0.468, -0.145, -0.198],
      [0.415, -0.395, -0.248],
      [0.330, -0.515, -0.298],
    ],
    0.138,
    0.064,
    24,
    0.68,
  );

  // 6. Soft temple framing wisps closer to outer cheekbones
  addSymmetricLockPair(
    [
      [0.085, 0.595, 0.340],
      [0.290, 0.465, 0.365],
      [0.390, 0.245, 0.295],
      [0.375, 0.015, 0.235],
      [0.405, -0.220, 0.175],
    ],
    0.074,
    0.042,
    20,
    0.78,
  );

  // 7. Rear-upper crown waterfall waves
  addSymmetricLockPair(
    [
      [0.012, 0.718, -0.235],
      [0.215, 0.625, -0.268],
      [0.375, 0.345, -0.308],
      [0.365, 0.035, -0.338],
      [0.372, -0.245, -0.358],
      [0.292, -0.460, -0.388],
      [0.215, -0.520, -0.432],
    ],
    0.132,
    0.064,
    24,
    0.68,
  );

  // 8. Rear-center crown waterfall waves
  addSymmetricLockPair(
    [
      [0.012, 0.698, -0.292],
      [0.135, 0.565, -0.365],
      [0.215, 0.265, -0.408],
      [0.190, -0.045, -0.432],
      [0.195, -0.310, -0.438],
      [0.135, -0.480, -0.462],
      [0.078, -0.520, -0.502],
    ],
    0.134,
    0.066,
    24,
    0.66,
  );

  // 9. Center-back longest V-tip wave lock resting softly on the desk behind the seated doll
  addLock(
    [
      [0.0, 0.702, -0.298],
      [-0.014, 0.545, -0.405],
      [0.022, 0.245, -0.450],
      [-0.018, -0.065, -0.462],
      [0.015, -0.325, -0.465],
      [0.0, -0.488, -0.490],
      [0.0, -0.525, -0.530],
    ],
    0.142,
    0.068,
    24,
    0.65,
  );

  // Inner filling layer behind neck/shoulders for rich plush hair volume
  addSymmetricLockPair(
    [
      [0.18, 0.40, -0.22],
      [0.275, 0.14, -0.27],
      [0.25, -0.16, -0.30],
      [0.22, -0.42, -0.32],
    ],
    0.118,
    0.066,
    18,
    0.72,
  );

  // =========================================================================
  // 7. INVISIBLE SIMPLIFIED CLICK HIT PROXY (Sized for Seated Silhouette)
  // =========================================================================
  const hitGeo = track(new THREE.CylinderGeometry(0.46, 0.42, 1.38, 12));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.position.set(0, 0.69, 0.04);
  hitProxy.name = 'PlushDollHitProxy';
  root.add(hitProxy);

  return {
    root,
    bodyGroup,
    headGroup,
    hitProxy,
    disposables,
  };
}
