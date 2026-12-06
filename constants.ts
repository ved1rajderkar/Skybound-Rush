import {
  AudioMixSettings,
  ChallengeDefinition,
  ExhaustType,
  PaintFinish,
  VehicleCustomization,
  VehicleDamageState,
  VehicleId,
  VehicleSpec,
  WheelDesign,
  WindowTint,
  WorldId,
  WorldTheme,
} from './types';
import {MusicTrack} from './utils/helper';

/** Thematic styling tokens for Skybound Rush. */
export const THEME = {
  primaryColor: '#06b6d4',
  secondaryColor: '#facc15',
  accentColor: '#22d3ee',
  surfaceDark: '#090d14',
  surfacePanel: '#111827',
  fontDisplay: "'Chakra Petch', system-ui, sans-serif",
  fontBody: "'Inter', system-ui, sans-serif",
};

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  masterVolume: 0.9,
  engineVolume: 0.85,
  vehicleFxVolume: 0.75,
  environmentVolume: 0.55,
  musicVolume: 0.3,
  uiVolume: 0.65,
  musicMuted: false,
  sfxMuted: false,
};

/** Game configuration schema. */
export const CONFIG = {
  title: {
    value: 'Skybound Rush',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },
  fov: {
    value: 66,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 50,
    max: 95,
    step: 2,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera Offset X',
    group: 'Camera',
  },
  cameraY: {
    value: 3.4,
    type: 'number',
    label: 'Chase Camera Height',
    group: 'Camera',
    min: 2,
    max: 8,
    step: 0.2,
  },
  cameraZ: {
    value: 7.8,
    type: 'number',
    label: 'Chase Camera Distance',
    group: 'Camera',
    min: 4,
    max: 14,
    step: 0.5,
  },
  backgroundColor: {
    value: '#87c5f5',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#06b6d4',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Chakra Petch', sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#cce4ff',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.6,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 1.0,
    max: 4.0,
    step: 0.1,
  },
  sunColor: {
    value: '#fff7e6',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.6,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 2.0,
    max: 8.0,
    step: 0.2,
  },
  hemiSkyColor: {
    value: '#9bd3ff',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#7b8a9c',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.2,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 3.0,
    step: 0.1,
  },
  gravity: {
    value: -20,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -32,
    max: -10,
    step: 1,
  },
  boostMultiplier: {
    value: 1.38,
    type: 'number',
    label: 'Boost Pad Multiplier',
    group: 'Physics',
    min: 1.1,
    max: 1.8,
    step: 0.05,
  },
  airControlTorque: {
    value: 2.2,
    type: 'number',
    label: 'Air Attitude Control',
    group: 'Physics',
    min: 0.5,
    max: 4.5,
    step: 0.2,
  },
  handbrakeGripFactor: {
    value: 0.28,
    type: 'number',
    label: 'Handbrake Drift Slip',
    group: 'Physics',
    min: 0.1,
    max: 0.8,
    step: 0.05,
  },
  checkpointRadius: {
    value: 8.5,
    type: 'number',
    label: 'Checkpoint Trigger Radius',
    group: 'Rules',
  },
  fallResetOffset: {
    value: 22,
    type: 'number',
    label: 'Fall Reset Depth',
    group: 'Rules',
  },
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },
  defaultMusicVolume: {
    value: 0.3,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  defaultSfxVolume: {
    value: 0.75,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
    min: 0,
    max: 1,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value:
      'https://storage.googleapis.com/assets-gen-playground/musiclibrary/nitro_circuit.mp3',
    type: 'string',
    label: 'Background Music URL',
    group: 'AUDIO',
  },
};

const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

