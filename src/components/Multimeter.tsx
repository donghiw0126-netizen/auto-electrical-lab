import React, { useEffect, useRef } from 'react';
import { Volume2, RotateCcw, ArrowLeftRight, Sun } from 'lucide-react';
import { DialPosition, MeasurementOutput, MultimeterState } from '../types';
import { playClickSound, setContinuityBeep } from '../utils/audio';

interface MultimeterProps {
  state: MultimeterState;
  onChange: React.Dispatch<React.SetStateAction<MultimeterState>>;
  measurement: MeasurementOutput;
  redLabel?: string;
  blackLabel?: string;
}

const DIAL_ITEMS: {
  id: DialPosition;
  label: string;
  angle: number;
  top: string;
  left: string;
}[] = [
  { id: 'OFF_L', label: 'OFF', angle: 0, top: '62%', left: '1%' },
  { id: 'V', label: 'V⎓', angle: 30, top: '34%', left: '4%' },
  { id: 'mV', label: 'mV', angle: 58, top: '12%', left: '16%' },
  { id: 'OHM_CONT_DIODE', label: 'Ω·🔊·▶|', angle: 90, top: '2%', left: '36%' },
  { id: 'HZ', label: 'Hz%', angle: 118, top: '12%', left: '66%' },
  { id: 'A', label: 'A⎓', angle: 146, top: '34%', left: '78%' },
  { id: 'mA', label: 'mA', angle: 165, top: '50%', left: '78%' },
  { id: 'OFF_R', label: 'OFF', angle: 180, top: '66%', left: '77%' },
];

