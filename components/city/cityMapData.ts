import * as THREE from 'three';
import {CityWeatherMode, Position3D, TrackSegment} from '../../types';
import {createSeededRandom} from '../../utils';

export type CityDistrictType =
  | 'downtown'
  | 'shopping'
  | 'luxury'
  | 'park'
  | 'apartments'
  | 'industrial'
  | 'waterfront';

export interface CityBuildingSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  style:
    | 'glass_tower'
    | 'stepped_tower'
    | 'stone_tower'
    | 'retail'
    | 'villa'
    | 'apartment'
    | 'warehouse'
    | 'silo';
  baseColor: string;
  accentColor: string;
  podiumColor?: string;
  hasCrown?: boolean;
  hasSpire?: boolean;
  hasHelipad?: boolean;
  hasPool?: boolean;
  hasBalconies?: boolean;
  hasAwning?: boolean;
  awningColor?: string;
  signColor?: string;
  hasBillboard?: boolean;
}

export interface CityPropSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  kind:
    | 'tree_leaf'
    | 'tree_palm'
    | 'container'
    | 'bench'
    | 'planter'
    | 'yacht';
  color: string;
}

export interface ParkedCarSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  color: string;
  bodyStyle: 'sedan' | 'suv' | 'coupe';
}

export interface CityChunkData {
  id: string;
  gx: number;
  gz: number;
  centerX: number;
  centerZ: number;
  district: CityDistrictType;
  districtLabel: string;
  buildings: CityBuildingSpec[];
  props: CityPropSpec[];
  parkedCars: ParkedCarSpec[];
  hasUndergroundEntry?: boolean;
  hasParkPond?: boolean;
}

export interface DistantTowerSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  lit: boolean;
}

export interface CityAtmosphereConfig {
  id: CityWeatherMode;
  label: string;
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: Position3D;
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  cloudTint: string;
  cloudShadowTint: string;
  cloudOpacity: number;
  windowGlow: number;
  streetLightsOn: boolean;
  headlightsOn: boolean;
  wetRoads: boolean;
  dampPatches: number; // 0..1 specular puddle visibility
  rainIntensity: number;
  waterColor: string;
  exposure: number;
}