export const PAINT_COLORS: readonly {name: string; hex: string}[] = [
  {name: 'Metallic Racing Red', hex: '#b81426'},
  {name: 'Glacier White', hex: '#e8eef5'},
  {name: 'Cobalt Blue', hex: '#1d6feb'},
  {name: 'Solar Amber', hex: '#eab308'},
  {name: 'Emerald', hex: '#10b981'},
  {name: 'Obsidian Black', hex: '#181c24'},
  {name: 'Gunmetal Silver', hex: '#64748b'},
  {name: 'Sunset Copper', hex: '#c2410c'},
];

export const WHEEL_COLORS: readonly {name: string; hex: string}[] = [
  {name: 'Machined Silver', hex: '#d4dce6'},
  {name: 'Satin Black', hex: '#181b22'},
  {name: 'Track Gold', hex: '#d97706'},
  {name: 'Gunmetal Bronze', hex: '#78716c'},
  {name: 'Crimson Lip', hex: '#b91c1c'},
];

export const PAINT_FINISH_OPTIONS: readonly {
  id: PaintFinish;
  label: string;
  price: number;
}[] = [
  {id: 'metallic', label: 'Metallic', price: 0},
  {id: 'glossy', label: 'Deep Gloss', price: 250},
  {id: 'matte', label: 'Stealth Matte', price: 350},
];

export const WHEEL_DESIGN_OPTIONS: readonly {
  id: WheelDesign;
  label: string;
  price: number;
}[] = [
  {id: 'split5', label: 'Split-5 Y', price: 0},
  {id: 'mesh10', label: '10-Spoke Mesh', price: 320},
  {id: 'turbine', label: 'Aero Turbine', price: 450},
  {id: 'deepdish', label: 'Forged Dish', price: 580},
];

export const WINDOW_TINT_OPTIONS: readonly {
  id: WindowTint;
  label: string;
}[] = [
  {id: 'clear', label: 'Crystal Clear'},
  {id: 'smoke', label: 'Factory Smoke'},
  {id: 'dark', label: 'Limo Dark'},
];

export const EXHAUST_OPTIONS: readonly {
  id: ExhaustType;
  label: string;
  price: number;
  desc: string;
}[] = [
  {id: 'stock', label: 'Standard Exhaust', price: 0, desc: 'Factory tuned muffler'},
  {id: 'sport', label: 'Sport Exhaust', price: 400, desc: '+3% Top End · Deeper growl'},
  {id: 'performance', label: 'Performance Exhaust', price: 850, desc: '+6% Power · Exhaust pops'},
  {id: 'titanium', label: 'Titanium Race Quad', price: 1400, desc: '+9% Power · Crisp race bark'},
];

export const PERFORMANCE_UPGRADES = {
  engine: {
    label: 'Engine Tuning',
    max: 3,
    tiers: ['Stock Block', 'Forged Internals', 'Stage 2 Cam', 'Race Blueprint'],
    prices: [0, 450, 900, 1500],
  },
  turbo: {
    label: 'Turbocharger',
    max: 3,
    tiers: ['Naturally Aspirated', 'Street Turbo', 'Twin-Scroll', 'Race Boost'],
    prices: [0, 550, 1050, 1700],
  },
  intake: {
    label: 'Air Intake',
    max: 2,
    tiers: ['Stock Airbox', 'Cold Air Cone', 'Carbon Ram Intake'],
    prices: [0, 300, 650],
  },
  ecu: {
    label: 'ECU Tuning',
    max: 2,
    tiers: ['Factory Map', 'Sport Remap', 'Track Telemetry ECU'],
    prices: [0, 380, 780],
  },
  cooling: {
    label: 'Cooling System',
    max: 2,
    tiers: ['Stock Radiator', 'Alloy Core', 'Dual Intercooler'],
    prices: [0, 280, 600],
  },
  transmission: {
    label: 'Transmission',
    max: 2,
    tiers: ['6-Speed Street', 'Close-Ratio Sport', 'Sequential Gearbox'],
    prices: [0, 450, 950],
  },
  suspension: {
    label: 'Suspension',
    max: 3,
    tiers: ['Standard Dampers', 'Sport Springs', 'Racing Coilovers', 'Active Track Rig'],
    prices: [0, 400, 820, 1350],
  },
  brakes: {
    label: 'Brake System',
    max: 2,
    tiers: ['Standard Discs', 'Drilled Sport', 'Carbon Ceramic'],
    prices: [0, 350, 780],
  },
  tires: {
    label: 'Tires & Compound',
    max: 2,
    tiers: ['All-Season Street', 'Sport Semi-Slick', 'Racing Slicks'],
    prices: [0, 420, 880],
  },
} as const;

