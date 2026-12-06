import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {CityWeatherMode, GraphicsQuality} from '../../types';
import {createSeededRandom} from '../../utils';
import {useSharedCarTextures} from '../AutomotiveAssets';
import {AVENUE_COORDS, CITY_ATMOSPHERES, ParkedCarSpec} from './cityMapData';
import {useCityPBRTextures} from './cityPBRTextures';
import type {BusRuntimeState} from './CityTransitBuses';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _qCar = new THREE.Quaternion();
const _qPart = new THREE.Quaternion();
const _eCar = new THREE.Euler(0, 0, 0, 'YXZ');
const _ePart = new THREE.Euler(0, 0, 0, 'YXZ');
const _vOff = new THREE.Vector3();

// Strict asphalt lane geometry (ROAD_WIDTH = 16 -> curbs at ave ± 7.72m, shoulder at ±7.2m)
const INNER_LANE_OFFSET = 2.15;
const OUTER_LANE_OFFSET = 5.55;
const HARD_CURB_EDGE = 7.05; // Hard curb boundary for AI lateral clamping
const TURN_ARC_RADIUS = 8.0 - OUTER_LANE_OFFSET; // 2.45m: inner tire stays >1.45m inside asphalt!

export type TrafficVehicleClass = 'sedan' | 'taxi' | 'coupe' | 'suv' | 'van' | 'truck';

export interface TrafficAgentRuntime {
  id: number;
  kind: 'traffic' | 'parked';
  vehicleClass: TrafficVehicleClass;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  braking: boolean;
  halfW: number;
  halfL: number;
  // Two-way mutable damage state updated directly on player collision
  damage: number; // 0..1
  frontDmg: number;
  rearDmg: number;
  sideDmg: number;
  recoilVx: number;
  recoilVz: number;
  recoilYawVel: number;
  offsetX: number;
  offsetZ: number;
  offsetYaw: number;
  dentPitch: number;
  dentRoll: number;
  hitFlash: number;
}

function setCarSubpart(
  mesh: THREE.InstancedMesh,
  idx: number,
  cx: number,
  cy: number,
  cz: number,
  yaw: number,
  pitch: number,
  roll: number,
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
  _eCar.set(pitch, yaw, roll, 'YXZ');
  _qCar.setFromEuler(_eCar);
  _vOff.set(lx, ly, lz).applyQuaternion(_qCar);

  _ePart.set(rx, ry, rz, 'YXZ');
  _qPart.setFromEuler(_ePart);
  _qCar.multiply(_qPart);

  _dummy.position.set(cx + _vOff.x, cy + _vOff.y, cz + _vOff.z);
  _dummy.quaternion.copy(_qCar);
  _dummy.scale.set(sx, sy, sz);
  _dummy.updateMatrix();
  mesh.setMatrixAt(idx, _dummy.matrix);
  if (color) {
    _color.set(color);
    mesh.setColorAt(idx, _color);
  }
}

/**
 * Multi-Part Realistic 3D AI Traffic + Off-Street Parked Vehicles with FULL TWO-WAY DAMAGE.
 * - Strict Road-Lane Locking: Every traffic car stays 100% inside the asphalt lanes between
 *   the yellow centerline and white shoulder line, with hard curb bounds so vehicles NEVER
 *   drive onto or clip grey pedestrian footpaths.
 * - Smooth Intersection Right-Turns on outer lanes with blinking amber turn signals.
 * - Real 3D Emissive LED Headlight Projectors & Brake/Taillight Bars (zero flat road decals).
 */
