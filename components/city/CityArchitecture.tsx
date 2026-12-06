import {useFrame} from '@react-three/fiber';
import {CuboidCollider, RigidBody} from '@react-three/rapier';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {createSeededRandom} from '../../utils';
import {CityBuildingSpec} from './cityMapData';
import {useCityPBRTextures} from './cityPBRTextures';

/**
 * Multi-Part Photorealistic Urban Building Component.
 * Constructs real 3D architectural depth:
 *  - Ground-floor commercial lobby/podium (4.2m) with recessed interior depth, reflective glazing,
 *    vertical steel mullions, double doors, entrance canopy & warm soffit lights.
 *  - Segmented middle tower stories with physical spandrel beams, structural pilasters/mullions,
 *    recessed balconies with glass balustrades, cornice moldings & fire escapes.
 *  - Stepped rooftop parapet walls, elevator penthouse, HVAC chillers, railings, antennas & helipads.
 */
export const RealisticCityBuilding = React.memo(function RealisticCityBuilding({
  b,
  windowGlow,
  highDetail,
}: {
  b: CityBuildingSpec;
  windowGlow: number;
  highDetail: boolean;
}) {
  const tex = useCityPBRTextures();

  if (b.style === 'silo') {
    return (
      <RigidBody type="fixed" position={[b.x, b.height * 0.5, b.z]} colliders={false}>
        <CuboidCollider args={[b.width * 0.45, b.height * 0.5, b.depth * 0.45]} />
        <mesh castShadow={highDetail} receiveShadow>
          <cylinderGeometry args={[b.width * 0.45, b.width * 0.48, b.height, 20]} />
          <meshStandardMaterial
            map={tex.industrialAlbedo}
            bumpMap={tex.industrialBump}
            bumpScale={0.04}
            color={b.baseColor}
            metalness={0.65}
            roughness={0.4}
          />
        </mesh>
        {/* Steel structural collar rings & roof catwalk */}
        {[-0.25, 0.05, 0.35].map((frac, idx) => (
          <mesh key={idx} position={[0, b.height * frac, 0]}>
            <cylinderGeometry args={[b.width * 0.48, b.width * 0.48, 0.35, 20]} />
            <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, b.height * 0.5 + 1.2, 0]}>
          <coneGeometry args={[b.width * 0.46, 2.4, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.72} roughness={0.32} />
        </mesh>
      </RigidBody>
    );
  }

  const isGlassTower = b.style === 'glass_tower' || b.style === 'stepped_tower';
  const isStoneTower = b.style === 'stone_tower';
  const isBrickRetail = b.style === 'retail';
  const isApt = b.style === 'apartment';
  const isVilla = b.style === 'villa';
  const isWarehouse = b.style === 'warehouse';

  const podiumH = isVilla || isWarehouse ? 0 : 4.2;
  const shaftH = Math.max(4, b.height - podiumH);
  const shaftCenterY = -b.height * 0.5 + podiumH + shaftH * 0.5;
  const setbackH = b.style === 'stepped_tower' ? b.height * 0.3 : 0;
  const topY = b.height * 0.5 + setbackH;
  const topW = b.style === 'stepped_tower' ? b.width * 0.68 : b.width;
  const topD = b.style === 'stepped_tower' ? b.depth * 0.68 : b.depth;

  // Choose PBR texture channels per architectural style
  const shaftAlbedo = isGlassTower
    ? tex.glassAlbedo
    : isStoneTower || isApt
      ? tex.concreteAlbedo
      : isBrickRetail
        ? tex.brickAlbedo
        : isWarehouse
          ? tex.industrialAlbedo
          : undefined;
  const shaftBump = isGlassTower
    ? tex.glassBump
    : isStoneTower || isApt
      ? tex.concreteBump
      : isBrickRetail
        ? tex.brickBump
        : isWarehouse
          ? tex.industrialBump
          : undefined;
  const shaftRough = isGlassTower
    ? tex.glassRough
    : isStoneTower || isApt
      ? tex.concreteRough
      : undefined;
  const shaftEmissive = isGlassTower
    ? tex.glassEmissive
    : isStoneTower || isApt
      ? tex.concreteEmissive
      : isBrickRetail
        ? tex.brickEmissive
        : undefined;

  // Deterministic sign texture & neon accent picker per building
  const signIdx = Math.abs(Math.round(b.x * 3 + b.z * 7)) % tex.neonSignTextures.length;
  const signTex = tex.neonSignTextures[signIdx];
  const bladeColors = ['#22d3ee', '#f43f5e', '#facc15', '#e879f9', '#34d399'];
  const bladeColor = b.signColor ?? bladeColors[signIdx % bladeColors.length];

  // Number of physical spandrel cornice ledges along tower shaft
  const spandrelCount = highDetail && shaftH >= 24 ? Math.min(4, Math.floor(shaftH / 16)) : 0;

  return (
    <RigidBody type="fixed" position={[b.x, b.height * 0.5, b.z]} colliders={false}>
      <CuboidCollider args={[b.width * 0.5, b.height * 0.5, b.depth * 0.5]} />

      {/* Ground-Contact Ambient Occlusion & Damp Splash-Zone Stone Plinth */}
      <mesh position={[0, -b.height * 0.5 + 0.32, 0]} receiveShadow>
        <boxGeometry args={[b.width + 0.24, 0.64, b.depth + 0.24]} />
        <meshStandardMaterial color="#1f242c" roughness={0.86} metalness={0.12} />
      </mesh>

      {/* ==================================================================== */}
      {/* 1. GROUND-FLOOR COMMERCIAL PODIUM / ILLUMINATED SHOPFRONTS (4.2m)    */}
      {/* ==================================================================== */}
      {podiumH > 0 && (
        <group position={[0, -b.height * 0.5 + podiumH * 0.5, 0]}>
          {/* Recessed Illuminated Shopfront Display Core (visible on all 4 sides behind reflective glass) */}
          <mesh>
            <boxGeometry args={[b.width - 1.35, podiumH - 0.15, b.depth - 1.35]} />
            <meshStandardMaterial
              map={tex.storefrontDisplayTex}
              emissive="#ffffff"
              emissiveMap={tex.storefrontDisplayTex}
              emissiveIntensity={0.22 + windowGlow * 0.85}
              roughness={0.75}
            />
          </mesh>

          {/* Reflective Storefront Curtain Glass Envelope */}
          <mesh>
            <boxGeometry args={[b.width - 0.55, podiumH - 0.35, b.depth - 0.55]} />
            <meshPhysicalMaterial
              color="#334c63"
              transparent
              opacity={0.44}
              roughness={0.05}
              metalness={0.18}
              clearcoat={1.0}
              clearcoatRoughness={0.04}
              reflectivity={0.98}
            />
          </mesh>

          {/* Heavy Podium Cornice Cap / Second-Floor Transfer Beam */}
          <mesh position={[0, podiumH * 0.5 - 0.25, 0]} castShadow={highDetail} receiveShadow>
            <boxGeometry args={[b.width + 0.65, 0.58, b.depth + 0.65]} />
            <meshStandardMaterial
              color={b.podiumColor ?? (isBrickRetail ? '#d2c7b8' : '#2a3340')}
              roughness={0.62}
              metalness={isGlassTower ? 0.45 : 0.15}
            />
          </mesh>

          {/* Corner Granite / Structural Steel Podium Piers */}
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], idx) => (
            <mesh
              key={idx}
              position={[sx * (b.width * 0.5 - 0.35), 0, sz * (b.depth * 0.5 - 0.35)]}
              castShadow={highDetail}>
              <boxGeometry args={[1.1, podiumH, 1.1]} />
              <meshStandardMaterial
                color={b.podiumColor ?? '#9ca5b0'}
                roughness={0.66}
                metalness={0.22}
              />
            </mesh>
          ))}

          {/* High-Detail Storefront Mullions, Entrance Canopy, Double Doors & Warm Soffit Glow */}
          {highDetail && (
            <>
              {[-0.28, 0.28].map((frac, idx) => (
                <React.Fragment key={idx}>
                  <mesh position={[b.width * frac, 0, b.depth * 0.5 - 0.24]}>
                    <boxGeometry args={[0.24, podiumH - 0.4, 0.34]} />
                    <meshStandardMaterial color="#181f29" metalness={0.78} roughness={0.28} />
                  </mesh>
                  <mesh position={[b.width * frac, 0, -(b.depth * 0.5 - 0.24)]}>
                    <boxGeometry args={[0.24, podiumH - 0.4, 0.34]} />
                    <meshStandardMaterial color="#181f29" metalness={0.78} roughness={0.28} />
                  </mesh>
                </React.Fragment>
              ))}

              {/* Projecting Steel & Glass Entrance Canopy + Warm Ceiling Downlight Strip */}
              <group position={[0, podiumH * 0.5 - 0.72, b.depth * 0.5 + 0.85]}>
                <mesh castShadow>
                  <boxGeometry args={[Math.min(9.5, b.width * 0.56), 0.24, 1.9]} />
                  <meshStandardMaterial color="#1c2430" metalness={0.75} roughness={0.28} />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <boxGeometry args={[Math.min(7.8, b.width * 0.44), 0.06, 1.2]} />
                  <meshStandardMaterial
                    color="#fff4d6"
                    emissive="#fde68a"
                    emissiveIntensity={0.45 + windowGlow * 1.35}
                  />
                </mesh>
              </group>

              {/* Double Glass Entrance Doors with Brushed Steel Frames & Handles */}
              <group position={[0, -podiumH * 0.5 + 1.35, b.depth * 0.5 - 0.22]}>
                <mesh position={[-0.02, 0, 0]}>
                  <boxGeometry args={[0.08, 2.6, 0.14]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
                </mesh>
                <mesh position={[-0.22, -0.1, 0.1]}>
                  <cylinderGeometry args={[0.025, 0.025, 0.72, 6]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.15} />
                </mesh>
                <mesh position={[0.22, -0.1, 0.1]}>
                  <cylinderGeometry args={[0.025, 0.025, 0.72, 6]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.15} />
                </mesh>
              </group>

              {/* Gritty Service-Side Roll-Up Security Shutter, Utility Conduit Pipe & Exterior AC Condenser */}
              {(isBrickRetail || isApt || isStoneTower) && (
                <group position={[-(b.width * 0.5 + 0.08), -podiumH * 0.5, 0]}>
                  {/* Roll-Up Metal Service Shutter */}
                  <mesh position={[0, 1.45, -b.depth * 0.18]}>
                    <boxGeometry args={[0.16, 2.9, 3.6]} />
                    <meshStandardMaterial map={tex.shutterAlbedo} roughness={0.62} metalness={0.55} />
                  </mesh>
                  {/* Vertical Galvanized Steel Downspout / Utility Conduit Pipe */}
                  <mesh position={[-0.1, Math.min(12, b.height * 0.45), b.depth * 0.34]}>
                    <cylinderGeometry args={[0.09, 0.09, Math.min(24, b.height * 0.9), 8]} />
                    <meshStandardMaterial color="#4b5563" metalness={0.78} roughness={0.38} />
                  </mesh>
                  {/* Wall-Mounted Split-System AC Condenser Units */}
                  {[4.8, 8.4].map((ay, idx) =>
                    ay < b.height - 2 ? (
                      <group key={`ac-${idx}`} position={[-0.36, ay, b.depth * 0.12]}>
                        <mesh castShadow>
                          <boxGeometry args={[0.62, 0.78, 1.05]} />
                          <meshStandardMaterial color="#94a3b8" roughness={0.65} metalness={0.35} />
                        </mesh>
                        <mesh position={[-0.32, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                          <cylinderGeometry args={[0.28, 0.28, 0.04, 12]} />
                          <meshStandardMaterial color="#181c24" roughness={0.5} />
                        </mesh>
                      </group>
                    ) : null,
                  )}
                </group>
              )}

              {/* Vibrant Illuminated Storefront Fascia Signboards (Front & Back so both avenue directions glow!) */}
              <mesh position={[0, podiumH * 0.5 + 0.55, b.depth * 0.5 + 0.28]}>
                <boxGeometry args={[Math.min(11.5, b.width * 0.54), 1.35, 0.18]} />
                <meshStandardMaterial
                  map={signTex}
                  emissive="#ffffff"
                  emissiveMap={signTex}
                  emissiveIntensity={0.42 + windowGlow * 1.15}
                  roughness={0.35}
                />
              </mesh>
              <mesh position={[0, podiumH * 0.5 + 0.55, -(b.depth * 0.5 + 0.28)]} rotation={[0, Math.PI, 0]}>
                <boxGeometry args={[Math.min(11.5, b.width * 0.54), 1.35, 0.18]} />
                <meshStandardMaterial
                  map={signTex}
                  emissive="#ffffff"
                  emissiveMap={signTex}
                  emissiveIntensity={0.42 + windowGlow * 1.15}
                  roughness={0.35}
                />
              </mesh>

              {/* Projecting Vertical Neon Blade Sign on Corner Steel Brackets */}
              {(isBrickRetail || isGlassTower || isStoneTower) && (
                <group position={[b.width * 0.5 + 0.78, podiumH * 0.5 + 3.2, b.depth * 0.36]}>
                  <mesh position={[-0.4, 1.4, 0]}>
                    <boxGeometry args={[0.75, 0.1, 0.1]} />
                    <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
                  </mesh>
                  <mesh position={[-0.4, -1.4, 0]}>
                    <boxGeometry args={[0.75, 0.1, 0.1]} />
                    <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
                  </mesh>
                  <mesh>
                    <boxGeometry args={[0.18, 4.4, 1.15]} />
                    <meshStandardMaterial color="#0b1019" metalness={0.65} roughness={0.35} />
                  </mesh>
                  <mesh position={[0, 0, 0]}>
                    <boxGeometry args={[0.24, 4.0, 0.88]} />
                    <meshStandardMaterial
                      color={bladeColor}
                      emissive={bladeColor}
                      emissiveIntensity={0.55 + windowGlow * 1.35}
                    />
                  </mesh>
                </group>
              )}
            </>
          )}
        </group>
      )}

      {/* ==================================================================== */}
      {/* 2. MAIN TOWER / MIDDLE STORIES WITH PHYSICAL 3D RELIEF & PBR MAPS    */}
      {/* ==================================================================== */}
      <mesh
        position={[0, shaftCenterY, 0]}
        castShadow={highDetail}
        receiveShadow>
        <boxGeometry args={[b.width, shaftH, b.depth]} />
        {isGlassTower ? (
          <meshPhysicalMaterial
            map={shaftAlbedo}
            bumpMap={shaftBump}
            bumpScale={0.12}
            roughnessMap={shaftRough}
            roughness={0.85}
            metalness={0.68}
            clearcoat={0.92}
            clearcoatRoughness={0.08}
            reflectivity={0.98}
            color={b.baseColor}
            emissive="#ffffff"
            emissiveMap={shaftEmissive}
            emissiveIntensity={windowGlow}
          />
        ) : (
          <meshStandardMaterial
            map={shaftAlbedo}
            bumpMap={shaftBump}
            bumpScale={isBrickRetail ? 0.16 : 0.12}
            roughnessMap={shaftRough}
            roughness={isStoneTower || isApt ? 0.88 : isBrickRetail ? 0.84 : isWarehouse ? 0.58 : 0.76}
            metalness={isWarehouse ? 0.45 : isStoneTower ? 0.12 : 0.1}
            color={isBrickRetail ? '#d8c5b8' : b.baseColor}
            emissive={shaftEmissive ? '#ffffff' : '#000000'}
            emissiveMap={shaftEmissive}
            emissiveIntensity={shaftEmissive ? windowGlow : 0}
          />
        )}
      </mesh>

      {/* Physical 3D Projecting Structural Mullions, Pilasters & Horizontal Spandrel Cornices */}
      {highDetail && !isWarehouse && !isVilla && (
        <group position={[0, shaftCenterY, 0]}>
          {/* Four Corner Architectural Pilasters */}
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], idx) => (
            <mesh
              key={`pil-${idx}`}
              position={[sx * (b.width * 0.5), 0, sz * (b.depth * 0.5)]}>
              <boxGeometry args={[0.88, shaftH + 0.15, 0.88]} />
              <meshStandardMaterial
                color={
                  isStoneTower
                    ? '#cfc7bb'
                    : isBrickRetail
                      ? '#c8beb0'
                      : '#1d2735'
                }
                roughness={isGlassTower ? 0.35 : 0.72}
                metalness={isGlassTower ? 0.72 : 0.12}
              />
            </mesh>
          ))}

          {/* Projecting Mid-Facade Structural Mullion Fins on Glass & Concrete Towers */}
          {(isGlassTower || isStoneTower) &&
            [-0.25, 0.25].map((frac, idx) => (
              <React.Fragment key={`fin-${idx}`}>
                <mesh position={[b.width * frac, 0, b.depth * 0.5 + 0.16]}>
                  <boxGeometry args={[0.38, shaftH, 0.36]} />
                  <meshStandardMaterial
                    color={isStoneTower ? '#c9c1b5' : '#1b2636'}
                    metalness={isGlassTower ? 0.72 : 0.12}
                    roughness={isGlassTower ? 0.32 : 0.7}
                  />
                </mesh>
                <mesh position={[b.width * frac, 0, -(b.depth * 0.5 + 0.16)]}>
                  <boxGeometry args={[0.38, shaftH, 0.36]} />
                  <meshStandardMaterial
                    color={isStoneTower ? '#c9c1b5' : '#1b2636'}
                    metalness={isGlassTower ? 0.72 : 0.12}
                    roughness={isGlassTower ? 0.32 : 0.7}
                  />
                </mesh>
              </React.Fragment>
            ))}

          {/* Projecting Horizontal Spandrel Belt Courses / Cornice Moldings */}
          {Array.from({length: spandrelCount}, (_, i) => {
            const frac = (i + 1) / (spandrelCount + 1) - 0.5;
            return (
              <mesh key={`sp-${i}`} position={[0, shaftH * frac, 0]}>
                <boxGeometry args={[b.width + 0.55, 0.48, b.depth + 0.55]} />
                <meshStandardMaterial
                  color={isGlassTower ? '#263344' : '#d2cabd'}
                  metalness={isGlassTower ? 0.65 : 0.12}
                  roughness={isGlassTower ? 0.38 : 0.72}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Stepped Upper Setback Tier for Downtown Skyscrapers */}
      {b.style === 'stepped_tower' && (
        <mesh
          position={[0, b.height * 0.5 + setbackH * 0.5, 0]}
          castShadow={highDetail}>
          <boxGeometry args={[topW, setbackH, topD]} />
          <meshPhysicalMaterial
            map={tex.glassAlbedo}
            bumpMap={tex.glassBump}
            bumpScale={0.12}
            roughnessMap={tex.glassRough}
            roughness={0.85}
            metalness={0.7}
            clearcoat={0.92}
            color={b.baseColor}
            emissive="#ffffff"
            emissiveMap={tex.glassEmissive}
            emissiveIntensity={windowGlow}
          />
        </mesh>
      )}

      {/* Harbor Industrial Warehouse Details: Loading Bay Roll-Up Doors, Roof Vents & Hazard Apron */}
      {isWarehouse && highDetail && (
        <group>
          {[-0.28, 0.0, 0.28].map((frac, idx) => (
            <group
              key={`bay-${idx}`}
              position={[b.width * frac, -b.height * 0.5 + 2.1, b.depth * 0.5 + 0.12]}>
              <mesh>
                <boxGeometry args={[4.4, 3.9, 0.22]} />
                <meshStandardMaterial color="#1f2937" metalness={0.7} roughness={0.45} />
              </mesh>
              <mesh position={[0, 2.25, 0.1]}>
                <boxGeometry args={[4.8, 0.28, 0.35]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.6} />
              </mesh>
            </group>
          ))}
          {/* Rooftop Industrial Exhaust Stacks & Pipe Bridge */}
          {[-0.26, 0.24].map((frac, idx) => (
            <mesh key={`stk-${idx}`} position={[b.width * frac, b.height * 0.5 + 2.2, -b.depth * 0.15]}>
              <cylinderGeometry args={[0.55, 0.68, 4.4, 12]} />
              <meshStandardMaterial color="#64748b" metalness={0.78} roughness={0.34} />
            </mesh>
          ))}
        </group>
      )}

      {/* Classic Brick Commercial Details: Stone Cornice, Awning, Fire Escape & Boutique Sign */}
      {isBrickRetail && highDetail && (
        <>
          {/* Projecting Classical Stone Roof Cornice */}
          <mesh position={[0, topY + 0.22, 0]}>
            <boxGeometry args={[b.width + 0.9, 0.55, b.depth + 0.9]} />
            <meshStandardMaterial color="#d4cabe" roughness={0.75} />
          </mesh>
          {b.hasAwning && (
            <mesh
              position={[0, -b.height * 0.5 + 3.65, b.depth * 0.5 + 0.9]}
              rotation={[0.42, 0, 0]}
              castShadow>
              <boxGeometry args={[b.width * 0.78, 0.12, 1.5]} />
              <meshStandardMaterial color={b.awningColor ?? '#8b1e24'} roughness={0.86} />
            </mesh>
          )}
          {b.signColor && (
            <mesh position={[0, -b.height * 0.5 + 4.7, b.depth * 0.5 + 0.25]}>
              <boxGeometry args={[b.width * 0.54, 0.78, 0.22]} />
              <meshStandardMaterial
                color={b.signColor}
                emissive={b.signColor}
                emissiveIntensity={0.5 + windowGlow * 1.15}
              />
            </mesh>
          )}
          {/* Steel Exterior Fire Escape Balconies & Diagonal Stairs on Side Facade */}
          {[0.0, 0.24].map((yf, idx) => (
            <group
              key={`fe-${idx}`}
              position={[b.width * 0.5 + 0.65, b.height * yf, 0]}>
              <mesh>
                <boxGeometry args={[1.25, 0.12, 4.4]} />
                <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.45} />
              </mesh>
              <mesh position={[0.58, 0.52, 0]}>
                <boxGeometry args={[0.08, 0.95, 4.4]} />
                <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.45} />
              </mesh>
              <mesh position={[0, 1.4, 0]} rotation={[0.58, 0, 0]}>
                <boxGeometry args={[0.45, 0.12, 3.6]} />
                <meshStandardMaterial color="#1f2937" metalness={0.75} roughness={0.45} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {/* Recessed Balconies with Glass Balustrades on Limestone Towers & Apartments */}
      {(isApt || isStoneTower) && b.hasBalconies && highDetail && (
        <>
          {[0.08, 0.34].map((frac, idx) => (
            <group
              key={`bal-${idx}`}
              position={[0, -b.height * 0.5 + b.height * frac + 2.2, b.depth * 0.5 + 0.72]}>
              <mesh castShadow>
                <boxGeometry args={[b.width * 0.78, 0.26, 1.45]} />
                <meshStandardMaterial color="#d2d8e0" roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.58, 0.66]}>
                <boxGeometry args={[b.width * 0.76, 0.9, 0.08]} />
                <meshPhysicalMaterial
                  color="#64748b"
                  transparent
                  opacity={0.42}
                  roughness={0.08}
                  clearcoat={1}
                />
              </mesh>
              <mesh position={[0, 1.04, 0.66]}>
                <boxGeometry args={[b.width * 0.78, 0.07, 0.1]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {/* Solstice Luxury Coastal Villa (Multi-Volume Travertine, Recessed Glass, Cantilevered Balconies & Infinity Pool) */}
      {isVilla && (
        <>
          {/* Cantilevered Timber Roof Fascia */}
          <mesh position={[0, b.height * 0.5 + 0.26, 0]} castShadow>
            <boxGeometry args={[b.width + 2.4, 0.52, b.depth + 2.4]} />
            <meshStandardMaterial color={b.accentColor} roughness={0.62} />
          </mesh>
          {/* Upper Setback Penthouse Pavilion */}
          <mesh position={[-b.width * 0.14, b.height * 0.5 + 1.9, -b.depth * 0.1]} castShadow>
            <boxGeometry args={[b.width * 0.62, 3.2, b.depth * 0.62]} />
            <meshStandardMaterial color={b.baseColor} roughness={0.7} />
          </mesh>
          {/* Recessed Floor-to-Ceiling Sliding Glass Curtain & Warm Interior */}
          <mesh position={[0, -b.height * 0.5 + 2.8, b.depth * 0.5 - 0.25]}>
            <boxGeometry args={[b.width * 0.74, 4.4, 0.6]} />
            <meshStandardMaterial
              color="#2b2620"
              emissive="#fcd9a0"
              emissiveIntensity={0.14 + windowGlow * 0.68}
            />
          </mesh>
          <mesh position={[0, -b.height * 0.5 + 2.8, b.depth * 0.5 + 0.12]}>
            <boxGeometry args={[b.width * 0.76, 4.4, 0.08]} />
            <meshPhysicalMaterial
              color="#6888a4"
              transparent
              opacity={0.42}
              roughness={0.05}
              clearcoat={1}
              reflectivity={0.95}
            />
          </mesh>
          {highDetail && b.hasBalconies && (
            <group position={[0, 0.25, b.depth * 0.5 + 1.1]}>
              <mesh castShadow>
                <boxGeometry args={[b.width * 0.86, 0.34, 2.2]} />
                <meshStandardMaterial color="#e5dfd3" roughness={0.65} />
              </mesh>
              <mesh position={[0, 0.62, 1.04]}>
                <boxGeometry args={[b.width * 0.84, 0.92, 0.07]} />
                <meshPhysicalMaterial
                  color="#94a3b8"
                  transparent
                  opacity={0.38}
                  roughness={0.06}
                  clearcoat={1}
                />
              </mesh>
            </group>
          )}
          {highDetail && b.hasPool && (
            <group position={[0, -b.height * 0.5 + 0.22, b.depth * 0.5 + 4.0]}>
              <mesh>
                <boxGeometry args={[10.6, 0.28, 5.2]} />
                <meshStandardMaterial color="#dcd6ca" roughness={0.74} />
              </mesh>
              <mesh position={[0, 0.07, 0]}>
                <boxGeometry args={[9.4, 0.22, 4.2]} />
                <meshPhysicalMaterial
                  color="#06b6d4"
                  emissive="#0284c7"
                  emissiveIntensity={0.28 + windowGlow * 0.72}
                  roughness={0.08}
                  clearcoat={1}
                />
              </mesh>
            </group>
          )}
        </>
      )}

      {/* Illuminated Architectural Billboard on Prime Downtown/Shopping Corners */}
      {b.hasBillboard && highDetail && (
        <group position={[0, -b.height * 0.5 + 12.2, b.depth * 0.5 + 0.55]}>
          <mesh>
            <boxGeometry args={[14.0, 6.8, 0.24]} />
            <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.16]}>
            <planeGeometry args={[13.4, 6.2]} />
            <meshStandardMaterial
              map={tex.billboardTex}
              emissive="#ffffff"
              emissiveMap={tex.billboardTex}
              emissiveIntensity={0.3 + windowGlow * 0.95}
            />
          </mesh>
        </group>
      )}

      {/* ==================================================================== */}
      {/* 3. STEPPED ROOFTOP: PARAPETS, PENTHOUSE, HVAC CHILLERS, HELIPAD      */}
      {/* ==================================================================== */}
      {!isVilla && (
        <group position={[0, topY, 0]}>
          {/* 3D Perimeter Parapet Walls */}
          {highDetail && (
            <>
              <mesh position={[0, 0.55, topD * 0.5 - 0.22]}>
                <boxGeometry args={[topW, 1.1, 0.45]} />
                <meshStandardMaterial color={isGlassTower ? '#1e293b' : '#9aa3af'} roughness={0.68} />
              </mesh>
              <mesh position={[0, 0.55, -(topD * 0.5 - 0.22)]}>
                <boxGeometry args={[topW, 1.1, 0.45]} />
                <meshStandardMaterial color={isGlassTower ? '#1e293b' : '#9aa3af'} roughness={0.68} />
              </mesh>
              <mesh position={[topW * 0.5 - 0.22, 0.55, 0]}>
                <boxGeometry args={[0.45, 1.1, topD]} />
                <meshStandardMaterial color={isGlassTower ? '#1e293b' : '#9aa3af'} roughness={0.68} />
              </mesh>
              <mesh position={[-(topW * 0.5 - 0.22), 0.55, 0]}>
                <boxGeometry args={[0.45, 1.1, topD]} />
                <meshStandardMaterial color={isGlassTower ? '#1e293b' : '#9aa3af'} roughness={0.68} />
              </mesh>
            </>
          )}

          {/* Illuminated Architectural Crown Accent */}
          {b.hasCrown && (
            <mesh position={[0, 0.85, 0]}>
              <boxGeometry args={[topW + 0.3, 0.52, topD + 0.3]} />
              <meshStandardMaterial
                color={b.accentColor}
                emissive={b.accentColor}
                emissiveIntensity={0.35 + windowGlow * 1.15}
              />
            </mesh>
          )}

          {/* Helipad OR Elevator Mechanical Penthouse + Twin HVAC Chiller Units + Comm Antenna */}
          {b.hasHelipad && highDetail && (
            <group position={[0, 0.18, 0]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[Math.min(6.4, topW * 0.36), 24]} />
                <meshStandardMaterial color="#273244" roughness={0.75} />
              </mesh>
              <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry
                  args={[
                    Math.min(4.5, topW * 0.26),
                    Math.min(5.2, topW * 0.3),
                    24,
                  ]}
                />
                <meshStandardMaterial
                  color="#facc15"
                  emissive="#facc15"
                  emissiveIntensity={0.55 + windowGlow * 0.65}
                />
              </mesh>
            </group>
          )}

          {!b.hasHelipad && highDetail && (
            <group>
              {/* Elevator Penthouse */}
              <mesh position={[-topW * 0.16, 1.8, -topD * 0.14]} castShadow>
                <boxGeometry args={[topW * 0.34, 3.6, topD * 0.32]} />
                <meshStandardMaterial color="#334155" roughness={0.7} metalness={0.3} />
              </mesh>
              {/* Twin HVAC Chiller Units with Top Fan Grilles */}
              {[0.18, -0.02].map((off, idx) => (
                <group key={idx} position={[topW * 0.2, 0.85, topD * off]}>
                  <mesh>
                    <boxGeometry args={[2.8, 1.5, 2.1]} />
                    <meshStandardMaterial color="#64748b" roughness={0.58} metalness={0.5} />
                  </mesh>
                  <mesh position={[0, 0.78, 0]}>
                    <cylinderGeometry args={[0.72, 0.72, 0.12, 12]} />
                    <meshStandardMaterial color="#0f172a" roughness={0.5} />
                  </mesh>
                </group>
              ))}
              {/* Rooftop Comm Mast */}
              <mesh position={[-topW * 0.24, 5.2, -topD * 0.22]}>
                <cylinderGeometry args={[0.06, 0.12, 6.2, 6]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
              </mesh>
            </group>
          )}

          {/* Tall Spire + Red Aviation Beacon */}
          {b.hasSpire && (
            <group position={[0, 9.2, 0]}>
              <mesh>
                <cylinderGeometry args={[0.14, 0.78, 18.4, 10]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
              </mesh>
              <mesh position={[0, 9.4, 0]}>
                <sphereGeometry args={[0.45, 10, 10]} />
                <meshStandardMaterial
                  color="#ef4444"
                  emissive="#ef4444"
                  emissiveIntensity={1.2 + windowGlow * 2.4}
                />
              </mesh>
            </group>
          )}
        </group>
      )}
    </RigidBody>
  );
});

// Cached curved drooping palm frond geometry (organic natural arch instead of stiff flat plane)
let cachedDroopingFrondGeom: THREE.BufferGeometry | null = null;
function getDroopingFrondGeometry(): THREE.BufferGeometry {
  if (cachedDroopingFrondGeom) return cachedDroopingFrondGeom;
  const geom = new THREE.PlaneGeometry(3.8, 1.7, 10, 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i); // -1.9 .. +1.9
    const py = pos.getY(i); // -0.85 .. +0.85
    const t = (px + 1.9) / 3.8; // 0 at stem base -> 1 at frond tip
    // Natural parabolic arch: lifts near crown then droops gracefully toward tip + slight V-fold
    const archY = Math.sin(t * Math.PI * 0.78) * 0.42 - t * t * 1.15;
    const vFold = Math.abs(py) * 0.22;
    pos.setX(i, t * 3.8);
    pos.setY(i, archY - vFold);
    pos.setZ(i, py);
  }
  geom.computeVertexNormals();
  cachedDroopingFrondGeom = geom;
  return geom;
}

/**
 * Natural Organic Street Tree:
 * Deterministically unique per-tree irregular curved TubeGeometry trunk & diverging limbs,
 * flared root buttresses in cast-iron tree grates, and 18 asymmetrical olive/forest foliage
 * clusters swaying naturally in the wind.
 */
export const RealisticStreetTree = React.memo(function RealisticStreetTree({
  x,
  y,
  z,
  rotY,
  scale,
}: {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}) {
  const {leafClusterTex, barkAlbedo, barkBump} = useCityPBRTextures();
  const canopyRef = useRef<THREE.Group>(null);
  const phase = (x * 0.13 + z * 0.17) % 6.28;

  const {trunkGeom, limbGeoms, clusters} = useMemo(() => {
    const rng = createSeededRandom(Math.abs(Math.round(x * 37 + z * 83)) + 19);
    const leanX = (rng() - 0.5) * 0.42;
    const leanZ = (rng() - 0.5) * 0.42;

    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(leanX * 0.35, 1.2, leanZ * 0.35),
      new THREE.Vector3(leanX * 0.8, 2.45, leanZ * 0.75),
      new THREE.Vector3(leanX, 3.6, leanZ),
    ]);
    const tGeom = new THREE.TubeGeometry(trunkCurve, 10, 0.2, 8, false);

    // 5 irregular curved primary limbs branching at varied heights & azimuths
    const lGeoms: THREE.BufferGeometry[] = [];
    const limbTips: THREE.Vector3[] = [];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + (rng() - 0.5) * 0.55;
      const startY = 2.45 + rng() * 1.05;
      const reach = 1.45 + rng() * 0.95;
      const endY = startY + 1.35 + rng() * 1.15;
      const midR = reach * 0.52;
      const p0 = new THREE.Vector3(leanX * 0.85, startY, leanZ * 0.85);
      const p1 = new THREE.Vector3(
        p0.x + Math.cos(ang) * midR,
        startY + (endY - startY) * 0.58 + (rng() - 0.5) * 0.25,
        p0.z + Math.sin(ang) * midR,
      );
      const p2 = new THREE.Vector3(
        p0.x + Math.cos(ang + (rng() - 0.5) * 0.35) * reach,
        endY,
        p0.z + Math.sin(ang + (rng() - 0.5) * 0.35) * reach,
      );
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      lGeoms.push(new THREE.TubeGeometry(curve, 7, 0.075 + rng() * 0.025, 6, false));
      limbTips.push(p2);
    }

    // 18 irregular multi-scale olive/forest foliage clusters anchored around the real limb tips
    const naturalTones = [
      '#7f9470',
      '#8ca17a',
      '#738a66',
      '#98ab82',
      '#6b825e',
      '#a6b88e',
      '#849974',
    ];
    const cl: Array<{
      pos: [number, number, number];
      rx: number;
      ry: number;
      rz: number;
      s: number;
      col: string;
    }> = [];

    for (let i = 0; i < 18; i++) {
      const tip = limbTips[i % limbTips.length];
      const isCrown = i >= 14;
      const px = isCrown
        ? leanX + (rng() - 0.5) * 1.3
        : tip.x + (rng() - 0.5) * 1.15;
      const py = isCrown
        ? 5.3 + rng() * 0.85
        : tip.y + (rng() - 0.5) * 0.85;
      const pz = isCrown
        ? leanZ + (rng() - 0.5) * 1.3
        : tip.z + (rng() - 0.5) * 1.15;

      cl.push({
        pos: [px, py - 4.4, pz],
        rx: (rng() - 0.5) * 0.9,
        ry: rng() * Math.PI * 2,
        rz: (rng() - 0.5) * 0.65,
        s: isCrown ? 2.4 + rng() * 0.9 : 2.1 + rng() * 1.25,
        col: naturalTones[Math.floor(rng() * naturalTones.length)],
      });
    }

    return {trunkGeom: tGeom, limbGeoms: lGeoms, clusters: cl};
  }, [x, z]);

  useFrame((state) => {
    if (!canopyRef.current) return;
    const t = state.clock.elapsedTime;
    canopyRef.current.rotation.z = Math.sin(t * 1.25 + phase) * 0.026;
    canopyRef.current.rotation.x = Math.cos(t * 0.95 + phase) * 0.018;
  });

  const barkMat = {
    map: barkAlbedo,
    bumpMap: barkBump,
    bumpScale: 0.06,
    color: '#827160',
    roughness: 0.95,
    metalness: 0.02,
  };

  return (
    <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={scale}>
      {/* Cast-Iron Sidewalk Tree Pit Grate & Dark Damp Soil */}
      <mesh position={[0, 0.045, 0]} receiveShadow>
        <boxGeometry args={[1.75, 0.08, 1.75]} />
        <meshStandardMaterial color="#222a35" metalness={0.68} roughness={0.52} />
      </mesh>
      <mesh position={[0, 0.092, 0]} receiveShadow>
        <boxGeometry args={[1.38, 0.04, 1.38]} />
        <meshStandardMaterial color="#2c2119" roughness={0.98} />
      </mesh>

      {/* Flared Root Buttresses */}
      {[0.2, 1.75, 3.3, 4.9].map((a, idx) => (
        <mesh
          key={`rt-${idx}`}
          position={[Math.cos(a) * 0.2, 0.26, Math.sin(a) * 0.2]}
          rotation={[Math.sin(a) * 0.48, 0, -Math.cos(a) * 0.48]}
          castShadow>
          <cylinderGeometry args={[0.06, 0.14, 0.62, 6]} />
          <meshStandardMaterial {...barkMat} />
        </mesh>
      ))}

      {/* Organic Curved Furrowed-Bark Trunk & Irregular Branching Limbs */}
      <mesh geometry={trunkGeom} castShadow receiveShadow>
        <meshStandardMaterial {...barkMat} />
      </mesh>
      {limbGeoms.map((lg, idx) => (
        <mesh key={`limb-${idx}`} geometry={lg} castShadow>
          <meshStandardMaterial {...barkMat} />
        </mesh>
      ))}

      {/* Wind-Swaying Irregular Multi-Scale Foliage Canopy */}
      <group ref={canopyRef} position={[0, 4.4, 0]}>
        {clusters.map((cl, idx) => (
          <mesh
            key={idx}
            position={cl.pos}
            rotation={[cl.rx, cl.ry, cl.rz]}
            castShadow={idx % 3 === 0}
            receiveShadow>
            <planeGeometry args={[cl.s, cl.s]} />
            <meshStandardMaterial
              map={leafClusterTex}
              color={cl.col}
              alphaTest={0.34}
              roughness={0.84}
              metalness={0.02}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
});

/**
 * Coastal Palm Tree with Curved TubeGeometry Ring-Bark Trunk & 10 Naturally Drooping Arched Fronds.
 */
export const RealisticPalmTree = React.memo(function RealisticPalmTree({
  x,
  y,
  z,
  rotY,
  scale,
}: {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}) {
  const {palmFrondTex, barkAlbedo, barkBump} = useCityPBRTextures();
  const crownRef = useRef<THREE.Group>(null);
  const phase = (x * 0.11 + z * 0.19) % 6.28;

  const {trunkGeom, crownPos} = useMemo(() => {
    const rng = createSeededRandom(Math.abs(Math.round(x * 53 + z * 29)) + 7);
    const bendX = (rng() - 0.5) * 0.9;
    const bendZ = 0.55 + rng() * 0.65;
    const top = new THREE.Vector3(bendX, 7.65, bendZ);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.05, 0),
      new THREE.Vector3(bendX * 0.2, 2.4, bendZ * 0.22),
      new THREE.Vector3(bendX * 0.65, 5.1, bendZ * 0.62),
      top,
    ]);
    return {
      trunkGeom: new THREE.TubeGeometry(curve, 14, 0.21, 9, false),
      crownPos: [top.x, top.y, top.z] as [number, number, number],
    };
  }, [x, z]);

  const frondGeom = useMemo(() => getDroopingFrondGeometry(), []);

  useFrame((state) => {
    if (!crownRef.current) return;
    const t = state.clock.elapsedTime;
    crownRef.current.rotation.z = Math.sin(t * 1.3 + phase) * 0.036;
    crownRef.current.rotation.x = Math.cos(t * 0.95 + phase) * 0.026;
  });

  return (
    <group position={[x, y, z]} rotation={[0, rotY, 0]} scale={scale}>
      <mesh geometry={trunkGeom} castShadow receiveShadow>
        <meshStandardMaterial
          map={barkAlbedo}
          bumpMap={barkBump}
          bumpScale={0.06}
          color="#967f69"
          roughness={0.94}
        />
      </mesh>

      <group ref={crownRef} position={crownPos}>
        {[0, 2.1, 4.2].map((ca, idx) => (
          <mesh
            key={`coc-${idx}`}
            position={[Math.cos(ca) * 0.18, -0.22, Math.sin(ca) * 0.18]}>
            <sphereGeometry args={[0.13, 8, 8]} />
            <meshStandardMaterial color="#5c3d22" roughness={0.88} />
          </mesh>
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
          const ang = (i / 10) * Math.PI * 2 + (i % 2) * 0.12;
          const lift = i % 2 === 0 ? 0.16 : -0.14;
          return (
            <group key={i} rotation={[0, ang, lift]}>
              <mesh geometry={frondGeom} castShadow={i % 3 === 0}>
                <meshStandardMaterial
                  map={palmFrondTex}
                  color={i % 2 === 0 ? '#a9be8e' : '#8da375'}
                  alphaTest={0.28}
                  roughness={0.82}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
});

/** Street-Level Micro Furniture: Glass Bus Shelter, Red Fire Hydrant, Metal Bollards & Trash Bin. */
export const StreetFurnitureCluster = React.memo(function StreetFurnitureCluster({
  x,
  z,
  rotY,
  streetLightsOn,
}: {
  x: number;
  z: number;
  rotY: number;
  streetLightsOn: boolean;
}) {
  return (
    <group position={[x, 0.22, z]} rotation={[0, rotY, 0]}>
      {/* Modern Glass-and-Steel Bus Shelter with Illuminated Timetable Panel */}
      <group position={[0, 0, 0]}>
        <mesh position={[-1.7, 1.35, -0.5]}>
          <cylinderGeometry args={[0.06, 0.06, 2.7, 8]} />
          <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[1.7, 1.35, -0.5]}>
          <cylinderGeometry args={[0.06, 0.06, 2.7, 8]} />
          <meshStandardMaterial color="#1f2937" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Cantilevered Shelter Roof */}
        <mesh position={[0, 2.72, 0]} castShadow>
          <boxGeometry args={[3.9, 0.14, 1.65]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.32} />
        </mesh>
        {/* Tempered Rear Glass Windscreen */}
        <mesh position={[0, 1.4, -0.5]}>
          <boxGeometry args={[3.2, 2.2, 0.06]} />
          <meshPhysicalMaterial
            color="#94a3b8"
            transparent
            opacity={0.38}
            roughness={0.06}
            clearcoat={1}
          />
        </mesh>
        {/* Glowing Side Ad / Transit Map Lightbox */}
        <mesh position={[1.75, 1.35, 0.1]}>
          <boxGeometry args={[0.18, 2.0, 1.15]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#bae6fd"
            emissiveIntensity={streetLightsOn ? 1.35 : 0.25}
          />
        </mesh>
        {/* Bench inside shelter */}
        <mesh position={[-0.2, 0.48, -0.18]}>
          <boxGeometry args={[2.1, 0.1, 0.45]} />
          <meshStandardMaterial color="#7c4a26" roughness={0.75} />
        </mesh>
      </group>

      {/* Red Cast-Iron Fire Hydrant */}
      <group position={[4.2, 0, 0.45]}>
        <mesh position={[0, 0.36, 0]}>
          <cylinderGeometry args={[0.13, 0.16, 0.72, 10]} />
          <meshStandardMaterial color="#b91c1c" metalness={0.45} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <sphereGeometry args={[0.14, 10, 8]} />
          <meshStandardMaterial color="#b91c1c" metalness={0.45} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.48, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.38, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>

      {/* Stainless Sidewalk Trash Bin */}
      <group position={[-3.2, 0, 0.35]}>
        <mesh position={[0, 0.48, 0]}>
          <cylinderGeometry args={[0.26, 0.24, 0.96, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.36} />
        </mesh>
        <mesh position={[0, 0.98, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.08, 12]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>

      {/* Municipal Street Electrical Utility Box & Newsstand Box */}
      <group position={[-5.6, 0, -0.35]}>
        <mesh position={[0, 0.68, 0]} castShadow>
          <boxGeometry args={[0.85, 1.36, 0.62]} />
          <meshStandardMaterial color="#4b5563" metalness={0.55} roughness={0.52} />
        </mesh>
        <mesh position={[0, 1.38, 0]}>
          <boxGeometry args={[0.9, 0.06, 0.68]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.45} />
        </mesh>
        <mesh position={[0.78, 0.48, 0.06]}>
          <boxGeometry args={[0.48, 0.96, 0.46]} />
          <meshStandardMaterial color="#1d4ed8" metalness={0.45} roughness={0.48} />
        </mesh>
      </group>

      {/* Row of Protective Steel Sidewalk Bollards */}
      {[-4.4, -2.2, 2.8, 5.2].map((bx, idx) => (
        <group key={idx} position={[bx, 0, 0.75]}>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.075, 0.085, 0.84, 8]} />
            <meshStandardMaterial color="#273140" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.72, 0]}>
            <cylinderGeometry args={[0.078, 0.078, 0.09, 8]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#facc15"
              emissiveIntensity={streetLightsOn ? 0.9 : 0.15}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
});

/** Towering Steel Container Gantry Port Crane for Harbor Industrial Port. */
export const HarborPortCrane = React.memo(function HarborPortCrane({
  x,
  z,
  rotY,
  streetLightsOn,
}: {
  x: number;
  z: number;
  rotY: number;
  streetLightsOn: boolean;
}) {
  return (
    <group position={[x, 0.2, z]} rotation={[0, rotY, 0]}>
      {/* Four Heavy Steel Support Legs */}
      {[
        [-5.2, -4.2],
        [5.2, -4.2],
        [-5.2, 4.2],
        [5.2, 4.2],
      ].map(([lx, lz], idx) => (
        <mesh key={idx} position={[lx, 12.5, lz]} castShadow>
          <boxGeometry args={[1.1, 25, 1.1]} />
          <meshStandardMaterial color="#c2410c" metalness={0.55} roughness={0.45} />
        </mesh>
      ))}
      {/* Cross Portal Beams & Mid Girders */}
      <mesh position={[0, 14, -4.2]}>
        <boxGeometry args={[11.4, 1.2, 1.0]} />
        <meshStandardMaterial color="#c2410c" metalness={0.55} roughness={0.45} />
      </mesh>
      <mesh position={[0, 14, 4.2]}>
        <boxGeometry args={[11.4, 1.2, 1.0]} />
        <meshStandardMaterial color="#c2410c" metalness={0.55} roughness={0.45} />
      </mesh>
      {/* Overhead Cantilever Boom Arm */}
      <mesh position={[0, 25.4, 6.5]} castShadow>
        <boxGeometry args={[3.8, 2.2, 34]} />
        <meshStandardMaterial color="#ea580c" metalness={0.55} roughness={0.42} />
      </mesh>
      {/* Operator Cab & Counterweight */}
      <mesh position={[0, 22.8, 12.5]}>
        <boxGeometry args={[2.8, 2.6, 3.4]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, 27.6, 0]}>
        <boxGeometry args={[3.2, 2.8, 7.5]} />
        <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.4} />
      </mesh>
      {/* Steel Hoist Cables & Suspended Shipping Container */}
      {[-1.1, 1.1].map((cx, idx) => (
        <mesh key={idx} position={[cx, 17.5, 14.5]}>
          <cylinderGeometry args={[0.07, 0.07, 14, 6]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 10.2, 14.5]} castShadow>
        <boxGeometry args={[2.7, 2.8, 6.4]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.55} metalness={0.4} />
      </mesh>
      {/* Aviation Beacon & Floodlight */}
      <mesh position={[0, 29.6, 0]}>
        <sphereGeometry args={[0.42, 10, 10]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#ef4444"
          emissiveIntensity={streetLightsOn ? 3.2 : 1.0}
        />
      </mesh>
    </group>
  );
});
