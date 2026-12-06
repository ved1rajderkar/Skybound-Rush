import * as THREE from 'three';
import {buildMetropolisDriveSegments} from './components/city/cityMapData';
import {
  CheckpointData,
  LevelDefinition,
  ObstacleData,
  Position3D,
  TrackSegment,
  TrackSegmentStyle,
  WorldId,
} from './types';

interface Cursor {
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
}

type Op =
  | {
      kind: 'straight';
      length: number;
      width?: number;
      guardrails?: boolean;
      style?: TrackSegmentStyle;
      boost?: boolean;
    }
  | {
      kind: 'slope';
      length: number;
      pitchDeg: number;
      width?: number;
      guardrails?: boolean;
      style?: TrackSegmentStyle;
      boost?: boolean;
    }
  | {
      kind: 'curve';
      angleDeg: number;
      radius?: number;
      width?: number;
      steps?: number;
      bankDeg?: number;
      pitchDeltaDeg?: number;
      guardrails?: boolean;
      style?: TrackSegmentStyle;
    }
  | {
      kind: 'jump';
      gap: number;
      dropY?: number;
      landingWidth?: number;
      landingLength?: number;
      rampLen?: number;
      rampPitchDeg?: number;
      boostRamp?: boolean;
    }
  | {
      kind: 'moving';
      count?: number;
      axis?: 'x' | 'z' | 'y';
      range?: number;
      speed?: number;
      width?: number;
      length?: number;
    }
  | {kind: 'loop'; radius?: number; width?: number; shiftDir?: 1 | -1}
  | {kind: 'twist'; length: number; twistDeg: number; width?: number; steps?: number}
  | {kind: 'uneven'; length: number; width?: number; ampDeg?: number; waves?: number; guardrails?: boolean}
  | {kind: 'obstacle'; kindType: 'spinner' | 'slider'; speed?: number; width?: number}
  | {kind: 'checkpoint'};

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();

function cursorQuat(yaw: number, pitch: number, roll: number): THREE.Quaternion {
  _euler.set(pitch, yaw, roll, 'YXZ');
  return new THREE.Quaternion().setFromEuler(_euler);
}

function addSegment(
  segments: TrackSegment[],
  idPrefix: string,
  cursor: Cursor,
  length: number,
  width: number,
  style: TrackSegmentStyle,
  guardrails: boolean,
  isBoost = false,
  extra?: Partial<TrackSegment>,
): TrackSegment {
  const q = cursorQuat(cursor.yaw, cursor.pitch, cursor.roll);
  _fwd.set(0, 0, -1).applyQuaternion(q).normalize();
  _up.set(0, 1, 0).applyQuaternion(q).normalize();

  const height = style === 'bridge' ? 0.85 : 1.1;
  const overlap = style === 'moving' ? 0 : 0.48;
  const effectiveLength = length + overlap;

  const center = cursor.pos
    .clone()
    .addScaledVector(_fwd, length * 0.5)
    .addScaledVector(_up, -height * 0.5);

  const seg: TrackSegment = {
    id: `${idPrefix}-${segments.length}`,
    position: [center.x, center.y, center.z],
    rotation: [cursor.pitch, cursor.yaw, cursor.roll],
    quaternion: [q.x, q.y, q.z, q.w],
    width,
    height,
    length: effectiveLength,
    style,
    guardrails,
    isBoost,
    ...extra,
  };
  segments.push(seg);
  cursor.pos.addScaledVector(_fwd, length);
  return seg;
}

const WORLD_DIFFICULTY_LABELS: Record<WorldId, string> = {
  1: 'Easy - Medium',
  2: 'Medium - Hard',
  3: 'Hard',
  4: 'Very Hard',
  5: 'Extreme',
};

