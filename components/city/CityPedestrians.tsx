import {useFrame} from '@react-three/fiber';
import React, {useEffect, useRef} from 'react';
import * as THREE from 'three';
import {GraphicsQuality} from '../../types';
import {createSeededRandom} from '../../utils';
import {AVENUE_COORDS, ROAD_WIDTH} from './cityMapData';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _basePos = new THREE.Vector3();
const _partOffset = new THREE.Vector3();
const _qBody = new THREE.Quaternion();
const _qPart = new THREE.Quaternion();
const _eulerBody = new THREE.Euler(0, 0, 0, 'YXZ');
const _eulerPart = new THREE.Euler(0, 0, 0, 'YXZ');

interface PedestrianAgent {
  behavior: 'walker' | 'chatter';
  axis: 'x' | 'z';
  dir: 1 | -1;
  side: 1 | -1;
  aveCoord: number;
  sideCoord: number;
  pos: number;
  chatX: number;
  chatZ: number;
  chatYaw: number;
  speed: number;
  baseSpeed: number;
  phase: number;
  heightScale: number;
  skinColor: string;
  jacketColor: string;
  pantsColor: string;
  shoeColor: string;
  hairColor: string;
  hasCap: boolean;
  capColor: string;
  hasBag: boolean;
  bagColor: string;
  hasPhone: boolean;
  stepBackOffset: number;
  lookAngle: number;
  waitingAtCurb: boolean;
}

const SKIN_TONES = ['#f2cbb0', '#e5b293', '#d49a73', '#a8704d', '#734a32', '#f7d8c2'];
const JACKET_COLORS = [
  '#1e293b',
  '#334155',
  '#7c2d12',
  '#14532d',
  '#1e3a5f',
  '#7f1d1d',
  '#78716c',
  '#3f3f46',
  '#b45309',
  '#0f766e',
  '#cbd5e1',
  '#4c1d95',
];
const PANTS_COLORS = ['#1e293b', '#27303f', '#3b3228', '#171b24', '#4b5563', '#2d3a4b'];
const SHOE_COLORS = ['#18181b', '#f1f5f9', '#451a03', '#27272a'];
const HAIR_COLORS = ['#1c1917', '#451a03', '#713f12', '#a16207', '#52525b', '#292524'];
const CAP_COLORS = ['#1d4ed8', '#991b1b', '#1e293b', '#065f46', '#78350f'];

function placeArticulatedPart(
  mesh: THREE.InstancedMesh,
  idx: number,
  px: number,
  py: number,
  pz: number,
  yaw: number,
  lx: number,
  ly: number,
  lz: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number,
  color?: string,
) {
  _eulerBody.set(0, yaw, 0, 'YXZ');
  _qBody.setFromEuler(_eulerBody);
  _partOffset.set(lx, ly, lz).applyQuaternion(_qBody);
  _basePos.set(px + _partOffset.x, py + _partOffset.y, pz + _partOffset.z);

  _eulerPart.set(rx, ry, rz, 'YXZ');
  _qPart.setFromEuler(_eulerPart);
  _qBody.multiply(_qPart);

  _dummy.position.copy(_basePos);
  _dummy.quaternion.copy(_qBody);
  _dummy.scale.set(sx, sy, sz);
  _dummy.updateMatrix();
  mesh.setMatrixAt(idx, _dummy.matrix);
  if (color) {
    _color.set(color);
    mesh.setColorAt(idx, _color);
  }
}

/**
 * Dense Crowds of Fully Articulated Urban Pedestrians (Zero Stick-and-Ball Figures!).
 * Features solo walkers, paired/trio groups strolling side-by-side along footpaths,
 * storefront chatters gesturing face-to-face, pedestrians checking glowing phones or carrying bags,
 * crosswalk signal discipline (never freezing mid-lane!), and fast-car dodge reactions.
 */