export const AERO_UPGRADES: readonly {
  key: keyof VehicleCustomization['aero'];
  label: string;
  price: number;
  desc: string;
}[] = [
  {key: 'splitter', label: 'Carbon Front Splitter', price: 320, desc: 'Front downforce & turn-in'},
  {key: 'skirts', label: 'Aero Side Skirts', price: 280, desc: 'Underbody airflow seal'},
  {key: 'diffuser', label: 'Rear Venturi Diffuser', price: 360, desc: 'High-speed rear stability'},
  {key: 'spoiler', label: 'GT Airfoil Spoiler', price: 480, desc: 'Maximum cornering grip'},
  {key: 'bodyKit', label: 'Widebody Aero Kit', price: 950, desc: 'Flared fenders & aero package'},
];

export function createZeroDamage(): VehicleDamageState {
  return {front: 0, rear: 0, left: 0, right: 0};
}

export function getDamageSeverity(dmg: VehicleDamageState): number {
  const avg = (dmg.front + dmg.rear + dmg.left + dmg.right) * 0.25;
  return Math.min(1, Math.max(0, Math.max(avg * 1.35, Math.max(dmg.front, dmg.rear, dmg.left, dmg.right) * 0.75)));
}

export function getRepairCost(dmg: VehicleDamageState): number {
  const sev = getDamageSeverity(dmg);
  if (sev < 0.02) return 0;
  return Math.max(40, Math.round(sev * 480));
}

export function createDefaultVehicleCustomization(
  id: VehicleId,
): VehicleCustomization {
  return {
    paintColor: VEHICLES[id].defaultColor,
    paintFinish: 'metallic',
    wheelDesign: id === 'apex_stratos' ? 'mesh10' : 'split5',
    wheelColor: id === 'apex_stratos' ? '#d97706' : '#d4dce6',
    windowTint: 'smoke',
    exhaust: 'stock',
    rideHeight: 0,
    engine: 0,
    turbo: 0,
    intake: 0,
    ecu: 0,
    cooling: 0,
    transmission: 0,
    suspension: 0,
    brakes: 0,
    tires: 0,
    aero: {
      splitter: true,
      spoiler: id === 'veloce_gt' || id === 'apex_stratos',
      diffuser: true,
      skirts: true,
      bodyKit: false,
    },
    unlockedExhausts: ['stock'],
    unlockedWheels: [id === 'apex_stratos' ? 'mesh10' : 'split5'],
    unlockedFinishes: ['metallic'],
    damage: createZeroDamage(),
  };
}