function buildTrack(
  id: number,
  worldId: WorldId,
  levelInWorld: number,
  name: string,
  description: string,
  goldSpeedMps: number,
  ops: Op[],
  isFreeDrive = false,
): LevelDefinition {
  const segments: TrackSegment[] = [];
  const obstacles: ObstacleData[] = [];
  const checkpointsRaw: Array<{
    pos: Position3D;
    quat: [number, number, number, number];
    fwd: Position3D;
    width: number;
    distSoFar: number;
  }> = [];

  const cursor: Cursor = {
    pos: new THREE.Vector3(0, 0, 0),
    yaw: 0,
    pitch: 0,
    roll: 0,
  };

  let distSoFar = 0;

  // Starting Grid Platform
  addSegment(segments, `lv${id}`, cursor, 26, 12.5, 'highway', true, false);
  distSoFar += 26;

  const spawnPosition: Position3D = [0, 0.35, -6];
  const spawnQuat = cursorQuat(0, 0, 0);

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.kind === 'straight') {
      const w = op.width ?? 9.5;
      const g = op.guardrails ?? false;
      const st = op.style ?? 'highway';
      if (op.boost && op.length > 16) {
        const pre = (op.length - 12) * 0.5;
        addSegment(segments, `lv${id}`, cursor, pre, w, st, g, false);
        addSegment(segments, `lv${id}`, cursor, 12, w, 'boost', g, true);
        addSegment(segments, `lv${id}`, cursor, pre, w, st, g, false);
      } else {
        addSegment(segments, `lv${id}`, cursor, op.length, w, st, g, Boolean(op.boost));
      }
      distSoFar += op.length;
    } else if (op.kind === 'slope') {
      const w = op.width ?? 9.5;
      const g = op.guardrails ?? false;
      const st = op.style ?? 'ramp';
      const targetPitch = THREE.MathUtils.degToRad(op.pitchDeg);
      const steps = Math.max(3, Math.ceil(op.length / 9));
      const stepLen = op.length / steps;
      const startPitch = cursor.pitch;
      for (let s = 0; s < steps; s++) {
        const t = (s + 1) / steps;
        cursor.pitch = THREE.MathUtils.lerp(startPitch, targetPitch, Math.min(1, t * 1.4));
        addSegment(
          segments,
          `lv${id}`,
          cursor,
          stepLen,
          w,
          op.boost && s === 0 ? 'boost' : st,
          g,
          Boolean(op.boost && s === 0),
        );
      }
      cursor.pitch = targetPitch;
      distSoFar += op.length;
    } else if (op.kind === 'curve') {
      const w = op.width ?? 9.5;
      const angleRad = THREE.MathUtils.degToRad(op.angleDeg);
      const radius = op.radius ?? 38;
      const arcLen = Math.max(16, Math.abs(angleRad) * radius);
      const steps = op.steps ?? Math.max(6, Math.ceil(Math.abs(op.angleDeg) / 11));
      const stepLen = arcLen / steps;
      const dYaw = angleRad / steps;
      const maxBank = THREE.MathUtils.degToRad(op.bankDeg ?? 0);
      const pitchDelta = THREE.MathUtils.degToRad(op.pitchDeltaDeg ?? 0);
      const startPitch = cursor.pitch;
      const startRoll = cursor.roll;
      const st = op.style ?? 'highway';
      const g = op.guardrails ?? false;

      for (let s = 0; s < steps; s++) {
        cursor.yaw += dYaw;
        const p = (s + 0.5) / steps;
        const bankEnvelope = Math.sin(p * Math.PI);
        cursor.roll = startRoll + maxBank * bankEnvelope;
        if (pitchDelta !== 0) {
          cursor.pitch = startPitch + pitchDelta * Math.sin(p * Math.PI);
        }
        addSegment(
          segments,
          `lv${id}`,
          cursor,
          stepLen,
          w,
          maxBank !== 0 ? 'banked' : st,
          g,
          false,
        );
      }
      cursor.roll = 0;
      cursor.pitch = startPitch;
      distSoFar += arcLen;
    } else if (op.kind === 'jump') {
      const rampLen = op.rampLen ?? 15;
      const rampPitch = THREE.MathUtils.degToRad(op.rampPitchDeg ?? 13);
      const w = op.landingWidth ?? 10.5;
      const landLen = op.landingLength ?? 24;

      if (op.boostRamp !== false) {
        addSegment(segments, `lv${id}`, cursor, 11, Math.max(w - 0.5, 8.5), 'boost', true, true);
        distSoFar += 11;
      }

      cursor.pitch = rampPitch * 0.5;
      addSegment(segments, `lv${id}`, cursor, rampLen * 0.45, Math.max(w - 0.5, 8.5), 'ramp', true, false);
      cursor.pitch = rampPitch;
      addSegment(segments, `lv${id}`, cursor, rampLen * 0.55, Math.max(w - 0.5, 8.5), 'ramp', true, false);
      distSoFar += rampLen;

      const qRamp = cursorQuat(cursor.yaw, 0, 0);
      _fwd.set(0, 0, -1).applyQuaternion(qRamp).normalize();
      cursor.pos.addScaledVector(_fwd, op.gap);
      cursor.pos.y -= op.dropY ?? 3.2;
      cursor.pitch = 0;
      cursor.roll = 0;

      addSegment(segments, `lv${id}`, cursor, landLen, w, 'highway', true, false);
      distSoFar += op.gap + landLen;
    } else if (op.kind === 'moving') {
      const count = op.count ?? 2;
      const w = op.width ?? 9.5;
      const l = op.length ?? 15;
      const axisType = op.axis ?? 'x';
      const range = op.range ?? 4.5;
      const speed = op.speed ?? 1.25;

      cursor.pitch = 0;
      cursor.roll = 0;
      const qFlat = cursorQuat(cursor.yaw, 0, 0);
      _fwd.set(0, 0, -1).applyQuaternion(qFlat).normalize();
      _right.set(1, 0, 0).applyQuaternion(qFlat).normalize();

      for (let m = 0; m < count; m++) {
        cursor.pos.addScaledVector(_fwd, 2.2);
        const axisVec: Position3D =
          axisType === 'x'
            ? [_right.x, _right.y, _right.z]
            : axisType === 'z'
              ? [_fwd.x, _fwd.y, _fwd.z]
              : [0, 1, 0];
        addSegment(segments, `lv${id}`, cursor, l, w, 'moving', false, false, {
          movingAxis: axisVec,
          movingRange: range,
          movingSpeed: speed,
          movingPhase: m * Math.PI * 0.85,
        });
        cursor.pos.addScaledVector(_fwd, 2.2);
        distSoFar += l + 4.4;
      }
    } else if (op.kind === 'loop') {
      const radius = op.radius ?? 16;
      const w = op.width ?? 8.5;
      const shiftDir = op.shiftDir ?? 1;
      cursor.pitch = 0;
      cursor.roll = 0;

      addSegment(segments, `lv${id}`, cursor, 16, w + 1.5, 'boost', true, true);
      distSoFar += 16;

      const loopSteps = 20;
      const segLen = (2 * Math.PI * radius) / loopSteps;
      const qEntry = cursorQuat(cursor.yaw, 0, 0);
      const entryRight = new THREE.Vector3(1, 0, 0).applyQuaternion(qEntry).normalize();
      const totalLateralShift = (w + 2.8) * shiftDir;
      const stepShift = totalLateralShift / loopSteps;

      for (let s = 0; s < loopSteps; s++) {
        cursor.pitch = ((s + 0.5) / loopSteps) * Math.PI * 2;
        cursor.pos.addScaledVector(entryRight, stepShift);
        addSegment(segments, `lv${id}`, cursor, segLen, w, 'loop', true, false);
      }
      cursor.pitch = 0;
      cursor.roll = 0;
      addSegment(segments, `lv${id}`, cursor, 18, w + 1.5, 'highway', true, false);
      distSoFar += 2 * Math.PI * radius + 18;
    } else if (op.kind === 'twist') {
      const w = op.width ?? 9.0;
      const steps = op.steps ?? 10;
      const stepLen = op.length / steps;
      const maxRoll = THREE.MathUtils.degToRad(op.twistDeg);
      for (let s = 0; s < steps; s++) {
        const p = (s + 0.5) / steps;
        cursor.roll = Math.sin(p * Math.PI) * maxRoll;
        addSegment(segments, `lv${id}`, cursor, stepLen, w, 'banked', true, false);
      }
      cursor.roll = 0;
      distSoFar += op.length;
    } else if (op.kind === 'uneven') {
      const w = op.width ?? 9.2;
      const waves = op.waves ?? 4;
      const steps = waves * 2;
      const stepLen = op.length / steps;
      const amp = THREE.MathUtils.degToRad(op.ampDeg ?? 6.5);
      const basePitch = cursor.pitch;
      const g = op.guardrails ?? true;
      for (let s = 0; s < steps; s++) {
        const sign = s % 2 === 0 ? 1 : -1;
        cursor.pitch = basePitch + sign * amp;
        addSegment(segments, `lv${id}`, cursor, stepLen, w, 'uneven', g, false);
      }
      cursor.pitch = basePitch;
      distSoFar += op.length;
    } else if (op.kind === 'obstacle') {
      const w = op.width ?? 10;
      const segLen = 20;
      const g = true;
      cursor.pitch = 0;
      cursor.roll = 0;
      const qObs = cursorQuat(cursor.yaw, 0, 0);
      _fwd.set(0, 0, -1).applyQuaternion(qObs).normalize();
      _right.set(1, 0, 0).applyQuaternion(qObs).normalize();

      // Add a dedicated flat obstacle deck with clear sightline
      addSegment(segments, `lv${id}`, cursor, segLen, w, 'highway', g, false);
      const obsPos = cursor.pos.clone().addScaledVector(_fwd, -segLen * 0.5);

      if (op.kindType === 'spinner') {
        obstacles.push({
          id: `obs-${id}-${obstacles.length}`,
          kind: 'spinner',
          position: [obsPos.x, obsPos.y + 0.58, obsPos.z],
          quaternion: [qObs.x, qObs.y, qObs.z, qObs.w],
          length: w * 0.62,
          width: 0.65,
          height: 0.9,
          speed: op.speed ?? 1.45,
          phase: obstacles.length * 1.1,
        });
      } else {
        obstacles.push({
          id: `obs-${id}-${obstacles.length}`,
          kind: 'slider',
          position: [obsPos.x, obsPos.y + 0.65, obsPos.z],
          quaternion: [qObs.x, qObs.y, qObs.z, qObs.w],
          length: 2.2,
          width: 1.5,
          height: 1.25,
          speed: op.speed ?? 1.65,
          phase: obstacles.length * 0.9,
          range: w * 0.32,
          axis: [_right.x, _right.y, _right.z],
        });
      }
      distSoFar += segLen;
    } else if (op.kind === 'checkpoint') {
      const q = cursorQuat(cursor.yaw, 0, 0);
      _fwd.set(0, 0, -1).applyQuaternion(q).normalize();
      const prevSeg = segments[segments.length - 1];
      checkpointsRaw.push({
        pos: [cursor.pos.x, cursor.pos.y, cursor.pos.z],
        quat: [q.x, q.y, q.z, q.w],
        fwd: [_fwd.x, _fwd.y, _fwd.z],
        width: prevSeg ? prevSeg.width : 10,
        distSoFar,
      });
    }
  }

  // Finish runway
  cursor.pitch = 0;
  cursor.roll = 0;
  addSegment(segments, `lv${id}`, cursor, 28, 12.5, 'highway', true, false);
  const finishQ = cursorQuat(cursor.yaw, 0, 0);
  _fwd.set(0, 0, -1).applyQuaternion(finishQ).normalize();
  const finishPosVec = cursor.pos.clone().addScaledVector(_fwd, -14);
  distSoFar += 28;

  const checkpoints: CheckpointData[] = checkpointsRaw.map((cp, idx) => ({
    id: idx + 1,
    position: cp.pos,
    quaternion: cp.quat,
    forward: cp.fwd,
    width: cp.width,
    radius: Math.max(7.5, cp.width * 0.68),
    progressRatio:
      distSoFar > 0
        ? cp.distSoFar / distSoFar
        : (idx + 1) / (checkpointsRaw.length + 1),
  }));

  let minTrackY = 0;
  for (const s of segments) {
    if (s.position[1] < minTrackY) minTrackY = s.position[1];
  }

  // Challenging Gold (3-star) and fair Silver (2-star) times
  const parTime = Math.max(12, Math.round((distSoFar / goldSpeedMps) * 10) / 10);
  const silverTime = Math.round(parTime * 1.28 * 10) / 10;

  return {
    id,
    worldId,
    levelInWorld,
    name,
    description,
    difficultyLabel: WORLD_DIFFICULTY_LABELS[worldId],
    parTime,
    silverTime,
    spawnPosition,
    spawnQuaternion: [spawnQuat.x, spawnQuat.y, spawnQuat.z, spawnQuat.w],
    spawnYaw: 0,
    segments,
    obstacles,
    checkpoints,
    finishPosition: [finishPosVec.x, finishPosVec.y, finishPosVec.z],
    finishQuaternion: [finishQ.x, finishQ.y, finishQ.z, finishQ.w],
    finishWidth: 12.5,
    totalLength: distSoFar,
    minFallY: minTrackY - 24,
    isFreeDrive,
  };
}

