import React, { useEffect, useMemo, useState } from 'react';
import { MeasurementOutput, MultimeterState } from '../types';
import { ProbeNode } from '../components/SvgPrimitives';
import { Alternator3D } from '../components/Alternator3D';

type Week13Tab = 'parts' | 'principle' | 'bench' | 'charging';
type BenchPart = 'rotor' | 'stator' | 'diode';

interface Week13Props {
  dmm: MultimeterState;
  onProbeClick: (pointId: string) => void;
  onMeasurementUpdate: (out: MeasurementOutput) => void;
  onResetProbes: () => void;
  onClampUpdate: (amps: number | null, label: string | null) => void;
}

const ALT_PARTS = [
  { id: 'pulley', name: '풀리 (Pulley)', x: 65, desc: '엔진 크랭크축의 회전력을 구동 벨트로 전달받아 로터를 회전시킴' },
  { id: 'front', name: '프론트 하우징 & 베어링', x: 145, desc: '로터 축을 지지하고 발전기 앞쪽을 보호 (분해 전 리어 하우징과 맞춤 표시 필수)' },
  { id: 'rotor', name: '로터 (Rotor / 계자코일)', x: 245, desc: '슬립링을 통해 전류를 받아 전자석(N/S 회전자계)을 형성하며 회전' },
  { id: 'stator', name: '스테이터 (Stator / 3상코일)', x: 345, desc: '로터의 회전자계에 의해 3상 교류(AC) 기전력을 유도하는 고정자' },
  { id: 'diode', name: '다이오드 어셈블리 (정류기)', x: 445, desc: '6개(또는 8개)의 다이오드로 3상 교류(AC)를 직류(DC)로 전파정류' },
  { id: 'reg', name: '브러시 & IC 전압조정기', x: 530, desc: '슬립링에 계자전류를 공급하고 출력 전압을 13.8~14.8V로 일정하게 제어' },
  { id: 'rear', name: '리어 하우징 (Rear Cover)', x: 615, desc: '정류기·전압조정기를 보호하고 B단자 및 커넥터를 지지' },
];

const DISASSEMBLY_STEPS = [
  '1단계: 분해 전 프론트/리어 하우징에 조립 맞춤 표시(마킹)를 한다.',
  '2단계: 풀리 너트를 풀고 풀리와 스페이서를 탈거한다.',
  '3단계: 관통 볼트(스루 볼트) 4개를 풀어 프론트 하우징+로터와 리어 하우징+스테이터를 분리한다.',
  '4단계: 리어 커버를 열고 브러시 홀더 및 IC 전압조정기 고정 나사를 풀어 탈거한다.',
  '5단계: 스테이터 리드선 납땜(또는 볼트)을 분리해 다이오드 어셈블리와 스테이터를 분리한다.',
  '6단계: (조립 역순) 조립 시 브러시를 안쪽으로 밀어 넣고 리어 커버의 핀 구멍에 철사/핀을 꽂아 고정한 뒤 로터를 끼우고 마지막에 핀을 뺀다!',
];

