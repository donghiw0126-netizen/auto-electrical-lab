import React, { useEffect, useMemo, useState } from 'react';
import { MeasurementOutput, MultimeterState } from '../types';
import { ProbeNode } from '../components/SvgPrimitives';
import { Starter3D } from '../components/Starter3D';

type Week14Tab = 'parts' | 'principle' | 'bench' | 'cranking';
type BenchPart = 'solenoid' | 'armature' | 'field';

interface Week14Props {
  dmm: MultimeterState;
  onProbeClick: (pointId: string) => void;
  onMeasurementUpdate: (out: MeasurementOutput) => void;
  onResetProbes: () => void;
  onClampUpdate: (amps: number | null, label: string | null) => void;
}

const STARTER_PARTS = [
  { id: 'solenoid', name: '솔레노이드 스위치 (마그네틱 스위치)', x: 250, y: 58, desc: '흡인코일과 유지코일로 구성되어 피니언 기어를 밀어내고(치합) 주접점(B-M)을 닫아 대전류를 통전시킴' },
  { id: 'lever', name: '드라이브 레버 (Drive Lever)', x: 168, y: 120, desc: '솔레노이드 플런저의 직선 운동을 지렛대 원리로 피니언 기어에 전달' },
  { id: 'pinion', name: '피니언 기어 & 오버러닝 클러치', x: 96, y: 162, desc: '엔진 플라이휠 링기어와 치합하여 크랭크축을 회전시키며, 시동 후 엔진 회전력이 모터로 역전달되는 것을 차단' },
  { id: 'armature', name: '아마추어 (전기차 & 정류자)', x: 320, y: 162, desc: '필드코일 자계 속에서 전류가 흐를 때 플레밍의 왼손 법칙으로 강한 회전 토크를 발생시키는 회전자' },
  { id: 'field', name: '필드코일 & 요크 (계자)', x: 320, y: 215, desc: '요크 내부에 고정되어 대전류가 흐를 때 강력한 N/S 자계를 형성 (영구자석식도 있음)' },
  { id: 'brush', name: '브러시 홀더 (Brush Holder)', x: 475, y: 162, desc: '회전하는 아마추어 정류자에 미끄럼 접촉하여 전류를 공급 (+브러시 절연, -브러시 접지)' },
];

const STARTER_STEPS = [
  '1단계: 솔레노이드 스위치의 M단자 리드선(필드코일 연결선) 너트를 풀어 분리한다.',
  '2단계: 솔레노이드 스위치 고정 볼트를 풀어 드라이브 레버 고리에서 플런저를 분리한다.',
  '3단계: 리어 엔드 프레임 관통 볼트(스루 볼트)를 풀어 브러시 홀더와 요크(필드코일)를 분리한다.',
  '4단계: 요크 내부에서 아마추어(정류자)를 조심스럽게 빼낸다.',
  '5단계: 드라이브 하우징에서 드라이브 레버와 피니언 기어(오버러닝 클러치)를 탈거한다.',
  '6단계: (조립 역순) 베어링·피니언 슬라인에 그리스를 소량 도포하고, 브러시 스프링을 벌려 정류자에 안착시킨 뒤 조립한다.',
];

const PRINCIPLE_STAGES = [
  {
    step: 1,
    title: '① 시동키 START (흡인 + 유지코일 여자)',
    desc: '시동키를 START로 돌리면 ST단자로 12V가 공급되어 흡인코일(ST→M→모터→접지)과 유지코일(ST→몸체접지)이 동시에 여자됩니다. 강한 자력으로 플런저가 오른쪽으로 당겨집니다.',
    plungerShift: 14,
    pinionShift: 16,
    contactClosed: false,
    motorSpin: false,
  },
  {
    step: 2,
    title: '② 피니언 치합 & 주접점(B-M) 닫힘',
    desc: '플런저가 끝까지 이동하면서 드라이브 레버를 밀어 피니언 기어가 엔진 플라이휠 링기어에 완전히 물립니다. 동시에 플런저 끝의 접점판이 B단자와 M단자를 닫습니다.',
    plungerShift: 28,
    pinionShift: 34,
    contactClosed: true,
    motorSpin: false,
  },
  {
    step: 3,
    title: '③ 대전류 통전 & 모터 회전 (흡인코일 소자)',
    desc: '배터리 대전류(100~200A)가 B→M→필드코일→아마추어로 흘러 강력한 회전력을 발생시킵니다. 이때 ST와 M의 전위가 같아져 흡인코일은 소자되고, 유지코일만으로 치합을 유지합니다.',
    plungerShift: 28,
    pinionShift: 34,
    contactClosed: true,
    motorSpin: true,
  },
  {
    step: 4,
    title: '④ 시동키 복귀 & 피니언 해제',
    desc: '엔진 시동 후 키를 놓으면 주접점이 열리고, 흡인코일과 유지코일에 반대 방향 전류가 흘러 자력이 상쇄·소멸됩니다. 리턴 스프링의 힘으로 피니언이 원위치로 복귀합니다.',
    plungerShift: 0,
    pinionShift: 0,
    contactClosed: false,
    motorSpin: false,
  },
];

