import {useFrame} from '@react-three/fiber';
import React, {useRef} from 'react';
import * as THREE from 'three';
import {createDefaultVehicleCustomization} from '../constants';
import {
  CityWeatherMode,
  HudTelemetry,
  VehicleCustomization,
  VehicleId,
  WorldId,
} from '../types';
import {CITY_ATMOSPHERES} from './city/cityMapData';
import {useAutomotiveEnvMap} from './AutomotiveAssets';
import {
  RealisticMotorcycle,
  RealisticOffroader,
  RealisticSupercar,
} from './SculptedVehicles';
import {RealisticSportsCar} from './SportsCarModel';

export interface VehicleMotionState {
  wheelSpin: number;
  steerAngle: number;
  suspensionOffset: number;
  bodyPitch: number;
  bodyRoll: number;
  throttle?: number;
  braking: boolean;
  reversing?: boolean;
  boosting: boolean;
  speedRatio: number;
}

export function createInitialVehicleMotion(): VehicleMotionState {
  return {
    wheelSpin: 0,
    steerAngle: 0,
    suspensionOffset: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    throttle: 0,
    braking: false,
    reversing: false,
    boosting: false,
    speedRatio: 0,
  };
}

interface VehicleVisualProps {
  vehicleId: VehicleId;
  color: string;
  custom?: VehicleCustomization;
  envMode?: 'studio' | 'sky' | 'city';
  worldId?: WorldId;
  cityWeather?: CityWeatherMode;
  motionRef: React.MutableRefObject<VehicleMotionState>;
  telemetryRef?: React.MutableRefObject<HudTelemetry>;
  previewSpin?: boolean;
}

/**
 * Unified high-detail sculpted 3D vehicle renderer for all 4 vehicle classes.
 * Supports PBR clearcoat/metallic/matte reflections, custom wheels/aero/exhaust,
 * and persistent collision damage across both Garage Showroom and Sky Races.
 */