export const CITY_ATMOSPHERES: Record<CityWeatherMode, CityAtmosphereConfig> = {
  daylight: {
    id: 'daylight',
    label: 'DAYLIGHT',
    skyTop: '#1653a6',
    skyHorizon: '#89c9f5',
    skyBottom: '#dff0fc',
    fogColor: '#c3dff2',
    fogNear: 165,
    fogFar: 560,
    sunColor: '#fff6e3',
    sunIntensity: 3.7,
    sunPosition: [145, 185, -115],
    ambientColor: '#cde2fa',
    ambientIntensity: 1.55,
    hemiSkyColor: '#84c2f4',
    hemiGroundColor: '#667486',
    hemiIntensity: 1.25,
    cloudTint: '#ffffff',
    cloudShadowTint: '#b4c6dc',
    cloudOpacity: 0.78,
    windowGlow: 0.06,
    streetLightsOn: false,
    headlightsOn: false,
    wetRoads: false,
    dampPatches: 0.12,
    rainIntensity: 0,
    waterColor: '#0e6999',
    exposure: 0.96,
  },
  sunset: {
    id: 'sunset',
    label: 'GOLDEN SUNSET',
    skyTop: '#1a2554',
    skyHorizon: '#e96d2c',
    skyBottom: '#fcd38d',
    fogColor: '#de956e',
    fogNear: 125,
    fogFar: 465,
    sunColor: '#ff9b52',
    sunIntensity: 3.65,
    sunPosition: [255, 64, -140],
    ambientColor: '#f7c5a3',
    ambientIntensity: 1.5,
    hemiSkyColor: '#f58c42',
    hemiGroundColor: '#483b54',
    hemiIntensity: 1.2,
    cloudTint: '#ffd3b0',
    cloudShadowTint: '#7a526e',
    cloudOpacity: 0.84,
    windowGlow: 0.72,
    streetLightsOn: true,
    headlightsOn: true,
    wetRoads: false,
    dampPatches: 0.28,
    rainIntensity: 0,
    waterColor: '#1d496e',
    exposure: 0.94,
  },
  cloudy: {
    id: 'cloudy',
    label: 'OVERCAST',
    skyTop: '#56677c',
    skyHorizon: '#98aabD',
    skyBottom: '#c4d0dc',
    fogColor: '#a3b3c4',
    fogNear: 110,
    fogFar: 410,
    sunColor: '#e2eaf2',
    sunIntensity: 2.75,
    sunPosition: [90, 165, -80],
    ambientColor: '#c4d2e0',
    ambientIntensity: 1.85,
    hemiSkyColor: '#91a4b8',
    hemiGroundColor: '#556172',
    hemiIntensity: 1.38,
    cloudTint: '#cfd8e3',
    cloudShadowTint: '#738296',
    cloudOpacity: 0.94,
    windowGlow: 0.34,
    streetLightsOn: false,
    headlightsOn: true,
    wetRoads: false,
    dampPatches: 0.42,
    rainIntensity: 0,
    waterColor: '#2a4f69',
    exposure: 0.92,
  },
  rain: {
    id: 'rain',
    label: 'RAIN STORM',
    skyTop: '#1f2b3d',
    skyHorizon: '#485a70',
    skyBottom: '#6a7d94',
    fogColor: '#44556b',
    fogNear: 80,
    fogFar: 320,
    sunColor: '#aec4dc',
    sunIntensity: 2.45,
    sunPosition: [-100, 145, -75],
    ambientColor: '#95adc7',
    ambientIntensity: 1.6,
    hemiSkyColor: '#5c6f87',
    hemiGroundColor: '#2d3a4b',
    hemiIntensity: 1.25,
    cloudTint: '#75879e',
    cloudShadowTint: '#364457',
    cloudOpacity: 0.96,
    windowGlow: 0.96,
    streetLightsOn: true,
    headlightsOn: true,
    wetRoads: true,
    dampPatches: 1.0,
    rainIntensity: 1.0,
    waterColor: '#173045',
    exposure: 0.9,
  },
  night: {
    id: 'night',
    label: 'DUSK NIGHT',
    skyTop: '#030612',
    skyHorizon: '#0e1b38',
    skyBottom: '#18294c',
    fogColor: '#0c162c',
    fogNear: 78,
    fogFar: 350,
    sunColor: '#a6c8ff',
    sunIntensity: 2.3,
    sunPosition: [-125, 145, 115],
    ambientColor: '#5c78ad',
    ambientIntensity: 1.5,
    hemiSkyColor: '#3a5690',
    hemiGroundColor: '#182236',
    hemiIntensity: 1.18,
    cloudTint: '#24365c',
    cloudShadowTint: '#0e162b',
    cloudOpacity: 0.72,
    windowGlow: 1.75,
    streetLightsOn: true,
    headlightsOn: true,
    wetRoads: true,
    dampPatches: 0.95,
    rainIntensity: 0,
    waterColor: '#061428',
    exposure: 1.0,
  },
};

export const CITY_WEATHER_ORDER: readonly CityWeatherMode[] = [
  'daylight',
  'sunset',
  'cloudy',
  'rain',
  'night',
];

// Modular City Grid Constants (5x5 Blocks bounded by 6x6 Avenues)
export const BLOCK_PITCH = 96; // Distance between avenue centers
export const ROAD_WIDTH = 16;
export const BLOCK_INNER = BLOCK_PITCH - ROAD_WIDTH; // 80m x 80m usable block
export const AVENUE_COORDS = [-240, -144, -48, 48, 144, 240] as const;
export const BLOCK_CENTERS = [-192, -96, 0, 96, 192] as const;

// 5x5 District Map (gx: 0..4 West->East, gz: 0..4 North->South)
const DISTRICT_GRID: CityDistrictType[][] = [
  ['luxury', 'luxury', 'apartments', 'apartments', 'waterfront'],
  ['luxury', 'shopping', 'downtown', 'park', 'waterfront'],
  ['shopping', 'downtown', 'downtown', 'park', 'waterfront'],
  ['industrial', 'shopping', 'downtown', 'apartments', 'waterfront'],
  ['industrial', 'industrial', 'waterfront', 'waterfront', 'waterfront'],
];

const DISTRICT_NAMES: Record<CityDistrictType, string> = {
  downtown: 'Downtown Financial Core',
  shopping: 'Aurelia Shopping Boulevard',
  luxury: 'Solstice Luxury Terrace',
  park: 'Central Sky Park',
  apartments: 'Midtown Residences',
  industrial: 'Harbor Industrial Port',
  waterfront: 'Aurelia Bay Waterfront',
};

const CAR_COLORS = [
  '#dde4ec',
  '#1e293b',
  '#a61c2c',
  '#1d4ed8',
  '#c97a16',
  '#0f6b63',
  '#475569',
  '#f1f5f9',
  '#334155',
];

