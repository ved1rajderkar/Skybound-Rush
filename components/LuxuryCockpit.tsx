import {useFrame} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {HudTelemetry} from '../types';
import {useSharedCarTextures} from './AutomotiveAssets';
import type {VehicleMotionState} from './Vehicles';

interface LuxuryCockpitProps {
  interiorSteerRef: React.RefObject<THREE.Group>;
  motionRef?: React.MutableRefObject<VehicleMotionState>;
  telemetryRef?: React.MutableRefObject<HudTelemetry>;
  envMap: THREE.Texture | null;
  headlightsOn?: boolean;
  isRaining?: boolean;
  skyTopColor?: string;
}

/**
 * Generates a curved flat-bottom Alcantara/leather racing steering wheel rim
 * via ExtrudeGeometry / TubeGeometry along a D-shaped path.
 */
function buildFlatBottomWheelRim(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const r = 0.138;
  const segments = 32;
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * r;
    let y = Math.sin(a) * r;
    // Flatten bottom chord for flat-bottom supercar racing wheel profile
    if (y < -r * 0.78) {
      y = -r * 0.78;
    }
    pts.push(new THREE.Vector3(x, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 48, 0.017, 12, true);
}

/**
 * World-Class Hyper-Luxury Supercar Interior (Cockpit View).
 * Features live canvas-rendered digital/analog instrument cluster (RPM needle, KM/H, gear,
 * fuel/damage, signals, headlight icon), live GPS/media infotainment screen, stitched leather &
 * carbon dashboard, turbine vents, toggle switches, cupholders, flat-bottom wheel with paddles,
 * animated footwell pedals, sculpted door cards, bolstered seats, and live road-behind mirror.
 */
export const LuxuryCockpit = React.memo(function LuxuryCockpit({
  interiorSteerRef,
  motionRef,
  telemetryRef,
  envMap,
  headlightsOn = true,
  isRaining = false,
  skyTopColor = '#1e3a5f',
}: LuxuryCockpitProps) {
  const {carbonTex} = useSharedCarTextures();
  const wheelRimGeom = useMemo(() => buildFlatBottomWheelRim(), []);

  const gasPedalRef = useRef<THREE.Group>(null);
  const brakePedalRef = useRef<THREE.Group>(null);

  // 1. Live High-Resolution Digital/Analog Instrument Cluster Canvas (512x160)
  const clusterAssets = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return {canvas, ctx, tex};
  }, []);

  // 2. Live Center Infotainment GPS Map & Media UI Canvas (256x160)
  const infoAssets = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return {canvas, ctx, tex};
  }, []);

  // 3. Functional Rear-View Mirror Live Road-Behind Canvas (256x64)
  const mirrorAssets = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return {canvas, ctx, tex};
  }, []);

  // 4. Subtle Rain Droplet Glass Overlay Texture
  const rainDropTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 110; i++) {
      const x = (i * 73 + 17) % 256;
      const y = (i * 139 + 29) % 256;
      const r = 1.6 + (i % 4) * 0.9;
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.2, x, y, r);
      g.addColorStop(0, 'rgba(240, 248, 255, 0.72)');
      g.addColorStop(0.65, 'rgba(180, 210, 235, 0.28)');
      g.addColorStop(1, 'rgba(180, 210, 235, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.85, r * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
  }, []);

  const lastDrawRef = useRef(-1);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const m = motionRef?.current;
    const tel = telemetryRef?.current;

    // Animate footwell throttle & brake pedals smoothly
    const throttleAmt = m?.throttle ?? 0;
    const braking = Boolean(m?.braking);
    if (gasPedalRef.current) {
      gasPedalRef.current.rotation.x = THREE.MathUtils.lerp(
        gasPedalRef.current.rotation.x,
        -0.38 - throttleAmt * 0.32,
        0.25,
      );
    }
    if (brakePedalRef.current) {
      brakePedalRef.current.rotation.x = THREE.MathUtils.lerp(
        brakePedalRef.current.rotation.x,
        -0.36 - (braking ? 0.34 : 0),
        0.25,
      );
    }

    // Throttle live cockpit canvas repaints to ~18Hz for crisp telemetry with minimal overhead
    if (t - lastDrawRef.current < 0.055) return;
    lastDrawRef.current = t;

    const rpm = Math.max(0.12, Math.min(1, tel?.rpmNorm ?? 0.22));
    const speed = tel?.speedKmh ?? 0;
    const gear = tel?.gear ?? 1;
    const dmgPct = tel?.damagePct ?? 0;
    const steer = m?.steerAngle ?? 0;
    const blink = Math.sin(t * 10) > 0;
    const leftSig = steer > 0.12 && blink;
    const rightSig = steer < -0.12 && blink;

    // --- A. Paint Live Instrument Cluster ---
    {
      const {ctx, tex} = clusterAssets;
      ctx.fillStyle = '#070b12';
      ctx.fillRect(0, 0, 512, 160);

      // Subtle brushed metallic frame border
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, 506, 154);

      // Center Tachometer Ring (cx = 256, cy = 88, r = 60)
      const cx = 256;
      const cy = 88;
      const r = 58;
      const startAng = Math.PI * 0.78;
      const endAng = Math.PI * 2.22;
      const sweep = endAng - startAng;

      // Track arc
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startAng, endAng);
      ctx.stroke();

      // Redline zone (last 16%)
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startAng + sweep * 0.84, endAng);
      ctx.stroke();

      // Active RPM Arc
      const rpmAng = startAng + sweep * rpm;
      ctx.strokeStyle =
        rpm > 0.85 ? '#ef4444' : rpm > 0.65 ? '#f59e0b' : '#22d3ee';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startAng, rpmAng);
      ctx.stroke();

      // Tick marks & RPM numbers (1..8)
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      for (let k = 0; k <= 8; k++) {
        const a = startAng + (k / 8) * sweep;
        const x1 = cx + Math.cos(a) * (r - 12);
        const y1 = cy + Math.sin(a) * (r - 12);
        const x2 = cx + Math.cos(a) * (r - 4);
        const y2 = cy + Math.sin(a) * (r - 4);
        ctx.strokeStyle = k >= 7 ? '#ef4444' : '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillStyle = k >= 7 ? '#f87171' : '#94a3b8';
        ctx.fillText(
          String(k),
          cx + Math.cos(a) * (r - 22),
          cy + Math.sin(a) * (r - 22) + 4,
        );
      }

      // Sweeping Red Tachometer Needle
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(
        cx + Math.cos(rpmAng) * (r - 8),
        cy + Math.sin(rpmAng) * (r - 8),
      );
      ctx.stroke();

      // Center Gear & Digital KM/H inside Tach
      ctx.fillStyle = '#090d14';
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(gear === 0 ? 'R' : String(gear), cx, cy + 4);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(`${speed}`, cx, cy + 22);
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText('KM/H', cx, cy + 32);

      // Left Sub-Dial: Fuel & Chassis Integrity Bars
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('FUEL', 28, 52);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(28, 58, 122, 10);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(28, 58, 108, 10);

      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`CHASSIS ${100 - dmgPct}%`, 28, 94);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(28, 100, 122, 10);
      ctx.fillStyle =
        dmgPct > 55 ? '#ef4444' : dmgPct > 25 ? '#f59e0b' : '#10b981';
      ctx.fillRect(28, 100, Math.max(8, 122 * (1 - dmgPct / 100)), 10);

      // Headlight Icon + Turn Signal Arrows
      ctx.fillStyle = headlightsOn ? '#38bdf8' : '#334155';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(headlightsOn ? 'HEADLIGHTS ON' : 'DRL', 28, 136);

      ctx.fillStyle = leftSig ? '#22c55e' : '#1e293b';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('◄', 162, 34);
      ctx.fillStyle = rightSig ? '#22c55e' : '#1e293b';
      ctx.fillText('►', 332, 34);

      // Right Panel: Drive Telemetry & Boost Status
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('MODE: SPORT+', 366, 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(`${speed} KM/H`, 366, 86);
      ctx.fillStyle = tel?.boostTimer ? '#22d3ee' : '#10b981';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(tel?.boostTimer ? 'TURBO BOOST' : 'TRACTION OK', 366, 114);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`RPM ${Math.round(900 + rpm * 7400)}`, 366, 136);

      tex.needsUpdate = true;
    }

    // --- B. Paint Live Center Infotainment GPS Map & Media UI ---
    {
      const {ctx, tex} = infoAssets;
      ctx.fillStyle = '#090e18';
      ctx.fillRect(0, 0, 256, 160);

      // Live scrolling GPS city grid on left 60%
      ctx.save();
      ctx.beginPath();
      ctx.rect(8, 26, 146, 102);
      ctx.clip();
      ctx.fillStyle = '#0f1b2e';
      ctx.fillRect(8, 26, 146, 102);
      const scroll = (t * (2 + speed * 0.18)) % 28;
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 2;
      for (let gx = 8; gx < 164; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 26);
        ctx.lineTo(gx, 128);
        ctx.stroke();
      }
      for (let gy = 26 + scroll; gy < 156; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(8, gy);
        ctx.lineTo(154, gy);
        ctx.stroke();
      }
      // Highlighted route line + cyan player nav arrow
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(81, 128);
      ctx.lineTo(81, 26);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(81, 72);
      ctx.lineTo(74, 86);
      ctx.lineTo(88, 86);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Top status bar
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, 256, 22);
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        (tel?.districtName ?? 'AURELIA BAY NAV').toUpperCase().slice(0, 22),
        8,
        15,
      );
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'right';
      ctx.fillText('21°C', 248, 15);

      // Right media / audio visualizer card
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111a2c';
      ctx.fillRect(160, 26, 88, 102);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText('AURELIA FM', 166, 42);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9px sans-serif';
      ctx.fillText('NITRO CIRCUIT', 166, 56);
      for (let b = 0; b < 7; b++) {
        const bh = 10 + Math.abs(Math.sin(t * 6 + b * 1.1)) * 34;
        ctx.fillStyle = b > 4 ? '#facc15' : '#06b6d4';
        ctx.fillRect(168 + b * 10, 114 - bh, 6, bh);
      }

      // Bottom climate bar
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 134, 256, 26);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 10px monospace';
      ctx.fillText('NAV   MEDIA   CLIMATE   PERF', 14, 151);

      tex.needsUpdate = true;
    }

    // --- C. Paint Live Functional Rear-View Mirror Road Reflection ---
    {
      const {ctx, tex} = mirrorAssets;
      const gSky = ctx.createLinearGradient(0, 0, 0, 32);
      gSky.addColorStop(0, skyTopColor);
      gSky.addColorStop(1, '#64748b');
      ctx.fillStyle = gSky;
      ctx.fillRect(0, 0, 256, 32);

      // Asphalt receding to horizon vanishing point
      ctx.fillStyle = '#1e242e';
      ctx.fillRect(0, 32, 256, 32);
      ctx.fillStyle = '#334155';
      for (let x = 10; x < 250; x += 28) {
        const bh = 8 + ((x * 13) % 16);
        ctx.fillRect(x, 32 - bh, 18, bh);
      }
      // Perspective road stripes streaming away behind the car
      const dashOff = (t * (1.2 + speed * 0.08)) % 1;
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(128, 32);
      ctx.lineTo(128, 64);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      for (let d = 0; d < 3; d++) {
        const p = (d / 3 + dashOff) % 1;
        const y = 32 + p * p * 32;
        const spread = 12 + p * p * 78;
        ctx.fillRect(128 - spread, y, 4, 3);
        ctx.fillRect(128 + spread, y, 4, 3);
      }
      tex.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Floor Carpet & Metallic Footwell Pedals */}
      <mesh position={[0, 0.35, 0.08]}>
        <boxGeometry args={[1.26, 0.04, 1.52]} />
        <meshStandardMaterial color="#0e1117" roughness={0.94} />
      </mesh>
      {/* Animated Aluminum Drilled Throttle & Brake Pedals in Driver Footwell */}
      <group position={[-0.33, 0.44, -0.62]}>
        <group ref={brakePedalRef} position={[-0.04, 0.05, 0]}>
          <mesh position={[0, -0.04, 0]}>
            <boxGeometry args={[0.068, 0.09, 0.012]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>
        <group ref={gasPedalRef} position={[0.055, 0.05, 0]}>
          <mesh position={[0, -0.05, 0]}>
            <boxGeometry args={[0.046, 0.12, 0.012]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>
      </group>

      {/* ==================================================================== */}
      {/* MULTI-TIERED SCULPTED LEATHER & CARBON-FIBER DASHBOARD               */}
      {/* ==================================================================== */}
      {/* Upper Stitched Charcoal Leather Dashboard Cowl */}
      <mesh position={[0, 0.725, -0.58]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.105, 1.12, 8, 16]} />
        <meshStandardMaterial color="#141820" roughness={0.76} metalness={0.08} />
      </mesh>
      {/* Crimson Contrast Stitching Accent Line across Dashboard Brow */}
      <mesh position={[0, 0.805, -0.50]}>
        <boxGeometry args={[1.18, 0.006, 0.008]} />
        <meshStandardMaterial color="#dc2626" roughness={0.6} />
      </mesh>
      {/* Carbon-Fiber Mid-Dashboard Structural Inlay */}
      <mesh position={[0, 0.675, -0.49]}>
        <boxGeometry args={[1.24, 0.072, 0.14]} />
        <meshStandardMaterial
          map={carbonTex}
          color="#1e2430"
          roughness={0.34}
          metalness={0.42}
          envMap={envMap}
        />
      </mesh>
      {/* Brushed Aluminum Horizontal Trim Blade */}
      <mesh position={[0, 0.64, -0.42]}>
        <boxGeometry args={[1.22, 0.012, 0.025]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} envMap={envMap} />
      </mesh>

      {/* Four Brushed-Aluminum Turbine Air Vents */}
      {[-0.56, -0.14, 0.14, 0.56].map((vx, idx) => (
        <group key={`vent-${idx}`} position={[vx, 0.69, -0.425]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.028, 0.005, 8, 18]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.024, 0.024, 0.014, 14]} />
            <meshStandardMaterial color="#0b0f17" roughness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Sculpted Gauge Cluster Hood + LIVE High-Resolution Instrument Display */}
      <mesh position={[-0.33, 0.805, -0.50]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.092, 0.092, 0.3, 16, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#11151d" roughness={0.72} />
      </mesh>
      <mesh position={[-0.33, 0.775, -0.46]} rotation={[-0.14, 0, 0]}>
        <planeGeometry args={[0.275, 0.088]} />
        <meshBasicMaterial map={clusterAssets.tex} />
      </mesh>

      {/* Center Glossy Infotainment Screen with Live GPS Map & Media UI */}
      <group position={[0, 0.775, -0.435]} rotation={[-0.18, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.255, 0.142, 0.018]} />
          <meshStandardMaterial color="#0b0f17" metalness={0.75} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, 0.011]}>
          <planeGeometry args={[0.238, 0.126]} />
          <meshBasicMaterial map={infoAssets.tex} />
        </mesh>
      </group>

      {/* ==================================================================== */}
      {/* CENTER CARBON CONSOLE, TOGGLE SWITCHES, SHIFTER & CUPHOLDERS         */}
      {/* ==================================================================== */}
      <mesh position={[0, 0.49, -0.02]}>
        <boxGeometry args={[0.26, 0.25, 1.28]} />
        <meshStandardMaterial color="#161b24" roughness={0.74} />
      </mesh>
      <mesh position={[0, 0.62, -0.14]}>
        <boxGeometry args={[0.2, 0.018, 0.64]} />
        <meshStandardMaterial map={carbonTex} color="#1d232f" roughness={0.34} metalness={0.4} envMap={envMap} />
      </mesh>
      {/* Row of Metallic Aviation-Style Toggle Switches + Red Engine Start Button */}
      {[-0.06, -0.02, 0.02, 0.06].map((tx, idx) => (
        <mesh key={`sw-${idx}`} position={[tx, 0.64, -0.35]} rotation={[0.4, 0, 0]}>
          <cylinderGeometry args={[0.005, 0.005, 0.024, 8]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.16} />
        </mesh>
      ))}
      <mesh position={[-0.065, 0.632, -0.27]}>
        <cylinderGeometry args={[0.016, 0.016, 0.012, 14]} />
        <meshStandardMaterial color="#dc2626" emissive="#dc2626" emissiveIntensity={0.6} roughness={0.3} />
      </mesh>
      {/* Sculpted Gear Shifter */}
      <mesh position={[0.015, 0.68, -0.22]} rotation={[0.12, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.016, 0.11, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0.015, 0.74, -0.21]}>
        <sphereGeometry args={[0.023, 14, 14]} />
        <meshStandardMaterial color="#991b1b" metalness={0.45} roughness={0.28} />
      </mesh>
      {/* Twin Chrome-Ringed Cupholders */}
      {[-0.04, 0.04].map((cx, idx) => (
        <group key={`cup-${idx}`} position={[cx, 0.632, -0.02]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.032, 0.004, 8, 18]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
          </mesh>
          <mesh position={[0, -0.012, 0]}>
            <cylinderGeometry args={[0.03, 0.028, 0.024, 14]} />
            <meshStandardMaterial color="#090c12" roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* Padded Alcantara Center Armrest */}
      <mesh position={[0, 0.65, 0.28]}>
        <boxGeometry args={[0.22, 0.06, 0.36]} />
        <meshStandardMaterial color="#1c212c" roughness={0.86} />
      </mesh>

      {/* ==================================================================== */}
      {/* FLAT-BOTTOM ALCANTARA RACING STEERING WHEEL + PADDLE SHIFTERS        */}
      {/* ==================================================================== */}
      <group position={[-0.33, 0.755, -0.32]} rotation={[-0.32, 0, 0]}>
        {/* Steering Column Stalk */}
        <mesh position={[0, 0, -0.07]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.038, 0.12, 12]} />
          <meshStandardMaterial color="#141820" roughness={0.7} />
        </mesh>
        <group ref={interiorSteerRef}>
          {/* Sculpted Flat-Bottom Alcantara/Leather Rim */}
          <mesh geometry={wheelRimGeom}>
            <meshStandardMaterial color="#12161e" roughness={0.78} metalness={0.08} />
          </mesh>
          {/* Red 12-o'clock Racing Center Stripe */}
          <mesh position={[0, 0.138, 0]}>
            <boxGeometry args={[0.022, 0.038, 0.038]} />
            <meshStandardMaterial color="#dc2626" roughness={0.45} />
          </mesh>
          {/* 3 Brushed-Aluminum Racing Spokes */}
          <mesh position={[0, -0.055, 0]}>
            <boxGeometry args={[0.034, 0.095, 0.015]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} envMap={envMap} />
          </mesh>
          <mesh position={[-0.065, 0, 0]}>
            <boxGeometry args={[0.115, 0.028, 0.015]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} envMap={envMap} />
          </mesh>
          <mesh position={[0.065, 0, 0]}>
            <boxGeometry args={[0.115, 0.028, 0.015]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} envMap={envMap} />
          </mesh>
          {/* Central Leather Airbag Boss + Emblem Crest */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.044, 0.046, 0.034, 18]} />
            <meshStandardMaterial color="#181e28" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0, 0.019]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 0.006, 16]} />
            <meshStandardMaterial color="#dc2626" metalness={0.7} roughness={0.22} />
          </mesh>
          {/* Left & Right Metallic Paddle Shifters behind wheel */}
          <mesh position={[-0.082, 0.025, -0.024]} rotation={[0, 0, 0.12]}>
            <boxGeometry args={[0.028, 0.088, 0.008]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} envMap={envMap} />
          </mesh>
          <mesh position={[0.082, 0.025, -0.024]} rotation={[0, 0, -0.12]}>
            <boxGeometry args={[0.028, 0.088, 0.008]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.18} envMap={envMap} />
          </mesh>
        </group>
      </group>

      {/* ==================================================================== */}
      {/* SCULPTED DOOR PANELS, SPEAKERS, BOLSTERED SEATS & LIVE MIRROR        */}
      {/* ==================================================================== */}
      {[-1, 1].map((side) => (
        <group key={`door-${side}`} position={[side * 0.67, 0.62, 0.02]}>
          {/* Inner Leather Door Card */}
          <mesh>
            <boxGeometry args={[0.055, 0.42, 1.18]} />
            <meshStandardMaterial color="#151922" roughness={0.78} />
          </mesh>
          {/* Carbon Door Trim Strip */}
          <mesh position={[-side * 0.03, 0.12, -0.05]}>
            <boxGeometry args={[0.015, 0.055, 0.88]} />
            <meshStandardMaterial map={carbonTex} color="#1f2633" roughness={0.35} metalness={0.4} />
          </mesh>
          {/* Padded Door Armrest & Chrome Inner Pull */}
          <mesh position={[-side * 0.045, -0.02, 0.05]}>
            <boxGeometry args={[0.06, 0.05, 0.56]} />
            <meshStandardMaterial color="#1d232e" roughness={0.82} />
          </mesh>
          <mesh position={[-side * 0.036, 0.09, -0.32]}>
            <boxGeometry args={[0.02, 0.025, 0.11]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
          </mesh>
          {/* Metallic Circular Audio Speaker Grille */}
          <mesh position={[-side * 0.032, -0.11, -0.34]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.072, 0.072, 0.012, 18]} />
            <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      ))}

      {/* Deep-Bolstered Luxury Racing Bucket Seats with Red Headrest Stitching */}
      {[-0.33, 0.33].map((sx, idx) => (
        <group key={`seat-${idx}`} position={[sx, 0.44, 0.08]}>
          <mesh position={[0, 0.04, -0.04]}>
            <boxGeometry args={[0.37, 0.08, 0.46]} />
            <meshStandardMaterial color="#1b2029" roughness={0.82} />
          </mesh>
          <mesh position={[0, 0.28, 0.16]} rotation={[-0.24, 0, 0]}>
            <capsuleGeometry args={[0.145, 0.23, 8, 14]} />
            <meshStandardMaterial color="#1b2029" roughness={0.8} />
          </mesh>
          {/* Side Bolsters */}
          <mesh position={[-0.16, 0.29, 0.13]} rotation={[-0.24, 0, 0.08]}>
            <capsuleGeometry args={[0.05, 0.29, 6, 12]} />
            <meshStandardMaterial color="#11151d" roughness={0.76} />
          </mesh>
          <mesh position={[0.16, 0.29, 0.13]} rotation={[-0.24, 0, -0.08]}>
            <capsuleGeometry args={[0.05, 0.29, 6, 12]} />
            <meshStandardMaterial color="#11151d" roughness={0.76} />
          </mesh>
          {/* Contrast Crimson Racing Center Stitch & Metallic Harness Eyelets */}
          <mesh position={[0, 0.33, 0.095]} rotation={[-0.24, 0, 0]}>
            <boxGeometry args={[0.09, 0.28, 0.015]} />
            <meshStandardMaterial color="#881322" roughness={0.74} />
          </mesh>
          <mesh position={[0, 0.56, 0.22]} rotation={[-0.15, 0, 0]}>
            <capsuleGeometry args={[0.084, 0.075, 6, 12]} />
            <meshStandardMaterial color="#141820" roughness={0.76} />
          </mesh>
          <mesh position={[0, 0.56, 0.142]} rotation={[-0.15, 0, 0]}>
            <boxGeometry args={[0.08, 0.012, 0.01]} />
            <meshStandardMaterial color="#dc2626" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Functional Rear-View Mirror with Live Animated Road-Behind Reflection */}
      <group position={[0, 1.135, -0.34]}>
        <mesh position={[0, 0.045, -0.01]}>
          <cylinderGeometry args={[0.01, 0.01, 0.08, 8]} />
          <meshStandardMaterial color="#111827" roughness={0.5} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.22, 0.056, 0.022]} />
          <meshStandardMaterial color="#0f151f" roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <planeGeometry args={[0.205, 0.044]} />
          <meshBasicMaterial map={mirrorAssets.tex} />
        </mesh>
      </group>

      {/* Subtle Rain Droplets on Windshield during Rain Storm */}
      {isRaining && (
        <mesh position={[0, 0.98, -0.52]} rotation={[-0.82, 0, 0]}>
          <planeGeometry args={[1.18, 0.62]} />
          <meshBasicMaterial
            map={rainDropTex}
            transparent
            opacity={0.42}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
});
