import * as THREE from 'three';
import {
  TWILIGHT_SANTA_FLIGHT,
  evaluateSantaFlightPose,
  getSantaCaptionForClick,
} from './twilightSantaMath';

export interface TwilightSantaRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  setTwilightActive: (active: boolean) => void;
  setBloodMoon: (active: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  setHovered: (hovered: boolean) => void;
  triggerEasterEgg: () => { caption: string; clickCount: number };
  isVisibleNow: () => boolean;
  update: (dt: number, elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Paints a crisp, clean, dark storybook silhouette of Santa's sleigh, gift sack, reins,
 * and 4 galloping reindeer with branching antlers — zero bright glow halos or cartoon colors
 * so the distant team glides mysteriously across the Full Moon and twilight sky.
 */
function createSantaSleighTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Deep atmospheric indigo-black silhouette (softly dark so it stands out sharply over the Moon
  // and reads subtly against the dusky winter twilight sky without looking pitch-harsh)
  const silhouetteFill = '#11101d';
  const subtleEdge = 'rgba(32, 34, 56, 0.55)';

  // --- 1. Sleigh & Santa Silhouette (x ≈ 68..315) ---
  ctx.save();
  ctx.fillStyle = silhouetteFill;
  ctx.strokeStyle = subtleEdge;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Gift sack tucked behind Santa
  ctx.beginPath();
  ctx.ellipse(134, 134, 40, 32, -0.22, 0, Math.PI * 2);
  ctx.fill();

  // Santa torso, lifted arm, head, beard & curved cap with pom-pom — pure silhouette
  ctx.beginPath();
  ctx.moveTo(160, 154);
  ctx.quadraticCurveTo(176, 106, 206, 104);
  ctx.quadraticCurveTo(226, 104, 232, 148);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = silhouetteFill;
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(208, 124);
  ctx.lineTo(246, 114);
  ctx.stroke();

  // Head & flowing beard
  ctx.beginPath();
  ctx.arc(204, 93, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(198, 96);
  ctx.quadraticCurveTo(218, 102, 214, 121);
  ctx.quadraticCurveTo(196, 116, 194, 100);
  ctx.closePath();
  ctx.fill();

  // Classic curved Santa cap + pom-pom silhouette
  ctx.beginPath();
  ctx.moveTo(190, 87);
  ctx.quadraticCurveTo(202, 62, 172, 72);
  ctx.quadraticCurveTo(188, 79, 216, 86);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(169, 74, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Ornate curved sleigh body
  ctx.beginPath();
  ctx.moveTo(86, 140);
  ctx.bezierCurveTo(72, 120, 96, 108, 118, 128);
  ctx.quadraticCurveTo(148, 152, 212, 148);
  ctx.bezierCurveTo(256, 144, 274, 116, 296, 114);
  ctx.bezierCurveTo(286, 144, 272, 174, 240, 180);
  ctx.lineTo(120, 182);
  ctx.bezierCurveTo(96, 178, 90, 158, 86, 140);
  ctx.closePath();
  ctx.fill();

  // Curved sleigh runners & struts
  ctx.strokeStyle = silhouetteFill;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(80, 198);
  ctx.lineTo(268, 194);
  ctx.bezierCurveTo(298, 192, 314, 172, 304, 154);
  ctx.stroke();

  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(132, 180);
  ctx.lineTo(126, 196);
  ctx.moveTo(188, 180);
  ctx.lineTo(186, 195);
  ctx.moveTo(240, 178);
  ctx.lineTo(244, 194);
  ctx.stroke();
  ctx.restore();

  // --- 2. Four Galloping Reindeer Silhouettes (x ≈ 415..920) ---
  const drawReindeer = (cx: number, cy: number, scale: number, stridePhase: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.fillStyle = silhouetteFill;
    ctx.strokeStyle = silhouetteFill;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const frontKick = stridePhase > 0 ? 1 : -0.45;
    const backKick = stridePhase > 0 ? 1 : 0.35;

    // Galloping legs
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(-26, 8);
    ctx.lineTo(-42 - backKick * 10, 26);
    ctx.lineTo(-56 - backKick * 12, 34);
    ctx.moveTo(-20, 10);
    ctx.lineTo(-30, 30);
    ctx.lineTo(-42, 42);
    ctx.moveTo(22, 6);
    ctx.lineTo(42, 18 - frontKick * 10);
    ctx.lineTo(54, 10 - frontKick * 14);
    ctx.moveTo(16, 10);
    ctx.lineTo(30, 28);
    ctx.lineTo(44, 24);
    ctx.stroke();

    // Sleek reindeer torso + arched neck + head
    ctx.beginPath();
    ctx.moveTo(-36, 4);
    ctx.quadraticCurveTo(-44, -4, -34, -10);
    ctx.quadraticCurveTo(-8, -14, 16, -12);
    ctx.quadraticCurveTo(30, -26, 40, -42);
    ctx.lineTo(58, -42);
    ctx.quadraticCurveTo(64, -38, 56, -32);
    ctx.lineTo(44, -30);
    ctx.quadraticCurveTo(36, -8, 28, 10);
    ctx.quadraticCurveTo(0, 18, -32, 10);
    ctx.closePath();
    ctx.fill();

    // Branching antlers
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(42, -44);
    ctx.quadraticCurveTo(34, -64, 20, -76);
    ctx.moveTo(35, -58);
    ctx.lineTo(45, -70);
    ctx.moveTo(28, -68);
    ctx.lineTo(34, -79);
    ctx.moveTo(46, -44);
    ctx.quadraticCurveTo(44, -62, 34, -74);
    ctx.moveTo(43, -57);
    ctx.lineTo(54, -66);
    ctx.stroke();

    ctx.restore();
  };

  const deerSpecs = [
    { x: 432, y: 152, scale: 0.90, phase: -1 },
    { x: 564, y: 140, scale: 0.94, phase: 1 },
    { x: 704, y: 132, scale: 0.98, phase: -1 },
    { x: 856, y: 122, scale: 1.04, phase: 1 },
  ];

  // Fine silhouette reins linking Santa's hand and sleigh prow to the reindeer team
  ctx.save();
  ctx.strokeStyle = 'rgba(20, 18, 34, 0.85)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(246, 114);
  ctx.quadraticCurveTo(338, 146, 458, 148);
  ctx.quadraticCurveTo(520, 152, 592, 138);
  ctx.quadraticCurveTo(656, 140, 734, 130);
  ctx.quadraticCurveTo(800, 132, 886, 120);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(294, 128);
  ctx.quadraticCurveTo(372, 162, 456, 154);
  ctx.quadraticCurveTo(590, 148, 888, 126);
  ctx.stroke();
  ctx.restore();

  for (const d of deerSpecs) {
    drawReindeer(d.x, d.y, d.scale, d.phase);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates the distant twilight flying Santa Claus & 4-Reindeer dark silhouette rig
 * gliding swiftly across the Full Moon with interactive click proxy.
 */
export function createTwilightSantaRig(anisotropy: number = 4): TwilightSantaRig {
  const group = new THREE.Group();
  group.name = 'TwilightSantaSleighRig';
  group.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const sleighHolder = new THREE.Group();
  group.add(sleighHolder);

  const sleighTex = track(createSantaSleighTexture());
  sleighTex.anisotropy = Math.min(8, anisotropy);

  const sleighMat = track(
    new THREE.MeshBasicMaterial({
      map: sleighTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    }),
  );

  const sleighGeo = track(
    new THREE.PlaneGeometry(TWILIGHT_SANTA_FLIGHT.planeWidth, TWILIGHT_SANTA_FLIGHT.planeHeight),
  );
  const sleighMesh = new THREE.Mesh(sleighGeo, sleighMat);
  sleighMesh.renderOrder = 2;
  sleighHolder.add(sleighMesh);

  // Invisible hit proxy tracking the sleigh so clicking Santa still plays festive sleigh bells
  const hitProxyMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const hitProxy = new THREE.Mesh(
    track(
      new THREE.PlaneGeometry(
        TWILIGHT_SANTA_FLIGHT.planeWidth * 1.25,
        TWILIGHT_SANTA_FLIGHT.planeHeight * 1.75,
      ),
    ),
    hitProxyMat,
  );
  hitProxy.position.set(0, 0, 0.05);
  hitProxy.visible = false;
  sleighHolder.add(hitProxy);

  let twilightActive = false;
  let bloodMoonActive = false;
  let reducedMotion = false;
  let hovered = false;
  let hoverBlend = 0;
  let boostPulse = 0;
  let clickCount = 0;
  let flightClockSec = TWILIGHT_SANTA_FLIGHT.initialEntryPhaseSec;
  let currentlyVisible = false;

  const setTwilightActive = (active: boolean) => {
    const entering = active && !twilightActive;
    twilightActive = active;
    if (entering) {
      flightClockSec = TWILIGHT_SANTA_FLIGHT.initialEntryPhaseSec;
    }
    if (!active) {
      hovered = false;
      boostPulse = 0;
      currentlyVisible = false;
      group.visible = false;
      hitProxy.visible = false;
    }
  };

  const setBloodMoon = (active: boolean) => {
    bloodMoonActive = active;
  };

  const setReducedMotion = (reduced: boolean) => {
    reducedMotion = reduced;
  };

  const setHovered = (nextHovered: boolean) => {
    hovered = twilightActive && currentlyVisible && nextHovered;
  };

  const triggerEasterEgg = (): { caption: string; clickCount: number } => {
    const caption = getSantaCaptionForClick(clickCount);
    clickCount += 1;
    boostPulse = 1.0;
    return { caption, clickCount };
  };

  const update = (dt: number, _elapsedSec: number) => {
    const safeDt = Math.max(0, Math.min(dt, 0.1));
    if (twilightActive && !reducedMotion) {
      flightClockSec += safeDt;
    }
    if (boostPulse > 0.001) {
      boostPulse = Math.max(0, boostPulse - safeDt * 1.15);
    }

    const hoverTarget = hovered ? 1 : 0;
    hoverBlend += (hoverTarget - hoverBlend) * (1 - Math.exp(-8 * safeDt));

    const pose = evaluateSantaFlightPose(
      flightClockSec,
      twilightActive,
      reducedMotion,
      boostPulse,
    );
    currentlyVisible = pose.visible;
    group.visible = pose.visible;
    hitProxy.visible = pose.visible;

    if (!pose.visible) {
      return;
    }

    sleighHolder.position.set(pose.x, pose.y, pose.z);
    sleighHolder.rotation.z = pose.pitchZ;
    const scaleBoost = 1 + hoverBlend * 0.05 + boostPulse * 0.07;
    sleighHolder.scale.set(scaleBoost, scaleBoost, 1);

    // Subtle atmospheric silhouette opacity (~0.84) so it looks genuinely distant across the Moon
    sleighMat.opacity = pose.opacity * 0.84;
    if (bloodMoonActive) {
      sleighMat.color.setHex(0x4a161c);
    } else {
      sleighMat.color.setHex(0xffffff);
    }
  };

  return {
    group,
    hitProxy,
    setTwilightActive,
    setBloodMoon,
    setReducedMotion,
    setHovered,
    triggerEasterEgg,
    isVisibleNow: () => currentlyVisible,
    update,
    disposables,
  };
}