/** All 30 unique, challenging Career & Time Trial levels across 5 difficulty tiers. */
export const LEVELS: LevelDefinition[] = [
  // ============================================================================
  // WORLD 1: SKY TRAINING (Easy - Medium | Levels 1 - 6)
  // Narrow bridges, sharp turns, small jumps, elevated S-curves, uneven roads, moving obstacles in 5-6
  // ============================================================================
  buildTrack(1, 1, 1, 'Skyline Gauntlet', 'Narrow sky bridge into sharp cornering gates.', 29, [
    {kind: 'straight', length: 34, width: 11.5, guardrails: true},
    {kind: 'straight', length: 42, width: 8.2, style: 'bridge', guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 65, radius: 36, width: 9.5, guardrails: true},
    {kind: 'uneven', length: 32, width: 10, ampDeg: 5.5, waves: 3},
    {kind: 'checkpoint'},
    {kind: 'straight', length: 40, width: 10.5, guardrails: true, boost: true},
  ]),
  buildTrack(2, 1, 2, 'Switchback Span', 'Sharp 80-degree switchbacks and a debut cloud gap.', 29.5, [
    {kind: 'straight', length: 30, width: 11, guardrails: true},
    {kind: 'curve', angleDeg: 80, radius: 34, width: 9.5, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -85, radius: 34, width: 9.5, guardrails: true},
    {kind: 'uneven', length: 28, width: 9.5, ampDeg: 6, waves: 3},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 15, dropY: 2.5, landingWidth: 11.5, rampPitchDeg: 11},
    {kind: 'straight', length: 24, width: 11, guardrails: true},
  ]),
  buildTrack(3, 1, 3, 'Elevated S-Bends', 'Flowing narrow S-curves over uneven suspension decks.', 30, [
    {kind: 'straight', length: 30, width: 10, style: 'bridge', guardrails: true},
    {kind: 'curve', angleDeg: -75, radius: 35, width: 8.5, style: 'bridge', guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 85, radius: 34, width: 8.5, style: 'bridge', guardrails: true},
    {kind: 'uneven', length: 34, width: 9.2, ampDeg: 6.5, waves: 4},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 16.5, dropY: 2.8, landingWidth: 11.5, rampPitchDeg: 12},
  ]),
  buildTrack(4, 1, 4, 'Twin Bridge Chicane', 'Unprotected bridge lane leading into twin hairpins.', 30.5, [
    {kind: 'straight', length: 40, width: 7.8, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 85, radius: 32, width: 9.0, guardrails: true},
    {kind: 'slope', length: 34, pitchDeg: 12, width: 9.5, guardrails: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 9.5, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -75, radius: 34, width: 9.0, guardrails: true},
    {kind: 'jump', gap: 16, dropY: 3.0, landingWidth: 11, rampPitchDeg: 12},
  ]),
  buildTrack(5, 1, 5, 'Ferry Gate Crossing', 'Dodge sliding track gates before tackling a banked climb.', 30.5, [
    {kind: 'straight', length: 28, width: 10.5, guardrails: true},
    {kind: 'obstacle', kindType: 'slider', speed: 1.35, width: 10.5},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 90, radius: 35, width: 9.5, bankDeg: 14, guardrails: true},
    {kind: 'uneven', length: 36, width: 9.2, ampDeg: 6.5, waves: 4},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 17.5, dropY: 3.0, landingWidth: 11.5, rampPitchDeg: 12.5},
    {kind: 'straight', length: 26, width: 10.5, guardrails: true, boost: true},
  ]),
  buildTrack(6, 1, 6, 'Training Proving Ground', 'All World 1 hazards combined into a brisk test track.', 31, [
    {kind: 'straight', length: 36, width: 8.0, style: 'bridge', guardrails: false},
    {kind: 'curve', angleDeg: -75, radius: 34, width: 9.2, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'obstacle', kindType: 'slider', speed: 1.55, width: 10.5},
    {kind: 'uneven', length: 32, width: 9.2, ampDeg: 7.0, waves: 4},
    {kind: 'checkpoint'},
    {kind: 'slope', length: 32, pitchDeg: 14, width: 9.2, guardrails: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 9.2, guardrails: true},
    {kind: 'jump', gap: 18, dropY: 3.2, landingWidth: 11, rampPitchDeg: 13},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 80, radius: 34, width: 9.5, guardrails: true},
  ]),

  // ============================================================================
  // WORLD 2: CLOUD CIRCUIT (Medium - Hard | Levels 7 - 12)
  // Long narrow bridges, consecutive sharp turns, big gaps, moving platforms, slopes & banks
  // ============================================================================
  buildTrack(7, 2, 1, 'Cumulus Ribbon', 'Long narrow suspension bridges into sharp 95-degree turns.', 31.5, [
    {kind: 'straight', length: 54, width: 7.4, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 95, radius: 31, width: 8.8, bankDeg: 14, guardrails: true},
    {kind: 'straight', length: 24, width: 8.8, guardrails: true},
    {kind: 'curve', angleDeg: -95, radius: 31, width: 8.8, bankDeg: -14, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 19, dropY: 3.2, landingWidth: 11, rampPitchDeg: 13.5},
    {kind: 'straight', length: 28, width: 9.5, guardrails: true},
  ]),
  buildTrack(8, 2, 2, 'Triple Gap Runner', 'Chain three controlled sky leaps separated by tight corners.', 32, [
    {kind: 'straight', length: 26, width: 9.5, guardrails: true},
    {kind: 'jump', gap: 18.5, dropY: 3.0, landingWidth: 10.5, landingLength: 24, rampPitchDeg: 13},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -75, radius: 33, width: 8.6, bankDeg: -16, guardrails: true},
    {kind: 'jump', gap: 20, dropY: 3.4, landingWidth: 10.5, landingLength: 24, rampPitchDeg: 13.5},
    {kind: 'checkpoint'},
    {kind: 'slope', length: 34, pitchDeg: 15, width: 8.8, guardrails: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.8, guardrails: true},
    {kind: 'jump', gap: 19.5, dropY: 3.4, landingWidth: 10.5, landingLength: 24, rampPitchDeg: 13.5},
  ]),
  buildTrack(9, 2, 3, 'Ferry & Bank', 'Lateral shifting platforms feeding into steep banked corners.', 32, [
    {kind: 'straight', length: 28, width: 9.0, style: 'bridge', guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 2, axis: 'x', range: 4.5, speed: 1.25, width: 9.5, length: 15},
    {kind: 'straight', length: 20, width: 9.0, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 110, radius: 33, width: 9.0, bankDeg: 20, guardrails: true},
    {kind: 'slope', length: 40, pitchDeg: -16, width: 8.5, style: 'bridge', guardrails: true},
    {kind: 'slope', length: 20, pitchDeg: 0, width: 8.5, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'straight', length: 42, width: 7.6, style: 'bridge', guardrails: false},
  ]),
  buildTrack(10, 2, 4, 'Serrated Ridge', 'Steep climbs, uneven wave bridges, and sliding gates.', 32, [
    {kind: 'slope', length: 38, pitchDeg: 16, width: 8.8, guardrails: true, boost: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.8, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'uneven', length: 38, width: 8.2, ampDeg: 7.0, waves: 4, guardrails: false},
    {kind: 'obstacle', kindType: 'slider', speed: 1.65, width: 9.8},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -100, radius: 31, width: 8.5, bankDeg: -18, guardrails: true},
    {kind: 'curve', angleDeg: 90, radius: 31, width: 8.5, bankDeg: 18, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 19, dropY: 3.4, landingWidth: 10.5, rampPitchDeg: 13.5},
  ]),
  buildTrack(11, 2, 5, 'Crosswind Circuit', 'Guardrail-free sky spans, moving decks, and 115-degree hairpins.', 32.5, [
    {kind: 'straight', length: 48, width: 7.2, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 2, axis: 'z', range: 3.8, speed: 1.35, width: 9.2, length: 15},
    {kind: 'straight', length: 22, width: 9.0, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 115, radius: 31, width: 8.8, bankDeg: 20, guardrails: true},
    {kind: 'obstacle', kindType: 'slider', speed: 1.75, width: 9.6},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 20.5, dropY: 3.6, landingWidth: 10.5, rampPitchDeg: 14},
  ]),
  buildTrack(12, 2, 6, 'Cloud Circuit Cup', 'Full technical endurance race over the high cumulus deck.', 33, [
    {kind: 'straight', length: 32, width: 8.6, guardrails: true, boost: true},
    {kind: 'curve', angleDeg: 95, radius: 32, width: 8.4, bankDeg: 18, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'straight', length: 46, width: 7.2, style: 'bridge', guardrails: false},
    {kind: 'jump', gap: 20.5, dropY: 3.6, landingWidth: 10.5, rampPitchDeg: 14},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 2, axis: 'x', range: 4.8, speed: 1.35, width: 9.2, length: 15},
    {kind: 'obstacle', kindType: 'slider', speed: 1.75, width: 9.8},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -105, radius: 31, width: 8.6, bankDeg: -20, guardrails: true},
    {kind: 'straight', length: 34, width: 9.0, guardrails: true, boost: true},
  ]),

  // ============================================================================
  // WORLD 3: EXTREME HEIGHTS (Hard | Levels 13 - 18)
  // Very narrow tracks, consecutive jumps, difficult S-curves, sudden elevation, rotating obstacles
  // ============================================================================
  buildTrack(13, 3, 1, 'Summit Twin-Jump', 'Steep 20-degree climb through a rotating sweeper into back-to-back jumps.', 33, [
    {kind: 'slope', length: 46, pitchDeg: 20, width: 8.5, guardrails: true, boost: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.5, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.45, width: 9.6},
    {kind: 'jump', gap: 19.5, dropY: 3.4, landingWidth: 10.2, landingLength: 22, rampPitchDeg: 13.5},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 20.5, dropY: 3.6, landingWidth: 10.2, landingLength: 24, rampPitchDeg: 14},
    {kind: 'curve', angleDeg: 85, radius: 31, width: 8.0, style: 'bridge', guardrails: true},
  ]),
  buildTrack(14, 3, 2, 'Serpent Spine', 'Tight narrow S-curves followed by a sudden plunge and banked bend.', 33.5, [
    {kind: 'straight', length: 34, width: 6.9, style: 'bridge', guardrails: false},
    {kind: 'curve', angleDeg: -95, radius: 29, width: 7.4, style: 'bridge', guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 105, radius: 29, width: 7.4, style: 'bridge', guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'slope', length: 48, pitchDeg: -20, width: 8.0, guardrails: true},
    {kind: 'slope', length: 24, pitchDeg: 0, width: 9.0, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -90, radius: 31, width: 8.2, bankDeg: -20, guardrails: true},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.55, width: 9.4},
  ]),
  buildTrack(15, 3, 3, 'Pendulum Skyway', 'Dual rotating sweepers guarding narrow bridges and moving ferries.', 34, [
    {kind: 'straight', length: 30, width: 7.4, style: 'bridge', guardrails: false},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.55, width: 9.5},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 2, axis: 'x', range: 4.8, speed: 1.4, width: 8.8, length: 14},
    {kind: 'straight', length: 26, width: 7.0, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 105, radius: 30, width: 7.8, style: 'bridge', guardrails: true},
    {kind: 'obstacle', kindType: 'spinner', speed: -1.65, width: 9.5},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 20, dropY: 3.5, landingWidth: 10.2, rampPitchDeg: 14},
  ]),
  buildTrack(16, 3, 4, 'Vertical Rollercoaster', 'Violent elevation swings, uneven decks, and twin switchbacks.', 34.5, [
    {kind: 'slope', length: 40, pitchDeg: 19, width: 8.4, guardrails: true, boost: true},
    {kind: 'slope', length: 44, pitchDeg: -21, width: 8.4, guardrails: true},
    {kind: 'slope', length: 22, pitchDeg: 0, width: 8.8, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 115, radius: 30, width: 8.0, bankDeg: 20, guardrails: true},
    {kind: 'uneven', length: 38, width: 7.8, ampDeg: 7.5, waves: 5, guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -115, radius: 30, width: 8.0, bankDeg: -20, guardrails: true},
    {kind: 'slope', length: 36, pitchDeg: 18, width: 8.2, guardrails: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.5, guardrails: true},
  ]),
  buildTrack(17, 3, 5, "Razor's Edge", 'Ultra-narrow sky bridges into consecutive leaps and moving decks.', 34.5, [
    {kind: 'straight', length: 44, width: 6.7, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 20, dropY: 3.4, landingWidth: 9.6, landingLength: 22, rampPitchDeg: 13.5},
    {kind: 'jump', gap: 21, dropY: 3.8, landingWidth: 9.6, landingLength: 24, rampPitchDeg: 14},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 3, axis: 'x', range: 4.8, speed: 1.45, width: 8.8, length: 14},
    {kind: 'checkpoint'},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.75, width: 9.2},
    {kind: 'curve', angleDeg: -90, radius: 30, width: 7.6, style: 'bridge', guardrails: true},
  ]),
  buildTrack(18, 3, 6, 'Extreme Heights Apex', 'High-altitude gauntlet of climbs, sweepers, ferries, and leaps.', 35, [
    {kind: 'slope', length: 44, pitchDeg: 20, width: 8.2, guardrails: true, boost: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.2, guardrails: true},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.65, width: 9.4},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -95, radius: 30, width: 7.6, style: 'bridge', guardrails: true},
    {kind: 'moving', count: 2, axis: 'x', range: 5.0, speed: 1.45, width: 8.8, length: 14},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 21.5, dropY: 3.8, landingWidth: 10, landingLength: 24, rampPitchDeg: 14},
    {kind: 'uneven', length: 34, width: 7.8, ampDeg: 7.5, waves: 4, guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 100, radius: 30, width: 8.0, bankDeg: 20, guardrails: true},
    {kind: 'slope', length: 42, pitchDeg: -18, width: 8.4, guardrails: true},
    {kind: 'slope', length: 20, pitchDeg: 0, width: 9.0, guardrails: true},
  ]),

  // ============================================================================
  // WORLD 4: GRAVITY RUSH (Very Hard | Levels 19 - 24)
  // Large loops, twisting tracks, spiral roads, high-speed corners, consecutive jumps, moving + narrow
  // ============================================================================
  buildTrack(19, 4, 1, 'Vertical Horizon', 'Boost into a 360-degree loop then carve a spiral climb.', 35.5, [
    {kind: 'straight', length: 30, width: 9.0, guardrails: true},
    {kind: 'loop', radius: 16, width: 8.6, shiftDir: 1},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 140, radius: 33, width: 8.5, bankDeg: 22, pitchDeltaDeg: 12, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'straight', length: 36, width: 7.0, style: 'bridge', guardrails: false},
    {kind: 'jump', gap: 21, dropY: 3.6, landingWidth: 9.8, rampPitchDeg: 14},
  ]),
  buildTrack(20, 4, 2, 'Torsion Spiral', 'Twisting cambered deck into spiral ascents and consecutive jumps.', 35.5, [
    {kind: 'straight', length: 28, width: 9.0, guardrails: true, boost: true},
    {kind: 'twist', length: 62, twistDeg: 24, width: 8.6},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 150, radius: 32, width: 8.5, bankDeg: 24, pitchDeltaDeg: 14, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.7, width: 9.4},
    {kind: 'jump', gap: 20, dropY: 3.4, landingWidth: 9.8, landingLength: 22, rampPitchDeg: 13.5},
    {kind: 'jump', gap: 21, dropY: 3.8, landingWidth: 9.8, landingLength: 24, rampPitchDeg: 14},
  ]),
  buildTrack(21, 4, 3, 'Twin Gyro', 'Dual counter-shifted vertical loops split by high-speed banked chicanes.', 36, [
    {kind: 'straight', length: 26, width: 9.2, guardrails: true},
    {kind: 'loop', radius: 15.5, width: 8.6, shiftDir: 1},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -95, radius: 34, width: 8.8, bankDeg: -22, guardrails: true},
    {kind: 'curve', angleDeg: 95, radius: 34, width: 8.8, bankDeg: 22, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 16.5, width: 8.6, shiftDir: -1},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 2, axis: 'x', range: 5.0, speed: 1.45, width: 8.8, length: 14},
  ]),
  buildTrack(22, 4, 4, 'Vortex Crossing', 'Narrow unguarded lanes combined with moving platforms and corkscrews.', 36, [
    {kind: 'straight', length: 34, width: 6.8, style: 'bridge', guardrails: false},
    {kind: 'moving', count: 3, axis: 'x', range: 5.0, speed: 1.5, width: 8.4, length: 14},
    {kind: 'checkpoint'},
    {kind: 'twist', length: 64, twistDeg: -25, width: 8.4},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -135, radius: 32, width: 8.6, bankDeg: -24, guardrails: true},
    {kind: 'obstacle', kindType: 'slider', speed: 1.85, width: 9.4},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 21.5, dropY: 3.8, landingWidth: 9.6, rampPitchDeg: 14},
  ]),
  buildTrack(23, 4, 5, 'Apex Inversion', 'Plunge straight into a giant loop, spiral sweep, and sweeper gauntlet.', 36.5, [
    {kind: 'slope', length: 44, pitchDeg: -18, width: 8.8, guardrails: true, boost: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.8, guardrails: true},
    {kind: 'loop', radius: 17, width: 8.6, shiftDir: 1},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: 165, radius: 32, width: 8.6, bankDeg: 25, pitchDeltaDeg: -10, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.85, width: 9.2},
    {kind: 'straight', length: 34, width: 6.8, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 22, dropY: 4.0, landingWidth: 9.8, rampPitchDeg: 14.5},
  ]),
  buildTrack(24, 4, 6, 'Gravity Rush Master', 'Loops, corkscrews, spirals, ferries, and twin jumps united.', 37, [
    {kind: 'straight', length: 28, width: 9.0, guardrails: true, boost: true},
    {kind: 'loop', radius: 16, width: 8.6, shiftDir: 1},
    {kind: 'checkpoint'},
    {kind: 'twist', length: 58, twistDeg: 24, width: 8.4},
    {kind: 'moving', count: 2, axis: 'x', range: 5.0, speed: 1.5, width: 8.6, length: 14},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -140, radius: 32, width: 8.6, bankDeg: -24, pitchDeltaDeg: 12, guardrails: true},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.8, width: 9.2},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 21, dropY: 3.6, landingWidth: 9.6, landingLength: 22, rampPitchDeg: 14},
    {kind: 'jump', gap: 22, dropY: 4.0, landingWidth: 10.0, landingLength: 24, rampPitchDeg: 14},
  ]),

  // ============================================================================
  // WORLD 5: ULTIMATE SKY (Extreme | Levels 25 - 30)
  // Hardest precision runs, sharp corners after jumps, multi-loops, rotating + moving combos
  // ============================================================================
  buildTrack(25, 5, 1, 'Stratosphere Trial', 'Unguarded razor bridge into jump-to-corner braking precision.', 37, [
    {kind: 'straight', length: 40, width: 6.6, style: 'bridge', guardrails: false},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.85, width: 9.0},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 21, dropY: 3.6, landingWidth: 9.6, landingLength: 28, rampPitchDeg: 14},
    {kind: 'curve', angleDeg: 95, radius: 30, width: 8.2, bankDeg: 18, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 16.5, width: 8.4, shiftDir: -1},
    {kind: 'checkpoint'},
    {kind: 'uneven', length: 34, width: 7.4, ampDeg: 8.0, waves: 4, guardrails: false},
  ]),
  buildTrack(26, 5, 2, 'Skywarden Gauntlet', 'Consecutive jumps straight onto shifting narrow platforms.', 37.5, [
    {kind: 'straight', length: 28, width: 8.5, guardrails: true, boost: true},
    {kind: 'jump', gap: 21, dropY: 3.5, landingWidth: 9.5, landingLength: 24, rampPitchDeg: 14},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 3, axis: 'x', range: 5.2, speed: 1.55, width: 8.2, length: 14},
    {kind: 'checkpoint'},
    {kind: 'twist', length: 64, twistDeg: -26, width: 8.0},
    {kind: 'obstacle', kindType: 'spinner', speed: -1.9, width: 9.0},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 22, dropY: 3.8, landingWidth: 9.6, landingLength: 26, rampPitchDeg: 14.5},
    {kind: 'curve', angleDeg: -90, radius: 30, width: 8.2, guardrails: true},
  ]),
  buildTrack(27, 5, 3, 'Hyperion Spiral', 'Climbing 165-degree spiral feeding a loop and dual obstacle corridor.', 38, [
    {kind: 'straight', length: 32, width: 8.8, guardrails: true, boost: true},
    {kind: 'curve', angleDeg: 165, radius: 31, width: 8.4, bankDeg: 24, pitchDeltaDeg: 15, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 17, width: 8.4, shiftDir: 1},
    {kind: 'checkpoint'},
    {kind: 'straight', length: 30, width: 6.7, style: 'bridge', guardrails: false},
    {kind: 'obstacle', kindType: 'slider', speed: 1.95, width: 9.2},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.9, width: 9.2},
    {kind: 'checkpoint'},
    {kind: 'slope', length: 48, pitchDeg: -20, width: 8.2, guardrails: true},
    {kind: 'slope', length: 24, pitchDeg: 0, width: 8.8, guardrails: true},
    {kind: 'curve', angleDeg: -105, radius: 30, width: 8.4, bankDeg: -22, guardrails: true},
  ]),
  buildTrack(28, 5, 4, 'Apex Precision', 'Alternating rotating sweepers, wave climbs, jump-hairpins, and loops.', 38.5, [
    {kind: 'slope', length: 46, pitchDeg: 21, width: 8.2, guardrails: true, boost: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.2, guardrails: true},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.95, width: 9.0},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 3, axis: 'x', range: 5.2, speed: 1.55, width: 8.2, length: 14},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 22, dropY: 3.8, landingWidth: 9.8, landingLength: 28, rampPitchDeg: 14},
    {kind: 'curve', angleDeg: 105, radius: 29, width: 8.0, bankDeg: 22, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 16, width: 8.4, shiftDir: 1},
    {kind: 'uneven', length: 34, width: 7.4, ampDeg: 8.0, waves: 4, guardrails: false},
  ]),
  buildTrack(29, 5, 5, 'Cloudbreaker Odyssey', 'Long extreme marathon: twin loops, 3 jumps, 3 ferries, and sweepers.', 39, [
    {kind: 'straight', length: 32, width: 8.6, guardrails: true, boost: true},
    {kind: 'curve', angleDeg: -100, radius: 31, width: 8.2, bankDeg: -22, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'jump', gap: 22, dropY: 3.8, landingWidth: 9.6, landingLength: 26, rampPitchDeg: 14.5},
    {kind: 'twist', length: 60, twistDeg: 25, width: 8.0},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 16.5, width: 8.4, shiftDir: -1},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.95, width: 9.0},
    {kind: 'checkpoint'},
    {kind: 'moving', count: 3, axis: 'x', range: 5.2, speed: 1.6, width: 8.2, length: 14},
    {kind: 'straight', length: 30, width: 6.6, style: 'bridge', guardrails: false},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 16, width: 8.4, shiftDir: 1},
    {kind: 'jump', gap: 22, dropY: 3.8, landingWidth: 10.0, landingLength: 26, rampPitchDeg: 14},
  ]),
  buildTrack(30, 5, 6, 'Grand Sky Championship', 'The ultimate multi-world finale across loops, spirals, ferries, and sweepers.', 39.5, [
    {kind: 'straight', length: 34, width: 8.8, guardrails: true, boost: true},
    {kind: 'curve', angleDeg: 110, radius: 32, width: 8.4, bankDeg: 22, guardrails: true},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 17, width: 8.4, shiftDir: 1},
    {kind: 'obstacle', kindType: 'spinner', speed: 1.9, width: 9.0},
    {kind: 'checkpoint'},
    {kind: 'slope', length: 48, pitchDeg: 20, width: 8.2, guardrails: true},
    {kind: 'slope', length: 18, pitchDeg: 0, width: 8.2, guardrails: true},
    {kind: 'jump', gap: 23, dropY: 4.0, landingWidth: 9.8, landingLength: 28, rampPitchDeg: 14.5},
    {kind: 'checkpoint'},
    {kind: 'curve', angleDeg: -100, radius: 30, width: 8.0, bankDeg: -22, guardrails: true},
    {kind: 'moving', count: 3, axis: 'x', range: 5.2, speed: 1.6, width: 8.2, length: 14},
    {kind: 'checkpoint'},
    {kind: 'twist', length: 62, twistDeg: -24, width: 8.0},
    {kind: 'obstacle', kindType: 'slider', speed: 2.0, width: 9.0},
    {kind: 'checkpoint'},
    {kind: 'loop', radius: 16.5, width: 8.4, shiftDir: -1},
    {kind: 'uneven', length: 32, width: 7.4, ampDeg: 7.5, waves: 4, guardrails: false},
    {kind: 'jump', gap: 22, dropY: 3.8, landingWidth: 10.5, landingLength: 28, rampPitchDeg: 14},
  ]),
];

