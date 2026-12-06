import React, {useMemo} from 'react';
import * as THREE from 'three';
import {VehicleCustomization} from '../types';
import {
  DetailedAlloyWheel,
  getGlassMaterialProps,
  getPaintMaterialProps,
  useSharedCarTextures,
  VehicleContactShadow,
} from './AutomotiveAssets';
import type {SportsCarRefs} from './SportsCarModel';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds a smooth sculpted lofted BufferGeometry from a parametric cross-section sampler.
 */
function buildLoftedHull(
  zStations: number[],
  ringCount: number,
  sampleStation: (z: number) => Array<[number, number]>,
  zStart: number,
  zEnd: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const nZ = zStations.length;
  for (let i = 0; i < nZ; i++) {
    const z = zStations[i];
    const ring = sampleStation(z);
    const v = (z - zStart) / Math.max(0.01, zEnd - zStart);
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
    positions.push(0, cy, zVal + (flip ? -0.02 : 0.02));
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
      if (flip) indices.push(centerIdx, a, b);
      else indices.push(centerIdx, b, a);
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

function buildCurvedGlass(
  zFront: number,
  zRear: number,
  yFront: number,
  yRear: number,
  wFront: number,
  wRear: number,
  crownZ: number,
  crownX: number,
): THREE.BufferGeometry {
  const zSteps = 12;
  const xSteps = 12;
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

// ============================================================================
// 1. APEX STRATOS (Mid-Engine Sculpted Wedge Supercar)
// ============================================================================

export const RealisticSupercar = React.memo(function RealisticSupercar({
  color,
  refs,
  rootRef,
  custom,
  envMap,
}: {
  color: string;
  refs: SportsCarRefs;
  rootRef: React.RefObject<THREE.Group>;
  custom: VehicleCustomization;
  envMap: THREE.Texture | null;
}) {
  const {grilleTex, carbonTex, flakeTex, scratchTex, crackTex} = useSharedCarTextures();

  const wheelR = 0.35;
  const frontZ = -1.32;
  const rearZ = 1.28;
  const archR = 0.43;

  const geoms = useMemo(() => {
    const zRaw: number[] = [];
    const push = (a: number, b: number, n: number) => {
      for (let i = 0; i <= n; i++) zRaw.push(THREE.MathUtils.lerp(a, b, i / n));
    };
    push(-2.14, -1.78, 6);
    push(-1.78, -0.84, 16);
    push(-0.84, 0.78, 12);
    push(0.78, 1.74, 16);
    push(1.74, 2.08, 6);

    const zStations: number[] = [];
    for (const z of zRaw) {
      if (zStations.length === 0 || Math.abs(z - zStations[zStations.length - 1]) > 0.002) {
        zStations.push(z);
      }
    }

    const body = buildLoftedHull(
      zStations,
      16,
      (z) => {
        const frontTaper = smoothstep(-2.14, -1.60, z);
        const rearTaper = smoothstep(2.08, 1.62, z);
        const env = Math.min(frontTaper, rearTaper);
        const frontFlare = Math.exp(-Math.pow((z - frontZ) / 0.42, 2)) * 0.085;
        const rearFlare = Math.exp(-Math.pow((z - rearZ) / 0.46, 2)) * 0.12;
        const intakePinch = Math.exp(-Math.pow((z - 0.15) / 0.35, 2)) * 0.075;

        const halfW = 0.60 + 0.34 * Math.pow(env, 0.5) + frontFlare + rearFlare - intakePinch;
        const yFloor = 0.19 + (1 - env) * 0.07;
        const ySkirt = 0.24 + (1 - env) * 0.08;
        const yBelt =
          0.36 +
          smoothstep(-2.14, -0.88, z) * 0.35 +
          smoothstep(0.45, 1.65, z) * 0.12 +
          frontFlare * 0.25 +
          rearFlare * 0.4;

        const cockpitOpen = smoothstep(-0.82, -0.64, z) * smoothstep(0.68, 0.48, z);
        const yDeckCenter = THREE.MathUtils.lerp(yBelt + 0.04, 0.38, cockpitOpen);

        let archCutY = -1;
        const dzF = Math.abs(z - frontZ);
        const dzR = Math.abs(z - rearZ);
        if (dzF < archR) archCutY = wheelR + Math.sqrt(Math.max(0, archR * archR - dzF * dzF));
        else if (dzR < archR) archCutY = wheelR + Math.sqrt(Math.max(0, archR * archR - dzR * dzR));

        const xWell = 0.65;
        const xBot = Math.min(halfW * 0.78, archCutY > 0 ? xWell : halfW * 0.78);
        const xOut = archCutY > 0 ? xWell : halfW;
        const yOut = archCutY > 0 ? Math.max(ySkirt, archCutY * 0.96) : ySkirt;
        const yArch = archCutY > 0 ? Math.max(yBelt * 0.76, archCutY + 0.035) : yBelt * 0.78;

        const rightHalf: Array<[number, number]> = [
          [0, yFloor],
          [xBot, yFloor + 0.015],
          [xOut, yOut],
          [halfW + 0.02, yArch],
          [halfW * 0.95, (yArch + yBelt) * 0.52],
          [halfW * 0.88, yBelt],
          [halfW * 0.76, yBelt + 0.025],
          [THREE.MathUtils.lerp(halfW * 0.4, 0.62, cockpitOpen), THREE.MathUtils.lerp(yDeckCenter, 0.40, cockpitOpen)],
          [0, yDeckCenter],
        ];

        const full: Array<[number, number]> = [];
        for (let j = 0; j < rightHalf.length; j++) full.push(rightHalf[j]);
        for (let j = rightHalf.length - 2; j >= 1; j--) full.push([-rightHalf[j][0], rightHalf[j][1]]);
        return full;
      },
      -2.14,
      2.08,
    );

    // Teardrop canopy roof shell
    const roofZ: number[] = [];
    for (let i = 0; i <= 14; i++) roofZ.push(THREE.MathUtils.lerp(-0.42, 0.52, i / 14));
    const canopy = buildCurvedGlass(-0.42, 0.52, 1.04, 1.01, 0.54, 0.48, 0.06, 0.06);
    const windshield = buildCurvedGlass(-0.96, -0.40, 0.68, 1.05, 0.66, 0.54, 0.03, 0.045);
    const engineGlass = buildCurvedGlass(0.52, 1.48, 1.02, 0.82, 0.48, 0.56, 0.025, 0.04);
    const wingShape = new THREE.Shape();
    wingShape.moveTo(-0.18, 0.02);
    wingShape.quadraticCurveTo(0, 0.05, 0.18, 0.005);
    wingShape.quadraticCurveTo(0, -0.015, -0.18, 0.02);
    const wing = new THREE.ExtrudeGeometry(wingShape, {
      depth: 1.84,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    wing.translate(0, 0, -0.92);
    wing.rotateY(Math.PI / 2);
    wing.computeVertexNormals();

    const pipePts = [
      new THREE.Vector2(0.04, 0),
      new THREE.Vector2(0.052, 0.01),
      new THREE.Vector2(0.056, 0.16),
      new THREE.Vector2(0.046, 0.165),
      new THREE.Vector2(0.04, 0.02),
    ];
    const exhaust = new THREE.LatheGeometry(pipePts, 18);
    exhaust.rotateX(Math.PI / 2);

    return {body, canopy, windshield, engineGlass, wing, exhaust};
  }, []);

  const trackX = custom.aero.bodyKit ? 0.99 : 0.94;
  const dmg = custom.damage;
  const maxDmg = Math.max(dmg.front, dmg.rear, dmg.left, dmg.right);

  const paintProps = getPaintMaterialProps(color, custom.paintFinish, envMap, maxDmg, scratchTex, flakeTex);
  const glassWind = getGlassMaterialProps(custom.windowTint, envMap, dmg.front > 0.35, crackTex);
  const glassRear = getGlassMaterialProps(custom.windowTint, envMap, dmg.rear > 0.4, crackTex);

  const exhaustPositions =
    custom.exhaust === 'stock'
      ? [-0.14, 0.14]
      : custom.exhaust === 'sport'
        ? [-0.22, 0.22]
        : [-0.28, -0.1, 0.1, 0.28];

  return (
    <group ref={rootRef}>
      <VehicleContactShadow width={2.52} length={4.82} opacity={0.8} />
      <group ref={refs.flSteerRef} position={[-trackX, wheelR, frontZ]}>
        <DetailedAlloyWheel
          radius={wheelR}
          width={0.28}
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
          width={0.28}
          side="right"
          spinRef={refs.frWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group position={[-trackX - 0.015, wheelR + 0.015, rearZ]}>
        <DetailedAlloyWheel
          radius={wheelR + 0.02}
          width={0.34}
          side="left"
          spinRef={refs.rlWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group position={[trackX + 0.015, wheelR + 0.015, rearZ]}>
        <DetailedAlloyWheel
          radius={wheelR + 0.02}
          width={0.34}
          side="right"
          spinRef={refs.rrWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>

      <group ref={refs.bodyRef}>
        <group
          position={[0, custom.rideHeight, 0]}
          scale={[
            1 - (dmg.left + dmg.right) * 0.015,
            1 - dmg.front * 0.012,
            1 - (dmg.front + dmg.rear) * 0.012,
          ]}>
          {/* Sculpted Wedge Body */}
          <mesh geometry={geoms.body} castShadow receiveShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>

          {/* Widebody Fender Flares */}
          {custom.aero.bodyKit &&
            [
              [-0.96, wheelR + 0.06, frontZ],
              [0.96, wheelR + 0.06, frontZ],
              [-0.98, wheelR + 0.07, rearZ],
              [0.98, wheelR + 0.07, rearZ],
            ].map(([fx, fy, fz], idx) => (
              <mesh key={idx} position={[fx, fy, fz]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.46, 0.46, 0.14, 20, 1, false, 0, Math.PI]} />
                <meshPhysicalMaterial {...paintProps} />
              </mesh>
            ))}

          {/* Wheel Well Liners */}
          {[
            [-0.76, wheelR + 0.03, frontZ],
            [0.76, wheelR + 0.03, frontZ],
            [-0.77, wheelR + 0.04, rearZ],
            [0.77, wheelR + 0.04, rearZ],
          ].map(([wx, wy, wz], idx) => (
            <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.425, 0.425, 0.38, 18, 1, false, 0, Math.PI]} />
              <meshStandardMaterial color="#0b0d11" roughness={0.92} side={THREE.DoubleSide} />
            </mesh>
          ))}

          {/* Carbon Front Splitter */}
          {custom.aero.splitter && (
            <mesh
              position={[0, 0.18 - dmg.front * 0.03, -1.94 + dmg.front * 0.05]}
              rotation={[dmg.front * 0.14, 0, 0]}
              castShadow>
              <boxGeometry args={[1.82, 0.04, 0.48]} />
              <meshStandardMaterial map={carbonTex} color="#141820" roughness={0.36} metalness={0.45} envMap={envMap} />
            </mesh>
          )}

          {/* Side Intake Scoops & Side Skirts */}
          {[-1, 1].map((side) => {
            const sideDmg = side < 0 ? dmg.left : dmg.right;
            return (
              <group key={side}>
                <mesh position={[side * 0.87, 0.52, 0.25]} rotation={[0, side * -0.15, 0]}>
                  <boxGeometry args={[0.16, 0.24, 0.64]} />
                  <meshStandardMaterial map={grilleTex} color="#090c12" roughness={0.6} />
                </mesh>
                {custom.aero.skirts && (
                  <mesh position={[side * 0.94, 0.21, 0]} castShadow>
                    <boxGeometry args={[0.12, 0.05, 1.78]} />
                    <meshStandardMaterial map={carbonTex} color="#141820" roughness={0.38} metalness={0.45} envMap={envMap} />
                  </mesh>
                )}
                {/* Sculpted Aero Side Mirror */}
                <group position={[side * 0.78, 0.74 - sideDmg * 0.04, -0.72]} rotation={[sideDmg * 0.3, 0, side * -sideDmg * 0.35]}>
                  <mesh position={[side * 0.05, 0.015, 0]} rotation={[0, 0, side * -0.45]} castShadow>
                    <capsuleGeometry args={[0.014, 0.08, 4, 8]} />
                    <meshStandardMaterial color="#111827" roughness={0.45} metalness={0.45} />
                  </mesh>
                  <mesh position={[side * 0.12, 0.04, 0]} rotation={[0, side * -0.15, Math.PI / 2]} castShadow>
                    <capsuleGeometry args={[0.038, 0.09, 6, 12]} />
                    <meshPhysicalMaterial {...paintProps} />
                  </mesh>
                </group>
                {/* Recessed Door Handle */}
                <mesh position={[side * 0.89, 0.64, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
                  <capsuleGeometry args={[0.012, 0.12, 4, 8]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.22} envMap={envMap} envMapIntensity={0.85} />
                </mesh>
                {sideDmg > 0.15 && (
                  <mesh position={[side * 0.91, 0.52, 0.0]} rotation={[0, side * Math.PI * 0.5, 0]}>
                    <planeGeometry args={[1.1, 0.3]} />
                    <meshStandardMaterial map={scratchTex} color="#334155" transparent opacity={Math.min(0.85, sideDmg)} />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* Front Grille & Dual LED Blade Headlights */}
          <mesh position={[0, 0.28, -2.07]} rotation={[0.15, 0, 0]}>
            <boxGeometry args={[1.12, 0.16, 0.06]} />
            <meshStandardMaterial map={grilleTex} color="#0b0e14" roughness={0.6} />
          </mesh>
          {[-1, 1].map((side) => {
            const broken = side < 0 ? dmg.front > 0.45 : dmg.front > 0.72;
            return (
              <group key={side} position={[side * 0.66, 0.46, -1.88]} rotation={[0.22, side * -0.24, 0]}>
                <mesh>
                  <boxGeometry args={[0.38, 0.07, 0.12]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.85} />
                </mesh>
                <mesh position={[0, 0, -0.062]}>
                  <boxGeometry args={[0.34, 0.032, 0.02]} />
                  <meshStandardMaterial
                    color={broken ? '#334155' : '#ffffff'}
                    emissive="#e0f2fe"
                    emissiveIntensity={broken ? 0 : 3.2}
                  />
                </mesh>
              </group>
            );
          })}

          {/* Visible Supercar Interior + Mid-Engine V12 Intake Bay */}
          <group>
            <mesh position={[0, 0.32, -0.15]}>
              <boxGeometry args={[1.18, 0.04, 1.25]} />
              <meshStandardMaterial color="#111318" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.58, -0.68]}>
              <boxGeometry args={[1.2, 0.18, 0.3]} />
              <meshStandardMaterial color="#181b22" roughness={0.75} />
            </mesh>
            <group position={[-0.31, 0.64, -0.44]} rotation={[-0.35, 0, 0]}>
              <group ref={refs.interiorSteerRef}>
                <mesh>
                  <torusGeometry args={[0.12, 0.017, 10, 20]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.6} />
                </mesh>
                <mesh position={[0, 0.12, 0]}>
                  <boxGeometry args={[0.02, 0.03, 0.03]} />
                  <meshStandardMaterial color="#facc15" />
                </mesh>
              </group>
            </group>
            {[-0.31, 0.31].map((sx, idx) => (
              <group key={idx} position={[sx, 0.38, -0.05]}>
                <mesh position={[0, 0.22, 0.12]} rotation={[-0.32, 0, 0]}>
                  <boxGeometry args={[0.36, 0.44, 0.1]} />
                  <meshStandardMaterial color="#1e242e" roughness={0.75} />
                </mesh>
                <mesh position={[0, 0.46, 0.19]}>
                  <boxGeometry args={[0.2, 0.14, 0.08]} />
                  <meshStandardMaterial color="#111318" roughness={0.75} />
                </mesh>
              </group>
            ))}
            {/* Visible Mid-Engine V12 Plenum under Rear Glass */}
            <mesh position={[0, 0.68, 0.98]}>
              <boxGeometry args={[0.54, 0.14, 0.68]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} envMap={envMap} />
            </mesh>
            <mesh position={[-0.18, 0.76, 0.98]}>
              <boxGeometry args={[0.14, 0.05, 0.62]} />
              <meshStandardMaterial color="#dc2626" metalness={0.5} roughness={0.3} />
            </mesh>
            <mesh position={[0.18, 0.76, 0.98]}>
              <boxGeometry args={[0.14, 0.05, 0.62]} />
              <meshStandardMaterial color="#dc2626" metalness={0.5} roughness={0.3} />
            </mesh>
          </group>

          {/* Curved Canopy Roof, A-Pillars, Side Windows, Windshield & Rear Engine Glass */}
          <mesh geometry={geoms.canopy} castShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.windshield}>
            <meshPhysicalMaterial {...glassWind} />
          </mesh>
          <mesh geometry={geoms.engineGlass}>
            <meshPhysicalMaterial {...glassRear} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.61, 0.86, -0.68]} rotation={[0.92, 0, side * 0.24]} castShadow>
                <capsuleGeometry args={[0.022, 0.56, 4, 8]} />
                <meshStandardMaterial color="#111827" roughness={0.4} metalness={0.45} />
              </mesh>
              <mesh position={[side * 0.62, 0.86, 0.05]} rotation={[0, 0, side * 0.34]}>
                <planeGeometry args={[0.02, 0.32]} />
                <meshPhysicalMaterial {...glassRear} />
              </mesh>
              <mesh position={[side * 0.62, 0.86, 0.02]} rotation={[0, side * Math.PI * 0.5, side * -0.34]}>
                <planeGeometry args={[0.92, 0.32]} />
                <meshPhysicalMaterial {...glassRear} />
              </mesh>
            </group>
          ))}

          {/* Rear Diffuser, Exhausts & Full-Width LED Light Bar */}
          <group position={[0, -dmg.rear * 0.02, -dmg.rear * 0.04]}>
            {custom.aero.diffuser && (
              <mesh position={[0, 0.26, 1.94]} rotation={[-0.18, 0, 0]} castShadow>
                <boxGeometry args={[1.56, 0.14, 0.28]} />
                <meshStandardMaterial map={carbonTex} color="#141820" roughness={0.38} metalness={0.4} envMap={envMap} />
              </mesh>
            )}
            {exhaustPositions.map((ex, idx) => (
              <group key={idx} position={[ex, 0.36, 1.94]}>
                <mesh geometry={geoms.exhaust} castShadow>
                  <meshStandardMaterial
                    color={custom.exhaust === 'titanium' ? '#93c5fd' : '#cbd5e1'}
                    metalness={0.95}
                    roughness={0.14}
                    envMap={envMap}
                  />
                </mesh>
                <mesh position={[0, 0, 0.13]}>
                  <sphereGeometry args={[0.036, 8, 8]} />
                  <meshStandardMaterial
                    ref={idx === 0 ? refs.boostMatRef : undefined}
                    color="#090d14"
                    emissive="#38bdf8"
                    emissiveIntensity={0.15}
                  />
                </mesh>
              </group>
            ))}

            {/* Full-Width Brake Blade + Indicators + Reverse */}
            <mesh position={[0, 0.64, 2.04]}>
              <boxGeometry args={[1.64, 0.045, 0.04]} />
              <meshStandardMaterial
                ref={refs.brakeMatRef}
                color="#ef4444"
                emissive="#ef4444"
                emissiveIntensity={0.75}
              />
            </mesh>
            <mesh position={[-0.72, 0.59, 2.03]}>
              <boxGeometry args={[0.16, 0.025, 0.03]} />
              <meshStandardMaterial ref={refs.leftSignalMatRef} color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.2} />
            </mesh>
            <mesh position={[0.72, 0.59, 2.03]}>
              <boxGeometry args={[0.16, 0.025, 0.03]} />
              <meshStandardMaterial ref={refs.rightSignalMatRef} color="#f59e0b" emissive="#f59e0b" emissiveIntensity={0.2} />
            </mesh>
            <mesh position={[0, 0.59, 2.03]}>
              <boxGeometry args={[0.24, 0.025, 0.03]} />
              <meshStandardMaterial ref={refs.reverseLMatRef} color="#f8fafc" emissive="#ffffff" emissiveIntensity={0.05} />
            </mesh>
          </group>

          {/* Swan-Neck GT Rear Wing */}
          {custom.aero.spoiler && (
            <group position={[0, 0.88 - dmg.rear * 0.03, 1.76]} rotation={[0, 0, dmg.rear * 0.1]}>
              {[-0.48, 0.48].map((px, idx) => (
                <mesh key={idx} position={[px, 0.14, 0.04]} castShadow>
                  <boxGeometry args={[0.045, 0.30, 0.16]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
                </mesh>
              ))}
              <mesh position={[0, 0.28, 0.08]} rotation={[-0.1, 0, 0]} geometry={geoms.wing} castShadow>
                <meshStandardMaterial map={carbonTex} color="#171b22" roughness={0.32} metalness={0.5} envMap={envMap} />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  );
});

// ============================================================================
// 2. TITAN TERRA 4X4 (Sculpted Performance Rally SUV / Off-Roader)
// ============================================================================

export const RealisticOffroader = React.memo(function RealisticOffroader({
  color,
  refs,
  rootRef,
  custom,
  envMap,
}: {
  color: string;
  refs: SportsCarRefs;
  rootRef: React.RefObject<THREE.Group>;
  custom: VehicleCustomization;
  envMap: THREE.Texture | null;
}) {
  const {grilleTex, carbonTex, flakeTex, scratchTex, crackTex} = useSharedCarTextures();

  const wheelR = 0.44;
  const frontZ = -1.26;
  const rearZ = 1.24;
  const archR = 0.51;

  const geoms = useMemo(() => {
    const zRaw: number[] = [];
    const push = (a: number, b: number, n: number) => {
      for (let i = 0; i <= n; i++) zRaw.push(THREE.MathUtils.lerp(a, b, i / n));
    };
    push(-1.92, -1.68, 5);
    push(-1.68, -0.78, 14);
    push(-0.78, 0.72, 10);
    push(0.72, 1.66, 14);
    push(1.66, 1.88, 5);

    const zStations: number[] = [];
    for (const z of zRaw) {
      if (zStations.length === 0 || Math.abs(z - zStations[zStations.length - 1]) > 0.002) {
        zStations.push(z);
      }
    }

    const body = buildLoftedHull(
      zStations,
      16,
      (z) => {
        const frontTaper = smoothstep(-1.92, -1.52, z);
        const rearTaper = smoothstep(1.88, 1.54, z);
        const env = Math.min(frontTaper, rearTaper);
        const fFlare = Math.exp(-Math.pow((z - frontZ) / 0.42, 2)) * 0.08;
        const rFlare = Math.exp(-Math.pow((z - rearZ) / 0.44, 2)) * 0.08;
        const halfW = 0.66 + 0.25 * Math.pow(env, 0.5) + fFlare + rFlare;

        const yFloor = 0.44 + (1 - env) * 0.1;
        const yBelt = 1.12 + smoothstep(-1.92, -1.2, z) * 0.08;
        const cockpitOpen = smoothstep(-0.78, -0.60, z) * smoothstep(0.84, 0.68, z);
        const yDeckCenter = THREE.MathUtils.lerp(yBelt + 0.04, 0.65, cockpitOpen);

        let archCutY = -1;
        const dzF = Math.abs(z - frontZ);
        const dzR = Math.abs(z - rearZ);
        if (dzF < archR) archCutY = wheelR + Math.sqrt(Math.max(0, archR * archR - dzF * dzF));
        else if (dzR < archR) archCutY = wheelR + Math.sqrt(Math.max(0, archR * archR - dzR * dzR));

        const xWell = 0.65;
        const xBot = Math.min(halfW * 0.76, archCutY > 0 ? xWell : halfW * 0.76);
        const xOut = archCutY > 0 ? xWell : halfW;
        const yOut = archCutY > 0 ? Math.max(0.56, archCutY * 0.96) : 0.58;
        const yArch = archCutY > 0 ? Math.max(0.88, archCutY + 0.04) : 0.88;

        const rightHalf: Array<[number, number]> = [
          [0, yFloor],
          [xBot, yFloor + 0.02],
          [xOut, yOut],
          [halfW + 0.02, yArch],
          [halfW * 0.96, (yArch + yBelt) * 0.52],
          [halfW * 0.90, yBelt],
          [halfW * 0.78, yBelt + 0.025],
          [THREE.MathUtils.lerp(halfW * 0.45, 0.68, cockpitOpen), THREE.MathUtils.lerp(yDeckCenter, 0.67, cockpitOpen)],
          [0, yDeckCenter],
        ];
        const full: Array<[number, number]> = [];
        for (let j = 0; j < rightHalf.length; j++) full.push(rightHalf[j]);
        for (let j = rightHalf.length - 2; j >= 1; j--) full.push([-rightHalf[j][0], rightHalf[j][1]]);
        return full;
      },
      -1.92,
      1.88,
    );

    const roof = buildCurvedGlass(-0.48, 0.72, 1.68, 1.66, 0.72, 0.70, 0.03, 0.04);
    const windshield = buildCurvedGlass(-0.92, -0.46, 1.18, 1.68, 0.78, 0.72, 0.02, 0.035);
    const rearGlass = buildCurvedGlass(0.72, 1.24, 1.66, 1.22, 0.70, 0.76, 0.02, 0.035);

    const pipePts = [
      new THREE.Vector2(0.045, 0),
      new THREE.Vector2(0.058, 0.02),
      new THREE.Vector2(0.06, 0.18),
      new THREE.Vector2(0.05, 0.185),
    ];
    const exhaust = new THREE.LatheGeometry(pipePts, 16);
    exhaust.rotateX(Math.PI / 2);

    return {body, roof, windshield, rearGlass, exhaust};
  }, []);

  const trackX = custom.aero.bodyKit ? 1.01 : 0.96;
  const dmg = custom.damage;
  const maxDmg = Math.max(dmg.front, dmg.rear, dmg.left, dmg.right);

  const paintProps = getPaintMaterialProps(color, custom.paintFinish, envMap, maxDmg, scratchTex, flakeTex);
  const glassWind = getGlassMaterialProps(custom.windowTint, envMap, dmg.front > 0.35, crackTex);
  const glassRear = getGlassMaterialProps(custom.windowTint, envMap, dmg.rear > 0.4, crackTex);

  return (
    <group ref={rootRef}>
      <VehicleContactShadow width={2.55} length={4.5} opacity={0.74} />
      <group ref={refs.flSteerRef} position={[-trackX, wheelR, frontZ]}>
        <DetailedAlloyWheel
          radius={wheelR}
          width={0.34}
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
          width={0.34}
          side="right"
          spinRef={refs.frWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group position={[-trackX, wheelR, rearZ]}>
        <DetailedAlloyWheel
          radius={wheelR}
          width={0.36}
          side="left"
          spinRef={refs.rlWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>
      <group position={[trackX, wheelR, rearZ]}>
        <DetailedAlloyWheel
          radius={wheelR}
          width={0.36}
          side="right"
          spinRef={refs.rrWheelRef}
          envMap={envMap}
          wheelDesign={custom.wheelDesign}
          wheelColor={custom.wheelColor}
          brakeLevel={custom.brakes}
          tireLevel={custom.tires}
        />
      </group>

      {/* Visible Coilover Struts */}
      {[-0.78, 0.78].map((sx, idx) => (
        <React.Fragment key={idx}>
          <mesh position={[sx, 0.62, frontZ]} rotation={[0, 0, sx < 0 ? -0.2 : 0.2]}>
            <cylinderGeometry args={[0.05, 0.05, 0.46, 10]} />
            <meshStandardMaterial color={custom.suspension >= 2 ? '#06b6d4' : '#f97316'} metalness={0.7} roughness={0.25} />
          </mesh>
          <mesh position={[sx, 0.62, rearZ]} rotation={[0, 0, sx < 0 ? -0.2 : 0.2]}>
            <cylinderGeometry args={[0.05, 0.05, 0.46, 10]} />
            <meshStandardMaterial color={custom.suspension >= 2 ? '#06b6d4' : '#f97316'} metalness={0.7} roughness={0.25} />
          </mesh>
        </React.Fragment>
      ))}

      <group ref={refs.bodyRef}>
        <group position={[0, custom.rideHeight, 0]}>
          {/* Sculpted 4x4 Body */}
          <mesh geometry={geoms.body} castShadow receiveShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>

          {/* Heavy Skid Plate & Bullbar */}
          <mesh position={[0, 0.48, -1.86]} rotation={[-0.45, 0, 0]} castShadow>
            <boxGeometry args={[1.28, 0.12, 0.48]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} envMap={envMap} />
          </mesh>
          {custom.aero.splitter && (
            <mesh position={[0, 0.56 - dmg.front * 0.03, -1.94]} castShadow>
              <boxGeometry args={[1.48, 0.08, 0.16]} />
              <meshStandardMaterial map={carbonTex} color="#171b22" roughness={0.4} />
            </mesh>
          )}

          {/* Rugged Fender Flares */}
          {[-0.92, 0.92].map((fx, i) => (
            <React.Fragment key={i}>
              <mesh position={[fx, wheelR + 0.08, frontZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.50, 0.50, custom.aero.bodyKit ? 0.22 : 0.14, 18, 1, false, 0, Math.PI]} />
                <meshStandardMaterial color="#111827" roughness={0.82} />
              </mesh>
              <mesh position={[fx, wheelR + 0.08, rearZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.50, 0.50, custom.aero.bodyKit ? 0.22 : 0.14, 18, 1, false, 0, Math.PI]} />
                <meshStandardMaterial color="#111827" roughness={0.82} />
              </mesh>
            </React.Fragment>
          ))}

          {/* Rock Slider Side Steps */}
          {custom.aero.skirts &&
            [-0.93, 0.93].map((sx, idx) => (
              <mesh key={idx} position={[sx, 0.48, 0]} castShadow>
                <boxGeometry args={[0.14, 0.07, 1.54]} />
                <meshStandardMaterial color="#1f2937" metalness={0.65} roughness={0.35} />
              </mesh>
            ))}

          {/* Cabin Pillars, Curved Roof, Glass & Interior */}
          <mesh geometry={geoms.roof} castShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.windshield}>
            <meshPhysicalMaterial {...glassWind} />
          </mesh>
          <mesh geometry={geoms.rearGlass}>
            <meshPhysicalMaterial {...glassRear} />
          </mesh>
          {/* Side Windows, Rugged Side Mirrors & Door Handles */}
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.78, 1.39, 0.1]} rotation={[0, 0, side * 0.14]}>
                <boxGeometry args={[0.025, 0.42, 1.38]} />
                <meshPhysicalMaterial {...glassRear} />
              </mesh>
              <mesh position={[side * 0.88, 1.24, -0.52]} castShadow>
                <boxGeometry args={[0.16, 0.12, 0.08]} />
                <meshStandardMaterial color="#161b24" roughness={0.5} metalness={0.4} />
              </mesh>
              <mesh position={[side * 0.91, 1.02, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
                <capsuleGeometry args={[0.016, 0.14, 4, 8]} />
                <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.4} />
              </mesh>
            </group>
          ))}
          {/* A & C Pillars */}
          {[-0.76, 0.76].map((px, idx) => (
            <React.Fragment key={idx}>
              <mesh position={[px, 1.41, -0.68]} rotation={[0.68, 0, px < 0 ? -0.12 : 0.12]} castShadow>
                <boxGeometry args={[0.07, 0.56, 0.08]} />
                <meshPhysicalMaterial {...paintProps} />
              </mesh>
              <mesh position={[px, 1.42, 0.95]} rotation={[-0.64, 0, px < 0 ? -0.12 : 0.12]} castShadow>
                <boxGeometry args={[0.08, 0.58, 0.14]} />
                <meshPhysicalMaterial {...paintProps} />
              </mesh>
            </React.Fragment>
          ))}

          {/* Visible 4x4 Interior */}
          <group>
            <mesh position={[0, 0.66, 0.05]}>
              <boxGeometry args={[1.34, 0.05, 1.4]} />
              <meshStandardMaterial color="#111318" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.06, -0.62]}>
              <boxGeometry args={[1.36, 0.24, 0.34]} />
              <meshStandardMaterial color="#181b22" roughness={0.75} />
            </mesh>
            <group position={[-0.36, 1.12, -0.36]} rotation={[-0.32, 0, 0]}>
              <group ref={refs.interiorSteerRef}>
                <mesh>
                  <torusGeometry args={[0.14, 0.02, 10, 22]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.6} />
                </mesh>
              </group>
            </group>
            {[-0.36, 0.36].map((sx, idx) => (
              <group key={idx} position={[sx, 0.74, 0.06]}>
                <mesh position={[0, 0.28, 0.16]} rotation={[-0.18, 0, 0]}>
                  <boxGeometry args={[0.42, 0.52, 0.12]} />
                  <meshStandardMaterial color="#272c36" roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.58, 0.20]}>
                  <boxGeometry args={[0.22, 0.16, 0.1]} />
                  <meshStandardMaterial color="#111318" roughness={0.75} />
                </mesh>
              </group>
            ))}
          </group>

          {/* Roof Rally Light Bar */}
          <mesh position={[0, 1.74, -0.46]} castShadow>
            <boxGeometry args={[1.22, 0.09, 0.16]} />
            <meshStandardMaterial color="#111827" metalness={0.75} />
          </mesh>
          <mesh position={[0, 1.74, -0.55]}>
            <boxGeometry args={[1.12, 0.065, 0.03]} />
            <meshStandardMaterial color="#ffffff" emissive="#fef9c3" emissiveIntensity={dmg.front > 0.65 ? 0.2 : 2.6} />
          </mesh>

          {/* Front Grille & Headlights */}
          <mesh position={[0, 0.92, -1.91]}>
            <boxGeometry args={[1.04, 0.26, 0.06]} />
            <meshStandardMaterial map={grilleTex} color="#11151d" roughness={0.6} />
          </mesh>
          {[-0.64, 0.64].map((hx, idx) => {
            const broken = idx === 0 ? dmg.front > 0.45 : dmg.front > 0.72;
            return (
              <mesh key={idx} position={[hx, 0.94, -1.89]}>
                <boxGeometry args={[0.28, 0.14, 0.06]} />
                <meshStandardMaterial
                  color={broken ? '#334155' : '#ffffff'}
                  emissive="#fef08a"
                  emissiveIntensity={broken ? 0 : 2.6}
                />
              </mesh>
            );
          })}

          {/* Spare Tire + Taillights + Exhaust + Optional Spoiler */}
          <mesh position={[0, 1.04, 1.92]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.36, 0.36, 0.24, 18]} />
            <meshStandardMaterial color="#181b22" roughness={0.85} />
          </mesh>
          {custom.aero.spoiler && (
            <mesh position={[0, 1.72 - dmg.rear * 0.03, 0.76]} rotation={[-0.1, 0, dmg.rear * 0.1]} castShadow>
              <boxGeometry args={[1.48, 0.06, 0.28]} />
              <meshStandardMaterial map={carbonTex} color="#171b22" roughness={0.4} />
            </mesh>
          )}
          {[-0.68, 0.68].map((tx, idx) => (
            <group key={idx} position={[tx, 0.96, 1.87]}>
              <mesh>
                <boxGeometry args={[0.26, 0.18, 0.06]} />
                <meshStandardMaterial
                  ref={idx === 0 ? refs.brakeMatRef : refs.brakePodRMatRef}
                  color="#ef4444"
                  emissive="#ef4444"
                  emissiveIntensity={0.75}
                />
              </mesh>
              <mesh position={[0, -0.11, 0]}>
                <boxGeometry args={[0.14, 0.04, 0.06]} />
                <meshStandardMaterial
                  ref={idx === 0 ? refs.leftSignalMatRef : refs.rightSignalMatRef}
                  color="#f59e0b"
                  emissive="#f59e0b"
                  emissiveIntensity={0.2}
                />
              </mesh>
            </group>
          ))}
          {[-0.45, 0.45].map((ex, idx) => (
            <group key={idx} position={[ex, 0.52, 1.84]}>
              <mesh geometry={geoms.exhaust} castShadow>
                <meshStandardMaterial color={custom.exhaust === 'titanium' ? '#93c5fd' : '#cbd5e1'} metalness={0.9} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0, 0.15]}>
                <sphereGeometry args={[0.04, 8, 8]} />
                <meshStandardMaterial ref={idx === 0 ? refs.boostMatRef : undefined} color="#090d14" emissive="#38bdf8" emissiveIntensity={0.1} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
});

