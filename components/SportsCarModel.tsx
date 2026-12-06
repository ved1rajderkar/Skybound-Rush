import {useFrame} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {HudTelemetry, VehicleCustomization} from '../types';
import {
  DetailedAlloyWheel,
  getGlassMaterialProps,
  getPaintMaterialProps,
  useSharedCarTextures,
  VehicleContactShadow,
} from './AutomotiveAssets';
import {LuxuryCockpit} from './LuxuryCockpit';
import type {VehicleMotionState} from './Vehicles';

export interface SportsCarRefs {
  bodyRef: React.RefObject<THREE.Group>;
  flSteerRef: React.RefObject<THREE.Group>;
  frSteerRef: React.RefObject<THREE.Group>;
  flWheelRef: React.RefObject<THREE.Group>;
  frWheelRef: React.RefObject<THREE.Group>;
  rlWheelRef: React.RefObject<THREE.Group>;
  rrWheelRef: React.RefObject<THREE.Group>;
  brakeMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  brakePodLMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  brakePodRMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  reverseLMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  reverseRMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  leftSignalMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  rightSignalMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  boostMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  interiorSteerRef: React.RefObject<THREE.Group>;
}

const FRONT_Z = -1.24;
const REAR_Z = 1.24;
const WHEEL_R = 0.35;
const ARCH_R = 0.425;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildSculptedBodyGeometry(): THREE.BufferGeometry {
  const zStationsRaw: number[] = [];
  const pushRange = (a: number, b: number, count: number) => {
    for (let i = 0; i <= count; i++) {
      zStationsRaw.push(THREE.MathUtils.lerp(a, b, i / count));
    }
  };
  pushRange(-2.06, -1.70, 7);
  pushRange(-1.70, -0.78, 18);
  pushRange(-0.78, -0.56, 6);
  pushRange(-0.56, 0.72, 12);
  pushRange(0.72, 0.88, 6);
  pushRange(0.88, 1.70, 18);
  pushRange(1.70, 2.02, 7);

  const zStations: number[] = [];
  for (const z of zStationsRaw) {
    if (zStations.length === 0 || Math.abs(z - zStations[zStations.length - 1]) > 0.002) {
      zStations.push(z);
    }
  }

  const halfCount = 9;
  const ringCount = halfCount * 2 - 2; // 16 unique ring points

  const sampleStation = (z: number): Array<[number, number]> => {
    const frontTaper = smoothstep(-2.06, -1.52, z);
    const rearTaper = smoothstep(2.02, 1.54, z);
    const endEnvelope = Math.min(frontTaper, rearTaper);
    const noseDrop = smoothstep(-2.06, -0.92, z);

    const frontFlare = Math.exp(-Math.pow((z - FRONT_Z) / 0.42, 2)) * 0.075;
    const rearFlare = Math.exp(-Math.pow((z - REAR_Z) / 0.46, 2)) * 0.115;
    const doorTuck = Math.exp(-Math.pow(z / 0.48, 2)) * 0.042;

    const halfWidth =
      0.57 + 0.32 * Math.pow(endEnvelope, 0.52) + frontFlare + rearFlare - doorTuck;
    const beltWidth = halfWidth * (0.86 + 0.045 * (frontFlare + rearFlare));

    const yFloor = 0.21 + (1 - endEnvelope) * 0.075;
    const ySkirt = 0.265 + (1 - endEnvelope) * 0.085;
    const yMid = 0.525 + frontFlare * 0.22 + rearFlare * 0.36;
    const yBelt =
      0.50 +
      0.285 * noseDrop +
      Math.exp(-Math.pow((z - FRONT_Z) / 0.44, 2)) * 0.048 +
      smoothstep(0.45, 1.48, z) * 0.085 +
      smoothstep(1.66, 2.02, z) * 0.025;

    const cockpitOpen =
      smoothstep(-0.78, -0.60, z) * smoothstep(0.90, 0.72, z);

    const hoodBulge = Math.exp(-Math.pow((z + 1.24) / 0.50, 2)) * 0.036;
    const yDeckOuter = yBelt + 0.028;
    const yDeckCenter = THREE.MathUtils.lerp(yBelt + 0.05 + hoodBulge, 0.42, cockpitOpen);

    let archCutY = -1;
    let archFlareBoost = 0;
    const dzFront = Math.abs(z - FRONT_Z);
    const dzRear = Math.abs(z - REAR_Z);
    if (dzFront < ARCH_R) {
      archCutY = WHEEL_R + Math.sqrt(Math.max(0, ARCH_R * ARCH_R - dzFront * dzFront));
      archFlareBoost = (1 - dzFront / ARCH_R) * 0.035;
    } else if (dzRear < ARCH_R) {
      archCutY = WHEEL_R + Math.sqrt(Math.max(0, ARCH_R * ARCH_R - dzRear * dzRear));
      archFlareBoost = (1 - dzRear / ARCH_R) * 0.04;
    }

    const xWell = 0.62;
    const xBottom = Math.min(halfWidth * 0.76, archCutY > 0 ? xWell : halfWidth * 0.76);
    const xSkirtOut = archCutY > 0 ? xWell : halfWidth;
    const ySkirtOut = archCutY > 0 ? Math.max(ySkirt, archCutY * 0.96) : ySkirt;
    const xArchLip = archCutY > 0 ? halfWidth + archFlareBoost : halfWidth + 0.02;
    const yArchLip = archCutY > 0 ? Math.max(yMid, archCutY + 0.035) : yMid;

    const rightHalf: Array<[number, number]> = [
      [0, yFloor],
      [xBottom, yFloor + 0.015],
      [xSkirtOut, ySkirtOut],
      [xArchLip, yArchLip],
      [halfWidth + archFlareBoost * 0.5, (yArchLip + yBelt) * 0.52],
      [beltWidth, yBelt],
      [beltWidth * 0.84, yDeckOuter],
      [
        THREE.MathUtils.lerp(beltWidth * 0.42, 0.64, cockpitOpen),
        THREE.MathUtils.lerp(yDeckCenter - 0.006, 0.44, cockpitOpen),
      ],
      [0, yDeckCenter],
    ];

    const fullRing: Array<[number, number]> = [];
    for (let j = 0; j < rightHalf.length; j++) {
      fullRing.push(rightHalf[j]);
    }
    for (let j = rightHalf.length - 2; j >= 1; j--) {
      fullRing.push([-rightHalf[j][0], rightHalf[j][1]]);
    }
    return fullRing;
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const nZ = zStations.length;
  for (let i = 0; i < nZ; i++) {
    const z = zStations[i];
    const ring = sampleStation(z);
    const v = (z + 2.06) / 4.08;
    for (let j = 0; j <= ringCount; j++) {
      const pt = ring[j % ring.length];
      positions.push(pt[0], pt[1], z);
      uvs.push(j / ringCount, v);
    }
  }

  const stride = ringCount + 1;
  for (let i = 0; i < nZ - 1; i++) {
    for (let j = 0; j < ringCount; j++) {
      const p00 = i * stride + j;
      const p10 = (i + 1) * stride + j;
      const p01 = i * stride + (j + 1);
      const p11 = (i + 1) * stride + (j + 1);
      indices.push(p00, p01, p10);
      indices.push(p10, p01, p11);
    }
  }

  const addCap = (zVal: number, flip: boolean) => {
    const ring = sampleStation(zVal);
    let cy = 0;
    for (const p of ring) cy += p[1];
    cy /= ring.length;

    const centerIdx = positions.length / 3;
    positions.push(0, cy, zVal + (flip ? -0.025 : 0.025));
    uvs.push(0.5, flip ? 0 : 1);

    const baseOffset = positions.length / 3;
    for (let j = 0; j <= ringCount; j++) {
      const pt = ring[j % ring.length];
      positions.push(pt[0], pt[1], zVal);
      uvs.push(j / ringCount, flip ? 0 : 1);
    }
    for (let j = 0; j < ringCount; j++) {
      const a = baseOffset + j;
      const b = baseOffset + j + 1;
      if (flip) {
        indices.push(centerIdx, a, b);
      } else {
        indices.push(centerIdx, b, a);
      }
    }
  };

  addCap(zStations[0], true);
  addCap(zStations[nZ - 1], false);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildRoofGeometry(): THREE.BufferGeometry {
  const zSteps = 18;
  const xSteps = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= zSteps; i++) {
    const t = i / zSteps;
    const z = THREE.MathUtils.lerp(-0.26, 0.58, t);
    const halfW = THREE.MathUtils.lerp(0.60, 0.56, t) - Math.pow(Math.abs(t - 0.45), 2) * 0.08;
    const centerY = 1.24 - Math.pow(t - 0.35, 2) * 0.14;
    for (let j = 0; j <= xSteps; j++) {
      const u = j / xSteps;
      const xNorm = u * 2 - 1;
      const x = xNorm * halfW;
      const y = centerY - xNorm * xNorm * 0.058;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = xSteps + 1;
  const topCount = positions.length / 3;
  for (let i = 0; i <= zSteps; i++) {
    for (let j = 0; j <= xSteps; j++) {
      const idx = (i * stride + j) * 3;
      positions.push(positions[idx], positions[idx + 1] - 0.032, positions[idx + 2]);
      uvs.push(j / xSteps, i / zSteps);
    }
  }

  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < xSteps; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + j + 1;
      const d = (i + 1) * stride + j + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
      const a2 = topCount + a;
      const b2 = topCount + b;
      const c2 = topCount + c;
      const d2 = topCount + d;
      indices.push(a2, c2, b2);
      indices.push(b2, c2, d2);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildCurvedGlassGeometry(
  zFront: number,
  zRear: number,
  yFront: number,
  yRear: number,
  wFront: number,
  wRear: number,
  crownZ: number,
  crownX: number,
): THREE.BufferGeometry {
  const zSteps = 14;
  const xSteps = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= zSteps; i++) {
    const t = i / zSteps;
    const z = THREE.MathUtils.lerp(zFront, zRear, t);
    const halfW = THREE.MathUtils.lerp(wFront, wRear, t);
    const baseY = THREE.MathUtils.lerp(yFront, yRear, t) + Math.sin(t * Math.PI) * crownZ;
    for (let j = 0; j <= xSteps; j++) {
      const u = j / xSteps;
      const xn = u * 2 - 1;
      const x = xn * halfW;
      const y = baseY - xn * xn * crownX;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = xSteps + 1;
  for (let i = 0; i < zSteps; i++) {
    for (let j = 0; j < xSteps; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + j + 1;
      const d = (i + 1) * stride + j + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSideGlassGeometry(side: 1 | -1): THREE.BufferGeometry {
  const pts: Array<{z: number; yBot: number; yTop: number; xBot: number; xTop: number}> = [
    {z: -0.68, yBot: 0.81, yTop: 0.84, xBot: 0.72, xTop: 0.70},
    {z: -0.24, yBot: 0.82, yTop: 1.21, xBot: 0.74, xTop: 0.58},
    {z: 0.18, yBot: 0.83, yTop: 1.22, xBot: 0.74, xTop: 0.57},
    {z: 0.56, yBot: 0.85, yTop: 1.19, xBot: 0.74, xTop: 0.55},
    {z: 0.98, yBot: 0.87, yTop: 0.92, xBot: 0.73, xTop: 0.67},
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    positions.push(side * p.xBot, p.yBot, p.z);
    positions.push(side * p.xTop, p.yTop, p.z);
    uvs.push(i / (pts.length - 1), 0);
    uvs.push(i / (pts.length - 1), 1);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const b0 = i * 2;
    const t0 = i * 2 + 1;
    const b1 = (i + 1) * 2;
    const t1 = (i + 1) * 2 + 1;
    if (side === 1) {
      indices.push(b0, t0, b1);
      indices.push(b1, t0, t1);
    } else {
      indices.push(b0, b1, t0);
      indices.push(b1, t1, t0);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSpoilerWingGeometry(span: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0.018);
  shape.quadraticCurveTo(0, 0.048, 0.145, 0.004);
  shape.quadraticCurveTo(0, -0.012, -0.14, 0.018);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geom.translate(0, 0, -span * 0.5);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function buildSpoilerEndplateGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.16, -0.055);
  shape.quadraticCurveTo(-0.04, -0.07, 0.16, -0.035);
  shape.lineTo(0.18, 0.048);
  shape.quadraticCurveTo(0.02, 0.068, -0.15, 0.032);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -0.009);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function buildHeadlightPodGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, -0.042);
  shape.quadraticCurveTo(0.02, -0.055, 0.18, -0.022);
  shape.quadraticCurveTo(0.19, 0.025, 0.11, 0.052);
  shape.quadraticCurveTo(-0.06, 0.058, -0.18, 0.012);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geom.translate(0, 0, -0.06);
  geom.computeVertexNormals();
  return geom;
}

function buildAeroMirrorGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.075, -0.025);
  shape.quadraticCurveTo(0, -0.045, 0.08, -0.02);
  shape.quadraticCurveTo(0.09, 0.025, 0.045, 0.044);
  shape.quadraticCurveTo(-0.035, 0.048, -0.078, 0.015);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geom.translate(0, 0, -0.038);
  geom.computeVertexNormals();
  return geom;
}

/** High-End Realistic 3D Sports Car (Veloce GT-R) with Sculpted Details, Realistic PBR & Damage */
export const RealisticSportsCar = React.memo(function RealisticSportsCar({
  color,
  refs,
  rootRef,
  custom,
  envMap,
  motionRef,
  telemetryRef,
  headlightsOn = true,
  skyTopColor = '#1e3a5f',
  isRaining = false,
}: {
  color: string;
  refs: SportsCarRefs;
  rootRef: React.RefObject<THREE.Group>;
  custom: VehicleCustomization;
  envMap: THREE.Texture | null;
  motionRef?: React.MutableRefObject<VehicleMotionState>;
  telemetryRef?: React.MutableRefObject<HudTelemetry>;
  headlightsOn?: boolean;
  skyTopColor?: string;
  isRaining?: boolean;
}) {
  const {grilleTex, carbonTex, flakeTex, scratchTex, crackTex, plateTex} =
    useSharedCarTextures();
  const wiperLRef = useRef<THREE.Group>(null);
  const wiperRRef = useRef<THREE.Group>(null);

  const geoms = useMemo(() => {
    const body = buildSculptedBodyGeometry();
    const roof = buildRoofGeometry();
    const windshield = buildCurvedGlassGeometry(-0.76, -0.25, 0.80, 1.23, 0.65, 0.56, 0.03, 0.045);
    const rearGlass = buildCurvedGlassGeometry(0.55, 1.14, 1.21, 0.89, 0.54, 0.62, 0.035, 0.04);
    const leftWindow = buildSideGlassGeometry(-1);
    const rightWindow = buildSideGlassGeometry(1);
    const spoilerWing = buildSpoilerWingGeometry(1.56);
    const spoilerEndplate = buildSpoilerEndplateGeometry();
    const headlightPod = buildHeadlightPodGeometry();
    const aeroMirror = buildAeroMirrorGeometry();

    const mkTube = (pts: [number, number, number][], r: number) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))),
        12,
        r,
        10,
        false,
      );

    const aPillarL = mkTube([[-0.68, 0.80, -0.76], [-0.63, 1.03, -0.50], [-0.58, 1.22, -0.24]], 0.032);
    const aPillarR = mkTube([[0.68, 0.80, -0.76], [0.63, 1.03, -0.50], [0.58, 1.22, -0.24]], 0.032);
    const roofRailL = mkTube([[-0.58, 1.22, -0.24], [-0.57, 1.23, 0.16], [-0.55, 1.19, 0.56]], 0.034);
    const roofRailR = mkTube([[0.58, 1.22, -0.24], [0.57, 1.23, 0.16], [0.55, 1.19, 0.56]], 0.034);
    const cPillarL = mkTube([[-0.55, 1.19, 0.56], [-0.61, 1.04, 0.84], [-0.66, 0.87, 1.14]], 0.042);
    const cPillarR = mkTube([[0.55, 1.19, 0.56], [0.61, 1.04, 0.84], [0.66, 0.87, 1.14]], 0.042);
    const wingStanchionL = mkTube([[-0.44, 0.0, 0.0], [-0.44, 0.11, 0.02], [-0.44, 0.19, 0.07]], 0.022);
    const wingStanchionR = mkTube([[0.44, 0.0, 0.0], [0.44, 0.11, 0.02], [0.44, 0.19, 0.07]], 0.022);

    const pipePts = [
      new THREE.Vector2(0.036, 0.0),
      new THREE.Vector2(0.046, 0.01),
      new THREE.Vector2(0.05, 0.15),
      new THREE.Vector2(0.042, 0.155),
      new THREE.Vector2(0.036, 0.02),
    ];
    const exhaustTip = new THREE.LatheGeometry(pipePts, 20);
    exhaustTip.rotateX(Math.PI / 2);

    return {
      body,
      roof,
      windshield,
      rearGlass,
      leftWindow,
      rightWindow,
      spoilerWing,
      spoilerEndplate,
      headlightPod,
      aeroMirror,
      aPillarL,
      aPillarR,
      roofRailL,
      roofRailR,
      cPillarL,
      cPillarR,
      wingStanchionL,
      wingStanchionR,
      exhaustTip,
    };
  }, []);

  const wheelR = WHEEL_R;
  const trackX = custom.aero.bodyKit ? 0.905 : 0.855;
  const frontZ = FRONT_Z;
  const rearZ = REAR_Z;
  const dmg = custom.damage;
  const maxDmg = Math.max(dmg.front, dmg.rear, dmg.left, dmg.right);

  const paintProps = getPaintMaterialProps(
    color,
    custom.paintFinish,
    envMap,
    maxDmg,
    scratchTex,
    flakeTex,
  );
  const glassWindProps = getGlassMaterialProps(
    custom.windowTint,
    envMap,
    dmg.front > 0.35,
    crackTex,
  );
  const glassSideProps = getGlassMaterialProps(
    custom.windowTint,
    envMap,
    Math.max(dmg.left, dmg.right) > 0.45,
    crackTex,
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const blink = Math.sin(t * 11) > 0;
    const steer = refs.flSteerRef.current?.rotation.y ?? 0;
    if (refs.leftSignalMatRef.current) {
      refs.leftSignalMatRef.current.emissiveIntensity = steer > 0.1 && blink ? 2.8 : 0.15;
    }
    if (refs.rightSignalMatRef.current) {
      refs.rightSignalMatRef.current.emissiveIntensity = steer < -0.1 && blink ? 2.8 : 0.15;
    }
    // Animated windshield wipers sweep smoothly in Rain Storm
    const sweep = isRaining ? (Math.sin(t * 6.5) * 0.5 + 0.5) * 1.05 : 0;
    if (wiperLRef.current) wiperLRef.current.rotation.z = sweep;
    if (wiperRRef.current) wiperRRef.current.rotation.z = sweep;
  });

  const exhaustPositions =
    custom.exhaust === 'stock'
      ? [-0.48, 0.48]
      : custom.exhaust === 'sport'
        ? [-0.54, 0.54]
        : [-0.58, -0.46, 0.46, 0.58];
  const exhaustMetalColor =
    custom.exhaust === 'titanium' ? '#93c5fd' : '#c6d0dc';
  const exhaustScale =
    custom.exhaust === 'stock' ? 0.9 : custom.exhaust === 'sport' ? 1.12 : 1.05;

  return (
    <group ref={rootRef}>
      {/* Grounded Contact Shadow & Ambient Occlusion beneath the car */}
      <VehicleContactShadow width={2.38} length={4.65} opacity={0.78} />

      {/* Four Sculpted Multi-Spoke Alloy Wheels + Tires + Curved Calipers */}
      <group ref={refs.flSteerRef} position={[-trackX, wheelR, frontZ]}>
        <DetailedAlloyWheel
          radius={wheelR}
          width={0.26}
          side="left"
          spinRef={refs.flWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group ref={refs.frSteerRef} position={[trackX, wheelR, frontZ]}>
        <DetailedAlloyWheel
          radius={wheelR}
          width={0.26}
          side="right"
          spinRef={refs.frWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group position={[-trackX - 0.01, wheelR, rearZ]}>
        <DetailedAlloyWheel
          radius={wheelR + 0.01}
          width={0.29}
          side="left"
          spinRef={refs.rlWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group position={[trackX + 0.01, wheelR, rearZ]}>
        <DetailedAlloyWheel
          radius={wheelR + 0.01}
          width={0.29}
          side="right"
          spinRef={refs.rrWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>

      {/* Suspended Sprung Body & Ride Height */}
      <group ref={refs.bodyRef}>
        <group
          position={[0, custom.rideHeight, 0]}
          scale={[
            1 - (dmg.left + dmg.right) * 0.015,
            1 - dmg.front * 0.012,
            1 - (dmg.front + dmg.rear) * 0.012,
          ]}>
          {/* Smooth Sculpted Aerodynamic Body Shell */}
          <mesh geometry={geoms.body} castShadow receiveShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>

          {/* Widebody Kit Flared Overfenders */}
          {custom.aero.bodyKit &&
            [
              [-0.89, wheelR + 0.06, frontZ],
              [0.89, wheelR + 0.06, frontZ],
              [-0.90, wheelR + 0.06, rearZ],
              [0.90, wheelR + 0.06, rearZ],
            ].map(([fx, fy, fz], idx) => (
              <mesh key={idx} position={[fx, fy, fz]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.45, 0.45, 0.14, 24, 1, false, 0, Math.PI]} />
                <meshPhysicalMaterial {...paintProps} />
              </mesh>
            ))}

          {/* Dark Wheel-Well Arch Liners */}
          {[
            [-0.70, wheelR + 0.03, frontZ],
            [0.70, wheelR + 0.03, frontZ],
            [-0.71, wheelR + 0.03, rearZ],
            [0.71, wheelR + 0.03, rearZ],
          ].map(([wx, wy, wz], idx) => (
            <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.415, 0.415, 0.34, 24, 1, false, 0, Math.PI]} />
              <meshStandardMaterial color="#0b0d11" roughness={0.92} side={THREE.DoubleSide} />
            </mesh>
          ))}

          {/* Front Carbon Splitter */}
          {custom.aero.splitter && (
            <group
              position={[0, 0.21 - dmg.front * 0.04, -1.78 + dmg.front * 0.06]}
              rotation={[dmg.front * 0.18, 0, dmg.front * 0.06]}>
              <mesh castShadow>
                <boxGeometry args={[1.66, 0.04, 0.52]} />
                <meshStandardMaterial map={carbonTex} color="#171b22" roughness={0.42} metalness={0.35} envMap={envMap} envMapIntensity={0.7} />
              </mesh>
              <mesh position={[-0.84, 0.015, 0.04]} castShadow>
                <boxGeometry args={[0.035, 0.095, 0.32]} />
                <meshStandardMaterial map={carbonTex} color="#161a21" roughness={0.44} metalness={0.35} />
              </mesh>
              <mesh position={[0.84, 0.015, 0.04]} castShadow>
                <boxGeometry args={[0.035, 0.095, 0.32]} />
                <meshStandardMaterial map={carbonTex} color="#161a21" roughness={0.44} metalness={0.35} />
              </mesh>
            </group>
          )}

          {/* Side Skirts */}
          {custom.aero.skirts &&
            [-0.885, 0.885].map((sx, idx) => (
              <mesh
                key={idx}
                position={[sx, 0.235, 0]}
                rotation={[0, 0, idx === 0 ? -dmg.left * 0.12 : dmg.right * 0.12]}
                castShadow>
                <boxGeometry args={[0.11, 0.052, 1.62]} />
                <meshStandardMaterial map={carbonTex} color="#161a21" roughness={0.44} metalness={0.35} envMap={envMap} envMapIntensity={0.7} />
              </mesh>
            ))}

          {/* Door Seams, Recessed Handles & Sculpted Teardrop Side Mirrors */}
          {[-1, 1].map((side) => {
            const sideDmg = side < 0 ? dmg.left : dmg.right;
            return (
              <group key={side}>
                <mesh position={[side * 0.865, 0.56, -0.58]}>
                  <boxGeometry args={[0.015, 0.38, 0.012]} />
                  <meshStandardMaterial color="#14080a" roughness={0.85} />
                </mesh>
                <mesh position={[side * 0.865, 0.58, 0.56]}>
                  <boxGeometry args={[0.015, 0.42, 0.012]} />
                  <meshStandardMaterial color="#14080a" roughness={0.85} />
                </mesh>
                <mesh position={[side * 0.872, 0.72, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
                  <capsuleGeometry args={[0.014, 0.12, 4, 8]} />
                  <meshStandardMaterial color="#c4ced9" metalness={0.85} roughness={0.22} envMap={envMap} envMapIntensity={0.85} />
                </mesh>
                <mesh position={[side * 0.85, 0.52, -0.76]} rotation={[0, side * 0.08, 0]}>
                  <boxGeometry args={[0.036, 0.16, 0.24]} />
                  <meshStandardMaterial color="#0f1218" roughness={0.6} />
                </mesh>
                {sideDmg > 0.15 && (
                  <mesh position={[side * 0.86, 0.55, 0.05]} rotation={[0, side * Math.PI * 0.5, 0]}>
                    <planeGeometry args={[1.05, 0.32]} />
                    <meshStandardMaterial
                      map={scratchTex}
                      color="#334155"
                      transparent
                      opacity={Math.min(0.9, sideDmg * 1.1)}
                      roughness={0.9}
                    />
                  </mesh>
                )}
                {/* Sculpted Aerodynamic Side Mirror */}
                <group
                  position={[side * 0.74, 0.83 - sideDmg * 0.05, -0.58]}
                  rotation={[sideDmg * 0.35, 0, side * -sideDmg * 0.4]}>
                  <mesh position={[side * 0.055, 0.02, 0]} rotation={[0, 0, side * -0.45]} castShadow>
                    <capsuleGeometry args={[0.016, 0.08, 4, 8]} />
                    <meshStandardMaterial color="#111827" roughness={0.45} metalness={0.4} />
                  </mesh>
                  <mesh
                    geometry={geoms.aeroMirror}
                    position={[side * 0.13, 0.048, 0.005]}
                    rotation={[0, side * -0.14, 0]}
                    scale={[side, 1, 1]}
                    castShadow>
                    <meshPhysicalMaterial {...paintProps} />
                  </mesh>
                  <mesh position={[side * 0.13, 0.048, 0.052]} rotation={[0, side * -0.14, 0]}>
                    <planeGeometry args={[0.12, 0.062]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.94} roughness={0.08} envMap={envMap} envMapIntensity={0.95} />
                  </mesh>
                </group>
              </group>
            );
          })}

          {/* Separate Sculpted Hood Panel (buckles & pops slightly upward when front damaged!) */}
          <group
            position={[0, 0.72 + dmg.front * 0.04, -1.32 + dmg.front * 0.05]}
            rotation={[0.12 - dmg.front * 0.18, 0, dmg.front * 0.04]}>
            <mesh castShadow>
              <boxGeometry args={[1.32, 0.032, 1.08]} />
              <meshPhysicalMaterial
                {...paintProps}
                roughness={Math.min(0.85, (paintProps.roughness ?? 0.3) + dmg.front * 0.32)}
              />
            </mesh>
            {/* Hood Shut Seam Lines */}
            <mesh position={[-0.665, 0.008, 0]}>
              <boxGeometry args={[0.012, 0.015, 1.06]} />
              <meshStandardMaterial color="#120709" roughness={0.9} />
            </mesh>
            <mesh position={[0.665, 0.008, 0]}>
              <boxGeometry args={[0.012, 0.015, 1.06]} />
              <meshStandardMaterial color="#120709" roughness={0.9} />
            </mesh>
          </group>

          {/* Front Fascia, Recessed Honeycomb Grille, License Plate & Intakes */}
          <group position={[0, -dmg.front * 0.045, dmg.front * 0.07]} rotation={[dmg.front * 0.12, 0, dmg.front * 0.06]}>
            {/* Front License Plate */}
            <mesh position={[0, 0.33, -2.015]} rotation={[0.12, Math.PI, 0]}>
              <planeGeometry args={[0.42, 0.105]} />
              <meshStandardMaterial map={plateTex} roughness={0.4} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.37, -1.975]} rotation={[0.12, 0, 0]}>
              <boxGeometry args={[0.92, 0.22, 0.05]} />
              <meshStandardMaterial map={grilleTex} color="#161b24" roughness={0.65} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0.48, -1.985]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.012, 0.92, 4, 8]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.22} envMap={envMap} envMapIntensity={0.85} />
            </mesh>
            {[-0.64, 0.64].map((ix, idx) => (
              <group key={idx} position={[ix, 0.36, -1.91]} rotation={[0.1, ix < 0 ? 0.22 : -0.22, 0]}>
                <mesh>
                  <boxGeometry args={[0.32, 0.18, 0.06]} />
                  <meshStandardMaterial map={grilleTex} color="#11151d" roughness={0.68} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0.58, -1.94]} rotation={[Math.PI / 2 - 0.22, 0, 0]}>
              <cylinderGeometry args={[0.034, 0.034, 0.012, 16]} />
              <meshStandardMaterial color="#dce4ee" metalness={0.9} roughness={0.18} envMap={envMap} envMapIntensity={0.9} />
            </mesh>
            {dmg.front > 0.2 && (
              <mesh position={[0, 0.62, -1.55]} rotation={[-Math.PI / 2 + 0.22, 0, 0]}>
                <planeGeometry args={[0.95, 0.72]} />
                <meshStandardMaterial
                  map={scratchTex}
                  color="#1e293b"
                  transparent
                  opacity={Math.min(0.88, dmg.front * 1.1)}
                  roughness={0.85}
                />
              </mesh>
            )}
          </group>

          {/* Sculpted Multi-Projector LED Headlight Assemblies */}
          {[-1, 1].map((side) => {
            const broken = side < 0 ? dmg.front > 0.45 : dmg.front > 0.72;
            return (
              <group
                key={side}
                position={[side * 0.62, 0.555, -1.78]}
                rotation={[0.22, side * -0.26, side * 0.08]}>
                <mesh geometry={geoms.headlightPod} scale={[side, 1, 1]}>
                  <meshStandardMaterial color="#0f1520" metalness={0.75} roughness={0.25} envMap={envMap} envMapIntensity={0.7} />
                </mesh>
                {/* Chrome Reflector Bowls + Dual LED Projectors (high-luminance optics for natural bloom) */}
                <mesh position={[-side * 0.055, 0.008, -0.068]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.034, 0.026, 0.03, 18]} />
                  <meshStandardMaterial
                    color={broken ? '#334155' : '#ffffff'}
                    emissive="#fff9e8"
                    emissiveIntensity={broken ? 0 : headlightsOn ? 3.8 : 1.6}
                  />
                </mesh>
                <mesh position={[side * 0.045, 0.008, -0.068]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.028, 0.022, 0.03, 18]} />
                  <meshStandardMaterial
                    color={broken ? '#334155' : '#ffffff'}
                    emissive="#eef6ff"
                    emissiveIntensity={broken ? 0 : headlightsOn ? 3.4 : 1.4}
                  />
                </mesh>
                {/* Sweeping DRL Signature Fibre */}
                <mesh position={[0, -0.032, -0.072]} rotation={[0, 0, Math.PI / 2]}>
                  <capsuleGeometry args={[0.009, 0.28, 4, 8]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive="#eef6ff"
                    emissiveIntensity={broken ? 0.08 : headlightsOn ? 3.2 : 2.2}
                  />
                </mesh>
                {/* Clear Curved Polycarbonate Headlight Lens */}
                <mesh geometry={geoms.headlightPod} position={[0, 0, -0.012]} scale={[side * 1.02, 1.02, 0.92]}>
                  <meshPhysicalMaterial
                    color="#dbe6f2"
                    transparent
                    opacity={0.22}
                    roughness={0.05}
                    clearcoat={0.95}
                    envMap={envMap}
                    envMapIntensity={0.9}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            );
          })}

          {/* Cabin Roof, Pillars & Detailed Interior */}
          <mesh geometry={geoms.roof} castShadow receiveShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.aPillarL} castShadow>
            <meshStandardMaterial color="#111827" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh geometry={geoms.aPillarR} castShadow>
            <meshStandardMaterial color="#111827" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh geometry={geoms.roofRailL} castShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.roofRailR} castShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.cPillarL} castShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.cPillarR} castShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          {[-0.64, 0.64].map((bx, idx) => (
            <mesh key={idx} position={[bx, 1.02, 0.22]} rotation={[0, 0, bx < 0 ? -0.32 : 0.32]}>
              <boxGeometry args={[0.042, 0.38, 0.085]} />
              <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.25} />
            </mesh>
          ))}
          <mesh position={[0, 1.25, 0.36]} rotation={[-0.35, 0, 0]}>
            <coneGeometry args={[0.028, 0.11, 8]} />
            <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.5} />
          </mesh>

          {/* World-Class Hyper-Luxury Supercar Interior (Live Gauges, Infotainment, Flat-Bottom Wheel, Pedals, Door Cards & Mirror) */}
          <LuxuryCockpit
            interiorSteerRef={refs.interiorSteerRef}
            motionRef={motionRef}
            telemetryRef={telemetryRef}
            envMap={envMap}
            headlightsOn={headlightsOn}
            isRaining={isRaining}
            skyTopColor={skyTopColor}
          />

          {/* Realistic Laminated Tinted Glass + Working Windshield Wipers */}
          <mesh geometry={geoms.windshield}>
            <meshPhysicalMaterial {...glassWindProps} />
          </mesh>
          {/* Twin Windshield Wipers mounted at the cowl base */}
          <group position={[-0.32, 0.81, -0.74]} rotation={[-0.78, 0, 0]}>
            <group ref={wiperLRef}>
              <mesh position={[0.2, 0.01, 0]}>
                <boxGeometry args={[0.42, 0.014, 0.014]} />
                <meshStandardMaterial color="#0f172a" roughness={0.6} />
              </mesh>
            </group>
          </group>
          <group position={[0.16, 0.81, -0.74]} rotation={[-0.78, 0, 0]}>
            <group ref={wiperRRef}>
              <mesh position={[0.2, 0.01, 0]}>
                <boxGeometry args={[0.4, 0.014, 0.014]} />
                <meshStandardMaterial color="#0f172a" roughness={0.6} />
              </mesh>
            </group>
          </group>
          <mesh geometry={geoms.rearGlass}>
            <meshPhysicalMaterial {...glassSideProps} />
          </mesh>
          <mesh geometry={geoms.leftWindow}>
            <meshPhysicalMaterial {...glassSideProps} />
          </mesh>
          <mesh geometry={geoms.rightWindow}>
            <meshPhysicalMaterial {...glassSideProps} />
          </mesh>

          {/* Rear Fascia, Illuminated License Plate, Venturi Diffuser, Exhausts & Glowing LED Taillight Pods */}
          <group position={[0, -dmg.rear * 0.04, -dmg.rear * 0.07]} rotation={[-dmg.rear * 0.1, 0, -dmg.rear * 0.05]}>
            {/* Rear License Plate Recess + Crisp Twin White LED Plate Lamps */}
            <mesh position={[0, 0.51, 1.988]}>
              <planeGeometry args={[0.44, 0.11]} />
              <meshStandardMaterial
                map={plateTex}
                emissive="#ffffff"
                emissiveMap={plateTex}
                emissiveIntensity={headlightsOn ? 0.85 : 0.06}
                roughness={0.35}
                metalness={0.2}
              />
            </mesh>
            {[-0.11, 0.11].map((lx, idx) => (
              <mesh key={`pl-${idx}`} position={[lx, 0.575, 1.988]}>
                <boxGeometry args={[0.045, 0.014, 0.018]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive="#f0f9ff"
                  emissiveIntensity={headlightsOn ? 2.8 : 0.1}
                />
              </mesh>
            ))}
            {/* Lower Rear Bumper Red Safety Reflector Blades */}
            {[-0.64, 0.64].map((rx, idx) => (
              <mesh key={`ref-${idx}`} position={[rx, 0.36, 1.955]}>
                <boxGeometry args={[0.24, 0.028, 0.02]} />
                <meshStandardMaterial
                  color="#dc2626"
                  emissive="#ef4444"
                  emissiveIntensity={headlightsOn ? 0.95 : 0.18}
                  roughness={0.2}
                />
              </mesh>
            ))}
            <mesh position={[0, 0.56, 1.94]}>
              <boxGeometry args={[1.48, 0.24, 0.07]} />
              <meshStandardMaterial map={grilleTex} color="#0b0e14" roughness={0.65} />
            </mesh>

            {custom.aero.diffuser && (
              <group>
                <mesh position={[0, 0.27, 1.88]} rotation={[-0.14, 0, 0]} castShadow>
                  <boxGeometry args={[1.44, 0.13, 0.26]} />
                  <meshStandardMaterial map={carbonTex} color="#151821" roughness={0.44} metalness={0.35} envMap={envMap} envMapIntensity={0.7} />
                </mesh>
                {[-0.36, -0.12, 0.12, 0.36].map((fx, idx) => (
                  <mesh key={idx} position={[fx, 0.25, 1.93]} rotation={[-0.14, 0, 0]}>
                    <boxGeometry args={[0.022, 0.13, 0.21]} />
                    <meshStandardMaterial color="#1f2937" metalness={0.45} roughness={0.45} />
                  </mesh>
                ))}
              </group>
            )}

            {/* Exhaust Outlets */}
            {exhaustPositions.map((ex, idx) => (
              <group key={idx} position={[ex, 0.31, 1.86]} scale={[exhaustScale, exhaustScale, exhaustScale]}>
                <mesh geometry={geoms.exhaustTip} castShadow>
                  <meshStandardMaterial
                    color={exhaustMetalColor}
                    metalness={0.9}
                    roughness={0.18}
                    envMap={envMap}
                    envMapIntensity={0.9}
                  />
                </mesh>
                <mesh position={[0, 0, 0.12]}>
                  <sphereGeometry args={[0.032, 10, 10]} />
                  <meshStandardMaterial
                    ref={idx === 0 ? refs.boostMatRef : undefined}
                    color="#090d14"
                    emissive="#38bdf8"
                    emissiveIntensity={0.08}
                  />
                </mesh>
              </group>
            ))}

            {/* Full-Width Glowing Red LED Tail Bar & Dual-Blade Taillight Clusters */}
            <mesh position={[0, 0.72, 1.978]} rotation={[0, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.014, 0.68, 4, 10]} />
              <meshStandardMaterial
                ref={refs.brakeMatRef}
                color="#ff2424"
                emissive="#ff1e1e"
                emissiveIntensity={headlightsOn ? 2.2 : 0.9}
              />
            </mesh>
            {[-1, 1].map((side) => {
              const podBroken = side > 0 && dmg.rear > 0.55;
              return (
                <group key={side} position={[side * 0.56, 0.71, 1.93]} rotation={[0, side * 0.12, 0]}>
                  <mesh>
                    <boxGeometry args={[0.42, 0.11, 0.088]} />
                    <meshStandardMaterial color="#0d1016" metalness={0.7} roughness={0.25} />
                  </mesh>
                  {/* Primary High-Luminance Red LED Taillight Blade */}
                  <mesh position={[0, 0.018, 0.046]} rotation={[0, 0, Math.PI / 2]}>
                    <capsuleGeometry args={[0.018, 0.34, 4, 10]} />
                    <meshStandardMaterial
                      ref={side === -1 ? refs.brakePodLMatRef : refs.brakePodRMatRef}
                      color={podBroken ? '#3f1d1d' : '#ff2424'}
                      emissive="#ff1a1a"
                      emissiveIntensity={podBroken ? 0 : headlightsOn ? 2.4 : 0.95}
                    />
                  </mesh>
                  {/* Outer Signature Vertical LED Corner Accent */}
                  <mesh position={[side * 0.18, 0, 0.046]}>
                    <capsuleGeometry args={[0.013, 0.068, 4, 8]} />
                    <meshStandardMaterial
                      color={podBroken ? '#3f1d1d' : '#ff2424'}
                      emissive="#ff1a1a"
                      emissiveIntensity={podBroken ? 0 : headlightsOn ? 2.2 : 0.85}
                    />
                  </mesh>
                  <mesh position={[side * 0.10, -0.024, 0.044]}>
                    <boxGeometry args={[0.13, 0.022, 0.018]} />
                    <meshStandardMaterial
                      ref={side === -1 ? refs.leftSignalMatRef : refs.rightSignalMatRef}
                      color="#f59e0b"
                      emissive="#f59e0b"
                      emissiveIntensity={0.15}
                    />
                  </mesh>
                  <mesh position={[-side * 0.09, -0.024, 0.044]}>
                    <boxGeometry args={[0.13, 0.022, 0.018]} />
                    <meshStandardMaterial
                      ref={side === -1 ? refs.reverseLMatRef : refs.reverseRMatRef}
                      color="#f8fafc"
                      emissive="#ffffff"
                      emissiveIntensity={0.04}
                    />
                  </mesh>
                  {/* Smoked Outer Taillight Lens Cover */}
                  <mesh position={[0, 0, 0.052]}>
                    <boxGeometry args={[0.41, 0.11, 0.012]} />
                    <meshPhysicalMaterial
                      color="#450a0a"
                      transparent
                      opacity={0.32}
                      roughness={0.08}
                      clearcoat={0.9}
                      envMap={envMap}
                      envMapIntensity={0.8}
                      depthWrite={false}
                    />
                  </mesh>
                </group>
              );
            })}
          </group>

          {/* Sculpted Swan-Neck Airfoil Rear Spoiler */}
          {custom.aero.spoiler && (
            <group position={[0, 0.90 - dmg.rear * 0.03, 1.72]} rotation={[0, 0, dmg.rear * 0.12]}>
              <mesh geometry={geoms.wingStanchionL} castShadow>
                <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.3} />
              </mesh>
              <mesh geometry={geoms.wingStanchionR} castShadow>
                <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.19, 0.06]} rotation={[-0.08, 0, 0]} geometry={geoms.spoilerWing} castShadow>
                <meshPhysicalMaterial {...paintProps} />
              </mesh>
              {[-0.785, 0.785].map((ex, idx) => (
                <mesh
                  key={idx}
                  geometry={geoms.spoilerEndplate}
                  position={[ex, 0.19, 0.06]}
                  rotation={[-0.08, 0, 0]}
                  castShadow>
                  <meshStandardMaterial map={carbonTex} color="#171b22" roughness={0.42} metalness={0.38} envMap={envMap} envMapIntensity={0.75} />
                </mesh>
              ))}
            </group>
          )}
        </group>
      </group>
    </group>
  );
});
