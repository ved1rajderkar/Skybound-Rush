import {useThree} from '@react-three/fiber';
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {WORLD_THEMES} from '../constants';
import {
  CityWeatherMode,
  PaintFinish,
  WheelDesign,
  WindowTint,
  WorldId,
} from '../types';

const envMapCache = new Map<string, THREE.Texture>();

/**
 * Generates physically believable Image-Based Lighting (IBL) via PMREMGenerator.
 * Uses smooth atmospheric Rayleigh/Mie scattering, soft volumetric cloud reflections,
 * and softbox studio gradients — avoiding harsh white plastic highlight bands.
 */
export function useAutomotiveEnvMap(
  mode: 'studio' | 'sky' | 'city',
  worldId: WorldId = 1,
  cityWeather: CityWeatherMode = 'daylight',
): THREE.Texture | null {
  const {gl} = useThree();
  const key =
    mode === 'studio'
      ? 'studio-v2'
      : mode === 'city'
        ? `city-v3-${cityWeather}`
        : `sky-v2-${worldId}`;

  return useMemo(() => {
    const existing = envMapCache.get(key);
    if (existing) return existing;
    if (typeof document === 'undefined') return null;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      if (mode === 'city') {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        if (cityWeather === 'sunset') {
          grad.addColorStop(0.0, '#18244a');
          grad.addColorStop(0.24, '#5a3a5e');
          grad.addColorStop(0.4, '#d96b27');
          grad.addColorStop(0.49, '#fdb863');
          grad.addColorStop(0.53, '#3b2b36');
          grad.addColorStop(0.75, '#1d1c24');
          grad.addColorStop(1.0, '#0c0d12');
        } else if (cityWeather === 'cloudy') {
          grad.addColorStop(0.0, '#62748a');
          grad.addColorStop(0.32, '#96a8bc');
          grad.addColorStop(0.49, '#c7d3df');
          grad.addColorStop(0.53, '#4c5968');
          grad.addColorStop(1.0, '#181e28');
        } else if (cityWeather === 'rain') {
          grad.addColorStop(0.0, '#1f2b3d');
          grad.addColorStop(0.36, '#43556b');
          grad.addColorStop(0.49, '#62768c');
          grad.addColorStop(0.53, '#1e2836');
          grad.addColorStop(1.0, '#080c14');
        } else if (cityWeather === 'night') {
          grad.addColorStop(0.0, '#040712');
          grad.addColorStop(0.32, '#0c162e');
          grad.addColorStop(0.48, '#1b2b4d');
          grad.addColorStop(0.54, '#0c1220');
          grad.addColorStop(1.0, '#04060b');
        } else {
          // Crisp coastal daylight with warm horizon scattering
          grad.addColorStop(0.0, '#1652a8');
          grad.addColorStop(0.28, '#5aaee6');
          grad.addColorStop(0.46, '#c8e7fb');
          grad.addColorStop(0.5, '#eaf5fc');
          grad.addColorStop(0.54, '#546170');
          grad.addColorStop(0.78, '#28303b');
          grad.addColorStop(1.0, '#12161d');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 256);

        // Soft cloud bands in upper hemisphere so car roofs & windshields reflect natural sky depth
        const cloudAlpha =
          cityWeather === 'cloudy'
            ? 0.36
            : cityWeather === 'daylight'
              ? 0.28
              : cityWeather === 'sunset'
                ? 0.24
                : 0.14;
        for (let i = 0; i < 8; i++) {
          const cx = ((i * 71 + 30) % 512);
          const cy = 54 + (i % 3) * 18;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(68 + (i % 3) * 26, 13 + (i % 2) * 6);
          const cg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
          const tint =
            cityWeather === 'sunset'
              ? `rgba(255, 210, 165, ${cloudAlpha})`
              : cityWeather === 'night'
                ? `rgba(70, 95, 145, ${cloudAlpha})`
                : `rgba(255, 255, 255, ${cloudAlpha})`;
          cg.addColorStop(0, tint);
          cg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Multi-layer urban skyline reflection band + realistic warm/cool building windows & amber streetlamp bokeh
        // (Zero fake rainbow stripes — strictly grounded night/rain metropolitan lighting!)
        const isLit =
          cityWeather === 'night' ||
          cityWeather === 'rain' ||
          cityWeather === 'sunset';
        const subtleStoreTones = [
          'rgba(255, 226, 170, 0.85)', // Warm tungsten shopfront
          'rgba(220, 236, 252, 0.78)', // Cool LED lobby
          'rgba(255, 206, 138, 0.82)', // Sodium amber street glow
          'rgba(186, 224, 248, 0.72)', // Soft cyan-white office glass
        ];
        for (let x = 0; x < 512; x += 11) {
          const bh = 16 + ((x * 41 + 17) % 48);
          ctx.fillStyle =
            cityWeather === 'night'
              ? '#070c17'
              : cityWeather === 'sunset'
                ? '#282130'
                : cityWeather === 'rain'
                  ? '#18212f'
                  : '#38475a';
          ctx.fillRect(x, 128 - bh, 9, bh);
          if (isLit) {
            for (let wy = 126 - bh; wy < 120; wy += 5) {
              if ((x + wy) % 5 === 0) continue;
              ctx.fillStyle =
                x % 33 === 0
                  ? 'rgba(205, 228, 248, 0.78)'
                  : 'rgba(255, 234, 186, 0.76)';
              ctx.fillRect(x + 2, wy, 5, 2);
            }
            const signCol = subtleStoreTones[(x / 11) % subtleStoreTones.length | 0];
            ctx.fillStyle = signCol;
            ctx.fillRect(x + 1, 122, 7, 4);
          }
        }

        // Realistic warm sodium/amber & cool white LED streetlamp reflections along the horizon
        if (isLit) {
          for (let lx = 16; lx < 512; lx += 38) {
            const isCool = lx % 76 === 16;
            const col = isCool
              ? 'rgba(215, 232, 250,'
              : 'rgba(255, 214, 138,';
            const lg = ctx.createRadialGradient(lx, 124, 1, lx, 124, 16);
            lg.addColorStop(0, `${col} 0.88)`);
            lg.addColorStop(0.45, `${col} 0.3)`);
            lg.addColorStop(1, `${col} 0)`);
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(lx, 124, 16, 0, Math.PI * 2);
            ctx.fill();
          }
          // Overhead streetlamp reflections for wet asphalt & car hood/roof
          for (let ox = 42; ox < 512; ox += 84) {
            const og = ctx.createRadialGradient(ox, 68, 2, ox, 68, 24);
            og.addColorStop(0, 'rgba(255, 228, 172, 0.62)');
            og.addColorStop(0.45, 'rgba(205, 224, 245, 0.18)');
            og.addColorStop(1, 'rgba(205, 224, 245, 0)');
            ctx.fillStyle = og;
            ctx.beginPath();
            ctx.arc(ox, 68, 24, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (cityWeather === 'daylight' || cityWeather === 'sunset') {
          const sx = cityWeather === 'sunset' ? 378 : 318;
          const sy = cityWeather === 'sunset' ? 104 : 52;
          const sunG = ctx.createRadialGradient(sx, sy, 4, sx, sy, 92);
          sunG.addColorStop(
            0,
            cityWeather === 'sunset'
              ? 'rgba(255, 230, 165, 0.98)'
              : 'rgba(255, 252, 238, 0.96)',
          );
          sunG.addColorStop(
            0.35,
            cityWeather === 'sunset'
              ? 'rgba(251, 146, 60, 0.45)'
              : 'rgba(255, 232, 185, 0.32)',
          );
          sunG.addColorStop(1, 'rgba(255, 210, 140, 0)');
          ctx.fillStyle = sunG;
          ctx.fillRect(0, 0, 512, 190);
        }
      } else if (mode === 'studio') {
        // Refined dark automotive photography studio with feathered softboxes
        const bg = ctx.createLinearGradient(0, 0, 0, 256);
        bg.addColorStop(0.0, '#0a0f18');
        bg.addColorStop(0.28, '#172030');
        bg.addColorStop(0.47, '#273449');
        bg.addColorStop(0.51, '#121824');
        bg.addColorStop(0.75, '#0b0f17');
        bg.addColorStop(1.0, '#05070b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 256);

        // Soft feathered overhead diffused light banks (no harsh razor rectangles)
        const drawSoftbox = (
          cx: number,
          cy: number,
          rx: number,
          ry: number,
          tint: string,
          alpha: number,
        ) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(rx, ry);
          const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
          g.addColorStop(0, tint.replace('ALPHA', String(alpha)));
          g.addColorStop(0.55, tint.replace('ALPHA', String(alpha * 0.45)));
          g.addColorStop(1, tint.replace('ALPHA', '0'));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawSoftbox(140, 42, 115, 22, 'rgba(244, 248, 255, ALPHA)', 0.72);
        drawSoftbox(370, 42, 115, 22, 'rgba(244, 248, 255, ALPHA)', 0.72);
        drawSoftbox(256, 78, 165, 16, 'rgba(210, 232, 255, ALPHA)', 0.42);
        drawSoftbox(95, 116, 95, 10, 'rgba(186, 224, 255, ALPHA)', 0.34);
        drawSoftbox(415, 116, 95, 10, 'rgba(255, 244, 224, ALPHA)', 0.32);
      } else {
        const theme = WORLD_THEMES[worldId] ?? WORLD_THEMES[1];
        // Natural atmospheric sky gradient without blown-out white horizon strip
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, theme.skyTop);
        grad.addColorStop(0.36, theme.skyHorizon);
        grad.addColorStop(0.49, theme.fogColor);
        grad.addColorStop(0.53, '#526072');
        grad.addColorStop(0.74, '#2f3845');
        grad.addColorStop(1.0, '#141820');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 256);

        // Soft Mie-scattered solar halo positioned from world sun direction
        const sunAz = Math.atan2(theme.sunPosition[0], -theme.sunPosition[2]);
        const sunU = ((sunAz / (Math.PI * 2) + 1) % 1) * 512;
        const sunV = 62;
        const sunGrad = ctx.createRadialGradient(sunU, sunV, 3, sunU, sunV, 76);
        sunGrad.addColorStop(0, 'rgba(255, 248, 228, 0.92)');
        sunGrad.addColorStop(0.22, 'rgba(255, 238, 200, 0.48)');
        sunGrad.addColorStop(0.55, 'rgba(255, 224, 180, 0.16)');
        sunGrad.addColorStop(1, 'rgba(255, 224, 180, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, 512, 160);

        // Soft organic cumulus cloud reflection wisps
        const cloudPatches = [
          [75, 86, 68, 16],
          [185, 76, 82, 18],
          [305, 88, 72, 15],
          [430, 80, 76, 17],
          [245, 104, 110, 12],
        ];
        for (const [cx, cy, rx, ry] of cloudPatches) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(rx, ry);
          const cg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
          cg.addColorStop(0, 'rgba(255, 252, 248, 0.34)');
          cg.addColorStop(0.6, 'rgba(240, 246, 255, 0.14)');
          cg.addColorStop(1, 'rgba(240, 246, 255, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const equirect = new THREE.CanvasTexture(canvas);
      equirect.mapping = THREE.EquirectangularReflectionMapping;
      equirect.colorSpace = THREE.SRGBColorSpace;

      const pmrem = new THREE.PMREMGenerator(gl);
      pmrem.compileEquirectangularShader();
      const rt = pmrem.fromEquirectangular(equirect);
      envMapCache.set(key, rt.texture);
      equirect.dispose();
      pmrem.dispose();
      return rt.texture;
    } catch {
      return null;
    }
  }, [gl, key, mode, worldId, cityWeather]);
}

function buildSharedCarTextures() {
  // 1. Directional High-Performance Tire Tread + Sidewall Shoulder Detail
  const treadCanvas = document.createElement('canvas');
  treadCanvas.width = 256;
  treadCanvas.height = 256;
  const tCtx = treadCanvas.getContext('2d')!;
  tCtx.fillStyle = '#1b1d22';
  tCtx.fillRect(0, 0, 256, 256);

  // Subtle rubber micro-grain
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 22 + Math.floor(Math.random() * 14);
    tCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    tCtx.fillRect(x, y, 2, 2);
  }

  // Deep circumferential rain grooves
  tCtx.fillStyle = '#090a0d';
  tCtx.fillRect(58, 0, 13, 256);
  tCtx.fillRect(118, 0, 14, 256);
  tCtx.fillRect(184, 0, 13, 256);

  // Sculpted asymmetric directional sipes
  tCtx.strokeStyle = '#0a0c10';
  tCtx.lineWidth = 6;
  for (let y = -32; y < 288; y += 22) {
    tCtx.beginPath();
    tCtx.moveTo(8, y);
    tCtx.lineTo(54, y + 16);
    tCtx.stroke();

    tCtx.beginPath();
    tCtx.moveTo(248, y);
    tCtx.lineTo(200, y + 16);
    tCtx.stroke();

    tCtx.beginPath();
    tCtx.moveTo(76, y + 6);
    tCtx.lineTo(114, y + 18);
    tCtx.stroke();

    tCtx.beginPath();
    tCtx.moveTo(180, y + 6);
    tCtx.lineTo(138, y + 18);
    tCtx.stroke();
  }
  const treadTex = new THREE.CanvasTexture(treadCanvas);
  treadTex.wrapS = THREE.RepeatWrapping;
  treadTex.wrapT = THREE.RepeatWrapping;
  treadTex.repeat.set(1, 6);
  treadTex.anisotropy = 4;

  // 2. Cross-Drilled & Slotted Ventilated Brake Rotor
  const rotorCanvas = document.createElement('canvas');
  rotorCanvas.width = 256;
  rotorCanvas.height = 256;
  const rCtx = rotorCanvas.getContext('2d')!;
  rCtx.fillStyle = '#7e8896';
  rCtx.fillRect(0, 0, 256, 256);
  for (let r = 38; r < 124; r += 3.5) {
    rCtx.strokeStyle = r % 7 < 3.5 ? '#b4becb' : '#5e6876';
    rCtx.lineWidth = 1.4;
    rCtx.beginPath();
    rCtx.arc(128, 128, r, 0, Math.PI * 2);
    rCtx.stroke();
  }
  // Center anodized rotor hat
  rCtx.fillStyle = '#242a35';
  rCtx.beginPath();
  rCtx.arc(128, 128, 46, 0, Math.PI * 2);
  rCtx.fill();

  rCtx.fillStyle = '#181e29';
  for (let a = 0; a < 18; a++) {
    const baseAngle = (a / 18) * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const ang = baseAngle + k * 0.065;
      const rad = 60 + k * 20;
      rCtx.beginPath();
      rCtx.arc(
        128 + Math.cos(ang) * rad,
        128 + Math.sin(ang) * rad,
        2.8,
        0,
        Math.PI * 2,
      );
      rCtx.fill();
    }
  }
  const rotorTex = new THREE.CanvasTexture(rotorCanvas);
  rotorTex.colorSpace = THREE.SRGBColorSpace;

  // 3. Honeycomb Intake Grille
  const grilleCanvas = document.createElement('canvas');
  grilleCanvas.width = 128;
  grilleCanvas.height = 128;
  const gCtx = grilleCanvas.getContext('2d')!;
  gCtx.fillStyle = '#06080b';
  gCtx.fillRect(0, 0, 128, 128);
  gCtx.strokeStyle = '#252b35';
  gCtx.lineWidth = 2.4;
  const step = 16;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const cx = col * step + (row % 2 ? step * 0.5 : 0);
      const cy = row * (step * 0.85);
      gCtx.beginPath();
      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(ang) * 7;
        const py = cy + Math.sin(ang) * 7;
        if (s === 0) gCtx.moveTo(px, py);
        else gCtx.lineTo(px, py);
      }
      gCtx.closePath();
      gCtx.stroke();
    }
  }
  const grilleTex = new THREE.CanvasTexture(grilleCanvas);
  grilleTex.wrapS = THREE.RepeatWrapping;
  grilleTex.wrapT = THREE.RepeatWrapping;
  grilleTex.repeat.set(6, 2.5);

  // 4. 2x2 Twill Carbon Fiber Weave
  const carbonCanvas = document.createElement('canvas');
  carbonCanvas.width = 64;
  carbonCanvas.height = 64;
  const cCtx = carbonCanvas.getContext('2d')!;
  cCtx.fillStyle = '#101319';
  cCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      cCtx.fillStyle = diag ? '#222833' : '#151921';
      cCtx.fillRect(x, y, 7, 7);
    }
  }
  const carbonTex = new THREE.CanvasTexture(carbonCanvas);
  carbonTex.wrapS = THREE.RepeatWrapping;
  carbonTex.wrapT = THREE.RepeatWrapping;
  carbonTex.repeat.set(10, 10);

  // 5. Subtle Automotive Metallic Micro-Flake Roughness Map (prevents plastic uniform shine)
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 128;
  flakeCanvas.height = 128;
  const fCtx = flakeCanvas.getContext('2d')!;
  fCtx.fillStyle = '#484848';
  fCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const v = 56 + Math.floor(Math.random() * 44);
    fCtx.fillStyle = `rgb(${v},${v},${v})`;
    fCtx.fillRect(x, y, 1.5, 1.5);
  }
  const flakeTex = new THREE.CanvasTexture(flakeCanvas);
  flakeTex.wrapS = THREE.RepeatWrapping;
  flakeTex.wrapT = THREE.RepeatWrapping;
  flakeTex.repeat.set(12, 12);

  // 6. Soft Ground Contact Shadow / Ambient Occlusion Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const shCtx = shadowCanvas.getContext('2d')!;
  shCtx.clearRect(0, 0, 256, 256);
  const shGrad = shCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  shGrad.addColorStop(0.0, 'rgba(5, 8, 14, 0.78)');
  shGrad.addColorStop(0.55, 'rgba(6, 10, 18, 0.56)');
  shGrad.addColorStop(0.82, 'rgba(8, 12, 20, 0.22)');
  shGrad.addColorStop(1.0, 'rgba(8, 12, 20, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);

  // 7. Paint Scratch / Scrape Overlay
  const scratchCanvas = document.createElement('canvas');
  scratchCanvas.width = 256;
  scratchCanvas.height = 256;
  const sCtx = scratchCanvas.getContext('2d')!;
  sCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const x1 = Math.random() * 256;
    const y1 = Math.random() * 256;
    const len = 16 + Math.random() * 48;
    const ang = (Math.random() - 0.5) * 0.6;
    sCtx.strokeStyle =
      i % 3 === 0 ? 'rgba(20,22,26,0.85)' : 'rgba(210,218,226,0.75)';
    sCtx.lineWidth = 1 + Math.random() * 2.2;
    sCtx.beginPath();
    sCtx.moveTo(x1, y1);
    sCtx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    sCtx.stroke();
  }
  const scratchTex = new THREE.CanvasTexture(scratchCanvas);
  scratchTex.wrapS = THREE.RepeatWrapping;
  scratchTex.wrapT = THREE.RepeatWrapping;

  // 8. Cracked Laminated Glass
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = 256;
  crackCanvas.height = 256;
  const kCtx = crackCanvas.getContext('2d')!;
  kCtx.clearRect(0, 0, 256, 256);
  const drawWeb = (ox: number, oy: number, rMax: number) => {
    kCtx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
    kCtx.lineWidth = 1.4;
    for (let r = 10; r <= rMax; r += 14) {
      kCtx.beginPath();
      kCtx.arc(ox, oy, r, 0, Math.PI * 2);
      kCtx.stroke();
    }
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2 + 0.15;
      kCtx.beginPath();
      kCtx.moveTo(ox, oy);
      kCtx.lineTo(
        ox + Math.cos(ang) * rMax * 1.15,
        oy + Math.sin(ang) * rMax * 1.15,
      );
      kCtx.stroke();
    }
  };
  drawWeb(86, 112, 62);
  drawWeb(184, 152, 46);
  const crackTex = new THREE.CanvasTexture(crackCanvas);

  // 9. Crisp Automotive License Plate ("AUR-01GT")
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 64;
  const pCtx = plateCanvas.getContext('2d')!;
  pCtx.fillStyle = '#f1f5f9';
  pCtx.fillRect(0, 0, 256, 64);
  pCtx.fillStyle = '#1d4ed8';
  pCtx.fillRect(0, 0, 28, 64);
  pCtx.fillStyle = '#facc15';
  pCtx.fillRect(7, 12, 14, 14);
  pCtx.strokeStyle = '#1e293b';
  pCtx.lineWidth = 4;
  pCtx.strokeRect(2, 2, 252, 60);
  pCtx.fillStyle = '#0f172a';
  pCtx.font = 'bold 34px monospace';
  pCtx.fillText('AUR·01GT', 42, 44);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;

  return {
    treadTex,
    rotorTex,
    grilleTex,
    carbonTex,
    flakeTex,
    contactShadowTex,
    scratchTex,
    crackTex,
    plateTex,
  };
}