/** Computes live driving physics & display stats from base VehicleSpec + installed upgrades. */
export function computeEffectiveVehicleStats(
  spec: VehicleSpec,
  custom: VehicleCustomization,
) {
  const exhaustBonus =
    custom.exhaust === 'titanium'
      ? 0.09
      : custom.exhaust === 'performance'
        ? 0.06
        : custom.exhaust === 'sport'
          ? 0.03
          : 0;

  const aeroCount =
    (custom.aero.splitter ? 1 : 0) +
    (custom.aero.spoiler ? 1.5 : 0) +
    (custom.aero.diffuser ? 1 : 0) +
    (custom.aero.skirts ? 0.5 : 0) +
    (custom.aero.bodyKit ? 1.5 : 0);

  const speedMult =
    1 +
    custom.engine * 0.045 +
    custom.turbo * 0.035 +
    custom.ecu * 0.04 +
    exhaustBonus;

  const accelMult =
    1 +
    custom.engine * 0.06 +
    custom.turbo * 0.075 +
    custom.intake * 0.045 +
    custom.transmission * 0.065 +
    custom.cooling * 0.03;

  const brakeMult = 1 + custom.brakes * 0.14;
  const handlingMult = 1 + custom.suspension * 0.065 + aeroCount * 0.015;
  const gripMult = 1 + custom.tires * 0.12 + custom.suspension * 0.04 + aeroCount * 0.025;

  const dmgSev = getDamageSeverity(custom.damage);
  const dmgPenalty = 1 - dmgSev * 0.08; // Slight mechanical drag when heavily wrecked

  return {
    maxSpeed: spec.maxSpeed * speedMult * dmgPenalty,
    acceleration: spec.acceleration * accelMult * dmgPenalty,
    braking: spec.braking * brakeMult,
    handling: spec.handling * handlingMult,
    grip: spec.grip * gripMult,
    suspensionTravel: spec.suspensionTravel + custom.suspension * 0.02,
    suspensionStiffness: spec.suspensionStiffness + custom.suspension * 2.5,
    airControl: spec.airControl + aeroCount * 0.04,
    boostBonus: 1 + custom.turbo * 0.04 + custom.cooling * 0.035,
    displayStats: {
      speed: Math.min(100, Math.round(spec.stats.speed * speedMult)),
      acceleration: Math.min(100, Math.round(spec.stats.acceleration * accelMult)),
      handling: Math.min(100, Math.round(spec.stats.handling * (0.65 * handlingMult + 0.35 * gripMult))),
      braking: Math.min(100, Math.round(spec.stats.braking * brakeMult)),
    },
  };
}

/** Four original vehicle classes with distinct 3D rigs, physics profiles, and engine audio signatures. */
export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  veloce_gt: {
    id: 'veloce_gt',
    name: 'Veloce GT-R',
    category: 'sports',
    categoryLabel: 'Sports Car',
    tagline: 'Balanced aero coupe with deep inline-6 performance bite.',
    price: 0,
    unlockRequirement: 'Starter Vehicle',
    maxSpeed: 46,
    acceleration: 24,
    braking: 36,
    handling: 2.35,
    grip: 10.5,
    suspensionTravel: 0.16,
    suspensionStiffness: 14,
    airControl: 1.0,
    pitchScale: 1.0,
    defaultColor: '#b81426',
    accentColor: '#1e293b',
    stats: {
      speed: 74,
      acceleration: 72,
      handling: 82,
      braking: 80,
    },
  },
  titan_terra: {
    id: 'titan_terra',
    name: 'Titan Terra 4x4',
    category: 'offroad',
    categoryLabel: 'Off-Roader',
    tagline: 'Throaty V8 torque with long-travel suspension over rough decks.',
    price: 1000,
    unlockRequirement: '1,000 CR',
    maxSpeed: 42,
    acceleration: 24.5,
    braking: 35,
    handling: 2.12,
    grip: 12.6,
    suspensionTravel: 0.28,
    suspensionStiffness: 10,
    airControl: 1.15,
    pitchScale: 0.74,
    defaultColor: '#eab308',
    accentColor: '#1f2937',
    stats: {
      speed: 66,
      acceleration: 74,
      handling: 76,
      braking: 78,
    },
  },
  volt_aero: {
    id: 'volt_aero',
    name: 'Volt Aero R1',
    category: 'motorcycle',
    categoryLabel: 'Motorcycle',
    tagline: 'High-revving sportbike with razor-thin profile and rapid lean.',
    price: 1600,
    unlockRequirement: '1,600 CR',
    maxSpeed: 50,
    acceleration: 31,
    braking: 35,
    handling: 2.85,
    grip: 9.8,
    suspensionTravel: 0.2,
    suspensionStiffness: 13,
    airControl: 1.35,
    pitchScale: 1.42,
    defaultColor: '#1d6feb',
    accentColor: '#f8fafc',
    stats: {
      speed: 84,
      acceleration: 92,
      handling: 92,
      braking: 76,
    },
  },
  apex_stratos: {
    id: 'apex_stratos',
    name: 'Apex Stratos',
    category: 'supercar',
    categoryLabel: 'Supercar',
    tagline: 'High-revving V12 downforce wedge built for extreme skyways.',
    price: 2600,
    unlockRequirement: '2,600 CR',
    maxSpeed: 56,
    acceleration: 27,
    braking: 40,
    handling: 2.2,
    grip: 11.8,
    suspensionTravel: 0.11,
    suspensionStiffness: 18,
    airControl: 0.9,
    pitchScale: 1.26,
    defaultColor: '#e8eef5',
    accentColor: '#facc15',
    stats: {
      speed: 94,
      acceleration: 86,
      handling: 80,
      braking: 90,
    },
  },
};