export const Week13: React.FC<Week13Props> = ({
  dmm,
  onProbeClick,
  onMeasurementUpdate,
  onResetProbes,
  onClampUpdate,
}) => {
  const [tab, setTab] = useState<Week13Tab>('parts');

  // Parts tab
  const [selectedPart, setSelectedPart] = useState<string>('rotor');
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [quizHideNames, setQuizHideNames] = useState<boolean>(false);
  const [explode3D, setExplode3D] = useState<number>(0.65);
  const [spinRotor, setSpinRotor] = useState<boolean>(false);

  // Principle tab
  const [rpm, setRpm] = useState<number>(1500);
  const [regActive, setRegActive] = useState<boolean>(true);

  // Bench test tab
  const [benchPart, setBenchPart] = useState<BenchPart>('rotor');
  const [faultMode, setFaultMode] = useState<'NORMAL' | 'FAULT1' | 'FAULT2'>('NORMAL');

  // Charging tab
  const [engineMode, setEngineMode] = useState<'OFF' | 'IDLE' | 'REV'>('IDLE');
  const [loadHeadlight, setLoadHeadlight] = useState(false);
  const [loadAc, setLoadAc] = useState(false);
  const [altFault, setAltFault] = useState(false);
  const [clampAttached, setClampAttached] = useState(true);

  const switchTab = (next: Week13Tab) => {
    setTab(next);
    onResetProbes();
  };

  // Charging calculations
  const chargingStats = useMemo(() => {
    const baseLoadA = (loadHeadlight ? 14.5 : 0) + (loadAc ? 22.0 : 0);
    if (engineMode === 'OFF') {
      const v = 12.62 - baseLoadA * 0.015;
      return { batV: v, altOutA: 0 };
    }
    if (altFault) {
      const v = 12.15 - baseLoadA * 0.025;
      return { batV: v, altOutA: 0.4 };
    }
    const baseAltV = engineMode === 'IDLE' ? 14.25 : 14.48;
    const drop = baseLoadA * (engineMode === 'IDLE' ? 0.012 : 0.005);
    const altOutA = (engineMode === 'IDLE' ? 9.5 : 12.0) + baseLoadA;
    return { batV: baseAltV - drop, altOutA };
  }, [engineMode, loadHeadlight, loadAc, altFault]);

  useEffect(() => {
    if (tab === 'charging') {
      onClampUpdate(
        clampAttached ? chargingStats.altOutA : null,
        clampAttached ? '발전기 B단자 출력선' : null
      );
    } else {
      onClampUpdate(null, null);
    }
  }, [tab, clampAttached, chargingStats.altOutA, onClampUpdate]);

  // Bench & Charging DMM evaluation
  const measurement = useMemo<MeasurementOutput>(() => {
    const isOff = dmm.dial === 'OFF_L' || dmm.dial === 'OFF_R';
    if (isOff) return { display: '8888', unit: '' };

    const r = dmm.redPoint;
    const b = dmm.blackPoint;

    if (tab === 'charging') {
      if (dmm.dial !== 'V' && dmm.dial !== 'mV') {
        return {
          display: 'ERR',
          unit: '',
          warning: '충전전압 측정 시 멀티미터 다이얼을 [V⎓]에 맞추고 배터리 (+), (-) 단자에 병렬 연결하세요.',
        };
      }
      if (dmm.redJack !== 'V_OHM') {
        return { display: 'LEAD', unit: '', warning: '빨간 리드선을 오른쪽 [VΩHz] 잭에 꽂으세요.' };
      }
      if (!r || !b) return { display: '0.00', unit: 'V' };
      const vMap: Record<string, number> = {
        BAT_POS: chargingStats.batV,
        ALT_B: chargingStats.batV + (engineMode !== 'OFF' && !altFault ? 0.08 : 0),
        BAT_NEG: 0,
      };
      const diff = (vMap[r] ?? 0) - (vMap[b] ?? 0);
      return { display: diff.toFixed(2), unit: 'V', rawValue: diff };
    }

    if (tab !== 'bench') {
      return { display: '0.00', unit: dmm.dial === 'V' ? 'V' : 'Ω' };
    }

    // BENCH COMPONENT TESTING
    if (dmm.dial !== 'OHM_CONT_DIODE') {
      return {
        display: '0.00',
        unit: dmm.dial === 'V' ? 'V' : dmm.dial === 'A' ? 'A' : '',
        warning: '단품시험은 전원 분리 후 다이얼을 [Ω · 🔊 · ▶|] 위치에 놓고 SELECT 버튼으로 모드를 선택하세요!',
      };
    }
    if (dmm.redJack !== 'V_OHM') {
      return { display: 'LEAD', unit: '', warning: '빨간 리드선을 오른쪽 [VΩHz] 잭에 꽂으세요.' };
    }
    if (!r || !b) {
      return { display: 'OL', unit: dmm.ohmSubMode === 'DIODE' ? 'V' : 'Ω' };
    }
    if (r === b) {
      return {
        display: dmm.ohmSubMode === 'DIODE' ? '0.00' : '0.1',
        unit: dmm.ohmSubMode === 'DIODE' ? 'V' : 'Ω',
        beep: dmm.ohmSubMode === 'CONT',
      };
    }

    const pair = [r, b].sort().join('-');

    // 1) ROTOR TEST
    if (benchPart === 'rotor') {
      if (pair === 'SR1-SR2') {
        if (faultMode === 'FAULT1') return { display: 'OL', unit: 'Ω' }; // Open rotor coil
        return {
          display: '3.4',
          unit: 'Ω',
          beep: dmm.ohmSubMode === 'CONT',
        };
      }
      if (pair === 'CORE-SR1' || pair === 'CORE-SR2') {
        if (faultMode === 'FAULT2') {
          return { display: '0.4', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' }; // Grounded rotor
        }
        return { display: 'OL', unit: 'Ω' };
      }
      return { display: 'OL', unit: 'Ω' };
    }

    // 2) STATOR TEST
    if (benchPart === 'stator') {
      const coilNodes = ['U', 'V', 'W'];
      if (coilNodes.includes(r) && coilNodes.includes(b)) {
        if (faultMode === 'FAULT1' && (r === 'W' || b === 'W')) {
          return { display: 'OL', unit: 'Ω' }; // W phase open
        }
        return { display: '0.3', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' };
      }
      if (r === 'CORE' || b === 'CORE') {
        if (faultMode === 'FAULT2') {
          return { display: '0.5', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' }; // Grounded stator
        }
        return { display: 'OL', unit: 'Ω' };
      }
      return { display: 'OL', unit: 'Ω' };
    }

    // 3) DIODE ASSEMBLY TEST (Requires Diode mode ▶| ideally, checks polarity!)
    if (benchPart === 'diode') {
      if (dmm.ohmSubMode !== 'DIODE') {
        return {
          display: 'OL',
          unit: 'Ω',
          warning: '다이오드 어셈블리 시험은 주황색 [SELECT] 버튼을 눌러 [▶| 다이오드] 모드로 전환하세요!',
        };
      }
      // Positive diodes: Anode = P1/P2/P3 (stator phases), Cathode = B_OUT (+)
      // Forward bias: Red on P1/P2/P3, Black on B_OUT -> 0.54V
      // Negative diodes: Anode = E_GND (-), Cathode = P1/P2/P3
      // Forward bias: Red on E_GND, Black on P1/P2/P3 -> 0.54V
      const phases = ['P1', 'P2', 'P3'];
      const isPosDiodeFwd = phases.includes(r) && b === 'B_OUT';
      const isPosDiodeRev = r === 'B_OUT' && phases.includes(b);
      const isNegDiodeFwd = r === 'E_GND' && phases.includes(b);
      const isNegDiodeRev = phases.includes(r) && b === 'E_GND';

      // Fault 1: P2 Positive diode shorted (0.00V both ways)
      if (faultMode === 'FAULT1' && ((r === 'P2' && b === 'B_OUT') || (r === 'B_OUT' && b === 'P2'))) {
        return { display: '0.00', unit: 'V', beep: true };
      }
      // Fault 2: P1 Negative diode open (OL both ways)
      if (faultMode === 'FAULT2' && ((r === 'E_GND' && b === 'P1') || (r === 'P1' && b === 'E_GND'))) {
        return { display: 'OL', unit: 'V' };
      }

      if (isPosDiodeFwd || isNegDiodeFwd) {
        return { display: '0.54', unit: 'V' };
      }
      if (isPosDiodeRev || isNegDiodeRev) {
        return { display: 'OL', unit: 'V' };
      }
      return { display: 'OL', unit: 'V' };
    }

    return { display: 'OL', unit: 'Ω' };
  }, [tab, dmm, benchPart, faultMode, chargingStats.batV, engineMode, altFault]);

  useEffect(() => {
    onMeasurementUpdate(measurement);
  }, [measurement, onMeasurementUpdate]);

  const activePartObj = ALT_PARTS.find((p) => p.id === selectedPart) ?? ALT_PARTS[0];

  return (
    <div className="workspace">
      <div className="sub-tabs">
        <button className={`sub-tab ${tab === 'parts' ? 'active' : ''}`} onClick={() => switchTab('parts')}>
          ⑤ 구성부품 & 분해/조립
        </button>
        <button className={`sub-tab ${tab === 'principle' ? 'active' : ''}`} onClick={() => switchTab('principle')}>
          ⑥ AC발전기 작동원리
        </button>
        <button className={`sub-tab ${tab === 'bench' ? 'active' : ''}`} onClick={() => switchTab('bench')}>
          ⑦ 로터·스테이터·다이오드 단품시험
        </button>
        <button className={`sub-tab ${tab === 'charging' ? 'active' : ''}`} onClick={() => switchTab('charging')}>
          ⑧ 충전전압 & 충전전류 측정
        </button>
      </div>

      {/* TAB 1: PARTS & DISASSEMBLY */}
      {tab === 'parts' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">AC 발전기 구성부품 & 분해/조립 과정 (과제 5번)</h2>
              <p className="card-subtitle">각 부품을 클릭해 명칭과 역할을 확인하고, 하단 분해/조립 순서를 복기해 보세요.</p>
            </div>
            <button
              className={`btn ${quizHideNames ? 'active-amber' : ''}`}
              onClick={() => setQuizHideNames(!quizHideNames)}
            >
              {quizHideNames ? '명칭 다시 보기' : '명칭 가리기 (암기 퀴즈)'}
            </button>
          </div>

          <div className="controls-bar">
            <label style={{ fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              3D 분해도: <span className="mono" style={{ color: '#38bdf8' }}>{Math.round(explode3D * 100)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={explode3D}
                onChange={(e) => setExplode3D(Number(e.target.value))}
                style={{ width: 150 }}
              />
            </label>
            <button className="btn" onClick={() => setExplode3D(0)}>완전 조립</button>
            <button className="btn active-blue" onClick={() => setExplode3D(1)}>완전 분해</button>
            <button className={`btn ${spinRotor ? 'active-on' : ''}`} onClick={() => setSpinRotor(!spinRotor)}>
              {spinRotor ? '⏹ 로터 정지' : '🔄 로터 회전'}
            </button>
          </div>

          <Alternator3D
            selectedPart={selectedPart}
            onSelectPart={setSelectedPart}
            explode={explode3D}
            quizHideNames={quizHideNames}
            spinRotor={spinRotor}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {ALT_PARTS.map((p, i) => (
              <button
                key={p.id}
                className={`btn ${selectedPart === p.id ? 'active-blue' : ''}`}
                style={{ padding: '5px 10px', fontSize: 12 }}
                onClick={() => setSelectedPart(p.id)}
              >
                {quizHideNames && selectedPart !== p.id ? `부품 ${i + 1} (?)` : p.name.split(' (')[0]}
              </button>
            ))}
          </div>

          <div className="study-note" style={{ marginTop: 12 }}>
            <h4>🔍 선택된 부품: {activePartObj.name}</h4>
            <p>{activePartObj.desc}</p>
          </div>

          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13.5, fontWeight: 700 }}>🔧 분해 / 조립 절차 복기 (단계 이동 시 3D 연동)</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn"
                  disabled={stepIdx === 0}
                  onClick={() => {
                    const next = Math.max(0, stepIdx - 1);
                    setStepIdx(next);
                    const stepExplode = [0, 0.25, 0.55, 0.78, 1.0, 0.15][next] ?? 0.5;
                    const stepPart = ['front', 'pulley', 'rotor', 'reg', 'diode', 'reg'][next] ?? 'rotor';
                    setExplode3D(stepExplode);
                    setSelectedPart(stepPart);
                  }}
                >
                  이전 단계
                </button>
                <button
                  className="btn active-blue"
                  disabled={stepIdx === DISASSEMBLY_STEPS.length - 1}
                  onClick={() => {
                    const next = Math.min(DISASSEMBLY_STEPS.length - 1, stepIdx + 1);
                    setStepIdx(next);
                    const stepExplode = [0, 0.25, 0.55, 0.78, 1.0, 0.15][next] ?? 0.5;
                    const stepPart = ['front', 'pulley', 'rotor', 'reg', 'diode', 'reg'][next] ?? 'rotor';
                    setExplode3D(stepExplode);
                    setSelectedPart(stepPart);
                  }}
                >
                  다음 단계 ({stepIdx + 1}/{DISASSEMBLY_STEPS.length})
                </button>
              </div>
            </div>
            <div style={{ background: '#0f172a', padding: '12px 14px', borderRadius: 10, border: '1px solid #38bdf8', fontSize: 13.5, fontWeight: 600 }}>
              {DISASSEMBLY_STEPS[stepIdx]}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OPERATING PRINCIPLE */}
      {tab === 'principle' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">AC 발전기 작동원리 (교류발생 → 정류 → 전압조정) (과제 6번)</h2>
              <p className="card-subtitle">RPM과 IC 전압조정기 작동을 바꿔보며 3상 교류가 직류 14.2V로 바뀌는 흐름을 확인하세요.</p>
            </div>
          </div>

          <div className="controls-bar">
            <label style={{ fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              엔진 RPM: <span className="mono" style={{ color: '#38bdf8' }}>{rpm} rpm</span>
              <input
                type="range"
                min={600}
                max={4000}
                step={200}
                value={rpm}
                onChange={(e) => setRpm(Number(e.target.value))}
              />
            </label>
            <button className={`btn ${regActive ? 'active-on' : 'active-danger'}`} onClick={() => setRegActive(!regActive)}>
              IC 전압조정기: {regActive ? '정상 작동 (14.2V 제어)' : '고장 (과충전 발생)'}
            </button>
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 680 265" width="100%" style={{ display: 'block', maxHeight: 280 }}>
              {/* Block 1: Rotor */}
              <rect x={20} y={40} width={135} height={110} rx={10} fill="#fef3c7" stroke="#d97706" strokeWidth={2.5} />
              <text x={87} y={66} textAnchor="middle" fontSize={13} fontWeight={800} fill="#92400e">① 로터 (계자)</text>
              <text x={87} y={88} textAnchor="middle" fontSize={11} fill="#78350f">엔진 벨트 회전</text>
              <text x={87} y={106} textAnchor="middle" fontSize={11} fill="#78350f">N/S 회전자계 형성</text>
              <text x={87} y={132} textAnchor="middle" fontSize={11} fontWeight={700} fill="#b45309">{rpm} RPM</text>

              {/* Arrow 1->2 */}
              <path d="M 155 95 L 188 95" stroke="#d97706" strokeWidth={3} />
              <polygon points="188,89 200,95 188,101" fill="#d97706" />

              {/* Block 2: Stator */}
              <rect x={200} y={40} width={145} height={110} rx={10} fill="#ffedd5" stroke="#ea580c" strokeWidth={2.5} />
              <text x={272} y={66} textAnchor="middle" fontSize={13} fontWeight={800} fill="#9a3412">② 스테이터 (3상)</text>
              <text x={272} y={86} textAnchor="middle" fontSize={11} fill="#7c2d12">전자유도법칙 (U,V,W)</text>
              {/* 3-phase AC sine wave */}
              <path d="M 218 122 Q 232 98 246 122 T 274 122 T 302 122 T 328 122" stroke="#ea580c" strokeWidth={2.2} fill="none" />
              <path d="M 225 122 Q 239 98 253 122 T 281 122 T 309 122" stroke="#0284c7" strokeWidth={1.6} fill="none" strokeDasharray="3 2" />
              <text x={272} y={142} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#c2410c">3상 교류(AC) 발생</text>

              {/* Arrow 2->3 */}
              <path d="M 345 95 L 378 95" stroke="#ea580c" strokeWidth={3} />
              <polygon points="378,89 390,95 378,101" fill="#ea580c" />

              {/* Block 3: Diode Assembly */}
              <rect x={390} y={40} width={135} height={110} rx={10} fill="#dcfce7" stroke="#16a34a" strokeWidth={2.5} />
              <text x={457} y={66} textAnchor="middle" fontSize={13} fontWeight={800} fill="#166534">③ 정류기 (6다이오드)</text>
              <text x={457} y={86} textAnchor="middle" fontSize={11} fill="#14532d">(+)3개, (-)3개 정류</text>
              {/* Rectified DC ripple wave */}
              <path d="M 410 125 Q 422 104 434 125 Q 446 104 458 125 Q 470 104 482 125 Q 494 104 506 125" stroke="#16a34a" strokeWidth={2.4} fill="none" />
              <text x={457} y={142} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#15803d">교류(AC) → 직류(DC)</text>

              {/* Arrow 3->4 */}
              <path d="M 525 95 L 555 95" stroke="#16a34a" strokeWidth={3} />
              <polygon points="555,89 567,95 555,101" fill="#16a34a" />

              {/* Block 4: Battery / Output */}
              <rect x={567} y={40} width={96} height={110} rx={10} fill={regActive ? '#e0f2fe' : '#fee2e2'} stroke={regActive ? '#0284c7' : '#dc2626'} strokeWidth={2.5} />
              <text x={615} y={68} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#0f172a">B단자 출력</text>
              <text x={615} y={108} textAnchor="middle" fontSize={20} fontWeight={800} fill={regActive ? '#0369a1' : '#dc2626'}>
                {regActive ? '14.2V' : `${(12.2 + (rpm / 4000) * 6.5).toFixed(1)}V`}
              </text>
              <text x={615} y={136} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={regActive ? '#0284c7' : '#dc2626'}>
                {regActive ? '정상 충전' : '과전압 위험!'}
              </text>

              {/* Feedback loop: IC Voltage Regulator */}
              <rect x={190} y={182} width={310} height={64} rx={10} fill="#f3e8ff" stroke="#7e22ce" strokeWidth={2.5} />
              <text x={345} y={206} textAnchor="middle" fontSize={13} fontWeight={800} fill="#581c87">
                ④ IC 전압조정기 (Voltage Regulator)
              </text>
              <text x={345} y={228} textAnchor="middle" fontSize={11.5} fill="#6b21a8">
                출력전압이 14.5V 초과 시 로터 계자전류를 차단(OFF)하여 일정 전압 유지
              </text>

              {/* Feedback arrows */}
              <path d="M 615 150 L 615 214 L 500 214" stroke="#7e22ce" strokeWidth={2.5} fill="none" strokeDasharray="5 3" />
              <path d="M 190 214 L 87 214 L 87 150" stroke="#7e22ce" strokeWidth={2.5} fill="none" />
              <polygon points="81,162 87,150 93,162" fill="#7e22ce" />
            </svg>
          </div>
        </div>
      )}

      {/* TAB 3: BENCH COMPONENT TESTS */}
      {tab === 'bench' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">발전기 단품시험 시뮬레이터 (과제 7번)</h2>
              <p className="card-subtitle">
                로터·스테이터는 <b>Ω / 🔊도통</b>, 다이오드는 주황색 SELECT 버튼으로 <b>▶| 다이오드 모드</b>를 선택해 찍어보세요.
              </p>
            </div>
          </div>

          <div className="controls-bar">
            <button
              className={`btn ${benchPart === 'rotor' ? 'active-blue' : ''}`}
              onClick={() => { setBenchPart('rotor'); setFaultMode('NORMAL'); onResetProbes(); }}
            >
              1. 로터 (Rotor)
            </button>
            <button
              className={`btn ${benchPart === 'stator' ? 'active-blue' : ''}`}
              onClick={() => { setBenchPart('stator'); setFaultMode('NORMAL'); onResetProbes(); }}
            >
              2. 스테이터 (Stator)
            </button>
            <button
              className={`btn ${benchPart === 'diode' ? 'active-blue' : ''}`}
              onClick={() => { setBenchPart('diode'); setFaultMode('NORMAL'); onResetProbes(); }}
            >
              3. 다이오드 어셈블리
            </button>

            <span style={{ marginLeft: 'auto', fontSize: 12, color: '#94a3b8' }}>상태:</span>
            <button className={`btn ${faultMode === 'NORMAL' ? 'active-on' : ''}`} onClick={() => setFaultMode('NORMAL')}>
              정상품
            </button>
            <button className={`btn ${faultMode === 'FAULT1' ? 'active-danger' : ''}`} onClick={() => setFaultMode('FAULT1')}>
              {benchPart === 'rotor' ? '불량(코일 단선)' : benchPart === 'stator' ? '불량(W상 단선)' : '불량(P2+ 단락)'}
            </button>
            <button className={`btn ${faultMode === 'FAULT2' ? 'active-danger' : ''}`} onClick={() => setFaultMode('FAULT2')}>
              {benchPart === 'rotor' ? '불량(철심 접지)' : benchPart === 'stator' ? '불량(코어 접지)' : '불량(P1- 단선)'}
            </button>
          </div>

          <div className="circuit-board lab-mat">
            <svg viewBox="0 0 640 250" width="100%" style={{ display: 'block', maxHeight: 260 }}>
              {benchPart === 'rotor' && (
                <g>
                  <text x={320} y={28} textAnchor="middle" fontSize={14} fontWeight={800} fill="#fef08a">
                    로터 단품시험: ① 슬립링1↔슬립링2 저항(2~5Ω) / ② 슬립링↔철심 절연(OL)
                  </text>
                  {/* Shaft */}
                  <rect x={80} y={115} width={480} height={22} rx={4} fill="#94a3b8" stroke="#0f172a" strokeWidth={2} />
                  {/* Claw pole iron core */}
                  <rect x={165} y={62} width={170} height={128} rx={16} fill="#64748b" stroke="#0f172a" strokeWidth={2.5} />
                  <rect x={190} y={78} width={120} height={96} rx={8} fill="#b45309" stroke="#78350f" strokeWidth={2} />
                  <text x={250} y={130} textAnchor="middle" fontSize={12} fontWeight={800} fill="#fef3c7">로터 철심 & 코일</text>
                  {/* Slip rings */}
                  <rect x={410} y={98} width={28} height={56} rx={4} fill="#f59e0b" stroke="#0f172a" strokeWidth={2} />
                  <rect x={465} y={98} width={28} height={56} rx={4} fill="#f59e0b" stroke="#0f172a" strokeWidth={2} />

                  <ProbeNode id="CORE" label="철심" x={250} y={76} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} darkBg />
                  <ProbeNode id="SR1" label="링1" x={424} y={126} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                  <ProbeNode id="SR2" label="링2" x={479} y={126} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                </g>
              )}

              {benchPart === 'stator' && (
                <g>
                  <text x={320} y={28} textAnchor="middle" fontSize={14} fontWeight={800} fill="#fef08a">
                    스테이터 단품시험: ① U-V-W 코일 간 도통(≈0.3Ω, 삐-) / ② 코일↔코어 절연(OL)
                  </text>
                  {/* Stator ring */}
                  <circle cx={260} cy={135} r={82} fill="#64748b" stroke="#0f172a" strokeWidth={3} />
                  <circle cx={260} cy={135} r={58} fill="#ea580c" stroke="#7c2d12" strokeWidth={2.5} />
                  <circle cx={260} cy={135} r={38} fill="#1f4f3f" stroke="#0f172a" strokeWidth={2} />
                  <text x={260} y={140} textAnchor="middle" fontSize={12} fontWeight={800} fill="#e2e8f0">스테이터</text>

                  {/* 3-phase lead wires */}
                  <path d="M 332 95 L 440 75" stroke="#f97316" strokeWidth={4} />
                  <path d="M 342 135 L 440 135" stroke="#f97316" strokeWidth={4} />
                  <path d="M 332 175 L 440 195" stroke="#f97316" strokeWidth={4} />

                  <ProbeNode id="CORE" label="코어" x={198} y={135} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} darkBg />
                  <ProbeNode id="U" label="U상" x={455} y={75} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                  <ProbeNode id="V" label="V상" x={455} y={135} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                  <ProbeNode id="W" label="W상" x={455} y={195} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                </g>
              )}

              {benchPart === 'diode' && (
                <g>
                  <text x={320} y={26} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#fef08a">
                    다이오드 어셈블리 시험 (▶| 모드): 정방향 ≈ 0.54V / 역방향 OL (극성반전 버튼 활용!)
                  </text>
                  {/* Positive heat sink plate */}
                  <rect x={70} y={55} width={140} height={155} rx={12} fill="#7f1d1d" stroke="#ef4444" strokeWidth={2.5} />
                  <text x={140} y={78} textAnchor="middle" fontSize={12} fontWeight={800} fill="#fecaca">(+)측 방열판 (B단자)</text>

                  {/* Negative heat sink plate */}
                  <rect x={430} y={55} width={140} height={155} rx={12} fill="#1e293b" stroke="#94a3b8" strokeWidth={2.5} />
                  <text x={500} y={78} textAnchor="middle" fontSize={12} fontWeight={800} fill="#e2e8f0">(-)측 방열판 (접지 E)</text>

                  {/* 3 Phase terminals in center with diode arrows */}
                  {['P1', 'P2', 'P3'].map((p, idx) => {
                    const cy = 95 + idx * 50;
                    return (
                      <g key={p}>
                        {/* Positive diode: P -> B_OUT */}
                        <line x1={210} y1={cy} x2={300} y2={cy} stroke="#f87171" strokeWidth={2.5} />
                        <polygon points={`265,${cy - 7} 250,${cy} 265,${cy + 7}`} fill="#f87171" />
                        <line x1={249} y1={cy - 8} x2={249} y2={cy + 8} stroke="#f87171" strokeWidth={2.5} />
                        {/* Negative diode: E_GND -> P */}
                        <line x1={340} y1={cy} x2={430} y2={cy} stroke="#94a3b8" strokeWidth={2.5} />
                        <polygon points={`395,${cy - 7} 380,${cy} 395,${cy + 7}`} fill="#94a3b8" />
                        <line x1={379} y1={cy - 8} x2={379} y2={cy + 8} stroke="#94a3b8" strokeWidth={2.5} />
                        <ProbeNode id={p} label={p} x={320} y={cy} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={16} darkBg />
                      </g>
                    );
                  })}

                  <ProbeNode id="B_OUT" label="B+" x={140} y={145} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={20} darkBg />
                  <ProbeNode id="E_GND" label="E-" x={500} y={145} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={20} darkBg />
                </g>
              )}
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>📘 단품시험 정상 기준값 요약</h4>
            <ul>
              <li><b>로터</b>: 슬립링 간 저항 <b>약 2~5Ω</b> (단선 시 OL) / 슬립링-철심 간 <b>OL (절연 정상)</b></li>
              <li><b>스테이터</b>: 3상 코일 단자(U-V-W) 간 <b>도통 (약 0.1~0.5Ω, 부저음)</b> / 코일-코어 간 <b>OL (절연 정상)</b></li>
              <li><b>다이오드 어셈블리</b>: 6개 다이오드 각각 <b>한쪽 방향만 도통(≈0.5~0.7V)</b>, 반대 방향은 <b>OL</b>이어야 정상 (양방향 0V면 단락, 양방향 OL이면 단선)</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: CHARGING VOLTAGE & CURRENT */}
      {tab === 'charging' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">발전기 충전전압 & 충전전류 측정 (과제 8번)</h2>
              <p className="card-subtitle">
                멀티미터(<b>V⎓</b>)로 배터리 단자 전압을, 오른쪽 <b>클램프 미터</b>로 발전기 B단자 출력 전류를 측정해 보세요.
              </p>
            </div>
          </div>

          <div className="controls-bar">
            <button className={`btn ${engineMode === 'OFF' ? 'active-blue' : ''}`} onClick={() => setEngineMode('OFF')}>
              시동 OFF
            </button>
            <button className={`btn ${engineMode === 'IDLE' ? 'active-on' : ''}`} onClick={() => setEngineMode('IDLE')}>
              공회전 (800rpm)
            </button>
            <button className={`btn ${engineMode === 'REV' ? 'active-on' : ''}`} onClick={() => setEngineMode('REV')}>
              가속 (2000rpm)
            </button>
            <button className={`btn ${loadHeadlight ? 'active-amber' : ''}`} onClick={() => setLoadHeadlight(!loadHeadlight)}>
              전조등 {loadHeadlight ? 'ON' : 'OFF'}
            </button>
            <button className={`btn ${loadAc ? 'active-amber' : ''}`} onClick={() => setLoadAc(!loadAc)}>
              에어컨/블로워 {loadAc ? 'ON' : 'OFF'}
            </button>
            <button className={`btn ${altFault ? 'active-danger' : ''}`} onClick={() => setAltFault(!altFault)}>
              발전기: {altFault ? '고장(미충전)' : '정상'}
            </button>
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 640 230" width="100%" style={{ display: 'block', maxHeight: 240 }}>
              {/* Battery Box */}
              <rect x={45} y={60} width={160} height={115} rx={10} fill="#1e293b" stroke="#0f172a" strokeWidth={2.5} />
              <text x={125} y={125} textAnchor="middle" fontSize={14} fontWeight={800} fill="#f8fafc">12V 배터리</text>
              <text x={125} y={148} textAnchor="middle" fontSize={11} fill="#94a3b8">
                {engineMode === 'OFF' ? '무부하/대기 상태' : altFault ? '방전 중 (충전불가)' : '충전 중'}
              </text>

              {/* Alternator Box */}
              <rect x={425} y={55} width={170} height={125} rx={14} fill="#cbd5e1" stroke="#334155" strokeWidth={2.5} />
              <text x={510} y={108} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0f172a">AC 발전기</text>
              <text x={510} y={130} textAnchor="middle" fontSize={12} fontWeight={700} fill={engineMode === 'OFF' ? '#64748b' : '#15803d'}>
                {engineMode === 'OFF' ? '정지 (0 RPM)' : engineMode === 'IDLE' ? '회전 중 (800 RPM)' : '고속 회전 (2000 RPM)'}
              </text>
              <text x={510} y={152} textAnchor="middle" fontSize={11} fill="#475569">
                부하: {(loadHeadlight ? 14.5 : 0) + (loadAc ? 22 : 0)}A
              </text>

              {/* Heavy B+ cable */}
              <path d="M 165 60 L 165 34 L 460 34 L 460 55" stroke="#dc2626" strokeWidth={6} fill="none" />
              {engineMode !== 'OFF' && !altFault && (
                <path className="current-flow" d="M 460 55 L 460 34 L 165 34 L 165 60" stroke="#fef08a" strokeWidth={3} fill="none" />
              )}

              {/* Clickable Clamp Jaw on B+ cable */}
              <g onClick={() => setClampAttached(!clampAttached)} style={{ cursor: 'pointer' }}>
                <rect
                  x={275}
                  y={14}
                  width={90}
                  height={40}
                  rx={8}
                  fill={clampAttached ? 'rgba(245, 158, 11, 0.25)' : 'rgba(148, 163, 184, 0.2)'}
                  stroke={clampAttached ? '#d97706' : '#64748b'}
                  strokeWidth={2.5}
                  strokeDasharray={clampAttached ? undefined : '4 3'}
                />
                <text x={320} y={69} textAnchor="middle" fontSize={11} fontWeight={800} fill={clampAttached ? '#b45309' : '#475569'}>
                  {clampAttached ? '클램프 집게 장착됨 (클릭해 해제)' : '여기를 클릭해 클램프 장착'}
                </text>
              </g>

              {/* Ground strap */}
              <path d="M 85 175 L 85 205 L 510 205 L 510 180" stroke="#1e293b" strokeWidth={4} fill="none" />

              <ProbeNode id="BAT_POS" label="배터리+" x={165} y={62} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} />
              <ProbeNode id="BAT_NEG" label="배터리-" x={85} y={62} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} />
              <ProbeNode id="ALT_B" label="B단자" x={460} y={62} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} />
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>📘 과제 8번 핵심 정리: 충전전압 & 충전전류 측정</h4>
            <ul>
              <li><b>충전전압 측정</b>: 멀티미터를 <b>DC V</b>로 맞추고 배터리 (+)·(-) 단자에 병렬 연결. 시동 전 <b>약 12.6V</b>, 시동 후 공회전/2000rpm에서 <b>13.8~14.8V</b>이면 정상.</li>
              <li><b>충전전류 측정</b>: 출력 전류가 수십 A에 달하므로 일반 멀티미터(10A) 대신 <b>클램프 미터(DC 전류)</b>를 발전기 <b>B단자 굵은 배선</b>에 걸어 측정. 전조등·에어컨 등 전기부하를 켤수록 충전전류가 크게 상승해야 정상.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