let sharedTexCache: ReturnType<typeof buildSharedCarTextures> | null = null;
export function useSharedCarTextures() {
  return useMemo(() => {
    if (!sharedTexCache) {
      sharedTexCache = buildSharedCarTextures();
    }
    return sharedTexCache;
  }, []);
}

/**
 * Physically believable automotive paint material properties.
 * Calibrated clearcoat, micro-flake roughness, and restrained envMapIntensity
 * eliminate artificial plastic-looking specular blowouts.
 */
export function getPaintMaterialProps(
  color: string,
  finish: PaintFinish,
  envMap: THREE.Texture | null,
  scratchAlpha = 0,
  scratchTex?: THREE.Texture,
  flakeTex?: THREE.Texture,
) {
  if (finish === 'matte') {
    return {
      color,
      metalness: 0.22,
      roughness: 0.68,
      clearcoat: 0.06,
      clearcoatRoughness: 0.65,
      reflectivity: 0.35,
      envMap,
      envMapIntensity: 0.48,
      ...(scratchAlpha > 0.05 && scratchTex
        ? {bumpMap: scratchTex, bumpScale: scratchAlpha * 0.022}
        : {}),
    };
  }
  if (finish === 'glossy') {
    return {
      color,
      metalness: 0.18,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.045,
      reflectivity: 0.96,
      envMap,
      envMapIntensity: 1.08,
      ...(scratchAlpha > 0.05 && scratchTex
        ? {bumpMap: scratchTex, bumpScale: scratchAlpha * 0.022}
        : {}),
    };
  }
  // Default: Deep Glossy Metallic Clearcoat Automotive Lacquer (reflects neon, streetlamps & night sky)
  return {
    color,
    metalness: 0.54,
    roughness: 0.26,
    roughnessMap: flakeTex,
    clearcoat: 0.98,
    clearcoatRoughness: 0.055,
    reflectivity: 0.95,
    envMap,
    envMapIntensity: 1.08,
    ...(scratchAlpha > 0.05 && scratchTex
      ? {bumpMap: scratchTex, bumpScale: scratchAlpha * 0.022}
      : {}),
  };
}