/** Builds all 25 modular city chunks deterministically for proximity streaming. */
export function buildCityChunks(): CityChunkData[] {
  const chunks: CityChunkData[] = [];

  for (let gz = 0; gz < 5; gz++) {
    for (let gx = 0; gx < 5; gx++) {
      const district = DISTRICT_GRID[gz][gx];
      const cx = BLOCK_CENTERS[gx];
      const cz = BLOCK_CENTERS[gz];
      const rng = createSeededRandom(gx * 97 + gz * 313 + 77);

      const buildings: CityBuildingSpec[] = [];
      const props: CityPropSpec[] = [];
      const parkedCars: ParkedCarSpec[] = [];
      let hasUndergroundEntry = false;
      let hasParkPond = false;

      // Center Downtown block (gx=2, gz=2): Open Plaza + Underground Parking access + Landmark Twin Towers
      if (gx === 2 && gz === 2) {
        hasUndergroundEntry = true;
        buildings.push(
          {
            id: `b-${gx}-${gz}-w`,
            x: cx - 25,
            z: cz - 14,
            width: 23,
            depth: 23,
            height: 106,
            style: 'stepped_tower',
            baseColor: '#1b2e46',
            accentColor: '#38bdf8',
            podiumColor: '#cfd6df',
            hasCrown: true,
            hasSpire: true,
            hasBillboard: true,
          },
          {
            id: `b-${gx}-${gz}-e`,
            x: cx + 25,
            z: cz + 12,
            width: 23,
            depth: 25,
            height: 118,
            style: 'glass_tower',
            baseColor: '#16273c',
            accentColor: '#facc15',
            podiumColor: '#334155',
            hasCrown: true,
            hasHelipad: true,
          },
        );
        for (let k = -26; k <= 26; k += 13) {
          props.push({
            x: cx + k,
            y: 0.2,
            z: cz - 35.5,
            rotY: rng() * 6,
            scale: 1.05,
            kind: 'tree_palm',
            color: '#2e7d32',
          });
          if (Math.abs(k) >= 13) {
            props.push({
              x: cx + k,
              y: 0.22,
              z: cz + 35.5,
              rotY: 0,
              scale: 1,
              kind: 'planter',
              color: '#3a7a42',
            });
          }
        }
      } else if (district === 'downtown') {
        // Rich Architectural Mix: Glass-and-Steel Curtain Towers, Stepped Towers & Limestone/Granite Corporate Towers
        const offsets: [number, number][] = [
          [-18.5, -18.5],
          [18.5, -18.5],
          [-18.5, 18.5],
          [18.5, 18.5],
        ];
        const glassPalette = ['#1b314a', '#223b54', '#1f2b3a', '#263d54'];
        const stonePalette = ['#c5beb2', '#adb4be', '#b8afa2'];
        offsets.forEach(([ox, oz], i) => {
          const w = 21 + rng() * 8;
          const d = 21 + rng() * 8;
          const h = 48 + rng() * 64;
          const stylePick =
            i === 2
              ? 'stone_tower'
              : i % 2 === 0
                ? 'glass_tower'
                : 'stepped_tower';
          buildings.push({
            id: `b-${gx}-${gz}-${i}`,
            x: cx + ox,
            z: cz + oz,
            width: w,
            depth: d,
            height: h,
            style: stylePick,
            baseColor:
              stylePick === 'stone_tower'
                ? stonePalette[Math.floor(rng() * stonePalette.length)]
                : glassPalette[Math.floor(rng() * glassPalette.length)],
            accentColor: i % 3 === 0 ? '#38bdf8' : i === 1 ? '#facc15' : '#e2e8f0',
            podiumColor: stylePick === 'stone_tower' ? '#5e6672' : '#d5dce4',
            hasCrown: h > 64,
            hasSpire: h > 86,
            hasHelipad: h > 72 && h <= 86,
            hasBillboard: i === 0 && (gx + gz) % 2 === 0,
          });
        });
        // Plaza planters, street benches & sidewalk trees
        for (let k = -26; k <= 26; k += 26) {
          props.push(
            {
              x: cx + k,
              y: 0.22,
              z: cz - 36.2,
              rotY: rng() * 6,
              scale: 0.95,
              kind: 'tree_leaf',
              color: '#2d6e3b',
            },
            {
              x: cx + k * 0.65,
              y: 0.22,
              z: cz + 36.2,
              rotY: 0,
              scale: 1,
              kind: 'planter',
              color: '#347840',
            },
          );
        }
      } else if (district === 'shopping') {
        const offsets: [number, number][] = [
          [-21, -20],
          [21, -20],
          [-21, 20],
          [21, 20],
          [0, 0],
        ];
        const shopPalette = ['#a99987', '#9c8673', '#7a8492', '#b0a393', '#606b7a'];
        const signColors = ['#38bdf8', '#f59e0b', '#f43f5e', '#10b981', '#e879f9'];
        const awningColors = ['#991b1b', '#1e3a5f', '#14532d', '#78350f', '#312e81'];
        offsets.forEach(([ox, oz], i) => {
          const isCenter = i === 4;
          buildings.push({
            id: `b-${gx}-${gz}-${i}`,
            x: cx + ox,
            z: cz + oz,
            width: isCenter ? 18 : 24,
            depth: isCenter ? 18 : 22,
            height: isCenter ? 24 : 14 + rng() * 14,
            style: 'retail',
            baseColor: shopPalette[Math.floor(rng() * shopPalette.length)],
            accentColor: '#1e293b',
            signColor: signColors[(gx + gz + i) % signColors.length],
            hasAwning: !isCenter,
            awningColor: awningColors[(gx + gz + i) % awningColors.length],
            hasBillboard: i === 1,
          });
        });
        for (let k = -26; k <= 26; k += 17) {
          props.push(
            {
              x: cx + k,
              y: 0.22,
              z: cz - 36.2,
              rotY: rng() * 6,
              scale: 0.92,
              kind: 'tree_leaf',
              color: '#2f6f3e',
            },
            {
              x: cx + k,
              y: 0.22,
              z: cz + 36.2,
              rotY: Math.PI,
              scale: 1,
              kind: 'bench',
              color: '#7c4a26',
            },
          );
        }
      } else if (district === 'luxury') {
        // Solstice Luxury Terrace: Coastal travertine/concrete villas, cantilevered balconies, infinity pools & lush palms
        const offsets: [number, number][] = [
          [-20, -18],
          [20, -18],
          [-20, 18],
          [20, 18],
        ];
        const villaPalette = ['#d8d2c7', '#ccc5b8', '#c2baa9', '#d2cbc0'];
        offsets.forEach(([ox, oz], i) => {
          buildings.push({
            id: `b-${gx}-${gz}-${i}`,
            x: cx + ox,
            z: cz + oz,
            width: 22 + rng() * 5,
            depth: 18 + rng() * 6,
            height: 10 + rng() * 13,
            style: 'villa',
            baseColor: villaPalette[(gx + gz + i) % villaPalette.length],
            accentColor: i % 2 === 0 ? '#8c5e3a' : '#645448',
            hasPool: true,
            hasBalconies: true,
          });
        });
        for (let t = 0; t < 10; t++) {
          const ang = (t / 10) * Math.PI * 2;
          props.push({
            x: cx + Math.cos(ang) * 34,
            y: 0.2,
            z: cz + Math.sin(ang) * 34,
            rotY: rng() * 6,
            scale: 0.95 + rng() * 0.35,
            kind: 'tree_palm',
            color: '#2e7d32',
          });
        }
        for (let k = -18; k <= 18; k += 18) {
          props.push({
            x: cx + k,
            y: 0.22,
            z: cz,
            rotY: 0,
            scale: 1.15,
            kind: 'planter',
            color: '#3b8246',
          });
        }
      } else if (district === 'park') {
        hasParkPond = true;
        for (let t = 0; t < 18; t++) {
          const ang = (t / 18) * Math.PI * 2;
          const r = 24 + (t % 2) * 8.5;
          props.push({
            x: cx + Math.cos(ang) * r,
            y: 0.2,
            z: cz + Math.sin(ang) * r,
            rotY: rng() * 6,
            scale: 1.0 + rng() * 0.45,
            kind: t % 3 === 0 ? 'tree_palm' : 'tree_leaf',
            color: t % 2 === 0 ? '#2b7038' : '#3a8444',
          });
        }
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2 + 0.3;
          props.push({
            x: cx + Math.cos(ang) * 18.5,
            y: 0.25,
            z: cz + Math.sin(ang) * 18.5,
            rotY: ang + Math.PI / 2,
            scale: 1,
            kind: 'bench',
            color: '#7c4a26',
          });
        }
      } else if (district === 'apartments') {
        const offsets: [number, number][] = [
          [-19, -18],
          [19, -18],
          [-19, 18],
          [19, 18],
        ];
        const aptColors = ['#7c6354', '#6e7784', '#8f7b6b', '#606b7a'];
        offsets.forEach(([ox, oz], i) => {
          buildings.push({
            id: `b-${gx}-${gz}-${i}`,
            x: cx + ox,
            z: cz + oz,
            width: 24,
            depth: 20,
            height: 24 + rng() * 20,
            style: 'apartment',
            baseColor: aptColors[(gx + gz + i) % aptColors.length],
            accentColor: '#cbd5e1',
            hasBalconies: true,
          });
        });
        for (let k = -24; k <= 24; k += 24) {
          props.push({
            x: cx + k,
            y: 0.2,
            z: cz,
            rotY: rng() * 6,
            scale: 1.0,
            kind: 'tree_leaf',
            color: '#2e7139',
          });
        }
      } else if (district === 'industrial') {
        buildings.push(
          {
            id: `b-${gx}-${gz}-wh1`,
            x: cx - 16,
            z: cz - 14,
            width: 34,
            depth: 24,
            height: 12.5,
            style: 'warehouse',
            baseColor: '#4b5563',
            accentColor: '#f59e0b',
          },
          {
            id: `b-${gx}-${gz}-wh2`,
            x: cx + 18,
            z: cz + 14,
            width: 26,
            depth: 22,
            height: 10.5,
            style: 'warehouse',
            baseColor: '#374151',
            accentColor: '#0ea5e9',
          },
          {
            id: `b-${gx}-${gz}-silo`,
            x: cx + 22,
            z: cz - 18,
            width: 11,
            depth: 11,
            height: 21,
            style: 'silo',
            baseColor: '#94a3b8',
            accentColor: '#e2e8f0',
          },
        );
        const containerColors = ['#b91c1c', '#1d4ed8', '#d97706', '#047857'];
        for (let c = 0; c < 4; c++) {
          props.push({
            x: cx - 22 + c * 9,
            y: 1.4,
            z: cz + 22,
            rotY: 0,
            scale: 1,
            kind: 'container',
            color: containerColors[c % containerColors.length],
          });
        }
      } else if (district === 'waterfront') {
        buildings.push({
          id: `b-${gx}-${gz}-club`,
          x: cx - 14,
          z: cz - 12,
          width: 21,
          depth: 16,
          height: 9,
          style: 'villa',
          baseColor: '#f1ede4',
          accentColor: '#0284c7',
          hasPool: true,
          hasBalconies: true,
        });
        for (let p = 0; p < 6; p++) {
          props.push({
            x: cx - 30 + p * 12,
            y: 0.2,
            z: cz + 28,
            rotY: rng() * 6,
            scale: 1.1,
            kind: 'tree_palm',
            color: '#2e7d32',
          });
        }
        if (gx === 4) {
          props.push({
            x: cx + 68,
            y: -2.2,
            z: cz + (rng() - 0.5) * 28,
            rotY: Math.PI * 0.5,
            scale: 1.15,
            kind: 'yacht',
            color: '#f8fafc',
          });
        }
        if (gz === 4) {
          props.push({
            x: cx + (rng() - 0.5) * 28,
            y: -2.2,
            z: cz + 68,
            rotY: 0,
            scale: 1.15,
            kind: 'yacht',
            color: '#f8fafc',
          });
        }
      }

      // Parked cars placed strictly in off-street garages, villa driveways & loading yards (NEVER on pedestrian footpaths!)
      if (hasUndergroundEntry) {
        // Underground Parking Garage bays (y = -5.58, cleanly inside marked concrete parking bays)
        for (let row = -22; row <= 22; row += 11) {
          parkedCars.push({
            x: -25.5,
            y: -5.58,
            z: row,
            rotY: Math.PI * 0.5,
            color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
            bodyStyle: Math.abs(row) === 11 ? 'suv' : 'coupe',
          });
          parkedCars.push({
            x: 25.5,
            y: -5.58,
            z: row,
            rotY: -Math.PI * 0.5,
            color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
            bodyStyle: row === 0 ? 'suv' : 'sedan',
          });
        }
      } else if (district === 'luxury') {
        // Luxury Villa private driveways (inside the villa courtyard, well clear of public footpaths)
        parkedCars.push(
          {
            x: cx - 18,
            y: 0.22,
            z: cz - 4,
            rotY: 0,
            color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
            bodyStyle: 'coupe',
          },
          {
            x: cx + 18,
            y: 0.22,
            z: cz + 4,
            rotY: Math.PI,
            color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
            bodyStyle: 'suv',
          },
        );
      } else if (district === 'industrial') {
        // Industrial loading dock aprons (clear of footpaths)
        parkedCars.push({
          x: cx + 10,
          y: 0.22,
          z: cz + 2,
          rotY: Math.PI * 0.5,
          color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
          bodyStyle: 'suv',
        });
      }

      chunks.push({
        id: `chunk-${gx}-${gz}`,
        gx,
        gz,
        centerX: cx,
        centerZ: cz,
        district,
        districtLabel: DISTRICT_NAMES[district],
        buildings,
        props,
        parkedCars,
        hasUndergroundEntry,
        hasParkPond,
      });
    }
  }

  return chunks;
}