export const VEHICLE_ORDER: readonly VehicleId[] = [
  'veloce_gt',
  'titan_terra',
  'volt_aero',
  'apex_stratos',
];

/** Five atmospheric worlds across 30 progressive levels. */
export const WORLD_THEMES: Record<WorldId, WorldTheme> = {
  1: {
    id: 1,
    name: 'Sky Training',
    subtitle: 'Golden Morning Horizons',
    difficulty: 'Easy - Medium',
    skyTop: '#2b6cb0',
    skyHorizon: '#bee3f8',
    skyBottom: '#fefcbf',
    fogColor: '#cde4f7',
    fogNear: 95,
    fogFar: 380,
    sunColor: '#fff9e6',
    sunIntensity: 3.6,
    ambientColor: '#d4e8ff',
    ambientIntensity: 1.6,
    hemiSkyColor: '#89c4f4',
    hemiGroundColor: '#8d99ae',
    hemiIntensity: 1.2,
    cloudTint: '#ffffff',
    mountainColor: '#8da9c4',
    roadTint: '#2b323d',
    accentColor: '#06b6d4',
    sunPosition: [85, 110, -70],
  },
  2: {
    id: 2,
    name: 'Cloud Circuit',
    subtitle: 'High Noon Cumulus Sea',
    difficulty: 'Medium - Hard',
    skyTop: '#1d4ed8',
    skyHorizon: '#93c5fd',
    skyBottom: '#e0f2fe',
    fogColor: '#bae0ff',
    fogNear: 90,
    fogFar: 360,
    sunColor: '#ffffff',
    sunIntensity: 3.8,
    ambientColor: '#dbeafe',
    ambientIntensity: 1.6,
    hemiSkyColor: '#60a5fa',
    hemiGroundColor: '#7b8fa6',
    hemiIntensity: 1.2,
    cloudTint: '#f8fafc',
    mountainColor: '#7c96b3',
    roadTint: '#262d38',
    accentColor: '#22d3ee',
    sunPosition: [-75, 120, -60],
  },
  3: {
    id: 3,
    name: 'Extreme Heights',
    subtitle: 'Amber Alpine Sunset',
    difficulty: 'Hard',
    skyTop: '#312e81',
    skyHorizon: '#fb923c',
    skyBottom: '#fde68a',
    fogColor: '#f6b488',
    fogNear: 85,
    fogFar: 350,
    sunColor: '#ffd4a3',
    sunIntensity: 3.5,
    ambientColor: '#ffdcc2',
    ambientIntensity: 1.55,
    hemiSkyColor: '#fdba74',
    hemiGroundColor: '#6b5b6e',
    hemiIntensity: 1.15,
    cloudTint: '#ffedd5',
    mountainColor: '#876878',
    roadTint: '#2a2833',
    accentColor: '#f97316',
    sunPosition: [95, 75, -90],
  },
  4: {
    id: 4,
    name: 'Gravity Rush',
    subtitle: 'Crimson Dusk Peaks',
    difficulty: 'Very Hard',
    skyTop: '#1e1b4b',
    skyHorizon: '#e11d48',
    skyBottom: '#fda4af',
    fogColor: '#c97b97',
    fogNear: 85,
    fogFar: 345,
    sunColor: '#ffe4e6',
    sunIntensity: 3.4,
    ambientColor: '#fbcfe8',
    ambientIntensity: 1.55,
    hemiSkyColor: '#f472b6',
    hemiGroundColor: '#584c69',
    hemiIntensity: 1.15,
    cloudTint: '#ffe4ef',
    mountainColor: '#645275',
    roadTint: '#252636',
    accentColor: '#ec4899',
    sunPosition: [-90, 68, -80],
  },
  5: {
    id: 5,
    name: 'Ultimate Sky',
    subtitle: 'Stratosphere Championship',
    difficulty: 'Extreme',
    skyTop: '#0f172a',
    skyHorizon: '#38bdf8',
    skyBottom: '#e0f2fe',
    fogColor: '#90c8f0',
    fogNear: 95,
    fogFar: 400,
    sunColor: '#fffbeb',
    sunIntensity: 3.9,
    ambientColor: '#cfe9ff',
    ambientIntensity: 1.65,
    hemiSkyColor: '#7dd3fc',
    hemiGroundColor: '#64748b',
    hemiIntensity: 1.25,
    cloudTint: '#f1f5f9',
    mountainColor: '#5b7391',
    roadTint: '#1f2937',
    accentColor: '#facc15',
    sunPosition: [70, 125, -85],
  },
};

