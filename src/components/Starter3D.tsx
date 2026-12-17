import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export interface Starter3DProps {
  selectedPart: string;
  onSelectPart: (partId: string) => void;
  explode: number; // 0..1
  quizHideNames: boolean;
  spinMotor: boolean;
  actuateSolenoid: boolean;
}

const PART_LABELS: Record<string, string> = {
  solenoid: '1. 솔레노이드 스위치',
  lever: '2. 드라이브 레버',
  pinion: '3. 피니언 & 오버러닝 클러치',
  armature: '4. 아마추어 (정류자)',
  field: '5. 필드코일 & 요크',
  brush: '6. 브러시 홀더 & 커버',
};

function useEmissive(selected: boolean) {
  return selected ? '#0ea5e9' : '#000000';
}

const StarterAssembly: React.FC<Starter3DProps> = ({
  selectedPart,
  onSelectPart,
  explode,
  quizHideNames,
  spinMotor,
  actuateSolenoid,
}) => {
  const noseRef = useRef<THREE.Group>(null);
  const pinionRef = useRef<THREE.Group>(null);
  const leverRef = useRef<THREE.Group>(null);
  const solenoidRef = useRef<THREE.Group>(null);
  const plungerRef = useRef<THREE.Group>(null);
  const fieldRef = useRef<THREE.Group>(null);
  const armatureRef = useRef<THREE.Group>(null);
  const brushRef = useRef<THREE.Group>(null);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05) * 7;
    const lerp = THREE.MathUtils.lerp;
    const e = explode;
    // Smooth 0..1..0 back-and-forth solenoid stroke
    const stroke = actuateSolenoid ? Math.sin(clock.getElapsedTime() * 3.4) * 0.5 + 0.5 : 0;

    if (noseRef.current) {
      noseRef.current.position.x = lerp(noseRef.current.position.x, -1.65 - e * 2.1, dt);
    }
    if (pinionRef.current) {
      pinionRef.current.position.x = lerp(
        pinionRef.current.position.x,
        -1.35 - e * 1.15 - stroke * 0.42,
        dt * 1.4
      );
      if (spinMotor || (actuateSolenoid && stroke > 0.72)) {
        pinionRef.current.rotation.x += delta * 5.0;
      }
    }
    if (leverRef.current) {
      leverRef.current.position.x = lerp(leverRef.current.position.x, -0.92 - e * 0.45, dt);
      leverRef.current.position.y = lerp(leverRef.current.position.y, 0.45 + e * 0.55, dt);
      leverRef.current.rotation.z = lerp(leverRef.current.rotation.z, -stroke * 0.48, dt * 1.4);
    }
    if (solenoidRef.current) {
      solenoidRef.current.position.x = lerp(solenoidRef.current.position.x, -0.1 + e * 0.15, dt);
      solenoidRef.current.position.y = lerp(solenoidRef.current.position.y, 1.08 + e * 0.95, dt);
    }
    if (plungerRef.current) {
      plungerRef.current.position.x = lerp(plungerRef.current.position.x, -0.86 + stroke * 0.36, dt * 1.6);
    }
    if (fieldRef.current) {
      fieldRef.current.position.x = lerp(fieldRef.current.position.x, 0.42 + e * 0.25, dt);
    }
    if (armatureRef.current) {
      armatureRef.current.position.x = lerp(armatureRef.current.position.x, 0.32 + e * 1.65, dt);
      if (spinMotor || (actuateSolenoid && stroke > 0.72)) {
        armatureRef.current.rotation.x += delta * 5.0;
      }
    }
    if (brushRef.current) {
      brushRef.current.position.x = lerp(brushRef.current.position.x, 1.72 + e * 2.95, dt);
    }
  });

  const pinionTeeth = useMemo(() => Array.from({ length: 9 }, (_, i) => (i * Math.PI * 2) / 9), []);
  const commSegments = useMemo(() => Array.from({ length: 14 }, (_, i) => (i * Math.PI * 2) / 14), []);
  const fieldPoles = useMemo(() => [0, Math.PI / 2, Math.PI, Math.PI * 1.5], []);

  const makeClick = (id: string) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelectPart(id);
  };

  return (
    <group rotation={[0, -0.35, 0]} position={[0, -0.25, 0]}>
      {/* Front Aluminum Drive Nose Housing (slides left to reveal pinion) */}
      <group ref={noseRef} position={[-1.65, 0, 0]} onClick={makeClick('pinion')}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.72, 0.95, 1.05, 28, 1, true]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} side={THREE.DoubleSide} transparent opacity={explode < 0.15 ? 0.52 : 0.92} />
        </mesh>
        {/* Mounting flange */}
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0.45, 0, 0]}>
          <ringGeometry args={[0.75, 1.15, 28]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.38} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* 3. PINION GEAR & OVERRUNNING CLUTCH */}
      <group ref={pinionRef} position={[-1.35, 0, 0]} onClick={makeClick('pinion')}>
        {/* Splined front shaft */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.14, 0.14, 1.35, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Pinion gear body + 9 real teeth */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.36, 0, 0]} castShadow>
          <cylinderGeometry args={[0.26, 0.26, 0.34, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.88} roughness={0.28} emissive={useEmissive(selectedPart === 'pinion')} emissiveIntensity={0.35} />
        </mesh>
        {pinionTeeth.map((a, i) => (
          <mesh key={i} position={[-0.36, Math.sin(a) * 0.3, Math.cos(a) * 0.3]} rotation={[a, 0, 0]} castShadow>
            <boxGeometry args={[0.32, 0.08, 0.09]} />
            <meshStandardMaterial color="#64748b" metalness={0.9} roughness={0.25} emissive={useEmissive(selectedPart === 'pinion')} emissiveIntensity={0.35} />
          </mesh>
        ))}
        {/* Overrunning Clutch Barrel */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.18, 0, 0]} castShadow>
          <cylinderGeometry args={[0.44, 0.44, 0.46, 28]} />
          <meshStandardMaterial color="#334155" metalness={0.84} roughness={0.34} emissive={useEmissive(selectedPart === 'pinion')} emissiveIntensity={0.35} />
        </mesh>
        {/* Shift collar groove for drive lever */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.52, 0, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.22, 24]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.24} />
        </mesh>
        {explode > 0.3 && (
          <Html position={[0, -0.95, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'pinion' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'pinion' ? '부품 3 (?)' : PART_LABELS.pinion}
            </div>
          </Html>
        )}
      </group>

      {/* 2. DRIVE LEVER (Pivoted Fork Lever) */}
      <group ref={leverRef} position={[-0.92, 0.45, 0]} onClick={makeClick('lever')}>
        <mesh rotation={[0, 0, 0.28]} castShadow>
          <boxGeometry args={[0.12, 1.15, 0.14]} />
          <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.38} emissive={useEmissive(selectedPart === 'lever')} emissiveIntensity={0.4} />
        </mesh>
        {/* Pivot pin */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.34, 16]} />
          <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
        </mesh>
        {explode > 0.3 && (
          <Html position={[0, 0.8, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'lever' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'lever' ? '부품 2 (?)' : PART_LABELS.lever}
            </div>
          </Html>
        )}
      </group>

      {/* 1. SOLENOID SWITCH (Magnetic Switch with B, M, ST Copper Studs) */}
      <group ref={solenoidRef} position={[-0.1, 1.08, 0]} onClick={makeClick('solenoid')}>
        {/* Steel cylinder body */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 1.38, 28]} />
          <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.32} emissive={useEmissive(selectedPart === 'solenoid')} emissiveIntensity={0.35} />
        </mesh>
        {/* Phenolic black terminal cap */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.78, 0, 0]} castShadow>
          <cylinderGeometry args={[0.4, 0.4, 0.24, 24]} />
          <meshStandardMaterial color="#111827" roughness={0.65} />
        </mesh>
        {/* Moving Plunger rod + spring collar sticking out left */}
        <group ref={plungerRef} position={[-0.86, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.14, 0.14, 0.56, 20]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
          </mesh>
          {/* Hook tip engaging drive lever */}
          <mesh position={[-0.28, 0, 0]}>
            <boxGeometry args={[0.12, 0.22, 0.16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.25} />
          </mesh>
        </group>
        {/* Copper B, M, ST Studs */}
        {[
          { y: 0.18, z: 0, color: '#dc2626' },
          { y: -0.18, z: 0, color: '#ea580c' },
          { y: 0, z: 0.22, color: '#f59e0b' },
        ].map((t, idx) => (
          <mesh key={idx} rotation={[0, 0, Math.PI / 2]} position={[0.98, t.y, t.z]}>
            <cylinderGeometry args={[0.045, 0.045, 0.24, 12]} />
            <meshStandardMaterial color={t.color} metalness={0.9} roughness={0.2} />
          </mesh>
        ))}
        {explode > 0.3 && (
          <Html position={[0, 0.72, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'solenoid' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'solenoid' ? '부품 1 (?)' : PART_LABELS.solenoid}
            </div>
          </Html>
        )}
      </group>

      {/* 5. FIELD COIL & YOKE (Dark Steel Housing + 4 Internal Copper Field Coils) */}
      <group ref={fieldRef} position={[0.42, 0, 0]} onClick={makeClick('field')}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[0.88, 0.88, 1.85, 36, 1, true]} />
          <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.38} side={THREE.DoubleSide} emissive={useEmissive(selectedPart === 'field')} emissiveIntensity={0.35} />
        </mesh>
        {/* 4 Internal Copper Field Pole Coils */}
        {fieldPoles.map((a, i) => (
          <mesh
            key={i}
            position={[0, Math.sin(a) * 0.7, Math.cos(a) * 0.7]}
            rotation={[a, 0, 0]}
          >
            <boxGeometry args={[1.15, 0.2, 0.45]} />
            <meshStandardMaterial color="#c2410c" metalness={0.85} roughness={0.26} emissive={useEmissive(selectedPart === 'field')} emissiveIntensity={0.25} />
          </mesh>
        ))}
        {explode > 0.3 && (
          <Html position={[0, -1.25, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'field' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'field' ? '부품 5 (?)' : PART_LABELS.field}
            </div>
          </Html>
        )}
      </group>

      {/* 4. ARMATURE (Shaft + Slotted Iron Core + Copper Windings + Segmented Commutator) */}
      <group ref={armatureRef} position={[0.32, 0, 0]} onClick={makeClick('armature')}>
        {/* Steel Armature Shaft */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.13, 0.13, 2.35, 20]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Laminated Iron Core */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.18, 0, 0]} castShadow>
          <cylinderGeometry args={[0.52, 0.52, 1.05, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.35} emissive={useEmissive(selectedPart === 'armature')} emissiveIntensity={0.3} />
        </mesh>
        {/* Copper Armature End-Windings */}
        <mesh rotation={[0, Math.PI / 2, 0]} position={[-0.75, 0, 0]}>
          <torusGeometry args={[0.38, 0.12, 12, 28]} />
          <meshStandardMaterial color="#d97706" metalness={0.86} roughness={0.25} />
        </mesh>
        <mesh rotation={[0, Math.PI / 2, 0]} position={[0.38, 0, 0]}>
          <torusGeometry args={[0.38, 0.12, 12, 28]} />
          <meshStandardMaterial color="#d97706" metalness={0.86} roughness={0.25} />
        </mesh>
        {/* Segmented Copper Commutator (14 distinct copper bars!) */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.74, 0, 0]}>
          <cylinderGeometry args={[0.29, 0.29, 0.42, 28]} />
          <meshStandardMaterial color="#1f2937" roughness={0.7} />
        </mesh>
        {commSegments.map((a, i) => (
          <mesh key={i} position={[0.74, Math.sin(a) * 0.3, Math.cos(a) * 0.3]} rotation={[a, 0, 0]}>
            <boxGeometry args={[0.4, 0.05, 0.085]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.94} roughness={0.18} emissive={useEmissive(selectedPart === 'armature')} emissiveIntensity={0.25} />
          </mesh>
        ))}
        {explode > 0.3 && (
          <Html position={[0.15, 0.95, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'armature' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'armature' ? '부품 4 (?)' : PART_LABELS.armature}
            </div>
          </Html>
        )}
      </group>

      {/* 6. BRUSH HOLDER & REAR END COVER */}
      <group ref={brushRef} position={[1.72, 0, 0]} onClick={makeClick('brush')}>
        {/* Brush plate */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.18, 0, 0]}>
          <cylinderGeometry args={[0.76, 0.76, 0.08, 32]} />
          <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.4} emissive={useEmissive(selectedPart === 'brush')} emissiveIntensity={0.35} />
        </mesh>
        {/* 4 Carbon Brushes */}
        {fieldPoles.map((a, i) => (
          <mesh key={i} position={[-0.28, Math.sin(a) * 0.42, Math.cos(a) * 0.42]} rotation={[a, 0, 0]}>
            <boxGeometry args={[0.22, 0.16, 0.14]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
        ))}
        {/* Rear End Frame Cover */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0.14, 0, 0]} castShadow>
          <cylinderGeometry args={[0.88, 0.76, 0.48, 32]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.36} emissive={useEmissive(selectedPart === 'brush')} emissiveIntensity={0.35} />
        </mesh>
        {explode > 0.3 && (
          <Html position={[0, -1.25, 0]} center distanceFactor={8}>
            <div className="badge-pill" style={{ background: selectedPart === 'brush' ? '#0284c7' : '#0f172a', color: '#fff', border: '1px solid #38bdf8', whiteSpace: 'nowrap', pointerEvents: 'none' }}>
              {quizHideNames && selectedPart !== 'brush' ? '부품 6 (?)' : PART_LABELS.brush}
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

export const Starter3D: React.FC<Starter3DProps> = (props) => {
  const [camKey, setCamKey] = useState(0);

  return (
    <div style={{ position: 'relative', width: '100%', height: 390, borderRadius: 12, overflow: 'hidden', background: 'radial-gradient(circle at 50% 35%, #1e293b 0%, #090d16 100%)', border: '1px solid #334155' }}>
      <Canvas key={camKey} shadows camera={{ position: [0.5, 2.0, 6.5], fov: 38 }} dpr={[1, 2]}>
        <ambientLight intensity={0.45} />
        <directionalLight position={[6, 8, 6]} intensity={1.8} castShadow />
        <directionalLight position={[-6, 3, -5]} intensity={0.9} color="#93c5fd" />
        <pointLight position={[0, -4, 4]} intensity={0.5} color="#fed7aa" />

        <Environment resolution={256}>
          <Lightformer form="rect" intensity={2.2} position={[0, 5, 2]} scale={[10, 4, 1]} rotation={[Math.PI / 2, 0, 0]} color="#ffffff" />
          <Lightformer form="ring" intensity={1.5} position={[-5, 2, 4]} scale={4} color="#bae6fd" />
          <Lightformer form="rect" intensity={1.2} position={[5, -2, -4]} scale={[6, 4, 1]} color="#fde68a" />
        </Environment>

        <StarterAssembly {...props} />

        <ContactShadows position={[0, -1.75, 0]} opacity={0.45} scale={13} blur={2.4} far={4} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={3.2} maxDistance={12} />
      </Canvas>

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