/** Builds distant surrounding outer-ring city skyline towers & bay headland silhouettes so there are zero empty void edges. */
export function buildDistantSkylineRing(): DistantTowerSpec[] {
  const rng = createSeededRandom(4421);
  const towers: DistantTowerSpec[] = [];
  const palette = ['#1d2c3f', '#26374d', '#2f4056', '#3a495e', '#1e293b'];

  // Continuous North & West inland metropolitan horizon skyline
  for (let i = 0; i < 64; i++) {
    const isNorth = i < 32;
    const u = ((i % 32) / 31) * 760 - 380;
    const depth = 315 + rng() * 115;
    const x = isNorth ? u : -depth;
    const z = isNorth ? -depth : u;
    towers.push({
      x,
      z,
      w: 18 + rng() * 24,
      d: 18 + rng() * 24,
      h: 24 + rng() * 98,
      color: palette[Math.floor(rng() * palette.length)],
      lit: rng() > 0.35,
    });
  }

  // Far-Bay distant skyline peninsula across Aurelia Bay (East & South-East horizon)
  for (let i = 0; i < 26; i++) {
    const ang = -0.35 + (i / 25) * 1.95; // East -> South arc across the water
    const r = 490 + rng() * 75;
    towers.push({
      x: Math.cos(ang) * r,
      z: Math.sin(ang) * r,
      w: 22 + rng() * 28,
      d: 22 + rng() * 28,
      h: 26 + rng() * 82,
      color: palette[Math.floor(rng() * palette.length)],
      lit: rng() > 0.4,
    });
  }

  return towers;
}