/** Curated Vehicle Challenge runs with higher credit rewards. */
export const VEHICLE_CHALLENGES: readonly ChallengeDefinition[] = [
  {
    id: 'ch_sports_1',
    title: 'Coupe Precision',
    description: 'Thread the S-curves & moving chicane in the Veloce GT-R.',
    levelId: 4,
    requiredVehicle: 'veloce_gt',
    targetTime: 24,
    rewardCredits: 900,
  },
  {
    id: 'ch_offroad_2',
    title: 'Suspension Bridge Run',
    description: 'Conquer shifting sky ferries in the Titan Terra 4x4.',
    levelId: 9,
    requiredVehicle: 'titan_terra',
    targetTime: 30,
    rewardCredits: 1200,
  },
  {
    id: 'ch_moto_3',
    title: 'Thread the Needle',
    description: 'Carve narrow elevated spans & sweepers on the Volt Aero R1.',
    levelId: 15,
    requiredVehicle: 'volt_aero',
    targetTime: 29,
    rewardCredits: 1500,
  },
  {
    id: 'ch_super_4',
    title: 'Gravity Loop Blitz',
    description: 'Attack dual vertical loops at full speed in the Apex Stratos.',
    levelId: 21,
    requiredVehicle: 'apex_stratos',
    targetTime: 31,
    rewardCredits: 1800,
  },
  {
    id: 'ch_finale_5',
    title: 'Stratosphere Crown',
    description: 'Tame the Level 30 Championship Finale on two wheels.',
    levelId: 30,
    requiredVehicle: 'volt_aero',
    targetTime: 46,
    rewardCredits: 2500,
  },
];

/** Background music tracks available for the game to use. */
export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'nitro_circuit',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/nitro_circuit.mp3',
    description:
      'Fast drum and bass with rolling bass, 170 BPM. High-energy sky racing.',
  },
  {
    name: 'grid_runner',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/grid_runner.mp3',
    description: 'Fast-paced electronic racing groove.',
  },
  {
    name: 'stadium_rush',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/stadium_rush.mp3',
    description: 'High-energy stadium anthem for championship runs.',
  },
];
