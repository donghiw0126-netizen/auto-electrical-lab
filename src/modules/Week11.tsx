import React, { useEffect, useMemo, useState } from 'react';
import { MeasurementOutput, MultimeterState } from '../types';
import {
  measureEquivalentResistance,
  ResistorElement,
  solveDCCircuit,
  VoltageSourceElement,
} from '../utils/circuitSolver';
import {
  BatterySymbol,
  GroundSymbol,
  LampSymbol,
  ProbeNode,
  SwitchSymbol,
} from '../components/SvgPrimitives';

type Week11Tab = 'fig1' | 'fig3' | 'series_cur' | 'parallel' | 'relay';

interface Week11Props {
  dmm: MultimeterState;
  onProbeClick: (pointId: string) => void;
  onMeasurementUpdate: (out: MeasurementOutput) => void;
  onResetProbes: () => void;
}

const V_BAT = 12.6;
const R_BAT_INT = 0.04; // realistic battery internal resistance -> slight drop under load
const R_DMM_VOLT = 10_000_000; // 10MΩ real digital multimeter input impedance

export const Week11: React.FC<Week11Props> = ({
  dmm,
  onProbeClick,
  onMeasurementUpdate,
  onResetProbes,
}) => {
  const [tab, setTab] = useState<Week11Tab>('fig1');

  // Fig 1 state
  const [fig1Sw, setFig1Sw] = useState(false);
  const [fig1Records, setFig1Records] = useState<Record<string, string>>({});
  const [showAnswers, setShowAnswers] = useState(false);

  // Fig 3 state
  const [fig3Sw, setFig3Sw] = useState(false);
  const [fig3Fault, setFig3Fault] = useState<'NONE' | 'L1_OPEN' | 'L2_OPEN'>('L1_OPEN');
  const [fig3Records, setFig3Records] = useState<Record<string, string>>({});

  // Series current state
  const [serCurPos, setSerCurPos] = useState<'CD' | 'B' | 'A'>('CD');
  const [serCurSw, setSerCurSw] = useState(true);

  // Parallel state
  const [parMode, setParMode] = useState<'VOLT' | 'CURR'>('VOLT');
  const [parSw, setParSw] = useState(false);
  const [parFault, setParFault] = useState<'NONE' | 'L1_OPEN' | 'L2_OPEN'>('NONE');
  const [parCurPos, setParCurPos] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [parRecords, setParRecords] = useState<Record<string, string>>({});

  // Relay state
  const [relaySw, setRelaySw] = useState(false);
  const [relayFuseBlown, setRelayFuseBlown] = useState(false);
  const [relayRemoved, setRelayRemoved] = useState(false);

  const switchTab = (next: Week11Tab) => {
    setTab(next);
    onResetProbes();
  };

  // Compute circuit & multimeter measurement
  const { measurement, lampGlows, relayEnergized } = useMemo(() => {
    const isOff = dmm.dial === 'OFF_L' || dmm.dial === 'OFF_R';
    const noProbes = !dmm.redPoint || !dmm.blackPoint;

    const emptyOut: MeasurementOutput = {
      display:
        dmm.dial === 'OHM_CONT_DIODE'
          ? 'OL'
          : dmm.dial === 'A' || dmm.dial === 'mA'
          ? '0.00'
          : '0.00',
      unit:
        dmm.dial === 'V'
          ? 'V'
          : dmm.dial === 'mV'
          ? 'mV'
          : dmm.dial === 'A'
          ? 'A'
          : dmm.dial === 'mA'
          ? 'mA'
          : dmm.dial === 'OHM_CONT_DIODE'
          ? dmm.ohmSubMode === 'DIODE'
            ? 'V'
            : 'Ω'
          : 'Hz',
    };

    // Helper for voltage/ohm evaluation on any DC circuit
    const evaluatePoweredCircuit = (
      nodes: string[],
      resistors: ResistorElement[],
      sources: VoltageSourceElement[],
      ammeterBranchId?: string,
      ammeterNodes?: [string, string]
    ): { out: MeasurementOutput; sol: ReturnType<typeof solveDCCircuit> } => {
      // Base solution without meter (for lamp brightness)
      const baseSol = solveDCCircuit(nodes, resistors, sources);

      if (isOff) return { out: emptyOut, sol: baseSol };

      // Current measurement mode
      if (dmm.dial === 'A' || dmm.dial === 'mA') {
        if (dmm.redJack !== '10A' && dmm.dial === 'A') {
          return {
            out: {
              display: 'LEAD',
              unit: '',
              warning: '10A 전류 측정 시 빨간 리드선을 왼쪽 [10A] 잭으로 옮겨야 합니다!',
            },
            sol: baseSol,
          };
        }
        if (noProbes) return { out: { display: '0.00', unit: dmm.dial === 'A' ? 'A' : 'mA' }, sol: baseSol };

        // Check if probing across the designated open ammeter break
        if (ammeterNodes && ammeterBranchId) {
          const [nPos, nNeg] = ammeterNodes;
          const forward = dmm.redPoint === nPos && dmm.blackPoint === nNeg;
          const reverse = dmm.redPoint === nNeg && dmm.blackPoint === nPos;
          if (forward || reverse) {
            const withMeterRes: ResistorElement[] = [
              ...resistors,
              { id: '__AMMETER__', n1: nPos, n2: nNeg, resistance: 0.05 },
            ];
            const solWithMeter = solveDCCircuit(nodes, withMeterRes, sources);
            const cur = solWithMeter.branchCurrents['__AMMETER__'] ?? 0;
            const signed = forward ? cur : -cur;
            if (dmm.dial === 'mA' && Math.abs(signed) > 0.6) {
              return {
                out: {
                  display: 'OL',
                  unit: 'mA',
                  warning: '전류가 600mA를 초과합니다! 다이얼을 [A⎓]로, 빨간 리드선을 [10A] 잭으로 바꾸세요.',
                },
                sol: solWithMeter,
              };
            }
            return {
              out: {
                display: dmm.dial === 'A' ? signed.toFixed(2) : (signed * 1000).toFixed(1),
                unit: dmm.dial === 'A' ? 'A' : 'mA',
                rawValue: signed,
              },
              sol: solWithMeter,
            };
          }
        }

        return {
          out: {
            display: 'ERR',
            unit: 'A',
            warning:
              '전류계는 회로를 끊고 직렬로 연결해야 합니다! 전원/부하 양단에 병렬로 대면 멀티미터 퓨즈가 단선됩니다.',
          },
          sol: baseSol,
        };
      }

      // Resistance / Continuity / Diode mode on powered circuit
      if (dmm.dial === 'OHM_CONT_DIODE') {
        if (dmm.redJack !== 'V_OHM') {
          return {
            out: {
              display: 'LEAD',
              unit: '',
              warning: '저항/도통 측정 시 빨간 리드선을 오른쪽 [VΩHz] 잭에 꽂아야 합니다.',
            },
            sol: baseSol,
          };
        }
        if (sources.length > 0) {
          return {
            out: {
              display: 'ERR',
              unit: 'Ω',
              warning: '전원(배터리 12V)이 연결된 활선 상태에서는 저항/도통 측정을 할 수 없습니다! (릴레이 탈거 시 측정 가능)',
            },
            sol: baseSol,
          };
        }
        if (noProbes) return { out: emptyOut, sol: baseSol };
        const req = measureEquivalentResistance(nodes, resistors, dmm.redPoint!, dmm.blackPoint!);
        if (!Number.isFinite(req) || req > 1e6) {
          return { out: { display: 'OL', unit: dmm.ohmSubMode === 'DIODE' ? 'V' : 'Ω' }, sol: baseSol };
        }
        const beep = dmm.ohmSubMode === 'CONT' && req < 50;
        return {
          out: {
            display: req < 100 ? req.toFixed(1) : req.toFixed(0),
            unit: 'Ω',
            beep,
            rawValue: req,
          },
          sol: baseSol,
        };
      }

      // Voltage mode (V or mV)
      if (dmm.dial === 'V' || dmm.dial === 'mV') {
        if (dmm.redJack !== 'V_OHM') {
          return {
            out: {
              display: 'LEAD',
              unit: '',
              warning: '전압 측정 시 빨간 리드선을 오른쪽 [VΩHz] 잭에 꽂아주세요!',
            },
            sol: baseSol,
          };
        }
        if (noProbes) {
          return { out: { display: '0.00', unit: dmm.dial === 'V' ? 'V' : 'mV' }, sol: baseSol };
        }
        // Include real 10MΩ voltmeter impedance between redPoint and blackPoint!
        const withVoltmeter: ResistorElement[] = [
          ...resistors,
          { id: '__VM__', n1: dmm.redPoint!, n2: dmm.blackPoint!, resistance: R_DMM_VOLT },
        ];
        const solVm = solveDCCircuit(nodes, withVoltmeter, sources);
        const vDiff = (solVm.nodeVoltages[dmm.redPoint!] ?? 0) - (solVm.nodeVoltages[dmm.blackPoint!] ?? 0);
        const cleanV = Math.abs(vDiff) < 0.005 ? 0 : vDiff;

        if (dmm.acDcSubMode === 'AC') {
          return {
            out: {
              display: '0.00',
              unit: dmm.dial === 'V' ? 'V' : 'mV',
              warning: '자동차 배터리는 직류(DC)입니다! 주황색 [SELECT] 버튼을 눌러 DC 모드로 전환하세요.',
            },
            sol: baseSol,
          };
        }

        if (dmm.dial === 'mV') {
          if (Math.abs(cleanV) > 0.6) {
            return { out: { display: 'OL', unit: 'mV', rawValue: cleanV }, sol: baseSol };
          }
          return { out: { display: (cleanV * 1000).toFixed(1), unit: 'mV', rawValue: cleanV }, sol: baseSol };
        }
        return { out: { display: cleanV.toFixed(2), unit: 'V', rawValue: cleanV }, sol: baseSol };
      }

      return { out: { display: '0.00', unit: 'Hz' }, sol: baseSol };
    };

    // 1) FIG 1: 12V -> A -> Lamp(2Ω) -> B -> SW -> C -> GND
    if (tab === 'fig1') {
      const nodes = ['BAT_INT', 'A', 'B', 'C', 'GND'];
      const resistors: ResistorElement[] = [
        { id: 'r_int', n1: 'BAT_INT', n2: 'A', resistance: R_BAT_INT },
        { id: 'l1', n1: 'A', n2: 'B', resistance: 2 },
        { id: 'sw', n1: 'B', n2: 'C', resistance: fig1Sw ? 0.01 : Infinity },
        { id: 'gnd_wire', n1: 'C', n2: 'GND', resistance: 0.005 },
      ];
      const sources: VoltageSourceElement[] = [{ id: 'v1', pos: 'BAT_INT', neg: 'GND', voltage: V_BAT }];
      const { out, sol } = evaluatePoweredCircuit(nodes, resistors, sources);
      const i1 = Math.abs(sol.branchCurrents['l1'] ?? 0);
      return { measurement: out, lampGlows: { l1: i1 / 6, l2: 0 }, relayEnergized: false };
    }

    // 2) FIG 3: 12V -> A -> Lamp1(3Ω) -> B -> Lamp2(2Ω) -> C -> SW -> D -> GND
    if (tab === 'fig3') {
      const nodes = ['BAT_INT', 'A', 'B', 'C', 'D', 'GND'];
      const resistors: ResistorElement[] = [
        { id: 'r_int', n1: 'BAT_INT', n2: 'A', resistance: R_BAT_INT },
        { id: 'l1', n1: 'A', n2: 'B', resistance: fig3Fault === 'L1_OPEN' ? Infinity : 3 },
        { id: 'l2', n1: 'B', n2: 'C', resistance: fig3Fault === 'L2_OPEN' ? Infinity : 2 },
        { id: 'sw', n1: 'C', n2: 'D', resistance: fig3Sw ? 0.01 : Infinity },
        { id: 'gnd_wire', n1: 'D', n2: 'GND', resistance: 0.005 },
      ];
      const sources: VoltageSourceElement[] = [{ id: 'v1', pos: 'BAT_INT', neg: 'GND', voltage: V_BAT }];
      const { out, sol } = evaluatePoweredCircuit(nodes, resistors, sources);
      const i1 = Math.abs(sol.branchCurrents['l1'] ?? 0);
      const i2 = Math.abs(sol.branchCurrents['l2'] ?? 0);
      return {
        measurement: out,
        lampGlows: { l1: i1 / 2.5, l2: i2 / 2.5 },
        relayEnergized: false,
      };
    }

    // 3) SERIES CURRENT: 12V -> A -> Lamp1(3Ω) -> B -> Lamp2(6Ω) -> C -> SW -> D -> GND
    if (tab === 'series_cur') {
      const nodes = ['BAT_INT', 'A', 'A_R', 'B', 'B_R', 'C', 'D', 'GND'];
      const resistors: ResistorElement[] = [
        { id: 'r_int', n1: 'BAT_INT', n2: 'A', resistance: R_BAT_INT },
        // Break at A
        { id: 'seg_a', n1: 'A', n2: 'A_R', resistance: serCurPos === 'A' ? Infinity : 0.005 },
        { id: 'l1', n1: 'A_R', n2: 'B', resistance: 3 },
        // Break at B
        { id: 'seg_b', n1: 'B', n2: 'B_R', resistance: serCurPos === 'B' ? Infinity : 0.005 },
        { id: 'l2', n1: 'B_R', n2: 'C', resistance: 6 },
        // Break at C-D (switch replaced by ammeter or switch closed)
        {
          id: 'sw',
          n1: 'C',
          n2: 'D',
          resistance: serCurPos === 'CD' ? Infinity : serCurSw ? 0.01 : Infinity,
        },
        { id: 'gnd_wire', n1: 'D', n2: 'GND', resistance: 0.005 },
      ];
      const sources: VoltageSourceElement[] = [{ id: 'v1', pos: 'BAT_INT', neg: 'GND', voltage: 12.0 }];
      const ammeterNodes: [string, string] =
        serCurPos === 'CD' ? ['C', 'D'] : serCurPos === 'B' ? ['B', 'B_R'] : ['A', 'A_R'];

      const { out, sol } = evaluatePoweredCircuit(nodes, resistors, sources, '__AMMETER__', ammeterNodes);
      const i1 = Math.abs(sol.branchCurrents['l1'] ?? 0);
      return {
        measurement: out,
        lampGlows: { l1: i1 / 1.5, l2: i1 / 1.5 },
        relayEnergized: false,
      };
    }

    // 4) PARALLEL CIRCUIT (VOLT Fig 4 & CURR)
    if (tab === 'parallel') {
      if (parMode === 'VOLT') {
        const nodes = ['BAT_INT', 'A', 'SW_OUT', 'B', 'C', 'D', 'E', 'GND'];
        const resistors: ResistorElement[] = [
          { id: 'r_int', n1: 'BAT_INT', n2: 'A', resistance: R_BAT_INT },
          { id: 'sw', n1: 'A', n2: 'SW_OUT', resistance: parSw ? 0.01 : Infinity },
          { id: 'w_b', n1: 'SW_OUT', n2: 'B', resistance: 0.005 },
          { id: 'w_d', n1: 'SW_OUT', n2: 'D', resistance: 0.005 },
          { id: 'l1', n1: 'B', n2: 'C', resistance: parFault === 'L1_OPEN' ? Infinity : 3 },
          { id: 'l2', n1: 'D', n2: 'E', resistance: parFault === 'L2_OPEN' ? Infinity : 3 },
          { id: 'w_c', n1: 'C', n2: 'GND', resistance: 0.005 },
          { id: 'w_e', n1: 'E', n2: 'GND', resistance: 0.005 },
        ];
        const sources: VoltageSourceElement[] = [{ id: 'v1', pos: 'BAT_INT', neg: 'GND', voltage: V_BAT }];
        const { out, sol } = evaluatePoweredCircuit(nodes, resistors, sources);
        return {
          measurement: out,
          lampGlows: {
            l1: Math.abs(sol.branchCurrents['l1'] ?? 0) / 4,
            l2: Math.abs(sol.branchCurrents['l2'] ?? 0) / 4,
          },
          relayEnergized: false,
        };
      } else {
        // Parallel Current: 12V -> A_L/A_R -> split (B_L/B_R -> 3Ω) & (C_L/C_R -> 6Ω) -> join -> D_L/D_R -> GND
        const nodes = ['BAT_INT', 'A_L', 'A_R', 'B_L', 'B_R', 'C_L', 'C_R', 'JOIN', 'D_L', 'D_R', 'GND'];
        const resistors: ResistorElement[] = [
          { id: 'r_int', n1: 'BAT_INT', n2: 'A_L', resistance: R_BAT_INT },
          { id: 'seg_a', n1: 'A_L', n2: 'A_R', resistance: parCurPos === 'A' ? Infinity : 0.01 },
          { id: 'w_b', n1: 'A_R', n2: 'B_L', resistance: 0.005 },
          { id: 'seg_b', n1: 'B_L', n2: 'B_R', resistance: parCurPos === 'B' ? Infinity : 0.005 },
          { id: 'l1', n1: 'B_R', n2: 'JOIN', resistance: 3 },
          { id: 'w_c', n1: 'A_R', n2: 'C_L', resistance: 0.005 },
          { id: 'seg_c', n1: 'C_L', n2: 'C_R', resistance: parCurPos === 'C' ? Infinity : 0.005 },
          { id: 'l2', n1: 'C_R', n2: 'JOIN', resistance: 6 },
          { id: 'w_d', n1: 'JOIN', n2: 'D_L', resistance: 0.005 },
          { id: 'seg_d', n1: 'D_L', n2: 'D_R', resistance: parCurPos === 'D' ? Infinity : 0.005 },
          { id: 'w_gnd', n1: 'D_R', n2: 'GND', resistance: 0.005 },
        ];
        const sources: VoltageSourceElement[] = [{ id: 'v1', pos: 'BAT_INT', neg: 'GND', voltage: 12.0 }];
        const ammeterNodes: [string, string] =
          parCurPos === 'A'
            ? ['A_L', 'A_R']
            : parCurPos === 'B'
            ? ['B_L', 'B_R']
            : parCurPos === 'C'
            ? ['C_L', 'C_R']
            : ['D_L', 'D_R'];
        const { out, sol } = evaluatePoweredCircuit(nodes, resistors, sources, '__AMMETER__', ammeterNodes);
        return {
          measurement: out,
          lampGlows: {
            l1: Math.abs(sol.branchCurrents['l1'] ?? 0) / 4,
            l2: Math.abs(sol.branchCurrents['l2'] ?? 0) / 2,
          },
          relayEnergized: false,
        };
      }
    }

    // 5) 4-PIN RELAY PARALLEL LAMP CIRCUIT
    // Textbook specs: Coil 140Ω // 680Ω surge resistor = 116.1Ω
    const rCoilEq = (140 * 680) / (140 + 680);
    if (relayRemoved) {
      // Benchtop unpowered relay resistance/continuity test!
      const nodes = ['P30', 'P87', 'P85', 'P86'];
      const resistors: ResistorElement[] = [
        { id: 'coil', n1: 'P85', n2: 'P86', resistance: rCoilEq },
        { id: 'contact', n1: 'P30', n2: 'P87', resistance: Infinity },
      ];
      const { out } = evaluatePoweredCircuit(nodes, resistors, []);
      return { measurement: out, lampGlows: { l1: 0, l2: 0 }, relayEnergized: false };
    } else {
      const energized = relaySw && !relayFuseBlown;
      const nodes = ['BAT_INT', 'FUSE_OUT', 'P30', 'P85', 'P86', 'P87', 'GND'];
      const resistors: ResistorElement[] = [
        { id: 'r_int', n1: 'BAT_INT', n2: 'FUSE_OUT', resistance: relayFuseBlown ? Infinity : R_BAT_INT },
        { id: 'w30', n1: 'FUSE_OUT', n2: 'P30', resistance: 0.01 },
        { id: 'w85', n1: 'FUSE_OUT', n2: 'P85', resistance: 0.01 },
        { id: 'coil', n1: 'P85', n2: 'P86', resistance: rCoilEq },
        { id: 'sw', n1: 'P86', n2: 'GND', resistance: relaySw ? 0.01 : Infinity },
        { id: 'contact', n1: 'P30', n2: 'P87', resistance: energized ? 0.02 : Infinity },
        { id: 'l1', n1: 'P87', n2: 'GND', resistance: 3 },
        { id: 'l2', n1: 'P87', n2: 'GND', resistance: 3 },
      ];
      const sources: VoltageSourceElement[] = [{ id: 'v1', pos: 'BAT_INT', neg: 'GND', voltage: V_BAT }];
      const { out, sol } = evaluatePoweredCircuit(nodes, resistors, sources);
      return {
        measurement: out,
        lampGlows: {
          l1: Math.abs(sol.branchCurrents['l1'] ?? 0) / 4,
          l2: Math.abs(sol.branchCurrents['l2'] ?? 0) / 4,
        },
        relayEnergized: energized,
      };
    }
  }, [tab, dmm, fig1Sw, fig3Sw, fig3Fault, serCurPos, serCurSw, parMode, parSw, parFault, parCurPos, relaySw, relayFuseBlown, relayRemoved]);

  useEffect(() => {
    onMeasurementUpdate(measurement);
  }, [measurement, onMeasurementUpdate]);

  // Auto-record voltage readings into textbook tables when probing valid pairs
  useEffect(() => {
    if (dmm.dial !== 'V' || dmm.acDcSubMode !== 'DC' || dmm.redJack !== 'V_OHM') return;
    if (!dmm.redPoint || !dmm.blackPoint || measurement.rawValue == null) return;
    const pair = [dmm.redPoint, dmm.blackPoint].sort().join('-');
    const valStr = `${Math.abs(measurement.rawValue).toFixed(2)}V`;

    if (tab === 'fig1') {
      const key = `${fig1Sw ? 'ON' : 'OFF'}_${pair}`;
      setFig1Records((prev) => (prev[key] === valStr ? prev : { ...prev, [key]: valStr }));
    } else if (tab === 'fig3' && fig3Fault !== 'NONE') {
      const key = `${fig3Sw ? 'ON' : 'OFF'}_${fig3Fault}_${pair}`;
      setFig3Records((prev) => (prev[key] === valStr ? prev : { ...prev, [key]: valStr }));
    } else if (tab === 'parallel' && parMode === 'VOLT' && parFault !== 'NONE') {
      const key = `${parSw ? 'ON' : 'OFF'}_${parFault}_${pair}`;
      setParRecords((prev) => (prev[key] === valStr ? prev : { ...prev, [key]: valStr }));
    }
  }, [tab, dmm, measurement.rawValue, fig1Sw, fig3Sw, fig3Fault, parMode, parSw, parFault]);

  const activePair = dmm.redPoint && dmm.blackPoint ? [dmm.redPoint, dmm.blackPoint].sort().join('-') : '';

  return (
    <div className="workspace">
      {/* Sub-navigation for Week 11 */}
      <div className="sub-tabs">
        <button className={`sub-tab ${tab === 'fig1' ? 'active' : ''}`} onClick={() => switchTab('fig1')}>
          ① 직렬 전압 [그림 1]
        </button>
        <button className={`sub-tab ${tab === 'fig3' ? 'active' : ''}`} onClick={() => switchTab('fig3')}>
          ② 직렬 단선 [그림 3]
        </button>
        <button className={`sub-tab ${tab === 'series_cur' ? 'active' : ''}`} onClick={() => switchTab('series_cur')}>
          ③ 직렬 전류측정
        </button>
        <button className={`sub-tab ${tab === 'parallel' ? 'active' : ''}`} onClick={() => switchTab('parallel')}>
          ④ 병렬 전압[그림 4] · 전류
        </button>
        <button className={`sub-tab ${tab === 'relay' ? 'active' : ''}`} onClick={() => switchTab('relay')}>
          ⑤ 4핀 릴레이 병렬램프
        </button>
      </div>

      {/* TAB 1: FIG 1 */}
      {tab === 'fig1' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">P.6 직렬 기본 회로 (전압측정) — [그림 1]</h2>
              <p className="card-subtitle">
                멀티미터 다이얼을 <b>V⎓</b>에 맞추고 A, B, C 노드를 차례로 클릭해 스위치 OFF/ON 별 전압을 측정해 보세요.
              </p>
            </div>
            <button className={`btn ${showAnswers ? 'active-blue' : ''}`} onClick={() => setShowAnswers(!showAnswers)}>
              {showAnswers ? '이론값 숨기기' : '이론값 확인'}
            </button>
          </div>

          <div className="controls-bar">
            <span style={{ fontSize: 12.5, color: '#94a3b8', fontWeight: 700 }}>회로 제어:</span>
            <button className={`btn ${fig1Sw ? 'active-on' : ''}`} onClick={() => setFig1Sw(!fig1Sw)}>
              스위치: {fig1Sw ? 'ON (닫힘)' : 'OFF (열림)'}
            </button>
            <button className="btn" onClick={() => setFig1Records({})}>
              측정표 초기화
            </button>
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 640 250" width="100%" style={{ display: 'block', maxHeight: 270 }}>
              {/* Main wires */}
              <path d="M 90 100 L 90 60 L 210 60" stroke="#1e293b" strokeWidth={3} fill="none" />
              <line x1={250} y1={60} x2={375} y2={60} stroke="#1e293b" strokeWidth={3} />
              <path d="M 435 60 L 540 60 L 540 190" stroke="#1e293b" strokeWidth={3} fill="none" />
              <line x1={90} y1={164} x2={90} y2={190} stroke="#1e293b" strokeWidth={3} />

              {/* Animated current flow when ON */}
              {fig1Sw && (
                <path
                  className="current-flow"
                  d="M 90 95 L 90 60 L 540 60 L 540 185"
                  stroke="#f59e0b"
                  strokeWidth={3}
                  fill="none"
                />
              )}

              <BatterySymbol x={90} y={132} voltageLabel="12.6V" />
              <GroundSymbol x={90} y={190} />
              <GroundSymbol x={540} y={190} />

              <LampSymbol x={230} y={60} resistanceLabel="2Ω" nameLabel="램프" litIntensity={lampGlows.l1} />
              <SwitchSymbol x1={375} x2={435} y={60} closed={fig1Sw} onToggle={() => setFig1Sw(!fig1Sw)} />

              <ProbeNode id="A" label="A" x={150} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
              <ProbeNode id="B" label="B" x={320} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
              <ProbeNode id="C" label="C" x={485} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />

              <text x={320} y={225} textAnchor="middle" fontSize={14} fontWeight={800} fill="#334155">
                [ 그림 1 ]
              </text>
            </svg>
          </div>

          <table className="lab-table">
            <thead>
              <tr>
                <th>조건</th>
                <th>A ↔ B (램프 양단)</th>
                <th>A ↔ C (전체 전원)</th>
                <th>B ↔ C (스위치 양단)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>스위치가 OFF 일 때</td>
                <td className={`${fig1Records['OFF_A-B'] ? 'recorded' : ''} ${!fig1Sw && activePair === 'A-B' ? 'highlight-cell' : ''}`}>
                  {fig1Records['OFF_A-B'] ?? (showAnswers ? '0.00V' : '—')}
                </td>
                <td className={`${fig1Records['OFF_A-C'] ? 'recorded' : ''} ${!fig1Sw && activePair === 'A-C' ? 'highlight-cell' : ''}`}>
                  {fig1Records['OFF_A-C'] ?? (showAnswers ? '12.60V' : '—')}
                </td>
                <td className={`${fig1Records['OFF_B-C'] ? 'recorded' : ''} ${!fig1Sw && activePair === 'B-C' ? 'highlight-cell' : ''}`}>
                  {fig1Records['OFF_B-C'] ?? (showAnswers ? '12.60V' : '—')}
                </td>
              </tr>
              <tr>
                <td>스위치가 ON 일 때</td>
                <td className={`${fig1Records['ON_A-B'] ? 'recorded' : ''} ${fig1Sw && activePair === 'A-B' ? 'highlight-cell' : ''}`}>
                  {fig1Records['ON_A-B'] ?? (showAnswers ? '12.35V' : '—')}
                </td>
                <td className={`${fig1Records['ON_A-C'] ? 'recorded' : ''} ${fig1Sw && activePair === 'A-C' ? 'highlight-cell' : ''}`}>
                  {fig1Records['ON_A-C'] ?? (showAnswers ? '12.36V' : '—')}
                </td>
                <td className={`${fig1Records['ON_B-C'] ? 'recorded' : ''} ${fig1Sw && activePair === 'B-C' ? 'highlight-cell' : ''}`}>
                  {fig1Records['ON_B-C'] ?? (showAnswers ? '0.06V (≈0V)' : '—')}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>💡 핵심 복기 포인트</h4>
            <ul>
              <li><b>스위치 OFF일 때</b>: 전류가 흐르지 않아 램프 양단(A↔B) 전압강하는 <b>0V</b>, 열려있는 스위치 양단(B↔C)에 전원 전압(<b>12.6V</b>)이 그대로 걸립니다.</li>
              <li><b>스위치 ON일 때</b>: 닫힌 스위치(B↔C)는 도선과 같아 <b>≈0V</b>가 되고, 램프(A↔B)가 전체 전압을 모두 소비합니다. (실제 배터리 내부저항 때문에 부하가 켜지면 약 12.6V → 12.36V로 소폭 하강)</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 2: FIG 3 (OPEN FAULT) */}
      {tab === 'fig3' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">P.7 직렬 기본 회로 (전압측정) — [그림 3] 단선 실습</h2>
              <p className="card-subtitle">
                램프1(3Ω) 또는 램프2(2Ω)가 단선되었을 때 각 구간(A↔B, A↔C, A↔D, B↔D, C↔D)의 전압 변화를 측정합니다.
              </p>
            </div>
            <button className={`btn ${showAnswers ? 'active-blue' : ''}`} onClick={() => setShowAnswers(!showAnswers)}>
              {showAnswers ? '이론값 숨기기' : '이론값 확인'}
            </button>
          </div>

          <div className="controls-bar">
            <button className={`btn ${fig3Sw ? 'active-on' : ''}`} onClick={() => setFig3Sw(!fig3Sw)}>
              스위치: {fig3Sw ? 'ON' : 'OFF'}
            </button>
            <button className={`btn ${fig3Fault === 'NONE' ? 'active-blue' : ''}`} onClick={() => setFig3Fault('NONE')}>
              정상 (분압 확인)
            </button>
            <button className={`btn ${fig3Fault === 'L1_OPEN' ? 'active-danger' : ''}`} onClick={() => setFig3Fault('L1_OPEN')}>
              램프1 단선
            </button>
            <button className={`btn ${fig3Fault === 'L2_OPEN' ? 'active-danger' : ''}`} onClick={() => setFig3Fault('L2_OPEN')}>
              램프2 단선
            </button>
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 680 250" width="100%" style={{ display: 'block', maxHeight: 270 }}>
              <path d="M 75 100 L 75 60 L 185 60" stroke="#1e293b" strokeWidth={3} fill="none" />
              <line x1={225} y1={60} x2={345} y2={60} stroke="#1e293b" strokeWidth={3} />
              <line x1={385} y1={60} x2={475} y2={60} stroke="#1e293b" strokeWidth={3} />
              <path d="M 535 60 L 615 60 L 615 190" stroke="#1e293b" strokeWidth={3} fill="none" />
              <line x1={75} y1={164} x2={75} y2={190} stroke="#1e293b" strokeWidth={3} />

              {fig3Sw && fig3Fault === 'NONE' && (
                <path className="current-flow" d="M 75 95 L 75 60 L 615 60 L 615 185" stroke="#f59e0b" strokeWidth={3} fill="none" />
              )}

              <BatterySymbol x={75} y={132} voltageLabel="12.6V" />
              <GroundSymbol x={75} y={190} />
              <GroundSymbol x={615} y={190} />

              <LampSymbol x={205} y={60} resistanceLabel="3Ω" nameLabel="램프1" litIntensity={lampGlows.l1} isOpen={fig3Fault === 'L1_OPEN'} />
              <LampSymbol x={365} y={60} resistanceLabel="2Ω" nameLabel="램프2" litIntensity={lampGlows.l2} isOpen={fig3Fault === 'L2_OPEN'} />
              <SwitchSymbol x1={475} x2={535} y={60} closed={fig3Sw} onToggle={() => setFig3Sw(!fig3Sw)} />

              <ProbeNode id="A" label="A" x={130} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
              <ProbeNode id="B" label="B" x={285} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
              <ProbeNode id="C" label="C" x={435} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
              <ProbeNode id="D" label="D" x={580} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />

              <text x={340} y={225} textAnchor="middle" fontSize={14} fontWeight={800} fill="#334155">
                [ 그림 3 ]
              </text>
            </svg>
          </div>

          <table className="lab-table">
            <thead>
              <tr>
                <th colSpan={2}>조건</th>
                <th>A ↔ B</th>
                <th>A ↔ C</th>
                <th>A ↔ D</th>
                <th>B ↔ D</th>
                <th>C ↔ D</th>
              </tr>
            </thead>
            <tbody>
              {[
                { sw: 'OFF', fault: 'L1_OPEN', label1: '스위치 OFF', label2: '램프1 단선시', ans: ['0.00V', '0.00V', '12.60V', '0.00V', '0.00V'] },
                { sw: 'OFF', fault: 'L2_OPEN', label1: '스위치 OFF', label2: '램프2 단선시', ans: ['0.00V', '0.00V', '12.60V', '12.60V', '0.00V'] },
                { sw: 'ON', fault: 'L1_OPEN', label1: '스위치 ON', label2: '램프1 단선시', ans: ['12.60V', '12.60V', '12.60V', '0.00V', '0.00V'] },
                { sw: 'ON', fault: 'L2_OPEN', label1: '스위치 ON', label2: '램프2 단선시', ans: ['0.00V', '12.60V', '12.60V', '12.60V', '0.00V'] },
              ].map((row) => (
                <tr key={`${row.sw}_${row.fault}`}>
                  <td>{row.label1}</td>
                  <td>{row.label2}</td>
                  {(['A-B', 'A-C', 'A-D', 'B-D', 'C-D'] as const).map((p, idx) => {
                    const key = `${row.sw}_${row.fault}_${p}`;
                    const isActive = (fig3Sw ? 'ON' : 'OFF') === row.sw && fig3Fault === row.fault && activePair === p;
                    return (
                      <td key={p} className={`${fig3Records[key] ? 'recorded' : ''} ${isActive ? 'highlight-cell' : ''}`}>
                        {fig3Records[key] ?? (showAnswers ? row.ans[idx] : '—')}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>💡 단선 위치 판별 요령 (실습 핵심)</h4>
            <ul>
              <li><b>스위치 ON 상태에서 단선된 부품 양단</b>에는 전체 배터리 전압(<b>12.6V</b>)이 걸립니다. (램프1 단선 → A↔B = 12.6V / 램프2 단선 → B↔C, B↔D = 12.6V)</li>
              <li><b>스위치 OFF + 램프1 단선</b>일 때는 B·C 지점이 전원(+)과 접지(-) 양쪽 모두와 끊겨(부유 노드) A↔B, A↔C 모두 <b>0V</b>가 측정됩니다.</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 3: SERIES CURRENT */}
      {tab === 'series_cur' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">P.7 직렬 기본 회로 (전류측정)</h2>
              <p className="card-subtitle">
                빨간 리드선을 <b>[10A] 잭</b>으로 옮기고 다이얼을 <b>A⎓</b>에 맞춘 뒤, 끊어진 두 단자(<b>+측, -측</b>)에 프로브를 대세요.
              </p>
            </div>
          </div>

          <div className="controls-bar">
            <span style={{ fontSize: 12.5, color: '#94a3b8', fontWeight: 700 }}>전류계 삽입 위치:</span>
            <button className={`btn ${serCurPos === 'CD' ? 'active-amber' : ''}`} onClick={() => { setSerCurPos('CD'); onResetProbes(); }}>
              그림 1 (C ↔ D 위치)
            </button>
            <button className={`btn ${serCurPos === 'B' ? 'active-amber' : ''}`} onClick={() => { setSerCurPos('B'); onResetProbes(); }}>
              그림 2 (B 지점)
            </button>
            <button className={`btn ${serCurPos === 'A' ? 'active-amber' : ''}`} onClick={() => { setSerCurPos('A'); onResetProbes(); }}>
              그림 3 (A 지점)
            </button>
            {serCurPos !== 'CD' && (
              <button className={`btn ${serCurSw ? 'active-on' : ''}`} onClick={() => setSerCurSw(!serCurSw)}>
                스위치: {serCurSw ? 'ON' : 'OFF'}
              </button>
            )}
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 680 250" width="100%" style={{ display: 'block', maxHeight: 270 }}>
              <path d="M 70 100 L 70 60 L 125 60" stroke="#1e293b" strokeWidth={3} fill="none" />
              {/* Segment A */}
              {serCurPos !== 'A' && <line x1={125} y1={60} x2={175} y2={60} stroke="#1e293b" strokeWidth={3} />}
              <line x1={175} y1={60} x2={215} y2={60} stroke="#1e293b" strokeWidth={3} />
              {/* Between L1 and B */}
              <line x1={255} y1={60} x2={295} y2={60} stroke="#1e293b" strokeWidth={3} />
              {/* Segment B */}
              {serCurPos !== 'B' && <line x1={295} y1={60} x2={345} y2={60} stroke="#1e293b" strokeWidth={3} />}
              <line x1={345} y1={60} x2={385} y2={60} stroke="#1e293b" strokeWidth={3} />
              {/* Between L2 and C */}
              <line x1={425} y1={60} x2={480} y2={60} stroke="#1e293b" strokeWidth={3} />
              {/* Segment C-D */}
              <path d="M 550 60 L 615 60 L 615 190" stroke="#1e293b" strokeWidth={3} fill="none" />
              <line x1={70} y1={164} x2={70} y2={190} stroke="#1e293b" strokeWidth={3} />

              <BatterySymbol x={70} y={132} voltageLabel="12V" />
              <GroundSymbol x={70} y={190} />
              <GroundSymbol x={615} y={190} />

              <LampSymbol x={235} y={60} resistanceLabel="3Ω" nameLabel="램프1" litIntensity={lampGlows.l1} />
              <LampSymbol x={405} y={60} resistanceLabel="6Ω" nameLabel="램프2" litIntensity={lampGlows.l2} />

              {serCurPos !== 'CD' && (
                <SwitchSymbol x1={480} x2={550} y={60} closed={serCurSw} onToggle={() => setSerCurSw(!serCurSw)} />
              )}

              {/* Active Ammeter Break Points */}
              {serCurPos === 'A' && (
                <>
                  <text x={150} y={32} textAnchor="middle" fontSize={11} fontWeight={800} fill="#d97706">전류계 직렬 연결</text>
                  <ProbeNode id="A" label="A+" x={125} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="A_R" label="A-" x={175} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                </>
              )}
              {serCurPos === 'B' && (
                <>
                  <text x={320} y={32} textAnchor="middle" fontSize={11} fontWeight={800} fill="#d97706">전류계 직렬 연결</text>
                  <ProbeNode id="B" label="B+" x={295} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="B_R" label="B-" x={345} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                </>
              )}
              {serCurPos === 'CD' && (
                <>
                  <text x={515} y={32} textAnchor="middle" fontSize={11} fontWeight={800} fill="#d97706">전류계 직렬 연결</text>
                  <ProbeNode id="C" label="C" x={480} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="D" label="D" x={550} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                </>
              )}

              <text x={340} y={220} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#334155">
                전체 저항 R = 3Ω + 6Ω = 9Ω → 이론 전류 I = 12V / 9Ω ≈ 1.33A
              </text>
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>💡 직렬 회로 전류 측정 핵심</h4>
            <ul>
              <li>직렬 회로에서는 전류가 흐르는 길이 하나뿐이므로 <b>A 지점, B 지점, C↔D 구간 어디에서 측정해도 동일한 전류(약 1.32A)</b>가 흐릅니다.</li>
              <li><b>전류 측정 주의사항</b>: 반드시 회로를 끊어 직렬로 연결하고, 빨간 리드선은 <b>[10A] 잭</b>에 꽂아야 합니다.</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: PARALLEL CIRCUIT */}
      {tab === 'parallel' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">병렬 기본 회로 — 전압[그림 4] & 전류측정</h2>
              <p className="card-subtitle">
                병렬 회로에서는 각 분기에 동일한 전압이 걸리고, 총전류는 각 분기 전류의 합(A = D = B + C)과 같습니다.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className={`btn ${parMode === 'VOLT' ? 'active-blue' : ''}`} onClick={() => { setParMode('VOLT'); onResetProbes(); }}>
                전압측정 [그림 4]
              </button>
              <button className={`btn ${parMode === 'CURR' ? 'active-amber' : ''}`} onClick={() => { setParMode('CURR'); onResetProbes(); }}>
                전류측정 (키르히호프)
              </button>
            </div>
          </div>

          {parMode === 'VOLT' ? (
            <>
              <div className="controls-bar">
                <button className={`btn ${parSw ? 'active-on' : ''}`} onClick={() => setParSw(!parSw)}>
                  스위치: {parSw ? 'ON' : 'OFF'}
                </button>
                <button className={`btn ${parFault === 'NONE' ? 'active-blue' : ''}`} onClick={() => setParFault('NONE')}>
                  정상
                </button>
                <button className={`btn ${parFault === 'L1_OPEN' ? 'active-danger' : ''}`} onClick={() => setParFault('L1_OPEN')}>
                  램프1 단선
                </button>
                <button className={`btn ${parFault === 'L2_OPEN' ? 'active-danger' : ''}`} onClick={() => setParFault('L2_OPEN')}>
                  램프2 단선
                </button>
                <button className={`btn ${showAnswers ? 'active-blue' : ''}`} onClick={() => setShowAnswers(!showAnswers)}>
                  {showAnswers ? '이론값 숨기기' : '이론값 확인'}
                </button>
              </div>

              <div className="circuit-board">
                <svg viewBox="0 0 660 270" width="100%" style={{ display: 'block', maxHeight: 280 }}>
                  <path d="M 80 115 L 80 110 L 135 110" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <line x1={195} y1={110} x2={250} y2={110} stroke="#1e293b" strokeWidth={3} />
                  {/* Upper branch */}
                  <path d="M 250 110 L 250 65 L 350 65" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <path d="M 390 65 L 490 65 L 490 110" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {/* Lower branch */}
                  <path d="M 250 110 L 250 165 L 350 165" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <path d="M 390 165 L 490 165 L 490 110" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {/* To GND */}
                  <path d="M 490 110 L 580 110 L 580 210" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <line x1={80} y1={180} x2={80} y2={210} stroke="#1e293b" strokeWidth={3} />

                  <BatterySymbol x={80} y={148} voltageLabel="12.6V" />
                  <GroundSymbol x={80} y={210} />
                  <GroundSymbol x={580} y={210} />

                  <SwitchSymbol x1={135} x2={195} y={110} closed={parSw} onToggle={() => setParSw(!parSw)} />
                  <LampSymbol x={370} y={65} resistanceLabel="3Ω" nameLabel="램프1" litIntensity={lampGlows.l1} isOpen={parFault === 'L1_OPEN'} />
                  <LampSymbol x={370} y={165} resistanceLabel="3Ω" nameLabel="램프2" litIntensity={lampGlows.l2} isOpen={parFault === 'L2_OPEN'} />

                  <ProbeNode id="A" label="A" x={110} y={110} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="B" label="B" x={295} y={65} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="C" label="C" x={445} y={65} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="D" label="D" x={295} y={165} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="E" label="E" x={445} y={165} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />

                  <text x={330} y={252} textAnchor="middle" fontSize={14} fontWeight={800} fill="#334155">
                    [ 그림 4 ] 병렬 기본 회로 (한쪽 램프가 단선되어도 다른 램프는 정상 점등!)
                  </text>
                </svg>
              </div>

              <table className="lab-table">
                <thead>
                  <tr>
                    <th colSpan={2}>조건</th>
                    <th>A ↔ B</th>
                    <th>A ↔ C</th>
                    <th>A ↔ D</th>
                    <th>B ↔ D</th>
                    <th>C ↔ D</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { sw: 'OFF', fault: 'L1_OPEN', l1: '스위치 OFF', l2: '램프1 단선시', ans: ['12.60V', '12.60V', '12.60V', '0.00V', '0.00V'] },
                    { sw: 'OFF', fault: 'L2_OPEN', l1: '스위치 OFF', l2: '램프2 단선시', ans: ['12.60V', '12.60V', '12.60V', '0.00V', '0.00V'] },
                    { sw: 'ON', fault: 'L1_OPEN', l1: '스위치 ON', l2: '램프1 단선시', ans: ['0.04V', '12.44V', '0.04V', '0.00V', '12.40V'] },
                    { sw: 'ON', fault: 'L2_OPEN', l1: '스위치 ON', l2: '램프2 단선시', ans: ['0.04V', '12.44V', '0.04V', '0.00V', '12.40V'] },
                  ].map((r) => (
                    <tr key={`${r.sw}_${r.fault}`}>
                      <td>{r.l1}</td>
                      <td>{r.l2}</td>
                      {(['A-B', 'A-C', 'A-D', 'B-D', 'C-D'] as const).map((p, i) => {
                        const k = `${r.sw}_${r.fault}_${p}`;
                        return (
                          <td key={p} className={parRecords[k] ? 'recorded' : ''}>
                            {parRecords[k] ?? (showAnswers ? r.ans[i] : '—')}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <>
              <div className="controls-bar">
                <span style={{ fontSize: 12.5, color: '#94a3b8', fontWeight: 700 }}>전류계 삽입 지점 (10A 잭 + A⎓):</span>
                {(['A', 'B', 'C', 'D'] as const).map((pos) => (
                  <button
                    key={pos}
                    className={`btn ${parCurPos === pos ? 'active-amber' : ''}`}
                    onClick={() => {
                      setParCurPos(pos);
                      onResetProbes();
                    }}
                  >
                    지점 {pos} ({pos === 'A' ? '총전류 입력' : pos === 'B' ? '3Ω 분기' : pos === 'C' ? '6Ω 분기' : '총전류 귀환'})
                  </button>
                ))}
              </div>

              <div className="circuit-board">
                <svg viewBox="0 0 660 260" width="100%" style={{ display: 'block', maxHeight: 270 }}>
                  <path d="M 75 110 L 75 105 L 125 105" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {parCurPos !== 'A' && <line x1={125} y1={105} x2={185} y2={105} stroke="#1e293b" strokeWidth={3} />}
                  <line x1={185} y1={105} x2={240} y2={105} stroke="#1e293b" strokeWidth={3} />
                  {/* Upper 3Ω */}
                  <path d="M 240 105 L 240 60 L 270 60" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {parCurPos !== 'B' && <line x1={270} y1={60} x2={325} y2={60} stroke="#1e293b" strokeWidth={3} />}
                  <line x1={325} y1={60} x2={370} y2={60} stroke="#1e293b" strokeWidth={3} />
                  <path d="M 410 60 L 475 60 L 475 105" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {/* Lower 6Ω */}
                  <path d="M 240 105 L 240 165 L 270 165" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {parCurPos !== 'C' && <line x1={270} y1={165} x2={325} y2={165} stroke="#1e293b" strokeWidth={3} />}
                  <line x1={325} y1={165} x2={370} y2={165} stroke="#1e293b" strokeWidth={3} />
                  <path d="M 410 165 L 475 165 L 475 105" stroke="#1e293b" strokeWidth={3} fill="none" />
                  {/* Output D */}
                  <line x1={475} y1={105} x2={515} y2={105} stroke="#1e293b" strokeWidth={3} />
                  {parCurPos !== 'D' && <line x1={515} y1={105} x2={575} y2={105} stroke="#1e293b" strokeWidth={3} />}
                  <path d="M 575 105 L 605 105 L 605 205" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <line x1={75} y1={175} x2={75} y2={205} stroke="#1e293b" strokeWidth={3} />

                  <BatterySymbol x={75} y={142} voltageLabel="12V" />
                  <GroundSymbol x={75} y={205} />
                  <GroundSymbol x={605} y={205} />

                  <LampSymbol x={390} y={60} resistanceLabel="3Ω" nameLabel="램프1 (4A)" litIntensity={lampGlows.l1} />
                  <LampSymbol x={390} y={165} resistanceLabel="6Ω" nameLabel="램프2 (2A)" litIntensity={lampGlows.l2} />

                  {parCurPos === 'A' && (
                    <>
                      <ProbeNode id="A_L" label="A+" x={125} y={105} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                      <ProbeNode id="A_R" label="A-" x={185} y={105} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                    </>
                  )}
                  {parCurPos === 'B' && (
                    <>
                      <ProbeNode id="B_L" label="B+" x={270} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                      <ProbeNode id="B_R" label="B-" x={325} y={60} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                    </>
                  )}
                  {parCurPos === 'C' && (
                    <>
                      <ProbeNode id="C_L" label="C+" x={270} y={165} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                      <ProbeNode id="C_R" label="C-" x={325} y={165} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                    </>
                  )}
                  {parCurPos === 'D' && (
                    <>
                      <ProbeNode id="D_L" label="D+" x={515} y={105} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                      <ProbeNode id="D_R" label="D-" x={575} y={105} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                    </>
                  )}

                  <text x={330} y={242} textAnchor="middle" fontSize={13} fontWeight={800} fill="#334155">
                    키르히호프 전류 법칙: A(≈5.8A) = D(≈5.8A) = B(≈3.9A) + C(≈1.9A)
                  </text>
                </svg>
              </div>
            </>
          )}

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>📘 과제 1번 핵심 정리: 회로 구성요소 역할</h4>
            <ul>
              <li><b>전원(배터리 12V)</b>: 회로에 전기 에너지(전압)를 공급</li>
              <li><b>퓨즈(Fuse)</b>: 과전류/단락 발생 시 스스로 용단되어 배선과 전장부품을 화재·손상으로부터 보호</li>
              <li><b>스위치(Switch)</b>: 회로를 개폐하여 부하의 작동(ON/OFF)을 제어</li>
              <li><b>부하(램프·모터 등)</b>: 전기에너지를 빛·열·동력으로 변환하여 실제 일을 수행 (전압 강하 발생)</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 5: 4-PIN RELAY */}
      {tab === 'relay' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">4핀 릴레이 병렬 램프 점등 회로 (과제 4번)</h2>
              <p className="card-subtitle">
                작은 제어 전류(85-86)로 큰 부하 전류(30-87)를 제어합니다. 릴레이를 탈거하면 코일 저항(140Ω // 680Ω ≈ 116Ω)을 직접 측정할 수 있습니다.
              </p>
            </div>
          </div>

          <div className="controls-bar">
            <button
              className={`btn ${relaySw ? 'active-on' : ''}`}
              disabled={relayRemoved}
              onClick={() => setRelaySw(!relaySw)}
            >
              제어 스위치: {relaySw ? 'ON' : 'OFF'}
            </button>
            <button
              className={`btn ${relayFuseBlown ? 'active-danger' : ''}`}
              onClick={() => setRelayFuseBlown(!relayFuseBlown)}
            >
              퓨즈(15A): {relayFuseBlown ? '단선됨' : '정상'}
            </button>
            <button
              className={`btn ${relayRemoved ? 'active-amber' : ''}`}
              onClick={() => {
                setRelayRemoved(!relayRemoved);
                onResetProbes();
              }}
            >
              {relayRemoved ? '릴레이 다시 장착하기' : '릴레이 탈거 (Ω 단품저항 측정)'}
            </button>
          </div>

          <div className="circuit-board">
            <svg viewBox="0 0 680 300" width="100%" style={{ display: 'block', maxHeight: 310 }}>
              {relayRemoved ? (
                <g>
                  <text x={340} y={36} textAnchor="middle" fontSize={15} fontWeight={800} fill="#0f172a">
                    4핀 릴레이 단품 저항 측정 (다이얼 Ω 모드 → 85↔86 측정)
                  </text>
                  <rect x={210} y={60} width={260} height={190} rx={14} fill="#e2e8f0" stroke="#334155" strokeWidth={3} />
                  {/* Internal schematic */}
                  {/* Contact 30-87 */}
                  <line x1={260} y1={110} x2={310} y2={110} stroke="#0f172a" strokeWidth={4} />
                  <line x1={310} y1={110} x2={365} y2={88} stroke="#dc2626" strokeWidth={3.5} />
                  <line x1={370} y1={110} x2={420} y2={110} stroke="#0f172a" strokeWidth={4} />
                  <text x={340} y={80} textAnchor="middle" fontSize={11} fontWeight={700} fill="#475569">
                    접점 (30-87: 굵은 단자, NO)
                  </text>

                  {/* Coil 85-86 + 680Ω parallel surge resistor */}
                  <line x1={260} y1={185} x2={295} y2={185} stroke="#0284c7" strokeWidth={2.5} />
                  <path
                    d="M 295 185 C 300 165, 310 165, 315 185 C 320 165, 330 165, 335 185 C 340 165, 350 165, 355 185 C 360 165, 370 165, 375 185"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="none"
                  />
                  <line x1={375} y1={185} x2={420} y2={185} stroke="#0284c7" strokeWidth={2.5} />
                  <text x={335} y={162} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#0369a1">
                    코일 140Ω
                  </text>
                  {/* Parallel 680Ω resistor */}
                  <path d="M 285 185 L 285 220 L 315 220 L 320 212 L 330 228 L 340 212 L 350 228 L 355 220 L 385 220 L 385 185" stroke="#64748b" strokeWidth={2} fill="none" />
                  <text x={335} y={240} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#475569">
                    서지 방지 병렬저항 680Ω (합성 ≈ 116.1Ω)
                  </text>

                  <ProbeNode id="P30" label="30" x={245} y={110} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="P87" label="87" x={435} y={110} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="P85" label="85" x={245} y={185} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="P86" label="86" x={435} y={185} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                </g>
              ) : (
                <g>
                  {/* Battery + Fuse */}
                  <path d="M 65 135 L 65 75 L 115 75" stroke="#dc2626" strokeWidth={3} fill="none" />
                  {/* Fuse box */}
                  <rect x={115} y={62} width={52} height={26} rx={5} fill={relayFuseBlown ? '#fee2e2' : '#fef9c3'} stroke={relayFuseBlown ? '#dc2626' : '#ca8a04'} strokeWidth={2} />
                  {relayFuseBlown ? (
                    <text x={141} y={79} textAnchor="middle" fontSize={10} fontWeight={800} fill="#dc2626">단선</text>
                  ) : (
                    <path d="M 122 75 Q 131 66 141 75 T 160 75" stroke="#854d0e" strokeWidth={2.2} fill="none" />
                  )}
                  <text x={141} y={54} textAnchor="middle" fontSize={11} fontWeight={700} fill="#334155">퓨즈 15A</text>

                  {/* Power bus to 30 & 85 */}
                  <line x1={167} y1={75} x2={240} y2={75} stroke="#dc2626" strokeWidth={3} />
                  <line x1={210} y1={75} x2={210} y2={160} stroke="#dc2626" strokeWidth={2.5} />
                  <line x1={210} y1={160} x2={240} y2={160} stroke="#dc2626" strokeWidth={2.5} />

                  {/* Relay Housing */}
                  <rect x={230} y={40} width={165} height={155} rx={12} fill="#f1f5f9" stroke="#334155" strokeWidth={2.5} strokeDasharray="6 3" />
                  <text x={312} y={56} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0f172a">
                    4핀 릴레이 (NO)
                  </text>

                  {/* Contact 30 -> 87 */}
                  <line x1={255} y1={75} x2={290} y2={75} stroke="#1e293b" strokeWidth={3.5} />
                  <line
                    x1={290}
                    y1={75}
                    x2={relayEnergized ? 345 : 340}
                    y2={relayEnergized ? 75 : 58}
                    stroke={relayEnergized ? '#16a34a' : '#dc2626'}
                    strokeWidth={3.5}
                  />
                  <line x1={345} y1={75} x2={385} y2={75} stroke="#1e293b" strokeWidth={3.5} />

                  {/* Magnetic dashed coupling */}
                  <line x1={315} y1={84} x2={315} y2={146} stroke={relayEnergized ? '#0284c7' : '#94a3b8'} strokeWidth={2} strokeDasharray="3 3" />

                  {/* Coil 85 -> 86 */}
                  <path
                    d="M 255 160 L 280 160 C 285 142, 295 142, 300 160 C 305 142, 315 142, 320 160 C 325 142, 335 142, 340 160 L 385 160"
                    stroke={relayEnergized ? '#0284c7' : '#475569'}
                    strokeWidth={2.5}
                    fill="none"
                  />

                  {/* Control switch from 86 to GND */}
                  <line x1={385} y1={160} x2={415} y2={160} stroke="#0284c7" strokeWidth={2.5} />
                  <SwitchSymbol x1={415} x2={475} y={160} closed={relaySw} onToggle={() => setRelaySw(!relaySw)} />
                  <path d="M 475 160 L 500 160 L 500 245" stroke="#1e293b" strokeWidth={2.5} fill="none" />

                  {/* Load circuit: 87 -> Parallel Lamps 1 & 2 -> GND */}
                  <path d="M 385 75 L 540 75 L 540 105" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <path d="M 540 75 L 620 75 L 620 105" stroke="#1e293b" strokeWidth={3} fill="none" />
                  <line x1={540} y1={145} x2={540} y2={245} stroke="#1e293b" strokeWidth={3} />
                  <line x1={620} y1={145} x2={620} y2={245} stroke="#1e293b" strokeWidth={3} />
                  <line x1={65} y1={200} x2={65} y2={245} stroke="#1e293b" strokeWidth={3} />
                  <line x1={65} y1={245} x2={620} y2={245} stroke="#1e293b" strokeWidth={3} />

                  {/* Animated flow */}
                  {relayEnergized && (
                    <>
                      <path className="current-flow" d="M 210 75 L 210 160 L 500 160 L 500 245" stroke="#38bdf8" strokeWidth={2.5} fill="none" />
                      <path className="current-flow" d="M 167 75 L 620 75 L 620 245" stroke="#f59e0b" strokeWidth={3} fill="none" />
                    </>
                  )}

                  <BatterySymbol x={65} y={168} voltageLabel="12.6V" />
                  <GroundSymbol x={340} y={245} />

                  <LampSymbol x={540} y={125} resistanceLabel="3Ω" nameLabel="좌램프" litIntensity={lampGlows.l1} />
                  <LampSymbol x={620} y={125} resistanceLabel="3Ω" nameLabel="우램프" litIntensity={lampGlows.l2} />

                  <ProbeNode id="P30" label="30" x={250} y={75} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="P87" label="87" x={380} y={75} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="P85" label="85" x={250} y={160} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="P86" label="86" x={380} y={160} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                  <ProbeNode id="GND" label="GND" x={340} y={245} redPoint={dmm.redPoint} blackPoint={dmm.blackPoint} onClick={onProbeClick} />
                </g>
              )}
            </svg>
          </div>

          <div className="study-note" style={{ marginTop: 14 }}>
            <h4>📘 과제 4번 핵심 정리: 4핀 릴레이 작동 과정</h4>
            <ul>
              <li><b>핀 식별</b>: <b>30(전원) · 87(부하)</b>은 대전류가 흘러 단자가 굵고, <b>85(코일 전원) · 86(코일 접지)</b>은 소전류(약 1/100 수준)로 단자가 가늘거나 도금 처리되어 있습니다.</li>
              <li><b>작동 순서</b>: 제어 스위치 ON → 85→86 코일 여자(전자석화) → 상시 개방(NO) 접점 30-87이 닫힘 → 배터리 대전류가 30→87을 거쳐 병렬 램프 2개를 동시에 점등.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