export const VehicleVisual = React.memo(function VehicleVisual({
  vehicleId,
  color,
  custom,
  envMode = 'sky',
  worldId = 1,
  cityWeather = 'daylight',
  motionRef,
  telemetryRef,
  previewSpin = false,
}: VehicleVisualProps) {
  const envMap = useAutomotiveEnvMap(envMode, worldId, cityWeather);
  const resolvedCustom = custom ?? createDefaultVehicleCustomization(vehicleId);

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const flSteerRef = useRef<THREE.Group>(null);
  const frSteerRef = useRef<THREE.Group>(null);
  const flWheelRef = useRef<THREE.Group>(null);
  const frWheelRef = useRef<THREE.Group>(null);
  const rlWheelRef = useRef<THREE.Group>(null);
  const rrWheelRef = useRef<THREE.Group>(null);
  const motoFrontForkRef = useRef<THREE.Group>(null);
  const motoFrontWheelRef = useRef<THREE.Group>(null);
  const motoRearWheelRef = useRef<THREE.Group>(null);
  const motoLeanRef = useRef<THREE.Group>(null);
  const brakeMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const brakePodLMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const brakePodRMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const reverseLMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const reverseRMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leftSignalMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rightSignalMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const boostMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const interiorSteerRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const m = motionRef.current;
    if (previewSpin && rootRef.current) {
      rootRef.current.rotation.y += delta * 0.55;
      m.wheelSpin -= delta * 2.2;
      m.steerAngle = Math.sin(state.clock.elapsedTime * 1.1) * 0.22;
    }

    if (bodyRef.current) {
      bodyRef.current.position.y = m.suspensionOffset;
      bodyRef.current.rotation.x = m.bodyPitch;
      if (vehicleId !== 'volt_aero') {
        bodyRef.current.rotation.z = m.bodyRoll;
      }
    }

    if (vehicleId === 'volt_aero') {
      if (motoLeanRef.current) {
        motoLeanRef.current.rotation.z = m.bodyRoll;
      }
      if (motoFrontForkRef.current) {
        motoFrontForkRef.current.rotation.y = m.steerAngle * 0.85;
      }
      if (motoFrontWheelRef.current) {
        motoFrontWheelRef.current.rotation.x = m.wheelSpin;
      }
      if (motoRearWheelRef.current) {
        motoRearWheelRef.current.rotation.x = m.wheelSpin;
      }
    } else {
      if (flSteerRef.current) flSteerRef.current.rotation.y = m.steerAngle;
      if (frSteerRef.current) frSteerRef.current.rotation.y = m.steerAngle;
      if (flWheelRef.current) flWheelRef.current.rotation.x = m.wheelSpin;
      if (frWheelRef.current) frWheelRef.current.rotation.x = m.wheelSpin;
      if (rlWheelRef.current) rlWheelRef.current.rotation.x = m.wheelSpin;
      if (rrWheelRef.current) rrWheelRef.current.rotation.x = m.wheelSpin;
      if (interiorSteerRef.current) {
        interiorSteerRef.current.rotation.z = m.steerAngle * 1.45;
      }
    }

    const nightTailBase =
      envMode === 'city' && (cityWeather === 'night' || cityWeather === 'rain' || cityWeather === 'sunset')
        ? 2.15
        : 0.85;
    const brakeGlow = m.braking ? 5.0 : nightTailBase;
    if (brakeMatRef.current) brakeMatRef.current.emissiveIntensity = brakeGlow;
    if (brakePodLMatRef.current) brakePodLMatRef.current.emissiveIntensity = brakeGlow;
    if (brakePodRMatRef.current) brakePodRMatRef.current.emissiveIntensity = brakeGlow;

    const revGlow = m.reversing ? 3.2 : 0.05;
    if (reverseLMatRef.current) reverseLMatRef.current.emissiveIntensity = revGlow;
    if (reverseRMatRef.current) reverseRMatRef.current.emissiveIntensity = revGlow;

    if (boostMatRef.current) {
      boostMatRef.current.emissiveIntensity = m.boosting ? 3.2 : 0.15;
    }
  });

  const sharedRefs = {
    bodyRef,
    flSteerRef,
    frSteerRef,
    flWheelRef,
    frWheelRef,
    rlWheelRef,
    rrWheelRef,
    brakeMatRef,
    brakePodLMatRef,
    brakePodRMatRef,
    reverseLMatRef,
    reverseRMatRef,
    leftSignalMatRef,
    rightSignalMatRef,
    boostMatRef,
    interiorSteerRef,
  };

  if (vehicleId === 'volt_aero') {
    return (
      <RealisticMotorcycle
        color={color}
        rootRef={rootRef}
        leanRef={motoLeanRef}
        forkRef={motoFrontForkRef}
        frontWheelRef={motoFrontWheelRef}
        rearWheelRef={motoRearWheelRef}
        bodyRef={bodyRef}
        brakeMatRef={brakeMatRef}
        boostMatRef={boostMatRef}
        custom={resolvedCustom}
        envMap={envMap}
      />
    );
  }

  if (vehicleId === 'titan_terra') {
    return (
      <RealisticOffroader
        color={color}
        rootRef={rootRef}
        refs={sharedRefs}
        custom={resolvedCustom}
        envMap={envMap}
      />
    );
  }

  if (vehicleId === 'apex_stratos') {
    return (
      <RealisticSupercar
        color={color}
        rootRef={rootRef}
        refs={sharedRefs}
        custom={resolvedCustom}
        envMap={envMap}
      />
    );
  }

  const cityAtmo = envMode === 'city' ? CITY_ATMOSPHERES[cityWeather] : null;

  return (
    <RealisticSportsCar
      color={color}
      rootRef={rootRef}
      refs={sharedRefs}
      custom={resolvedCustom}
      envMap={envMap}
      motionRef={motionRef}
      telemetryRef={telemetryRef}
      headlightsOn={cityAtmo ? cityAtmo.headlightsOn : true}
      skyTopColor={cityAtmo ? cityAtmo.skyTop : '#1e3a5f'}
      isRaining={envMode === 'city' && cityWeather === 'rain'}
    />
  );
});
