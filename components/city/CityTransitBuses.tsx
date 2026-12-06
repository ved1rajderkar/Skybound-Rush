import {useFrame} from '@react-three/fiber';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {CityWeatherMode, GraphicsQuality} from '../../types';
import {createSeededRandom} from '../../utils';
import {
  AVENUE_COORDS,
  BusStopSpec,
  CITY_ATMOSPHERES,
  CITY_BUS_STOPS,
} from './cityMapData';
import {useCityPBRTextures} from './cityPBRTextures';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _q = new THREE.Quaternion();
const _qP = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _eP = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3();

export interface BusRuntimeState {
  id: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  aveCoord: number;
  laneCoord: number;
  pos: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  halfW: number;
  halfL: number;
  doorOpen: number; // 0..1
  state: 'driving' | 'approaching' | 'boarding' | 'departing';
  activeStopId: string | null;
}

const BUS_LANE_OFFSET = 5.45; // Strictly inside outer asphalt lane (bus halfW = 1.22 -> outer edge at 6.67m < 7.72m curb!)

interface BusInternal {
  id: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  aveCoord: number;
  laneCoord: number;
  pos: number;
  speed: number;
  baseSpeed: number;
  wheelSpin: number;
  state: 'driving' | 'approaching' | 'boarding' | 'departing';
  dwellTimer: number;
  departTimer: number;
  doorOpen: number;
  braking: boolean;
  signalRight: boolean;
  signalLeft: boolean;
  activeStopId: string | null;
  lastServedStopId: string | null;
  liveryColor: string;
}

interface StopPassenger {
  stopIndex: number;
  stopId: string;
  slot: number; // 0,1 = seated on bench; 2,3 = standing / boarding; 4 = alighting rider
  mode: 'seated' | 'standing' | 'boarding' | 'onboard' | 'alighting' | 'walking_away';
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  progress: number;
  phase: number;
  heightScale: number;
  skinColor: string;
  jacketColor: string;
  pantsColor: string;
  shoeColor: string;
  hairColor: string;
  hasBag: boolean;
}

const SKIN_TONES = ['#f2cbb0', '#e5b293', '#d49a73', '#a8704d', '#734a32'];
const JACKET_COLORS = [
  '#1e293b',
  '#334155',
  '#7c2d12',
  '#14532d',
  '#1e3a5f',
  '#7f1d1d',
  '#52525b',
  '#0f766e',
  '#92400e',
];
const PANTS_COLORS = ['#1e293b', '#27303f', '#3b3228', '#171b24', '#374151'];
const HAIR_COLORS = ['#1c1917', '#451a03', '#713f12', '#52525b', '#292524'];

function placeBusSubpart(
  mesh: THREE.InstancedMesh,
  idx: number,
  bx: number,
  by: number,
  bz: number,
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
  _e.set(0, yaw, 0, 'YXZ');
  _q.setFromEuler(_e);
  _v.set(lx, ly, lz).applyQuaternion(_q);

  _eP.set(rx, ry, rz, 'YXZ');
  _qP.setFromEuler(_eP);
  _q.multiply(_qP);

  _dummy.position.set(bx + _v.x, by + _v.y, bz + _v.z);
  _dummy.quaternion.copy(_q);
  _dummy.scale.set(sx, sy, sz);
  _dummy.updateMatrix();
  mesh.setMatrixAt(idx, _dummy.matrix);
  if (color) {
    _color.set(color);
    mesh.setColorAt(idx, _color);
  }
}

/** Single Detailed Glass-and-Steel Bus Shelter + Illuminated Route Sign Pole aligned strictly on sidewalk. */
const BusStopShelter = React.memo(function BusStopShelter({
  stop,
  streetLightsOn,
}: {
  stop: BusStopSpec;
  streetLightsOn: boolean;
}) {
  return (
    <group
      position={[stop.shelterX, 0.22, stop.shelterZ]}
      rotation={[0, stop.shelterRotY, 0]}>
      {/* Steel Support Posts */}
      <mesh position={[-1.9, 1.38, -0.55]}>
        <cylinderGeometry args={[0.06, 0.06, 2.76, 8]} />
        <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[1.9, 1.38, -0.55]}>
        <cylinderGeometry args={[0.06, 0.06, 2.76, 8]} />
        <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* Cantilevered Shelter Roof + Warm Downlight Strip */}
      <mesh position={[0, 2.78, 0.05]} castShadow>
        <boxGeometry args={[4.4, 0.14, 1.75]} />
        <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh position={[0, 2.68, 0.1]}>
        <boxGeometry args={[3.4, 0.04, 0.18]} />
        <meshStandardMaterial
          color="#fef9c3"
          emissive="#fde68a"
          emissiveIntensity={streetLightsOn ? 2.4 : 0.2}
        />
      </mesh>
      {/* Rear Tempered Glass Windscreen */}
      <mesh position={[0, 1.42, -0.55]}>
        <boxGeometry args={[3.65, 2.25, 0.06]} />
        <meshPhysicalMaterial
          color="#94a3b8"
          transparent
          opacity={0.36}
          roughness={0.05}
          clearcoat={1}
        />
      </mesh>
      {/* Glowing Side Transit Map Lightbox */}
      <mesh position={[1.98, 1.38, 0.1]}>
        <boxGeometry args={[0.2, 2.05, 1.2]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive="#bae6fd"
          emissiveIntensity={streetLightsOn ? 1.45 : 0.25}
        />
      </mesh>
      {/* Timber & Steel Passenger Bench (height 0.48m — passengers sit right on it!) */}
      <mesh position={[-0.2, 0.48, -0.15]} castShadow>
        <boxGeometry args={[2.5, 0.1, 0.52]} />
        <meshStandardMaterial color="#7c4a26" roughness={0.76} />
      </mesh>
      <mesh position={[-1.1, 0.24, -0.15]}>
        <boxGeometry args={[0.08, 0.46, 0.44]} />
        <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0.7, 0.24, -0.15]}>
        <boxGeometry args={[0.08, 0.46, 0.44]} />
        <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* Curbside Blue/Yellow Bus Stop Route Sign Post */}
      <group position={[-2.9, 0, 0.95]}>
        <mesh position={[0, 1.65, 0]}>
          <cylinderGeometry args={[0.045, 0.055, 3.3, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[0.58, 0.72, 0.08]} />
          <meshStandardMaterial
            color="#0284c7"
            emissive="#0284c7"
            emissiveIntensity={streetLightsOn ? 0.85 : 0.15}
            roughness={0.4}
          />
        </mesh>
        <mesh position={[0, 3.12, 0.05]}>
          <boxGeometry args={[0.42, 0.18, 0.03]} />
          <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={streetLightsOn ? 1.2 : 0.2} />
        </mesh>
      </group>
    </group>
  );
});

