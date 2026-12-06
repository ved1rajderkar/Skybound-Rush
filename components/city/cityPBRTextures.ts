import {useMemo} from 'react';
import * as THREE from 'three';
import {createSeededRandom} from '../../utils';

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  isLinear = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (!isLinear) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

export interface CityPBRTextureSet {
  // Architectural Curtain-Wall Glass Tower PBR
  glassAlbedo: THREE.CanvasTexture;
  glassRough: THREE.CanvasTexture;
  glassBump: THREE.CanvasTexture;
  glassEmissive: THREE.CanvasTexture;

  // Architectural Concrete & Limestone Tower PBR
  concreteAlbedo: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  concreteEmissive: THREE.CanvasTexture;

  // Classic Brick & Terracotta Commercial PBR
  brickAlbedo: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  brickEmissive: THREE.CanvasTexture;

  // Industrial Corrugated & Ribbed Infrastructure PBR
  industrialAlbedo: THREE.CanvasTexture;
  industrialBump: THREE.CanvasTexture;
  ribbedConcreteAlbedo: THREE.CanvasTexture;
  ribbedConcreteBump: THREE.CanvasTexture;

  // Roadway, Realistic Wet Puddle Roughness, Crosswalk & Wet Sidewalk PBR (zero fake rainbow emissives!)
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadPuddleRough: THREE.CanvasTexture;
  roadDryRough: THREE.CanvasTexture;
  crosswalkAlbedo: THREE.CanvasTexture;
  crosswalkPuddleRough: THREE.CanvasTexture;
  sidewalkAlbedo: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  sidewalkDryRough: THREE.CanvasTexture;
  sidewalkPuddleRough: THREE.CanvasTexture;
  shutterAlbedo: THREE.CanvasTexture;

  // Transit Bus LED, Taxi Sign, Storefronts, Atmosphere & Foliage
  busDestTex: THREE.CanvasTexture;
  taxiSignTex: THREE.CanvasTexture;
  storefrontDisplayTex: THREE.CanvasTexture;
  neonSignTextures: THREE.CanvasTexture[];
  highwaySignTex: THREE.CanvasTexture;
  billboardTex: THREE.CanvasTexture;
  lampPoolTex: THREE.CanvasTexture;
  tailPoolTex: THREE.CanvasTexture;
  cloudTex: THREE.CanvasTexture;
  leafClusterTex: THREE.CanvasTexture;
  palmFrondTex: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  rippleTex: THREE.CanvasTexture;
}

