// tslint:disable
/* eslint-disable */

/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

export type VehicleCategory = 'sports' | 'supercar' | 'offroad' | 'motorcycle';

export type VehicleId =
  | 'veloce_gt'
  | 'apex_stratos'
  | 'titan_terra'
  | 'volt_aero';

export type PaintFinish = 'metallic' | 'glossy' | 'matte';
export type WheelDesign = 'split5' | 'mesh10' | 'turbine' | 'deepdish';
export type WindowTint = 'clear' | 'smoke' | 'dark';
export type ExhaustType = 'stock' | 'sport' | 'performance' | 'titanium';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type CityWeatherMode = 'daylight' | 'sunset' | 'cloudy' | 'rain' | 'night';

export interface VehicleAeroMods {
  splitter: boolean;
  spoiler: boolean;
  diffuser: boolean;
  skirts: boolean;
  bodyKit: boolean;
}

export interface VehicleDamageState {
  front: number; // 0..1
  rear: number; // 0..1
  left: number; // 0..1
  right: number; // 0..1
}

export interface VehicleCustomization {
  paintColor: string;
  paintFinish: PaintFinish;
  wheelDesign: WheelDesign;
  wheelColor: string;
  windowTint: WindowTint;
  exhaust: ExhaustType;
  rideHeight: number; // -0.05..+0.06
  // Performance upgrade tiers
  engine: number; // 0..3
  turbo: number; // 0..3
  intake: number; // 0..2
  ecu: number; // 0..2
  cooling: number; // 0..2
  transmission: number; // 0..2
  suspension: number; // 0..3
  brakes: number; // 0..2
  tires: number; // 0..2
  aero: VehicleAeroMods;
  // Owned unlocks for visual / exhaust parts
  unlockedExhausts: ExhaustType[];
  unlockedWheels: WheelDesign[];
  unlockedFinishes: PaintFinish[];
  damage: VehicleDamageState;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  category: VehicleCategory;
  categoryLabel: string;
  tagline: string;
  price: number;
  unlockRequirement: string;
  maxSpeed: number; // m/s (display = * 3.6 km/h)
  acceleration: number; // m/s^2
  braking: number; // m/s^2
  handling: number; // rad/s base turn rate
  grip: number; // lateral friction strength
  suspensionTravel: number;
  suspensionStiffness: number;
  airControl: number;
  pitchScale: number; // audio engine pitch multiplier
  defaultColor: string;
  accentColor: string;
  stats: {
    speed: number; // 1..100
    acceleration: number; // 1..100
    handling: number; // 1..100
    braking: number; // 1..100
  };
}

export type GameMode = 'career' | 'timetrial' | 'freedrive' | 'challenges';

export type CameraMode = 'chase' | 'hood' | 'cockpit' | 'cinematic';

export type WorldId = 1 | 2 | 3 | 4 | 5;

export type DifficultyTier =
  | 'Easy - Medium'
  | 'Medium - Hard'
  | 'Hard'
  | 'Very Hard'
  | 'Extreme';

export interface WorldTheme {
  id: WorldId;
  name: string;
  subtitle: string;
  difficulty: DifficultyTier;
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  cloudTint: string;
  mountainColor: string;
  roadTint: string;
  accentColor: string;
  sunPosition: Position3D;
}

export type TrackSegmentStyle =
  | 'highway'
  | 'bridge'
  | 'ramp'
  | 'loop'
  | 'banked'
  | 'boost'
  | 'moving'
  | 'uneven';

export interface TrackSegment {
  id: string;
  position: Position3D;
  rotation: Position3D; // Euler XYZ in radians
  quaternion: [number, number, number, number];
  width: number;
  height: number;
  length: number;
  style: TrackSegmentStyle;
  guardrails?: boolean;
  isBoost?: boolean;
  movingAxis?: Position3D;
  movingRange?: number;
  movingSpeed?: number;
  movingPhase?: number;
}

export type ObstacleKind = 'spinner' | 'slider';

export interface ObstacleData {
  id: string;
  kind: ObstacleKind;
  position: Position3D;
  quaternion: [number, number, number, number];
  length: number;
  width: number;
  height: number;
  speed: number;
  phase: number;
  range?: number;
  axis?: Position3D;
}

export interface CheckpointData {
  id: number;
  position: Position3D;
  quaternion: [number, number, number, number];
  forward: Position3D;
  width: number;
  radius: number;
  progressRatio: number;
}

export interface LevelDefinition {
  id: number; // 1..30, or 0 for Free Drive
  worldId: WorldId;
  levelInWorld: number; // 1..6
  name: string;
  description: string;
  difficultyLabel: string;
  parTime: number; // Gold (3 stars)
  silverTime: number; // Silver (2 stars)
  spawnPosition: Position3D;
  spawnQuaternion: [number, number, number, number];
  spawnYaw: number;
  segments: TrackSegment[];
  obstacles: ObstacleData[];
  checkpoints: CheckpointData[];
  finishPosition: Position3D;
  finishQuaternion: [number, number, number, number];
  finishWidth: number;
  totalLength: number;
  minFallY: number;
  isFreeDrive?: boolean;
}

export interface ChallengeDefinition {
  id: string;
  title: string;
  description: string;
  levelId: number;
  requiredVehicle: VehicleId;
  targetTime: number;
  rewardCredits: number;
}

export interface LevelProgress {
  bestTime: number | null;
  stars: number; // 0..3
  completed: boolean;
}

export interface AudioMixSettings {
  masterVolume: number; // 0..1
  engineVolume: number; // 0..1
  vehicleFxVolume: number; // 0..1
  environmentVolume: number; // 0..1
  musicVolume: number; // 0..1
  uiVolume: number; // 0..1
  musicMuted: boolean;
  sfxMuted: boolean;
}

export interface SaveProgress {
  credits: number;
  unlockedLevel: number; // 1..30
  selectedVehicle: VehicleId;
  ownedVehicles: VehicleId[];
  vehicleColors: Record<VehicleId, string>;
  vehicleCustoms: Record<VehicleId, VehicleCustomization>;
  levels: Record<number, LevelProgress>;
  challengesCompleted: Record<string, number>;
  musicVolume: number;
  sfxVolume: number;
  audioMix: AudioMixSettings;
  musicMuted: boolean;
  sfxMuted: boolean;
  cameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
}

export interface HudTelemetry {
  speedKmh: number;
  speedRatio: number;
  rpmNorm: number; // 0.15..1.0
  elapsedTime: number;
  activeCheckpoint: number;
  totalCheckpoints: number;
  progressPct: number;
  airborne: boolean;
  falling: boolean;
  drifting: boolean;
  boostTimer: number;
  cameraMode: CameraMode;
  gear: number;
  damagePct: number;
  districtName?: string;
}

export interface GameplayFeedbackEvent {
  id: number;
  label: string;
  sublabel?: string;
  tone: 'cyan' | 'amber' | 'emerald' | 'rose';
}

export type AudioContextStatus =
  | 'uninitialized'
  | 'loading'
  | 'suspended'
  | 'active'
  | 'unavailable';