/**
 * Generates physical drivable TrackSegments for the Free Drive Metropolis:
 * - Main ground city deck (with an opening for the Underground Parking ramp)
 * - Underground Parking Garage floor (-5.8m) + smooth entry & exit ramps
 * - Elevated Multi-Level Expressway Loop (+8.5m) + sweeping on/off-ramps
 */
export function buildMetropolisDriveSegments(): TrackSegment[] {
  const segs: TrackSegment[] = [];
  const qFlat: [number, number, number, number] = [0, 0, 0, 1];

  const makeRamp = (
    id: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    width: number,
    length: number,
    style: TrackSegment['style'] = 'ramp',
    isBoost = false,
  ): TrackSegment => {
    const e = new THREE.Euler(pitch, yaw, 0, 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(e);
    return {
      id,
      position: [x, y, z],
      rotation: [pitch, yaw, 0],
      quaternion: [q.x, q.y, q.z, q.w],
      width,
      height: 0.9,
      length,
      style,
      guardrails: false,
      isBoost,
    };
  };

  // 1. Main City Ground Deck split cleanly around the Underground Garage Ramp Well (x: -10..10, z: -26..26)
  segs.push({
    id: 'city-ground-w',
    position: [-140, -0.6, 0],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 260,
    height: 1.2,
    length: 540,
    style: 'highway',
  });
  segs.push({
    id: 'city-ground-e',
    position: [140, -0.6, 0],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 260,
    height: 1.2,
    length: 540,
    style: 'highway',
  });
  segs.push({
    id: 'city-ground-cn',
    position: [0, -0.6, -148],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 20.5,
    height: 1.2,
    length: 244,
    style: 'highway',
  });
  segs.push({
    id: 'city-ground-cs',
    position: [0, -0.6, 148],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 20.5,
    height: 1.2,
    length: 244,
    style: 'highway',
  });

  // 2. Underground Parking Garage Deck (y = -5.6m) + North & South Ramps
  segs.push({
    id: 'city-ug-floor',
    position: [0, -6.2, 0],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 68,
    height: 1.2,
    length: 78,
    style: 'highway',
  });
  segs.push(
    makeRamp(
      'city-ug-ramp-n',
      0,
      -3.25,
      -15,
      Math.PI,
      THREE.MathUtils.degToRad(-14.2),
      15,
      23.5,
    ),
  );
  segs.push(
    makeRamp(
      'city-ug-ramp-s',
      0,
      -3.25,
      15,
      0,
      THREE.MathUtils.degToRad(-14.2),
      15,
      23.5,
    ),
  );

  // 3. Elevated Multi-Level Expressway & Flyover Ring (y = +8.5m) around Downtown
  const hwyY = 8.05;
  segs.push({
    id: 'city-hwy-n',
    position: [0, hwyY, -144],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 304,
    height: 0.9,
    length: 15,
    style: 'bridge',
  });
  segs.push({
    id: 'city-hwy-s',
    position: [0, hwyY, 144],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 304,
    height: 0.9,
    length: 15,
    style: 'bridge',
  });
  segs.push({
    id: 'city-hwy-w',
    position: [-144, hwyY, 0],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 15,
    height: 0.9,
    length: 288,
    style: 'bridge',
  });
  segs.push({
    id: 'city-hwy-e',
    position: [144, hwyY, 0],
    rotation: [0, 0, 0],
    quaternion: qFlat,
    width: 15,
    height: 0.9,
    length: 288,
    style: 'bridge',
  });

  // 4. Four Wide On-Ramps / Off-Ramps connecting ground avenues to the +8.5m Elevated Highway
  segs.push(
    makeRamp(
      'city-hwy-ramp-sw',
      -144,
      3.8,
      166,
      0,
      THREE.MathUtils.degToRad(10.8),
      13.5,
      46,
      'boost',
      true,
    ),
  );
  segs.push(
    makeRamp(
      'city-hwy-ramp-ne',
      144,
      3.8,
      -166,
      Math.PI,
      THREE.MathUtils.degToRad(10.8),
      13.5,
      46,
      'boost',
      true,
    ),
  );
  segs.push(
    makeRamp(
      'city-hwy-ramp-cn',
      -48,
      3.8,
      -121,
      0,
      THREE.MathUtils.degToRad(10.8),
      12.5,
      46,
      'ramp',
      false,
    ),
  );
  segs.push(
    makeRamp(
      'city-hwy-ramp-cs',
      48,
      3.8,
      121,
      Math.PI,
      THREE.MathUtils.degToRad(10.8),
      12.5,
      46,
      'ramp',
      false,
    ),
  );

  return segs;
}

export interface BusStopSpec {
  id: string;
  name: string;
  routeAxis: 'x' | 'z';
  routeDir: 1 | -1; // Bus travel direction along routeAxis
  aveCoord: number; // Avenue center coordinate
  stopPos: number; // Coordinate along routeAxis where bus stops
  // Shelter placement strictly on the sidewalk (curb is at ave ± 8.0)
  shelterX: number;
  shelterZ: number;
  shelterRotY: number;
  // Curb boarding edge coordinate on the road-facing side of the sidewalk
  curbX: number;
  curbZ: number;
  // Normal pointing from curb into the sidewalk (outward from road)
  sidewalkNormalX: number;
  sidewalkNormalZ: number;
}

/**
 * 10 Scheduled City Transit Bus Stops placed strictly on avenue sidewalks facing the outer bus lane.
 * Includes stops right near spawn on West Downtown Ave (-48) & Central Blvd (48) so players immediately
 * see waiting/seated crowds and arriving buses picking up & dropping off passengers.
 */
export const CITY_BUS_STOPS: readonly BusStopSpec[] = [
  // Route A: Avenue x = -48 Northbound (dir = -1, outer lane at x = -48 + 5.55 = -42.45, sidewalk on +X side at x = -38.1)
  {
    id: 'bs-w-nb-1',
    name: 'Downtown Financial Plaza',
    routeAxis: 'z',
    routeDir: -1,
    aveCoord: -48,
    stopPos: 4,
    shelterX: -38.0,
    shelterZ: 4,
    shelterRotY: -Math.PI * 0.5,
    curbX: -40.0,
    curbZ: 4,
    sidewalkNormalX: 1,
    sidewalkNormalZ: 0,
  },
  {
    id: 'bs-w-nb-2',
    name: 'Midtown North Station',
    routeAxis: 'z',
    routeDir: -1,
    aveCoord: -48,
    stopPos: -96,
    shelterX: -38.0,
    shelterZ: -96,
    shelterRotY: -Math.PI * 0.5,
    curbX: -40.0,
    curbZ: -96,
    sidewalkNormalX: 1,
    sidewalkNormalZ: 0,
  },
  {
    id: 'bs-w-nb-3',
    name: 'Shopping South Stop',
    routeAxis: 'z',
    routeDir: -1,
    aveCoord: -48,
    stopPos: 100,
    shelterX: -38.0,
    shelterZ: 100,
    shelterRotY: -Math.PI * 0.5,
    curbX: -40.0,
    curbZ: 100,
    sidewalkNormalX: 1,
    sidewalkNormalZ: 0,
  },

  // Route B: Avenue x = 48 Southbound (dir = +1, outer lane at x = 48 - 5.55 = 42.45, sidewalk on -X side at x = 38.0)
  {
    id: 'bs-e-sb-1',
    name: 'Central Park West',
    routeAxis: 'z',
    routeDir: 1,
    aveCoord: 48,
    stopPos: -96,
    shelterX: 38.0,
    shelterZ: -96,
    shelterRotY: Math.PI * 0.5,
    curbX: 40.0,
    curbZ: -96,
    sidewalkNormalX: -1,
    sidewalkNormalZ: 0,
  },
  {
    id: 'bs-e-sb-2',
    name: 'Downtown East Tower',
    routeAxis: 'z',
    routeDir: 1,
    aveCoord: 48,
    stopPos: 4,
    shelterX: 38.0,
    shelterZ: 4,
    shelterRotY: Math.PI * 0.5,
    curbX: 40.0,
    curbZ: 4,
    sidewalkNormalX: -1,
    sidewalkNormalZ: 0,
  },
  {
    id: 'bs-e-sb-3',
    name: 'Bayfront Promenade',
    routeAxis: 'z',
    routeDir: 1,
    aveCoord: 48,
    stopPos: 100,
    shelterX: 38.0,
    shelterZ: 100,
    shelterRotY: Math.PI * 0.5,
    curbX: 40.0,
    curbZ: 100,
    sidewalkNormalX: -1,
    sidewalkNormalZ: 0,
  },

  // Route C: Avenue z = 48 Eastbound (dir = +1, outer lane at z = 48 + 5.55 = 53.55, sidewalk on +Z side at z = 58.0)
  {
    id: 'bs-s-eb-1',
    name: 'Aurelia Shopping Blvd',
    routeAxis: 'x',
    routeDir: 1,
    aveCoord: 48,
    stopPos: -96,
    shelterX: -96,
    shelterZ: 58.0,
    shelterRotY: Math.PI,
    curbX: -96,
    curbZ: 56.0,
    sidewalkNormalX: 0,
    sidewalkNormalZ: 1,
  },
  {
    id: 'bs-s-eb-2',
    name: 'Financial Center South',
    routeAxis: 'x',
    routeDir: 1,
    aveCoord: 48,
    stopPos: 0,
    shelterX: 0,
    shelterZ: 58.0,
    shelterRotY: Math.PI,
    curbX: 0,
    curbZ: 56.0,
    sidewalkNormalX: 0,
    sidewalkNormalZ: 1,
  },

  // Route D: Avenue z = -48 Westbound (dir = -1, outer lane at z = -48 - 5.55 = -53.55, sidewalk on -Z side at z = -58.0)
  {
    id: 'bs-n-wb-1',
    name: 'Sky Park North Gate',
    routeAxis: 'x',
    routeDir: -1,
    aveCoord: -48,
    stopPos: 96,
    shelterX: 96,
    shelterZ: -58.0,
    shelterRotY: 0,
    curbX: 96,
    curbZ: -56.0,
    sidewalkNormalX: 0,
    sidewalkNormalZ: -1,
  },
  {
    id: 'bs-n-wb-2',
    name: 'Solstice Terrace Link',
    routeAxis: 'x',
    routeDir: -1,
    aveCoord: -48,
    stopPos: -96,
    shelterX: -96,
    shelterZ: -58.0,
    shelterRotY: 0,
    curbX: -96,
    curbZ: -56.0,
    sidewalkNormalX: 0,
    sidewalkNormalZ: -1,
  },
];

/** Returns a human-readable district name based on the player's live 3D coordinates. */
export function getCityDistrictAt(x: number, y: number, z: number): string {
  if (y < -2.5 && Math.abs(x) < 42 && Math.abs(z) < 46) {
    return 'Underground Parking Garage';
  }
  if (y > 5.5) {
    return 'Elevated Skyway Expressway';
  }
  if (x > 246 || z > 246) {
    return 'Aurelia Bay Waterfront';
  }
  const gx = THREE.MathUtils.clamp(Math.floor((x + 240) / BLOCK_PITCH), 0, 4);
  const gz = THREE.MathUtils.clamp(Math.floor((z + 240) / BLOCK_PITCH), 0, 4);
  return DISTRICT_NAMES[DISTRICT_GRID[gz][gx]] ?? 'Aurelia Bay Metropolis';
}
