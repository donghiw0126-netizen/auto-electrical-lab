import React, { useCallback, useState } from 'react';
import { BookOpen, Cpu, Gauge, Zap } from 'lucide-react';
import { MeasurementOutput, MultimeterState } from './types';
import { Multimeter } from './components/Multimeter';
import { ClampMeter } from './components/ClampMeter';
import { Week11 } from './modules/Week11';
import { Week13 } from './modules/Week13';
import { Week14 } from './modules/Week14';
import { playClickSound } from './utils/audio';

type ActiveWeek = 'W11' | 'W13' | 'W14';

export function App() {
  const [week, setWeek] = useState<ActiveWeek>('W11');
  const [showDmmGuide, setShowDmmGuide] = useState(false);

  const [dmm, setDmm] = useState<MultimeterState>({
    dial: 'V',
    ohmSubMode: 'OHM',
    acDcSubMode: 'DC',
    redJack: 'V_OHM',
    hold: false,
    backlight: false,
    activeProbe: 'RED',
    redPoint: null,
    blackPoint: null,
  });

  const [measurement, setMeasurement] = useState<MeasurementOutput>({
    display: '0.00',
    unit: 'V',
  });

  const [clampData, setClampData] = useState<{ amps: number | null; label: string | null }>({
    amps: null,
    label: null,
  });

  const handleProbeClick = useCallback((pointId: string) => {
    playClickSound(780);
    setDmm((prev) => {
      if (prev.activeProbe === 'RED') {
        return { ...prev, redPoint: pointId, activeProbe: 'BLACK' };
      } else {
        return { ...prev, blackPoint: pointId, activeProbe: 'RED' };
      }
    });
  }, []);

  const handleResetProbes = useCallback(() => {
    setDmm((prev) => ({
      ...prev,
      redPoint: null,
      blackPoint: null,
      activeProbe: 'RED',
    }));
  }, []);

  const handleMeasurementUpdate = useCallback((out: MeasurementOutput) => {
    setMeasurement(out);
  }, []);

  const handleClampUpdate = useCallback((amps: number | null, label: string | null) => {
    setClampData((prev) =>
      prev.amps === amps && prev.label === label ? prev : { amps, label }
    );
  }, []);

  const switchWeek = (next: ActiveWeek) => {
    setWeek(next);
    handleResetProbes();
    setClampData({ amps: null, label: null });
  };

  return (
    <div>
      <header className="app-header">
        <div className="brand">
          <span className="brand-badge">MÜLLER 3201</span>
          <div>
            <h1>자동차 전장회로 멀티미터 실습실</h1>
            <p>11주차(직렬·병렬·릴레이) · 13주차(AC 발전기) · 14주차(시동모터) 자습용 시뮬레이터</p>
          </div>
        </div>

        <div className="week-tabs">
          <button
            className={`week-tab ${week === 'W11' ? 'active' : ''}`}
            onClick={() => switchWeek('W11')}
          >
            <Zap size={15} /> 11주차: 기본회로 & 릴레이
          </button>
          <button
            className={`week-tab ${week === 'W13' ? 'active' : ''}`}
            onClick={() => switchWeek('W13')}
          >
            <Gauge size={15} /> 13주차: AC 발전기
          </button>
          <button
            className={`week-tab ${week === 'W14' ? 'active' : ''}`}
            onClick={() => switchWeek('W14')}
          >
            <Cpu size={15} /> 14주차: 시동모터
          </button>
          <button
            className={`btn ${showDmmGuide ? 'active-amber' : ''}`}
            onClick={() => setShowDmmGuide(!showDmmGuide)}
          >
            <BookOpen size={14} /> 멀티미터 사용법 (과제 2번)
          </button>
        </div>
      </header>

      {showDmmGuide && (
        <div style={{ maxWidth: 1480, margin: '14px auto 0', padding: '0 24px' }}>
          <div className="card" style={{ borderColor: '#f59e0b' }}>
            <div className="card-header" style={{ marginBottom: 8 }}>
              <h3 className="card-title">📘 디지털 멀티미터 (MÜLLER 3201) 사용법 & 측정 원칙 (과제 2번 정리)</h3>
              <button className="btn" onClick={() => setShowDmmGuide(false)}>닫기</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, fontSize: 13, color: '#cbd5e1' }}>
              <div className="study-note">
                <h4>1. 전압(V⎓) 측정 — 병렬 연결</h4>
                <ul>
                  <li>빨간 리드선 → <b>[VΩHz] 잭</b>, 검은 리드선 → <b>[COM] 잭</b></li>
                  <li>다이얼을 <b>V⎓</b>에 맞추고 측정할 두 단자(예: A↔B)에 <b>병렬</b>로 접촉</li>
                  <li>내부저항이 매우 커서(≈10MΩ) 회로에 영향을 주지 않음</li>
                </ul>
              </div>
              <div className="study-note" style={{ borderLeftColor: '#f59e0b' }}>
                <h4>2. 전류(A⎓) 측정 — 직렬 연결</h4>
                <ul>
                  <li>빨간 리드선 → <b>[10A] 잭</b>으로 이동, 다이얼은 <b>A⎓</b></li>
                  <li>반드시 <b>회로를 끊고 전류계를 직렬</b>로 삽입 (병렬 연결 시 퓨즈 단선!)</li>
                  <li>발전기·시동모터 등 10A 초과 대전류는 <b>클램프 미터</b> 사용</li>
                </ul>
              </div>
              <div className="study-note" style={{ borderLeftColor: '#22c55e' }}>
                <h4>3. 저항(Ω) · 도통(🔊) · 다이오드(▶|)</h4>
                <ul>
                  <li><b>반드시 전원을 차단(부품 탈거)</b>한 상태에서 측정</li>
                  <li>다이얼을 <b>Ω·🔊·▶|</b>에 두고 주황색 <b>[SELECT]</b> 버튼으로 세부 모드 전환</li>
                  <li>도통 시 저항이 낮으면 <b>삐— 부저음</b>, 다이오드는 정방향 ≈0.5V / 역방향 OL</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="main-layout">
        {/* Left: Active Week Lab */}
        <div>
          {week === 'W11' && (
            <Week11
              dmm={dmm}
              onProbeClick={handleProbeClick}
              onMeasurementUpdate={handleMeasurementUpdate}
              onResetProbes={handleResetProbes}
            />
          )}
          {week === 'W13' && (
            <Week13
              dmm={dmm}
              onProbeClick={handleProbeClick}
              onMeasurementUpdate={handleMeasurementUpdate}
              onResetProbes={handleResetProbes}
              onClampUpdate={handleClampUpdate}
            />
          )}
          {week === 'W14' && (
            <Week14
              dmm={dmm}
              onProbeClick={handleProbeClick}
              onMeasurementUpdate={handleMeasurementUpdate}
              onResetProbes={handleResetProbes}
              onClampUpdate={handleClampUpdate}
            />
          )}
        </div>

        {/* Right: MÜLLER 3201 + Clamp Meter Dock */}
        <aside className="instrument-dock">
          <Multimeter
            state={dmm}
            onChange={setDmm}
            measurement={measurement}
          />
          {clampData.label !== null && (
            <ClampMeter
              title="DC 클램프 미터 (후크메타)"
              currentAmps={clampData.amps}
              attachedLabel={clampData.label}
              hint="10A를 초과하는 발전기 충전전류 및 시동모터 크랭킹 전류는 배선을 끊지 않고 클램프로 측정합니다."
            />
          )}
        </aside>
      </main>
    </div>
  );
}

export default App;
