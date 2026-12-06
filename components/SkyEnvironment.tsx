import {useFrame, useThree} from '@react-three/fiber';
import {CuboidCollider, type RapierRigidBody, RigidBody} from '@react-three/rapier';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  CheckpointData,
  GraphicsQuality,
  LevelDefinition,
  ObstacleData,
  TrackSegment,
  WorldTheme,
} from '../types';
import {createSeededRandom, isBodyAlive, toQuat, toVec3} from '../utils';

const _dummy = new THREE.Object3D();
const _tmpVec = new THREE.Vector3();
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _camQuat = new THREE.Quaternion();

function createProceduralTexture(
  generator: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 512,
  height = 512,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  generator(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Generates a soft, natural volumetric-style cumulus cloud puff texture with sunlit top & shaded base. */
function createCloudPuffTexture(
  sunColor: string,
  cloudTint: string,
  shadowTint: string,
  seed: number,
): THREE.CanvasTexture {
  const rng = createSeededRandom(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cTop = new THREE.Color(cloudTint).lerp(new THREE.Color(sunColor), 0.18);
  const cMid = new THREE.Color(cloudTint);
  const cBot = new THREE.Color(shadowTint);

  // Layer 22 soft feathered organic puffs with top-to-bottom atmospheric shading
  const lobes: Array<{x: number; y: number; r: number; shade: number}> = [
    {x: 128, y: 128, r: 68, shade: 0.45},
    {x: 84, y: 136, r: 54, shade: 0.25},
    {x: 174, y: 138, r: 52, shade: 0.28},
    {x: 106, y: 104, r: 54, shade: 0.78},
    {x: 152, y: 106, r: 50, shade: 0.75},
    {x: 128, y: 88, r: 44, shade: 0.92},
  ];
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const d = 16 + rng() * 54;
    const x = 128 + Math.cos(a) * d * 1.15;
    const y = 132 + Math.sin(a) * d * 0.62;
    const r = 24 + rng() * 34;
    const shade = THREE.MathUtils.clamp(1 - (y - 72) / 115, 0.08, 0.96);
    lobes.push({x, y, r, shade});
  }

  for (const lobe of lobes) {
    const col = new THREE.Color();
    if (lobe.shade > 0.55) {
      col.copy(cMid).lerp(cTop, (lobe.shade - 0.55) / 0.45);
    } else {
      col.copy(cBot).lerp(cMid, lobe.shade / 0.55);
    }
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);

    const grad = ctx.createRadialGradient(
      lobe.x,
      lobe.y - lobe.r * 0.14,
      lobe.r * 0.06,
      lobe.x,
      lobe.y,
      lobe.r,
    );
    grad.addColorStop(0.0, `rgba(${r},${g},${b},0.46)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},0.26)`);
    grad.addColorStop(0.8, `rgba(${r},${g},${b},0.08)`);
    grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lobe.x, lobe.y, lobe.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Builds a continuous sculpted alpine mountain range ring with ridged jagged peaks & snow slopes. */
function buildMountainRangeRing(
  innerR: number,
  outerR: number,
  segments: number,
  baseY: number,
  maxHeight: number,
  seed: number,
): THREE.BufferGeometry {
  const rng = createSeededRandom(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const phases = Array.from({length: 6}, () => rng() * Math.PI * 2);
  const freqs = [3, 7, 13, 21, 31, 47];
  const amps = [0.42, 0.28, 0.18, 0.11, 0.06, 0.035];

  const ridgeH = (angle: number) => {
    let h = 0.25;
    for (let k = 0; k < freqs.length; k++) {
      const s = Math.sin(angle * freqs[k] + phases[k]);
      // Ridged noise (1 - |sin|) for authentic alpine crests
      h += (1 - Math.abs(s)) * amps[k];
    }
    return THREE.MathUtils.clamp(h, 0.12, 1.0);
  };

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const ang = u * Math.PI * 2;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const hNorm = ridgeH(ang);
    const peakH = baseY + hNorm * maxHeight;

    // 3 rings: inner foot -> alpine ridge crest -> outer drop
    const rMid = (innerR + outerR) * 0.5 + (rng() - 0.5) * 14;
    positions.push(cos * innerR, baseY - 22, sin * innerR);
    positions.push(cos * rMid, peakH, sin * rMid);
    positions.push(cos * outerR, baseY - 35, sin * outerR);

    // Vertex color encoding: valley haze -> rock -> sunlit snow cap
    const snow = smoothstep(0.68, 0.92, hNorm);
    // Foot
    colors.push(0.55, 0.62, 0.72);
    // Crest
    colors.push(
      THREE.MathUtils.lerp(0.46, 0.93, snow),
      THREE.MathUtils.lerp(0.52, 0.95, snow),
      THREE.MathUtils.lerp(0.62, 0.98, snow),
    );
    // Outer base
    colors.push(0.48, 0.55, 0.66);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    // Inner face (facing track)
    indices.push(a, a + 1, b);
    indices.push(b, a + 1, b + 1);
    // Outer face
    indices.push(a + 1, a + 2, b + 1);
    indices.push(b + 1, a + 2, b + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface MovingPlatformRuntime {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

export interface ObstacleRuntime {
  pos: THREE.Vector3;
  radius: number;
}

/** Atmospheric sky dome with Rayleigh/Mie sun scattering, layered volumetric-style clouds, alpine mountain ranges, and distant sky-tower architecture. */
export const SkyScape = React.memo(function SkyScape({
  theme,
  centerPos,
  graphicsQuality = 'high',
}: {
  theme: WorldTheme;
  centerPos: [number, number, number];
  graphicsQuality?: GraphicsQuality;
}) {
  const {camera} = useThree();
  const skyRef = useRef<THREE.Mesh>(null);
  const cloudLowRef = useRef<THREE.InstancedMesh>(null);
  const cloudHighRef = useRef<THREE.InstancedMesh>(null);
  const spireMeshRef = useRef<THREE.InstancedMesh>(null);

  // Atmospheric Sky Dome Texture with zenith gradient, cirrus wisps & warm solar scattering
  const skyTexture = useMemo(() => {
    const tex = createProceduralTexture(
      (ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0.0, theme.skyTop);
        grad.addColorStop(0.36, theme.skyHorizon);
        grad.addColorStop(0.52, theme.skyBottom);
        grad.addColorStop(0.68, theme.fogColor);
        grad.addColorStop(1.0, theme.fogColor);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Soft upper-atmosphere cirrus wisps
        const rng = createSeededRandom(theme.id * 409 + 17);
        for (let i = 0; i < 48; i++) {
          const cx = rng() * w;
          const cy = h * (0.12 + rng() * 0.28);
          const rx = 28 + rng() * 95;
          const ry = 3 + rng() * 9;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(rx, ry);
          const cg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
          cg.addColorStop(0, 'rgba(255,255,255,0.22)');
          cg.addColorStop(0.6, 'rgba(255,255,255,0.08)');
          cg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      },
      512,
      256,
    );
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [theme]);

  const sunHaloTexture = useMemo(() => {
    const tex = createProceduralTexture(
      (ctx, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.5);
        g.addColorStop(0.0, '#ffffff');
        g.addColorStop(0.14, theme.sunColor);
        g.addColorStop(0.42, `${theme.sunColor}55`);
        g.addColorStop(1.0, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      256,
      256,
    );
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }, [theme.sunColor]);

  // Soft volumetric-style cumulus cloud textures (two distinct shapes)
  const cloudTexLow = useMemo(() => {
    const shadow = new THREE.Color(theme.mountainColor)
      .lerp(new THREE.Color(theme.fogColor), 0.35)
      .getStyle();
    return createCloudPuffTexture(
      theme.sunColor,
      theme.cloudTint,
      shadow,
      theme.id * 113 + 9,
    );
  }, [theme]);

  const cloudTexHigh = useMemo(() => {
    const shadow = new THREE.Color(theme.skyHorizon)
      .lerp(new THREE.Color(theme.cloudTint), 0.45)
      .getStyle();
    return createCloudPuffTexture(
      theme.sunColor,
      theme.cloudTint,
      shadow,
      theme.id * 271 + 31,
    );
  }, [theme]);

  // Continuous layered alpine mountain ranges (near ridge + distant high snow peaks)
  const {nearMountains, farMountains} = useMemo(() => {
    const near = buildMountainRangeRing(
      275,
      365,
      96,
      -82,
      98,
      theme.id * 503 + 11,
    );
    const far = buildMountainRangeRing(
      395,
      515,
      110,
      -96,
      175,
      theme.id * 977 + 23,
    );
    return {nearMountains: near, farMountains: far};
  }, [theme.id]);

  // Precompute layered cloud banks (billowing deck below + scattered mid-sky cumulus)
  const {lowClouds, highClouds} = useMemo(() => {
    const rng = createSeededRandom(theme.id * 9173 + 42);
    const lowCount =
      graphicsQuality === 'low' ? 42 : graphicsQuality === 'medium' ? 76 : 116;
    const highCount =
      graphicsQuality === 'low' ? 18 : graphicsQuality === 'medium' ? 32 : 48;

    const low: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      speed: number;
    }> = [];
    for (let i = 0; i < lowCount; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = 28 + Math.pow(rng(), 0.72) * 340;
      const sx = 58 + rng() * 92;
      const sy = sx * (0.42 + rng() * 0.2);
      low.push({
        x: centerPos[0] + Math.cos(ang) * dist,
        y: -24 - rng() * 34,
        z: centerPos[2] + Math.sin(ang) * dist,
        sx,
        sy,
        speed: 0.65 + rng() * 0.95,
      });
    }

    const high: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      speed: number;
    }> = [];
    for (let i = 0; i < highCount; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = 120 + rng() * 310;
      const sx = 75 + rng() * 115;
      const sy = sx * (0.36 + rng() * 0.16);
      high.push({
        x: centerPos[0] + Math.cos(ang) * dist,
        y: 36 + rng() * 68,
        z: centerPos[2] + Math.sin(ang) * dist,
        sx,
        sy,
        speed: 1.05 + rng() * 1.15,
      });
    }

    return {lowClouds: low, highClouds: high};
  }, [theme.id, centerPos, graphicsQuality]);

  // Distant monumental skyway architectural spires rising through the cloud sea
  const spireCount = graphicsQuality === 'low' ? 10 : 18;
  useEffect(() => {
    const mesh = spireMeshRef.current;
    if (!mesh) return;
    const rng = createSeededRandom(theme.id * 719 + 5);
    for (let i = 0; i < spireCount; i++) {
      const ang = (i / spireCount) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const r = 135 + rng() * 140;
      const h = 70 + rng() * 85;
      const w = 3.2 + rng() * 3.8;
      _dummy.position.set(
        centerPos[0] + Math.cos(ang) * r,
        -68 + h * 0.45,
        centerPos[2] + Math.sin(ang) * r,
      );
      _dummy.rotation.set(0, rng() * Math.PI, 0);
      _dummy.scale.set(w, h, w);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [theme.id, centerPos, spireCount]);

  // Smooth billboarded cloud drift & camera-centered sky dome
  useFrame((state) => {
    if (skyRef.current) {
      skyRef.current.position.copy(camera.position);
    }

    _camQuat.copy(camera.quaternion);
    const t = state.clock.elapsedTime;

    const lowMesh = cloudLowRef.current;
    if (lowMesh) {
      for (let i = 0; i < lowClouds.length; i++) {
        const c = lowClouds[i];
        const driftX =
          ((c.x + t * c.speed - centerPos[0] + 380) % 760) - 380 + centerPos[0];
        _dummy.position.set(driftX, c.y, c.z);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.set(c.sx, c.sy, 1);
        _dummy.updateMatrix();
        lowMesh.setMatrixAt(i, _dummy.matrix);
      }
      lowMesh.instanceMatrix.needsUpdate = true;
    }

    const highMesh = cloudHighRef.current;
    if (highMesh) {
      for (let i = 0; i < highClouds.length; i++) {
        const c = highClouds[i];
        const driftX =
          ((c.x + t * c.speed - centerPos[0] + 420) % 840) - 420 + centerPos[0];
        _dummy.position.set(driftX, c.y, c.z);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.set(c.sx, c.sy, 1);
        _dummy.updateMatrix();
        highMesh.setMatrixAt(i, _dummy.matrix);
      }
      highMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const sunPos: [number, number, number] = [
    centerPos[0] + theme.sunPosition[0] * 4.4,
    theme.sunPosition[1] * 3.0,
    centerPos[2] + theme.sunPosition[2] * 4.4,
  ];

  return (
    <group>
      {/* Atmospheric Sky Dome */}
      <mesh ref={skyRef} frustumCulled={false}>
        <sphereGeometry args={[760, 32, 22]} />
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {/* Soft Mie-Scattered Solar Corona */}
      <sprite position={sunPos} scale={[165, 165, 1]}>
        <spriteMaterial
          map={sunHaloTexture}
          transparent
          opacity={0.92}
          fog={false}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>

      {/* Sculpted Continuous Alpine Mountain Ranges (Near + Distant Snow Peaks) */}
      <mesh
        geometry={nearMountains}
        position={[centerPos[0], 0, centerPos[2]]}
        frustumCulled={false}>
        <meshStandardMaterial
          vertexColors
          color={theme.mountainColor}
          roughness={0.94}
          metalness={0.04}
        />
      </mesh>
      <mesh
        geometry={farMountains}
        position={[centerPos[0], 0, centerPos[2]]}
        frustumCulled={false}>
        <meshStandardMaterial
          vertexColors
          color={theme.mountainColor}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>

      {/* Distant Architectural Skyway Support Spires */}
      <instancedMesh
        ref={spireMeshRef}
        args={[undefined, undefined, spireCount]}
        frustumCulled={false}>
        <cylinderGeometry args={[0.45, 0.85, 1, 8]} />
        <meshStandardMaterial
          color="#334155"
          roughness={0.62}
          metalness={0.55}
        />
      </instancedMesh>

      {/* Volumetric-Style Layered Billowing Cloud Sea (Below & Around Track) */}
      <instancedMesh
        ref={cloudLowRef}
        args={[undefined, undefined, lowClouds.length]}
        frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={cloudTexLow}
          transparent
          opacity={0.86}
          depthWrite={false}
          fog
        />
      </instancedMesh>

      {/* High-Altitude Scattered Cumulus Layer */}
      <instancedMesh
        ref={cloudHighRef}
        args={[undefined, undefined, highClouds.length]}
        frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={cloudTexHigh}
          transparent
          opacity={0.62}
          depthWrite={false}
          fog
        />
      </instancedMesh>

      {/* Soft Horizon Cloud Deck Veil far below */}
      <mesh
        position={[centerPos[0], -64, centerPos[2]]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[680, 40]} />
        <meshBasicMaterial
          color={theme.fogColor}
          transparent
          opacity={0.92}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
});

/** Single moving platform with kinematic Rapier body and shared runtime velocity. */
function MovingPlatformSegment({
  seg,
  bridgeTex,
  accentColor,
  movingMapRef,
  paused,
}: {
  seg: TrackSegment;
  bridgeTex: THREE.CanvasTexture;
  accentColor: string;
  movingMapRef: React.MutableRefObject<Map<string, MovingPlatformRuntime>>;
  paused: boolean;
}) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const simTimeRef = useRef(0);
  const basePos = useMemo(
    () => new THREE.Vector3(seg.position[0], seg.position[1], seg.position[2]),
    [seg.position],
  );
  const axis = useMemo(
    () =>
      new THREE.Vector3(
        seg.movingAxis?.[0] ?? 1,
        seg.movingAxis?.[1] ?? 0,
        seg.movingAxis?.[2] ?? 0,
      ),
    [seg.movingAxis],
  );
  const range = seg.movingRange ?? 4.5;
  const speed = seg.movingSpeed ?? 1.2;
  const phase = seg.movingPhase ?? 0;

  useEffect(() => {
    movingMapRef.current.set(seg.id, {
      pos: basePos.clone(),
      vel: new THREE.Vector3(),
    });
    return () => {
      movingMapRef.current.delete(seg.id);
    };
  }, [seg.id, basePos, movingMapRef]);

  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (!body || !isBodyAlive(body) || paused) return;

    const dt = Math.min(delta, 0.05);
    simTimeRef.current += dt;
    const angle = simTimeRef.current * speed + phase;
    const offset = Math.sin(angle) * range;
    const velMag = Math.cos(angle) * range * speed;

    _tmpVec.copy(basePos).addScaledVector(axis, offset);
    body.setNextKinematicTranslation(toVec3(_tmpVec));

    const entry = movingMapRef.current.get(seg.id);
    if (entry) {
      entry.pos.copy(_tmpVec);
      entry.vel.copy(axis).multiplyScalar(velMag);
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="kinematicPosition"
      position={seg.position}
      quaternion={seg.quaternion}
      name={`moving:${seg.id}`}
      colliders={false}>
      <CuboidCollider
        args={[seg.width / 2, seg.height / 2, seg.length / 2]}
        friction={0}
      />
      <mesh receiveShadow castShadow>
        <boxGeometry args={[seg.width, seg.height, seg.length]} />
        <meshStandardMaterial map={bridgeTex} roughness={0.62} metalness={0.35} />
      </mesh>
      {/* Structural Hover Thruster Underframe */}
      <mesh position={[0, -seg.height * 0.72, 0]}>
        <boxGeometry args={[seg.width * 0.8, 0.42, seg.length * 0.85]} />
        <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[-seg.width / 2 + 0.18, seg.height / 2 + 0.03, 0]}>
        <boxGeometry args={[0.24, 0.05, seg.length - 0.4]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.0}
        />
      </mesh>
      <mesh position={[seg.width / 2 - 0.18, seg.height / 2 + 0.03, 0]}>
        <boxGeometry args={[0.24, 0.05, seg.length - 0.4]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.0}
        />
      </mesh>
    </RigidBody>
  );
}

/** Checkpoints & Finish Archway */
export const TrackGates = React.memo(function TrackGates({
  level,
  activeCheckpoint,
}: {
  level: LevelDefinition;
  activeCheckpoint: number;
}) {
  const checkerTex = useMemo(() => {
    const tex = createProceduralTexture(
      (ctx, w, h) => {
        const cols = 12;
        const rows = 3;
        const cw = w / cols;
        const ch = h / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
            ctx.fillRect(c * cw, r * ch, cw, ch);
          }
        }
      },
      256,
      64,
    );
    return tex;
  }, []);

  return (
    <group>
      {level.checkpoints.map((cp: CheckpointData) => {
        const passed = cp.id <= activeCheckpoint;
        const gateColor = passed ? '#10b981' : '#f59e0b';
        const halfW = cp.width / 2;
        return (
          <group key={cp.id} position={cp.position} quaternion={cp.quaternion}>
            {/* Steel Gantry Truss Columns */}
            <mesh position={[-halfW + 0.3, 2.75, 0]} castShadow>
              <boxGeometry args={[0.5, 5.5, 0.55]} />
              <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.32} />
            </mesh>
            <mesh position={[halfW - 0.3, 2.75, 0]} castShadow>
              <boxGeometry args={[0.5, 5.5, 0.55]} />
              <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.32} />
            </mesh>
            {/* Overhead Timing Gantry */}
            <mesh position={[0, 5.35, 0]} castShadow>
              <boxGeometry args={[cp.width + 0.2, 0.65, 0.72]} />
              <meshStandardMaterial color="#0f172a" metalness={0.68} roughness={0.35} />
            </mesh>
            <mesh position={[0, 5.35, 0]}>
              <boxGeometry args={[cp.width - 1.0, 0.22, 0.76]} />
              <meshStandardMaterial
                color={gateColor}
                emissive={gateColor}
                emissiveIntensity={1.6}
              />
            </mesh>
            <mesh position={[0, 0.035, 0]}>
              <boxGeometry args={[cp.width - 0.5, 0.04, 0.58]} />
              <meshStandardMaterial
                color={gateColor}
                emissive={gateColor}
                emissiveIntensity={1.1}
              />
            </mesh>
          </group>
        );
      })}

      {/* Finish Line Gantry */}
      {!level.isFreeDrive && (
        <group
          position={level.finishPosition}
          quaternion={level.finishQuaternion}>
          <mesh position={[-level.finishWidth / 2 + 0.35, 3.35, 0]} castShadow>
            <boxGeometry args={[0.68, 6.7, 0.68]} />
            <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[level.finishWidth / 2 - 0.35, 3.35, 0]} castShadow>
            <boxGeometry args={[0.68, 6.7, 0.68]} />
            <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 6.1, 0]} castShadow>
            <boxGeometry args={[level.finishWidth + 0.2, 1.35, 0.68]} />
            <meshStandardMaterial map={checkerTex} roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[level.finishWidth - 0.5, 0.05, 1.8]} />
            <meshStandardMaterial map={checkerTex} roughness={0.5} />
          </mesh>
          <mesh position={[-level.finishWidth / 2 + 0.35, 6.95, 0]}>
            <sphereGeometry args={[0.42, 14, 14]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#facc15"
              emissiveIntensity={1.8}
            />
          </mesh>
          <mesh position={[level.finishWidth / 2 - 0.35, 6.95, 0]}>
            <sphereGeometry args={[0.42, 14, 14]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#facc15"
              emissiveIntensity={1.8}
            />
          </mesh>
        </group>
      )}
    </group>
  );
});

/** Dynamic Track Obstacle (Rotating Sweeper Beam or Sliding Barrier Gate). */
function TrackObstacle({
  obs,
  hazardTex,
  obstacleMapRef,
  paused,
}: {
  obs: ObstacleData;
  hazardTex: THREE.CanvasTexture;
  obstacleMapRef: React.MutableRefObject<Map<string, ObstacleRuntime>>;
  paused: boolean;
}) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const simTimeRef = useRef(0);
  const basePos = useMemo(
    () => new THREE.Vector3(obs.position[0], obs.position[1], obs.position[2]),
    [obs.position],
  );
  const baseQuat = useMemo(
    () =>
      new THREE.Quaternion(
        obs.quaternion[0],
        obs.quaternion[1],
        obs.quaternion[2],
        obs.quaternion[3],
      ),
    [obs.quaternion],
  );
  const axis = useMemo(
    () =>
      new THREE.Vector3(
        obs.axis?.[0] ?? 1,
        obs.axis?.[1] ?? 0,
        obs.axis?.[2] ?? 0,
      ),
    [obs.axis],
  );

  useEffect(() => {
    obstacleMapRef.current.set(obs.id, {
      pos: basePos.clone(),
      radius: Math.max(obs.length, obs.width) * 0.65,
    });
    return () => {
      obstacleMapRef.current.delete(obs.id);
    };
  }, [obs.id, obs.length, obs.width, basePos, obstacleMapRef]);

  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (!body || !isBodyAlive(body) || paused) return;

    const dt = Math.min(delta, 0.05);
    simTimeRef.current += dt;
    const t = simTimeRef.current;

    if (obs.kind === 'spinner') {
      const ang = t * obs.speed + obs.phase;
      _tmpQuatA.setFromAxisAngle(_upAxis, ang);
      _tmpQuatB.multiplyQuaternions(baseQuat, _tmpQuatA);
      body.setNextKinematicRotation(toQuat(_tmpQuatB));
    } else {
      const offset = Math.sin(t * obs.speed + obs.phase) * (obs.range ?? 3.0);
      _tmpVec.copy(basePos).addScaledVector(axis, offset);
      body.setNextKinematicTranslation(toVec3(_tmpVec));
      const rt = obstacleMapRef.current.get(obs.id);
      if (rt) rt.pos.copy(_tmpVec);
    }
  });

  if (obs.kind === 'spinner') {
    return (
      <group>
        <mesh
          position={[obs.position[0], obs.position[1] - 0.1, obs.position[2]]}
          castShadow>
          <cylinderGeometry args={[0.45, 0.55, 1.15, 16]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
        </mesh>
        <RigidBody
          ref={bodyRef}
          type="kinematicPosition"
          position={obs.position}
          quaternion={obs.quaternion}
          name={`obstacle:${obs.id}`}
          colliders={false}>
          <CuboidCollider
            args={[obs.length / 2, obs.height / 2, obs.width / 2]}
            friction={0}
            restitution={0.45}
          />
          <mesh castShadow>
            <boxGeometry args={[obs.length, obs.height, obs.width]} />
            <meshStandardMaterial map={hazardTex} roughness={0.45} metalness={0.3} />
          </mesh>
          <mesh position={[-obs.length / 2 + 0.12, 0, 0]}>
            <boxGeometry args={[0.22, obs.height + 0.05, obs.width + 0.06]} />
            <meshStandardMaterial
              color="#ef4444"
              emissive="#ef4444"
              emissiveIntensity={1.4}
            />
          </mesh>
          <mesh position={[obs.length / 2 - 0.12, 0, 0]}>
            <boxGeometry args={[0.22, obs.height + 0.05, obs.width + 0.06]} />
            <meshStandardMaterial
              color="#ef4444"
              emissive="#ef4444"
              emissiveIntensity={1.4}
            />
          </mesh>
        </RigidBody>
      </group>
    );
  }

  return (
    <RigidBody
      ref={bodyRef}
      type="kinematicPosition"
      position={obs.position}
      quaternion={obs.quaternion}
      name={`obstacle:${obs.id}`}
      colliders={false}>
      <CuboidCollider
        args={[obs.length / 2, obs.height / 2, obs.width / 2]}
        friction={0}
        restitution={0.45}
      />
      <mesh castShadow>
        <boxGeometry args={[obs.length, obs.height, obs.width]} />
        <meshStandardMaterial map={hazardTex} roughness={0.45} metalness={0.35} />
      </mesh>
      <mesh position={[0, obs.height / 2 + 0.06, 0]}>
        <boxGeometry args={[obs.length * 0.9, 0.1, obs.width * 0.9]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#facc15"
          emissiveIntensity={1.1}
        />
      </mesh>
    </RigidBody>
  );
}

/** Complete 3D Track Builder with realistic weathered asphalt, specular roughness variation, cable-stayed bridges, structural piers, and Rapier colliders. */
export const TrackCourse = React.memo(function TrackCourse({
  level,
  theme,
  movingMapRef,
  obstacleMapRef,
  paused,
  graphicsQuality = 'high',
}: {
  level: LevelDefinition;
  theme: WorldTheme;
  movingMapRef: React.MutableRefObject<Map<string, MovingPlatformRuntime>>;
  obstacleMapRef: React.MutableRefObject<Map<string, ObstacleRuntime>>;
  paused: boolean;
  graphicsQuality?: GraphicsQuality;
}) {
  const {
    asphaltTex,
    asphaltRoughTex,
    bridgeTex,
    boostTex,
    unevenTex,
    hazardTex,
  } = useMemo(() => {
    const asphalt = createProceduralTexture((ctx, w, h) => {
      ctx.fillStyle = theme.roadTint;
      ctx.fillRect(0, 0, w, h);

      // Fine multi-tone tarmac aggregate grain
      for (let i = 0; i < 16000; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const v = 26 + Math.floor(Math.random() * 34);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        ctx.fillRect(x, y, 2, 2);
      }

      // Realistic darker rubber tire wear tracks along left & right driving lanes
      const drawWearBand = (cx: number, bw: number) => {
        const g = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0);
        g.addColorStop(0, 'rgba(12,14,18,0)');
        g.addColorStop(0.5, 'rgba(12,14,18,0.28)');
        g.addColorStop(1, 'rgba(12,14,18,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - bw, 0, bw * 2, h);
      };
      drawWearBand(w * 0.34, 46);
      drawWearBand(w * 0.66, 46);

      // Subtle weathered expansion tar seams
      ctx.fillStyle = 'rgba(10, 12, 16, 0.35)';
      ctx.fillRect(0, h * 0.25, w, 3);
      ctx.fillRect(0, h * 0.75, w, 3);

      // Crisp motorsport white edge lines & weathered red/white rumble shoulder ticks
      ctx.fillStyle = '#dde4ec';
      ctx.fillRect(20, 0, 10, h);
      ctx.fillRect(w - 30, 0, 10, h);
      for (let y = 0; y < h; y += 64) {
        ctx.fillStyle = (y / 64) % 2 === 0 ? '#b91c1c' : '#e2e8f0';
        ctx.fillRect(4, y, 11, 32);
        ctx.fillRect(w - 15, y, 11, 32);
      }

      // Dashed amber-yellow center divider
      ctx.fillStyle = '#eab308';
      for (let y = 16; y < h; y += 96) {
        ctx.fillRect(w / 2 - 4, y, 8, 48);
      }
    });

    // Matching asphalt roughness map (worn tire tracks slightly smoother for realistic sunlight sheen)
    const asphaltRough = createProceduralTexture((ctx, w, h) => {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const v = 165 + Math.floor(Math.random() * 65);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }
      ctx.fillStyle = 'rgba(125, 125, 125, 0.45)';
      ctx.fillRect(w * 0.27, 0, w * 0.14, h);
      ctx.fillRect(w * 0.59, 0, w * 0.14, h);
    }, 256, 256);

    const bridge = createProceduralTexture((ctx, w, h) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, w, h);
      // Ribbed orthotropic steel bridge deck plates
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.12)';
      ctx.lineWidth = 2;
      for (let x = 48; x < w - 48; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(14, 0, 12, h);
      ctx.fillRect(w - 26, 0, 12, h);
    });

    const boost = createProceduralTexture((ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#22d3ee';
      for (let y = 48; y < h; y += 128) {
        ctx.beginPath();
        ctx.moveTo(w * 0.2, y + 60);
        ctx.lineTo(w * 0.5, y);
        ctx.lineTo(w * 0.8, y + 60);
        ctx.lineTo(w * 0.8, y + 88);
        ctx.lineTo(w * 0.5, y + 28);
        ctx.lineTo(w * 0.2, y + 88);
        ctx.closePath();
        ctx.fill();
      }
    });

    const uneven = createProceduralTexture((ctx, w, h) => {
      ctx.fillStyle = '#282d37';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 44) {
        ctx.fillStyle = (y / 44) % 2 === 0 ? '#3a4250' : '#1f2530';
        ctx.fillRect(24, y, w - 48, 24);
      }
      ctx.fillStyle = '#eab308';
      ctx.fillRect(12, 0, 10, h);
      ctx.fillRect(w - 22, 0, 10, h);
    });

    const hazard = createProceduralTexture(
      (ctx, w, h) => {
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#facc15';
        for (let i = -w; i < w * 2; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 32, 0);
          ctx.lineTo(i + 32 - h * 0.6, h);
          ctx.lineTo(i - h * 0.6, h);
          ctx.closePath();
          ctx.fill();
        }
      },
      256,
      256,
    );

    return {
      asphaltTex: asphalt,
      asphaltRoughTex: asphaltRough,
      bridgeTex: bridge,
      boostTex: boost,
      unevenTex: uneven,
      hazardTex: hazard,
    };
  }, [theme.roadTint]);

  const staticSegments = useMemo(
    () => level.segments.filter((s) => s.style !== 'moving'),
    [level.segments],
  );
  const movingSegments = useMemo(
    () => level.segments.filter((s) => s.style === 'moving'),
    [level.segments],
  );

  const showHeavyScenery = graphicsQuality !== 'low';

  return (
    <group>
      {/* Static Track Segments */}
      {staticSegments.map((seg, segIdx) => {
        const isBridge = seg.style === 'bridge';
        const isUneven = seg.style === 'uneven';
        const isBoost = Boolean(seg.isBoost);
        const isLoop = seg.style === 'loop';
        const tex = isBoost
          ? boostTex
          : isBridge
            ? bridgeTex
            : isUneven
              ? unevenTex
              : asphaltTex;
        const railOffset = seg.width / 2 - 0.14;
        const hasSupportPier =
          showHeavyScenery && !isLoop && segIdx % 4 === 0 && seg.length >= 12;

        return (
          <RigidBody
            key={seg.id}
            type="fixed"
            position={seg.position}
            quaternion={seg.quaternion}
            name={isBoost ? `boost:${seg.id}` : `road:${seg.id}`}
            colliders={false}>
            {/* Driving Deck Collider */}
            <CuboidCollider
              args={[seg.width / 2, seg.height / 2, seg.length / 2]}
              friction={0}
              restitution={0.05}
            />
            {/* Visual Road Slab with Realistic Asphalt Roughness Variation */}
            <mesh receiveShadow castShadow>
              <boxGeometry args={[seg.width, seg.height, seg.length]} />
              <meshStandardMaterial
                map={tex}
                roughnessMap={!isBoost && !isBridge && !isUneven ? asphaltRoughTex : undefined}
                roughness={isBridge ? 0.56 : 0.84}
                metalness={isBridge ? 0.42 : 0.08}
                emissive={isBoost ? '#0284c7' : '#000000'}
                emissiveIntensity={isBoost ? 0.42 : 0}
              />
            </mesh>
            {/* Concrete Side Fascia Trim & Under-deck Steel Box Girder */}
            <mesh position={[0, -seg.height * 0.65, 0]}>
              <boxGeometry args={[seg.width * 0.72, 0.48, seg.length * 0.96]} />
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.48} />
            </mesh>

            {/* Open Edge Curb Accent Strips (exposed sides: zero barrier colliders) */}
            {seg.guardrails && (
              <>
                <mesh position={[-railOffset, seg.height / 2 + 0.02, 0]}>
                  <boxGeometry args={[0.22, 0.04, seg.length]} />
                  <meshStandardMaterial
                    color={theme.accentColor}
                    emissive={theme.accentColor}
                    emissiveIntensity={0.42}
                  />
                </mesh>
                <mesh position={[railOffset, seg.height / 2 + 0.02, 0]}>
                  <boxGeometry args={[0.22, 0.04, seg.length]} />
                  <meshStandardMaterial
                    color={theme.accentColor}
                    emissive={theme.accentColor}
                    emissiveIntensity={0.42}
                  />
                </mesh>
              </>
            )}

            {/* Engineered Support Piers descending into the cloud layer */}
            {hasSupportPier && (
              <mesh position={[0, -16.5, 0]}>
                <boxGeometry args={[seg.width * 0.28, 31, 1.8]} />
                <meshStandardMaterial color="#273244" roughness={0.72} metalness={0.35} />
              </mesh>
            )}

            {/* Cable-Stayed Suspension Bridge Pylons & Steel Tension Cables (outside driving lane) */}
            {isBridge && (
              <>
                <mesh position={[-seg.width / 2 - 0.35, 3.2, 0]} castShadow>
                  <boxGeometry args={[0.32, 7.2, 0.55]} />
                  <meshStandardMaterial color="#475569" metalness={0.72} roughness={0.34} />
                </mesh>
                <mesh position={[seg.width / 2 + 0.35, 3.2, 0]} castShadow>
                  <boxGeometry args={[0.32, 7.2, 0.55]} />
                  <meshStandardMaterial color="#475569" metalness={0.72} roughness={0.34} />
                </mesh>
                {showHeavyScenery && (
                  <>
                    {/* Overhead Cross-Beam */}
                    <mesh position={[0, 6.45, 0]}>
                      <boxGeometry args={[seg.width + 0.9, 0.32, 0.42]} />
                      <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.36} />
                    </mesh>
                    {/* Angled Stay Cables */}
                    {[-1, 1].map((side) => (
                      <React.Fragment key={side}>
                        <mesh
                          position={[side * (seg.width / 2 + 0.32), 3.3, -seg.length * 0.24]}
                          rotation={[0.62, 0, 0]}>
                          <cylinderGeometry args={[0.04, 0.04, 7.4, 6]} />
                          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
                        </mesh>
                        <mesh
                          position={[side * (seg.width / 2 + 0.32), 3.3, seg.length * 0.24]}
                          rotation={[-0.62, 0, 0]}>
                          <cylinderGeometry args={[0.04, 0.04, 7.4, 6]} />
                          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
                        </mesh>
                      </React.Fragment>
                    ))}
                  </>
                )}
              </>
            )}
          </RigidBody>
        );
      })}

      {/* Kinematic Moving Platforms */}
      {movingSegments.map((seg) => (
        <MovingPlatformSegment
          key={seg.id}
          seg={seg}
          bridgeTex={bridgeTex}
          accentColor={theme.accentColor}
          movingMapRef={movingMapRef}
          paused={paused}
        />
      ))}

      {/* Dynamic Rotating & Sliding Obstacles */}
      {level.obstacles.map((obs) => (
        <TrackObstacle
          key={obs.id}
          obs={obs}
          hazardTex={hazardTex}
          obstacleMapRef={obstacleMapRef}
          paused={paused}
        />
      ))}
    </group>
  );
});
