import React, {useMemo} from 'react';
import * as THREE from 'three';
import {GraphicsQuality} from '../types';
import {useAutomotiveEnvMap} from './AutomotiveAssets';

/**
 * Premium dark automotive showroom studio stage with glossy clearcoat reflective floor,
 * overhead LED softbox strips, and sculptural rim lighting.
 */
export const ShowroomStage = React.memo(function ShowroomStage({
  graphicsQuality = 'high',
}: {
  graphicsQuality?: GraphicsQuality;
}) {
  const studioEnvMap = useAutomotiveEnvMap('studio');

  const floorTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createRadialGradient(256, 256, 18, 256, 256, 256);
    grad.addColorStop(0, '#182232');
    grad.addColorStop(0.38, '#0f1623');
    grad.addColorStop(0.72, '#090d14');
    grad.addColorStop(1, '#05070b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concentric showroom polish rings & studio tile grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1.5;
    for (let r = 64; r <= 240; r += 44) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  return (
    <group>
      {/* Dark Studio Background Dome */}
      <mesh>
        <sphereGeometry args={[36, 24, 16]} />
        <meshBasicMaterial color="#070a10" side={THREE.BackSide} />
      </mesh>

      {/* Studio Softbox Overhead Lighting Rig */}
      <ambientLight color="#cbd5e1" intensity={0.95} />
      <directionalLight
        position={[5, 8, 5]}
        intensity={2.4}
        color="#f8fafc"
        castShadow={graphicsQuality !== 'low'}
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 5, -5]} intensity={1.6} color="#bae6fd" />
      <pointLight position={[0, 4.5, 0]} intensity={18} distance={16} color="#ffffff" />
      <pointLight position={[0, 1.4, -5.5]} intensity={8} distance={12} color="#38bdf8" />

      {/* Overhead Softbox Light Diffuser Panels */}
      {[
        [-1.8, 4.2, 0],
        [1.8, 4.2, 0],
      ].map(([lx, ly, lz], idx) => (
        <group key={idx} position={[lx, ly, lz]}>
          <mesh>
            <boxGeometry args={[1.1, 0.08, 4.6]} />
            <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.05, 0]}>
            <planeGeometry args={[0.95, 4.4]} />
            <meshBasicMaterial color="#f8fafc" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 4.25, 0]}>
        <boxGeometry args={[2.6, 0.06, 0.35]} />
        <meshBasicMaterial color="#e0f2fe" />
      </mesh>

      {/* Glossy Polished Showroom Floor with Refined Studio IBL Reflections */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[18, 48]} />
        <meshPhysicalMaterial
          map={floorTexture}
          color="#0d1420"
          metalness={0.62}
          roughness={0.26}
          clearcoat={0.85}
          clearcoatRoughness={0.14}
          reflectivity={0.85}
          envMap={studioEnvMap}
          envMapIntensity={graphicsQuality === 'low' ? 0.5 : 0.95}
        />
      </mesh>

      {/* Turntable Platform & Cyan Accent Ring */}
      <mesh position={[0, -0.01, 0]} receiveShadow>
        <cylinderGeometry args={[3.45, 3.6, 0.03, 48]} />
        <meshPhysicalMaterial
          color="#131b29"
          metalness={0.58}
          roughness={0.28}
          clearcoat={0.78}
          clearcoatRoughness={0.16}
          envMap={studioEnvMap}
          envMapIntensity={0.85}
        />
      </mesh>
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.46, 3.55, 64]} />
        <meshStandardMaterial color="#06b6d4" emissive="#22d3ee" emissiveIntensity={1.35} />
      </mesh>

      {/* Architectural Studio Light Pillars in Background */}
      {[-7, -3.5, 3.5, 7].map((px, idx) => (
        <group key={idx} position={[px, 2.2, -9]}>
          <mesh>
            <boxGeometry args={[0.18, 4.4, 0.18]} />
            <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.1]}>
            <planeGeometry args={[0.06, 3.8]} />
            <meshBasicMaterial color={idx % 2 === 0 ? '#06b6d4' : '#334155'} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
