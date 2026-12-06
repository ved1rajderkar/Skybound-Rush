import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import {
  BallCollider,
  Physics,
  type RapierRigidBody,
  RigidBody,
  useRapier,
} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {useAutomotiveEnvMap} from './components/AutomotiveAssets';
import {
  CityMetropolis,
  type TrafficAgentRuntime,
} from './components/city/CityMetropolis';
import type {BusRuntimeState} from './components/city/CityTransitBuses';
import {
  CITY_ATMOSPHERES,
  getCityDistrictAt,
} from './components/city/cityMapData';
import {ShowroomStage} from './components/ShowroomStage';
import {
  type MovingPlatformRuntime,
  type ObstacleRuntime,
  SkyScape,
  TrackCourse,
  TrackGates,
} from './components/SkyEnvironment';
import {
  createInitialVehicleMotion,
  VehicleVisual,
} from './components/Vehicles';
import {
  computeEffectiveVehicleStats,
  getConfig,
  getDamageSeverity,
  VEHICLES,
  WORLD_THEMES,
} from './constants';
import {InputSnapshot, useInput} from './input';
import {
  CameraMode,
  CityWeatherMode,
  GameplayFeedbackEvent,
  GraphicsQuality,
  HudTelemetry,
  LevelDefinition,
  TrackSegment,
  VehicleCustomization,
  VehicleDamageState,
  VehicleId,
} from './types';
import {gameAudio, GameState, isBodyAlive, toVec3} from './utils';

const DEFAULT_CANVAS_CAMERA = {
  fov: 66,
  near: 0.2,
  far: 1200,
  position: [0, 3.4, 7.8] as [number, number, number],
};

// Pre-allocated scratch math objects (zero allocations in useFrame)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _targetUp = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camRayDir = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _eulerA = new THREE.Euler(0, 0, 0, 'YXZ');
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _sunFocus = new THREE.Vector3();
const _sunForward = new THREE.Vector3();
const _targetColA = new THREE.Color();
const _targetColB = new THREE.Color();
const _targetColC = new THREE.Color();
const _targetColD = new THREE.Color();

const VEHICLE_COLLIDER_RADIUS = 0.62;
const PARTICLE_POOL_SIZE = 96;

export interface ShowcaseOrbitState {
  yaw: number;
  pitch: number;
  distance: number;
  dragging: boolean;
  autoRotate: boolean;
  isGarage: boolean;
}

export interface GameplayFreeLookState {
  dragging: boolean;
  yaw: number;
  pitch: number;
  zoomOffset: number;
  active: boolean;
}

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface CompiledSegmentOBB {
  seg: TrackSegment;
  center: THREE.Vector3;
  invQuat: THREE.Quaternion;
  up: THREE.Vector3;
  halfW: number;
  halfH: number;
  halfL: number;
}

interface SceneProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  level: LevelDefinition;
  vehicleId: VehicleId;
  vehicleColor: string;
  vehicleCustom: VehicleCustomization;
  graphicsQuality: GraphicsQuality;
  cityWeather: CityWeatherMode;
  onCycleCityWeather: () => void;
  isGarageView: boolean;
  isPausedOverlay: boolean;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  telemetryRef: MutableRefObject<HudTelemetry>;
  resetTriggerRef: MutableRefObject<number>;
  camResetTriggerRef: MutableRefObject<number>;
  showcaseOrbitRef: MutableRefObject<ShowcaseOrbitState>;
  freeLookRef: MutableRefObject<GameplayFreeLookState>;
  initialCheckpointIdx: number;
  initialElapsedSec: number;
  onCheckpointHit: (cpIndex: number, elapsedSec: number) => void;
  onLevelFinish: (elapsedSec: number) => void;
  onMissionFailed: (elapsedSec: number) => void;
  onVehicleDamaged: (zone: keyof VehicleDamageState, amount: number) => void;
  onTogglePause: () => void;
  onFeedback: (ev: Omit<GameplayFeedbackEvent, 'id'>) => void;
}