/**
 * Scheduled City Transit Bus System + Articulated Bus Stop Passengers (Seated, Standing, Boarding & Alighting).
 */
export const CityTransitBuses = React.memo(function CityTransitBuses({
  weather,
  graphicsQuality,
  paused,
  playerPosRef,
  busRuntimeRef,
}: {
  weather: CityWeatherMode;
  graphicsQuality: GraphicsQuality;
  paused: boolean;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  busRuntimeRef: React.MutableRefObject<BusRuntimeState[]>;
}) {
  const atmo = CITY_ATMOSPHERES[weather];
  const {busDestTex} = useCityPBRTextures();

  // 6 Scheduled City Transit Buses covering all 4 primary transit avenues
  const busCount = 6;
  const paxPerStop = 5; // 2 seated + 2 standing/boarding + 1 alighting rider
  const totalPax = CITY_BUS_STOPS.length * paxPerStop;

  // Bus instanced subparts
  const lowerBodyRef = useRef<THREE.InstancedMesh>(null);
  const upperBodyRef = useRef<THREE.InstancedMesh>(null);
  const windowBandRef = useRef<THREE.InstancedMesh>(null);
  const interiorCoreRef = useRef<THREE.InstancedMesh>(null);
  const destLedRef = useRef<THREE.InstancedMesh>(null);
  const hvacRoofRef = useRef<THREE.InstancedMesh>(null);
  const doorPanelRef = useRef<THREE.InstancedMesh>(null);
  const busWheelTireRef = useRef<THREE.InstancedMesh>(null);
  const busWheelRimRef = useRef<THREE.InstancedMesh>(null);
  const busHeadRef = useRef<THREE.InstancedMesh>(null);
  const busTailRef = useRef<THREE.InstancedMesh>(null);
  const busSignalRef = useRef<THREE.InstancedMesh>(null);

  // Articulated bus-stop passenger meshes (seated, standing, boarding & alighting)
  const pTorsoRef = useRef<THREE.InstancedMesh>(null);
  const pPelvisRef = useRef<THREE.InstancedMesh>(null);
  const pHeadRef = useRef<THREE.InstancedMesh>(null);
  const pHairRef = useRef<THREE.InstancedMesh>(null);
  const pArmLRef = useRef<THREE.InstancedMesh>(null);
  const pArmRRef = useRef<THREE.InstancedMesh>(null);
  const pLegLRef = useRef<THREE.InstancedMesh>(null);
  const pLegRRef = useRef<THREE.InstancedMesh>(null);
  const pCalfLRef = useRef<THREE.InstancedMesh>(null);
  const pCalfRRef = useRef<THREE.InstancedMesh>(null);
  const pShoeLRef = useRef<THREE.InstancedMesh>(null);
  const pShoeRRef = useRef<THREE.InstancedMesh>(null);
  const pBagRef = useRef<THREE.InstancedMesh>(null);

  const busesRef = useRef<BusInternal[]>([]);
  const paxRef = useRef<StopPassenger[]>([]);

  useEffect(() => {
    const initialBuses: BusInternal[] = [
      // Bus 0: Starts just behind player on x=-48 Northbound approaching Downtown Financial Plaza stop (z=4)!
      {
        id: 0,
        axis: 'z',
        dir: -1,
        aveCoord: -48,
        laneCoord: -48 + BUS_LANE_OFFSET,
        pos: 48,
        speed: 8.5,
        baseSpeed: 10.5,
        wheelSpin: 0,
        state: 'driving',
        dwellTimer: 0,
        departTimer: 0,
        doorOpen: 0,
        braking: false,
        signalRight: false,
        signalLeft: false,
        activeStopId: null,
        lastServedStopId: null,
        liveryColor: '#1d4ed8',
      },
      // Bus 1: Avenue x=-48 Northbound further north
      {
        id: 1,
        axis: 'z',
        dir: -1,
        aveCoord: -48,
        laneCoord: -48 + BUS_LANE_OFFSET,
        pos: -128,
        speed: 9.5,
        baseSpeed: 10.5,
        wheelSpin: 0,
        state: 'driving',
        dwellTimer: 0,
        departTimer: 0,
        doorOpen: 0,
        braking: false,
        signalRight: false,
        signalLeft: false,
        activeStopId: null,
        lastServedStopId: null,
        liveryColor: '#0369a1',
      },
      // Bus 2: Avenue x=48 Southbound approaching Downtown East Tower stop (z=4)
      {
        id: 2,
        axis: 'z',
        dir: 1,
        aveCoord: 48,
        laneCoord: 48 - BUS_LANE_OFFSET,
        pos: -56,
        speed: 9.2,
        baseSpeed: 10.2,
        wheelSpin: 0,
        state: 'driving',
        dwellTimer: 0,
        departTimer: 0,
        doorOpen: 0,
        braking: false,
        signalRight: false,
        signalLeft: false,
        activeStopId: null,
        lastServedStopId: null,
        liveryColor: '#0f766e',
      },
      // Bus 3: Avenue x=48 Southbound approaching Bayfront Promenade
      {
        id: 3,
        axis: 'z',
        dir: 1,
        aveCoord: 48,
        laneCoord: 48 - BUS_LANE_OFFSET,
        pos: 138,
        speed: 9.5,
        baseSpeed: 10.4,
        wheelSpin: 0,
        state: 'driving',
        dwellTimer: 0,
        departTimer: 0,
        doorOpen: 0,
        braking: false,
        signalRight: false,
        signalLeft: false,
        activeStopId: null,
        lastServedStopId: null,
        liveryColor: '#1d4ed8',
      },
      // Bus 4: Avenue z=48 Eastbound serving Aurelia Shopping Blvd & Financial Center South
      {
        id: 4,
        axis: 'x',
        dir: 1,
        aveCoord: 48,
        laneCoord: 48 + BUS_LANE_OFFSET,
        pos: -140,
        speed: 9.2,
        baseSpeed: 10.2,
        wheelSpin: 0,
        state: 'driving',
        dwellTimer: 0,
        departTimer: 0,
        doorOpen: 0,
        braking: false,
        signalRight: false,
        signalLeft: false,
        activeStopId: null,
        lastServedStopId: null,
        liveryColor: '#0369a1',
      },
      // Bus 5: Avenue z=-48 Westbound serving Sky Park North Gate & Solstice Terrace Link
      {
        id: 5,
        axis: 'x',
        dir: -1,
        aveCoord: -48,
        laneCoord: -48 - BUS_LANE_OFFSET,
        pos: 135,
        speed: 9.4,
        baseSpeed: 10.4,
        wheelSpin: 0,
        state: 'driving',
        dwellTimer: 0,
        departTimer: 0,
        doorOpen: 0,
        braking: false,
        signalRight: false,
        signalLeft: false,
        activeStopId: null,
        lastServedStopId: null,
        liveryColor: '#0f766e',
      },
    ];
    busesRef.current = initialBuses;

    busRuntimeRef.current = initialBuses.map((b) => ({
      id: b.id,
      axis: b.axis,
      dir: b.dir,
      aveCoord: b.aveCoord,
      laneCoord: b.laneCoord,
      pos: b.pos,
      x: b.axis === 'z' ? b.laneCoord : b.pos,
      y: 1.4,
      z: b.axis === 'z' ? b.pos : b.laneCoord,
      vx: 0,
      vz: 0,
      yaw: 0,
      speed: b.speed,
      halfW: 1.24,
      halfL: 5.65,
      doorOpen: 0,
      state: b.state,
      activeStopId: null,
    }));

    // Populate all 10 bus stops with 2 seated bench passengers + 2 standing waiting passengers + 1 alighting rider
    const rng = createSeededRandom(8842);
    const paxList: StopPassenger[] = [];

    CITY_BUS_STOPS.forEach((stop, sIdx) => {
      // Local shelter forward (+Z local points toward the road!)
      const cosR = Math.cos(stop.shelterRotY);
      const sinR = Math.sin(stop.shelterRotY);
      const toWorld = (lx: number, lz: number): [number, number] => [
        stop.shelterX + lx * cosR + lz * sinR,
        stop.shelterZ - lx * sinR + lz * cosR,
      ];
      // Yaw facing toward the road (local +Z in Three.js -Z forward convention is shelterRotY + PI)
      const faceRoadYaw = stop.shelterRotY + Math.PI;

      const slots: Array<{lx: number; lz: number; mode: StopPassenger['mode']}> = [
        {lx: -0.75, lz: -0.1, mode: 'seated'},
        {lx: 0.35, lz: -0.1, mode: 'seated'},
        {lx: -1.35, lz: 0.92, mode: 'standing'},
        {lx: 0.95, lz: 0.88, mode: 'standing'},
        {lx: 0.1, lz: 1.4, mode: 'onboard'}, // Disembarks when bus opens doors
      ];

      slots.forEach((sl, slotIdx) => {
        const [wx, wz] = toWorld(sl.lx, sl.lz);
        paxList.push({
          stopIndex: sIdx,
          stopId: stop.id,
          slot: slotIdx,
          mode: sl.mode,
          x: wx,
          y: 0.22,
          z: wz,
          yaw: faceRoadYaw,
          homeX: wx,
          homeZ: wz,
          homeYaw: faceRoadYaw,
          progress: 0,
          phase: rng() * Math.PI * 2,
          heightScale: 0.93 + rng() * 0.14,
          skinColor: SKIN_TONES[Math.floor(rng() * SKIN_TONES.length)],
          jacketColor: JACKET_COLORS[Math.floor(rng() * JACKET_COLORS.length)],
          pantsColor: PANTS_COLORS[Math.floor(rng() * PANTS_COLORS.length)],
          shoeColor: rng() > 0.4 ? '#18181b' : '#e2e8f0',
          hairColor: HAIR_COLORS[Math.floor(rng() * HAIR_COLORS.length)],
          hasBag: rng() > 0.45,
        });
      });
    });

    paxRef.current = paxList;
  }, [busRuntimeRef]);

  const stopMap = useMemo(() => {
    const m = new Map<string, BusStopSpec>();
    CITY_BUS_STOPS.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  useFrame((state, delta) => {
    const dt = paused ? 0 : Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const blinkOn = Math.sin(t * 10) > 0;

    const cycle = t % 14;
    const nsGreen = cycle < 5.8;
    const ewGreen = cycle >= 7 && cycle < 12.8;

    const loM = lowerBodyRef.current;
    const upM = upperBodyRef.current;
    const winM = windowBandRef.current;
    const intM = interiorCoreRef.current;
    const ledM = destLedRef.current;
    const hvacM = hvacRoofRef.current;
    const doorM = doorPanelRef.current;
    const tireM = busWheelTireRef.current;
    const rimM = busWheelRimRef.current;
    const headM = busHeadRef.current;
    const tailM = busTailRef.current;
    const sigM = busSignalRef.current;

    if (
      !loM ||
      !upM ||
      !winM ||
      !intM ||
      !ledM ||
      !hvacM ||
      !doorM ||
      !tireM ||
      !rimM ||
      !headM ||
      !tailM ||
      !sigM
    ) {
      return;
    }

    const pPos = playerPosRef.current;
    const buses = busesRef.current;
    const rtArr = busRuntimeRef.current;

    // 1. Update Scheduled City Transit Buses
    for (let i = 0; i < buses.length; i++) {
      const b = buses[i];
      const rt = rtArr[i];
      if (!rt) continue;

      let targetSpd = b.baseSpeed;
      b.signalRight = false;
      b.signalLeft = false;

      if (b.state === 'boarding') {
        targetSpd = 0;
        b.signalRight = true;
        b.dwellTimer += dt;
        // Open doors smoothly from 0.2s..4.8s, close from 4.8s..5.6s
        const wantOpen = b.dwellTimer > 0.25 && b.dwellTimer < 4.7;
        b.doorOpen = THREE.MathUtils.lerp(b.doorOpen, wantOpen ? 1 : 0, Math.min(1, 7 * dt));
        if (b.dwellTimer >= 5.5) {
          b.state = 'departing';
          b.departTimer = 2.2;
          b.lastServedStopId = b.activeStopId;
          b.activeStopId = null;
          b.doorOpen = 0;
        }
      } else {
        b.doorOpen = THREE.MathUtils.lerp(b.doorOpen, 0, Math.min(1, 8 * dt));
        if (b.state === 'departing') {
          b.signalLeft = true;
          b.departTimer -= dt;
          if (b.departTimer <= 0) {
            b.state = 'driving';
          }
        }

        // Check upcoming bus stops along this bus's avenue & direction
        for (let s = 0; s < CITY_BUS_STOPS.length; s++) {
          const st = CITY_BUS_STOPS[s];
          if (
            st.routeAxis !== b.axis ||
            st.routeDir !== b.dir ||
            st.aveCoord !== b.aveCoord ||
            st.id === b.lastServedStopId
          ) {
            continue;
          }
          const distToStop = (st.stopPos - b.pos) * b.dir;
          if (distToStop > 0.8 && distToStop < 28) {
            b.state = 'approaching';
            b.activeStopId = st.id;
            b.signalRight = true;
            targetSpd = Math.min(targetSpd, Math.max(2.2, distToStop * 0.42));
            break;
          } else if (distToStop >= -1.2 && distToStop <= 0.8) {
            b.pos = st.stopPos;
            b.speed = 0;
            b.state = 'boarding';
            b.activeStopId = st.id;
            b.dwellTimer = 0;
            targetSpd = 0;
            break;
          }
        }

        // Obey intersection red lights
        const isGreen = b.axis === 'z' ? nsGreen : ewGreen;
        if (!isGreen && b.state !== 'boarding') {
          for (let k = 0; k < AVENUE_COORDS.length; k++) {
            const dInter = (AVENUE_COORDS[k] - b.pos) * b.dir;
            if (dInter > 13 && dInter < 22) {
              targetSpd = 0;
              break;
            }
          }
        }

        // Yield if another bus on the same route is ahead
        for (let j = 0; j < buses.length; j++) {
          if (i === j) continue;
          const ob = buses[j];
          if (ob.axis === b.axis && ob.dir === b.dir && ob.aveCoord === b.aveCoord) {
            const gap = (ob.pos - b.pos) * b.dir;
            if (gap > 0 && gap < 28) {
              targetSpd = Math.min(targetSpd, gap < 18 ? 0 : ob.speed * 0.8);
            }
          }
        }

        // Yield if player vehicle is directly in front of the bus
        const bxTest = b.axis === 'z' ? b.laneCoord : b.pos;
        const bzTest = b.axis === 'z' ? b.pos : b.laneCoord;
        if (Math.abs(pPos.y) < 3.0) {
          const fwdDist =
            b.axis === 'z' ? (pPos.z - bzTest) * b.dir : (pPos.x - bxTest) * b.dir;
          const latDist = Math.abs(b.axis === 'z' ? pPos.x - bxTest : pPos.z - bzTest);
          if (fwdDist > 0 && fwdDist < 17 && latDist < 3.6) {
            targetSpd = 0;
          }
        }
      }

      const prevSpd = b.speed;
      b.speed = THREE.MathUtils.lerp(
        b.speed,
        targetSpd,
        Math.min(1, (targetSpd < b.speed ? 4.5 : 2.2) * dt),
      );
      b.braking = targetSpd < prevSpd - 0.25 || b.speed < 0.7 || b.state === 'boarding';
      b.pos += b.dir * b.speed * dt;
      b.wheelSpin -= (b.speed / 0.46) * dt;

      if (b.pos > 246 || b.pos < -246) {
        b.pos = b.pos > 246 ? -246 : 246;
        b.lastServedStopId = null;
        b.activeStopId = null;
        b.state = 'driving';
      }

      // Gently pull 0.35m closer to curb when boarding (stays 100% on road asphalt, edge at 7.02m < 7.72m curb!)
      const curbPull = b.state === 'boarding' || b.state === 'approaching' ? 0.35 : 0;
      const signedLane =
        b.axis === 'z'
          ? b.dir === -1
            ? BUS_LANE_OFFSET + curbPull
            : -(BUS_LANE_OFFSET + curbPull)
          : b.dir === 1
            ? BUS_LANE_OFFSET + curbPull
            : -(BUS_LANE_OFFSET + curbPull);
      b.laneCoord = b.aveCoord + signedLane;

      const bx = b.axis === 'z' ? b.laneCoord : b.pos;
      const bz = b.axis === 'z' ? b.pos : b.laneCoord;
      const yaw =
        b.axis === 'z'
          ? b.dir === -1
            ? 0
            : Math.PI
          : b.dir === 1
            ? -Math.PI * 0.5
            : Math.PI * 0.5;

      rt.pos = b.pos;
      rt.laneCoord = b.laneCoord;
      rt.x = bx;
      rt.y = 1.4;
      rt.z = bz;
      rt.vx = b.axis === 'x' ? b.dir * b.speed : 0;
      rt.vz = b.axis === 'z' ? b.dir * b.speed : 0;
      rt.yaw = yaw;
      rt.speed = b.speed;
      rt.doorOpen = b.doorOpen;
      rt.state = b.state;
      rt.activeStopId = b.activeStopId;

      const by = 0.02;
      const busW = 2.44;
      const busL = 11.2;

      // 1. Lower Transit Body Livery (navy/teal)
      placeBusSubpart(loM, i, bx, by, bz, yaw, 0, 0.92, 0, 0, 0, 0, busW, 1.05, busL, b.liveryColor);
      // 2. Upper White Roof Crown & Pillar Belt
      placeBusSubpart(upM, i, bx, by, bz, yaw, 0, 2.88, 0, 0, 0, 0, busW * 0.98, 0.38, busL * 0.98, '#e2e8f0');
      // 3. Panoramic Tinted Side & Front Glass Band
      placeBusSubpart(winM, i, bx, by, bz, yaw, 0, 2.06, 0, 0, 0, 0, busW * 1.005, 1.24, busL * 0.97, '#111d2e');
      // 4. Warm Lit Bus Interior Cabin & Seat Rows (visible through panoramic glass!)
      placeBusSubpart(
        intM,
        i,
        bx,
        by,
        bz,
        yaw,
        0,
        2.02,
        0.15,
        0,
        0,
        0,
        busW * 0.86,
        1.14,
        busL * 0.88,
        atmo.streetLightsOn ? '#fef3c7' : '#334155',
      );
      // 5. Glowing Amber LED Front & Curb-Side Destination Displays
      placeBusSubpart(ledM, i * 2, bx, by, bz, yaw, 0, 2.86, -busL * 0.502, 0, Math.PI, 0, 1.85, 0.34, 0.05);
      placeBusSubpart(ledM, i * 2 + 1, bx, by, bz, yaw, busW * 0.505, 2.86, -2.2, 0, Math.PI * 0.5, 0, 1.55, 0.28, 0.05);
      // 6. Dual Rooftop HVAC Chiller Pods
      placeBusSubpart(hvacM, i * 2, bx, by, bz, yaw, 0, 3.22, -1.6, 0, 0, 0, 1.65, 0.32, 2.6, '#cbd5e1');
      placeBusSubpart(hvacM, i * 2 + 1, bx, by, bz, yaw, 0, 3.22, 2.4, 0, 0, 0, 1.65, 0.32, 2.4, '#cbd5e1');

      // 7. Animated Curb-Side Sliding Folding Doors (right side = +X in local -Z forward frame)
      const slide = b.doorOpen * 0.62;
      placeBusSubpart(
        doorM,
        i * 2,
        bx,
        by,
        bz,
        yaw,
        busW * 0.508 + (b.doorOpen > 0.05 ? 0.06 : 0),
        1.48,
        -3.55 - slide,
        0,
        0,
        0,
        0.08,
        2.12,
        0.62,
        '#0f172a',
      );
      placeBusSubpart(
        doorM,
        i * 2 + 1,
        bx,
        by,
        bz,
        yaw,
        busW * 0.508 + (b.doorOpen > 0.05 ? 0.06 : 0),
        1.48,
        -2.92 + slide,
        0,
        0,
        0,
        0.08,
        2.12,
        0.62,
        '#0f172a',
      );

      // 8. Six Spinning Bus Wheels (Front Steer Axle + Dual Rear Tandem Axles)
      const wheelZ = [-3.65, 2.55, 3.85];
      for (let wi = 0; wi < 3; wi++) {
        for (let side = 0; side < 2; side++) {
          const lx = (side === 0 ? -1 : 1) * (busW * 0.48);
          const slotIdx = i * 6 + wi * 2 + side;
          placeBusSubpart(
            tireM,
            slotIdx,
            bx,
            by,
            bz,
            yaw,
            lx,
            0.46,
            wheelZ[wi],
            b.wheelSpin,
            0,
            Math.PI * 0.5,
            0.46,
            0.3,
            0.46,
          );
          placeBusSubpart(
            rimM,
            slotIdx,
            bx,
            by,
            bz,
            yaw,
            lx + (side === 0 ? -0.02 : 0.02),
            0.46,
            wheelZ[wi],
            b.wheelSpin,
            0,
            Math.PI * 0.5,
            0.27,
            0.29,
            0.27,
          );
        }
      }

      // 9. Projector Headlights & Reactive Red LED Taillight / Brake Clusters
      placeBusSubpart(headM, i * 2, bx, by, bz, yaw, -0.88, 0.78, -busL * 0.505, 0, 0, 0, 0.36, 0.16, 0.06, '#fff9e6');
      placeBusSubpart(headM, i * 2 + 1, bx, by, bz, yaw, 0.88, 0.78, -busL * 0.505, 0, 0, 0, 0.36, 0.16, 0.06, '#fff9e6');

      const tailCol = b.braking ? '#ff1e1e' : atmo.streetLightsOn ? '#c81e1e' : '#6b1414';
      placeBusSubpart(tailM, i * 2, bx, by, bz, yaw, -0.92, 0.96, busL * 0.505, 0, 0, 0, 0.34, b.braking ? 0.42 : 0.28, 0.06, tailCol);
      placeBusSubpart(tailM, i * 2 + 1, bx, by, bz, yaw, 0.92, 0.96, busL * 0.505, 0, 0, 0, 0.34, b.braking ? 0.42 : 0.28, 0.06, tailCol);

      // 10. Blinking Amber Right (pulling into stop) / Left (merging back into lane) Turn Signals
      const sigRightOn = b.signalRight && blinkOn;
      const sigLeftOn = b.signalLeft && blinkOn;
      if (sigRightOn || sigLeftOn) {
        const sx = sigRightOn ? 1.06 : -1.06;
        placeBusSubpart(sigM, i * 2, bx, by, bz, yaw, sx, 0.78, -busL * 0.506, 0, 0, 0, 0.18, 0.14, 0.06, '#fbbf24');
        placeBusSubpart(sigM, i * 2 + 1, bx, by, bz, yaw, sx, 0.74, busL * 0.506, 0, 0, 0, 0.18, 0.14, 0.06, '#fbbf24');
      } else {
        placeBusSubpart(sigM, i * 2, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
        placeBusSubpart(sigM, i * 2 + 1, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01);
      }
    }

    // 2. Update Articulated Bus Stop Passengers (Seated on Bench, Standing, Walking Aboard, Disembarking)
    const pTorso = pTorsoRef.current;
    const pPelvis = pPelvisRef.current;
    const pHead = pHeadRef.current;
    const pHair = pHairRef.current;
    const pArmL = pArmLRef.current;
    const pArmR = pArmRRef.current;
    const pLegL = pLegLRef.current;
    const pLegR = pLegRRef.current;
    const pCalfL = pCalfLRef.current;
    const pCalfR = pCalfRRef.current;
    const pShoeL = pShoeLRef.current;
    const pShoeR = pShoeRRef.current;
    const pBag = pBagRef.current;

    if (
      pTorso &&
      pPelvis &&
      pHead &&
      pHair &&
      pArmL &&
      pArmR &&
      pLegL &&
      pLegR &&
      pCalfL &&
      pCalfR &&
      pShoeL &&
      pShoeR &&
      pBag
    ) {
      const pax = paxRef.current;
      for (let idx = 0; idx < pax.length; idx++) {
        const p = pax[idx];
        const stop = stopMap.get(p.stopId);
        if (!stop) continue;

        // Find if a bus is currently boarding at this passenger's stop
        const boardingBus = rtArr.find(
          (br) => br.state === 'boarding' && br.activeStopId === p.stopId && br.doorOpen > 0.35,
        );

        // Compute world coordinates of the boarding bus doorway
        let doorX = stop.curbX;
        let doorZ = stop.curbZ;
        if (boardingBus) {
          const fx = -Math.sin(boardingBus.yaw);
          const fz = -Math.cos(boardingBus.yaw);
          const rx = Math.cos(boardingBus.yaw);
          const rz = -Math.sin(boardingBus.yaw);
          doorX = boardingBus.x + rx * 1.32 + fx * 3.2;
          doorZ = boardingBus.z + rz * 1.32 + fz * 3.2;
        }

        let walkSpeed = 0;
        let visible = true;

        if (p.mode === 'standing') {
          p.x = THREE.MathUtils.lerp(p.x, p.homeX, Math.min(1, 3 * dt));
          p.z = THREE.MathUtils.lerp(p.z, p.homeZ, Math.min(1, 3 * dt));
          p.yaw = p.homeYaw;
          if (boardingBus) {
            p.mode = 'boarding';
            p.progress = 0;
          }
        } else if (p.mode === 'boarding') {
          if (!boardingBus) {
            // Bus departed — respawn fresh waiting commuter at the stop
            p.mode = 'standing';
            p.x = p.homeX;
            p.z = p.homeZ;
          } else {
            const dx = doorX - p.x;
            const dz = doorZ - p.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.32) {
              walkSpeed = 1.65;
              p.x += (dx / d) * walkSpeed * dt;
              p.z += (dz / d) * walkSpeed * dt;
              p.yaw = Math.atan2(-dx, -dz);
            } else {
              // Stepped inside the bus!
              p.mode = 'onboard';
              p.progress = 0;
              visible = false;
            }
          }
        } else if (p.mode === 'onboard') {
          visible = false;
          if (p.slot === 4 && boardingBus) {
            // Disembark from the bus doorway onto the sidewalk!
            p.mode = 'alighting';
            p.x = doorX;
            p.z = doorZ;
            p.progress = 0;
            visible = true;
          } else if (p.slot !== 4 && !boardingBus) {
            // After bus leaves, new commuter arrives at stop
            p.progress += dt;
            if (p.progress > 3.5) {
              p.mode = 'standing';
              p.x = p.homeX + stop.sidewalkNormalX * 1.4;
              p.z = p.homeZ + stop.sidewalkNormalZ * 1.4;
              visible = true;
            }
          }
        } else if (p.mode === 'alighting') {
          const targetX = stop.curbX + stop.sidewalkNormalX * 2.2;
          const targetZ = stop.curbZ + stop.sidewalkNormalZ * 2.2;
          const dx = targetX - p.x;
          const dz = targetZ - p.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.3) {
            walkSpeed = 1.5;
            p.x += (dx / d) * walkSpeed * dt;
            p.z += (dz / d) * walkSpeed * dt;
            p.yaw = Math.atan2(-dx, -dz);
          } else {
            p.mode = 'walking_away';
            p.progress = 0;
          }
        } else if (p.mode === 'walking_away') {
          // Stroll down the footpath away from the shelter
          const walkDirX = stop.routeAxis === 'x' ? stop.routeDir : 0;
          const walkDirZ = stop.routeAxis === 'z' ? stop.routeDir : 0;
          walkSpeed = 1.35;
          p.x += walkDirX * walkSpeed * dt;
          p.z += walkDirZ * walkSpeed * dt;
          p.yaw = Math.atan2(-walkDirX, -walkDirZ);
          p.progress += dt;
          if (p.progress > 6.5) {
            p.mode = 'onboard'; // Reset ready for the next arriving bus
            visible = false;
          }
        }

        if (!visible) {
          for (const m of [pTorso, pPelvis, pHead, pHair, pArmL, pArmR, pLegL, pLegR, pCalfL, pCalfR, pShoeL, pShoeR, pBag]) {
            placeBusSubpart(m, idx, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
          }
          continue;
        }

        const s = p.heightScale;
        const isSeated = p.mode === 'seated';
        const lookAng = isSeated || p.mode === 'standing' ? Math.sin(t * 1.1 + p.phase) * 0.45 : 0;

        if (isSeated) {
          // Natural seated posture on the 0.48m bus shelter bench (bent hips + horizontal thighs + vertical shins)
          const gy = 0.22;
          placeBusSubpart(pPelvis, idx, p.x, gy, p.z, p.yaw, 0, 0.56 * s, 0, 0, 0, 0, 0.36 * s, 0.16 * s, 0.26 * s, p.pantsColor);
          placeBusSubpart(pTorso, idx, p.x, gy, p.z, p.yaw, 0, 0.88 * s, 0.03 * s, -0.08, 0, 0, 0.41 * s, 0.5 * s, 0.23 * s, p.jacketColor);
          placeBusSubpart(pHead, idx, p.x, gy, p.z, p.yaw, 0, 1.24 * s, 0.01 * s, 0, lookAng, 0, 0.19 * s, 0.22 * s, 0.2 * s, p.skinColor);
          placeBusSubpart(pHair, idx, p.x, gy, p.z, p.yaw, 0, 1.32 * s, 0.02 * s, 0, lookAng, 0, 0.21 * s, 0.12 * s, 0.22 * s, p.hairColor);
          // Resting forearms on lap
          placeBusSubpart(pArmL, idx, p.x, gy, p.z, p.yaw, -0.25 * s, 0.84 * s, -0.08 * s, 0.45, 0, 0.08, 0.11 * s, 0.44 * s, 0.11 * s, p.jacketColor);
          placeBusSubpart(pArmR, idx, p.x, gy, p.z, p.yaw, 0.25 * s, 0.84 * s, -0.08 * s, 0.45, 0, -0.08, 0.11 * s, 0.44 * s, 0.11 * s, p.jacketColor);
          // Horizontal thighs extending forward off bench (-Z)
          placeBusSubpart(pLegL, idx, p.x, gy, p.z, p.yaw, -0.1 * s, 0.55 * s, -0.22 * s, Math.PI * 0.5, 0, 0, 0.14 * s, 0.42 * s, 0.14 * s, p.pantsColor);
          placeBusSubpart(pLegR, idx, p.x, gy, p.z, p.yaw, 0.1 * s, 0.55 * s, -0.22 * s, Math.PI * 0.5, 0, 0, 0.14 * s, 0.42 * s, 0.14 * s, p.pantsColor);
          // Vertical shins down to footpath + shoes
          placeBusSubpart(pCalfL, idx, p.x, gy, p.z, p.yaw, -0.1 * s, 0.3 * s, -0.39 * s, 0.08, 0, 0, 0.125 * s, 0.44 * s, 0.13 * s, p.pantsColor);
          placeBusSubpart(pCalfR, idx, p.x, gy, p.z, p.yaw, 0.1 * s, 0.3 * s, -0.39 * s, 0.08, 0, 0, 0.125 * s, 0.44 * s, 0.13 * s, p.pantsColor);
          placeBusSubpart(pShoeL, idx, p.x, gy, p.z, p.yaw, -0.1 * s, 0.06 * s, -0.44 * s, 0, 0, 0, 0.125 * s, 0.095 * s, 0.24 * s, p.shoeColor);
          placeBusSubpart(pShoeR, idx, p.x, gy, p.z, p.yaw, 0.1 * s, 0.06 * s, -0.44 * s, 0, 0, 0, 0.125 * s, 0.095 * s, 0.24 * s, p.shoeColor);
          placeBusSubpart(pBag, idx, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
        } else {
          // Standing or walking articulated commuter
          const walkRatio = walkSpeed > 0.1 ? 1 : 0;
          const stride = t * 6.2 + p.phase;
          const legSwing = Math.sin(stride) * 0.48 * walkRatio;
          const armSwing = -Math.sin(stride) * 0.4 * walkRatio;
          const bob = Math.abs(Math.sin(stride)) * 0.04 * walkRatio;
          const gy = 0.22 + bob;

          placeBusSubpart(pTorso, idx, p.x, gy, p.z, p.yaw, 0, 1.14 * s, 0, walkRatio * 0.04, 0, 0, 0.42 * s, 0.52 * s, 0.24 * s, p.jacketColor);
          placeBusSubpart(pPelvis, idx, p.x, gy, p.z, p.yaw, 0, 0.84 * s, 0, 0, 0, 0, 0.36 * s, 0.18 * s, 0.22 * s, p.pantsColor);
          placeBusSubpart(pHead, idx, p.x, gy, p.z, p.yaw, 0, 1.53 * s, 0, 0, lookAng, 0, 0.19 * s, 0.22 * s, 0.2 * s, p.skinColor);
          placeBusSubpart(pHair, idx, p.x, gy, p.z, p.yaw, 0, 1.61 * s, 0.015 * s, 0, lookAng, 0, 0.21 * s, 0.12 * s, 0.22 * s, p.hairColor);

          const shY = 1.32 * s;
          const armL = 0.24 * s;
          placeBusSubpart(pArmL, idx, p.x, gy, p.z, p.yaw, -0.26 * s, shY - Math.cos(armSwing) * armL, -Math.sin(armSwing) * armL, armSwing, 0, 0.06, 0.11 * s, 0.48 * s, 0.11 * s, p.jacketColor);
          placeBusSubpart(pArmR, idx, p.x, gy, p.z, p.yaw, 0.26 * s, shY - Math.cos(-armSwing) * armL, -Math.sin(-armSwing) * armL, -armSwing, 0, -0.06, 0.11 * s, 0.48 * s, 0.11 * s, p.jacketColor);

          const hipY = 0.8 * s;
          const legH = 0.34 * s;
          placeBusSubpart(pLegL, idx, p.x, gy, p.z, p.yaw, -0.1 * s, hipY - Math.cos(legSwing) * legH, -Math.sin(legSwing) * legH, legSwing, 0, 0, 0.135 * s, 0.68 * s, 0.145 * s, p.pantsColor);
          placeBusSubpart(pLegR, idx, p.x, gy, p.z, p.yaw, 0.1 * s, hipY - Math.cos(-legSwing) * legH, -Math.sin(-legSwing) * legH, -legSwing, 0, 0, 0.135 * s, 0.68 * s, 0.145 * s, p.pantsColor);
          placeBusSubpart(pCalfL, idx, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
          placeBusSubpart(pCalfR, idx, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);

          placeBusSubpart(pShoeL, idx, p.x, gy, p.z, p.yaw, -0.1 * s, Math.max(0.05, hipY - Math.cos(legSwing) * (legH * 2.1)), -Math.sin(legSwing) * (legH * 2.1) - 0.04 * s, legSwing * 0.4, 0, 0, 0.125 * s, 0.095 * s, 0.24 * s, p.shoeColor);
          placeBusSubpart(pShoeR, idx, p.x, gy, p.z, p.yaw, 0.1 * s, Math.max(0.05, hipY - Math.cos(-legSwing) * (legH * 2.1)), -Math.sin(-legSwing) * (legH * 2.1) - 0.04 * s, -legSwing * 0.4, 0, 0, 0.125 * s, 0.095 * s, 0.24 * s, p.shoeColor);

          if (p.hasBag) {
            placeBusSubpart(pBag, idx, p.x, gy, p.z, p.yaw, 0, 1.14 * s, 0.18 * s, 0.06, 0, 0, 0.28 * s, 0.36 * s, 0.14 * s, '#27272a');
          } else {
            placeBusSubpart(pBag, idx, 0, -500, 0, 0, 0, 0, 0, 0, 0, 0, 0.001, 0.001, 0.001);
          }
        }
      }

      for (const m of [pTorso, pPelvis, pHead, pHair, pArmL, pArmR, pLegL, pLegR, pCalfL, pCalfR, pShoeL, pShoeR, pBag]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }

    for (const m of [loM, upM, winM, intM, ledM, hvacM, doorM, tireM, rimM, headM, tailM, sigM]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });

  const castShadow = graphicsQuality !== 'low';

  return (
    <group>
      {/* 10 Functional Bus Stop Shelters with Route Poles & Benches */}
      {CITY_BUS_STOPS.map((stop) => (
        <BusStopShelter
          key={stop.id}
          stop={stop}
          streetLightsOn={atmo.streetLightsOn}
        />
      ))}

      {/* Multi-Part City Transit Buses */}
      <instancedMesh ref={lowerBodyRef} args={[undefined, undefined, busCount]} castShadow={castShadow} receiveShadow frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial metalness={0.45} roughness={0.28} clearcoat={0.88} />
      </instancedMesh>
      <instancedMesh ref={upperBodyRef} args={[undefined, undefined, busCount]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial metalness={0.35} roughness={0.32} clearcoat={0.75} />
      </instancedMesh>
      <instancedMesh ref={windowBandRef} args={[undefined, undefined, busCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial transparent opacity={0.52} roughness={0.06} metalness={0.35} clearcoat={1.0} reflectivity={0.95} />
      </instancedMesh>
      <instancedMesh ref={interiorCoreRef} args={[undefined, undefined, busCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          emissive="#fef0c7"
          emissiveIntensity={atmo.streetLightsOn ? 0.85 : 0.08}
          roughness={0.85}
        />
      </instancedMesh>
      <instancedMesh ref={destLedRef} args={[undefined, undefined, busCount * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={busDestTex} emissive="#ffffff" emissiveMap={busDestTex} emissiveIntensity={1.65} />
      </instancedMesh>
      <instancedMesh ref={hvacRoofRef} args={[undefined, undefined, busCount * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.55} metalness={0.35} />
      </instancedMesh>
      <instancedMesh ref={doorPanelRef} args={[undefined, undefined, busCount * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial color="#162130" metalness={0.5} roughness={0.18} clearcoat={0.9} />
      </instancedMesh>
      <instancedMesh ref={busWheelTireRef} args={[undefined, undefined, busCount * 6]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 14]} />
        <meshStandardMaterial color="#161920" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={busWheelRimRef} args={[undefined, undefined, busCount * 6]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
      </instancedMesh>
      <instancedMesh ref={busHeadRef} args={[undefined, undefined, busCount * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" emissive="#fff7dc" emissiveIntensity={atmo.headlightsOn ? 3.8 : 0.8} />
      </instancedMesh>
      <instancedMesh ref={busTailRef} args={[undefined, undefined, busCount * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" emissive="#ff2424" emissiveIntensity={atmo.streetLightsOn ? 3.2 : 1.6} />
      </instancedMesh>
      <instancedMesh ref={busSignalRef} args={[undefined, undefined, busCount * 2]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={3.4} />
      </instancedMesh>

      {/* Articulated Bus Stop Passengers (Seated on Benches, Standing, Boarding & Disembarking) */}
      <instancedMesh ref={pTorsoRef} args={[undefined, undefined, totalPax]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={pPelvisRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={pHeadRef} args={[undefined, undefined, totalPax]} castShadow={castShadow} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.68} />
      </instancedMesh>
      <instancedMesh ref={pHairRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={pArmLRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={pArmRRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={pLegLRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={pLegRRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={pCalfLRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={pCalfRRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={pShoeLRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.62} />
      </instancedMesh>
      <instancedMesh ref={pShoeRRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.62} />
      </instancedMesh>
      <instancedMesh ref={pBagRef} args={[undefined, undefined, totalPax]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.78} />
      </instancedMesh>
    </group>
  );
});