// ============================================================================
// 3. VOLT AERO R1 (Sculpted Sportbike Motorcycle + Racing Rider)
// ============================================================================

export const RealisticMotorcycle = React.memo(function RealisticMotorcycle({
  color,
  leanRef,
  forkRef,
  frontWheelRef,
  rearWheelRef,
  bodyRef,
  brakeMatRef,
  boostMatRef,
  custom,
  envMap,
  rootRef,
}: {
  color: string;
  leanRef: React.RefObject<THREE.Group>;
  forkRef: React.RefObject<THREE.Group>;
  frontWheelRef: React.RefObject<THREE.Group>;
  rearWheelRef: React.RefObject<THREE.Group>;
  bodyRef: React.RefObject<THREE.Group>;
  brakeMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  boostMatRef: React.RefObject<THREE.MeshStandardMaterial>;
  custom: VehicleCustomization;
  envMap: THREE.Texture | null;
  rootRef: React.RefObject<THREE.Group>;
}) {
  const {carbonTex, flakeTex, scratchTex, crackTex} = useSharedCarTextures();
  const wheelR = 0.34;
  const dmg = custom.damage;
  const maxDmg = Math.max(dmg.front, dmg.rear, dmg.left, dmg.right);

  const geoms = useMemo(() => {
    // Sculpted fairing & fuel tank loft
    const zStations = [-1.18, -1.04, -0.82, -0.52, -0.22, 0.08, 0.38, 0.72, 1.05];
    const body = buildLoftedHull(
      zStations,
      14,
      (z) => {
        const noseT = smoothstep(-1.18, -0.75, z);
        const tailT = smoothstep(1.05, 0.65, z);
        const env = Math.min(noseT, tailT);
        const halfW = 0.06 + 0.17 * Math.pow(env, 0.55) + Math.exp(-Math.pow((z + 0.24) / 0.25, 2)) * 0.05;
        const yBot = 0.32 + smoothstep(0.2, 1.05, z) * 0.36;
        const yTop =
          0.62 +
          smoothstep(-1.18, -0.55, z) * 0.30 +
          Math.exp(-Math.pow((z + 0.22) / 0.24, 2)) * 0.14 -
          smoothstep(-0.02, 0.45, z) * 0.12 +
          smoothstep(0.55, 1.05, z) * 0.10;
        const yMid = (yBot + yTop) * 0.5;
        const right: Array<[number, number]> = [
          [0, yBot],
          [halfW * 0.72, yBot + 0.03],
          [halfW, yMid],
          [halfW * 0.85, yTop - 0.03],
          [0, yTop],
        ];
        const full: Array<[number, number]> = [];
        for (let j = 0; j < right.length; j++) full.push(right[j]);
        for (let j = right.length - 2; j >= 1; j--) full.push([-right[j][0], right[j][1]]);
        return full;
      },
      -1.18,
      1.05,
    );

    const windscreen = buildCurvedGlass(-0.98, -0.58, 0.86, 1.08, 0.16, 0.14, 0.02, 0.035);
    const pipePts = [
      new THREE.Vector2(0.032, 0),
      new THREE.Vector2(0.048, 0.04),
      new THREE.Vector2(0.054, 0.45),
      new THREE.Vector2(0.042, 0.46),
    ];
    const muffler = new THREE.LatheGeometry(pipePts, 16);
    muffler.rotateX(Math.PI / 2);

    return {body, windscreen, muffler};
  }, []);

  const paintProps = getPaintMaterialProps(color, custom.paintFinish, envMap, maxDmg, scratchTex, flakeTex);
  const screenProps = getGlassMaterialProps(custom.windowTint, envMap, dmg.front > 0.35, crackTex);

  return (
    <group ref={rootRef}>
      <VehicleContactShadow width={1.05} length={2.65} opacity={0.72} />
      <group ref={leanRef}>
        {/* Rear Wheel */}
        <group position={[0, wheelR, 0.88]}>
          <DetailedAlloyWheel
            radius={wheelR}
            width={0.22}
            side="right"
            spinRef={rearWheelRef}
            envMap={envMap}
            wheelDesign={custom.wheelDesign}
            wheelColor={custom.wheelColor}
            brakeLevel={custom.brakes}
            tireLevel={custom.tires}
          />
        </group>

        {/* Front Steering Fork & Wheel */}
        <group ref={forkRef} position={[0, wheelR, -0.88]}>
          <DetailedAlloyWheel
            radius={wheelR}
            width={0.18}
            side="left"
            spinRef={frontWheelRef}
            envMap={envMap}
            wheelDesign={custom.wheelDesign}
            wheelColor={custom.wheelColor}
            brakeLevel={custom.brakes}
            tireLevel={custom.tires}
          />
          {[-0.11, 0.11].map((fx, idx) => (
            <mesh key={idx} position={[fx, 0.36, 0.1]} rotation={[-0.26, 0, 0]} castShadow>
              <cylinderGeometry args={[0.028, 0.028, 0.78, 12]} />
              <meshStandardMaterial color="#d97706" metalness={0.88} roughness={0.18} envMap={envMap} />
            </mesh>
          ))}
          <mesh position={[0, 0.72, 0.2]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.66, 10]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.53, -0.24]}>
            <boxGeometry args={[0.20, 0.07, 0.04]} />
            <meshStandardMaterial
              color={dmg.front > 0.5 ? '#334155' : '#ffffff'}
              emissive="#e0f2fe"
              emissiveIntensity={dmg.front > 0.5 ? 0 : 2.8}
            />
          </mesh>
        </group>

        <group ref={bodyRef} position={[0, custom.rideHeight, 0]}>
          {/* Sculpted Aerodynamic Fairing & Tank */}
          <mesh geometry={geoms.body} castShadow receiveShadow>
            <meshPhysicalMaterial {...paintProps} />
          </mesh>
          <mesh geometry={geoms.windscreen}>
            <meshPhysicalMaterial {...screenProps} />
          </mesh>

          {/* Carbon Aero Winglets */}
          {custom.aero.splitter &&
            [-0.22, 0.22].map((wx, idx) => (
              <mesh key={idx} position={[wx, 0.68, -0.82]} rotation={[0.1, 0, wx < 0 ? 0.25 : -0.25]}>
                <boxGeometry args={[0.16, 0.025, 0.2]} />
                <meshStandardMaterial map={carbonTex} color="#171b22" roughness={0.35} />
              </mesh>
            ))}

          {/* Twin-Spar Frame & Exhaust Muffler */}
          <mesh position={[0, 0.52, -0.05]} castShadow>
            <boxGeometry args={[0.28, 0.28, 0.85]} />
            <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.35} />
          </mesh>
          <group position={[0.16, 0.46, 0.58]} rotation={[-0.18, 0, 0]}>
            <mesh geometry={geoms.muffler} castShadow>
              <meshStandardMaterial
                color={custom.exhaust === 'titanium' ? '#93c5fd' : '#cbd5e1'}
                metalness={0.94}
                roughness={0.16}
                envMap={envMap}
              />
            </mesh>
            <mesh position={[0, 0, 0.46]}>
              <sphereGeometry args={[0.036, 8, 8]} />
              <meshStandardMaterial ref={boostMatRef} color="#090d14" emissive="#38bdf8" emissiveIntensity={0.15} />
            </mesh>
          </group>

          {/* Tail Brake Light */}
          <mesh position={[0, 0.84, 1.03]}>
            <boxGeometry args={[0.18, 0.05, 0.04]} />
            <meshStandardMaterial ref={brakeMatRef} color="#ef4444" emissive="#ef4444" emissiveIntensity={0.8} />
          </mesh>

          {/* Racing Rider */}
          <group position={[0, 0.82, 0.22]}>
            <mesh position={[0, 0.28, -0.14]} rotation={[-0.72, 0, 0]} castShadow>
              <capsuleGeometry args={[0.15, 0.34, 8, 14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.31, -0.14]} rotation={[-0.72, 0, 0]} castShadow>
              <capsuleGeometry args={[0.145, 0.22, 6, 12]} />
              <meshPhysicalMaterial {...paintProps} />
            </mesh>
            <mesh position={[0, 0.56, -0.36]} castShadow>
              <sphereGeometry args={[0.15, 18, 18]} />
              <meshPhysicalMaterial color="#f8fafc" metalness={0.5} roughness={0.15} clearcoat={1} envMap={envMap} />
            </mesh>
            <mesh position={[0, 0.56, -0.46]}>
              <sphereGeometry args={[0.11, 14, 14]} />
              <meshStandardMaterial color="#020617" metalness={0.95} roughness={0.05} envMap={envMap} />
            </mesh>
            {[-0.17, 0.17].map((lx, idx) => (
              <mesh key={idx} position={[lx, -0.12, 0.02]} rotation={[0.55, 0, lx < 0 ? 0.1 : -0.1]} castShadow>
                <capsuleGeometry args={[0.072, 0.34, 6, 10]} />
                <meshStandardMaterial color="#0f172a" roughness={0.68} />
              </mesh>
            ))}
            {[-0.22, 0.22].map((ax, idx) => (
              <mesh key={idx} position={[ax, 0.25, -0.36]} rotation={[1.1, 0, ax < 0 ? -0.25 : 0.25]} castShadow>
                <capsuleGeometry args={[0.052, 0.34, 6, 10]} />
                <meshStandardMaterial color="#334155" roughness={0.55} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
});