/** Instanced particle pool for drift tire smoke, boost exhaust, and finish confetti. */
function ParticleEmitter({
  particlesRef,
  paused,
}: {
  particlesRef: MutableRefObject<ParticleSlot[]>;
  paused: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = paused ? 0 : Math.min(delta, 0.05);
    const pool = particlesRef.current;

    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) {
        _dummy.position.set(0, -9999, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      if (dt > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.pos.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.max(0, 1 - 2.2 * dt));
      }

      const ratio = Math.max(0, p.life / p.maxLife);
      const s = p.size * (0.4 + ratio * 0.8);
      _dummy.position.copy(p.pos);
      _dummy.scale.set(s, s, s);
      _dummy.rotation.set(p.life * 4, p.life * 3, 0);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      _color.set(p.color);
      mesh.setColorAt(i, _color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, PARTICLE_POOL_SIZE]}
      frustumCulled={false}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshStandardMaterial
        roughness={0.98}
        metalness={0}
        transparent
        opacity={0.34}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

/** Physics-driven vehicle controller with upgrade effects, collision damage, and exposed-edge falling flow. */
const PlayerVehicleRig = React.memo(function PlayerVehicleRig({
  inputRef,
  enabled,
  paused,
  level,
  vehicleId,
  vehicleColor,
  vehicleCustom,
  cityWeather,
  onCycleCityWeather,
  cameraMode,
  onCycleCamera,
  telemetryRef,
  resetTriggerRef,
  camResetTriggerRef,
  freeLookRef,
  movingMapRef,
  obstacleMapRef,
  playerPosRef,
  trafficRuntimeRef,
  busRuntimeRef,
  particlesRef,
  initialCheckpointIdx,
  initialElapsedSec,
  onCheckpointHit,
  onLevelFinish,
  onMissionFailed,
  onVehicleDamaged,
  onTogglePause,
  onFeedback,
}: {
  inputRef: MutableRefObject<InputSnapshot>;
  enabled: boolean;
  paused: boolean;
  level: LevelDefinition;
  vehicleId: VehicleId;
  vehicleColor: string;
  vehicleCustom: VehicleCustomization;
  cityWeather: CityWeatherMode;
  onCycleCityWeather: () => void;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  telemetryRef: MutableRefObject<HudTelemetry>;
  resetTriggerRef: MutableRefObject<number>;
  camResetTriggerRef: MutableRefObject<number>;
  freeLookRef: MutableRefObject<GameplayFreeLookState>;
  movingMapRef: MutableRefObject<Map<string, MovingPlatformRuntime>>;
  obstacleMapRef: MutableRefObject<Map<string, ObstacleRuntime>>;
  playerPosRef: MutableRefObject<THREE.Vector3>;
  trafficRuntimeRef: MutableRefObject<TrafficAgentRuntime[]>;
  busRuntimeRef: MutableRefObject<BusRuntimeState[]>;
  particlesRef: MutableRefObject<ParticleSlot[]>;
  initialCheckpointIdx: number;
  initialElapsedSec: number;
  onCheckpointHit: (cpIndex: number, elapsedSec: number) => void;
  onLevelFinish: (elapsedSec: number) => void;
  onMissionFailed: (elapsedSec: number) => void;
  onVehicleDamaged: (zone: keyof VehicleDamageState, amount: number) => void;
  onTogglePause: () => void;
  onFeedback: (ev: Omit<GameplayFeedbackEvent, 'id'>) => void;
}) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const orientGroupRef = useRef<THREE.Group>(null);
  const spotLeftRef = useRef<THREE.SpotLight>(null);
  const spotRightRef = useRef<THREE.SpotLight>(null);
  const spotLeftTargetRef = useRef<THREE.Object3D>(null);
  const spotRightTargetRef = useRef<THREE.Object3D>(null);
  const rearBrakeLightRef = useRef<THREE.PointLight>(null);
  const {camera} = useThree();
  const {world, rapier} = useRapier();

  // Reset free-look angle cleanly when switching camera modes
  useEffect(() => {
    freeLookRef.current.yaw = 0;
    freeLookRef.current.pitch = 0;
    freeLookRef.current.active = false;
  }, [cameraMode, freeLookRef]);

  // Wire physical Three.js SpotLight targets to forward road projection points
  useEffect(() => {
    if (spotLeftRef.current && spotLeftTargetRef.current) {
      spotLeftRef.current.target = spotLeftTargetRef.current;
    }
    if (spotRightRef.current && spotRightTargetRef.current) {
      spotRightRef.current.target = spotRightTargetRef.current;
    }
  }, [level.isFreeDrive, cityWeather]);

  const baseSpec = VEHICLES[vehicleId];
  const effectiveStats = useMemo(
    () => computeEffectiveVehicleStats(baseSpec, vehicleCustom),
    [baseSpec, vehicleCustom],
  );
  const motionRef = useRef(createInitialVehicleMotion());

  const compiledOBBs = useMemo<CompiledSegmentOBB[]>(() => {
    return level.segments.map((seg) => {
      const q = new THREE.Quaternion(
        seg.quaternion[0],
        seg.quaternion[1],
        seg.quaternion[2],
        seg.quaternion[3],
      );
      return {
        seg,
        center: new THREE.Vector3(seg.position[0], seg.position[1], seg.position[2]),
        invQuat: q.clone().invert(),
        up: new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize(),
        halfW: seg.width * 0.5 + 0.55,
        halfH: seg.height * 0.5 + 1.2,
        halfL: seg.length * 0.5 + 0.55,
      };
    });
  }, [level]);

  // Determine initial spawn (either level start or restored checkpoint)
  const initialSpawn = useMemo(() => {
    if (
      !level.isFreeDrive &&
      initialCheckpointIdx > 0 &&
      initialCheckpointIdx <= level.checkpoints.length
    ) {
      const cp = level.checkpoints[initialCheckpointIdx - 1];
      return {
        pos: [
          cp.position[0],
          cp.position[1] + VEHICLE_COLLIDER_RADIUS + 0.5,
          cp.position[2],
        ] as [number, number, number],
        quat: cp.quaternion,
      };
    }
    return {
      pos: [
        level.spawnPosition[0],
        level.spawnPosition[1] + VEHICLE_COLLIDER_RADIUS + 0.25,
        level.spawnPosition[2],
      ] as [number, number, number],
      quat: level.spawnQuaternion,
    };
  }, [level, initialCheckpointIdx]);

  const simRef = useRef({
    quat: new THREE.Quaternion(
      initialSpawn.quat[0],
      initialSpawn.quat[1],
      initialSpawn.quat[2],
      initialSpawn.quat[3],
    ),
    pos: new THREE.Vector3(
      initialSpawn.pos[0],
      initialSpawn.pos[1],
      initialSpawn.pos[2],
    ),
    respawnPos: new THREE.Vector3(
      initialSpawn.pos[0],
      initialSpawn.pos[1],
      initialSpawn.pos[2],
    ),
    respawnQuat: new THREE.Quaternion(
      initialSpawn.quat[0],
      initialSpawn.quat[1],
      initialSpawn.quat[2],
      initialSpawn.quat[3],
    ),
    elapsed: initialElapsedSec,
    nextCheckpointIdx: initialCheckpointIdx,
    finished: false,
    failed: false,
    falling: false,
    fallTimer: 0,
    lastSafeY: initialSpawn.pos[1],
    grounded: true,
    wasGrounded: true,
    airTime: 0,
    boostTimer: 0,
    suspVel: 0,
    suspDisp: 0,
    steerSmooth: 0,
    steerVisual: 0,
    wheelSpin: 0,
    lastGear: 1,
    shiftCutTimer: 0,
    rpmNorm: 0.2,
    prevVFwd: 0,
    longitudinalG: 0,
    lateralG: 0,
    camAccelLag: 0,
    lastResetCounter: resetTriggerRef.current,
    lastCamResetCounter: camResetTriggerRef.current,
    prevResetKey: false,
    prevCameraKey: false,
    prevWeatherKey: false,
    prevPadStart: false,
    prevPadReset: false,
    prevVel: new THREE.Vector3(),
    prevSpeed: 0,
    shakeTimer: 0,
    shakeAmplitude: 0.14,
    landingDip: 0,
    particleCooldown: 0,
    exhaustPuffCooldown: 0,
    engineSmokeCooldown: 0,
    boostChimeCooldown: 0,
    nearMissCooldown: 0,
    damageCooldown: 0,
    lastNearMissObsId: '',
    snapCamera: true,
  });

  useEffect(() => {
    const s = simRef.current;
    s.quat.set(
      initialSpawn.quat[0],
      initialSpawn.quat[1],
      initialSpawn.quat[2],
      initialSpawn.quat[3],
    );
    s.pos.set(initialSpawn.pos[0], initialSpawn.pos[1], initialSpawn.pos[2]);
    s.respawnPos.copy(s.pos);
    s.respawnQuat.copy(s.quat);
    s.elapsed = initialElapsedSec;
    s.nextCheckpointIdx = initialCheckpointIdx;
    s.finished = false;
    s.failed = false;
    s.falling = false;
    s.fallTimer = 0;
    s.lastSafeY = initialSpawn.pos[1];
    s.grounded = true;
    s.wasGrounded = true;
    s.airTime = 0;
    s.boostTimer = 0;
    s.suspVel = 0;
    s.suspDisp = 0;
    s.steerSmooth = 0;
    s.steerVisual = 0;
    s.wheelSpin = 0;
    s.lastGear = 1;
    s.shiftCutTimer = 0;
    s.rpmNorm = 0.2;
    s.prevVFwd = 0;
    s.longitudinalG = 0;
    s.lateralG = 0;
    s.camAccelLag = 0;
    s.landingDip = 0;
    s.snapCamera = true;
    return () => {
      gameAudio.stopEngineSound();
    };
  }, [level, initialSpawn, initialCheckpointIdx, initialElapsedSec]);

  const spawnParticle = useCallback(
    (
      px: number,
      py: number,
      pz: number,
      vx: number,
      vy: number,
      vz: number,
      color: string,
      size: number,
      life: number,
    ) => {
      const pool = particlesRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          pool[i].active = true;
          pool[i].pos.set(px, py, pz);
          pool[i].vel.set(vx, vy, vz);
          pool[i].color = color;
          pool[i].size = size;
          pool[i].life = life;
          pool[i].maxLife = life;
          return;
        }
      }
    },
    [particlesRef],
  );

  const performRespawn = useCallback((playBuzz: boolean) => {
    const body = bodyRef.current;
    const s = simRef.current;
    if (!body || !isBodyAlive(body)) return;

    body.setTranslation(toVec3(s.respawnPos), true);
    body.setLinvel({x: 0, y: 0, z: 0}, true);
    body.setAngvel({x: 0, y: 0, z: 0}, true);
    s.pos.copy(s.respawnPos);
    s.quat.copy(s.respawnQuat);
    s.boostTimer = 0;
    s.suspVel = 0;
    s.suspDisp = 0;
    s.airTime = 0;
    s.falling = false;
    s.fallTimer = 0;
    s.lastSafeY = s.respawnPos.y;
    s.snapCamera = true;
    if (playBuzz) {
      gameAudio.playErrorBuzz();
    } else {
      gameAudio.playConfirmSelect();
    }
  }, []);

  useFrame((state, delta) => {
    const body = bodyRef.current;
    const orientGroup = orientGroupRef.current;
    if (!body || !orientGroup || !isBodyAlive(body)) return;

    const s = simRef.current;

    if (!enabled || paused) {
      gameAudio.stopEngineSound();
      if (paused) {
        body.setLinvel({x: 0, y: 0, z: 0}, true);
      }
      return;
    }

    const dt = Math.min(delta, 0.05);
    if (!s.falling && !s.finished && !s.failed) {
      s.elapsed += dt;
    }

    const actions = inputRef.current?.actions;
    const analog = inputRef.current?.analogMove;

    let throttle = actions?.up ? 1 : 0;
    let brake = actions?.down ? 1 : 0;
    let steerInput = (actions?.left ? 1 : 0) - (actions?.right ? 1 : 0);
    let handbrake = Boolean(actions?.handbrake);
    let resetPressed = Boolean(actions?.reset);
    let cameraPressed = Boolean(actions?.camera);
    const weatherPressed = Boolean(actions?.weather);

    if (analog && Math.abs(analog.x) > 0.08) {
      steerInput = THREE.MathUtils.clamp(-analog.x, -1, 1);
    }

    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      const pad = pads?.[0];
      if (pad && pad.connected) {
        const ax0 = pad.axes[0] ?? 0;
        if (Math.abs(ax0) > 0.15) {
          steerInput = THREE.MathUtils.clamp(-ax0, -1, 1);
        }
        if (pad.buttons[14]?.pressed) steerInput = 1;
        if (pad.buttons[15]?.pressed) steerInput = -1;

        const rt = pad.buttons[7]?.value ?? 0;
        const lt = pad.buttons[6]?.value ?? 0;
        if (rt > 0.1 || pad.buttons[0]?.pressed) throttle = Math.max(throttle, rt || 1);
        if (lt > 0.1 || pad.buttons[2]?.pressed) brake = Math.max(brake, lt || 1);
        if (pad.buttons[1]?.pressed || pad.buttons[5]?.pressed) handbrake = true;

        const padReset = Boolean(pad.buttons[3]?.pressed);
        if (padReset && !s.prevPadReset) resetPressed = true;
        s.prevPadReset = padReset;

        const padStart = Boolean(pad.buttons[9]?.pressed);
        if (padStart && !s.prevPadStart) onTogglePause();
        s.prevPadStart = padStart;
      }
    }

    if ((resetPressed && !s.prevResetKey) || resetTriggerRef.current !== s.lastResetCounter) {
      s.lastResetCounter = resetTriggerRef.current;
      performRespawn(false);
    }
    s.prevResetKey = resetPressed;

    if (cameraPressed && !s.prevCameraKey) {
      onCycleCamera();
    }
    s.prevCameraKey = cameraPressed;

    if (level.isFreeDrive && weatherPressed && !s.prevWeatherKey) {
      onCycleCityWeather();
    }
    s.prevWeatherKey = weatherPressed;

    if (camResetTriggerRef.current !== s.lastCamResetCounter) {
      s.lastCamResetCounter = camResetTriggerRef.current;
      s.snapCamera = true;
    }

    const t = body.translation();
    s.pos.set(t.x, t.y, t.z);
    playerPosRef.current.copy(s.pos);
    const velRaw = body.linvel();
    _vecA.set(velRaw.x, velRaw.y, velRaw.z);

    _fwd.set(0, 0, -1).applyQuaternion(s.quat).normalize();
    _right.set(1, 0, 0).applyQuaternion(s.quat).normalize();
    _up.set(0, 1, 0).applyQuaternion(s.quat).normalize();

    const rayDir = {x: -_up.x, y: -_up.y, z: -_up.z};
    const rayOrigin = {x: s.pos.x, y: s.pos.y, z: s.pos.z};
    let rapierToi: number | null = null;
    try {
      const ray = new rapier.Ray(rayOrigin, rayDir);
      const hit = world.castRay(ray, 1.45, true, undefined, undefined, undefined, body);
      if (hit) {
        const rawToi = (hit as any).timeOfImpact ?? (hit as any).toi;
        if (typeof rawToi === 'number' && Number.isFinite(rawToi)) {
          rapierToi = rawToi;
        }
      }
    } catch {
      rapierToi = null;
    }

    let matchedOBB: CompiledSegmentOBB | null = null;
    let bestNormalDot = -1;
    let activePlatformVelX = 0;
    let activePlatformVelY = 0;
    let activePlatformVelZ = 0;

    for (let i = 0; i < compiledOBBs.length; i++) {
      const obb = compiledOBBs[i];
      if (obb.seg.style === 'moving') {
        const rt = movingMapRef.current.get(obb.seg.id);
        _vecB.copy(s.pos).sub(rt ? rt.pos : obb.center);
      } else {
        _vecB.copy(s.pos).sub(obb.center);
      }

      if (_vecB.lengthSq() > obb.halfL * obb.halfL + obb.halfW * obb.halfW + 16) continue;
      _vecB.applyQuaternion(obb.invQuat);

      if (
        Math.abs(_vecB.x) <= obb.halfW &&
        Math.abs(_vecB.z) <= obb.halfL &&
        _vecB.y >= -0.4 &&
        _vecB.y <= obb.halfH + 1.1
      ) {
        const nd = obb.up.dot(_up);
        if (nd > bestNormalDot) {
          bestNormalDot = nd;
          matchedOBB = obb;
          if (obb.seg.style === 'moving') {
            const rt = movingMapRef.current.get(obb.seg.id);
            if (rt) {
              activePlatformVelX = rt.vel.x;
              activePlatformVelY = rt.vel.y;
              activePlatformVelZ = rt.vel.z;
            }
          }
        }
      }
    }

    s.wasGrounded = s.grounded;
    s.grounded = rapierToi !== null && rapierToi <= 1.05;
    if (s.grounded) {
      s.lastSafeY = s.pos.y;
      s.falling = false;
      s.fallTimer = 0;
    }

    // Exposed edge fall detection (falling off either side of the road!)
    if (
      !s.falling &&
      !s.grounded &&
      (s.pos.y < s.lastSafeY - 7.5 || s.pos.y < level.minFallY + 11) &&
      _vecA.y < -6.5
    ) {
      s.falling = true;
      s.fallTimer = 0;
      gameAudio.playDefeatMotif();
      if (!level.isFreeDrive) {
        onFeedback({
          label: 'OFF TRACK!',
          sublabel: 'VEHICLE FALLING',
          tone: 'rose',
        });
      }
    }

    if (s.falling) {
      s.fallTimer += dt;
      // Dramatic tumbling airborne rotation as car plunges into the clouds
      _eulerA.setFromQuaternion(s.quat, 'YXZ');
      _eulerA.x -= 1.3 * dt;
      _eulerA.z += (steerInput !== 0 ? steerInput : 0.75) * 1.1 * dt;
      s.quat.setFromEuler(_eulerA);
      orientGroup.quaternion.copy(s.quat);

      // Pull camera up & look downward at the falling vehicle
      _camDesired.set(s.pos.x + 3.5, s.pos.y + 8.5, s.pos.z + 6.5);
      camera.position.lerp(_camDesired, Math.min(1, 5.5 * dt));
      camera.up.lerp(_vecB.set(0, 1, 0), Math.min(1, 5 * dt));
      camera.lookAt(s.pos);

      gameAudio.updateEngineSound(
        0.35,
        0,
        false,
        false,
        false,
        baseSpec.pitchScale,
        baseSpec.category,
        0.4,
        0,
        dt,
        vehicleCustom.exhaust,
      );

      if (s.fallTimer >= 1.15 || s.pos.y < level.minFallY) {
        if (level.isFreeDrive) {
          performRespawn(true);
        } else if (!s.failed) {
          s.failed = true;
          gameAudio.stopEngineSound();
          onMissionFailed(s.elapsed);
        }
      }
      return;
    }

    if (s.boostTimer > 0) s.boostTimer = Math.max(0, s.boostTimer - dt);
    if (s.shiftCutTimer > 0) s.shiftCutTimer = Math.max(0, s.shiftCutTimer - dt);
    if (s.boostChimeCooldown > 0) s.boostChimeCooldown = Math.max(0, s.boostChimeCooldown - dt);
    if (s.nearMissCooldown > 0) s.nearMissCooldown = Math.max(0, s.nearMissCooldown - dt);
    if (s.damageCooldown > 0) s.damageCooldown = Math.max(0, s.damageCooldown - dt);
    if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);
    if (s.landingDip > 0) s.landingDip = Math.max(0, s.landingDip - dt * 2.5);

    const speedMag = _vecA.length();

    // Jump takeoff detection
    if (s.wasGrounded && !s.grounded && _vecA.y > 2.2 && speedMag > 16) {
      gameAudio.playJumpTakeoff();
    }

    // Landing Impact + Hard Landing Damage + Perfect Landing
    if (!s.grounded) {
      s.airTime += dt;
    } else if (!s.wasGrounded) {
      const impact = Math.abs(_vecA.dot(_up));
      if (impact > 4.0) {
        gameAudio.playJumpLandingThud(Math.min(1.45, impact / 9));
        s.suspVel -= Math.min(3.8, impact * 0.3);
        s.shakeAmplitude = Math.min(0.18, impact * 0.014);
        s.shakeTimer = 0.16;
        s.landingDip = Math.min(0.45, impact * 0.032);
      }
      // Heavy slamming landing damages front suspension/chassis
      if (impact > 14.5 && s.damageCooldown <= 0) {
        const sev = Math.min(0.32, (impact - 14.0) * 0.035);
        s.damageCooldown = 0.7;
        gameAudio.playCollisionImpact(sev);
        onVehicleDamaged('front', sev);
      } else if (s.airTime >= 0.65 && _up.y > 0.9 && speedMag > 16) {
        gameAudio.playPerfectLanding();
        onFeedback({
          label: 'PERFECT LANDING',
          sublabel: `${s.airTime.toFixed(1)}s AIRTIME`,
          tone: 'cyan',
        });
      }
      s.airTime = 0;
    } else {
      s.airTime = 0;
    }

    // Collision Impact Detection & Zone-Specific Damage
    const speedDrop = s.prevSpeed - speedMag;
    if (speedDrop > 7.2 && s.damageCooldown <= 0) {
      const sev = THREE.MathUtils.clamp((speedDrop - 6.5) / 26, 0.08, 0.42);
      s.damageCooldown = 0.55;
      s.shakeAmplitude = Math.min(0.24, 0.1 + sev * 0.35);
      s.shakeTimer = 0.22;
      gameAudio.playCollisionImpact(sev);

      // Determine impact zone relative to vehicle heading
      _vecB.copy(_vecA).sub(s.prevVel); // delta-V impulse
      const fwdImp = _vecB.dot(_fwd);
      const sideImp = _vecB.dot(_right);
      let zone: keyof VehicleDamageState = 'front';
      if (Math.abs(sideImp) > Math.abs(fwdImp) * 1.15) {
        zone = sideImp > 0 ? 'left' : 'right';
      } else {
        zone = fwdImp < 0 ? 'front' : 'rear';
      }
      // Emit subtle metallic collision sparks
      for (let k = 0; k < 6; k++) {
        spawnParticle(
          s.pos.x + (Math.random() - 0.5) * 1.1,
          s.pos.y + 0.1,
          s.pos.z + (Math.random() - 0.5) * 1.1,
          (Math.random() - 0.5) * 8,
          2.2 + Math.random() * 4,
          (Math.random() - 0.5) * 8,
          k % 2 === 0 ? '#fde047' : '#fb923c',
          0.11,
          0.35,
        );
      }
      onVehicleDamaged(zone, sev);
      if (sev > 0.18) {
        onFeedback({
          label: 'IMPACT DAMAGE',
          sublabel: `${zone.toUpperCase()} PANEL`,
          tone: 'rose',
        });
      }
    }
    s.prevVel.copy(_vecA);
    s.prevSpeed = speedMag;

    // Near Miss detection (Track Obstacles + Metropolis AI Traffic Interaction)
    if (s.nearMissCooldown <= 0 && speedMag > 18 && obstacleMapRef.current.size > 0) {
      obstacleMapRef.current.forEach((obsRt, obsId) => {
        if (obsId === s.lastNearMissObsId) return;
        const dist = s.pos.distanceTo(obsRt.pos);
        if (dist < obsRt.radius + 2.4 && dist > 1.2) {
          s.lastNearMissObsId = obsId;
          s.nearMissCooldown = 1.6;
          gameAudio.playNearMiss();
          onFeedback({
            label: 'NEAR MISS!',
            sublabel: 'PRECISION DODGE',
            tone: 'amber',
          });
        }
      });
    }

    // TWO-WAY COLLISION DAMAGE & NEAR-MISS INTERACTION WITH AI TRAFFIC + PARKED VEHICLES
    if (level.isFreeDrive && trafficRuntimeRef.current.length > 0 && Math.abs(s.pos.y) < 3.5) {
      const tArr = trafficRuntimeRef.current;
      for (let i = 0; i < tArr.length; i++) {
        const tc = tArr[i];
        const dx = s.pos.x - tc.x;
        const dz = s.pos.z - tc.z;
        const hitRadius = (tc.halfL + tc.halfW) * 0.62 + 1.15;
        const distSq = dx * dx + dz * dz;
        if (distSq < hitRadius * hitRadius) {
          if (s.damageCooldown <= 0) {
            const dist = Math.sqrt(distSq) || 0.1;
            const nx = dx / dist;
            const nz = dz / dist;
            const relVx = _vecA.x - tc.vx;
            const relVz = _vecA.z - tc.vz;
            const relSpeed = Math.hypot(relVx, relVz);
            const sev = THREE.MathUtils.clamp((relSpeed + 5) / 38, 0.12, 0.45);
            const isHeavy = tc.vehicleClass === 'truck';

            // 1. Physical impulse on Player Car (heavier bounce off industrial trucks)
            const bounce = isHeavy ? 13.5 : 9.5;
            body.setLinvel(
              {
                x: _vecA.x * 0.42 + nx * bounce,
                y: Math.max(_vecA.y, 1.0),
                z: _vecA.z * 0.42 + nz * bounce,
              },
              true,
            );

            // 2. Physical recoil, spin & directional denting on the HIT AI / Parked Vehicle!
            const massScale = isHeavy ? 0.32 : tc.vehicleClass === 'van' ? 0.62 : 1.0;
            tc.recoilVx += (-nx * Math.max(6, relSpeed * 0.55) + relVx * 0.25) * massScale;
            tc.recoilVz += (-nz * Math.max(6, relSpeed * 0.55) + relVz * 0.25) * massScale;
            tc.recoilYawVel += ((nx * relVz - nz * relVx) * 0.08 + (Math.random() - 0.5) * 1.4) * massScale;
            tc.damage = Math.min(1, tc.damage + sev * 1.25);
            tc.hitFlash = 1.0;

            // Compute hit zone on the TARGET vehicle along the collision vector
            const tcFwdX = -Math.sin(tc.yaw);
            const tcFwdZ = -Math.cos(tc.yaw);
            const tcDotFwd = nx * tcFwdX + nz * tcFwdZ;
            if (tcDotFwd > 0.45) {
              tc.frontDmg = Math.min(1, tc.frontDmg + sev * 1.3);
              tc.dentPitch = THREE.MathUtils.clamp(tc.dentPitch - sev * 0.12, -0.18, 0.18);
            } else if (tcDotFwd < -0.45) {
              tc.rearDmg = Math.min(1, tc.rearDmg + sev * 1.3);
              tc.dentPitch = THREE.MathUtils.clamp(tc.dentPitch + sev * 0.12, -0.18, 0.18);
            } else {
              tc.sideDmg = Math.min(1, tc.sideDmg + sev * 1.3);
              tc.dentRoll = THREE.MathUtils.clamp(
                tc.dentRoll + (nx * -tcFwdZ + nz * tcFwdX > 0 ? 1 : -1) * sev * 0.14,
                -0.18,
                0.18,
              );
            }

            // 3. Directional damage zone on the PLAYER car
            const playerDotFwd = -nx * _fwd.x - nz * _fwd.z;
            const playerDotRight = -nx * _right.x - nz * _right.z;
            let pZone: keyof VehicleDamageState = 'front';
            if (Math.abs(playerDotRight) > Math.abs(playerDotFwd) * 1.1) {
              pZone = playerDotRight > 0 ? 'right' : 'left';
            } else {
              pZone = playerDotFwd >= 0 ? 'front' : 'rear';
            }

            s.damageCooldown = 0.55;
            s.shakeAmplitude = Math.min(0.22, 0.1 + sev * 0.28);
            s.shakeTimer = 0.22;
            gameAudio.playCollisionImpact(sev);
            if (tc.kind === 'traffic') {
              gameAudio.playCarHorn(isHeavy);
            }
            onVehicleDamaged(pZone, sev * 0.8);

            // Spawn metallic sparks & dark paint/bumper debris at impact midpoint
            const midX = (s.pos.x + tc.x) * 0.5;
            const midZ = (s.pos.z + tc.z) * 0.5;
            for (let k = 0; k < 10; k++) {
              const isSpark = k < 6;
              spawnParticle(
                midX + (Math.random() - 0.5) * 0.8,
                s.pos.y + 0.15 + Math.random() * 0.3,
                midZ + (Math.random() - 0.5) * 0.8,
                (Math.random() - 0.5) * 9,
                2.2 + Math.random() * 4.5,
                (Math.random() - 0.5) * 9,
                isSpark ? (k % 2 === 0 ? '#fde047' : '#fb923c') : '#1e293b',
                isSpark ? 0.1 : 0.16,
                isSpark ? 0.36 : 0.65,
              );
            }
            if (sev > 0.18) {
              onFeedback({
                label: 'VEHICLE COLLISION',
                sublabel: `${pZone.toUpperCase()} IMPACT · TWO-WAY DMG`,
                tone: 'rose',
              });
            }
          }
          break;
        } else if (
          tc.kind === 'traffic' &&
          distSq < 19.5 &&
          speedMag > 21 &&
          s.nearMissCooldown <= 0
        ) {
          s.nearMissCooldown = 1.8;
          gameAudio.playNearMiss();
          if (Math.random() > 0.55) {
            gameAudio.playCarHorn(tc.vehicleClass === 'truck');
          }
          onFeedback({
            label: 'TRAFFIC NEAR MISS!',
            sublabel: `${Math.round(speedMag * 3.6)} KM/H`,
            tone: 'amber',
          });
          break;
        }
      }

      // Collision interaction with Scheduled City Transit Buses (accurate 11.2m OBB check)
      const bArr = busRuntimeRef.current;
      for (let bi = 0; bi < bArr.length; bi++) {
        const bus = bArr[bi];
        const dx = s.pos.x - bus.x;
        const dz = s.pos.z - bus.z;
        const cosY = Math.cos(-bus.yaw);
        const sinY = Math.sin(-bus.yaw);
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        if (Math.abs(lx) < bus.halfW + 1.05 && Math.abs(lz) < bus.halfL + 1.15) {
          if (s.damageCooldown <= 0) {
            const dist = Math.hypot(dx, dz) || 0.1;
            const nx = dx / dist;
            const nz = dz / dist;
            body.setLinvel(
              {
                x: _vecA.x * 0.3 + nx * 13.5,
                y: Math.max(_vecA.y, 1.0),
                z: _vecA.z * 0.3 + nz * 13.5,
              },
              true,
            );
            const sev = THREE.MathUtils.clamp((speedMag + 6) / 36, 0.16, 0.48);
            s.damageCooldown = 0.6;
            s.shakeAmplitude = 0.22;
            s.shakeTimer = 0.25;
            gameAudio.playCollisionImpact(sev);
            gameAudio.playCarHorn(true);
            onVehicleDamaged('front', sev * 0.85);
            onFeedback({
              label: 'BUS COLLISION',
              sublabel: 'HEAVY IMPACT',
              tone: 'rose',
            });
          }
          break;
        }
      }
    }

    // Boost pad activation
    if (s.grounded && matchedOBB?.seg.isBoost) {
      s.boostTimer = 0.72;
      if (s.boostChimeCooldown <= 0) {
        gameAudio.playPowerupChime();
        s.boostChimeCooldown = 1.1;
        onFeedback({
          label: 'SPEED BOOST',
          sublabel: `${Math.round(speedMag * 3.6)} KM/H`,
          tone: 'cyan',
        });
      }
    }

    const boostMult =
      s.boostTimer > 0
        ? getConfig('boostMultiplier') * effectiveStats.boostBonus
        : 1.0;
    const effectiveMaxSpeed = effectiveStats.maxSpeed * boostMult;

    // Smooth steering ramp for natural, non-twitchy cornering
    const steerLerpRate = Math.abs(steerInput) > 0.05 ? 11 : 14;
    s.steerSmooth = THREE.MathUtils.lerp(
      s.steerSmooth,
      steerInput,
      Math.min(1, steerLerpRate * dt),
    );

    // Surface-dependent grip & roughness feedback
    const segStyle = matchedOBB?.seg.style ?? 'highway';
    const surfaceGripMult =
      segStyle === 'uneven'
        ? 0.88
        : segStyle === 'bridge'
          ? 0.93
          : segStyle === 'boost'
            ? 1.06
            : segStyle === 'banked' || segStyle === 'loop'
              ? 1.12
              : 1.0;
    const surfaceRoughness =
      segStyle === 'uneven' ? 0.8 : segStyle === 'bridge' ? 0.35 : 0.0;

    if (s.grounded) {
      if (matchedOBB && bestNormalDot > 0.35) {
        _targetUp.copy(matchedOBB.up);
      } else {
        _targetUp.set(0, 1, 0);
      }
      _quatA.setFromUnitVectors(_up, _targetUp);
      _quatB.multiplyQuaternions(_quatA, s.quat);
      s.quat.slerp(_quatB, Math.min(1, 14 * dt)).normalize();

      _fwd.set(0, 0, -1).applyQuaternion(s.quat).normalize();
      _right.set(1, 0, 0).applyQuaternion(s.quat).normalize();
      _up.set(0, 1, 0).applyQuaternion(s.quat).normalize();

      _vecB.set(
        _vecA.x - activePlatformVelX,
        _vecA.y - activePlatformVelY,
        _vecA.z - activePlatformVelZ,
      );
      let vFwd = _vecB.dot(_fwd);
      let vRight = _vecB.dot(_right);
      let vUp = _vecB.dot(_up);

      // Speed-dependent progressive steering (crisp at low/mid speed, planted & stable at top speed)
      const lowSpeedRamp = THREE.MathUtils.clamp(Math.abs(vFwd) / 7.0, 0.25, 1.0);
      const highSpeedDamp = THREE.MathUtils.lerp(
        1.0,
        0.64,
        THREE.MathUtils.clamp((Math.abs(vFwd) - 18) / 36, 0, 1),
      );
      const brakeTurnInBonus = brake > 0.1 && vFwd > 8 ? 1.08 : 1.0;
      const steerDirSign = vFwd >= -0.6 ? 1 : -1;
      // Mechanical damage alignment pull when one front/side suspension corner is damaged
      const alignPull =
        (vehicleCustom.damage.right - vehicleCustom.damage.left) *
        0.13 *
        THREE.MathUtils.clamp(Math.abs(vFwd) / 20, 0, 1);
      const yawDelta =
        (s.steerSmooth + alignPull) *
        effectiveStats.handling *
        lowSpeedRamp *
        highSpeedDamp *
        brakeTurnInBonus *
        steerDirSign *
        (handbrake ? 1.24 : 1.0) *
        dt;

      if (Math.abs(yawDelta) > 1e-5 && Math.abs(vFwd) > 0.35) {
        _quatA.setFromAxisAngle(_up, yawDelta);
        s.quat.premultiply(_quatA).normalize();
        _fwd.set(0, 0, -1).applyQuaternion(s.quat).normalize();
        _right.set(1, 0, 0).applyQuaternion(s.quat).normalize();
      }

      // Realistic RPM torque curve & aerodynamic drag for weighted acceleration feel
      const rpmTorqueFactor =
        0.78 + 0.34 * Math.sin(THREE.MathUtils.clamp((s.rpmNorm - 0.1) * 1.15, 0, 1) * Math.PI);
      const gearTorqueScale = s.lastGear <= 2 ? 1.08 : s.lastGear <= 4 ? 0.96 : 0.84;
      const shiftPowerCut = s.shiftCutTimer > 0 ? 0.32 : 1.0;
      const aeroDrag = 0.0022 * vFwd * Math.abs(vFwd) * dt;

      if (throttle > 0.05) {
        const slopeAssist = _fwd.y > 0.12 ? 1.28 : 1.0;
        if (s.boostTimer > 0) {
          vFwd = Math.max(vFwd, effectiveMaxSpeed * 0.88);
        }
        vFwd = Math.min(
          effectiveMaxSpeed,
          vFwd +
            effectiveStats.acceleration *
              rpmTorqueFactor *
              gearTorqueScale *
              shiftPowerCut *
              slopeAssist *
              throttle *
              (s.boostTimer > 0 ? 1.45 : 1.0) *
              dt -
            aeroDrag,
        );
      } else if (brake > 0.05) {
        if (vFwd > 1.2) {
          vFwd = Math.max(0, vFwd - effectiveStats.braking * brake * dt - aeroDrag);
        } else {
          vFwd = Math.max(
            -16,
            vFwd - effectiveStats.acceleration * 0.72 * brake * dt,
          );
        }
      } else {
        const rollDrag = (3.4 + 0.0025 * vFwd * vFwd) * dt;
        if (Math.abs(vFwd) <= rollDrag) vFwd = 0;
        else vFwd -= Math.sign(vFwd) * rollDrag;
      }

      if (handbrake && vFwd > 2) {
        vFwd = Math.max(2, vFwd - 10.5 * dt);
      }

      // Compute physical longitudinal & lateral G-forces for realistic chassis weight transfer
      const rawLongG = THREE.MathUtils.clamp((vFwd - s.prevVFwd) / Math.max(0.012, dt * 16), -1.6, 1.4);
      const rawLatG = THREE.MathUtils.clamp((yawDelta / Math.max(0.012, dt)) * Math.min(vFwd, 36) / 26, -1.6, 1.6);
      s.longitudinalG = THREE.MathUtils.lerp(s.longitudinalG, rawLongG, Math.min(1, 9 * dt));
      s.lateralG = THREE.MathUtils.lerp(s.lateralG, rawLatG, Math.min(1, 8 * dt));
      s.prevVFwd = vFwd;

      const cityWetGrip =
        level.isFreeDrive && CITY_ATMOSPHERES[cityWeather].wetRoads
          ? cityWeather === 'rain'
            ? 0.78
            : 0.86
          : 1.0;
      const grip =
        (handbrake
          ? effectiveStats.grip * getConfig('handbrakeGripFactor')
          : effectiveStats.grip) *
        surfaceGripMult *
        cityWetGrip;
      vRight *= Math.exp(-grip * dt);

      const isTiltedTrack = _up.y < 0.86;
      if (isTiltedTrack && Math.abs(vFwd) > 13.5) {
        vUp = -3.8;
      } else {
        vUp = Math.min(vUp, 0.5);
      }

      _vecC
        .set(0, 0, 0)
        .addScaledVector(_fwd, vFwd)
        .addScaledVector(_right, vRight)
        .addScaledVector(_up, vUp);
      _vecC.x += activePlatformVelX;
      _vecC.y += activePlatformVelY;
      _vecC.z += activePlatformVelZ;

      body.setLinvel(toVec3(_vecC), true);

      const compression =
        rapierToi !== null
          ? THREE.MathUtils.clamp(0.68 - rapierToi, -0.08, 0.14)
          : 0;
      // Subtle suspension bump oscillation on uneven / steel bridge decks
      const roadBump =
        surfaceRoughness > 0 && Math.abs(vFwd) > 6
          ? Math.sin(state.clock.elapsedTime * (14 + Math.abs(vFwd) * 0.35)) *
            0.032 *
            surfaceRoughness
          : 0;
      const springForce =
        (compression + roadBump - s.suspDisp) *
          effectiveStats.suspensionStiffness *
          18 -
        s.suspVel * 11;
      s.suspVel += springForce * dt;
      s.suspDisp = THREE.MathUtils.clamp(
        s.suspDisp + s.suspVel * dt,
        -effectiveStats.suspensionTravel,
        effectiveStats.suspensionTravel,
      );

      // True weight-transfer pitch (rear squat under torque, nose dive under braking) & lateral body roll
      const accelPitch = THREE.MathUtils.clamp(s.longitudinalG * 0.048, -0.075, 0.062);
      const targetRoll =
        vehicleId === 'volt_aero'
          ? THREE.MathUtils.clamp(s.lateralG * 0.36, -0.46, 0.46)
          : THREE.MathUtils.clamp(-s.lateralG * 0.072, -0.11, 0.11);

      motionRef.current.suspensionOffset = s.suspDisp;
      motionRef.current.bodyPitch = THREE.MathUtils.lerp(
        motionRef.current.bodyPitch,
        accelPitch,
        9.5 * dt,
      );
      motionRef.current.bodyRoll = THREE.MathUtils.lerp(
        motionRef.current.bodyRoll,
        targetRoll,
        8.5 * dt,
      );
      s.wheelSpin -= (vFwd / 0.36) * dt;
    } else {
      const airTorque = getConfig('airControlTorque') * effectiveStats.airControl;
      if (Math.abs(steerInput) > 0.05) {
        _vecB.set(0, 1, 0);
        _quatA.setFromAxisAngle(_vecB, steerInput * 1.15 * dt);
        s.quat.premultiply(_quatA).normalize();
      }
      const pitchDelta = (brake - throttle) * airTorque * 0.55 * dt;
      if (Math.abs(pitchDelta) > 1e-4) {
        _quatA.setFromAxisAngle(_right, pitchDelta);
        s.quat.premultiply(_quatA).normalize();
      }
      _eulerA.setFromQuaternion(s.quat, 'YXZ');
      _eulerA.z = THREE.MathUtils.lerp(_eulerA.z, 0, 3.2 * dt);
      _eulerA.x = THREE.MathUtils.clamp(_eulerA.x, -0.55, 0.55);
      s.quat.setFromEuler(_eulerA);

      motionRef.current.suspensionOffset = THREE.MathUtils.lerp(
        motionRef.current.suspensionOffset,
        0.06,
        6 * dt,
      );
      motionRef.current.bodyRoll = THREE.MathUtils.lerp(motionRef.current.bodyRoll, 0, 6 * dt);
    }

    orientGroup.quaternion.copy(s.quat);
    s.steerVisual = THREE.MathUtils.lerp(s.steerVisual, s.steerSmooth * 0.42, 14 * dt);

    const speedRatio = THREE.MathUtils.clamp(
      speedMag / effectiveStats.maxSpeed,
      0,
      1.35,
    );
    const vFwdApprox = _vecA.dot(_fwd);
    const lateralSpeed = Math.abs(_vecA.dot(_right));
    const slipIntensity = s.grounded
      ? THREE.MathUtils.clamp(
          (handbrake ? 0.85 : 0) + (lateralSpeed - 3.2) / 10,
          0,
          1,
        )
      : 0;
    const isDrifting =
      s.grounded && (handbrake || lateralSpeed > 5.8) && speedMag > 7;

    // 6-speed gearbox & RPM computation
    const gearThresholds = [0, 0.19, 0.37, 0.56, 0.74, 0.9, 1.4];
    let gear = 1;
    if (vFwdApprox < -0.5) {
      gear = 0;
    } else {
      for (let g = 1; g <= 6; g++) {
        if (speedRatio <= gearThresholds[g]) {
          gear = g;
          break;
        }
      }
    }

    if (gear !== s.lastGear && gear > 0 && s.lastGear > 0) {
      const shiftingUp = gear > s.lastGear;
      gameAudio.playGearShift(shiftingUp);
      if (shiftingUp) {
        s.shiftCutTimer = 0.07;
        // Subtle exhaust puff on high-RPM upshift
        spawnParticle(
          s.pos.x - _fwd.x * 1.85,
          s.pos.y - _up.y * 0.28,
          s.pos.z - _fwd.z * 1.85,
          -_fwd.x * 3.5 + (Math.random() - 0.5) * 0.6,
          0.4 + Math.random() * 0.5,
          -_fwd.z * 3.5 + (Math.random() - 0.5) * 0.6,
          '#cbd5e1',
          0.16,
          0.28,
        );
      }
    }
    s.lastGear = gear;

    let targetRpm = 0.18;
    if (gear === 0) {
      targetRpm = THREE.MathUtils.clamp(
        0.24 + (Math.abs(vFwdApprox) / 18) * 0.65,
        0.2,
        0.9,
      );
    } else {
      const gLow = gearThresholds[gear - 1];
      const gHigh = gearThresholds[gear];
      const gearFrac = THREE.MathUtils.clamp(
        (speedRatio - gLow) / Math.max(0.08, gHigh - gLow),
        0,
        1,
      );
      const airRev = !s.grounded && throttle > 0.1 ? 0.22 : 0;
      targetRpm = THREE.MathUtils.clamp(
        0.24 + gearFrac * 0.72 + airRev + (throttle > 0.1 ? 0.06 : 0),
        0.18,
        1.0,
      );
    }
    s.rpmNorm = THREE.MathUtils.lerp(
      s.rpmNorm,
      targetRpm,
      Math.min(1, (throttle > 0.1 ? 12 : 8) * dt),
    );

    motionRef.current.wheelSpin = s.wheelSpin;
    motionRef.current.steerAngle = s.steerVisual;
    motionRef.current.throttle = throttle;
    motionRef.current.braking = brake > 0.1 || handbrake;
    motionRef.current.reversing = vFwdApprox < -0.45 && brake > 0.05;
    motionRef.current.boosting = s.boostTimer > 0;
    motionRef.current.speedRatio = speedRatio;

    // Dynamically modulate physical rear brake light intensity
    if (rearBrakeLightRef.current) {
      const brakingNow = brake > 0.1 || handbrake;
      const revNow = vFwdApprox < -0.45 && brake > 0.05;
      rearBrakeLightRef.current.color.set(revNow ? '#f8fafc' : '#ff2222');
      rearBrakeLightRef.current.intensity = brakingNow
        ? 16
        : cityWeather === 'night' || cityWeather === 'rain'
          ? 7.5
          : 2.5;
    }

    const cityAtmo = level.isFreeDrive ? CITY_ATMOSPHERES[cityWeather] : null;
    const isHardBraking = s.grounded && brake > 0.3 && vFwdApprox > 12;
    const isWetSpray = Boolean(cityAtmo?.wetRoads) && s.grounded && speedMag > 14;

    s.particleCooldown -= dt;
    if (
      s.particleCooldown <= 0 &&
      (isDrifting ||
        isHardBraking ||
        s.boostTimer > 0 ||
        isWetSpray ||
        (s.grounded && surfaceRoughness > 0.5 && speedMag > 16))
    ) {
      s.particleCooldown = isDrifting || isHardBraking ? 0.042 : 0.065;
      if (s.boostTimer > 0) {
        spawnParticle(
          s.pos.x - _fwd.x * 1.75,
          s.pos.y - _up.y * 0.32,
          s.pos.z - _fwd.z * 1.75,
          -_fwd.x * 4 + (Math.random() - 0.5) * 0.8,
          0.35 + Math.random() * 0.6,
          -_fwd.z * 4 + (Math.random() - 0.5) * 0.8,
          '#38bdf8',
          0.2,
          0.32,
        );
      } else if (isDrifting || isHardBraking) {
        const sideOff = Math.random() > 0.5 ? 0.82 : -0.82;
        spawnParticle(
          s.pos.x - _fwd.x * 1.25 + _right.x * sideOff,
          s.pos.y - _up.y * 0.48,
          s.pos.z - _fwd.z * 1.25 + _right.z * sideOff,
          (Math.random() - 0.5) * 1.6,
          0.75 + Math.random() * 1.0,
          (Math.random() - 0.5) * 1.6,
          '#d8e0ea',
          isDrifting ? 0.34 : 0.24,
          0.52,
        );
      } else if (isWetSpray) {
        const sideOff = Math.random() > 0.5 ? 0.85 : -0.85;
        spawnParticle(
          s.pos.x - _fwd.x * 1.55 + _right.x * sideOff,
          s.pos.y - _up.y * 0.35,
          s.pos.z - _fwd.z * 1.55 + _right.z * sideOff,
          -_fwd.x * 2 + (Math.random() - 0.5) * 1.4,
          0.9 + Math.random() * 0.9,
          -_fwd.z * 2 + (Math.random() - 0.5) * 1.4,
          '#cbd5e1',
          0.2,
          0.32,
        );
      } else {
        spawnParticle(
          s.pos.x - _fwd.x * 1.4 + (Math.random() - 0.5) * 1.4,
          s.pos.y - _up.y * 0.48,
          s.pos.z - _fwd.z * 1.4 + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.2,
          0.5 + Math.random() * 0.6,
          (Math.random() - 0.5) * 1.2,
          '#94a3b8',
          0.22,
          0.38,
        );
      }
    }

    // Subtle idle / hard-throttle warm exhaust vapor puffs
    s.exhaustPuffCooldown -= dt;
    if (s.exhaustPuffCooldown <= 0 && throttle > 0.2 && speedMag < 18) {
      s.exhaustPuffCooldown = 0.24;
      spawnParticle(
        s.pos.x - _fwd.x * 1.95,
        s.pos.y - _up.y * 0.32,
        s.pos.z - _fwd.z * 1.95,
        -_fwd.x * 2.2 + (Math.random() - 0.5) * 0.4,
        0.35 + Math.random() * 0.3,
        -_fwd.z * 2.2 + (Math.random() - 0.5) * 0.4,
        '#cbd5e1',
        0.13,
        0.35,
      );
    }

    // Wispy Engine Smoke originating strictly from the front grille/hood vents, deflecting AROUND the cabin
    // so smoke NEVER spawns inside or obscures the cockpit windshield camera!
    const playerDmgSev = getDamageSeverity(vehicleCustom.damage);
    s.engineSmokeCooldown -= dt;
    if (
      s.engineSmokeCooldown <= 0 &&
      cameraMode !== 'cockpit' &&
      (vehicleCustom.damage.front > 0.32 || playerDmgSev > 0.42)
    ) {
      const heavySmoke = vehicleCustom.damage.front > 0.68 || playerDmgSev > 0.68;
      const sideSign = Math.random() > 0.5 ? 1 : -1;
      s.engineSmokeCooldown = heavySmoke ? 0.12 : 0.22;
      spawnParticle(
        s.pos.x + _fwd.x * 1.88 + _right.x * sideSign * 0.38,
        s.pos.y + _up.y * 0.12,
        s.pos.z + _fwd.z * 1.88 + _right.z * sideSign * 0.38,
        _vecA.x * 0.65 + _right.x * sideSign * (1.8 + Math.random() * 1.2) - _fwd.x * 1.2,
        1.35 + Math.random() * 0.9,
        _vecA.z * 0.65 + _right.z * sideSign * (1.8 + Math.random() * 1.2) - _fwd.z * 1.2,
        heavySmoke ? '#475569' : '#cbd5e1',
        heavySmoke ? 0.22 : 0.16,
        heavySmoke ? 0.55 : 0.42,
      );
    }

    // Synchronize warm band-limited RPM audio, turbo spool, road rumble, rain & cabin acoustics
    gameAudio.updateEngineSound(
      speedRatio,
      throttle,
      brake > 0.1,
      isDrifting || isHardBraking,
      s.grounded,
      baseSpec.pitchScale,
      baseSpec.category,
      s.rpmNorm,
      slipIntensity,
      dt,
      vehicleCustom.exhaust,
      cameraMode === 'hood' || cameraMode === 'cockpit',
      vehicleCustom.turbo,
      surfaceRoughness,
      cityAtmo ? cityAtmo.rainIntensity : 0,
      Boolean(level.isFreeDrive),
    );

    // Checkpoints detection
    if (!level.isFreeDrive && s.nextCheckpointIdx < level.checkpoints.length) {
      const cp = level.checkpoints[s.nextCheckpointIdx];
      const dx = s.pos.x - cp.position[0];
      const dy = s.pos.y - cp.position[1];
      const dz = s.pos.z - cp.position[2];
      const distSq = dx * dx + dy * dy + dz * dz;
      const r = Math.max(getConfig('checkpointRadius'), cp.radius);
      if (distSq <= r * r) {
        s.respawnPos.set(
          cp.position[0],
          cp.position[1] + VEHICLE_COLLIDER_RADIUS + 0.5,
          cp.position[2],
        );
        s.respawnQuat.set(
          cp.quaternion[0],
          cp.quaternion[1],
          cp.quaternion[2],
          cp.quaternion[3],
        );
        s.nextCheckpointIdx += 1;
        gameAudio.playCheckpointActivate();
        onCheckpointHit(s.nextCheckpointIdx, s.elapsed);
        onFeedback({
          label: 'CHECKPOINT ACTIVATED',
          sublabel: `${s.nextCheckpointIdx} / ${level.checkpoints.length}`,
          tone: 'emerald',
        });
      }
    }

    // Finish line detection
    if (
      !level.isFreeDrive &&
      !s.finished &&
      s.nextCheckpointIdx >= level.checkpoints.length
    ) {
      const fx = s.pos.x - level.finishPosition[0];
      const fy = s.pos.y - level.finishPosition[1];
      const fz = s.pos.z - level.finishPosition[2];
      const fRadius = level.finishWidth * 0.72;
      if (fx * fx + fy * fy + fz * fz <= fRadius * fRadius) {
        s.finished = true;
        gameAudio.stopEngineSound();
        const confettiColors = ['#facc15', '#22d3ee', '#10b981', '#f43f5e'];
        for (let i = 0; i < 28; i++) {
          spawnParticle(
            s.pos.x,
            s.pos.y + 1.5,
            s.pos.z,
            (Math.random() - 0.5) * 14,
            4 + Math.random() * 9,
            (Math.random() - 0.5) * 14,
            confettiColors[i % confettiColors.length],
            0.28,
            1.4,
          );
        }
        onLevelFinish(s.elapsed);
      }
    }

    let progressPct = 0;
    if (!level.isFreeDrive) {
      const cpCount = level.checkpoints.length;
      if (s.nextCheckpointIdx >= cpCount) {
        const lastCpPos =
          cpCount > 0 ? level.checkpoints[cpCount - 1].position : level.spawnPosition;
        const totalSeg =
          Math.hypot(
            level.finishPosition[0] - lastCpPos[0],
            level.finishPosition[2] - lastCpPos[2],
          ) || 1;
        const rem = Math.hypot(
          level.finishPosition[0] - s.pos.x,
          level.finishPosition[2] - s.pos.z,
        );
        const tail = THREE.MathUtils.clamp(1 - rem / totalSeg, 0, 1);
        progressPct = Math.round(((cpCount + tail) / (cpCount + 1)) * 100);
      } else {
        const prevPos =
          s.nextCheckpointIdx > 0
            ? level.checkpoints[s.nextCheckpointIdx - 1].position
            : level.spawnPosition;
        const nextCp = level.checkpoints[s.nextCheckpointIdx];
        const segLen =
          Math.hypot(
            nextCp.position[0] - prevPos[0],
            nextCp.position[2] - prevPos[2],
          ) || 1;
        const rem = Math.hypot(
          nextCp.position[0] - s.pos.x,
          nextCp.position[2] - s.pos.z,
        );
        const frac = THREE.MathUtils.clamp(1 - rem / segLen, 0, 1);
        progressPct = Math.round(((s.nextCheckpointIdx + frac) / (cpCount + 1)) * 100);
      }
    }

    telemetryRef.current = {
      speedKmh: Math.round(speedMag * 3.6),
      speedRatio,
      rpmNorm: s.rpmNorm,
      elapsedTime: s.elapsed,
      activeCheckpoint: s.nextCheckpointIdx,
      totalCheckpoints: level.checkpoints.length,
      progressPct: THREE.MathUtils.clamp(progressPct, 0, 100),
      airborne: !s.grounded,
      falling: s.falling,
      drifting: isDrifting,
      boostTimer: s.boostTimer,
      cameraMode,
      gear,
      damagePct: Math.round(getDamageSeverity(vehicleCustom.damage) * 100),
      districtName: level.isFreeDrive
        ? getCityDistrictAt(s.pos.x, s.pos.y, s.pos.z)
        : undefined,
    };

    // Upgraded Spring-Damped Camera + 360° Right-Click Free-Look Orbit & Cockpit Inspection
    const fl = freeLookRef.current;
    // Smoothly return camera forward when RMB is released (immediately in cockpit, or when driving in exterior)
    if (!fl.dragging && fl.active) {
      if (cameraMode === 'cockpit' || speedMag > 2.2) {
        fl.yaw = THREE.MathUtils.lerp(fl.yaw, 0, Math.min(1, 7.5 * dt));
        fl.pitch = THREE.MathUtils.lerp(fl.pitch, 0, Math.min(1, 7.5 * dt));
        if (Math.abs(fl.yaw) < 0.008 && Math.abs(fl.pitch) < 0.008) {
          fl.yaw = 0;
          fl.pitch = 0;
          fl.active = false;
        }
      }
    }

    const baseFov = cameraMode === 'cockpit' ? 68 : getConfig('fov');
    const targetFov =
      baseFov +
      Math.min(14, speedRatio * 12) +
      (s.boostTimer > 0 ? 5 : 0) +
      Math.max(0, s.longitudinalG * 2.0);
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - targetFov) > 0.15) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 6.5 * dt);
      camera.updateProjectionMatrix();
    }

    if (cameraMode === 'cockpit') {
      // Hyper-luxury in-cabin driver eye view with full RMB interior free-look (passenger seat, doors, roof, rear window, gauges, pedals)
      const isMoto = vehicleId === 'volt_aero';
      const isSuv = vehicleId === 'titan_terra';
      const driverSide = isMoto ? 0 : -0.33;
      const driverY = isSuv ? 0.72 : isMoto ? 0.86 : 0.43;
      const driverFwd = isMoto ? 0.12 : -0.02;

      _camDesired
        .copy(s.pos)
        .addScaledVector(_up, driverY + s.suspDisp * 0.45)
        .addScaledVector(_right, driverSide)
        .addScaledVector(_fwd, driverFwd);

      const lookYaw = THREE.MathUtils.clamp(fl.yaw, -2.65, 2.65);
      const lookPitch = THREE.MathUtils.clamp(fl.pitch - 0.04, -0.78, 0.72);
      const cosP = Math.cos(lookPitch);
      const sinP = Math.sin(lookPitch);
      const cosY = Math.cos(lookYaw);
      const sinY = Math.sin(lookYaw);

      _vecB
        .set(0, 0, 0)
        .addScaledVector(_fwd, cosP * cosY)
        .addScaledVector(_right, -cosP * sinY + (fl.active ? 0 : s.steerSmooth * 0.06))
        .addScaledVector(_up, sinP)
        .normalize();

      _camLook.copy(_camDesired).addScaledVector(_vecB, 14);

      if (s.snapCamera) {
        camera.position.copy(_camDesired);
        s.snapCamera = false;
      } else {
        camera.position.lerp(_camDesired, Math.min(1, 24 * dt));
      }
      camera.up.lerp(_up, Math.min(1, 14 * dt));
      camera.lookAt(_camLook);
    } else if (fl.active || fl.dragging) {
      // 360° Free-Look Exterior Inspection Orbit (works from Chase, Hood & Cinematic with scroll-wheel zoom!)
      const baseDist =
        cameraMode === 'hood' ? 4.4 : getConfig('cameraZ') + speedRatio * 1.1;
      const orbitDist = THREE.MathUtils.clamp(baseDist + fl.zoomOffset, 2.6, 11.8);
      const orbitPitch = THREE.MathUtils.clamp(0.24 + fl.pitch, 0.04, 1.24);
      const cosP = Math.cos(orbitPitch);
      const sinP = Math.sin(orbitPitch);
      const cosY = Math.cos(fl.yaw);
      const sinY = Math.sin(fl.yaw);

      _vecB.set(0, 1, 0).lerp(_up, _up.y < 0.7 ? 0.85 : 0.35).normalize();

      _camDesired
        .copy(s.pos)
        .addScaledVector(_fwd, -cosP * cosY * orbitDist)
        .addScaledVector(_right, cosP * sinY * orbitDist)
        .addScaledVector(_vecB, 0.35 + sinP * orbitDist);

      camera.position.lerp(_camDesired, Math.min(1, 14 * dt));
      _camLook.copy(s.pos).addScaledVector(_vecB, 0.25);
      camera.up.lerp(_vecB, Math.min(1, 10 * dt));
      camera.lookAt(_camLook);
    } else if (cameraMode === 'hood') {
      _camDesired
        .copy(s.pos)
        .addScaledVector(_up, 0.9 + s.suspDisp * 0.4)
        .addScaledVector(_fwd, 0.45);
      _camLook
        .copy(s.pos)
        .addScaledVector(_up, 0.82)
        .addScaledVector(_fwd, 20);
      if (s.snapCamera) {
        camera.position.copy(_camDesired);
        s.snapCamera = false;
      } else {
        camera.position.lerp(_camDesired, Math.min(1, 18 * dt));
      }
      camera.up.lerp(_up, Math.min(1, 10 * dt));
      camera.lookAt(_camLook);
    } else {
      // Standard Spring-Damped Chase / Cinematic Follow Camera (supports scroll-wheel zoom!)
      s.camAccelLag = THREE.MathUtils.lerp(
        s.camAccelLag,
        s.longitudinalG * 0.95,
        Math.min(1, 5.5 * dt),
      );
      const camH = getConfig('cameraY') + fl.zoomOffset * 0.22;
      const camD = THREE.MathUtils.clamp(
        getConfig('cameraZ') +
          fl.zoomOffset +
          speedRatio * 1.35 +
          THREE.MathUtils.clamp(s.camAccelLag, -0.75, 1.15),
        3.2,
        12.5,
      );
      const sway =
        cameraMode === 'cinematic'
          ? Math.sin(state.clock.elapsedTime * 0.45) * 3.2 - s.steerSmooth * 1.4
          : -s.steerSmooth * 1.25 * speedRatio;
      const heightBoost =
        (cameraMode === 'cinematic' ? 1.1 : !s.grounded ? 0.65 : 0) - s.landingDip;

      _vecB.set(0, 1, 0).lerp(_up, _up.y < 0.7 ? 0.85 : 0.35).normalize();

      _camDesired
        .copy(s.pos)
        .addScaledVector(_fwd, -camD)
        .addScaledVector(_vecB, Math.max(1.3, camH + heightBoost))
        .addScaledVector(_right, sway);

      _camRayDir.copy(_camDesired).sub(s.pos);
      const desiredDist = _camRayDir.length();
      if (desiredDist > 0.5) {
        _camRayDir.divideScalar(desiredDist);
        try {
          const camRay = new rapier.Ray(
            {x: s.pos.x, y: s.pos.y + 0.6, z: s.pos.z},
            {x: _camRayDir.x, y: _camRayDir.y, z: _camRayDir.z},
          );
          const camHit = world.castRay(
            camRay,
            desiredDist,
            true,
            undefined,
            undefined,
            undefined,
            body,
          );
          if (camHit) {
            const cToi = (camHit as any).timeOfImpact ?? (camHit as any).toi;
            if (typeof cToi === 'number' && cToi > 1.2 && cToi < desiredDist) {
              _camDesired
                .copy(s.pos)
                .addScaledVector(_camRayDir, Math.max(1.5, cToi - 0.45));
            }
          }
        } catch {
          // ignore
        }
      }

      if (s.snapCamera) {
        camera.position.copy(_camDesired);
        s.snapCamera = false;
      } else {
        camera.position.lerp(_camDesired, Math.min(1, 9.5 * dt));
      }

      if (s.shakeTimer > 0) {
        const dampShake = s.shakeAmplitude * Math.min(1, s.shakeTimer * 4.5);
        camera.position.x += (Math.random() - 0.5) * dampShake * 0.7;
        camera.position.y += (Math.random() - 0.5) * dampShake * 0.7;
      } else if (s.grounded && speedRatio > 0.86) {
        const micro = (speedRatio - 0.86) * 0.028;
        camera.position.y += Math.sin(state.clock.elapsedTime * 30) * micro;
      }

      _camLook
        .copy(s.pos)
        .addScaledVector(_fwd, 6.5)
        .addScaledVector(_vecB, 0.9);
      camera.up.lerp(_vecB, Math.min(1, 8 * dt));
      camera.lookAt(_camLook);
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      colliders={false}
      mass={1}
      type="dynamic"
      position={initialSpawn.pos}
      lockRotations
      ccd
      canSleep={false}
      linearDamping={0.06}>
      <BallCollider args={[VEHICLE_COLLIDER_RADIUS]} friction={0} restitution={0.05} />
      <group ref={orientGroupRef}>
        <group position={[0, -VEHICLE_COLLIDER_RADIUS, 0]}>
          <VehicleVisual
            vehicleId={vehicleId}
            color={vehicleColor}
            custom={vehicleCustom}
            envMode={level.isFreeDrive ? 'city' : 'sky'}
            worldId={level.worldId}
            cityWeather={cityWeather}
            motionRef={motionRef}
            telemetryRef={telemetryRef}
          />
          {/* Real Physical 3D SpotLight Projector Headlights & Dynamic Rear Brake PointLight (ZERO flat road triangles!) */}
          {level.isFreeDrive && CITY_ATMOSPHERES[cityWeather].headlightsOn && (
            <group>
              <spotLight
                ref={spotLeftRef}
                position={[-0.62, 0.62, -1.92]}
                angle={0.48}
                penumbra={0.62}
                distance={52}
                decay={1.4}
                intensity={cityWeather === 'night' ? 58 : cityWeather === 'rain' ? 42 : 26}
                color="#fff6df"
              />
              <object3D ref={spotLeftTargetRef} position={[-0.85, 0.0, -18]} />
              <spotLight
                ref={spotRightRef}
                position={[0.62, 0.62, -1.92]}
                angle={0.48}
                penumbra={0.62}
                distance={52}
                decay={1.4}
                intensity={cityWeather === 'night' ? 58 : cityWeather === 'rain' ? 42 : 26}
                color="#fff6df"
              />
              <object3D ref={spotRightTargetRef} position={[0.85, 0.0, -18]} />
            </group>
          )}
          {/* Dynamic Real Rear Brake / Reverse / Taillight Illumination on Bumper & Road */}
          <pointLight
            ref={rearBrakeLightRef}
            position={[0, 0.68, 2.35]}
            color="#ff2222"
            intensity={2.5}
            distance={12}
            decay={2}
          />
        </group>
      </group>
    </RigidBody>
  );
});