/** Realistic laminated automotive window glass with subtle blue-slate fresnel reflections. */
export function getGlassMaterialProps(
  tint: WindowTint,
  envMap: THREE.Texture | null,
  cracked = false,
  crackTex?: THREE.Texture,
) {
  const opacity = tint === 'dark' ? 0.62 : tint === 'clear' ? 0.2 : 0.36;
  const color =
    tint === 'dark' ? '#141c28' : tint === 'clear' ? '#b8ccd8' : '#3d5166';
  return {
    color,
    transparent: true,
    opacity,
    roughness: 0.04,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 0.98,
    envMap,
    envMapIntensity: 1.18,
    side: THREE.DoubleSide as THREE.Side,
    depthWrite: false,
    ...(cracked && crackTex ? {map: crackTex} : {}),
  };
}

/** Soft Grounded Contact Shadow & Ambient Occlusion Plane placed directly under every vehicle. */
export const VehicleContactShadow = React.memo(function VehicleContactShadow({
  width = 2.35,
  length = 4.65,
  opacity = 0.78,
}: {
  width?: number;
  length?: number;
  opacity?: number;
}) {
  const {contactShadowTex} = useSharedCarTextures();
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]}>
      <planeGeometry args={[width, length]} />
      <meshBasicMaterial
        map={contactShadowTex}
        transparent
        opacity={opacity}
        depthWrite={false}
      />
    </mesh>
  );
});