export const Multimeter: React.FC<MultimeterProps> = ({
  state,
  onChange,
  measurement,
  redLabel,
  blackLabel,
}) => {
  const heldReadingRef = useRef<MeasurementOutput>(measurement);

  if (!state.hold) {
    heldReadingRef.current = measurement;
  }

  const activeOutput = state.hold ? heldReadingRef.current : measurement;
  const isOff = state.dial === 'OFF_L' || state.dial === 'OFF_R';

  // Control real Web Audio continuity beep
  useEffect(() => {
    const shouldBeep = !isOff && Boolean(activeOutput.beep);
    setContinuityBeep(shouldBeep);
    return () => setContinuityBeep(false);
  }, [isOff, activeOutput.beep]);

  const currentDialMeta = DIAL_ITEMS.find((d) => d.id === state.dial) ?? DIAL_ITEMS[0];

  const handleDialSelect = (pos: DialPosition) => {
    playClickSound(520);
    onChange((prev) => ({ ...prev, dial: pos, hold: false }));
  };

  const handleSelectButton = () => {
    if (isOff) return;
    playClickSound(840);
    onChange((prev) => {
      if (prev.dial === 'OHM_CONT_DIODE') {
        const nextOrder =
          prev.ohmSubMode === 'OHM'
            ? 'CONT'
            : prev.ohmSubMode === 'CONT'
            ? 'DIODE'
            : 'OHM';
        return { ...prev, ohmSubMode: nextOrder };
      }
      if (prev.dial === 'V' || prev.dial === 'mV' || prev.dial === 'A' || prev.dial === 'mA') {
        return { ...prev, acDcSubMode: prev.acDcSubMode === 'DC' ? 'AC' : 'DC' };
      }
      return prev;
    });
  };

  const handleHoldButton = () => {
    if (isOff) return;
    playClickSound(760);
    onChange((prev) => ({ ...prev, hold: !prev.hold }));
  };

  const handleBacklight = () => {
    if (isOff) return;
    playClickSound(920);
    onChange((prev) => ({ ...prev, backlight: !prev.backlight }));
  };

  const handleSwapProbes = () => {
    playClickSound(640);
    onChange((prev) => ({
      ...prev,
      redPoint: prev.blackPoint,
      blackPoint: prev.redPoint,
    }));
  };

  const handleClearProbes = () => {
    playClickSound(440);
    onChange((prev) => ({
      ...prev,
      redPoint: null,
      blackPoint: null,
      activeProbe: 'RED',
    }));
  };

  const modeBadge = () => {
    if (isOff) return '';
    if (state.dial === 'OHM_CONT_DIODE') {
      if (state.ohmSubMode === 'OHM') return 'AUTO  Ω (저항)';
      if (state.ohmSubMode === 'CONT') return '🔊 도통 (부저)';
      return '▶| 다이오드';
    }
    if (state.dial === 'HZ') return 'Hz / %';
    return `${state.acDcSubMode}  AUTO`;
  };

  return (
    <div>
      <div className="muller-bumper">
        <div className="muller-body">
          {/* Top Brand Header */}
          <div className="muller-top-bar">
            <span className="muller-logo">MÜLLER 3201</span>
            <span className="muller-cat">
              600V CAT III
              <br />
              1000V CAT II
            </span>
          </div>

          {/* LCD Screen */}
          <div
            className={`muller-lcd ${isOff ? 'off' : ''} ${
              !isOff && state.backlight ? 'backlight' : ''
            }`}
          >
            <div className="lcd-top">
              <span>{modeBadge()}</span>
              <span>
                {state.hold && !isOff ? 'HOLD ' : ''}
                {activeOutput.beep && !isOff ? '🔊' : ''}
              </span>
            </div>
            <div className="lcd-value-row">
              <span className="lcd-digits">
                {isOff ? '8888' : activeOutput.display}
              </span>
              <span className="lcd-unit">{isOff ? '' : activeOutput.unit}</span>
            </div>
          </div>

          {/* Blue HOLD / Backlight & Orange SELECT Buttons */}
          <div className="muller-btn-row">
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="muller-btn muller-btn-blue"
                onClick={handleHoldButton}
                title="측정값 고정 (HOLD)"
              >
                HOLD
              </button>
              <button
                type="button"
                className="muller-btn muller-btn-blue"
                onClick={handleBacklight}
                title="백라이트 켜기/끄기"
                style={{ padding: '5px 7px' }}
              >
                <Sun size={12} />
              </button>
            </div>
            <span style={{ fontSize: 9, color: '#9ca3af', fontWeight: 700 }}>
              AUTO POWER OFF
            </span>
            <button
              type="button"
              className="muller-btn muller-btn-orange"
              onClick={handleSelectButton}
              title="모드 전환 (DC/AC 또는 Ω → 도통 → 다이오드)"
            >
              SELECT
            </button>
          </div>

          {/* Rotary Dial */}
          <div className="dial-area">
            {DIAL_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`dial-label ${state.dial === item.id ? 'selected' : ''}`}
                style={{ top: item.top, left: item.left }}
                onClick={() => handleDialSelect(item.id)}
              >
                {item.label}
              </button>
            ))}

            <div
              className="dial-knob"
              style={{ transform: `rotate(${currentDialMeta.angle}deg)` }}
              onClick={() => {
                const idx = DIAL_ITEMS.findIndex((d) => d.id === state.dial);
                const next = DIAL_ITEMS[(idx + 1) % DIAL_ITEMS.length];
                handleDialSelect(next.id);
              }}
              title="클릭하여 다이얼 회전"
            >
              <div className="dial-bar">
                <div className="dial-pointer" />
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 9.5,
              color: '#cbd5e1',
              marginBottom: 4,
            }}
          >
            <span>6000 COUNTS</span>
            <span style={{ color: '#f5c518', fontWeight: 700 }}>TRUE RMS</span>
          </div>

          {/* Bottom 3 Jacks */}
          <div className="muller-jacks">
            <div
              className="jack-col"
              onClick={() => {
                playClickSound(600);
                onChange((prev) => ({ ...prev, redJack: '10A' }));
              }}
              title="클릭하여 빨간 리드선을 10A 전류 잭으로 이동"
            >
              <span className="jack-label">
                10A
                <br />
                <span style={{ fontSize: 8.5, color: '#9ca3af' }}>FUSED</span>
              </span>
              <div className="jack-socket red-ring">
                {state.redJack === '10A' && <div className="jack-plug red" />}
              </div>
            </div>

            <div className="jack-col" title="검은색(COM) 공통 단자">
              <span className="jack-label">
                COM
                <br />
                <span style={{ fontSize: 8.5, color: '#9ca3af' }}>(-)</span>
              </span>
              <div className="jack-socket black-ring">
                <div className="jack-plug black" />
              </div>
            </div>

            <div
              className="jack-col"
              onClick={() => {
                playClickSound(600);
                onChange((prev) => ({ ...prev, redJack: 'V_OHM' }));
              }}
              title="클릭하여 빨간 리드선을 V/Ω/도통/다이오드 잭으로 이동"
            >
              <span className="jack-label">
                VΩHz▶|
                <br />
                <span style={{ fontSize: 8.5, color: '#9ca3af' }}>mA</span>
              </span>
              <div className="jack-socket red-ring">
                {state.redJack === 'V_OHM' && <div className="jack-plug red" />}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Warning Banner */}
      {!isOff && activeOutput.warning && (
        <div className="warning-banner">⚠️ {activeOutput.warning}</div>
      )}

      {/* Probe Placement Control Card */}
      <div className="card" style={{ padding: '12px 14px', marginTop: 12 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 6,
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>
            프로브 접촉 제어
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={handleSwapProbes}
              title="빨강/검정 프로브 위치 맞바꾸기 (다이오드 역방향 시험에 유용)"
            >
              <ArrowLeftRight size={12} /> 극성반전
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={handleClearProbes}
              title="프로브 모두 떼기"
            >
              <RotateCcw size={12} /> 떼기
            </button>
          </div>
        </div>

        <p style={{ fontSize: 11.5, color: '#94a3b8', marginBottom: 8 }}>
          회로의 원형 단자(A, B, C...)를 클릭하면 선택된 프로브가 접촉합니다.
        </p>

        <div className="probe-selector">
          <button
            type="button"
            className={`probe-btn ${state.activeProbe === 'RED' ? 'red-active' : ''}`}
            onClick={() => onChange((prev) => ({ ...prev, activeProbe: 'RED' }))}
          >
            <div>🔴 빨강 (+)</div>
            <div style={{ fontSize: 11, color: '#f87171', marginTop: 2 }}>
              {redLabel ?? state.redPoint ?? '미접촉'}
            </div>
          </button>

          <button
            type="button"
            className={`probe-btn ${state.activeProbe === 'BLACK' ? 'black-active' : ''}`}
            onClick={() => onChange((prev) => ({ ...prev, activeProbe: 'BLACK' }))}
          >
            <div>⚫ 검정 (COM)</div>
            <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>
              {blackLabel ?? state.blackPoint ?? '미접촉'}
            </div>
          </button>
        </div>

        {!isOff && activeOutput.beep && (
          <div
            style={{
              marginTop: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: '#4ade80',
              fontWeight: 700,
            }}
          >
            <Volume2 size={14} /> 도통 부저음 울리는 중 (삐—)
          </div>
        )}
      </div>
    </div>
  );
};