/** Interactive 360-degree Showcase & Dark Automotive Studio Garage Scene */
function ShowcaseScene({
  vehicleId,
  vehicleColor,
  vehicleCustom,
  graphicsQuality,
  isGarageView,
  orbitRef,
}: {
  vehicleId: VehicleId;
  vehicleColor: string;
  vehicleCustom: VehicleCustomization;
  graphicsQuality: GraphicsQuality;
  isGarageView: boolean;
  orbitRef: MutableRefObject<ShowcaseOrbitState>;
}) {
  const {camera} = useThree();
  const motionRef = useRef(createInitialVehicleMotion());
  const theme = WORLD_THEMES[1];

  useEffect(() => {
    camera.up.set(0, 1, 0);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = isGarageView ? 46 : 56;
      camera.updateProjectionMatrix();
    }
  }, [camera, isGarageView]);

  useFrame((_, delta) => {
    const o = orbitRef.current;
    if (!o.dragging && o.autoRotate) {
      o.yaw += delta * (isGarageView ? 0.24 : 0.18);
    }
    const dist = isGarageView
      ? THREE.MathUtils.clamp(o.distance, 3.0, 8.2)
      : 5.4;
    const pitch = THREE.MathUtils.clamp(o.pitch, 0.06, 1.15);
    const camX = Math.sin(o.yaw) * Math.cos(pitch) * dist;
    const camY = 0.65 + Math.sin(pitch) * dist;
    const camZ = Math.cos(o.yaw) * Math.cos(pitch) * dist;

    camera.position.lerp(_vecA.set(camX, camY, camZ), Math.min(1, 10 * delta));
    const lookX = isGarageView ? 0.0 : -0.95;
    camera.lookAt(lookX, 0.68, 0);
  });

  if (isGarageView) {
    return (
      <group>
        <ShowroomStage graphicsQuality={graphicsQuality} />
        <VehicleVisual
          vehicleId={vehicleId}
          color={vehicleColor}
          custom={vehicleCustom}
          envMode="studio"
          motionRef={motionRef}
        />
      </group>
    );
  }

  return (
    <group>
      <SkyScape theme={theme} centerPos={[0, 0, 0]} graphicsQuality={graphicsQuality} />
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <cylinderGeometry args={[4.4, 4.8, 0.7, 36]} />
        <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <cylinderGeometry args={[3.8, 3.8, 0.04, 36]} />
        <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.82, 4.05, 48]} />
        <meshStandardMaterial color="#06b6d4" emissive="#22d3ee" emissiveIntensity={1.6} />
      </mesh>
      <VehicleVisual
        vehicleId={vehicleId}
        color={vehicleColor}
        custom={vehicleCustom}
        envMode="sky"
        worldId={1}
        motionRef={motionRef}
      />
    </group>
  );
}

