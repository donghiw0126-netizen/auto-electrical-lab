import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export interface Alternator3DProps {
  selectedPart: string;
  onSelectPart: (partId: string) => void;
  explode: number; // 0 (assembled) .. 1 (exploded)
  quizHideNames: boolean;
  spinRotor: boolean;
}

const PART_LABELS: Record<string, string> = {
  pulley: '1. 풀리 (Pulley)',
  front: '2. 프론트 하우징',
  rotor: '3. 로터 (계자 & 슬립링)',
  stator: '4. 스테이터 (3상코일)',
  diode: '5. 다이오드 어셈블리',
  reg: '6. 브러시 & IC조정기',
  rear: '7. 리어 하우징',
};

function useEmissive(selected: boolean) {
  return selected ? '#0ea5e9' : '#000000';
}

const AlternatorAssembly: React.FC<Alternator3DProps> = ({
  selectedPart,
  onSelectPart,
  explode,
  quizHideNames,
  spinRotor,
}) => {
  const pulleyRef = useRef<THREE.Group>(null);
  const frontRef = useRef<THREE.Group>(null);
  const boltsRef = useRef<THREE.Group>(null);
  const rotorRef = useRef<THREE.Group>(null);
  const statorRef = useRef<THREE.Group>(null);
  const diodeRef = useRef<THREE.Group>(null);
  const regRef = useRef<THREE.Group>(null);
  const rearRef = useRef<THREE.Group>(null);

  // Smoothly interpolate axial positions along X axis
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * 7;
    const lerp = THREE.MathUtils.lerp;

    const e = explode;
    if (pulleyRef.current) {
      pulleyRef.current.position.x = lerp(pulleyRef.current.position.x, -1.75 - e * 2.4, dt);
      if (spinRotor) pulleyRef.current.rotation.x += delta * 2.8;
    }
    if (frontRef.current) {
      frontRef.current.position.x = lerp(frontRef.current.position.x, -0.82 - e * 1.45, dt);
    }
    if (boltsRef.current) {
      boltsRef.current.position.x = lerp(boltsRef.current.position.x, e * 1.15, dt);
    }
    if (rotorRef.current) {
      rotorRef.current.position.x = lerp(rotorRef.current.position.x, -0.15 - e * 0.4, dt);
      if (spinRotor) rotorRef.current.rotation.x += delta * 2.8;
    }
    if (statorRef.current) {
      statorRef.current.position.x = lerp(statorRef.current.position.x, 0.0 + e * 0.55, dt);
    }
    if (diodeRef.current) {
      diodeRef.current.position.x = lerp(diodeRef.current.position.x, 0.85 + e * 1.55, dt);
    }
    if (regRef.current) {
      regRef.current.position.x = lerp(regRef.current.position.x, 1.08 + e * 2.35, dt);
    }
    if (rearRef.current) {
      rearRef.current.position.x = lerp(rearRef.current.position.x, 1.25 + e * 3.1, dt);
    }
  });

  // Claw-pole angles (6 claws per side, interlocking)
  const clawAngles = useMemo(() => Array.from({ length: 6 }, (_, i) => (i * Math.PI * 2) / 6), []);
  const fanAngles = useMemo(() => Array.from({ length: 10 }, (_, i) => (i * Math.PI * 2) / 10), []);
  const slotAngles = useMemo(() => Array.from({ length: 12 }, (_, i) => (i * Math.PI * 2) / 12), []);
  const boltAngles = useMemo(() => [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75], []);
  const diodeAngles = useMemo(() => [-0.85, -0.5, -0.15, 0.15, 0.5, 0.85], []);

  const makeClick = (id: string) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelectPart(id);
  };

  return (
    <group rotation={[0, -0.35, 0]}>
      {/* 1. PULLEY (6-ribbed serpentine pulley + nut) */}
      <group ref={pulleyRef} position={[-1.75, 0, 0]} onClick={makeClick('pulley')}>
        {/* Outer flanges */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.28, 0, 0]} castShadow>
          <cylinderGeometry args={[0.56, 0.56, 0.07, 36]} />
          <meshStandardMaterial color="#374151" metalness={0.85} roughness={0.28} emissive={useEmissive(selectedPart === 'pulley')} emissiveIntensity={0.35} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.28, 0, 0]} castShadow>
          <cylinderGeometry args={[0.56, 0.56, 0.07, 36]} />
          <meshStandardMaterial color="#374151" metalness={0.85} roughness={0.28} emissive={useEmissive(selectedPart === 'pulley')} emissiveIntensity={0.35} />
        </mesh>
        {/* Core barrel + 5 V-ribs */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.48, 0.48, 0.52, 36]} />
          <meshStandardMaterial color="#4b5563" metalness={0.82} roughness={0.32} emissive={useEmissive(selectedPart === 'pulley')} emissiveIntensity={0.3} />
        </mesh>
        {[-0.18, -0.09, 0, 0.09, 0.18].map((rx) => (
          <mesh key={rx} rotation={[0, 0, Math.PI / 2]} position={[rx, 0, 0]}>
            <cylinderGeometry args={[0.53, 0.53, 0.03, 36]} />
            <meshStandardMaterial color="#6b7280" metalness={0.9} roughness={0.22} />
          </mesh>
        ))}
        {/* Center Hex Nut */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.36, 0, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.2, 0.14, 6]} />
          <meshStandardMaterial color="#d1d5db" metalness={0.92} roughness={0.2} />
        </mesh>
        {/* Spacer Collar */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.38, 0, 0]}>
          <cylinderGeometry args={[0.24, 0.24, 0.14, 24]} />
          <meshStandardMaterial color="#9ca3af" metalness={0.9} roughness={0.25} />
        </mesh>
        {explode > 0.35 && (
          <Html position={[0, 0.92, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'pulley' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'pulley' ? '부품 1 (?)' : PART_LABELS.pulley}
            </div>
          </Html>
        )}
      </group>

      {/* 2. FRONT HOUSING (Cast aluminum bell + mounting ears + bearing) */}
      <group ref={frontRef} position={[-0.82, 0, 0]} onClick={makeClick('front')}>
        {/* Main cast aluminum dome */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[0.88, 1.18, 0.72, 32, 1, true]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} side={THREE.DoubleSide} emissive={useEmissive(selectedPart === 'front')} emissiveIntensity={0.3} />
        </mesh>
        {/* Front face ring */}
        <mesh rotation={[0, -Math.PI / 2, 0]} position={[-0.36, 0, 0]}>
          <ringGeometry args={[0.36, 0.88, 32]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} side={THREE.DoubleSide} emissive={useEmissive(selectedPart === 'front')} emissiveIntensity={0.3} />
        </mesh>
        {/* Cooling vent slots on front face */}
        {slotAngles.map((a, i) => (
          <mesh key={i} position={[-0.37, Math.sin(a) * 0.62, Math.cos(a) * 0.62]} rotation={[a, 0, 0]}>
            <boxGeometry args={[0.04, 0.1, 0.28]} />
            <meshStandardMaterial color="#1e293b" roughness={0.9} />
          </mesh>
        ))}
        {/* Front Ball Bearing */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.32, 0, 0]}>
          <torusGeometry args={[0.26, 0.08, 12, 24]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.95} roughness={0.18} />
        </mesh>
        {/* Top & Bottom Mounting Ears */}
        {[1.32, -1.32].map((my, idx) => (
          <group key={idx} position={[0.1, my, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.34, 0.42, 0.36]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} emissive={useEmissive(selectedPart === 'front')} emissiveIntensity={0.3} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.1, 0.1, 0.38, 16]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
          </group>
        ))}
        {explode > 0.35 && (
          <Html position={[0, -1.78, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'front' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'front' ? '부품 2 (?)' : PART_LABELS.front}
            </div>
          </Html>
        )}
      </group>

      {/* Through-bolts (4 long steel bolts) */}
      <group ref={boltsRef}>
        {boltAngles.map((a, i) => (
          <group key={i} position={[0.25, Math.sin(a) * 1.16, Math.cos(a) * 1.16]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.04, 0.04, 2.25, 10]} />
              <meshStandardMaterial color="#9ca3af" metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[1.15, 0, 0]}>
              <cylinderGeometry args={[0.085, 0.085, 0.1, 6]} />
              <meshStandardMaterial color="#d1d5db" metalness={0.92} roughness={0.2} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 3. ROTOR (Shaft + Interlocking Claw Poles + Copper Field Coil + Fans + Brass Slip Rings) */}
      <group ref={rotorRef} position={[-0.15, 0, 0]} onClick={makeClick('rotor')}>
        {/* Steel Shaft */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 2.85, 24]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Copper Field Winding Core */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.15, 0, 0]} castShadow>
          <cylinderGeometry args={[0.6, 0.6, 0.72, 32]} />
          <meshStandardMaterial color="#c2410c" metalness={0.82} roughness={0.28} emissive={useEmissive(selectedPart === 'rotor')} emissiveIntensity={0.25} />
        </mesh>
        {/* Interlocking Iron Claw Poles (Front & Rear N/S) */}
        {clawAngles.map((a, i) => (
          <React.Fragment key={i}>
            {/* Left claw pole */}
            <mesh
              position={[-0.22, Math.sin(a) * 0.67, Math.cos(a) * 0.67]}
              rotation={[a, 0, 0.12]}
              castShadow
            >
              <boxGeometry args={[0.62, 0.12, 0.28]} />
              <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} emissive={useEmissive(selectedPart === 'rotor')} emissiveIntensity={0.3} />
            </mesh>
            {/* Right claw pole (offset by 30 deg) */}
            <mesh
              position={[-0.08, Math.sin(a + Math.PI / 6) * 0.67, Math.cos(a + Math.PI / 6) * 0.67]}
              rotation={[a + Math.PI / 6, 0, -0.12]}
              castShadow
            >
              <boxGeometry args={[0.62, 0.12, 0.28]} />
              <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.35} emissive={useEmissive(selectedPart === 'rotor')} emissiveIntensity={0.3} />
            </mesh>
          </React.Fragment>
        ))}
        {/* Internal Cooling Fan Blades */}
        {fanAngles.map((a, i) => (
          <mesh
            key={i}
            position={[-0.64, Math.sin(a) * 0.56, Math.cos(a) * 0.56]}
            rotation={[a + 0.35, 0.3, 0]}
          >
            <boxGeometry args={[0.14, 0.04, 0.24]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
          </mesh>
        ))}
        {/* Brass Slip Rings (2 rings at rear end of shaft) */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.92, 0, 0]}>
          <cylinderGeometry args={[0.21, 0.21, 0.16, 28]} />
          <meshStandardMaterial color="#eab308" metalness={0.94} roughness={0.18} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[1.05, 0, 0]}>
          <cylinderGeometry args={[0.19, 0.19, 0.07, 24]} />
          <meshStandardMaterial color="#111827" roughness={0.8} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[1.18, 0, 0]}>
          <cylinderGeometry args={[0.21, 0.21, 0.16, 28]} />
          <meshStandardMaterial color="#eab308" metalness={0.94} roughness={0.18} />
        </mesh>
        {explode > 0.35 && (
          <Html position={[0, 1.15, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'rotor' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'rotor' ? '부품 3 (?)' : PART_LABELS.rotor}
            </div>
          </Html>
        )}
      </group>

      {/* 4. STATOR (Laminated Steel Ring + 3-Phase Copper Windings) */}
      <group ref={statorRef} position={[0, 0, 0]} onClick={makeClick('stator')}>
        {/* Outer laminated steel core (hollow cylinder) */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[1.14, 1.14, 0.74, 36, 1, true]} />
          <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.42} side={THREE.DoubleSide} emissive={useEmissive(selectedPart === 'stator')} emissiveIntensity={0.3} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.84, 0.84, 0.74, 36, 1, true]} />
          <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.45} side={THREE.DoubleSide} />
        </mesh>
        {/* Front & Rear End Rings */}
        {[-0.37, 0.37].map((sx) => (
          <mesh key={sx} rotation={[0, Math.PI / 2, 0]} position={[sx, 0, 0]}>
            <ringGeometry args={[0.84, 1.14, 36]} />
            <meshStandardMaterial color="#64748b" metalness={0.82} roughness={0.4} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* Enameled Copper 3-Phase End-Turn Coils (Torus rings on both sides) */}
        <mesh rotation={[0, Math.PI / 2, 0]} position={[-0.44, 0, 0]} castShadow>
          <torusGeometry args={[0.96, 0.13, 16, 36]} />
          <meshStandardMaterial color="#d97706" metalness={0.86} roughness={0.24} emissive={useEmissive(selectedPart === 'stator')} emissiveIntensity={0.25} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0.44, 0, 0]} castShadow>
          <torusGeometry args={[0.96, 0.13, 16, 36]} />
          <meshStandardMaterial color="#d97706" metalness={0.86} roughness={0.24} emissive={useEmissive(selectedPart === 'stator')} emissiveIntensity={0.25} />
        </mesh>
        {/* 3-phase lead wires (U, V, W) */}
        {[-0.35, 0, 0.35].map((ly, i) => (
          <mesh key={i} rotation={[0, 0, Math.PI / 2]} position={[0.68, ly, 0.55]}>
            <cylinderGeometry args={[0.025, 0.025, 0.34, 8]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.9} roughness={0.2} />
          </mesh>
        ))}
        {explode > 0.35 && (
          <Html position={[0, -1.55, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'stator' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'stator' ? '부품 4 (?)' : PART_LABELS.stator}
            </div>
          </Html>
        )}
      </group>

      {/* 5. DIODE ASSEMBLY (Horseshoe Aluminum Heatsink + 6 Diodes + B+ Stud) */}
      <group ref={diodeRef} position={[0.85, 0, 0]} onClick={makeClick('diode')}>
        {/* Finned Crescent Heatsink */}
        <mesh rotation={[0, Math.PI / 2, -Math.PI * 0.6]} castShadow>
          <torusGeometry args={[0.72, 0.14, 12, 24, Math.PI * 1.25]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.3} emissive={useEmissive(selectedPart === 'diode')} emissiveIntensity={0.35} />
        </mesh>
        {/* 6 Press-fit Diodes */}
        {diodeAngles.map((a, i) => (
          <mesh
            key={i}
            rotation={[0, 0, Math.PI / 2]}
            position={[0.1, Math.sin(a * 1.7) * 0.72, Math.cos(a * 1.7) * 0.72]}
          >
            <cylinderGeometry args={[0.075, 0.075, 0.18, 16]} />
            <meshStandardMaterial color={i < 3 ? '#dc2626' : '#1e293b'} metalness={0.6} roughness={0.35} />
          </mesh>
        ))}
        {/* B+ Copper Output Stud */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.25, 0.65, 0.3]}>
          <cylinderGeometry args={[0.06, 0.06, 0.42, 12]} />
          <meshStandardMaterial color="#ea580c" metalness={0.9} roughness={0.22} />
        </mesh>
        {explode > 0.35 && (
          <Html position={[0, 1.15, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'diode' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'diode' ? '부품 5 (?)' : PART_LABELS.diode}
            </div>
          </Html>
        )}
      </group>

      {/* 6. BRUSH HOLDER & IC VOLTAGE REGULATOR */}
      <group ref={regRef} position={[1.08, 0, 0]} onClick={makeClick('reg')}>
        {/* Matte Black Regulator Body */}
        <mesh position={[0, -0.35, -0.25]} castShadow>
          <boxGeometry args={[0.34, 0.72, 0.62]} />
          <meshStandardMaterial color="#1f2937" metalness={0.2} roughness={0.65} emissive={useEmissive(selectedPart === 'reg')} emissiveIntensity={0.45} />
        </mesh>
        {/* Dual Carbon Brushes protruding inward */}
        {[-0.09, 0.09].map((bx, i) => (
          <mesh key={i} position={[bx - 0.12, 0, -0.26]}>
            <boxGeometry args={[0.1, 0.1, 0.32]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
        ))}
        {/* Connector Plug Socket */}
        <mesh position={[0.14, -0.62, -0.35]}>
          <boxGeometry args={[0.24, 0.24, 0.32]} />
          <meshStandardMaterial color="#334155" roughness={0.6} />
        </mesh>
        {explode > 0.35 && (
          <Html position={[0, -1.25, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'reg' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'reg' ? '부품 6 (?)' : PART_LABELS.reg}
            </div>
          </Html>
        )}
      </group>

      {/* 7. REAR HOUSING (Vented Aluminum Rear Cover) */}
      <group ref={rearRef} position={[1.25, 0, 0]} onClick={makeClick('rear')}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[1.15, 0.92, 0.58, 32, 1, true]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} side={THREE.DoubleSide} emissive={useEmissive(selectedPart === 'rear')} emissiveIntensity={0.3} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0.29, 0, 0]}>
          <circleGeometry args={[0.92, 32]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} side={THREE.DoubleSide} emissive={useEmissive(selectedPart === 'rear')} emissiveIntensity={0.3} />
        </mesh>
        {/* Rear vent louvers */}
        {slotAngles.map((a, i) => (
          <mesh key={i} position={[0.3, Math.sin(a) * 0.58, Math.cos(a) * 0.58]} rotation={[a, 0, 0]}>
            <boxGeometry args={[0.04, 0.09, 0.26]} />
            <meshStandardMaterial color="#1e293b" roughness={0.9} />
          </mesh>
        ))}
        {explode > 0.35 && (
          <Html position={[0, 1.28, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'rear' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'rear' ? '부품 7 (?)' : PART_LABELS.rear}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

export const Alternator3D: React.FC<Alternator3DProps> = (props) => {
  const [camKey, setCamKey] = useState(0);

  return (
    <div style={{ position: 'relative', width: '100%', height: 390, borderRadius: 12, overflow: 'hidden', background: 'radial-gradient(circle at 50% 35%, #1e293b 0%, #090d16 100%)', border: '1px solid #334155' }}>
      <Canvas key={camKey} shadows camera={{ position: [0.5, 2.0, 6.2], fov: 38 }} dpr={[1, 2]}>
        <ambientLight intensity={0.45} />
        <directionalLight position={[6, 8, 6]} intensity={1.8} castShadow />
        <directionalLight position={[-6, 3, -5]} intensity={0.9} color="#93c5fd" />
        <pointLight position={[0, -4, 4]} intensity={0.5} color="#fed7aa" />

        {/* Offline procedural studio reflection environment */}
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={2.2} position={[0, 5, 2]} scale={[10, 4, 1]} rotation={[Math.PI / 2, 0, 0]} color="#ffffff" />
          <Lightformer form="ring" intensity={1.5} position={[-5, 2, 4]} scale={4} color="#bae6fd" />
          <Lightformer form="rect" intensity={1.2} position={[5, -2, -4]} scale={[6, 4, 1]} color="#fde68a" />
        </Environment>

        <AlternatorAssembly {...props} />

        <ContactShadows position={[0, -1.75, 0]} opacity={0.45} scale={12} blur={2.4} far={4} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={3.2} maxDistance={11.5} />
      </Canvas>

      {/* HUD overlay */}
      <div style={{ position: 'absolute', top: 10, left: 12, display: 'flex', gap: 6, pointerEvents: 'none' }}>
        <span className="badge-pill" style={{ background: 'rgba(15,23,42,0.8)', color: '#cbd5e1', border: '1px solid #475569' }}>
          🖱️ 드래그: 360° 회전 · 휠: 확대/축소 · 부품 클릭: 선택
        </span>
      </div>
      <button
        type="button"
        className="btn"
        style={{ position: 'absolute', top: 10, right: 12, padding: '4px 10px', fontSize: 11 }}
        onClick={() => setCamKey((k) => k + 1)}
      >
        시점 초기화
      </button>
    </div>
  );
};