export function buildTireGeometry(
  radius: number,
  width: number,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const rInner = radius * 0.61;
  const rRimBead = radius * 0.65;
  const rSidewall = radius * 0.83;
  const rShoulder = radius * 0.945;
  const pts = [
    new THREE.Vector2(rInner, -hw * 0.92),
    new THREE.Vector2(rRimBead, -hw * 0.96),
    new THREE.Vector2(rSidewall, -hw * 1.02),
    new THREE.Vector2(rShoulder, -hw * 0.95),
    new THREE.Vector2(radius, -hw * 0.74),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius, hw * 0.74),
    new THREE.Vector2(rShoulder, hw * 0.95),
    new THREE.Vector2(rSidewall, hw * 1.02),
    new THREE.Vector2(rRimBead, hw * 0.96),
    new THREE.Vector2(rInner, hw * 0.92),
  ];
  const geom = new THREE.LatheGeometry(pts, 36);
  geom.rotateZ(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

export function buildRimBarrelGeometry(
  radius: number,
  width: number,
): THREE.BufferGeometry {
  const hw = width * 0.48;
  const rLip = radius * 0.635;
  const rStep = radius * 0.605;
  const rWell = radius * 0.545;
  const pts = [
    new THREE.Vector2(rWell * 0.82, -hw),
    new THREE.Vector2(rLip, -hw),
    new THREE.Vector2(rLip, -hw * 0.86),
    new THREE.Vector2(rStep, -hw * 0.74),
    new THREE.Vector2(rWell, -hw * 0.58),
    new THREE.Vector2(rWell, hw * 0.58),
    new THREE.Vector2(rStep, hw * 0.74),
    new THREE.Vector2(rLip, hw * 0.86),
    new THREE.Vector2(rLip, hw),
    new THREE.Vector2(rWell * 0.82, hw),
  ];
  const geom = new THREE.LatheGeometry(pts, 32);
  geom.rotateZ(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function buildCurvedCaliperGeometry(
  rotorRadius: number,
  thickness: number,
): THREE.BufferGeometry {
  const rIn = rotorRadius * 0.74;
  const rOut = rotorRadius * 1.08;
  const a0 = -0.44;
  const a1 = 0.44;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, a0, a1, false);
  shape.absarc(0, 0, rIn, a1, a0, true);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geom.translate(0, 0, -thickness * 0.5);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function buildSculptedSpokeGeometry(
  length: number,
  rootW: number,
  tipW: number,
  depth: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-rootW * 0.5, 0);
  shape.lineTo(rootW * 0.5, 0);
  shape.lineTo(tipW * 0.5, length);
  shape.lineTo(-tipW * 0.5, length);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth * 0.5);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/** Multi-Design Sculpted Alloy Wheel with Curved Brake Caliper, Cross-Drilled Rotor & Treaded Tire */
export const DetailedAlloyWheel = React.memo(function DetailedAlloyWheel({
  radius,
  width,
  side,
  spinRef,
  envMap,
  wheelDesign = 'split5',
  wheelColor = '#d4dce6',
  brakeLevel = 0,
  tireLevel = 0,
}: {
  radius: number;
  width: number;
  side: 'left' | 'right';
  spinRef: React.RefObject<THREE.Group>;
  envMap: THREE.Texture | null;
  wheelDesign?: WheelDesign;
  wheelColor?: string;
  brakeLevel?: number;
  tireLevel?: number;
}) {
  const {treadTex, rotorTex} = useSharedCarTextures();
  const rotorScale = 0.47 + brakeLevel * 0.035;

  const {tireGeom, rimGeom, caliperGeom, spokeThin, spokeWide} = useMemo(() => {
    const tire = buildTireGeometry(radius, width);
    const rim = buildRimBarrelGeometry(radius, width);
    const cal = buildCurvedCaliperGeometry(
      radius * rotorScale,
      0.068 + brakeLevel * 0.01,
    );
    const sThin = buildSculptedSpokeGeometry(radius * 0.54, 0.03, 0.018, 0.024);
    const sWide = buildSculptedSpokeGeometry(radius * 0.54, 0.056, 0.038, 0.028);
    return {
      tireGeom: tire,
      rimGeom: rim,
      caliperGeom: cal,
      spokeThin: sThin,
      spokeWide: sWide,
    };
  }, [radius, width, rotorScale, brakeLevel]);

  const outSign = side === 'left' ? -1 : 1;
  const spokeX = outSign * (width * (wheelDesign === 'deepdish' ? 0.24 : 0.34));
  const fiveAngles = useMemo(
    () => [0, 1, 2, 3, 4].map((i) => (i / 5) * Math.PI * 2),
    [],
  );
  const tenAngles = useMemo(
    () => Array.from({length: 10}, (_, i) => (i / 10) * Math.PI * 2),
    [],
  );

  const caliperColor =
    brakeLevel >= 2 ? '#d97706' : brakeLevel === 1 ? '#b91c1c' : '#475569';

  return (
    <group>
      {/* Stationary Curved Performance Brake Caliper hugging the rotor */}
      <mesh
        geometry={caliperGeom}
        position={[outSign * (width * 0.1), 0, 0]}
        rotation={[0.25, 0, 0]}
        castShadow>
        <meshStandardMaterial
          color={caliperColor}
          metalness={0.55}
          roughness={0.3}
          envMap={envMap}
          envMapIntensity={0.8}
        />
      </mesh>

      {/* Spinning Wheel Assembly */}
      <group ref={spinRef}>
        <mesh geometry={tireGeom} castShadow receiveShadow>
          <meshStandardMaterial
            map={tireLevel >= 2 ? undefined : treadTex}
            bumpMap={tireLevel >= 2 ? undefined : treadTex}
            bumpScale={tireLevel === 1 ? 0.012 : 0.018}
            color={tireLevel >= 2 ? '#16181d' : '#1d2026'}
            roughness={tireLevel >= 2 ? 0.72 : 0.84}
            metalness={0.05}
          />
        </mesh>

        {/* Alloy Rim Barrel */}
        <mesh geometry={rimGeom} castShadow>
          <meshStandardMaterial
            color={wheelColor}
            metalness={0.86}
            roughness={0.22}
            envMap={envMap}
            envMapIntensity={0.95}
          />
        </mesh>

        {/* Cross-Drilled Ventilated Brake Rotor */}
        <mesh
          position={[outSign * (width * 0.1), 0, 0]}
          rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry
            args={[radius * rotorScale, radius * rotorScale, 0.024, 28]}
          />
          <meshStandardMaterial
            map={rotorTex}
            color="#b8c4d2"
            metalness={0.84}
            roughness={0.32}
            envMap={envMap}
            envMapIntensity={0.85}
          />
        </mesh>

        {/* Tapered Sculpted Alloy Spoke Designs */}
        {wheelDesign === 'split5' &&
          fiveAngles.map((ang, idx) => (
            <group key={idx} rotation={[ang, 0, 0]}>
              <mesh
                geometry={spokeThin}
                position={[spokeX, 0.045, 0.016]}
                rotation={[0.24, outSign * 0.1, 0]}
                castShadow>
                <meshStandardMaterial
                  color={wheelColor}
                  metalness={0.88}
                  roughness={0.2}
                  envMap={envMap}
                  envMapIntensity={0.95}
                />
              </mesh>
              <mesh
                geometry={spokeThin}
                position={[spokeX, 0.045, -0.016]}
                rotation={[-0.24, outSign * 0.1, 0]}
                castShadow>
                <meshStandardMaterial
                  color={wheelColor}
                  metalness={0.88}
                  roughness={0.2}
                  envMap={envMap}
                  envMapIntensity={0.95}
                />
              </mesh>
            </group>
          ))}

        {wheelDesign === 'mesh10' &&
          tenAngles.map((ang, idx) => (
            <group key={idx} rotation={[ang, 0, 0]}>
              <mesh
                geometry={spokeThin}
                position={[spokeX, 0.04, 0]}
                rotation={[0, outSign * 0.08, 0]}
                castShadow>
                <meshStandardMaterial
                  color={wheelColor}
                  metalness={0.88}
                  roughness={0.2}
                  envMap={envMap}
                  envMapIntensity={0.95}
                />
              </mesh>
            </group>
          ))}

        {wheelDesign === 'turbine' &&
          tenAngles.map((ang, idx) => (
            <group key={idx} rotation={[ang, 0, 0]}>
              <mesh
                geometry={spokeWide}
                position={[spokeX, 0.04, 0.01]}
                rotation={[0.38, outSign * 0.14, 0]}
                castShadow>
                <meshStandardMaterial
                  color={wheelColor}
                  metalness={0.9}
                  roughness={0.18}
                  envMap={envMap}
                  envMapIntensity={0.95}
                />
              </mesh>
            </group>
          ))}

        {wheelDesign === 'deepdish' && (
          <>
            {fiveAngles.map((ang, idx) => (
              <group key={idx} rotation={[ang, 0, 0]}>
                <mesh
                  geometry={spokeWide}
                  position={[spokeX, 0.04, 0]}
                  castShadow>
                  <meshStandardMaterial
                    color={wheelColor}
                    metalness={0.86}
                    roughness={0.22}
                    envMap={envMap}
                    envMapIntensity={0.95}
                  />
                </mesh>
              </group>
            ))}
            <mesh
              position={[outSign * (width * 0.42), 0, 0]}
              rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[radius * 0.58, 0.02, 12, 32]} />
              <meshStandardMaterial
                color="#e2e8f0"
                metalness={0.94}
                roughness={0.12}
                envMap={envMap}
                envMapIntensity={1.0}
              />
            </mesh>
          </>
        )}

        {/* Recessed Hub, 5 Lug Bolts & Center Cap */}
        <mesh
          position={[spokeX + outSign * 0.008, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.072, 0.084, 0.046, 20]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
        </mesh>
        {fiveAngles.map((ang, idx) => (
          <mesh
            key={idx}
            position={[
              spokeX + outSign * 0.028,
              Math.cos(ang) * 0.052,
              Math.sin(ang) * 0.052,
            ]}
            rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.009, 0.009, 0.018, 6]} />
            <meshStandardMaterial color="#d8e0ea" metalness={0.92} roughness={0.18} />
          </mesh>
        ))}
        <mesh
          position={[spokeX + outSign * 0.036, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.034, 0.034, 0.012, 18]} />
          <meshStandardMaterial color="#991b1b" metalness={0.65} roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
});