/** Sun directional light with smooth color/elevation transitions & soft PCF shadows. */
function SunLight({
  sunColor,
  sunIntensity,
  sunOffset,
  graphicsQuality,
}: {
  sunColor: string;
  sunIntensity: number;
  sunOffset: [number, number, number];
  graphicsQuality: GraphicsQuality;
}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();
  const shadowSize = graphicsQuality === 'high' ? 2048 : 1024;
  const smoothOffRef = useRef(new THREE.Vector3(sunOffset[0], sunOffset[1], sunOffset[2]));

  useFrame((_, delta) => {
    const light = lightRef.current;
    if (!light) return;
    const lerpT = Math.min(1, delta * 3.5);
    smoothOffRef.current.lerp(_vecA.set(sunOffset[0], sunOffset[1], sunOffset[2]), lerpT);
    _targetColA.set(sunColor);
    light.color.lerp(_targetColA, lerpT);
    light.intensity = THREE.MathUtils.lerp(light.intensity, sunIntensity, lerpT);

    camera.getWorldDirection(_sunForward);
    _sunFocus.copy(camera.position).addScaledVector(_sunForward, 18);

    light.position.set(
      _sunFocus.x + smoothOffRef.current.x * 0.45,
      _sunFocus.y + smoothOffRef.current.y * 0.45,
      _sunFocus.z + smoothOffRef.current.z * 0.45,
    );
    light.target.position.copy(_sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={sunIntensity}
      color={sunColor}
      castShadow={graphicsQuality !== 'low'}
      shadow-mapSize={[shadowSize, shadowSize]}
      shadow-radius={3}
      shadow-camera-near={1}
      shadow-camera-far={165}
      shadow-camera-left={-42}
      shadow-camera-right={42}
      shadow-camera-top={42}
      shadow-camera-bottom={-42}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
    />
  );
}

/** Syncs scene-wide PBR Image-Based Lighting (IBL) to the active world, metropolis weather, or studio. */
function SceneEnvironmentIBL({
  mode,
  worldId,
  cityWeather = 'daylight',
  exposure = 0.96,
}: {
  mode: 'studio' | 'sky' | 'city';
  worldId: 1 | 2 | 3 | 4 | 5;
  cityWeather?: CityWeatherMode;
  exposure?: number;
}) {
  const {scene, gl} = useThree();
  const envMap = useAutomotiveEnvMap(mode, worldId, cityWeather);
  useEffect(() => {
    scene.environment = envMap;
    return () => {
      scene.environment = null;
    };
  }, [scene, envMap]);

  useFrame((_, delta) => {
    gl.toneMappingExposure = THREE.MathUtils.lerp(
      gl.toneMappingExposure,
      exposure,
      Math.min(1, delta * 3.5),
    );
  });
  return null;
}

/** Smoothly interpolates Ambient, Hemisphere, Background & Fog colors during weather transitions. */
function SmoothAtmosphereRig({
  fogColor,
  fogNear,
  fogFar,
  ambientColor,
  ambientIntensity,
  hemiSkyColor,
  hemiGroundColor,
  hemiIntensity,
  disabled,
}: {
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  disabled: boolean;
}) {
  const {scene} = useThree();
  const ambRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);

  useFrame((_, delta) => {
    if (disabled) return;
    const t = Math.min(1, delta * 3.2);
    _targetColB.set(fogColor);
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(_targetColB, t);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(_targetColB, t);
      scene.fog.near = THREE.MathUtils.lerp(scene.fog.near, fogNear, t);
      scene.fog.far = THREE.MathUtils.lerp(scene.fog.far, fogFar, t);
    }
    if (ambRef.current) {
      _targetColC.set(ambientColor);
      ambRef.current.color.lerp(_targetColC, t);
      ambRef.current.intensity = THREE.MathUtils.lerp(
        ambRef.current.intensity,
        ambientIntensity,
        t,
      );
    }
    if (hemiRef.current) {
      _targetColC.set(hemiSkyColor);
      _targetColD.set(hemiGroundColor);
      hemiRef.current.color.lerp(_targetColC, t);
      hemiRef.current.groundColor.lerp(_targetColD, t);
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        hemiIntensity,
        t,
      );
    }
  });

  if (disabled) return null;
  return (
    <>
      <ambientLight ref={ambRef} color={ambientColor} intensity={ambientIntensity} />
      <hemisphereLight
        ref={hemiRef}
        color={hemiSkyColor}
        groundColor={hemiGroundColor}
        intensity={hemiIntensity}
      />
    </>
  );
}