export const Week14: React.FC<Week14Props> = ({
  dmm,
  onProbeClick,
  onMeasurementUpdate,
  onResetProbes,
  onClampUpdate,
}) => {
  const [tab, setTab] = useState<Week14Tab>('parts');

  // Parts tab
  const [selectedPart, setSelectedPart] = useState<string>('solenoid');
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [quizHideNames, setQuizHideNames] = useState<boolean>(false);
  const [explode3D, setExplode3D] = useState<number>(0.65);
  const [spinMotor, setSpinMotor] = useState<boolean>(false);
  const [actuateSolenoid, setActuateSolenoid] = useState<boolean>(true);

  // Principle tab
  const [stageIdx, setStageIdx] = useState<number>(0);

  // Bench tab
  const [benchPart, setBenchPart] = useState<BenchPart>('solenoid');
  const [faultMode, setFaultMode] = useState<'NORMAL' | 'FAULT1' | 'FAULT2'>('NORMAL');
  // Solenoid 12V jumper test state
  const [solTestMode, setSolTestMode] = useState<'IDLE' | 'PULL_IN' | 'HOLD_IN' | 'RETURN'>('IDLE');

  // Cranking tab
  const [cranking, setCranking] = useState<boolean>(false);
  const [crankCondition, setCrankCondition] = useState<'NORMAL' | 'WEAK_BAT' | 'HIGH_DRAW'>('NORMAL');
  const [clampAttached, setClampAttached] = useState<boolean>(true);

  const switchTab = (next: Week14Tab) => {
    setTab(next);
    onResetProbes();
  };

  // Cranking physics
  const crankStats = useMemo(() => {
    if (!cranking) {
      const restV = crankCondition === 'WEAK_BAT' ? 11.85 : 12.62;
      return { batV: restV, starterBV: restV, crankA: 0 };
    }
    if (crankCondition === 'WEAK_BAT') {
      return { batV: 8.15, starterBV: 7.9, crankA: 108.5 };
    }
    if (crankCondition === 'HIGH_DRAW') {
      return { batV: 7.8, starterBV: 7.1, crankA: 312.0 };
    }
    return { batV: 10.45, starterBV: 10.18, crankA: 146.5 };
  }, [cranking, crankCondition]);

  useEffect(() => {
    if (tab === 'cranking') {
      onClampUpdate(
        clampAttached ? crankStats.crankA : null,
        clampAttached ? '시동모터 B+ 대전류 케이블' : null
      );
    } else {
      onClampUpdate(null, null);
    }
  }, [tab, clampAttached, crankStats.crankA, onClampUpdate]);

  // Solenoid pinion extension during jumper test
  const solPinionExtended = useMemo(() => {
    if (faultMode === 'FAULT1') return false; // Pull-in coil open -> never pulls in
    if (solTestMode === 'PULL_IN') return true;
    if (solTestMode === 'HOLD_IN') return faultMode !== 'FAULT2'; // Hold-in open -> drops back!
    return false;
  }, [solTestMode, faultMode]);

  // DMM evaluation
  const measurement = useMemo<MeasurementOutput>(() => {
    const isOff = dmm.dial === 'OFF_L' || dmm.dial === 'OFF_R';
    if (isOff) return { display: '8888', unit: '' };

    const r = dmm.redPoint;
    const b = dmm.blackPoint;

    if (tab === 'cranking') {
      if (dmm.dial !== 'V' && dmm.dial !== 'mV') {
        return {
          display: 'ERR',
          unit: '',
          warning: '시동모터 소모전압 측정 시 멀티미터를 [V⎓] 모드로 두고 배터리 (+)/(-) 단자에 연결하세요.',
        };
      }
      if (dmm.redJack !== 'V_OHM') {
        return { display: 'LEAD', unit: '', warning: '빨간 리드선을 오른쪽 [VΩHz] 잭에 꽂으세요.' };
      }
      if (!r || !b) return { display: '0.00', unit: 'V' };
      const vMap: Record<string, number> = {
        BAT_POS: crankStats.batV,
        START_B: crankStats.starterBV,
        BAT_NEG: 0,
      };
      const diff = (vMap[r] ?? 0) - (vMap[b] ?? 0);
      return { display: diff.toFixed(2), unit: 'V', rawValue: diff };
    }

    if (tab !== 'bench') {
      return { display: '0.00', unit: dmm.dial === 'V' ? 'V' : 'Ω' };
    }

    // Bench component testing
    if (dmm.dial !== 'OHM_CONT_DIODE') {
      return {
        display: '0.00',
        unit: '',
        warning: '단품시험은 다이얼을 [Ω · 🔊 · ▶|] 위치에 놓고 측정하세요.',
      };
    }
    if (dmm.redJack !== 'V_OHM') {
      return { display: 'LEAD', unit: '', warning: '빨간 리드선을 오른쪽 [VΩHz] 잭에 꽂으세요.' };
    }
    if (!r || !b) return { display: 'OL', unit: 'Ω' };
    if (r === b) return { display: '0.1', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' };

    const pair = [r, b].sort().join('-');

    if (benchPart === 'solenoid') {
      if (solTestMode === 'PULL_IN' || solTestMode === 'HOLD_IN') {
        return {
          display: 'ERR',
          unit: 'Ω',
          warning: '12V 점퍼선이 연결된 상태에서는 저항 측정을 하지 마세요! [점퍼선 해제] 후 측정하세요.',
        };
      }
      if (pair === 'M-ST') {
        if (faultMode === 'FAULT1') return { display: 'OL', unit: 'Ω' }; // Pull-in open
        return { display: '0.5', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' };
      }
      if (pair === 'BODY-ST') {
        if (faultMode === 'FAULT2') return { display: 'OL', unit: 'Ω' }; // Hold-in open
        return { display: '1.1', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' };
      }
      if (pair === 'B-M') {
        return { display: 'OL', unit: 'Ω' }; // Main contact open at rest
      }
      return { display: 'OL', unit: 'Ω' };
    }

    if (benchPart === 'armature') {
      const segs = ['SEG1', 'SEG2', 'SEG3'];
      if (segs.includes(r) && segs.includes(b)) {
        if (faultMode === 'FAULT1' && (r === 'SEG3' || b === 'SEG3')) {
          return { display: 'OL', unit: 'Ω' }; // Open commutator segment
        }
        return { display: '0.2', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' };
      }
      if (r === 'SHAFT' || b === 'SHAFT') {
        if (faultMode === 'FAULT2') {
          return { display: '0.4', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' }; // Grounded armature
        }
        return { display: 'OL', unit: 'Ω' };
      }
      return { display: 'OL', unit: 'Ω' };
    }

    if (benchPart === 'field') {
      if (pair === 'BRUSH-LEAD') {
        if (faultMode === 'FAULT1') return { display: 'OL', unit: 'Ω' }; // Open field coil
        return { display: '0.3', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' };
      }
      if (r === 'YOKE' || b === 'YOKE') {
        if (faultMode === 'FAULT2') {
          return { display: '0.5', unit: 'Ω', beep: dmm.ohmSubMode === 'CONT' }; // Grounded to yoke
        }
        return { display: 'OL', unit: 'Ω' };
      }
      return { display: 'OL', unit: 'Ω' };
    }

    return { display: 'OL', unit: 'Ω' };
  }, [tab, dmm, benchPart, faultMode, solTestMode, crankStats.batV, crankStats.starterBV]);

  useEffect(() => {
    onMeasurementUpdate(measurement);
  }, [measurement, onMeasurementUpdate]);

  const activePartObj = STARTER_PARTS.find((p) => p.id === selectedPart) ?? STARTER_PARTS[0];
  const currentStage = PRINCIPLE_STAGES[stageIdx];

  return (
    <div className="workspace">
      <div className="sub-tabs">
        <button className={`sub-tab ${tab === 'parts' ? 'active' : ''}`} onClick={() => switchTab('parts')}>
          ⑨ 구성부품 & 분해/조립
        </button>
        <button className={`sub-tab ${tab === 'principle' ? 'active' : ''}`} onClick={() => switchTab('principle')}>
          ⑩ 시동모터 작동원리
        </button>
        <button className={`sub-tab ${tab === 'bench' ? 'active' : ''}`} onClick={() => switchTab('bench')}>
          ⑪ 솔레노이드·아마추어·필드 단품시험
        </button>
        <button className={`sub-tab ${tab === 'cranking' ? 'active' : ''}`} onClick={() => switchTab('cranking')}>
          ⑫ 소모전압 & 소모전류 측정
        </button>
      </div>

      {/* TAB 1: PARTS */}
      {tab === 'parts' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">시동모터 구성부품 & 분해/조립 과정 (과제 9번)</h2>
              <p className="card-subtitle">부품을 클릭하여 명칭과 역할을 복기하고, 하단 분해/조립 순서를 확인하세요.</p>
            </div>
            <button className={`btn ${quizHideNames ? 'active-amber' : ''}`} onClick={() => setQuizHideNames(!quizHideNames)}>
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
            <button className={`btn ${actuateSolenoid ? 'active-amber' : ''}`} onClick={() => setActuateSolenoid(!actuateSolenoid)}>
              {actuateSolenoid ? '⏹ 솔레노이드 왕복 정지' : '⚡ 솔레노이드 왕복 작동'}
            </button>
            <button className={`btn ${spinMotor ? 'active-on' : ''}`} onClick={() => setSpinMotor(!spinMotor)}>
              {spinMotor ? '⏹ 모터 정지' : '🔄 아마추어·피니언 회전'}
            </button>
          </div>

          <Starter3D
            selectedPart={selectedPart}
            onSelectPart={setSelectedPart}
            explode={explode3D}
            quizHideNames={quizHideNames}
            spinMotor={spinMotor}
            actuateSolenoid={actuateSolenoid}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {STARTER_PARTS.map((p, i) => (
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
                    const stepExplode = [0.05, 0.3, 0.55, 0.8, 1.0, 0.15][next] ?? 0.5;
                    const stepPart = ['solenoid', 'solenoid', 'brush', 'armature', 'pinion', 'brush'][next] ?? 'solenoid';
                    setExplode3D(stepExplode);
                    setSelectedPart(stepPart);
                  }}
                >
                  이전 단계
                </button>
                <button
                  className="btn active-blue"
                  disabled={stepIdx === STARTER_STEPS.length - 1}
                  onClick={() => {
                    const next = Math.min(STARTER_STEPS.length - 1, stepIdx + 1);
                    setStepIdx(next);
                    const stepExplode = [0.05, 0.3, 0.55, 0.8, 1.0, 0.15][next] ?? 0.5;
                    const stepPart = ['solenoid', 'solenoid', 'brush', 'armature', 'pinion', 'brush'][next] ?? 'solenoid';
                    setExplode3D(stepExplode);
                    setSelectedPart(stepPart);
                  }}
                >
                  다음 단계 ({stepIdx + 1}/{STARTER_STEPS.length})
                </button>
              </div>
            </div>
            <div style={{ background: '#0f172a', padding: '12px 14px', borderRadius: 10, border: '1px solid #38bdf8', fontSize: 13.5, fontWeight: 600 }}>
              {STARTER_STEPS[stepIdx]}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 4-STAGE PRINCIPLE */}
      {tab === 'principle' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">시동모터 작동원리 4단계 시뮬레이션 (과제 10번)</h2>
              <p className="card-subtitle">단계를 순서대로 누르며 흡인/유지코일, 피니언 치합, 주접점(B-M) 닫힘 과정을 확인하세요.</p>
            </div>
          </div>

          <div className="controls-bar">
            {PRINCIPLE_STAGES.map((st, idx) => (
              <button
                key={st.step}
                className={`btn ${stageIdx === idx ? 'active-blue' : ''}`}
                onClick={() => setStageIdx(idx)}
              >
                {st.step}단계: {st.step === 1 ? 'START 여자' : st.step === 2 ? '치합 & 접점' : st.step === 3 ? '모터 회전' : '키 복귀'}
              </button>
            ))}
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 660 255" width="100%" style={{ display: 'block', maxHeight: 270 }}>
              {/* Flywheel Ring Gear on left */}
              <rect x={28} y={108} width={22} height={115} rx={4} fill="#475569" stroke="#0f172a" strokeWidth={2} />
              <text x={39} y={98} textAnchor="middle" fontSize={11} fontWeight={800} fill="#334155">링기어</text>

              {/* Solenoid Body */}
              <rect x={200} y={32} width={205} height={74} rx={10} fill="#e2e8f0" stroke="#334155" strokeWidth={2.5} />
              <text x={285} y={24} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0f172a">
                솔레노이드 (흡인코일 + 유지코일)
              </text>

              {/* Coils highlight */}
              <rect
                x={216}
                y={40}
                width={118}
                height={14}
                rx={3}
                fill={stageIdx === 0 || stageIdx === 1 ? '#f97316' : '#94a3b8'}
              />
              <text x={275} y={51} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#fff">
                흡인코일 {stageIdx === 0 || stageIdx === 1 ? '(여자)' : '(소자)'}
              </text>
              <rect
                x={216}
                y={84}
                width={118}
                height={14}
                rx={3}
                fill={stageIdx <= 2 ? '#0284c7' : '#94a3b8'}
              />
              <text x={275} y={95} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#fff">
                유지코일 {stageIdx <= 2 ? '(여자)' : '(소자)'}
              </text>

              {/* Moving Plunger */}
              <g style={{ transition: 'transform 0.35s ease', transform: `translateX(${currentStage.plungerShift}px)` }}>
                <rect x={210} y={60} width={115} height={18} rx={4} fill="#334155" />
                <line x1={325} y1={69} x2={358} y2={69} stroke="#0f172a" strokeWidth={4} />
                {/* Contact Plate */}
                <rect x={358} y={50} width={8} height={38} rx={2} fill="#f59e0b" stroke="#78350f" strokeWidth={1.5} />
              </g>

              {/* Main Contacts B & M */}
              <circle cx={395} cy={55} r={6} fill={currentStage.contactClosed ? '#16a34a' : '#dc2626'} />
              <text x={418} y={59} fontSize={11.5} fontWeight={800} fill="#dc2626">B (+12V)</text>
              <circle cx={395} cy={83} r={6} fill={currentStage.contactClosed ? '#16a34a' : '#475569'} />
              <text x={418} y={87} fontSize={11.5} fontWeight={800} fill="#0f172a">M (모터)</text>

              {/* Drive Lever */}
              <line
                x1={210 + currentStage.plungerShift}
                y1={69}
                x2={135 - currentStage.pinionShift}
                y2={166}
                stroke="#475569"
                strokeWidth={7}
                strokeLinecap="round"
              />
              <circle cx={176} cy={118} r={6} fill="#0f172a" />

              {/* Moving Pinion Gear */}
              <g style={{ transition: 'transform 0.35s ease', transform: `translateX(${-currentStage.pinionShift}px)` }}>
                <rect x={92} y={142} width={44} height={48} rx={4} fill="#0284c7" stroke="#0f172a" strokeWidth={2} />
                <text x={114} y={170} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#fff">피니언</text>
              </g>

              {/* Motor Body */}
              <rect x={200} y={132} width={220} height={82} rx={12} fill={currentStage.motorSpin ? '#fef08a' : '#cbd5e1'} stroke="#0f172a" strokeWidth={2.5} />
              <text x={310} y={170} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0f172a">
                {currentStage.motorSpin ? '⚡ 시동모터 고속 회전! (150A)' : '시동모터 (대기)'}
              </text>
              <text x={310} y={194} textAnchor="middle" fontSize={11} fill="#475569">
                필드코일 + 아마추어 직권 결선
              </text>

              {/* Heavy current path when spinning */}
              {currentStage.motorSpin && (
                <path className="current-flow" d="M 395 83 L 455 83 L 455 172 L 420 172" stroke="#ef4444" strokeWidth={4} fill="none" />
              )}

              {/* Battery block on right */}
              <rect x={505} y={120} width={120} height={85} rx={10} fill="#1e293b" />
              <text x={565} y={160} textAnchor="middle" fontSize={13} fontWeight={800} fill="#f8fafc">12V 배터리</text>
              <text x={565} y={182} textAnchor="middle" fontSize={11} fill="#38bdf8">ST / B 전원공급</text>
              <path d="M 565 120 L 565 55 L 472 55" stroke="#dc2626" strokeWidth={3} fill="none" />
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>{currentStage.title}</h4>
            <p>{currentStage.desc}</p>
          </div>
        </div>
      )}

      {/* TAB 3: BENCH COMPONENT TESTS */}
      {tab === 'bench' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">시동모터 단품시험 시뮬레이터 (과제 11번)</h2>
              <p className="card-subtitle">
                솔레노이드(12V 점퍼선 흡인·유지·복귀 시험 + 저항)와 아마추어·필드코일(Ω/도통 절연시험)을 연습하세요.
              </p>
            </div>
          </div>

          <div className="controls-bar">
            <button
              className={`btn ${benchPart === 'solenoid' ? 'active-blue' : ''}`}
              onClick={() => { setBenchPart('solenoid'); setFaultMode('NORMAL'); setSolTestMode('IDLE'); onResetProbes(); }}
            >
              1. 솔레노이드 스위치
            </button>
            <button
              className={`btn ${benchPart === 'armature' ? 'active-blue' : ''}`}
              onClick={() => { setBenchPart('armature'); setFaultMode('NORMAL'); onResetProbes(); }}
            >
              2. 아마추어 (정류자)
            </button>
            <button
              className={`btn ${benchPart === 'field' ? 'active-blue' : ''}`}
              onClick={() => { setBenchPart('field'); setFaultMode('NORMAL'); onResetProbes(); }}
            >
              3. 필드코일 (요크)
            </button>

            <span style={{ marginLeft: 'auto', fontSize: 12, color: '#94a3b8' }}>상태:</span>
            <button className={`btn ${faultMode === 'NORMAL' ? 'active-on' : ''}`} onClick={() => setFaultMode('NORMAL')}>
              정상품
            </button>
            <button className={`btn ${faultMode === 'FAULT1' ? 'active-danger' : ''}`} onClick={() => setFaultMode('FAULT1')}>
              {benchPart === 'solenoid' ? '불량(흡인코일 단선)' : benchPart === 'armature' ? '불량(정류자 단선)' : '불량(코일 단선)'}
            </button>
            <button className={`btn ${faultMode === 'FAULT2' ? 'active-danger' : ''}`} onClick={() => setFaultMode('FAULT2')}>
              {benchPart === 'solenoid' ? '불량(유지코일 단선)' : benchPart === 'armature' ? '불량(축 접지단락)' : '불량(요크 접지단락)'}
            </button>
          </div>

          {benchPart === 'solenoid' && (
            <div className="controls-bar" style={{ background: '#172554', borderColor: '#1d4ed8' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#93c5fd' }}>⚡ 12V 보조배터리 점퍼선 시험:</span>
              <button className={`btn ${solTestMode === 'IDLE' ? 'active-blue' : ''}`} onClick={() => setSolTestMode('IDLE')}>
                점퍼선 해제 (Ω측정)
              </button>
              <button className={`btn ${solTestMode === 'PULL_IN' ? 'active-amber' : ''}`} onClick={() => setSolTestMode('PULL_IN')}>
                ① 흡인시험 (ST+, M-, 몸체-)
              </button>
              <button className={`btn ${solTestMode === 'HOLD_IN' ? 'active-amber' : ''}`} onClick={() => setSolTestMode('HOLD_IN')}>
                ② 유지시험 (M- 분리)
              </button>
              <button className={`btn ${solTestMode === 'RETURN' ? 'active-amber' : ''}`} onClick={() => setSolTestMode('RETURN')}>
                ③ 복귀시험 (몸체- 분리)
              </button>
            </div>
          )}

          <div className="circuit-board lab-mat">
            <svg viewBox="0 0 640 245" width="100%" style={{ display: 'block', maxHeight: 255 }}>
              {benchPart === 'solenoid' && (
                <g>
                  <text x={320} y={26} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#fef08a">
                    솔레노이드 스위치 시험 — 피니언 동작: {solPinionExtended ? '✅ 튀어나옴 (작동)' : '⬜ 원위치 (해제)'}
                  </text>
                  {/* Pinion moving */}
                  <g style={{ transition: 'transform 0.25s ease', transform: `translateX(${solPinionExtended ? -42 : 0}px)` }}>
                    <rect x={110} y={102} width={58} height={54} rx={6} fill={solPinionExtended ? '#22c55e' : '#64748b'} stroke="#0f172a" strokeWidth={2.5} />
                    <text x={139} y={133} textAnchor="middle" fontSize={11} fontWeight={800} fill="#fff">피니언</text>
                  </g>
                  {/* Solenoid housing */}
                  <rect x={210} y={76} width={220} height={106} rx={14} fill="#334155" stroke="#94a3b8" strokeWidth={2.5} />
                  <text x={320} y={134} textAnchor="middle" fontSize={13} fontWeight={800} fill="#e2e8f0">솔레노이드 몸체</text>

                  <ProbeNode id="BODY" label="몸체" x={255} y={100} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} darkBg />
                  <ProbeNode id="B" label="B" x={450} y={88} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                  <ProbeNode id="ST" label="ST" x={485} y={130} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                  <ProbeNode id="M" label="M" x={450} y={172} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={17} darkBg />
                </g>
              )}

              {benchPart === 'armature' && (
                <g>
                  <text x={320} y={26} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#fef08a">
                    아마추어 시험: ① 정류자 편(1-2-3) 간 도통(≈0.2Ω) / ② 정류자↔축(철심) 절연(OL)
                  </text>
                  <rect x={70} y={118} width={500} height={22} rx={4} fill="#94a3b8" stroke="#0f172a" strokeWidth={2} />
                  <rect x={150} y={66} width={190} height={126} rx={12} fill="#b45309" stroke="#0f172a" strokeWidth={2.5} />
                  <text x={245} y={134} textAnchor="middle" fontSize={13} fontWeight={800} fill="#fef3c7">아마추어 코어 & 코일</text>
                  {/* Commutator segments */}
                  <rect x={395} y={82} width={96} height={94} rx={6} fill="#f59e0b" stroke="#0f172a" strokeWidth={2.5} />
                  <line x1={395} y1={113} x2={491} y2={113} stroke="#78350f" strokeWidth={2} />
                  <line x1={395} y1={145} x2={491} y2={145} stroke="#78350f" strokeWidth={2} />

                  <ProbeNode id="SHAFT" label="축" x={115} y={129} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} darkBg />
                  <ProbeNode id="SEG1" label="편1" x={443} y={97} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={15} darkBg />
                  <ProbeNode id="SEG2" label="편2" x={443} y={129} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={15} darkBg />
                  <ProbeNode id="SEG3" label="편3" x={443} y={161} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={15} darkBg />
                </g>
              )}

              {benchPart === 'field' && (
                <g>
                  <text x={320} y={26} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#fef08a">
                    필드코일 시험: ① 입력리드↔브러시 도통(≈0.3Ω) / ② 코일↔요크(몸체) 절연(OL)
                  </text>
                  <circle cx={310} cy={135} r={82} fill="#475569" stroke="#0f172a" strokeWidth={3} />
                  <circle cx={310} cy={135} r={60} fill="#ea580c" stroke="#7c2d12" strokeWidth={2.5} />
                  <circle cx={310} cy={135} r={38} fill="#1f4f3f" stroke="#0f172a" strokeWidth={2} />
                  <text x={310} y={140} textAnchor="middle" fontSize={12} fontWeight={800} fill="#e2e8f0">요크/필드</text>

                  <line x1={230} y1={135} x2={155} y2={135} stroke="#f97316" strokeWidth={5} />
                  <line x1={390} y1={135} x2={465} y2={135} stroke="#f97316" strokeWidth={5} />

                  <ProbeNode id="LEAD" label="리드" x={145} y={135} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} darkBg />
                  <ProbeNode id="YOKE" label="요크" x={310} y={66} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} darkBg />
                  <ProbeNode id="BRUSH" label="브러시" x={475} y={135} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={19} darkBg />
                </g>
              )}
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>📘 시동모터 단품시험 판정 기준</h4>
            <ul>
              <li><b>솔레노이드 스위치</b>: ① 흡인시험(ST+, M-, 몸체-) 시 피니언 돌출 ② 유지시험(M- 분리) 시 돌출 상태 유지 ③ 복귀시험(몸체- 분리) 시 즉시 복귀해야 정상 (단, 통전은 3~5초 이내!).</li>
              <li><b>아마추어</b>: 정류자 편끼리 모두 <b>도통(삐-)</b>, 정류자↔철심(축) 간은 <b>절연(OL)</b>이어야 정상.</li>
              <li><b>필드코일</b>: 입력 리드선↔(+)브러시 간 <b>도통(삐-)</b>, 브러시↔요크(몸체) 간 <b>절연(OL)</b>이어야 정상.</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: CRANKING VOLTAGE & CURRENT */}
      {tab === 'cranking' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">시동모터 소모전압 & 소모전류 측정 (과제 12번)</h2>
              <p className="card-subtitle">
                크랭킹(START) 상태에서 멀티미터(<b>V⎓</b>)로 배터리 전압 강하를, <b>클램프 미터</b>로 시동 소모전류를 측정하세요.
              </p>
            </div>
          </div>

          <div className="controls-bar">
            <button className={`btn ${cranking ? 'active-danger' : 'active-on'}`} onClick={() => setCranking(!cranking)}>
              {cranking ? '⏹ 크랭킹 중지 (KEY ON)' : '🔑 크랭킹 시작 (START)'}
            </button>
            <button className={`btn ${crankCondition === 'NORMAL' ? 'active-blue' : ''}`} onClick={() => setCrankCondition('NORMAL')}>
              정상 상태
            </button>
            <button className={`btn ${crankCondition === 'WEAK_BAT' ? 'active-amber' : ''}`} onClick={() => setCrankCondition('WEAK_BAT')}>
              배터리 노후/방전
            </button>
            <button className={`btn ${crankCondition === 'HIGH_DRAW' ? 'active-danger' : ''}`} onClick={() => setCrankCondition('HIGH_DRAW')}>
              시동모터 과전류(구속)
            </button>
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 640 230" width="100%" style={{ display: 'block', maxHeight: 240 }}>
              {/* Battery */}
              <rect x={45} y={60} width={160} height={115} rx={10} fill="#1e293b" stroke="#0f172a" strokeWidth={2.5} />
              <text x={125} y={125} textAnchor="middle" fontSize={14} fontWeight={800} fill="#f8fafc">12V 배터리</text>
              <text x={125} y={148} textAnchor="middle" fontSize={11} fill={cranking ? '#fbbf24' : '#94a3b8'}>
                {cranking ? '크랭킹 부하 인가 중!' : '대기 상태'}
              </text>

              {/* Starter Motor */}
              <rect x={425} y={55} width={175} height={125} rx={14} fill={cranking ? '#fef08a' : '#cbd5e1'} stroke="#334155" strokeWidth={2.5} />
              <text x={512} y={108} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0f172a">시동모터</text>
              <text x={512} y={132} textAnchor="middle" fontSize={12} fontWeight={700} fill={cranking ? '#dc2626' : '#64748b'}>
                {cranking ? '⚡ 크랭킹 회전 중!' : '정지'}
              </text>

              {/* Thick B+ Cable */}
              <path d="M 165 60 L 165 34 L 460 34 L 460 55" stroke="#dc2626" strokeWidth={7} fill="none" />
              {cranking && (
                <path className="current-flow" d="M 165 60 L 165 34 L 460 34 L 460 55" stroke="#fef08a" strokeWidth={3.5} fill="none" />
              )}

              {/* Clickable Clamp on starter cable */}
              <g onClick={() => setClampAttached(!clampAttached)} style={{ cursor: 'pointer' }}>
                <rect
                  x={272}
                  y={14}
                  width={96}
                  height={40}
                  rx={8}
                  fill={clampAttached ? 'rgba(245, 158, 11, 0.25)' : 'rgba(148, 163, 184, 0.2)'}
                  stroke={clampAttached ? '#d97706' : '#64748b'}
                  strokeWidth={2.5}
                />
                <text x={320} y={69} textAnchor="middle" fontSize={11} fontWeight={800} fill={clampAttached ? '#b45309' : '#475569'}>
                  {clampAttached ? '클램프 장착됨 (DC 400A)' : '클릭해 클램프 장착'}
                </text>
              </g>

              {/* Ground */}
              <path d="M 85 175 L 85 205 L 512 205 L 512 180" stroke="#1e293b" strokeWidth={5} fill="none" />

              <ProbeNode id="BAT_POS" label="배터리+" x={165} y={62} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} />
              <ProbeNode id="BAT_NEG" label="배터리-" x={85} y={62} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} />
              <ProbeNode id="START_B" label="모터B" x={460} y={62} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} radius={18} />
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>📘 과제 12번 핵심 정리: 시동모터 소모전압 & 소모전류 측정</h4>
            <ul>
              <li><b>소모전압 (크랭킹 전압)</b>: 연료/점화를 차단(또는 시동 순간)한 크랭킹 상태에서 배터리 양단 전압이 <b>9.6V 이상</b> 유지되어야 정상 (9.6V 미만이면 배터리 방전 또는 시동모터 과부하).</li>
              <li><b>배선 전압 강하</b>: 크랭킹 중 <code>배터리(+) ↔ 시동모터 B단자</code> 전압 강하가 <b>0.5V 이하</b>여야 정상.</li>
              <li><b>소모전류</b>: 시동 시 100~200A의 대전류가 흐르므로 반드시 <b>클램프 미터(DC 400A 이상)</b>를 시동모터 굵은 (+)케이블에 걸어 측정.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