/** Open-World Metropolis (Free Drive): Aurelia Bay modular coastal city with 7 districts, underground parking, elevated highways, traffic & dynamic weather. */
export const FREE_DRIVE_LEVEL: LevelDefinition = (() => {
  const qIdentity = new THREE.Quaternion();
  const segments = buildMetropolisDriveSegments();

  return {
    id: 0,
    worldId: 2,
    levelInWorld: 0,
    name: 'Aurelia Bay Metropolis',
    description:
      'Open-world coastal metropolis with 7 architectural districts, underground parking, elevated expressways, live traffic, pedestrians, and dynamic weather.',
    difficultyLabel: 'Open World',
    parTime: 999,
    silverTime: 999,
    spawnPosition: [-46, 0.35, 36],
    spawnQuaternion: [qIdentity.x, qIdentity.y, qIdentity.z, qIdentity.w],
    spawnYaw: 0,
    segments,
    obstacles: [],
    checkpoints: [],
    finishPosition: [0, -500, 0],
    finishQuaternion: [0, 0, 0, 1],
    finishWidth: 10,
    totalLength: 2400,
    minFallY: -22,
    isFreeDrive: true,
  };
})();

export function getLevelById(id: number): LevelDefinition {
  if (id === 0) return FREE_DRIVE_LEVEL;
  const clamped = Math.max(1, Math.min(LEVELS.length, Math.floor(id)));
  return LEVELS[clamped - 1];
}