export const RealisticPedestrians = React.memo(function RealisticPedestrians({
  graphicsQuality,
  paused,
  playerPosRef,
}: {
  graphicsQuality: GraphicsQuality;
  paused: boolean;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const pedCount =
    graphicsQuality === 'low' ? 44 : graphicsQuality === 'medium' ? 66 : 88;

  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const pelvisRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const hairRef = useRef<THREE.InstancedMesh>(null);
  const capBrimRef = useRef<THREE.InstancedMesh>(null);
  const armLRef = useRef<THREE.InstancedMesh>(null);
  const armRRef = useRef<THREE.InstancedMesh>(null);
  const handLRef = useRef<THREE.InstancedMesh>(null);
  const handRRef = useRef<THREE.InstancedMesh>(null);
  const legLRef = useRef<THREE.InstancedMesh>(null);
  const legRRef = useRef<THREE.InstancedMesh>(null);
  const shoeLRef = useRef<THREE.InstancedMesh>(null);
  const shoeRRef = useRef<THREE.InstancedMesh>(null);
  const bagRef = useRef<THREE.InstancedMesh>(null);
  const phoneRef = useRef<THREE.InstancedMesh>(null);

  const pedsRef = useRef<PedestrianAgent[]>([]);

  useEffect(() => {
    const rng = createSeededRandom(7331);
    const list: PedestrianAgent[] = [];
    const centralAves = [-144, -48, 48, 144, -48, 48];

    let i = 0;
    while (list.length < pedCount) {
      const remaining = pedCount - list.length;
      const makeChatterPair = remaining >= 2 && list.length % 7 === 0;
      const makeWalkPair = !makeChatterPair && remaining >= 2 && list.length % 3 === 0;

      if (makeChatterPair) {
        // Two friends chatting face-to-face near a downtown storefront (safely deep on sidewalk!)
        const ave = centralAves[i % centralAves.length];
        const axis = i % 2 === 0 ? 'z' : 'x';
        const side: 1 | -1 = rng() > 0.5 ? 1 : -1;
        // Pick a safe mid-block position clear of intersections
        const blockIdx = Math.floor(rng() * 4);
        const midBlock = -192 + blockIdx * 96 + (rng() - 0.5) * 34;
        const deepSidewalk = ave + side * (ROAD_WIDTH * 0.5 + 3.4);
        const cx = axis === 'z' ? deepSidewalk : midBlock;
        const cz = axis === 'z' ? midBlock : deepSidewalk;
        const pairYaw = rng() * Math.PI * 2;
        const dx = Math.sin(pairYaw) * 0.58;
        const dz = Math.cos(pairYaw) * 0.58;

        for (let m = 0; m < 2; m++) {
          const sign = m === 0 ? 1 : -1;
          list.push({
            behavior: 'chatter',
            axis,
            dir: 1,
            side,
            aveCoord: ave,
            sideCoord: deepSidewalk,
            pos: midBlock,
            chatX: cx + dx * sign,
            chatZ: cz + dz * sign,
            chatYaw: pairYaw + (m === 0 ? 0 : Math.PI),
            speed: 0,
            baseSpeed: 0,
            phase: rng() * Math.PI * 2,
            heightScale: 0.92 + rng() * 0.16,
            skinColor: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
            jacketColor: JACKET_COLORS[Math.floor(rng() * JACKET_COLORS.length)],
            pantsColor: PANTS_COLORS[Math.floor(rng() * PANTS_COLORS.length)],
            shoeColor: SHOE_COLORS[Math.floor(rng() * SHOE_COLORS.length)],
            hairColor: HAIR_COLORS[Math.floor(rng() * HAIR_COLORS.length)],
            hasCap: rng() > 0.72,
            capColor: CAP_COLORS[Math.floor(rng() * CAP_COLORS.length)],
            hasBag: rng() > 0.5,
            bagColor: rng() > 0.5 ? '#27272a' : '#78350f',
            hasPhone: m === 0 && rng() > 0.45,
            stepBackOffset: 0,
            lookAngle: 0,
            waitingAtCurb: false,
          });
        }
      } else {
        // Solo walker or paired group walking side-by-side along the footpath
        const groupSize = makeWalkPair ? 2 : 1;
        const axis = i % 2 === 0 ? 'z' : 'x';
        const dir: 1 | -1 = rng() > 0.5 ? 1 : -1;
        const ave =
          i % 4 < 3
            ? centralAves[i % centralAves.length]
            : AVENUE_COORDS[i % AVENUE_COORDS.length];
        const side: 1 | -1 = rng() > 0.5 ? 1 : -1;
        const baseSpeed = 1.2 + rng() * 0.72;
        const startPos = -220 + rng() * 440;
        const baseLat = ROAD_WIDTH * 0.5 + 1.85 + rng() * 1.4;

        for (let g = 0; g < groupSize; g++) {
          list.push({
            behavior: 'walker',
            axis,
            dir,
            side,
            aveCoord: ave,
            sideCoord: ave + side * (baseLat + g * 0.85),
            pos: startPos + g * 0.4,
            chatX: 0,
            chatZ: 0,
            chatYaw: 0,
            speed: baseSpeed,
            baseSpeed,
            phase: rng() * Math.PI * 2,
            heightScale: 0.91 + rng() * 0.17,
            skinColor: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
            jacketColor: JACKET_COLORS[Math.floor(rng() * JACKET_COLORS.length)],
            pantsColor: PANTS_COLORS[Math.floor(rng() * PANTS_COLORS.length)],
            shoeColor: SHOE_COLORS[Math.floor(rng() * SHOE_COLORS.length)],
            hairColor: HAIR_COLORS[Math.floor(rng() * HAIR_COLORS.length)],
            hasCap: rng() > 0.65,
            capColor: CAP_COLORS[Math.floor(rng() * CAP_COLORS.length)],
            hasBag: rng() > 0.48,
            bagColor: rng() > 0.5 ? '#27272a' : '#78350f',
            hasPhone: rng() > 0.62,
            stepBackOffset: 0,
            lookAngle: 0,
            waitingAtCurb: false,
          });
        }
      }
      i++;
    }
    pedsRef.current = list;
  }, [pedCount]);

  useFrame((state, delta) => {
    const dt = paused ? 0 : Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const torsoM = torsoRef.current;
    const pelvisM = pelvisRef.current;
    const headM = headRef.current;
    const hairM = hairRef.current;
    const capBrimM = capBrimRef.current;
    const armLM = armLRef.current;
    const armRM = armRRef.current;
    const handLM = handLRef.current;
    const handRM = handRRef.current;
    const legLM = legLRef.current;
    const legRM = legRRef.current;
    const shoeLM = shoeLRef.current;
    const shoeRM = shoeRRef.current;
    const bagM = bagRef.current;
    const phoneM = phoneRef.current;

    if (
      !torsoM ||
      !pelvisM ||
      !headM ||
      !hairM ||
      !capBrimM ||
      !armLM ||
      !armRM ||
      !handLM ||
      !handRM ||
      !legLM ||
      !legRM ||
      !shoeLM ||
      !shoeRM ||
      !bagM ||
      !phoneM
    ) {
      return;
    }

    const cycle = t % 14;
    const nsGreen = cycle < 5.8;
    const ewGreen = cycle >= 7 && cycle < 12.8;

    const pPos = playerPosRef.current;
    const peds = pedsRef.current;

    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      let wx: number;
      let wz: number;
      let yaw: number;
      let groundY = 0.22;
      let walkRatio = 0;
      let gesturing = false;

      if (p.behavior === 'chatter') {
        wx = p.chatX;
        wz = p.chatZ;
        yaw = p.chatYaw;
        gesturing = true;
        const distPlayer = Math.hypot(pPos.x - wx, pPos.z - wz);
        const carNearby = Math.abs(pPos.y) < 3.0 && distPlayer < 8.0;
        p.lookAngle = THREE.MathUtils.lerp(
          p.lookAngle,
          carNearby ? Math.sin(t * 3 + p.phase) * 0.5 : Math.sin(t * 1.4 + p.phase) * 0.22,
          Math.min(1, 5 * dt),
        );
      } else {
        const safeToCross = p.axis === 'z' ? nsGreen : ewGreen;
        const inCrosswalk = AVENUE_COORDS.some((c) => Math.abs(p.pos - c) < 8.1);

        let atCrosswalkCurb = false;
        for (let k = 0; k < AVENUE_COORDS.length; k++) {
          const distToCurb = (AVENUE_COORDS[k] - p.pos) * p.dir;
          if (distToCurb > 8.3 && distToCurb < 10.4) {
            atCrosswalkCurb = true;
            break;
          }
        }

        const baseX = p.axis === 'z' ? p.sideCoord + p.side * p.stepBackOffset : p.pos;
        const baseZ = p.axis === 'z' ? p.pos : p.sideCoord + p.side * p.stepBackOffset;
        const distPlayer = Math.hypot(pPos.x - baseX, pPos.z - baseZ);
        const carNearby = Math.abs(pPos.y) < 3.0 && distPlayer < 9.2;

        // CRITICAL: If already inside a crosswalk, hustle across cleanly rather than freezing in active lanes!
        if (inCrosswalk) {
          p.waitingAtCurb = false;
          const hustle = !safeToCross || carNearby ? p.baseSpeed * 1.65 : p.baseSpeed * 1.15;
          p.speed = THREE.MathUtils.lerp(p.speed, hustle, Math.min(1, 8 * dt));
        } else {
          p.waitingAtCurb = (atCrosswalkCurb && !safeToCross) || carNearby;
          const targetStepBack = carNearby ? 1.55 : 0;
          p.stepBackOffset = THREE.MathUtils.lerp(
            p.stepBackOffset,
            targetStepBack,
            Math.min(1, 6.5 * dt),
          );
          const targetSpd = p.waitingAtCurb ? 0 : p.baseSpeed;
          p.speed = THREE.MathUtils.lerp(p.speed, targetSpd, Math.min(1, 7 * dt));
        }

        p.pos += p.dir * p.speed * dt;
        if (p.pos > 236) p.pos = -236;
        if (p.pos < -236) p.pos = 236;

        const targetLook = carNearby
          ? Math.sin(t * 2.8 + p.phase) * 0.48
          : p.waitingAtCurb
            ? Math.sin(t * 2.4 + p.phase) * 0.65
            : Math.sin(t * 0.7 + p.phase) * 0.14;
        p.lookAngle = THREE.MathUtils.lerp(p.lookAngle, targetLook, Math.min(1, 6 * dt));

        wx = p.axis === 'z' ? p.sideCoord + p.side * p.stepBackOffset : p.pos;
        wz = p.axis === 'z' ? p.pos : p.sideCoord + p.side * p.stepBackOffset;
        groundY = inCrosswalk ? 0.04 : 0.22;
        yaw =
          p.axis === 'z'
            ? p.dir === -1
              ? 0
              : Math.PI
            : p.dir === 1
              ? -Math.PI * 0.5
              : Math.PI * 0.5;
        walkRatio = THREE.MathUtils.clamp(p.speed / Math.max(0.5, p.baseSpeed), 0, 1.3);
      }

      const s = p.heightScale;
      const stridePhase = t * (4.4 + p.baseSpeed * 1.4) + p.phase;
      const legSwing = Math.sin(stridePhase) * 0.5 * Math.min(1, walkRatio);
      const armSwing = -Math.sin(stridePhase) * 0.42 * Math.min(1, walkRatio);
      const bob = Math.abs(Math.sin(stridePhase)) * 0.042 * Math.min(1, walkRatio);
      const y = groundY + bob;

      // 1. Torso / Jacket
      placeArticulatedPart(
        torsoM,
        i,
        wx,
        y,
        wz,
        yaw,
        0,
        1.14 * s,
        0,
        Math.min(1, walkRatio) * 0.05,
        0,
        0,
        0.42 * s,
        0.52 * s,
        0.24 * s,
        p.jacketColor,
      );

      // 2. Pelvis
      placeArticulatedPart(
        pelvisM,
        i,
        wx,
        y,
        wz,
        yaw,
        0,
        0.84 * s,
        0,
        0,
        0,
        0,
        0.36 * s,
        0.18 * s,
        0.22 * s,
        p.pantsColor,
      );

      // 3. Head (looks slightly down if checking phone)
      const headPitch = p.hasPhone && !p.waitingAtCurb ? -0.18 : 0;
      placeArticulatedPart(
        headM,
        i,
        wx,
        y,
        wz,
        yaw,
        0,
        1.53 * s,
        0,
        headPitch,
        p.lookAngle,
        0,
        0.19 * s,
        0.22 * s,
        0.2 * s,
        p.skinColor,
      );

      // 4. Hair / Cap Crown
      placeArticulatedPart(
        hairM,
        i,
        wx,
        y,
        wz,
        yaw,
        0,
        1.61 * s,
        0.015 * s,
        headPitch,
        p.lookAngle,
        0,
        0.21 * s,
        0.12 * s,
        0.22 * s,
        p.hasCap ? p.capColor : p.hairColor,
      );

      // 5. Cap Visor
      if (p.hasCap) {
        placeArticulatedPart(
          capBrimM,
          i,
          wx,
          y,
          wz,
          yaw + p.lookAngle,
          0,
          1.59 * s,
          -0.13 * s,
          0.12 + headPitch,
          0,
          0,
          0.19 * s,
          0.025 * s,
          0.14 * s,
          p.capColor,
        );
      } else {
        placeArticulatedPart(capBrimM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
      }

      // 6. Articulated Arms, Hands & Glowing Smartphone
      const shY = 1.32 * s;
      const armLen = 0.24 * s;
      const leftArmAngle = gesturing ? Math.sin(t * 3.2 + p.phase) * 0.25 + 0.28 : armSwing;
      const rightArmAngle = p.hasPhone
        ? 0.72
        : gesturing
          ? Math.cos(t * 2.8 + p.phase) * 0.22 + 0.18
          : -armSwing;

      placeArticulatedPart(
        armLM,
        i,
        wx,
        y,
        wz,
        yaw,
        -0.26 * s,
        shY - Math.cos(leftArmAngle) * armLen,
        -Math.sin(leftArmAngle) * armLen,
        leftArmAngle,
        0,
        0.06,
        0.11 * s,
        0.48 * s,
        0.11 * s,
        p.jacketColor,
      );
      placeArticulatedPart(
        handLM,
        i,
        wx,
        y,
        wz,
        yaw,
        -0.27 * s,
        shY - Math.cos(leftArmAngle) * (armLen * 2.12),
        -Math.sin(leftArmAngle) * (armLen * 2.12),
        leftArmAngle,
        0,
        0,
        0.075 * s,
        0.1 * s,
        0.075 * s,
        p.skinColor,
      );

      placeArticulatedPart(
        armRM,
        i,
        wx,
        y,
        wz,
        yaw,
        0.26 * s,
        shY - Math.cos(rightArmAngle) * armLen,
        -Math.sin(rightArmAngle) * armLen,
        rightArmAngle,
        0,
        -0.06,
        0.11 * s,
        0.48 * s,
        0.11 * s,
        p.jacketColor,
      );
      placeArticulatedPart(
        handRM,
        i,
        wx,
        y,
        wz,
        yaw,
        0.27 * s,
        shY - Math.cos(rightArmAngle) * (armLen * 2.12),
        -Math.sin(rightArmAngle) * (armLen * 2.12),
        rightArmAngle,
        0,
        0,
        0.075 * s,
        0.1 * s,
        0.075 * s,
        p.skinColor,
      );

      if (p.hasPhone) {
        placeArticulatedPart(
          phoneM,
          i,
          wx,
          y,
          wz,
          yaw,
          0.22 * s,
          shY - Math.cos(rightArmAngle) * (armLen * 2.15) + 0.04 * s,
          -Math.sin(rightArmAngle) * (armLen * 2.15) - 0.04 * s,
          -0.4,
          0,
          0,
          0.065 * s,
          0.115 * s,
          0.015 * s,
          '#bae6fd',
        );
      } else {
        placeArticulatedPart(phoneM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
      }

      // 7. Articulated Legs & Shoes
      const hipY = 0.8 * s;
      const legHalf = 0.34 * s;
      placeArticulatedPart(
        legLM,
        i,
        wx,
        y,
        wz,
        yaw,
        -0.1 * s,
        hipY - Math.cos(legSwing) * legHalf,
        -Math.sin(legSwing) * legHalf,
        legSwing,
        0,
        0,
        0.135 * s,
        0.68 * s,
        0.145 * s,
        p.pantsColor,
      );
      placeArticulatedPart(
        shoeLM,
        i,
        wx,
        y,
        wz,
        yaw,
        -0.1 * s,
        Math.max(0.05, hipY - Math.cos(legSwing) * (legHalf * 2.12)),
        -Math.sin(legSwing) * (legHalf * 2.12) - 0.04 * s,
        legSwing * 0.4,
        0,
        0,
        0.125 * s,
        0.095 * s,
        0.24 * s,
        p.shoeColor,
      );

      placeArticulatedPart(
        legRM,
        i,
        wx,
        y,
        wz,
        yaw,
        0.1 * s,
        hipY - Math.cos(-legSwing) * legHalf,
        -Math.sin(-legSwing) * legHalf,
        -legSwing,
        0,
        0,
        0.135 * s,
        0.68 * s,
        0.145 * s,
        p.pantsColor,
      );
      placeArticulatedPart(
        shoeRM,
        i,
        wx,
        y,
        wz,
        yaw,
        0.1 * s,
        Math.max(0.05, hipY - Math.cos(-legSwing) * (legHalf * 2.12)),
        -Math.sin(-legSwing) * (legHalf * 2.12) - 0.04 * s,
        -legSwing * 0.4,
        0,
        0,
        0.125 * s,
        0.095 * s,
        0.24 * s,
        p.shoeColor,
      );

      // 8. Backpack / Messenger Bag
      if (p.hasBag) {
        placeArticulatedPart(
          bagM,
          i,
          wx,
          y,
          wz,
          yaw,
          0,
          1.14 * s,
          0.18 * s,
          0.08,
          0,
          0,
          0.28 * s,
          0.36 * s,
          0.14 * s,
          p.bagColor,
        );
      } else {
        placeArticulatedPart(bagM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
      }
    }

    const meshes = [
      torsoM,
      pelvisM,
      headM,
      hairM,
      capBrimM,
      armLM,
      armRM,
      handLM,
      handRM,
      legLM,
      legRM,
      shoeLM,
      shoeRM,
      bagM,
      phoneM,
    ];
    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });

  const castShadow = graphicsQuality !== 'low';

  return (
    <group>
      <instancedMesh ref={torsoRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} receiveShadow frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.86} metalness={0.04} />
      </instancedMesh>
      <instancedMesh ref={pelvisRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} metalness={0.02} />
      </instancedMesh>
      <instancedMesh ref={headRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.68} metalness={0.02} />
      </instancedMesh>
      <instancedMesh ref={hairRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.82} />
      </instancedMesh>
      <instancedMesh ref={capBrimRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={armLRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={armRRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={handLRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.68} />
      </instancedMesh>
      <instancedMesh ref={handRRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.68} />
      </instancedMesh>
      <instancedMesh ref={legLRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={legRRef} args={[undefined, undefined, pedCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={shoeLRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.62} metalness={0.08} />
      </instancedMesh>
      <instancedMesh ref={shoeRRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.62} metalness={0.08} />
      </instancedMesh>
      <instancedMesh ref={bagRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.78} metalness={0.06} />
      </instancedMesh>
      <instancedMesh ref={phoneRef} args={[undefined, undefined, pedCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e0f2fe" emissive="#bae6fd" emissiveIntensity={1.6} />
      </instancedMesh>
    </group>
  );
});