function buildCityPBRTextures(): CityPBRTextureSet {
  // ==========================================================================
  // 1. CURTAIN-WALL GLASS SKYSCRAPER (Recessed Glazing, Interior Blinds & 30% Organic Lit Rooms)
  // ==========================================================================
  const glassSeed = 711;
  const drawCurtainWall = (mode: 'albedo' | 'rough' | 'bump' | 'emissive') =>
    makeCanvasTex(
      512,
      512,
      (ctx, w, h) => {
        const cols = 8;
        const rows = 16;
        const cw = w / cols;
        const rh = h / rows;
        const rng = createSeededRandom(glassSeed);

        if (mode === 'albedo') {
          ctx.fillStyle = '#141c27';
          ctx.fillRect(0, 0, w, h);
        } else if (mode === 'rough') {
          ctx.fillStyle = '#787878'; // Anodized aluminum mullions
          ctx.fillRect(0, 0, w, h);
        } else if (mode === 'bump') {
          ctx.fillStyle = '#e8e8e8'; // Raised exterior aluminum mullions & spandrels
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
        }

        for (let r = 0; r < rows; r++) {
          const isMech = r === 7 || r === 15;
          const floorActive = !isMech && rng() > 0.35;
          for (let c = 0; c < cols; c++) {
            const x = c * cw;
            const y = r * rh;
            const litRoll = rng();
            const isLit = floorActive && litRoll > 0.56; // ~30% organic illumination
            const blindDrop = rng() > 0.45 ? 0.15 + rng() * 0.42 : 0;
            const tempRoll = rng();

            if (isMech) {
              if (mode === 'albedo') {
                ctx.fillStyle = '#1b2430';
                ctx.fillRect(x + 3, y + 2, cw - 6, rh - 4);
                ctx.fillStyle = '#0e141c';
                for (let ly = y + 5; ly < y + rh - 4; ly += 4) {
                  ctx.fillRect(x + 5, ly, cw - 10, 2);
                }
              } else if (mode === 'rough') {
                ctx.fillStyle = '#a8a8a8';
                ctx.fillRect(x + 3, y + 2, cw - 6, rh - 4);
              } else if (mode === 'bump') {
                ctx.fillStyle = '#555555';
                ctx.fillRect(x + 3, y + 2, cw - 6, rh - 4);
              }
              continue;
            }

            const px = x + 5;
            const py = y + 4;
            const pw = cw - 10;
            const ph = rh - 8;

            if (mode === 'albedo') {
              // Deep architectural glazing gradient with interior floor/ceiling shadow depth
              const g = ctx.createLinearGradient(px, py, px, py + ph);
              if (isLit) {
                g.addColorStop(0, '#4f6d88');
                g.addColorStop(0.32, '#2d455c');
                g.addColorStop(1, '#1a2a3b');
              } else {
                g.addColorStop(0, '#2a3f54');
                g.addColorStop(0.5, '#172534');
                g.addColorStop(1, '#0e1722');
              }
              ctx.fillStyle = g;
              ctx.fillRect(px, py, pw, ph);

              // Subtle interior vertical office partition shadow
              if (rng() > 0.4) {
                ctx.fillStyle = 'rgba(8, 12, 18, 0.45)';
                ctx.fillRect(px + pw * (0.3 + rng() * 0.4), py, 3, ph);
              }
              // Recessed venetian blind / ceiling drop
              if (blindDrop > 0) {
                ctx.fillStyle = 'rgba(180, 195, 210, 0.22)';
                ctx.fillRect(px + 1, py + 1, pw - 2, ph * blindDrop);
              }
              // Dark structural aluminum spandrel band & crisp sill highlight
              ctx.fillStyle = '#0c121a';
              ctx.fillRect(x, y + rh - 4, cw, 4);
              ctx.fillStyle = '#334155';
              ctx.fillRect(px, py + ph - 1, pw, 1);
            } else if (mode === 'rough') {
              // Low roughness (mirror-like reflective glass) inside pane vs rougher mullions
              ctx.fillStyle = '#181818';
              ctx.fillRect(px, py, pw, ph);
            } else if (mode === 'bump') {
              // Deep recessed glass surface vs proud mullions
              ctx.fillStyle = '#303030';
              ctx.fillRect(px, py, pw, ph);
            } else if (mode === 'emissive' && isLit) {
              // Realistic organic interior ceiling strip + soft room glow (NOT flat cream blocks!)
              const warm = tempRoll > 0.38;
              const colTop = warm ? 'rgba(255, 224, 168, 0.92)' : 'rgba(196, 232, 255, 0.85)';
              const colBot = warm ? 'rgba(185, 130, 72, 0.28)' : 'rgba(100, 165, 210, 0.25)';
              const eg = ctx.createLinearGradient(px, py, px, py + ph);
              eg.addColorStop(0, colTop);
              eg.addColorStop(0.35, colTop);
              eg.addColorStop(1, colBot);
              ctx.fillStyle = eg;
              ctx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
              // Dark silhouette of interior desk/mullion divider so room has depth
              ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
              ctx.fillRect(px, py + ph * 0.72, pw, ph * 0.28);
              if (blindDrop > 0) {
                ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
                ctx.fillRect(px, py, pw, ph * blindDrop * 0.85);
              }
            }
          }
        }
      },
      1,
      1,
      mode === 'rough' || mode === 'bump',
    );

  // ==========================================================================
  // 2. ARCHITECTURAL LIMESTONE & BRUTALIST CONCRETE TOWER PBR
  // ==========================================================================
  const concSeed = 919;
  const drawConcreteTower = (mode: 'albedo' | 'bump' | 'rough' | 'emissive') =>
    makeCanvasTex(
      512,
      512,
      (ctx, w, h) => {
        const rng = createSeededRandom(concSeed);
        const cols = 6;
        const rows = 12;
        const cw = w / cols;
        const rh = h / rows;

        if (mode === 'albedo') {
          ctx.fillStyle = '#a49e94';
          ctx.fillRect(0, 0, w, h);
          // Gritty architectural concrete/limestone mineral grain
          for (let i = 0; i < 12000; i++) {
            const v = 132 + Math.floor(rng() * 50);
            ctx.fillStyle = `rgba(${v},${v - 3},${v - 7},0.38)`;
            ctx.fillRect(rng() * w, rng() * h, 2, 2);
          }
          // Subtle vertical rain-runoff grime streaks & corner AO darkening
          for (let s = 0; s < 28; s++) {
            const sx = rng() * w;
            const sy = rng() * h * 0.65;
            const sg = ctx.createLinearGradient(sx, sy, sx, sy + 75);
            sg.addColorStop(0, 'rgba(28, 28, 30, 0.28)');
            sg.addColorStop(1, 'rgba(28, 28, 30, 0)');
            ctx.fillStyle = sg;
            ctx.fillRect(sx, sy, 3 + rng() * 6, 75);
          }
          const cornerLeft = ctx.createLinearGradient(0, 0, 28, 0);
          cornerLeft.addColorStop(0, 'rgba(18, 20, 24, 0.34)');
          cornerLeft.addColorStop(1, 'rgba(18, 20, 24, 0)');
          ctx.fillStyle = cornerLeft;
          ctx.fillRect(0, 0, 28, h);
          const cornerRight = ctx.createLinearGradient(w - 28, 0, w, 0);
          cornerRight.addColorStop(0, 'rgba(18, 20, 24, 0)');
          cornerRight.addColorStop(1, 'rgba(18, 20, 24, 0.34)');
          ctx.fillStyle = cornerRight;
          ctx.fillRect(w - 28, 0, 28, h);

          // Stone panel joints & concrete form tie-rod holes
          ctx.strokeStyle = 'rgba(48, 46, 42, 0.34)';
          ctx.lineWidth = 1.5;
          for (let y = 0; y < h; y += rh * 0.5) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }
        } else if (mode === 'bump') {
          ctx.fillStyle = '#dcdcdc';
          ctx.fillRect(0, 0, w, h);
        } else if (mode === 'rough') {
          ctx.fillStyle = '#d0d0d0'; // Matte stone
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
        }

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x = c * cw;
            const y = r * rh;
            const wx = x + 13;
            const wy = y + 7;
            const ww = cw - 26;
            const wh = rh - 15;
            const isLit = rng() > 0.64; // ~36% organic lit windows

            if (mode === 'albedo') {
              // Deep cast-shadow reveal around recessed window
              ctx.fillStyle = '#3c3a37';
              ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
              // Anodized dark aluminum frame
              ctx.fillStyle = '#1e252f';
              ctx.fillRect(wx, wy, ww, wh);
              // Tinted reflective interior glass pane
              const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
              wg.addColorStop(0, '#2a3d52');
              wg.addColorStop(1, '#121b26');
              ctx.fillStyle = wg;
              ctx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
              // Center mullion
              ctx.fillStyle = '#1e252f';
              ctx.fillRect(wx + ww * 0.5 - 1, wy + 2, 2, wh - 4);
              // Projecting limestone sill + realistic rain-drip grime beneath sill corners
              ctx.fillStyle = '#cfc8bc';
              ctx.fillRect(wx - 4, wy + wh + 1, ww + 8, 4);
              ctx.fillStyle = 'rgba(24, 24, 26, 0.28)';
              ctx.fillRect(wx - 3, wy + wh + 5, 5, 10);
              ctx.fillRect(wx + ww - 2, wy + wh + 5, 5, 10);
            } else if (mode === 'bump') {
              ctx.fillStyle = '#202020'; // Deep physical recess
              ctx.fillRect(wx, wy, ww, wh);
              ctx.fillStyle = '#ffffff'; // Proud sill ledge
              ctx.fillRect(wx - 4, wy + wh + 1, ww + 8, 4);
            } else if (mode === 'rough') {
              ctx.fillStyle = '#181818'; // Reflective glass inside matte stone
              ctx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
            } else if (mode === 'emissive' && isLit) {
              const warm = rng() > 0.25;
              const eg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
              eg.addColorStop(0, warm ? 'rgba(255, 220, 160, 0.85)' : 'rgba(205, 234, 255, 0.8)');
              eg.addColorStop(1, warm ? 'rgba(170, 118, 60, 0.22)' : 'rgba(95, 150, 195, 0.22)');
              ctx.fillStyle = eg;
              ctx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
              ctx.fillStyle = '#000000';
              ctx.fillRect(wx + ww * 0.5 - 1, wy + 2, 2, wh - 4);
            }
          }
        }
      },
      1,
      1,
      mode === 'bump' || mode === 'rough',
    );

  // ==========================================================================
  // 3. CLASSIC BRICK & TERRACOTTA MID-RISE COMMERCIAL PBR
  // ==========================================================================
  const brickSeed = 407;
  const drawBrickFacade = (mode: 'albedo' | 'bump' | 'emissive') =>
    makeCanvasTex(
      512,
      512,
      (ctx, w, h) => {
        const rng = createSeededRandom(brickSeed);
        if (mode === 'albedo') {
          // Weathered mortar base
          ctx.fillStyle = '#746d64';
          ctx.fillRect(0, 0, w, h);
          // Gritty running-bond varied muted terracotta/aged brick courses
          const bw = 24;
          const bh = 10;
          for (let row = 0; row < h / bh; row++) {
            const offset = (row % 2) * (bw * 0.5);
            for (let col = -1; col < w / bw + 1; col++) {
              const soot = rng() > 0.72 ? -18 : 0;
              const rCol = Math.max(45, 118 + Math.floor(rng() * 32) + soot);
              const gCol = Math.max(32, 64 + Math.floor(rng() * 22) + soot);
              const bCol = Math.max(28, 52 + Math.floor(rng() * 16) + soot);
              ctx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
              ctx.fillRect(col * bw + offset + 1, row * bh + 1, bw - 2, bh - 2);
            }
          }
          // Subtle upper-cornice soot & corner ambient occlusion grime
          const topGrime = ctx.createLinearGradient(0, 0, 0, 36);
          topGrime.addColorStop(0, 'rgba(18, 16, 15, 0.42)');
          topGrime.addColorStop(1, 'rgba(18, 16, 15, 0)');
          ctx.fillStyle = topGrime;
          ctx.fillRect(0, 0, w, 36);
        } else if (mode === 'bump') {
          ctx.fillStyle = '#606060';
          ctx.fillRect(0, 0, w, h);
          const bw = 24;
          const bh = 10;
          ctx.fillStyle = '#d8d8d8';
          for (let row = 0; row < h / bh; row++) {
            const offset = (row % 2) * (bw * 0.5);
            for (let col = -1; col < w / bw + 1; col++) {
              ctx.fillRect(col * bw + offset + 1, row * bh + 1, bw - 2, bh - 2);
            }
          }
        } else {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
        }

        // Recessed framed arched/lintel windows with limestone headers & sills
        const cols = 4;
        const rows = 5;
        const cw = w / cols;
        const rh = h / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const wx = c * cw + 24;
            const wy = r * rh + 18;
            const ww = cw - 48;
            const wh = rh - 36;
            const isLit = rng() > 0.6;

            if (mode === 'albedo') {
              // Limestone lintel & sill
              ctx.fillStyle = '#d4cabd';
              ctx.fillRect(wx - 6, wy - 8, ww + 12, 8);
              ctx.fillRect(wx - 6, wy + wh, ww + 12, 7);
              // Dark recessed reveal + sash frame
              ctx.fillStyle = '#181e27';
              ctx.fillRect(wx, wy, ww, wh);
              ctx.fillStyle = '#243447';
              ctx.fillRect(wx + 5, wy + 5, ww - 10, wh - 10);
              // Classic double-hung sash cross bars
              ctx.fillStyle = '#cbd5e1';
              ctx.fillRect(wx + 4, wy + wh * 0.5 - 1, ww - 8, 3);
              ctx.fillRect(wx + ww * 0.5 - 1, wy + 4, 2, wh - 8);
            } else if (mode === 'bump') {
              ctx.fillStyle = '#1a1a1a';
              ctx.fillRect(wx, wy, ww, wh);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(wx - 6, wy - 8, ww + 12, 8);
              ctx.fillRect(wx - 6, wy + wh, ww + 12, 7);
            } else if (mode === 'emissive' && isLit) {
              const eg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
              eg.addColorStop(0, 'rgba(255, 214, 146, 0.85)');
              eg.addColorStop(1, 'rgba(180, 118, 58, 0.25)');
              ctx.fillStyle = eg;
              ctx.fillRect(wx + 5, wy + 5, ww - 10, wh - 10);
              ctx.fillStyle = '#000000';
              ctx.fillRect(wx + 4, wy + wh * 0.5 - 1, ww - 8, 3);
            }
          }
        }
      },
      1,
      1,
      mode === 'bump',
    );

  // ==========================================================================
  // 4. INDUSTRIAL CORRUGATED STEEL & RIBBED CONCRETE INFRASTRUCTURE PBR
  // ==========================================================================
  const industrialAlbedo = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) {
      ctx.fillStyle = x % 24 === 0 ? '#364152' : '#56667a';
      ctx.fillRect(x, 0, 6, h);
    }
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, h - 22, w, 7);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 34, 208, 24);
  });

  const industrialBump = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      for (let x = 0; x < w; x += 12) {
        ctx.fillStyle = x % 24 === 0 ? '#404040' : '#e0e0e0';
        ctx.fillRect(x, 0, 6, h);
      }
    },
    1,
    1,
    true,
  );

  const ribbedConcreteAlbedo = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#626c7a';
      ctx.fillRect(0, 0, w, h);
      const rng = createSeededRandom(303);
      for (let i = 0; i < 4500; i++) {
        const v = 78 + Math.floor(rng() * 38);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.4)`;
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      // Architectural vertical concrete ribs & expansion seams
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = 'rgba(20,25,34,0.34)';
        ctx.fillRect(x, 0, 4, h);
        ctx.fillStyle = 'rgba(205,215,228,0.16)';
        ctx.fillRect(x + 4, 0, 2, h);
      }
      // Horizontal pour joint & water staining at base
      ctx.fillStyle = 'rgba(18,22,28,0.45)';
      ctx.fillRect(0, h * 0.5, w, 3);
      const stain = ctx.createLinearGradient(0, h * 0.72, 0, h);
      stain.addColorStop(0, 'rgba(15,18,24,0)');
      stain.addColorStop(1, 'rgba(15,18,24,0.48)');
      ctx.fillStyle = stain;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    },
    4,
    1,
  );

  const ribbedConcreteBump = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = '#383838';
        ctx.fillRect(x, 0, 5, h);
      }
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, h * 0.5, w, 3);
    },
    4,
    1,
    true,
  );

  // ==========================================================================
  // 5. MULTI-LAYERED ASPHALT, VARIABLE PUDDLE ROUGHNESS, CROSSWALKS & SIDEWALKS
  // ==========================================================================
  const roadAlbedo = makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#22262e';
      ctx.fillRect(0, 0, w, h);

      const rng = createSeededRandom(1402);
      // High-density asphalt mineral micro-grain
      for (let i = 0; i < 32000; i++) {
        const v = 22 + Math.floor(rng() * 34);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
        ctx.fillRect(rng() * w, rng() * h, 1.8, 1.8);
      }

      // Subtle darker rubber tire-wear bands centered in all 4 lanes (0.14, 0.37, 0.63, 0.86)
      const laneCenters = [w * 0.14, w * 0.37, w * 0.63, w * 0.86];
      for (const lc of laneCenters) {
        const g = ctx.createLinearGradient(lc - 28, 0, lc + 28, 0);
        g.addColorStop(0, 'rgba(10,12,16,0)');
        g.addColorStop(0.5, 'rgba(9,11,15,0.38)');
        g.addColorStop(1, 'rgba(10,12,16,0)');
        ctx.fillStyle = g;
        ctx.fillRect(lc - 28, 0, 56, h);
      }

      // Organic bitumen tar-sealed cracks
      ctx.strokeStyle = 'rgba(8, 10, 14, 0.78)';
      ctx.lineWidth = 2.4;
      for (let s = 0; s < 6; s++) {
        const sy = 34 + s * 84;
        ctx.beginPath();
        ctx.moveTo(22, sy);
        for (let sx = 46; sx < w - 22; sx += 34) {
          ctx.lineTo(sx, sy + (rng() - 0.5) * 16);
        }
        ctx.stroke();
      }

      // Concrete curb drainage gutters + storm grates along edges
      ctx.fillStyle = '#3a414d';
      ctx.fillRect(0, 0, 16, h);
      ctx.fillRect(w - 16, 0, 16, h);
      for (let gy = 48; gy < h; gy += 224) {
        for (const gx of [2, w - 14]) {
          ctx.fillStyle = '#0e1218';
          ctx.fillRect(gx, gy, 12, 24);
          ctx.fillStyle = '#525f70';
          for (let bar = 2; bar < 22; bar += 4) {
            ctx.fillRect(gx + 1, gy + bar, 10, 1.5);
          }
        }
      }

      // Slightly weathered thermoplastic shoulder lines
      ctx.fillStyle = 'rgba(222, 228, 236, 0.9)';
      ctx.fillRect(19, 0, 7, h);
      ctx.fillRect(w - 26, 0, 7, h);

      // Crisp double-yellow center boulevard line
      ctx.fillStyle = '#dda010';
      ctx.fillRect(w / 2 - 8, 0, 5, h);
      ctx.fillRect(w / 2 + 3, 0, 5, h);

      // Dashed white lane dividers at 25% and 75% (so inner/outer lanes are centered at 37.5% and 62.5%!)
      ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
      for (let y = 16; y < h; y += 96) {
        ctx.fillRect(w * 0.25 - 3, y, 6, 44);
        ctx.fillRect(w * 0.75 - 3, y, 6, 44);
      }

      // Crisp weathered thermoplastic directional lane arrows inside each lane
      const drawLaneArrow = (cx: number, cy: number, dirY: 1 | -1, hasTurn: 'left' | 'right' | 'none') => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, dirY);
        ctx.fillStyle = 'rgba(222, 230, 240, 0.78)';
        // Main shaft
        ctx.fillRect(-5, -18, 10, 44);
        // Arrowhead
        ctx.beginPath();
        ctx.moveTo(0, -36);
        ctx.lineTo(-15, -14);
        ctx.lineTo(15, -14);
        ctx.closePath();
        ctx.fill();
        if (hasTurn !== 'none') {
          const sx = hasTurn === 'right' ? 1 : -1;
          ctx.fillRect(sx > 0 ? 2 : -18, -2, 16, 8);
          ctx.beginPath();
          ctx.moveTo(sx * 24, 2);
          ctx.lineTo(sx * 12, -8);
          ctx.lineTo(sx * 12, 12);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      };
      // Right-hand northbound lanes (pointing -Y on texture) & left-hand southbound lanes (+Y)
      drawLaneArrow(w * 0.63, h * 0.3, 1, 'none');
      drawLaneArrow(w * 0.86, h * 0.3, 1, 'right');
      drawLaneArrow(w * 0.37, h * 0.72, -1, 'none');
      drawLaneArrow(w * 0.14, h * 0.72, -1, 'left');
    },
    1,
    18,
  );

  const roadBump = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(1409);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 12000; i++) {
        const v = 90 + Math.floor(rng() * 80);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
      }
      // Subtle recessed tar seams
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 2;
      for (let s = 0; s < 4; s++) {
        ctx.beginPath();
        ctx.moveTo(10, 32 + s * 64);
        ctx.lineTo(w - 10, 36 + s * 64);
        ctx.stroke();
      }
    },
    1,
    18,
    true,
  );

  // Pure Physical Wet Asphalt Roughness Map (organic low-roughness puddles along ruts & gutters, zero fake color paint!)
  const roadPuddleRough = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(5519);
      ctx.fillStyle = '#b6b6b6'; // Damp grainy asphalt outside standing puddles
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8500; i++) {
        const v = 140 + Math.floor(rng() * 72);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      // Subtle continuous damp wheel-rut sheen
      for (const lx of [w * 0.14, w * 0.37, w * 0.63, w * 0.86]) {
        const rg = ctx.createLinearGradient(lx - 22, 0, lx + 22, 0);
        rg.addColorStop(0, 'rgba(180,180,180,0)');
        rg.addColorStop(0.5, 'rgba(54,54,54,0.65)');
        rg.addColorStop(1, 'rgba(180,180,180,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(lx - 22, 0, 44, h);
      }
      // Irregular standing water puddles (dark = smooth mirror-like PBR reflection of real lights & sky)
      for (let p = 0; p < 16; p++) {
        const px =
          p % 3 === 0
            ? p % 2 === 0
              ? 18 + rng() * 26
              : w - 44 + rng() * 26
            : 38 + rng() * (w - 76);
        const py = rng() * h;
        const rx = 18 + rng() * 34;
        const ry = 28 + rng() * 58;
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
        g.addColorStop(0.0, 'rgba(16, 16, 16, 0.96)');
        g.addColorStop(0.58, 'rgba(34, 34, 34, 0.88)');
        g.addColorStop(0.85, 'rgba(110, 110, 110, 0.45)');
        g.addColorStop(1.0, 'rgba(182, 182, 182, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    1,
    12,
    true,
  );

  const roadDryRough = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(6123);
      ctx.fillStyle = '#dcdcdc';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const v = 185 + Math.floor(rng() * 62);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      // Polished tire tracks slightly smoother than shoulder aggregate
      ctx.fillStyle = 'rgba(145,145,145,0.42)';
      ctx.fillRect(w * 0.09, 0, w * 0.1, h);
      ctx.fillRect(w * 0.32, 0, w * 0.1, h);
      ctx.fillRect(w * 0.58, 0, w * 0.1, h);
      ctx.fillRect(w * 0.81, 0, w * 0.1, h);
    },
    1,
    18,
    true,
  );

  // Intersection Crosswalk + Bold Stop Bars + Tactile Yellow Curb Ramps + Storm Grates
  const crosswalkAlbedo = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e232c';
    ctx.fillRect(0, 0, w, h);
    const rng = createSeededRandom(709);
    for (let i = 0; i < 5500; i++) {
      const v = 22 + Math.floor(rng() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      ctx.fillRect(rng() * w, rng() * h, 2, 2);
    }
    // Crisp high-visibility white zebra crosswalk bars
    ctx.fillStyle = 'rgba(236, 242, 248, 0.94)';
    for (let i = 28; i < w - 28; i += 21) {
      ctx.fillRect(i, 12, 11, 28);
      ctx.fillRect(i, h - 40, 11, 28);
      ctx.fillRect(12, i, 28, 11);
      ctx.fillRect(w - 40, i, 28, 11);
    }
    // Bold white vehicle stop bars before crosswalks
    ctx.fillStyle = 'rgba(232, 238, 246, 0.9)';
    ctx.fillRect(28, 4, w * 0.5 - 32, 5);
    ctx.fillRect(w * 0.5 + 4, h - 9, w * 0.5 - 32, 5);
    ctx.fillRect(4, h * 0.5 + 4, 5, h * 0.5 - 32);
    ctx.fillRect(w - 9, 28, 5, h * 0.5 - 32);

    // Tactile yellow pedestrian ADA warning pads at all 4 corners
    const corners = [
      [2, 2],
      [w - 22, 2],
      [2, h - 22],
      [w - 22, h - 22],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(cx, cy, 20, 20);
      ctx.fillStyle = '#a16207';
      for (let dx = 3; dx < 18; dx += 4) {
        for (let dy = 3; dy < 18; dy += 4) {
          ctx.fillRect(cx + dx, cy + dy, 2, 2);
        }
      }
    }
  });

  // Intersection Puddle Roughness Map (puddles pooling in intersection center & corners)
  const crosswalkPuddleRough = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#cccccc';
      ctx.fillRect(0, 0, w, h);
      const rng = createSeededRandom(908);
      for (let i = 0; i < 4500; i++) {
        const v = 165 + Math.floor(rng() * 75);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      const spots = [
        [82, 92, 42, 34],
        [176, 162, 48, 38],
        [128, 128, 52, 44],
        [58, 198, 32, 24],
        [196, 62, 34, 28],
      ];
      for (const [sx, sy, rx, ry] of spots) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
        g.addColorStop(0, 'rgba(10,10,10,0.98)');
        g.addColorStop(0.65, 'rgba(22,22,22,0.9)');
        g.addColorStop(1, 'rgba(200,200,200,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    1,
    1,
    true,
  );

  // Gritty Concrete Sidewalk Slabs with Expansion Seams, Joint Grime & Foot-Traffic Wear
  const sidewalkAlbedo = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b939e';
      ctx.fillRect(0, 0, w, h);
      const rng = createSeededRandom(91);
      const step = 64;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const tint = 132 + Math.floor((rng() - 0.5) * 20);
          ctx.fillStyle = `rgb(${tint},${tint + 2},${tint + 5})`;
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
          // Subtle grime/scuff patches inside slabs
          if (rng() > 0.45) {
            const gx = x + 14 + rng() * 34;
            const gy = y + 14 + rng() * 34;
            const gg = ctx.createRadialGradient(gx, gy, 2, gx, gy, 18);
            gg.addColorStop(0, 'rgba(38, 42, 48, 0.24)');
            gg.addColorStop(1, 'rgba(38, 42, 48, 0)');
            ctx.fillStyle = gg;
            ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          }
        }
      }
      // Fine concrete aggregate speckle
      for (let i = 0; i < 6200; i++) {
        const v = 104 + Math.floor(rng() * 52);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.42)`;
        ctx.fillRect(rng() * w, rng() * h, 1.6, 1.6);
      }
      // Dark weathered concrete expansion joints + hairline slab cracks
      ctx.strokeStyle = '#48515e';
      ctx.lineWidth = 2.2;
      for (let i = 0; i <= w; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(40, 44, 52, 0.52)';
      ctx.lineWidth = 1.2;
      for (let c = 0; c < 4; c++) {
        const cx = rng() * w;
        const cy = rng() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (rng() - 0.5) * 38, cy + (rng() - 0.5) * 38);
        ctx.stroke();
      }
    },
    14,
    14,
  );

  const sidewalkBump = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(92);
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4500; i++) {
        const v = 160 + Math.floor(rng() * 65);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
      }
      ctx.strokeStyle = '#282828';
      ctx.lineWidth = 2.5;
      for (let i = 0; i <= w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
    },
    14,
    14,
    true,
  );

  const sidewalkDryRough = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(95);
      ctx.fillStyle = '#dedede';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        const v = 195 + Math.floor(rng() * 52);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
    },
    14,
    14,
    true,
  );

  // Pure Physical Wet Footpath Roughness Map (dark damp concrete with natural water puddles, zero fake rainbow blobs!)
  const sidewalkPuddleRough = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(7741);
      ctx.fillStyle = '#b4b4b4'; // Damp concrete slabs
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6500; i++) {
        const v = 148 + Math.floor(rng() * 72);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
      // Subtle wet sheen inside expansion seams + irregular organic puddles
      ctx.strokeStyle = '#484848';
      ctx.lineWidth = 2.5;
      for (let i = 0; i <= w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      for (let p = 0; p < 12; p++) {
        const px = 24 + rng() * 208;
        const py = 24 + rng() * 208;
        const rx = 20 + rng() * 38;
        const ry = 18 + rng() * 34;
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
        g.addColorStop(0.0, 'rgba(18, 18, 18, 0.96)');
        g.addColorStop(0.58, 'rgba(38, 38, 38, 0.85)');
        g.addColorStop(0.85, 'rgba(115, 115, 115, 0.4)');
        g.addColorStop(1.0, 'rgba(180, 180, 180, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    4,
    4,
    true,
  );

  // City Transit Bus Amber Dot-Matrix LED Destination Sign Texture
  const busDestTex = makeCanvasTex(256, 48, (ctx, w, h) => {
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('42  DOWNTOWN EXP', w / 2, 33);
  });

  // Yellow Cab Roof "TAXI" Sign Texture
  const taxiSignTex = makeCanvasTex(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TAXI', w / 2, 34);
  });

  // Corrugated Metal Roll-Up Shop Security Shutter Texture
  const shutterAlbedo = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#3b424d';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? '#2b313b' : '#4a5361';
      ctx.fillRect(0, y, w, 4);
    }
    // Subtle urban weathering at bottom
    const g = ctx.createLinearGradient(0, h * 0.65, 0, h);
    g.addColorStop(0, 'rgba(18,20,24,0)');
    g.addColorStop(1, 'rgba(18,20,24,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  });

  // ==========================================================================
  // 6. ILLUMINATED STOREFRONTS, VIBRANT NEON SIGNS, CLOUDS, FOLIAGE & RIPPLES
  // ==========================================================================
  // Ground-floor illuminated shopfront interior display texture (warm boutique shelving, pendant lights & glass depth)
  const storefrontDisplayTex = makeCanvasTex(
    512,
    128,
    (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#2a2018');
      bg.addColorStop(0.45, '#3b2c20');
      bg.addColorStop(1, '#12151c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 4 distinct boutique bays with warm ceiling downlights, glowing display counters & window frames
      const bayColors = ['#fde68a', '#bae6fd', '#fed7aa', '#fbcfe8'];
      for (let b = 0; b < 4; b++) {
        const bx = b * 128;
        const glow = ctx.createRadialGradient(bx + 64, 22, 6, bx + 64, 52, 74);
        glow.addColorStop(0, bayColors[b]);
        glow.addColorStop(0.45, `${bayColors[b]}88`);
        glow.addColorStop(1, 'rgba(18, 22, 30, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(bx + 6, 4, 116, 118);

        // Warm lit display shelves & merchandise silhouettes
        ctx.fillStyle = 'rgba(255, 248, 230, 0.85)';
        ctx.fillRect(bx + 18, 12, 92, 5);
        ctx.fillStyle = 'rgba(20, 24, 34, 0.62)';
        ctx.fillRect(bx + 18, 86, 92, 34);
        ctx.fillRect(bx + 26, 56, 16, 30);
        ctx.fillRect(bx + 54, 48, 22, 38);
        ctx.fillRect(bx + 86, 58, 14, 28);

        // Dark anodized window bay pillar
        ctx.fillStyle = '#0d1118';
        ctx.fillRect(bx, 0, 7, h);
        ctx.fillRect(bx + 121, 0, 7, h);
      }
    },
    1,
    1,
  );

  // 4 Vibrant Illuminated Urban Neon / LED Storefront Signboard Textures
  const signSpecs = [
    {bg: '#08182b', border: '#22d3ee', text: 'AURELIA HOTEL', sub: 'SKY LOUNGE · BAR', col: '#67e8f9'},
    {bg: '#230916', border: '#f43f5e', text: 'SOLSTICE CLUB', sub: 'OPEN LATE · 24H', col: '#fda4af'},
    {bg: '#1f1606', border: '#facc15', text: 'METRO ESPRESSO', sub: 'BAKERY & BISTRO', col: '#fef08a'},
    {bg: '#160b29', border: '#e879f9', text: 'APEX GALLERY', sub: 'LUXURY DESIGN', col: '#f5d0fe'},
  ];
  const neonSignTextures = signSpecs.map((s) =>
    makeCanvasTex(256, 64, (ctx, w, h) => {
      ctx.fillStyle = s.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = s.border;
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = s.col;
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.text, w / 2, 33);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(s.sub, w / 2, 51);
    }),
  );

  const highwaySignTex = makeCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0b5c40';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('AURELIA BAY EXPWY  ·  DOWNTOWN', 26, 56);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('SOLSTICE TERRACE  |  WATERFRONT  ▼', 26, 98);
  });

  const billboardTex = makeCanvasTex(256, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0c2340');
    g.addColorStop(0.55, '#0e7490');
    g.addColorStop(1, '#ea580c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('AURELIA MOTORS', 14, 54);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('PRECISION ENGINEERED', 16, 88);
  });

  const lampPoolTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 224, 152, 0.72)');
    g.addColorStop(0.42, 'rgba(255, 194, 108, 0.28)');
    g.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  lampPoolTex.wrapS = THREE.ClampToEdgeWrapping;
  lampPoolTex.wrapT = THREE.ClampToEdgeWrapping;

  const tailPoolTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 48, 48, 0.85)');
    g.addColorStop(0.4, 'rgba(220, 38, 38, 0.34)');
    g.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  tailPoolTex.wrapS = THREE.ClampToEdgeWrapping;
  tailPoolTex.wrapT = THREE.ClampToEdgeWrapping;

  const cloudTex = makeCanvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const lobes = [
      [128, 134, 72, 0.35],
      [82, 140, 54, 0.25],
      [174, 142, 52, 0.28],
      [106, 98, 56, 0.85],
      [152, 102, 52, 0.82],
      [128, 86, 46, 0.96],
    ];
    for (const [lx, ly, r, topLit] of lobes) {
      const cVal = Math.round(192 + topLit * 63);
      const g = ctx.createRadialGradient(lx, ly - r * 0.14, r * 0.08, lx, ly, r);
      g.addColorStop(0, `rgba(${cVal},${cVal},${Math.min(255, cVal + 8)},0.54)`);
      g.addColorStop(0.55, `rgba(${cVal - 15},${cVal - 10},${cVal},0.22)`);
      g.addColorStop(1, 'rgba(220,235,250,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  cloudTex.wrapS = THREE.ClampToEdgeWrapping;
  cloudTex.wrapT = THREE.ClampToEdgeWrapping;

  // High-Density Botanical Multi-Leaf Bough Cluster (240 individual pointed leaves + fine twigs + sunlit translucency)
  const leafClusterTex = makeCanvasTex(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512);
    const rng = createSeededRandom(3311);

    // Subtle organic woody twigs radiating from center
    ctx.strokeStyle = 'rgba(72, 54, 38, 0.85)';
    ctx.lineWidth = 4;
    for (let t = 0; t < 9; t++) {
      const a = (t / 9) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      const len = 110 + rng() * 75;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.quadraticCurveTo(
        256 + Math.cos(a + 0.2) * len * 0.5,
        256 + Math.sin(a + 0.2) * len * 0.5,
        256 + Math.cos(a) * len,
        256 + Math.sin(a) * len,
      );
      ctx.stroke();
    }

    // 320 ragged, irregular natural foliage leaves (deep olive/forest core -> organic sunlit tips, zero bright cartoon lime)
    for (let i = 0; i < 320; i++) {
      const lobeIdx = i % 5;
      const lobeAng = (lobeIdx / 5) * Math.PI * 2 + 0.3;
      const lobeOffX = Math.cos(lobeAng) * 58;
      const lobeOffY = Math.sin(lobeAng) * 52;
      const ang = rng() * Math.PI * 2;
      const normDist = Math.pow(rng(), 0.68);
      const dist = normDist * 142;
      const cx = 256 + lobeOffX + Math.cos(ang) * dist;
      const cy = 256 + lobeOffY + Math.sin(ang) * dist;
      if (cx < 26 || cx > 486 || cy < 26 || cy > 486) continue;
      const rot = ang + (rng() - 0.5) * 1.6;
      const len = 10 + rng() * 19;
      const wid = 4.5 + rng() * 6.5;

      const topSun = 1 - cy / 512;
      const edgeSun = normDist * 0.42 + topSun * 0.58;
      const oliveShift = rng() * 20;
      const r = Math.round(26 + edgeSun * 48 + oliveShift);
      const g = Math.round(48 + edgeSun * 64 + oliveShift * 0.55);
      const b = Math.round(22 + edgeSun * 24);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = `rgba(${r},${g},${b},0.94)`;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(0, -wid, len, 0);
      ctx.quadraticCurveTo(0, wid, -len, 0);
      ctx.closePath();
      ctx.fill();

      // Subtle central leaf vein highlight on outer sunlit leaves
      if (edgeSun > 0.55 && i % 3 === 0) {
        ctx.strokeStyle = `rgba(${Math.min(255, r + 42)},${Math.min(255, g + 46)},${Math.min(255, b + 18)},0.45)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-len * 0.75, 0);
        ctx.lineTo(len * 0.75, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
  });
  leafClusterTex.wrapS = THREE.ClampToEdgeWrapping;
  leafClusterTex.wrapT = THREE.ClampToEdgeWrapping;

  // Furrowed Tree Bark Albedo & Bump Maps
  const barkAlbedo = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(4812);
      ctx.fillStyle = '#4a3728';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 6) {
        const shade = 52 + Math.floor(rng() * 38);
        ctx.fillStyle = `rgb(${shade + 18},${shade + 4},${shade - 10})`;
        ctx.fillRect(x, 0, 5, h);
      }
      // Deep vertical bark fissures & lichen flecks
      ctx.strokeStyle = 'rgba(24, 16, 11, 0.75)';
      ctx.lineWidth = 2.2;
      for (let f = 0; f < 34; f++) {
        let fx = rng() * w;
        ctx.beginPath();
        ctx.moveTo(fx, 0);
        for (let fy = 16; fy <= h; fy += 16) {
          fx += (rng() - 0.5) * 4;
          ctx.lineTo(fx, fy);
        }
        ctx.stroke();
      }
    },
    2,
    3,
  );

  const barkBump = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rng = createSeededRandom(4812);
      ctx.fillStyle = '#b0b0b0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#202020';
      ctx.lineWidth = 3;
      for (let f = 0; f < 34; f++) {
        let fx = rng() * w;
        ctx.beginPath();
        ctx.moveTo(fx, 0);
        for (let fy = 16; fy <= h; fy += 16) {
          fx += (rng() - 0.5) * 4;
          ctx.lineTo(fx, fy);
        }
        ctx.stroke();
      }
    },
    2,
    3,
    true,
  );

  // Feathered Coastal Palm Frond Leaf Texture
  const palmFrondTex = makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Central rachis stem
    ctx.strokeStyle = '#4e7a34';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, h * 0.5);
    ctx.quadraticCurveTo(w * 0.5, h * 0.42, w - 8, h * 0.54);
    ctx.stroke();

    // Individual narrow palm leaflets fanning along the rachis
    for (let x = 24; x < w - 18; x += 8) {
      const t = x / w;
      const bladeLen = Math.sin(t * Math.PI) * 52 + 8;
      const yStem = h * 0.5 - Math.sin(t * Math.PI) * 6;
      ctx.strokeStyle = t > 0.6 ? '#538a3b' : '#356b2e';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x, yStem);
      ctx.lineTo(x + 12, yStem - bladeLen);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, yStem);
      ctx.lineTo(x + 12, yStem + bladeLen);
      ctx.stroke();
    }
  });
  palmFrondTex.wrapS = THREE.ClampToEdgeWrapping;
  palmFrondTex.wrapT = THREE.ClampToEdgeWrapping;

  // Rain Splash Ripple Ring Texture
  const rippleTex = makeCanvasTex(128, 128, (ctx) => {
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(215, 232, 248, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(215, 232, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 30, 0, Math.PI * 2);
    ctx.stroke();
  });
  rippleTex.wrapS = THREE.ClampToEdgeWrapping;
  rippleTex.wrapT = THREE.ClampToEdgeWrapping;

  return {
    glassAlbedo: drawCurtainWall('albedo'),
    glassRough: drawCurtainWall('rough'),
    glassBump: drawCurtainWall('bump'),
    glassEmissive: drawCurtainWall('emissive'),
    concreteAlbedo: drawConcreteTower('albedo'),
    concreteBump: drawConcreteTower('bump'),
    concreteRough: drawConcreteTower('rough'),
    concreteEmissive: drawConcreteTower('emissive'),
    brickAlbedo: drawBrickFacade('albedo'),
    brickBump: drawBrickFacade('bump'),
    brickEmissive: drawBrickFacade('emissive'),
    industrialAlbedo,
    industrialBump,
    ribbedConcreteAlbedo,
    ribbedConcreteBump,
    roadAlbedo,
    roadBump,
    roadPuddleRough,
    roadDryRough,
    crosswalkAlbedo,
    crosswalkPuddleRough,
    sidewalkAlbedo,
    sidewalkBump,
    sidewalkDryRough,
    sidewalkPuddleRough,
    shutterAlbedo,
    busDestTex,
    taxiSignTex,
    storefrontDisplayTex,
    neonSignTextures,
    highwaySignTex,
    billboardTex,
    lampPoolTex,
    tailPoolTex,
    cloudTex,
    leafClusterTex,
    palmFrondTex,
    barkAlbedo,
    barkBump,
    rippleTex,
  };
}

let cachedPBRSet: CityPBRTextureSet | null = null;
export function useCityPBRTextures(): CityPBRTextureSet {
  return useMemo(() => {
    if (!cachedPBRSet) {
      cachedPBRSet = buildCityPBRTextures();
    }
    return cachedPBRSet;
  }, []);
}
