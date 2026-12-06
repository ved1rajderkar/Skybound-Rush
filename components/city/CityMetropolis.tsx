import {useFrame, useThree} from '@react-three/fiber';
import {CuboidCollider, RigidBody} from '@react-three/rapier';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import * as THREE from 'three';
import {
  CityWeatherMode,
  GraphicsQuality,
  LevelDefinition,
} from '../../types';
import {createSeededRandom} from '../../utils';
import {useAutomotiveEnvMap} from '../AutomotiveAssets';
import {
  HarborPortCrane,
  RealisticCityBuilding,
  RealisticPalmTree,
  RealisticStreetTree,
  StreetFurnitureCluster,
} from './CityArchitecture';
import {
  AVENUE_COORDS,
  BLOCK_INNER,
  buildCityChunks,
  buildDistantSkylineRing,
  CITY_ATMOSPHERES,
  CityChunkData,
  ROAD_WIDTH,
} from './cityMapData';
import {useCityPBRTextures} from './cityPBRTextures';
import {RealisticPedestrians} from './CityPedestrians';
import {
  MultiPartCityVehicles,
  type TrafficAgentRuntime,
} from './CityTrafficAndParked';
import {
  type BusRuntimeState,
  CityTransitBuses,
} from './CityTransitBuses';

export type {TrafficAgentRuntime};

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _camQuat = new THREE.Quaternion();

function makeSkyCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Atmospheric Sky Dome, Volumetric-Style Layered Clouds, Multi-Layer Rain Streaks, Road Splash Ripples, Distant Skyline & Ocean. */
function CityAtmosphere({
  weather,
  graphicsQuality,
  playerPosRef,
}: {
  weather: CityWeatherMode;
  graphicsQuality: GraphicsQuality;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const {camera} = useThree();
  const atmo = CITY_ATMOSPHERES[weather];
  const {cloudTex, glassEmissive, rippleTex} = useCityPBRTextures();
  const skyRef = useRef<THREE.Mesh>(null);
  const cloudMeshRef = useRef<THREE.InstancedMesh>(null);
  const rainMeshRef = useRef<THREE.InstancedMesh>(null);
  const rippleMeshRef = useRef<THREE.InstancedMesh>(null);
  const waterMatRef = useRef<any>(null);
  const distantSkylineRef = useRef<THREE.InstancedMesh>(null);

  const distantTowers = useMemo(() => buildDistantSkylineRing(), []);

  useEffect(() => {
    const mesh = distantSkylineRef.current;
    if (!mesh) return;
    for (let i = 0; i < distantTowers.length; i++) {
      const t = distantTowers[i];
      _dummy.position.set(t.x, t.h * 0.5 - 3, t.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(t.w, t.h, t.d);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      _color.set(t.color);
      mesh.setColorAt(i, _color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [distantTowers]);

  const skyTexture = useMemo(() => {
    return makeSkyCanvasTex(512, 256, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, atmo.skyTop);
      grad.addColorStop(0.38, atmo.skyHorizon);
      grad.addColorStop(0.54, atmo.skyBottom);
      grad.addColorStop(1.0, atmo.fogColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (weather === 'night') {
        const rng = createSeededRandom(9921);
        for (let i = 0; i < 320; i++) {
          const sx = rng() * w;
          const sy = rng() * h * 0.44;
          const a = 0.28 + rng() * 0.72;
          ctx.fillStyle = `rgba(240,248,255,${a})`;
          ctx.fillRect(sx, sy, rng() > 0.82 ? 2 : 1.2, rng() > 0.82 ? 2 : 1.2);
        }
      } else if (weather === 'rain' || weather === 'cloudy') {
        const rng = createSeededRandom(5109);
        for (let i = 0; i < 42; i++) {
          const cx = rng() * w;
          const cy = h * (0.08 + rng() * 0.34);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(52 + rng() * 90, 8 + rng() * 14);
          const cg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
          cg.addColorStop(
            0,
            weather === 'rain'
              ? 'rgba(20, 30, 44, 0.45)'
              : 'rgba(220, 230, 242, 0.26)',
          );
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    });
  }, [atmo, weather]);

  const sunHaloTexture = useMemo(() => {
    const tex = makeSkyCanvasTex(256, 256, (ctx, w, h) => {
      const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
      g.addColorStop(0.0, '#ffffff');
      g.addColorStop(0.18, atmo.sunColor);
      g.addColorStop(0.45, `${atmo.sunColor}55`);
      g.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
    tex.wrapS = THREE.ClampToEdgeWrapping;
    return tex;
  }, [atmo.sunColor]);

  const cloudData = useMemo(() => {
    const rng = createSeededRandom(4401);
    const count =
      graphicsQuality === 'low' ? 38 : graphicsQuality === 'medium' ? 66 : 98;
    return Array.from({length: count}, () => {
      const ang = rng() * Math.PI * 2;
      const dist = 120 + rng() * 480;
      const sx = 95 + rng() * 145;
      return {
        x: Math.cos(ang) * dist,
        y: 118 + rng() * 82,
        z: Math.sin(ang) * dist,
        sx,
        sy: sx * (0.36 + rng() * 0.16),
        speed: 1.4 + rng() * 1.4,
      };
    });
  }, [graphicsQuality]);

  const rainCount =
    weather !== 'rain'
      ? 0
      : graphicsQuality === 'low'
        ? 300
        : graphicsQuality === 'medium'
          ? 600
          : 920;

  const rippleCount =
    weather !== 'rain'
      ? 0
      : graphicsQuality === 'low'
        ? 28
        : graphicsQuality === 'medium'
          ? 56
          : 88;

  const rainDrops = useMemo(() => {
    const rng = createSeededRandom(8812);
    return Array.from({length: 920}, () => ({
      ox: (rng() - 0.5) * 66,
      oy: rng() * 34,
      oz: (rng() - 0.5) * 66,
      speed: 32 + rng() * 16,
      len: 1.4 + rng() * 1.1,
    }));
  }, []);

  const ripples = useMemo(() => {
    const rng = createSeededRandom(6617);
    return Array.from({length: 88}, () => ({
      ox: (rng() - 0.5) * 34,
      oz: (rng() - 0.5) * 34,
      life: rng(),
      rate: 1.4 + rng() * 1.3,
    }));
  }, []);

  useFrame((state, delta) => {
    if (skyRef.current) {
      skyRef.current.position.copy(camera.position);
    }

    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    _camQuat.copy(camera.quaternion);

    const cm = cloudMeshRef.current;
    if (cm) {
      for (let i = 0; i < cloudData.length; i++) {
        const c = cloudData[i];
        const dx = ((c.x + t * c.speed + 580) % 1160) - 580;
        _dummy.position.set(dx, c.y, c.z);
        _dummy.quaternion.copy(_camQuat);
        _dummy.scale.set(c.sx, c.sy, 1);
        _dummy.updateMatrix();
        cm.setMatrixAt(i, _dummy.matrix);
      }
      cm.instanceMatrix.needsUpdate = true;
    }

    const rm = rainMeshRef.current;
    if (rm && rainCount > 0) {
      for (let i = 0; i < rainCount; i++) {
        const d = rainDrops[i];
        d.oy -= d.speed * dt;
        d.ox -= 4.2 * dt;
        if (d.oy < -2) {
          d.oy = 32;
          d.ox = ((d.ox + 33) % 66) - 33;
        }
        _dummy.position.set(
          camera.position.x + d.ox,
          Math.max(-2, camera.position.y - 6 + d.oy),
          camera.position.z + d.oz,
        );
        _dummy.rotation.set(0.1, 0, -0.13);
        _dummy.scale.set(0.026, d.len, 0.026);
        _dummy.updateMatrix();
        rm.setMatrixAt(i, _dummy.matrix);
      }
      rm.instanceMatrix.needsUpdate = true;
    }

    const rip = rippleMeshRef.current;
    if (rip && rippleCount > 0) {
      const pp = playerPosRef.current;
      const elevated = pp.y > 5.5;
      for (let i = 0; i < rippleCount; i++) {
        const r = ripples[i];
        r.life += r.rate * dt;
        if (r.life >= 1) {
          r.life = 0;
          r.ox = (Math.random() - 0.5) * 36;
          r.oz = (Math.random() - 0.5) * 36;
        }
        const rx = pp.x + r.ox;
        const rz = pp.z + r.oz;
        // Detect whether splash hits wet road asphalt (y = 0.06) OR raised wet concrete footpath (y = 0.238)
        let splashY = 0.06;
        if (elevated) {
          splashY = 8.56;
        } else {
          const onRoadX = AVENUE_COORDS.some((c) => Math.abs(rx - c) <= 8.2);
          const onRoadZ = AVENUE_COORDS.some((c) => Math.abs(rz - c) <= 8.2);
          const inCityBounds = Math.abs(rx) < 236 && Math.abs(rz) < 236;
          if (!onRoadX && !onRoadZ && inCityBounds) {
            splashY = 0.238;
          }
        }
        const sz = 0.12 + r.life * 0.52;
        _dummy.position.set(rx, splashY, rz);
        _dummy.rotation.set(-Math.PI / 2, 0, 0);
        _dummy.scale.set(sz, sz, 1);
        _dummy.updateMatrix();
        rip.setMatrixAt(i, _dummy.matrix);
      }
      rip.instanceMatrix.needsUpdate = true;
    }

    if (waterMatRef.current) {
      waterMatRef.current.roughness =
        0.14 + Math.sin(t * 1.4) * 0.03 + (weather === 'rain' ? 0.14 : 0);
    }
  });

  return (
    <group>
      <mesh ref={skyRef} frustumCulled={false}>
        <sphereGeometry args={[960, 32, 22]} />
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          fog={false}
          depthWrite={false}
        />
      </mesh>

      {(weather === 'daylight' || weather === 'sunset' || weather === 'night') && (
        <sprite
          position={[
            atmo.sunPosition[0] * 3.1,
            atmo.sunPosition[1] * 2.5,
            atmo.sunPosition[2] * 3.1,
          ]}
          scale={[
            weather === 'sunset' ? 255 : 155,
            weather === 'sunset' ? 255 : 155,
            1,
          ]}>
          <spriteMaterial
            map={sunHaloTexture}
            transparent
            opacity={weather === 'night' ? 0.6 : 0.92}
            fog={false}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      )}

      <instancedMesh
        ref={cloudMeshRef}
        args={[undefined, undefined, cloudData.length]}
        frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={cloudTex}
          color={atmo.cloudTint}
          transparent
          opacity={atmo.cloudOpacity}
          depthWrite={false}
          fog
        />
      </instancedMesh>

      <instancedMesh
        ref={distantSkylineRef}
        args={[undefined, undefined, distantTowers.length]}
        frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          roughness={0.55}
          metalness={0.35}
          emissive="#ffffff"
          emissiveMap={glassEmissive}
          emissiveIntensity={atmo.windowGlow * 0.6}
        />
      </instancedMesh>

      <mesh position={[-420, -1.8, -160]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[380, 960]} />
        <meshStandardMaterial color="#27303c" roughness={0.94} />
      </mesh>
      <mesh position={[0, -1.8, -420]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[960, 360]} />
        <meshStandardMaterial color="#27303c" roughness={0.94} />
      </mesh>

      <mesh position={[0, -3.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2400, 2400]} />
        <meshPhysicalMaterial
          ref={waterMatRef}
          color={atmo.waterColor}
          metalness={0.35}
          roughness={0.16}
          clearcoat={0.95}
          clearcoatRoughness={0.08}
          reflectivity={0.95}
        />
      </mesh>

      {rainCount > 0 && (
        <instancedMesh
          ref={rainMeshRef}
          args={[undefined, undefined, rainCount]}
          frustumCulled={false}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial
            color="#d0deec"
            transparent
            opacity={0.44}
            depthWrite={false}
          />
        </instancedMesh>
      )}

      {rippleCount > 0 && (
        <instancedMesh
          ref={rippleMeshRef}
          args={[undefined, undefined, rippleCount]}
          frustumCulled={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={rippleTex}
            transparent
            opacity={0.46}
            depthWrite={false}
          />
        </instancedMesh>
      )}
    </group>
  );
}

/** Single Modular City Block Chunk (Weather-Reactive Wet Footpaths, Granite Curbs, Multi-Part Architecture, Botanical Foliage & Street Furniture). */
const ModularCityChunk = React.memo(function ModularCityChunk({
  chunk,
  highDetail,
  windowGlow,
  streetLightsOn,
  wetRoads,
  dampPatches,
  weather,
  envMap,
}: {
  chunk: CityChunkData;
  highDetail: boolean;
  windowGlow: number;
  streetLightsOn: boolean;
  wetRoads: boolean;
  dampPatches: number;
  weather: CityWeatherMode;
  envMap: THREE.Texture | null;
}) {
  const {
    sidewalkAlbedo,
    sidewalkBump,
    sidewalkDryRough,
    sidewalkPuddleRough,
  } = useCityPBRTextures();
  const isPark = chunk.district === 'park';
  const isWaterfront = chunk.district === 'waterfront';

  // Physically accurate dark wet concrete footpaths (zero fake rainbow emissive blotches!)
  const wetFactor = wetRoads ? 1.0 : dampPatches;
  const sidewalkColor = isPark
    ? wetRoads
      ? '#213f24'
      : '#336136'
    : isWaterfront
      ? wetRoads
        ? '#5b544b'
        : '#b8a890'
      : chunk.district === 'industrial'
        ? wetRoads
          ? '#323943'
          : '#5c6674'
        : wetRoads
          ? '#464e5a'
          : dampPatches > 0.35
            ? '#7d8694'
            : '#a8b0bc';

  const curbColor = wetRoads ? '#464e59' : '#9ca5b2';

  return (
    <group>
      {!chunk.hasUndergroundEntry && (
        <group position={[chunk.centerX, 0.11, chunk.centerZ]}>
          {/* Pure Physical Dark Wet Concrete Footpaths — only reflect real lights, sky & buildings */}
          <mesh receiveShadow>
            <boxGeometry args={[BLOCK_INNER, 0.22, BLOCK_INNER]} />
            {isPark ? (
              <meshStandardMaterial color={sidewalkColor} roughness={wetRoads ? 0.72 : 0.92} />
            ) : (
              <meshPhysicalMaterial
                map={sidewalkAlbedo}
                bumpMap={sidewalkBump}
                bumpScale={0.045}
                roughnessMap={wetRoads ? sidewalkPuddleRough : sidewalkDryRough}
                roughness={wetRoads ? 0.9 : 0.92}
                metalness={wetRoads ? 0.18 : 0.04}
                clearcoat={wetRoads ? 0.85 : dampPatches * 0.28}
                clearcoatRoughnessMap={wetRoads ? sidewalkPuddleRough : sidewalkDryRough}
                clearcoatRoughness={wetRoads ? 0.78 : 0.68}
                envMap={envMap}
                envMapIntensity={wetRoads ? 1.35 : 0.38 + wetFactor * 0.38}
                color={sidewalkColor}
              />
            )}
          </mesh>
          {/* Wet/Dry Chamfered Granite Curb Perimeter */}
          <mesh position={[0, -0.02, 0]} receiveShadow>
            <boxGeometry args={[BLOCK_INNER + 0.56, 0.18, BLOCK_INNER + 0.56]} />
            <meshPhysicalMaterial
              color={curbColor}
              roughness={wetRoads ? 0.28 : 0.78}
              metalness={wetRoads ? 0.18 : 0.05}
              clearcoat={wetRoads ? 0.82 : dampPatches * 0.25}
              clearcoatRoughness={wetRoads ? 0.18 : 0.55}
              envMap={envMap}
              envMapIntensity={wetRoads ? 1.25 : 0.4}
            />
          </mesh>
        </group>
      )}

      {chunk.hasParkPond && highDetail && (
        <group position={[chunk.centerX, 0.24, chunk.centerZ]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[14.5, 28]} />
            <meshPhysicalMaterial
              color="#0ea5e9"
              roughness={0.08}
              metalness={0.25}
              clearcoat={1}
            />
          </mesh>
          <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[14.3, 15.2, 28]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
          </mesh>
          <mesh position={[0, 1.3, 0]}>
            <cylinderGeometry args={[0.7, 1.4, 2.6, 14]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.6} />
          </mesh>
        </group>
      )}

      {chunk.buildings.map((b) => (
        <RealisticCityBuilding
          key={b.id}
          b={b}
          windowGlow={windowGlow}
          highDetail={highDetail}
        />
      ))}

      {highDetail &&
        !chunk.hasUndergroundEntry &&
        (chunk.district === 'downtown' ||
          chunk.district === 'shopping' ||
          chunk.district === 'apartments') && (
          <StreetFurnitureCluster
            x={chunk.centerX - 6}
            z={chunk.centerZ + BLOCK_INNER * 0.5 - 2.1}
            rotY={0}
            streetLightsOn={streetLightsOn}
          />
        )}

      {highDetail && chunk.district === 'industrial' && (
        <HarborPortCrane
          x={chunk.centerX - 18}
          z={chunk.centerZ + 18}
          rotY={Math.PI * 0.5}
          streetLightsOn={streetLightsOn}
        />
      )}

      {highDetail &&
        chunk.props.map((p, idx) => {
          if (p.kind === 'tree_leaf') {
            return (
              <RealisticStreetTree
                key={idx}
                x={p.x}
                y={p.y}
                z={p.z}
                rotY={p.rotY}
                scale={p.scale}
              />
            );
          }
          if (p.kind === 'tree_palm') {
            return (
              <RealisticPalmTree
                key={idx}
                x={p.x}
                y={p.y}
                z={p.z}
                rotY={p.rotY}
                scale={p.scale}
              />
            );
          }
          if (p.kind === 'planter') {
            return (
              <group key={idx} position={[p.x, p.y, p.z]} scale={p.scale}>
                <mesh position={[0, 0.35, 0]} castShadow>
                  <boxGeometry args={[3.4, 0.7, 1.3]} />
                  <meshStandardMaterial color="#cfd6df" roughness={0.78} />
                </mesh>
                <mesh position={[0, 0.85, 0]}>
                  <boxGeometry args={[3.0, 0.55, 0.95]} />
                  <meshStandardMaterial color={p.color} roughness={0.9} />
                </mesh>
              </group>
            );
          }
          if (p.kind === 'container') {
            return (
              <RigidBody
                key={idx}
                type="fixed"
                position={[p.x, p.y, p.z]}
                colliders={false}>
                <CuboidCollider args={[1.3, 1.35, 3.2]} />
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[2.6, 2.7, 6.4]} />
                  <meshStandardMaterial color={p.color} roughness={0.62} metalness={0.45} />
                </mesh>
              </RigidBody>
            );
          }
          if (p.kind === 'yacht') {
            return (
              <group
                key={idx}
                position={[p.x, p.y, p.z]}
                rotation={[0, p.rotY, 0]}
                scale={p.scale}>
                <mesh castShadow>
                  <boxGeometry args={[4.4, 1.6, 13.5]} />
                  <meshPhysicalMaterial color="#f8fafc" roughness={0.22} clearcoat={0.9} />
                </mesh>
                <mesh position={[0, 1.45, 1.2]} castShadow>
                  <boxGeometry args={[3.2, 1.4, 6.2]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.7} />
                </mesh>
                <mesh position={[0, 2.25, 1.5]}>
                  <boxGeometry args={[2.8, 0.3, 5.0]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.3} />
                </mesh>
              </group>
            );
          }
          return (
            <group key={idx} position={[p.x, p.y, p.z]} rotation={[0, p.rotY, 0]}>
              <mesh position={[0, 0.42, 0]}>
                <boxGeometry args={[2.2, 0.14, 0.65]} />
                <meshStandardMaterial color={p.color} roughness={0.78} />
              </mesh>
              <mesh position={[0, 0.72, -0.28]}>
                <boxGeometry args={[2.2, 0.36, 0.1]} />
                <meshStandardMaterial color={p.color} roughness={0.78} />
              </mesh>
            </group>
          );
        })}
    </group>
  );
});

/** Reflective Cat's-Eye Road Studs along Avenue Dividers. */
function CatsEyeRoadStuds({lit}: {lit: boolean}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const positions = useMemo(() => {
    const pts: Array<[number, number, string]> = [];
    for (const ave of AVENUE_COORDS) {
      for (let d = -224; d <= 224; d += 16) {
        if (AVENUE_COORDS.some((c) => Math.abs(d - c) < 10)) continue;
        pts.push([ave, d, '#facc15']);
        pts.push([d, ave, '#facc15']);
      }
    }
    return pts;
  }, []);

  useEffect(() => {
    const m = meshRef.current;
    if (!m) return;
    for (let i = 0; i < positions.length; i++) {
      const [x, z, col] = positions[i];
      _dummy.position.set(x, 0.055, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(0.18, 0.045, 0.18);
      _dummy.updateMatrix();
      m.setMatrixAt(i, _dummy.matrix);
      _color.set(col);
      m.setColorAt(i, _color);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [positions]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, positions.length]}
      frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color="#facc15"
        emissive="#facc15"
        emissiveIntensity={lit ? 1.85 : 0.2}
        roughness={0.25}
        metalness={0.6}
      />
    </instancedMesh>
  );
}

/**
 * Photorealistic Modular Streamed Open-World Metropolis ("Aurelia Bay")
 */
export const CityMetropolis = React.memo(function CityMetropolis({
  level,
  weather,
  graphicsQuality,
  paused,
  playerPosRef,
  trafficRuntimeRef,
  busRuntimeRef,
}: {
  level: LevelDefinition;
  weather: CityWeatherMode;
  graphicsQuality: GraphicsQuality;
  paused: boolean;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  trafficRuntimeRef: React.MutableRefObject<TrafficAgentRuntime[]>;
  busRuntimeRef: React.MutableRefObject<BusRuntimeState[]>;
}) {
  const atmo = CITY_ATMOSPHERES[weather];
  const envMap = useAutomotiveEnvMap('city', 1, weather);
  const {
    roadAlbedo,
    roadBump,
    roadPuddleRough,
    roadDryRough,
    crosswalkAlbedo,
    crosswalkPuddleRough,
    highwaySignTex,
    ribbedConcreteAlbedo,
    ribbedConcreteBump,
    lampPoolTex,
  } = useCityPBRTextures();

  const allChunks = useMemo(() => buildCityChunks(), []);
  const allParkedCars = useMemo(
    () => allChunks.flatMap((c) => c.parkedCars),
    [allChunks],
  );

  const [highDetailSet, setHighDetailSet] = useState<Set<string>>(() => {
    const init = new Set<string>();
    for (const c of allChunks) {
      if (Math.hypot(c.centerX - -46, c.centerZ - 36) < 225) {
        init.add(c.id);
      }
    }
    return init;
  });

  const lastStreamCheckRef = useRef(0);
  const lastKeyRef = useRef('');

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastStreamCheckRef.current < 0.35) return;
    lastStreamCheckRef.current = t;

    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;
    const radius =
      graphicsQuality === 'low' ? 165 : graphicsQuality === 'medium' ? 215 : 275;
    const nextIds: string[] = [];
    for (const c of allChunks) {
      if (Math.hypot(c.centerX - px, c.centerZ - pz) <= radius) {
        nextIds.push(c.id);
      }
    }
    const key = nextIds.join(',');
    if (key !== lastKeyRef.current) {
      lastKeyRef.current = key;
      setHighDetailSet(new Set(nextIds));
    }
  });

  // Pure Physical Dark Charcoal Wet Asphalt PBR (zero fake rainbow emissive paint!)
  // Wet puddles naturally reflect actual overhead streetlights, sky, building windows & car lights.
  const baseRoadProps = {
    roughnessMap: atmo.wetRoads ? roadPuddleRough : roadDryRough,
    roughness: atmo.wetRoads ? 0.9 : 0.94,
    metalness: atmo.wetRoads ? 0.22 : 0.05,
    clearcoat: atmo.wetRoads ? 0.9 : atmo.dampPatches * 0.3,
    clearcoatRoughnessMap: atmo.wetRoads ? roadPuddleRough : roadDryRough,
    clearcoatRoughness: atmo.wetRoads ? 0.78 : 0.68,
    envMap,
    envMapIntensity: atmo.wetRoads ? 1.45 : 0.45 + atmo.dampPatches * 0.36,
  };

  const avenueRoadProps = {
    ...baseRoadProps,
    color: atmo.wetRoads ? '#9ba4b0' : '#ffffff',
  };

  const crosswalkProps = {
    color: atmo.wetRoads ? '#9ba4b0' : '#ffffff',
    roughnessMap: atmo.wetRoads ? crosswalkPuddleRough : roadDryRough,
    roughness: atmo.wetRoads ? 0.9 : 0.94,
    metalness: atmo.wetRoads ? 0.2 : 0.05,
    clearcoat: atmo.wetRoads ? 0.86 : atmo.dampPatches * 0.28,
    clearcoatRoughnessMap: atmo.wetRoads ? crosswalkPuddleRough : roadDryRough,
    clearcoatRoughness: atmo.wetRoads ? 0.78 : 0.68,
    envMap,
    envMapIntensity: atmo.wetRoads ? 1.38 : 0.44 + atmo.dampPatches * 0.34,
  };

  const allIntersections = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (const ax of AVENUE_COORDS) {
      for (const az of AVENUE_COORDS) {
        pts.push([ax, az]);
      }
    }
    return pts;
  }, []);

  return (
    <group>
      <CityAtmosphere
        weather={weather}
        graphicsQuality={graphicsQuality}
        playerPosRef={playerPosRef}
      />

      {level.segments.map((seg) => {
        const isRamp = seg.style === 'ramp' || seg.style === 'boost';
        const isElevated = seg.position[1] > 4;
        const isUnderground = seg.position[1] < -4;
        return (
          <RigidBody
            key={seg.id}
            type="fixed"
            position={seg.position}
            quaternion={seg.quaternion}
            name={seg.isBoost ? `boost:${seg.id}` : `road:${seg.id}`}
            colliders={false}>
            <CuboidCollider
              args={[seg.width / 2, seg.height / 2, seg.length / 2]}
              friction={0}
              restitution={0.05}
            />
            <mesh receiveShadow>
              <boxGeometry args={[seg.width, seg.height, seg.length]} />
              <meshPhysicalMaterial
                color={
                  isUnderground
                    ? '#282f3a'
                    : isElevated
                      ? atmo.wetRoads
                        ? '#151921'
                        : '#232933'
                      : isRamp
                        ? '#242c38'
                        : atmo.wetRoads
                          ? '#141820'
                          : '#1f252e'
                }
                {...baseRoadProps}
              />
            </mesh>

            {isElevated && (
              <>
                <mesh position={[0, -0.68, 0]}>
                  <boxGeometry args={[seg.width * 0.94, 0.72, seg.length * 0.94]} />
                  <meshStandardMaterial
                    map={ribbedConcreteAlbedo}
                    bumpMap={ribbedConcreteBump}
                    bumpScale={0.06}
                    color="#6b7584"
                    roughness={0.78}
                  />
                </mesh>
                {seg.width > seg.length ? (
                  <>
                    <mesh position={[0, 0.72, -seg.length / 2 + 0.24]}>
                      <boxGeometry args={[seg.width, 0.68, 0.42]} />
                      <meshStandardMaterial map={ribbedConcreteAlbedo} color="#9aa4b2" roughness={0.72} />
                    </mesh>
                    <mesh position={[0, 1.12, -seg.length / 2 + 0.24]}>
                      <boxGeometry args={[seg.width, 0.12, 0.16]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
                    </mesh>
                    <mesh position={[0, 0.72, seg.length / 2 - 0.24]}>
                      <boxGeometry args={[seg.width, 0.68, 0.42]} />
                      <meshStandardMaterial map={ribbedConcreteAlbedo} color="#9aa4b2" roughness={0.72} />
                    </mesh>
                    <mesh position={[0, 1.12, seg.length / 2 - 0.24]}>
                      <boxGeometry args={[seg.width, 0.12, 0.16]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
                    </mesh>
                  </>
                ) : (
                  <>
                    <mesh position={[-seg.width / 2 + 0.24, 0.72, 0]}>
                      <boxGeometry args={[0.42, 0.68, seg.length]} />
                      <meshStandardMaterial map={ribbedConcreteAlbedo} color="#9aa4b2" roughness={0.72} />
                    </mesh>
                    <mesh position={[-seg.width / 2 + 0.24, 1.12, 0]}>
                      <boxGeometry args={[0.16, 0.12, seg.length]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
                    </mesh>
                    <mesh position={[seg.width / 2 - 0.24, 0.72, 0]}>
                      <boxGeometry args={[0.42, 0.68, seg.length]} />
                      <meshStandardMaterial map={ribbedConcreteAlbedo} color="#9aa4b2" roughness={0.72} />
                    </mesh>
                    <mesh position={[seg.width / 2 - 0.24, 1.12, 0]}>
                      <boxGeometry args={[0.16, 0.12, seg.length]} />
                      <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
                    </mesh>
                  </>
                )}
              </>
            )}
          </RigidBody>
        );
      })}

      {AVENUE_COORDS.map((coord, idx) => (
        <React.Fragment key={idx}>
          <mesh position={[coord, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[ROAD_WIDTH, 512]} />
            <meshPhysicalMaterial
              map={roadAlbedo}
              bumpMap={roadBump}
              bumpScale={0.028}
              {...avenueRoadProps}
            />
          </mesh>
          <mesh
            position={[0, 0.035, coord]}
            rotation={[-Math.PI / 2, 0, Math.PI / 2]}
            receiveShadow>
            <planeGeometry args={[ROAD_WIDTH, 512]} />
            <meshPhysicalMaterial
              map={roadAlbedo}
              bumpMap={roadBump}
              bumpScale={0.028}
              {...avenueRoadProps}
            />
          </mesh>
        </React.Fragment>
      ))}

      {/* Glistening Rainwater Gutter Runoff Streams pooling along Curb Edges during Wet/Rain Weather */}
      {atmo.wetRoads &&
        AVENUE_COORDS.map((coord, idx) => (
          <React.Fragment key={`gutter-${idx}`}>
            {[-7.55, 7.55].map((gOff, gi) => (
              <React.Fragment key={gi}>
                <mesh
                  position={[coord + gOff, 0.04, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.72, 512]} />
                  <meshPhysicalMaterial
                    color="#0d141f"
                    roughness={0.05}
                    metalness={0.45}
                    clearcoat={1.0}
                    clearcoatRoughness={0.04}
                    envMap={envMap}
                    envMapIntensity={2.1}
                    transparent
                    opacity={weather === 'rain' ? 0.78 : 0.52}
                  />
                </mesh>
                <mesh
                  position={[0, 0.041, coord + gOff]}
                  rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
                  <planeGeometry args={[0.72, 512]} />
                  <meshPhysicalMaterial
                    color="#0d141f"
                    roughness={0.05}
                    metalness={0.45}
                    clearcoat={1.0}
                    clearcoatRoughness={0.04}
                    envMap={envMap}
                    envMapIntensity={2.1}
                    transparent
                    opacity={weather === 'rain' ? 0.78 : 0.52}
                  />
                </mesh>
              </React.Fragment>
            ))}
          </React.Fragment>
        ))}

      <CatsEyeRoadStuds lit={atmo.streetLightsOn || atmo.wetRoads} />

      {allIntersections.map(([ix, iz], idx) => (
        <mesh
          key={`xw-${idx}`}
          position={[ix, 0.042, iz]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow>
          <planeGeometry args={[ROAD_WIDTH + 0.2, ROAD_WIDTH + 0.2]} />
          <meshPhysicalMaterial map={crosswalkAlbedo} {...crosswalkProps} />
        </mesh>
      ))}

      {[
        {pos: [0, 8.5, -144] as [number, number, number], rotY: 0},
        {pos: [0, 8.5, 144] as [number, number, number], rotY: Math.PI},
        {pos: [-48, 0, -4] as [number, number, number], rotY: 0},
        {pos: [48, 0, 4] as [number, number, number], rotY: Math.PI},
      ].map((g, idx) => (
        <group key={`gantry-${idx}`} position={g.pos} rotation={[0, g.rotY, 0]}>
          <mesh position={[-8.6, 3.6, 0]}>
            <cylinderGeometry args={[0.24, 0.28, 7.2, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.32} />
          </mesh>
          <mesh position={[8.6, 3.6, 0]}>
            <cylinderGeometry args={[0.24, 0.28, 7.2, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.32} />
          </mesh>
          <mesh position={[0, 7.0, 0]}>
            <boxGeometry args={[17.8, 0.36, 0.42]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.32} />
          </mesh>
          <mesh position={[0, 6.4, 0.28]}>
            <boxGeometry args={[11.2, 2.2, 0.16]} />
            <meshStandardMaterial
              map={highwaySignTex}
              emissive="#ffffff"
              emissiveMap={highwaySignTex}
              emissiveIntensity={atmo.streetLightsOn ? 0.6 : 0.12}
            />
          </mesh>
        </group>
      ))}

      {[-144, -48, 48, 144].map((px, i) => (
        <React.Fragment key={i}>
          {[-144, 144].map((pz, j) => (
            <group key={`${i}-${j}`} position={[px, 0, pz]}>
              <mesh position={[0, 3.6, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[1.15, 1.38, 7.2, 8]} />
                <meshStandardMaterial
                  map={ribbedConcreteAlbedo}
                  bumpMap={ribbedConcreteBump}
                  bumpScale={0.05}
                  color="#647080"
                  roughness={0.78}
                />
              </mesh>
              <mesh position={[0, 7.1, 0]}>
                <boxGeometry args={[4.4, 0.9, 13.8]} />
                <meshStandardMaterial map={ribbedConcreteAlbedo} color="#768292" roughness={0.76} />
              </mesh>
              <mesh position={[1.25, 3.6, 0]}>
                <cylinderGeometry args={[0.14, 0.14, 7.0, 8]} />
                <meshStandardMaterial color="#1f2937" metalness={0.7} roughness={0.4} />
              </mesh>
              <mesh position={[0, 6.62, 0]}>
                <boxGeometry args={[3.2, 0.12, 0.45]} />
                <meshStandardMaterial
                  color="#fef3c7"
                  emissive="#fde047"
                  emissiveIntensity={atmo.streetLightsOn ? 3.2 : 0.8}
                />
              </mesh>
              <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[12, 12]} />
                <meshBasicMaterial
                  map={lampPoolTex}
                  transparent
                  opacity={atmo.streetLightsOn ? 0.55 : 0.18}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            </group>
          ))}
        </React.Fragment>
      ))}

      <group position={[0, -5.6, 0]}>
        {[-22, -12, 12, 22].map((cx) =>
          [-26, -8, 8, 26].map((cz) => (
            <RigidBody
              key={`ug-col-${cx}-${cz}`}
              type="fixed"
              position={[cx, 2.5, cz]}
              colliders={false}>
              <CuboidCollider args={[0.7, 2.5, 0.7]} />
              <mesh>
                <boxGeometry args={[1.4, 5.0, 1.4]} />
                <meshStandardMaterial
                  map={ribbedConcreteAlbedo}
                  bumpMap={ribbedConcreteBump}
                  bumpScale={0.05}
                  color="#707b8a"
                  roughness={0.8}
                />
              </mesh>
              <mesh position={[0, -1.6, 0]}>
                <boxGeometry args={[1.46, 0.9, 1.46]} />
                <meshStandardMaterial color="#eab308" roughness={0.68} />
              </mesh>
            </RigidBody>
          )),
        )}
        {[-18, 0, 18].map((lx, idx) => (
          <React.Fragment key={idx}>
            <mesh position={[lx, 4.75, 0]}>
              <boxGeometry args={[0.55, 0.14, 52]} />
              <meshStandardMaterial
                color="#fef9c3"
                emissive="#fef08a"
                emissiveIntensity={2.4}
              />
            </mesh>
            <mesh position={[lx, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[12, 54]} />
              <meshBasicMaterial
                map={lampPoolTex}
                transparent
                opacity={0.35}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </React.Fragment>
        ))}
        {[-33.5, 33.5].map((wx, idx) => (
          <RigidBody key={idx} type="fixed" position={[wx, 2.5, 0]} colliders={false}>
            <CuboidCollider args={[0.5, 2.5, 39]} />
            <mesh>
              <boxGeometry args={[1, 5.2, 78]} />
              <meshStandardMaterial
                map={ribbedConcreteAlbedo}
                bumpMap={ribbedConcreteBump}
                bumpScale={0.08}
                color="#4d5766"
                roughness={0.82}
              />
            </mesh>
          </RigidBody>
        ))}
        <group position={[0, 7.6, -27]}>
          <mesh position={[-8.2, 0, 0]}>
            <boxGeometry args={[0.9, 4.5, 0.9]} />
            <meshStandardMaterial map={ribbedConcreteAlbedo} color="#26303d" metalness={0.5} />
          </mesh>
          <mesh position={[8.2, 0, 0]}>
            <boxGeometry args={[0.9, 4.5, 0.9]} />
            <meshStandardMaterial map={ribbedConcreteAlbedo} color="#26303d" metalness={0.5} />
          </mesh>
          <mesh position={[0, 2.0, 0]}>
            <boxGeometry args={[17.4, 0.92, 0.9]} />
            <meshStandardMaterial
              color="#06b6d4"
              emissive="#22d3ee"
              emissiveIntensity={1.6}
            />
          </mesh>
        </group>
      </group>

      {[-120, 0, 120].map((pz, idx) => (
        <mesh key={`pier-${idx}`} position={[282, -1.6, pz]}>
          <boxGeometry args={[32, 0.45, 7]} />
          <meshStandardMaterial color="#7c5638" roughness={0.88} />
        </mesh>
      ))}

      {allChunks.map((chunk) => (
        <ModularCityChunk
          key={chunk.id}
          chunk={chunk}
          highDetail={highDetailSet.has(chunk.id)}
          windowGlow={atmo.windowGlow}
          streetLightsOn={atmo.streetLightsOn}
          wetRoads={atmo.wetRoads}
          dampPatches={atmo.dampPatches}
          weather={weather}
          envMap={envMap}
        />
      ))}

      <CityTransitBuses
        weather={weather}
        graphicsQuality={graphicsQuality}
        paused={paused}
        playerPosRef={playerPosRef}
        busRuntimeRef={busRuntimeRef}
      />

      <MultiPartCityVehicles
        weather={weather}
        graphicsQuality={graphicsQuality}
        paused={paused}
        parkedList={allParkedCars}
        playerPosRef={playerPosRef}
        trafficRuntimeRef={trafficRuntimeRef}
        busRuntimeRef={busRuntimeRef}
      />

      <RealisticPedestrians
        graphicsQuality={graphicsQuality}
        paused={paused}
        playerPosRef={playerPosRef}
      />
    </group>
  );
});
