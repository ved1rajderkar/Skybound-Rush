import React, {useEffect, useRef} from 'react';
import {WORLD_THEMES} from '../constants';
import {LevelDefinition} from '../types';

/**
 * Real-time rotating 3D perspective miniature track renderer.
 * Projects the level's actual 3D segments, checkpoints, obstacles, and finish gate
 * onto a high-DPI 2D canvas without allocating an extra WebGL context.
 */
export const TrackPreview3D = React.memo(function TrackPreview3D({
  level,
}: {
  level: LevelDefinition;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = WORLD_THEMES[level.worldId] ?? WORLD_THEMES[1];
    // Compute bounding center & extent of the track
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const s of level.segments) {
      const [x, y, z] = s.position;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) * 0.5 || 0;
    const cy = (minY + maxY) * 0.5 || 0;
    const cz = (minZ + maxZ) * 0.5 || 0;
    const span = Math.max(40, maxX - minX, maxZ - minZ, (maxY - minY) * 1.6);

    let rafId = 0;
    let angle = 0.65;

    const renderFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 320;
      const cssH = canvas.clientHeight || 190;
      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background atmospheric gradient matching World Theme
      const bg = ctx.createLinearGradient(0, 0, 0, cssH);
      bg.addColorStop(0, '#090d14');
      bg.addColorStop(0.55, '#0f172a');
      bg.addColorStop(1, theme.skyTop);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      // Subtle horizon glow
      ctx.fillStyle = `${theme.accentColor}22`;
      ctx.fillRect(0, cssH * 0.72, cssW, cssH * 0.28);

      angle += 0.0065;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const pitch = 0.52;
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const camDist = span * 1.48;
      const focal = Math.min(cssW, cssH) * 1.15;

      const project = (wx: number, wy: number, wz: number) => {
        const dx = wx - cx;
        const dy = wy - cy;
        const dz = wz - cz;
        const rx = dx * cosA - dz * sinA;
        const rz0 = dx * sinA + dz * cosA;
        const ry = dy * cosP - rz0 * sinP;
        const rz = dy * sinP + rz0 * cosP + camDist;
        const zSafe = Math.max(8, rz);
        const scale = focal / zSafe;
        return {
          x: cssW * 0.5 + rx * scale,
          y: cssH * 0.52 - ry * scale,
          depth: zSafe,
          scale,
        };
      };

      // Collect depth-sorted draw primitives
      const items: Array<{
        depth: number;
        x: number;
        y: number;
        scale: number;
        kind: 'seg' | 'cp' | 'obs' | 'fin' | 'start';
        style?: string;
        width?: number;
        length?: number;
      }> = [];

      for (const s of level.segments) {
        const p = project(s.position[0], s.position[1], s.position[2]);
        items.push({
          depth: p.depth,
          x: p.x,
          y: p.y,
          scale: p.scale,
          kind: 'seg',
          style: s.isBoost ? 'boost' : s.style,
          width: s.width,
          length: s.length,
        });
      }

      for (const cp of level.checkpoints) {
        const p = project(cp.position[0], cp.position[1] + 2, cp.position[2]);
        items.push({depth: p.depth - 0.5, x: p.x, y: p.y, scale: p.scale, kind: 'cp'});
      }

      for (const ob of level.obstacles) {
        const p = project(ob.position[0], ob.position[1] + 1, ob.position[2]);
        items.push({depth: p.depth - 0.6, x: p.x, y: p.y, scale: p.scale, kind: 'obs'});
      }

      const sp = project(level.spawnPosition[0], level.spawnPosition[1] + 1, level.spawnPosition[2]);
      items.push({depth: sp.depth - 1, x: sp.x, y: sp.y, scale: sp.scale, kind: 'start'});

      if (!level.isFreeDrive) {
        const fp = project(level.finishPosition[0], level.finishPosition[1] + 2, level.finishPosition[2]);
        items.push({depth: fp.depth - 1, x: fp.x, y: fp.y, scale: fp.scale, kind: 'fin'});
      }

      items.sort((a, b) => b.depth - a.depth);

      // Connect consecutive segments with a continuous spine first for clarity
      ctx.beginPath();
      let started = false;
      for (const s of level.segments) {
        const p = project(s.position[0], s.position[1], s.position[2]);
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();

      for (const it of items) {
        if (it.kind === 'seg') {
          const r = Math.max(2.2, ((it.width ?? 9) * 0.42) * it.scale);
          ctx.beginPath();
          ctx.arc(it.x, it.y, r, 0, Math.PI * 2);
          if (it.style === 'boost') {
            ctx.fillStyle = '#22d3ee';
          } else if (it.style === 'moving') {
            ctx.fillStyle = '#facc15';
          } else if (it.style === 'loop') {
            ctx.fillStyle = '#a855f7';
          } else if (it.style === 'uneven') {
            ctx.fillStyle = '#fb923c';
          } else if (it.style === 'bridge') {
            ctx.fillStyle = '#64748b';
          } else {
            ctx.fillStyle = '#cbd5e1';
          }
          ctx.fill();
        } else if (it.kind === 'cp') {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(it.x - 3, it.y - 5, 6, 8);
        } else if (it.kind === 'obs') {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(it.x, it.y, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.kind === 'start') {
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(it.x, it.y, 5, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.kind === 'fin') {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(it.x - 5, it.y - 9, 10, 10);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(it.x - 3, it.y - 7, 3, 3);
          ctx.fillRect(it.x, it.y - 4, 3, 3);
        }
      }

      // Legend Overlay
      ctx.fillStyle = 'rgba(9, 13, 20, 0.72)';
      ctx.fillRect(8, cssH - 24, cssW - 16, 18);
      ctx.font = '600 9px Inter, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(
        `LEN ${Math.round(level.totalLength)}m · CP ${level.checkpoints.length} · OBS ${level.obstacles.length}`,
        14,
        cssH - 12,
      );

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [level]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-44 md:h-48 block border border-slate-700/80 bg-slate-950"
    />
  );
});