function Scene({
  gameState,
  inputRef,
  exitChat,
  gameStateRef,
  level,
  vehicleId,
  vehicleColor,
  vehicleCustom,
  graphicsQuality,
  cityWeather,
  onCycleCityWeather,
  isGarageView,
  isPausedOverlay,
  cameraMode,
  onCycleCamera,
  telemetryRef,
  resetTriggerRef,
  camResetTriggerRef,
  showcaseOrbitRef,
  freeLookRef,
  initialCheckpointIdx,
  initialElapsedSec,
  onCheckpointHit,
  onLevelFinish,
  onMissionFailed,
  onVehicleDamaged,
  onTogglePause,
  onFeedback,
}: SceneProps) {
  const theme = WORLD_THEMES[level.worldId] ?? WORLD_THEMES[1];
  const cityAtmo = CITY_ATMOSPHERES[cityWeather];
  const movingMapRef = useRef<Map<string, MovingPlatformRuntime>>(new Map());
  const obstacleMapRef = useRef<Map<string, ObstacleRuntime>>(new Map());
  const playerPosRef = useRef<THREE.Vector3>(
    new THREE.Vector3(
      level.spawnPosition[0],
      level.spawnPosition[1],
      level.spawnPosition[2],
    ),
  );
  const trafficRuntimeRef = useRef<TrafficAgentRuntime[]>([]);
  const busRuntimeRef = useRef<BusRuntimeState[]>([]);
  const [activeCheckpoint, setActiveCheckpoint] = useState(initialCheckpointIdx);
  const particlesRef = useRef<ParticleSlot[]>(
    Array.from({length: PARTICLE_POOL_SIZE}, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      size: 0.25,
      color: '#ffffff',
    })),
  );

  useEffect(() => {
    setActiveCheckpoint(initialCheckpointIdx);
  }, [level.id, initialCheckpointIdx]);

  const handleCheckpoint = useCallback(
    (idx: number, elapsedSec: number) => {
      setActiveCheckpoint(idx);
      onCheckpointHit(idx, elapsedSec);
    },
    [onCheckpointHit],
  );

  const lastCancelRef = useRef(false);
  useFrame(() => {
    const cancelPressed = Boolean(inputRef.current?.actions.cancel);
    if (cancelPressed && !lastCancelRef.current) {
      const currentStatus = gameStateRef.current.status;
      if (currentStatus === 'PLAYING') {
        onTogglePause();
      } else if (currentStatus === 'START') {
        exitChat({}).catch(() => {});
      }
    }
    lastCancelRef.current = cancelPressed;
  });

  const skyCenter = useMemo<[number, number, number]>(() => {
    if (level.segments.length === 0) return [0, 0, 0];
    const mid = level.segments[Math.floor(level.segments.length / 2)];
    return [mid.position[0], 0, mid.position[2]];
  }, [level]);

  const isShowcase = gameState.status === 'START';
  const isMetropolis = !isShowcase && Boolean(level.isFreeDrive);

  return (
    <>
      <SceneEnvironmentIBL
        mode={isShowcase && isGarageView ? 'studio' : isMetropolis ? 'city' : 'sky'}
        worldId={level.worldId}
        cityWeather={cityWeather}
        exposure={isMetropolis ? cityAtmo.exposure : 0.96}
      />
      <color
        attach="background"
        args={[
          isShowcase && isGarageView
            ? '#070a10'
            : isMetropolis
              ? cityAtmo.fogColor
              : theme.fogColor,
        ]}
      />
      {!(isShowcase && isGarageView) && (
        <fog
          attach="fog"
          args={
            isMetropolis
              ? [cityAtmo.fogColor, cityAtmo.fogNear, cityAtmo.fogFar]
              : [theme.fogColor, theme.fogNear, theme.fogFar]
          }
        />
      )}

      {!(isShowcase && isGarageView) && (
        <>
          <SmoothAtmosphereRig
            fogColor={isMetropolis ? cityAtmo.fogColor : theme.fogColor}
            fogNear={isMetropolis ? cityAtmo.fogNear : theme.fogNear}
            fogFar={isMetropolis ? cityAtmo.fogFar : theme.fogFar}
            ambientColor={isMetropolis ? cityAtmo.ambientColor : theme.ambientColor}
            ambientIntensity={
              isMetropolis
                ? Math.max(getConfig('ambientIntensity'), cityAtmo.ambientIntensity)
                : Math.max(getConfig('ambientIntensity'), theme.ambientIntensity)
            }
            hemiSkyColor={isMetropolis ? cityAtmo.hemiSkyColor : theme.hemiSkyColor}
            hemiGroundColor={
              isMetropolis ? cityAtmo.hemiGroundColor : theme.hemiGroundColor
            }
            hemiIntensity={
              isMetropolis
                ? cityAtmo.hemiIntensity
                : Math.max(getConfig('hemiIntensity'), theme.hemiIntensity)
            }
            disabled={false}
          />
          <SunLight
            sunColor={isMetropolis ? cityAtmo.sunColor : theme.sunColor}
            sunIntensity={
              isMetropolis
                ? cityAtmo.sunIntensity
                : Math.max(getConfig('sunIntensity'), theme.sunIntensity)
            }
            sunOffset={isMetropolis ? cityAtmo.sunPosition : theme.sunPosition}
            graphicsQuality={graphicsQuality}
          />
        </>
      )}

      {isShowcase ? (
        <ShowcaseScene
          vehicleId={vehicleId}
          vehicleColor={vehicleColor}
          vehicleCustom={vehicleCustom}
          graphicsQuality={graphicsQuality}
          isGarageView={isGarageView}
          orbitRef={showcaseOrbitRef}
        />
      ) : (
        <group>
          {!isMetropolis && (
            <SkyScape
              theme={theme}
              centerPos={skyCenter}
              graphicsQuality={graphicsQuality}
            />
          )}
          <Physics
            key={`phys-${level.id}`}
            gravity={[0, getConfig('gravity'), 0]}
            timeStep={1 / 60}
            paused={isPausedOverlay || gameState.status !== 'PLAYING'}>
            {isMetropolis ? (
              <CityMetropolis
                level={level}
                weather={cityWeather}
                graphicsQuality={graphicsQuality}
                paused={isPausedOverlay || gameState.status !== 'PLAYING'}
                playerPosRef={playerPosRef}
                trafficRuntimeRef={trafficRuntimeRef}
                busRuntimeRef={busRuntimeRef}
              />
            ) : (
              <>
                <TrackCourse
                  level={level}
                  theme={theme}
                  movingMapRef={movingMapRef}
                  obstacleMapRef={obstacleMapRef}
                  paused={isPausedOverlay || gameState.status !== 'PLAYING'}
                  graphicsQuality={graphicsQuality}
                />
                <TrackGates level={level} activeCheckpoint={activeCheckpoint} />
              </>
            )}
            <PlayerVehicleRig
              inputRef={inputRef}
              enabled={gameState.status === 'PLAYING'}
              paused={isPausedOverlay}
              level={level}
              vehicleId={vehicleId}
              vehicleColor={vehicleColor}
              vehicleCustom={vehicleCustom}
              cityWeather={cityWeather}
              onCycleCityWeather={onCycleCityWeather}
              cameraMode={cameraMode}
              onCycleCamera={onCycleCamera}
              telemetryRef={telemetryRef}
              resetTriggerRef={resetTriggerRef}
              camResetTriggerRef={camResetTriggerRef}
              freeLookRef={freeLookRef}
              movingMapRef={movingMapRef}
              obstacleMapRef={obstacleMapRef}
              playerPosRef={playerPosRef}
              trafficRuntimeRef={trafficRuntimeRef}
              busRuntimeRef={busRuntimeRef}
              particlesRef={particlesRef}
              initialCheckpointIdx={initialCheckpointIdx}
              initialElapsedSec={initialElapsedSec}
              onCheckpointHit={handleCheckpoint}
              onLevelFinish={onLevelFinish}
              onMissionFailed={onMissionFailed}
              onVehicleDamaged={onVehicleDamaged}
              onTogglePause={onTogglePause}
              onFeedback={onFeedback}
            />
          </Physics>
          <ParticleEmitter
            particlesRef={particlesRef}
            paused={isPausedOverlay || gameState.status !== 'PLAYING'}
          />
          {/* Subtle Cinematic Bloom on Lights (Headlights, Brake Lights, Neon Signs, Streetlamps & Night Windows) on High Preset */}
          {graphicsQuality === 'high' && (
            <PostFxErrorBoundary>
              <EffectComposer multisampling={0}>
                <Bloom
                  mipmapBlur
                  luminanceThreshold={1.08}
                  luminanceSmoothing={0.28}
                  intensity={
                    isMetropolis &&
                    (cityWeather === 'night' || cityWeather === 'rain')
                      ? 0.5
                      : 0.25
                  }
                />
              </EffectComposer>
            </PostFxErrorBoundary>
          )}
        </group>
      )}
    </>
  );
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback(): React.ReactElement {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-300 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

class PostFxErrorBoundary extends Component<
  {readonly children: React.ReactNode},
  {readonly failed: boolean}
> {
  state = {failed: false};
  static getDerivedStateFromError() {
    return {failed: true};
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component<
  {readonly children: React.ReactNode},
  {readonly error: Error | null}
> {
  state: {readonly error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) {
      console.error(error);
    }
  }

  render(): React.ReactNode {
    const {error} = this.state;
    if (error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(error.message ?? '')) {
        throw error;
      }
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

export interface GameProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  level: LevelDefinition;
  vehicleId: VehicleId;
  vehicleColor: string;
  vehicleCustom: VehicleCustomization;
  graphicsQuality: GraphicsQuality;
  cityWeather: CityWeatherMode;
  onCycleCityWeather: () => void;
  isGarageView: boolean;
  isPausedOverlay: boolean;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  telemetryRef: MutableRefObject<HudTelemetry>;
  resetTriggerRef: MutableRefObject<number>;
  camResetTriggerRef: MutableRefObject<number>;
  showcaseOrbitRef: MutableRefObject<ShowcaseOrbitState>;
  initialCheckpointIdx: number;
  initialElapsedSec: number;
  onCheckpointHit: (cpIndex: number, elapsedSec: number) => void;
  onLevelFinish: (elapsedSec: number) => void;
  onMissionFailed: (elapsedSec: number) => void;
  onVehicleDamaged: (zone: keyof VehicleDamageState, amount: number) => void;
  onTogglePause: () => void;
  onFeedback: (ev: Omit<GameplayFeedbackEvent, 'id'>) => void;
}

/** Main 3D Canvas container for Skybound Rush. */
export function Game(props: GameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {
    enabled: true,
    externalInputRef: props.externalInputRef,
  });
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);

  // Right-Click (RMB) 360° Free-Look Orbit & Scroll-Wheel Zoom Controller across all camera modes
  const freeLookRef = useRef<GameplayFreeLookState>({
    dragging: false,
    yaw: 0,
    pitch: 0,
    zoomOffset: 0,
    active: false,
  });
  const rmbPrevRef = useRef<{x: number; y: number} | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 2) return;
      if (props.gameStateRef.current.status !== 'PLAYING') return;
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      freeLookRef.current.dragging = true;
      freeLookRef.current.active = true;
      rmbPrevRef.current = {x: e.clientX, y: e.clientY};
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!freeLookRef.current.dragging || !rmbPrevRef.current) return;
      const dx = e.clientX - rmbPrevRef.current.x;
      const dy = e.clientY - rmbPrevRef.current.y;
      rmbPrevRef.current = {x: e.clientX, y: e.clientY};
      freeLookRef.current.yaw -= dx * 0.0065;
      freeLookRef.current.pitch = THREE.MathUtils.clamp(
        freeLookRef.current.pitch + dy * 0.005,
        -0.72,
        1.02,
      );
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!freeLookRef.current.dragging) return;
      if (e.button === 2 || e.type === 'pointercancel' || e.type === 'blur') {
        freeLookRef.current.dragging = false;
        rmbPrevRef.current = null;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (props.gameStateRef.current.status !== 'PLAYING') return;
      freeLookRef.current.zoomOffset = THREE.MathUtils.clamp(
        freeLookRef.current.zoomOffset + e.deltaY * 0.003,
        -4.5,
        4.2,
      );
    };

    el.addEventListener('contextmenu', onContextMenu);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp as EventListener);
    el.addEventListener('wheel', onWheel, {passive: true});

    return () => {
      el.removeEventListener('contextmenu', onContextMenu);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onPointerUp as EventListener);
      el.removeEventListener('wheel', onWheel);
    };
  }, [props.gameStateRef]);

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown>) => {
      try {
        const renderer = new THREE.WebGLRenderer({
          ...defaultProps,
          antialias: props.graphicsQuality !== 'low',
          powerPreference: 'high-performance',
        });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.96;
        return renderer;
      } catch (err) {
        console.error(err);
        setWebGlAvailable(false);
        return new Promise<never>(() => {});
      }
    },
    [props.graphicsQuality],
  );

  const dpr: [number, number] =
    props.graphicsQuality === 'low'
      ? [0.75, 1]
      : props.graphicsQuality === 'medium'
        ? [1, 1.25]
        : [1, 1.75];

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            shadows={props.graphicsQuality !== 'low'}
            dpr={dpr}
            camera={DEFAULT_CANVAS_CAMERA}
            gl={createGlRenderer}
            className="w-full h-full block">
            <Suspense fallback={null}>
              <Scene {...props} inputRef={inputRef} freeLookRef={freeLookRef} />
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