export const MultiPartCityVehicles = React.memo(function MultiPartCityVehicles({
  weather,
  graphicsQuality,
  paused,
  parkedList,
  playerPosRef,
  trafficRuntimeRef,
  busRuntimeRef,
}: {
  weather: CityWeatherMode;
  graphicsQuality: GraphicsQuality;
  paused: boolean;
  parkedList: ParkedCarSpec[];
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  trafficRuntimeRef: React.MutableRefObject<TrafficAgentRuntime[]>;
  busRuntimeRef: React.MutableRefObject<BusRuntimeState[]>;
}) {
  const atmo = CITY_ATMOSPHERES[weather];
  const {lampPoolTex, taxiSignTex} = useCityPBRTextures();
  const {plateTex, scratchTex} = useSharedCarTextures();

  // Heavy multi-lane city traffic density across all 6x6 avenues in both directions
  const trafficCount =
    graphicsQuality === 'low' ? 32 : graphicsQuality === 'medium' ? 52 : 72;
  const maxParked = Math.min(parkedList.length, graphicsQuality === 'low' ? 20 : 48);
  const totalVehicles = trafficCount + maxParked;

  // Multi-part instanced layers (zero flat beam triangles on the road!)
  const chassisRef = useRef<THREE.InstancedMesh>(null);
  const hoodRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const glassRef = useRef<THREE.InstancedMesh>(null);
  const frontBumperRef = useRef<THREE.InstancedMesh>(null);
  const rearBumperRef = useRef<THREE.InstancedMesh>(null);
  const mirrorRef = useRef<THREE.InstancedMesh>(null);
  const plateRef = useRef<THREE.InstancedMesh>(null);
  const wheelTireRef = useRef<THREE.InstancedMesh>(null);
  const wheelRimRef = useRef<THREE.InstancedMesh>(null);
  const headLightRef = useRef<THREE.InstancedMesh>(null);
  const tailLightRef = useRef<THREE.InstancedMesh>(null);
  const turnSignalRef = useRef<THREE.InstancedMesh>(null);
  const taxiSignRef = useRef<THREE.InstancedMesh>(null);
  const dmgScuffRef = useRef<THREE.InstancedMesh>(null);
  const smokeRef = useRef<THREE.InstancedMesh>(null);

  // 3-aspect traffic signal materials
  const nsRedRef = useRef<THREE.MeshStandardMaterial>(null);
  const nsAmberRef = useRef<THREE.MeshStandardMaterial>(null);
  const nsGreenRef = useRef<THREE.MeshStandardMaterial>(null);
  const ewRedRef = useRef<THREE.MeshStandardMaterial>(null);
  const ewAmberRef = useRef<THREE.MeshStandardMaterial>(null);
  const ewGreenRef = useRef<THREE.MeshStandardMaterial>(null);

  interface InternalAgent {
    kind: 'traffic' | 'parked';
    vehicleClass: TrafficVehicleClass;
    axis: 'x' | 'z';
    dir: 1 | -1;
    aveCoord: number;
    laneMag: number; // INNER_LANE_OFFSET (2.15) or OUTER_LANE_OFFSET (5.55)
    laneCoord: number;
    pos: number;
    fixedX: number;
    fixedY: number;
    fixedZ: number;
    fixedYaw: number;
    speed: number;
    baseSpeed: number;
    wheelSpin: number;
    braking: boolean;
    turning: boolean;
    turnProgress: number; // 0..1 along PI/2 arc
    turnInterAx: number;
    turnInterAz: number;
    wantsRightTurn: boolean;
    lastTurnInter: number;
    color: string;
    cargoColor: string;
  }

  const agentsRef = useRef<InternalAgent[]>([]);

  useEffect(() => {
    const rng = createSeededRandom(2026);
    const carPalette = [
      '#dde4ec',
      '#1e293b',
      '#a81c2c',
      '#1d4ed8',
      '#c97a16',
      '#0f766e',
      '#475569',
      '#f1f5f9',
      '#334155',
    ];
    const truckPalette = ['#b91c1c', '#1e40af', '#d97706', '#047857', '#334155'];
    const list: InternalAgent[] = [];
    const rtList: TrafficAgentRuntime[] = [];

    for (let i = 0; i < trafficCount; i++) {
      const axis = i % 2 === 0 ? 'z' : 'x';
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const ave = AVENUE_COORDS[Math.floor(i / 2) % AVENUE_COORDS.length];
      const isPortAve = ave <= -144 || ave >= 144;
      const vClass: TrafficVehicleClass =
        isPortAve && i % 7 === 0
          ? 'truck'
          : i % 6 === 0
            ? 'taxi'
            : i % 5 === 0
              ? 'van'
              : i % 3 === 1
                ? 'suv'
                : i % 3 === 2
                  ? 'coupe'
                  : 'sedan';

      // Strictly centered in inner (±2.15m) or outer (±5.55m) asphalt lanes
      const laneMag =
        vClass === 'truck' || vClass === 'van'
          ? OUTER_LANE_OFFSET
          : i % 2 === 0
            ? INNER_LANE_OFFSET
            : OUTER_LANE_OFFSET;
      const signedLane =
        axis === 'z'
          ? dir === -1
            ? laneMag
            : -laneMag
          : dir === 1
            ? laneMag
            : -laneMag;
      const laneCoord = ave + signedLane;
      const slot = Math.floor(i / 12);
      const baseSpeed =
        vClass === 'truck'
          ? 7.8 + rng() * 2.4
          : vClass === 'van'
            ? 9.2 + rng() * 2.8
            : vClass === 'taxi'
              ? 11.4 + rng() * 4.4
              : 10.5 + rng() * 4.8;

      list.push({
        kind: 'traffic',
        vehicleClass: vClass,
        axis,
        dir,
        aveCoord: ave,
        laneMag,
        laneCoord,
        pos: -222 + ((slot * 68 + (i % 12) * 19 + rng() * 14) % 444),
        fixedX: 0,
        fixedY: 0.02,
        fixedZ: 0,
        fixedYaw: 0,
        speed: baseSpeed,
        baseSpeed,
        wheelSpin: rng() * 6,
        braking: false,
        turning: false,
        turnProgress: 0,
        turnInterAx: 0,
        turnInterAz: 0,
        wantsRightTurn: laneMag === OUTER_LANE_OFFSET && vClass !== 'truck' && i % 2 === 0,
        lastTurnInter: -9999,
        color:
          vClass === 'taxi'
            ? '#eab308'
            : vClass === 'van'
              ? '#f1f5f9'
              : vClass === 'truck'
                ? truckPalette[i % truckPalette.length]
                : carPalette[Math.floor(rng() * carPalette.length)],
        cargoColor: truckPalette[(i + 2) % truckPalette.length],
      });

      rtList.push({
        id: i,
        kind: 'traffic',
        vehicleClass: vClass,
        x: 0,
        y: 0.65,
        z: 0,
        vx: 0,
        vz: 0,
        yaw: 0,
        speed: baseSpeed,
        braking: false,
        halfW: vClass === 'truck' ? 1.15 : 0.94,
        halfL: vClass === 'truck' ? 3.45 : vClass === 'van' ? 2.48 : 2.15,
        damage: 0,
        frontDmg: 0,
        rearDmg: 0,
        sideDmg: 0,
        recoilVx: 0,
        recoilVz: 0,
        recoilYawVel: 0,
        offsetX: 0,
        offsetZ: 0,
        offsetYaw: 0,
        dentPitch: 0,
        dentRoll: 0,
        hitFlash: 0,
      });
    }

    // Add off-street parked vehicles (Underground Garage bays, Villa driveways, Industrial aprons)
    for (let p = 0; p < maxParked; p++) {
      const pc = parkedList[p];
      list.push({
        kind: 'parked',
        vehicleClass: pc.bodyStyle,
        axis: 'x',
        dir: 1,
        aveCoord: 0,
        laneMag: 0,
        laneCoord: 0,
        pos: 0,
        fixedX: pc.x,
        fixedY: pc.y,
        fixedZ: pc.z,
        fixedYaw: pc.rotY,
        speed: 0,
        baseSpeed: 0,
        wheelSpin: 0,
        braking: false,
        turning: false,
        turnProgress: 0,
        turnInterAx: 0,
        turnInterAz: 0,
        wantsRightTurn: false,
        lastTurnInter: -9999,
        color: pc.color,
        cargoColor: pc.color,
      });
      rtList.push({
        id: trafficCount + p,
        kind: 'parked',
        vehicleClass: pc.bodyStyle,
        x: pc.x,
        y: pc.y + 0.62,
        z: pc.z,
        vx: 0,
        vz: 0,
        yaw: pc.rotY,
        speed: 0,
        braking: false,
        halfW: 0.94,
        halfL: 2.14,
        damage: 0,
        frontDmg: 0,
        rearDmg: 0,
        sideDmg: 0,
        recoilVx: 0,
        recoilVz: 0,
        recoilYawVel: 0,
        offsetX: 0,
        offsetZ: 0,
        offsetYaw: 0,
        dentPitch: 0,
        dentRoll: 0,
        hitFlash: 0,
      });
    }

    agentsRef.current = list;
    trafficRuntimeRef.current = rtList;
  }, [trafficCount, maxParked, parkedList, trafficRuntimeRef]);

  const intersections = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (const ax of [-144, -48, 48, 144]) {
      for (const az of [-144, -48, 48, 144]) {
        pts.push([ax, az]);
      }
    }
    return pts;
  }, []);

  useFrame((state, delta) => {
    const dt = paused ? 0 : Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const blinkOn = Math.sin(t * 10) > 0;

    const cycle = t % 14;
    const nsGreen = cycle < 5.8;
    const nsYellow = cycle >= 5.8 && cycle < 7;
    const ewGreen = cycle >= 7 && cycle < 12.8;
    const ewYellow = cycle >= 12.8;

    if (nsRedRef.current) nsRedRef.current.emissiveIntensity = !nsGreen && !nsYellow ? 3.2 : 0.05;
    if (nsAmberRef.current) nsAmberRef.current.emissiveIntensity = nsYellow ? 3.2 : 0.05;
    if (nsGreenRef.current) nsGreenRef.current.emissiveIntensity = nsGreen ? 3.2 : 0.05;
    if (ewRedRef.current) ewRedRef.current.emissiveIntensity = !ewGreen && !ewYellow ? 3.2 : 0.05;
    if (ewAmberRef.current) ewAmberRef.current.emissiveIntensity = ewYellow ? 3.2 : 0.05;
    if (ewGreenRef.current) ewGreenRef.current.emissiveIntensity = ewGreen ? 3.2 : 0.05;

    const chM = chassisRef.current;
    const hoodM = hoodRef.current;
    const roofM = roofRef.current;
    const glassM = glassRef.current;
    const fBumM = frontBumperRef.current;
    const rBumM = rearBumperRef.current;
    const mirM = mirrorRef.current;
    const pltM = plateRef.current;
    const tireM = wheelTireRef.current;
    const rimM = wheelRimRef.current;
    const headM = headLightRef.current;
    const tailM = tailLightRef.current;
    const turnM = turnSignalRef.current;
    const taxiM = taxiSignRef.current;
    const scuffM = dmgScuffRef.current;
    const smokeM = smokeRef.current;

    if (
      !chM ||
      !hoodM ||
      !roofM ||
      !glassM ||
      !fBumM ||
      !rBumM ||
      !mirM ||
      !pltM ||
      !tireM ||
      !rimM ||
      !headM ||
      !tailM ||
      !turnM ||
      !taxiM ||
      !scuffM ||
      !smokeM
    ) {
      return;
    }

    const pPos = playerPosRef.current;
    const agents = agentsRef.current;
    const rtArr = trafficRuntimeRef.current;

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const rt = rtArr[i];
      if (!rt) continue;

      if (dt > 0) {
        rt.offsetX += rt.recoilVx * dt;
        rt.offsetZ += rt.recoilVz * dt;
        rt.offsetYaw += rt.recoilYawVel * dt;
        const damp = Math.exp(-4.5 * dt);
        rt.recoilVx *= damp;
        rt.recoilVz *= damp;
        rt.recoilYawVel *= damp;
        if (rt.hitFlash > 0) rt.hitFlash = Math.max(0, rt.hitFlash - dt * 2);

        // If moving traffic took a minor bump, smoothly re-center it into its legal asphalt lane
        if (a.kind === 'traffic' && rt.damage <= 0.55) {
          rt.offsetX = THREE.MathUtils.lerp(rt.offsetX, 0, Math.min(1, 2.2 * dt));
          rt.offsetZ = THREE.MathUtils.lerp(rt.offsetZ, 0, Math.min(1, 2.2 * dt));
          rt.offsetYaw = THREE.MathUtils.lerp(rt.offsetYaw, 0, Math.min(1, 2.6 * dt));
        }
      }

      let cx = a.fixedX + rt.offsetX;
      let cy = a.fixedY;
      let cz = a.fixedZ + rt.offsetZ;
      let yaw = a.fixedYaw + rt.offsetYaw;
      let signalingRight = false;

      if (a.kind === 'traffic') {
        cy = 0.02;
        const isWrecked = rt.damage > 0.55;

        if (a.turning && !isWrecked) {
          // Smooth 90-degree right turn strictly on asphalt (R = 2.45m around curb corner)
          signalingRight = true;
          const turnSpeed = Math.min(a.baseSpeed * 0.58, 6.2);
          a.speed = THREE.MathUtils.lerp(a.speed, turnSpeed, Math.min(1, 5 * dt));
          a.wheelSpin -= (a.speed / 0.35) * dt;
          const arcLen = Math.PI * 0.5 * TURN_ARC_RADIUS;
          a.turnProgress += (a.speed * dt) / arcLen;
          const theta = Math.min(1, a.turnProgress) * Math.PI * 0.5;
          const ax = a.turnInterAx;
          const az = a.turnInterAz;
          const R = TURN_ARC_RADIUS;

          if (a.axis === 'z' && a.dir === -1) {
            // Northbound -> Eastbound (corner at ax+8, az+8)
            cx = ax + 8.0 - R * Math.cos(theta);
            cz = az + 8.0 - R * Math.sin(theta);
            yaw = -theta;
          } else if (a.axis === 'x' && a.dir === 1) {
            // Eastbound -> Southbound (corner at ax-8, az+8)
            cx = ax - 8.0 + R * Math.sin(theta);
            cz = az + 8.0 - R * Math.cos(theta);
            yaw = -Math.PI * 0.5 - theta;
          } else if (a.axis === 'z' && a.dir === 1) {
            // Southbound -> Westbound (corner at ax-8, az-8)
            cx = ax - 8.0 + R * Math.cos(theta);
            cz = az - 8.0 + R * Math.sin(theta);
            yaw = Math.PI - theta;
          } else {
            // Westbound -> Northbound (corner at ax+8, az-8)
            cx = ax + 8.0 - R * Math.sin(theta);
            cz = az - 8.0 + R * Math.cos(theta);
            yaw = Math.PI * 0.5 - theta;
          }

          if (a.turnProgress >= 1) {
            // Complete transition onto the perpendicular avenue's outer right lane
            a.turning = false;
            a.turnProgress = 0;
            if (a.axis === 'z' && a.dir === -1) {
              a.axis = 'x';
              a.dir = 1;
              a.aveCoord = az;
              a.laneCoord = az + OUTER_LANE_OFFSET;
              a.pos = ax + 8.0;
              a.lastTurnInter = ax;
            } else if (a.axis === 'x' && a.dir === 1) {
              a.axis = 'z';
              a.dir = 1;
              a.aveCoord = ax;
              a.laneCoord = ax - OUTER_LANE_OFFSET;
              a.pos = az + 8.0;
              a.lastTurnInter = az;
            } else if (a.axis === 'z' && a.dir === 1) {
              a.axis = 'x';
              a.dir = -1;
              a.aveCoord = az;
              a.laneCoord = az - OUTER_LANE_OFFSET;
              a.pos = ax - 8.0;
              a.lastTurnInter = ax;
            } else {
              a.axis = 'z';
              a.dir = -1;
              a.aveCoord = ax;
              a.laneCoord = ax + OUTER_LANE_OFFSET;
              a.pos = az - 8.0;
              a.lastTurnInter = az;
            }
            a.wantsRightTurn = ((i + Math.floor(t)) % 3) === 0;
          }

          rt.vx = -Math.sin(yaw) * a.speed;
          rt.vz = -Math.cos(yaw) * a.speed;
          rt.speed = a.speed;
          rt.braking = false;
        } else {
          // Straight avenue lane-locked driving
          let targetSpd = isWrecked ? 0 : a.baseSpeed * (1 - rt.damage * 0.45);
          const isGreen = a.axis === 'z' ? nsGreen : ewGreen;

          // Check upcoming intersection for red light OR smooth right-turn trigger
          for (let k = 0; k < AVENUE_COORDS.length; k++) {
            const interCoord = AVENUE_COORDS[k];
            const distToInter = (interCoord - a.pos) * a.dir;
            if (!isGreen && distToInter > 9.6 && distToInter < 18.5) {
              targetSpd = 0;
              break;
            }
            // Pre-turn blinker & smooth right turn initiation at inner intersections (-144..+144)
            if (
              a.wantsRightTurn &&
              !isWrecked &&
              a.laneMag === OUTER_LANE_OFFSET &&
              Math.abs(interCoord) <= 144 &&
              Math.abs(a.aveCoord) <= 144 &&
              interCoord !== a.lastTurnInter
            ) {
              if (distToInter > 8.0 && distToInter < 24) {
                signalingRight = true;
                targetSpd = Math.min(targetSpd, 7.2);
              }
              if (isGreen && distToInter >= 7.2 && distToInter <= 8.6) {
                a.turning = true;
                a.turnProgress = 0;
                a.turnInterAx = a.axis === 'z' ? a.aveCoord : interCoord;
                a.turnInterAz = a.axis === 'z' ? interCoord : a.aveCoord;
                break;
              }
            }
          }

          // Safe inter-vehicle spacing behind other traffic AND scheduled City Transit Buses
          if (targetSpd > 0) {
            for (let j = 0; j < trafficCount; j++) {
              if (i === j) continue;
              const b = agents[j];
              if (
                !b.turning &&
                b.axis === a.axis &&
                b.dir === a.dir &&
                Math.abs(b.laneCoord - a.laneCoord) < 2.0
              ) {
                const gap = (b.pos - a.pos) * a.dir;
                const minGap = a.vehicleClass === 'truck' ? 20 : 15.5;
                if (gap > 0 && gap < minGap) {
                  targetSpd = Math.min(targetSpd, gap < 10.2 ? 0 : b.speed * 0.85);
                }
              }
            }
            // Yield cleanly behind City Transit Buses in the same lane
            const buses = busRuntimeRef.current;
            for (let bi = 0; bi < buses.length; bi++) {
              const bus = buses[bi];
              if (
                bus.axis === a.axis &&
                bus.dir === a.dir &&
                Math.abs(bus.laneCoord - a.laneCoord) < 2.4
              ) {
                const gap = (bus.pos - a.pos) * a.dir;
                if (gap > 0 && gap < 22) {
                  targetSpd = Math.min(targetSpd, gap < 13.5 ? 0 : bus.speed * 0.85);
                }
              }
            }
          }

          // Yield smoothly if player vehicle is directly ahead in our lane
          const wx = a.axis === 'z' ? a.laneCoord : a.pos;
          const wz = a.axis === 'z' ? a.pos : a.laneCoord;
          const dxP = pPos.x - wx;
          const dzP = pPos.z - wz;
          if (Math.abs(pPos.y) < 3.0) {
            const fwdDist = a.axis === 'z' ? dzP * a.dir : dxP * a.dir;
            const latDist = Math.abs(a.axis === 'z' ? dxP : dzP);
            if (fwdDist > 0 && fwdDist < 14 && latDist < 3.1) {
              targetSpd = 0;
            }
          }

          const prevSpd = a.speed;
          a.speed = THREE.MathUtils.lerp(
            a.speed,
            targetSpd,
            Math.min(1, (targetSpd < a.speed ? 6.5 : 3.2) * dt),
          );
          a.braking = targetSpd < prevSpd - 0.35 || a.speed < 0.8 || isWrecked;
          a.pos += a.dir * a.speed * dt;
          a.wheelSpin -= (a.speed / 0.35) * dt;

          if (a.pos > 246 || a.pos < -246) {
            a.pos = a.pos > 246 ? -246 : 246;
            a.lastTurnInter = -9999;
            rt.damage = 0;
            rt.frontDmg = 0;
            rt.rearDmg = 0;
            rt.sideDmg = 0;
            rt.offsetX = 0;
            rt.offsetZ = 0;
            rt.offsetYaw = 0;
            rt.dentPitch = 0;
            rt.dentRoll = 0;
          }

          // HARD CURB BOUNDARY CLAMP: mathematically guarantees ZERO traffic ever drives onto grey footpaths!
          const maxLatFromCenter = HARD_CURB_EDGE - rt.halfW;
          const rawLat =
            a.laneCoord - a.aveCoord + (a.axis === 'z' ? rt.offsetX : rt.offsetZ);
          const clampedLat = THREE.MathUtils.clamp(
            rawLat,
            -maxLatFromCenter,
            maxLatFromCenter,
          );
          if (a.axis === 'z') {
            cx = a.aveCoord + clampedLat;
            cz = a.pos + rt.offsetZ;
            // Sync clamped offset so car bounces cleanly off the curb instead of penetrating sidewalk
            if (rawLat !== clampedLat) {
              rt.offsetX = clampedLat - (a.laneCoord - a.aveCoord);
              rt.recoilVx *= -0.35;
            }
          } else {
            cx = a.pos + rt.offsetX;
            cz = a.aveCoord + clampedLat;
            if (rawLat !== clampedLat) {
              rt.offsetZ = clampedLat - (a.laneCoord - a.aveCoord);
              rt.recoilVz *= -0.35;
            }
          }

          const baseYaw =
            a.axis === 'z'
              ? a.dir === -1
                ? 0
                : Math.PI
              : a.dir === 1
                ? -Math.PI * 0.5
                : Math.PI * 0.5;
          yaw = baseYaw + rt.offsetYaw;

          rt.vx = a.axis === 'x' ? a.dir * a.speed : 0;
          rt.vz = a.axis === 'z' ? a.dir * a.speed : 0;
          rt.speed = a.speed;
          rt.braking = a.braking;
        }
      }

      rt.x = cx;
      rt.y = cy + 0.62;
      rt.z = cz;
      rt.yaw = yaw;

      // Distinct vehicle class proportions
      const isTruck = a.vehicleClass === 'truck';
      const isVan = a.vehicleClass === 'van';
      const isSuv = a.vehicleClass === 'suv';
      const isCoupe = a.vehicleClass === 'coupe';

      const w = isTruck ? 2.24 : isVan ? 2.02 : isSuv ? 1.96 : 1.84;
      const l = isTruck ? 6.8 : isVan ? 4.9 : isSuv ? 4.46 : isCoupe ? 4.02 : 4.32;
      const bodyH = isTruck ? 0.84 : isVan ? 1.04 : isSuv ? 0.65 : isCoupe ? 0.48 : 0.54;
      const wheelR = isTruck ? 0.45 : isSuv ? 0.39 : 0.34;

      const dmg = rt.damage;
      const pitch = rt.dentPitch;
      const roll = rt.dentRoll;
      const crushL = 1 - (rt.frontDmg + rt.rearDmg) * 0.06;
      const crushW = 1 - rt.sideDmg * 0.05;

      // 1. Main Sculpted Lower Body Shell
      setCarSubpart(
        chM,
        i,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        0,
        wheelR + bodyH * 0.48,
        0,
        0,
        0,
        0,
        w * crushW,
        bodyH,
        l * crushL,
        a.color,
      );

      // 2. Separate Sculpted Hood / Port Truck Cab
      if (isTruck) {
        setCarSubpart(
          hoodM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + 1.12,
          -l * 0.34,
          -rt.frontDmg * 0.14,
          0,
          rt.frontDmg * 0.06,
          w * 0.94,
          1.45,
          1.85,
          a.color,
        );
      } else {
        setCarSubpart(
          hoodM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + bodyH * 0.92 + rt.frontDmg * 0.09,
          -l * 0.28,
          0.07 - rt.frontDmg * 0.24,
          0,
          rt.frontDmg * 0.08,
          w * 0.88,
          0.14,
          isVan ? 0.85 : 1.38,
          a.color,
        );
      }

      // 3. Roof / Upper Cargo Container
      if (isTruck) {
        setCarSubpart(
          roofM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + 1.65,
          0.92,
          0,
          0,
          rt.sideDmg * 0.05,
          w * 0.98,
          2.25,
          4.7,
          a.cargoColor,
        );
      } else if (isVan) {
        setCarSubpart(
          roofM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + bodyH + 0.56,
          0.35,
          0,
          0,
          0,
          w * 0.94,
          1.08,
          3.42,
          a.color,
        );
      } else {
        setCarSubpart(
          roofM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + bodyH + (isSuv ? 0.52 : 0.44),
          isCoupe ? 0.22 : 0.14,
          0,
          0,
          0,
          w * 0.78,
          0.11,
          isSuv ? 2.4 : isCoupe ? 1.45 : 1.78,
          a.color,
        );
      }

      // 4. Reflective Cabin Glass
      setCarSubpart(
        glassM,
        i,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        0,
        isTruck
          ? wheelR + 1.42
          : wheelR + bodyH + (isVan ? 0.44 : isSuv ? 0.26 : 0.21),
        isTruck ? -l * 0.34 : isVan ? -1.45 : isCoupe ? 0.22 : 0.14,
        0,
        0,
        0,
        w * (isTruck ? 0.96 : 0.81),
        isTruck ? 0.62 : isVan ? 0.68 : isSuv ? 0.46 : 0.4,
        isTruck ? 1.55 : isVan ? 0.95 : isSuv ? 2.55 : isCoupe ? 1.75 : 2.15,
        rt.frontDmg > 0.35 ? '#475569' : '#0f1a29',
      );

      // 5. Front & Rear Molded Bumpers
      setCarSubpart(
        fBumM,
        i,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        0,
        wheelR * 0.82 - rt.frontDmg * 0.08,
        -l * 0.5 + rt.frontDmg * 0.12,
        rt.frontDmg * 0.18,
        0,
        rt.frontDmg * 0.12,
        w * 0.98,
        0.24,
        0.26,
        '#181d26',
      );
      setCarSubpart(
        rBumM,
        i,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        0,
        wheelR * 0.86 - rt.rearDmg * 0.08,
        l * 0.5 - rt.rearDmg * 0.12,
        -rt.rearDmg * 0.16,
        0,
        -rt.rearDmg * 0.12,
        w * 0.98,
        0.26,
        0.26,
        '#181d26',
      );

      // 6. Side Mirrors
      const mirZ = isTruck ? -l * 0.36 : isVan ? -1.45 : -0.58;
      const mirY = isTruck ? wheelR + 1.32 : wheelR + bodyH + 0.08;
      setCarSubpart(
        mirM,
        i * 2,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        -w * 0.55,
        mirY,
        mirZ,
        0,
        0,
        0,
        0.16,
        0.1,
        0.12,
        a.color,
      );
      setCarSubpart(
        mirM,
        i * 2 + 1,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        w * 0.55,
        mirY,
        mirZ,
        0,
        0,
        0,
        0.16,
        0.1,
        0.12,
        a.color,
      );

      // 7. Rear License Plate
      setCarSubpart(
        pltM,
        i,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        0,
        wheelR + 0.2,
        l * 0.515 - rt.rearDmg * 0.12,
        0,
        0,
        0,
        0.44,
        0.12,
        0.02,
      );

      // 8. Four Individual Spinning Rubber Tires + Alloy Rims
      const wOffX = w * 0.48;
      const wOffZ = l * 0.31;
      const wCoords: [number, number][] = [
        [-wOffX, -wOffZ],
        [wOffX, -wOffZ],
        [-wOffX, wOffZ],
        [wOffX, wOffZ],
      ];
      for (let wi = 0; wi < 4; wi++) {
        const [lx, lz] = wCoords[wi];
        setCarSubpart(
          tireM,
          i * 4 + wi,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          lx,
          wheelR,
          lz,
          a.wheelSpin,
          0,
          Math.PI * 0.5,
          wheelR,
          0.25,
          wheelR,
        );
        setCarSubpart(
          rimM,
          i * 4 + wi,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          lx + (lx < 0 ? -0.02 : 0.02),
          wheelR,
          lz,
          a.wheelSpin,
          0,
          Math.PI * 0.5,
          wheelR * 0.62,
          0.24,
          wheelR * 0.62,
        );
      }

      // 9. Recessed 3D Emissive LED Projector Headlights (NO flat road triangles!)
      const headFlicker =
        rt.frontDmg > 0.35 ? (Math.sin(t * 28 + i * 3) > 0.4 ? 1 : 0) : 1;
      const headActive = a.kind === 'traffic' && headFlicker > 0;
      setCarSubpart(
        headM,
        i * 2,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        -w * 0.34,
        wheelR + bodyH * 0.48,
        -l * 0.504,
        0,
        0,
        0,
        0.34,
        0.12,
        0.055,
        headActive ? '#fff9e6' : '#2c3645',
      );
      setCarSubpart(
        headM,
        i * 2 + 1,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        w * 0.34,
        wheelR + bodyH * 0.48,
        -l * 0.504,
        0,
        0,
        0,
        0.34,
        0.12,
        0.055,
        headActive && rt.frontDmg < 0.6 ? '#fff9e6' : '#2c3645',
      );

      // 10. Sculpted Red LED Taillight & Reactive Brake-Light Clusters (NO flat road triangles!)
      const tailFlicker =
        rt.rearDmg > 0.4 ? (Math.sin(t * 24 + i) > 0.35 ? 1 : 0) : 1;
      const tailCol =
        a.kind === 'parked'
          ? '#4a1212'
          : a.braking && tailFlicker
            ? '#ff2020'
            : atmo.streetLightsOn && tailFlicker
              ? '#c81e1e'
              : '#6b1414';
      setCarSubpart(
        tailM,
        i * 2,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        -w * 0.35,
        wheelR + bodyH * 0.52,
        l * 0.504,
        0,
        0,
        0,
        0.38,
        a.braking ? 0.15 : 0.1,
        0.055,
        tailCol,
      );
      setCarSubpart(
        tailM,
        i * 2 + 1,
        cx,
        cy,
        cz,
        yaw,
        pitch,
        roll,
        w * 0.35,
        wheelR + bodyH * 0.52,
        l * 0.504,
        0,
        0,
        0,
        0.38,
        a.braking ? 0.15 : 0.1,
        0.055,
        rt.rearDmg > 0.65 ? '#261414' : tailCol,
      );

      // 11. Blinking Amber Right Turn Signal & Glowing Roof TAXI Sign
      if (signalingRight && blinkOn) {
        setCarSubpart(
          turnM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          w * 0.44,
          wheelR + bodyH * 0.42,
          l * 0.508,
          0,
          0,
          0,
          0.16,
          0.08,
          0.05,
          '#fbbf24',
        );
      } else {
        setCarSubpart(turnM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
      }

      if (a.vehicleClass === 'taxi') {
        setCarSubpart(
          taxiM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + bodyH + 0.62,
          0.1,
          0,
          0,
          0,
          0.54,
          0.22,
          0.24,
        );
      } else {
        setCarSubpart(taxiM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
      }

      // 12. Dark Scorch / Paint-Scrape Damage Decal Overlay on Hit Vehicles
      if (dmg > 0.08) {
        const scZ = rt.frontDmg >= rt.rearDmg ? -l * 0.28 : l * 0.28;
        setCarSubpart(
          scuffM,
          i,
          cx,
          cy,
          cz,
          yaw,
          pitch,
          roll,
          0,
          wheelR + bodyH + 0.08,
          scZ,
          -Math.PI / 2,
          0,
          0,
          w * 0.85,
          1.25,
          1,
        );
      } else {
        setCarSubpart(scuffM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
      }

      // 13. Rising Engine Smoke Wisp strictly from Front Grille/Hood Vents on Wrecked AI Cars
      if (dmg > 0.34) {
        const puff = (t * 1.3 + i * 0.7) % 1;
        const smSize = (0.24 + puff * 0.65) * Math.min(1.2, dmg * 1.4);
        setCarSubpart(
          smokeM,
          i,
          cx,
          cy,
          cz,
          yaw,
          0,
          0,
          Math.sin(t * 2.2 + i) * 0.16,
          wheelR + bodyH + 0.2 + puff * 2.2,
          -l * 0.42 + puff * 0.45,
          t,
          t * 0.7,
          0,
          smSize,
          smSize,
          smSize,
          dmg > 0.65 ? '#363c46' : '#94a3b8',
        );
      } else {
        setCarSubpart(smokeM, i, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
      }
    }

    const allMeshes = [
      chM,
      hoodM,
      roofM,
      glassM,
      fBumM,
      rBumM,
      mirM,
      pltM,
      tireM,
      rimM,
      headM,
      tailM,
      turnM,
      taxiM,
      scuffM,
      smokeM,
    ];
    for (const m of allMeshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });

  const castShadow = graphicsQuality !== 'low';

  return (
    <group>
      <instancedMesh ref={chassisRef} args={[undefined, undefined, totalVehicles]} castShadow={castShadow} receiveShadow frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial metalness={0.5} roughness={0.28} clearcoat={0.85} clearcoatRoughness={0.1} />
      </instancedMesh>
      <instancedMesh ref={hoodRef} args={[undefined, undefined, totalVehicles]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial metalness={0.52} roughness={0.26} clearcoat={0.85} />
      </instancedMesh>
      <instancedMesh ref={roofRef} args={[undefined, undefined, totalVehicles]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial metalness={0.44} roughness={0.32} clearcoat={0.78} />
      </instancedMesh>
      <instancedMesh ref={glassRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial roughness={0.07} metalness={0.45} clearcoat={1.0} reflectivity={0.95} />
      </instancedMesh>
      <instancedMesh ref={frontBumperRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#181d26" roughness={0.55} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={rearBumperRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#181d26" roughness={0.55} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={mirrorRef} args={[undefined, undefined, totalVehicles * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.35} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={plateRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={plateTex} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={wheelTireRef} args={[undefined, undefined, totalVehicles * 4]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 14]} />
        <meshStandardMaterial color="#161920" roughness={0.86} metalness={0.08} />
      </instancedMesh>
      <instancedMesh ref={wheelRimRef} args={[undefined, undefined, totalVehicles * 4]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.22} />
      </instancedMesh>
      <instancedMesh ref={headLightRef} args={[undefined, undefined, totalVehicles * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fff6d6"
          emissiveIntensity={atmo.headlightsOn ? 3.8 : 0.7}
        />
      </instancedMesh>
      <instancedMesh ref={tailLightRef} args={[undefined, undefined, totalVehicles * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ff2424"
          emissiveIntensity={atmo.streetLightsOn ? 3.2 : 1.8}
        />
      </instancedMesh>
      <instancedMesh ref={turnSignalRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={3.2} />
      </instancedMesh>
      <instancedMesh ref={taxiSignRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={taxiSignTex}
          emissive="#facc15"
          emissiveMap={taxiSignTex}
          emissiveIntensity={atmo.streetLightsOn ? 1.85 : 0.35}
        />
      </instancedMesh>
      <instancedMesh ref={dmgScuffRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={scratchTex} color="#1e242c" transparent opacity={0.85} roughness={0.95} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={smokeRef} args={[undefined, undefined, totalVehicles]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial roughness={0.98} transparent opacity={0.34} depthWrite={false} />
      </instancedMesh>

      {/* 3-Aspect Traffic Signal Gantries & Streetlamps at Every Major Intersection */}
      {intersections.map(([ix, iz], idx) => (
        <group key={idx} position={[ix, 0, iz]}>
          <mesh position={[9.2, 3.4, 9.2]}>
            <cylinderGeometry args={[0.14, 0.18, 6.8, 8]} />
            <meshStandardMaterial color="#2f3a4a" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[4.5, 6.4, 9.2]}>
            <boxGeometry args={[9.4, 0.18, 0.22]} />
            <meshStandardMaterial color="#2f3a4a" metalness={0.75} roughness={0.35} />
          </mesh>
          <mesh position={[6.8, 6.0, 9.2]}>
            <boxGeometry args={[2.8, 0.42, 0.08]} />
            <meshStandardMaterial color="#0f6b47" roughness={0.5} />
          </mesh>

          <group position={[3.2, 5.9, 9.2]}>
            <mesh>
              <boxGeometry args={[0.56, 1.48, 0.42]} />
              <meshStandardMaterial color="#0f172a" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.42, 0.23]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial ref={idx === 0 ? nsRedRef : undefined} color="#ef4444" emissive="#ef4444" emissiveIntensity={0.05} />
            </mesh>
            <mesh position={[0, 0, 0.23]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial ref={idx === 0 ? nsAmberRef : undefined} color="#facc15" emissive="#facc15" emissiveIntensity={0.05} />
            </mesh>
            <mesh position={[0, -0.42, 0.23]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial ref={idx === 0 ? nsGreenRef : undefined} color="#10b981" emissive="#10b981" emissiveIntensity={3.0} />
            </mesh>
          </group>

          <group position={[9.2, 5.9, 3.2]}>
            <mesh>
              <boxGeometry args={[0.42, 1.48, 0.56]} />
              <meshStandardMaterial color="#0f172a" roughness={0.45} />
            </mesh>
            <mesh position={[0.23, 0.42, 0]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial ref={idx === 0 ? ewRedRef : undefined} color="#ef4444" emissive="#ef4444" emissiveIntensity={3.0} />
            </mesh>
            <mesh position={[0.23, 0, 0]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial ref={idx === 0 ? ewAmberRef : undefined} color="#facc15" emissive="#facc15" emissiveIntensity={0.05} />
            </mesh>
            <mesh position={[0.23, -0.42, 0]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial ref={idx === 0 ? ewGreenRef : undefined} color="#10b981" emissive="#10b981" emissiveIntensity={0.05} />
            </mesh>
          </group>

          <mesh position={[-9.2, 3.4, -9.2]}>
            <cylinderGeometry args={[0.12, 0.16, 6.8, 8]} />
            <meshStandardMaterial color="#2f3a4a" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[-8.6, 6.75, -8.6]}>
            <boxGeometry args={[1.1, 0.16, 0.38]} />
            <meshStandardMaterial
              color={atmo.streetLightsOn ? '#fef08a' : '#64748b'}
              emissive="#fde047"
              emissiveIntensity={atmo.streetLightsOn ? 3.6 : 0}
            />
          </mesh>
          {atmo.streetLightsOn && (
            <mesh position={[-7.2, 0.055, -7.2]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[15, 15]} />
              <meshBasicMaterial
                map={lampPoolTex}
                transparent
                opacity={weather === 'night' ? 0.68 : 0.44}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
});
