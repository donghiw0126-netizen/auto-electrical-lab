/**
 * Lightweight Modified Nodal Analysis (MNA) DC Circuit Solver.
 * Ground node must be named 'GND' (0V).
 * Ideal voltage sources and resistors are supported so any automotive DC circuit
 * (series, parallel, open lamps, relay coils, ammeter shunts) yields exact voltages and currents.
 */

export interface ResistorElement {
  id: string;
  n1: string;
  n2: string;
  resistance: number; // Ohms (Infinity = open circuit)
}

export interface VoltageSourceElement {
  id: string;
  pos: string;
  neg: string;
  voltage: number;
}

export interface CircuitSolution {
  nodeVoltages: Record<string, number>;
  branchCurrents: Record<string, number>; // positive from n1 -> n2
  connectedToGnd: Record<string, boolean>;
}

const G_MIN = 1e-11; // tiny leakage to keep floating nodes numerically stable

export function solveDCCircuit(
  nodes: string[],
  resistors: ResistorElement[],
  voltageSources: VoltageSourceElement[]
): CircuitSolution {
  const uniqueNodes = Array.from(new Set(['GND', ...nodes]));
  const nonGndNodes = uniqueNodes.filter((n) => n !== 'GND');
  const nodeIndex = new Map<string, number>();
  nonGndNodes.forEach((n, idx) => nodeIndex.set(n, idx));

  const N = nonGndNodes.length;
  const M = voltageSources.length;
  const size = N + M;

  const A: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const b: number[] = Array(size).fill(0);

  // Add tiny conductance to ground for numerical stability on floating nodes
  for (let i = 0; i < N; i++) {
    A[i][i] += G_MIN;
  }

  // Stamp resistors
  for (const r of resistors) {
    if (!Number.isFinite(r.resistance) || r.resistance <= 0) continue;
    const g = 1 / r.resistance;
    const i1 = r.n1 === 'GND' ? -1 : (nodeIndex.get(r.n1) ?? -1);
    const i2 = r.n2 === 'GND' ? -1 : (nodeIndex.get(r.n2) ?? -1);
    if (i1 >= 0) A[i1][i1] += g;
    if (i2 >= 0) A[i2][i2] += g;
    if (i1 >= 0 && i2 >= 0) {
      A[i1][i2] -= g;
      A[i2][i1] -= g;
    }
  }

  // Stamp voltage sources
  voltageSources.forEach((vs, k) => {
    const row = N + k;
    const ip = vs.pos === 'GND' ? -1 : (nodeIndex.get(vs.pos) ?? -1);
    const ineg = vs.neg === 'GND' ? -1 : (nodeIndex.get(vs.neg) ?? -1);
    if (ip >= 0) {
      A[ip][row] += 1;
      A[row][ip] += 1;
    }
    if (ineg >= 0) {
      A[ineg][row] -= 1;
      A[row][ineg] -= 1;
    }
    b[row] = vs.voltage;
  });

  // Gaussian elimination with partial pivoting
  const x = solveLinearSystem(A, b);

  const nodeVoltages: Record<string, number> = { GND: 0 };
  nonGndNodes.forEach((n, idx) => {
    const v = x[idx];
    nodeVoltages[n] = Math.abs(v) < 1e-6 ? 0 : v;
  });

  const branchCurrents: Record<string, number> = {};
  for (const r of resistors) {
    if (!Number.isFinite(r.resistance)) {
      branchCurrents[r.id] = 0;
    } else {
      const v1 = nodeVoltages[r.n1] ?? 0;
      const v2 = nodeVoltages[r.n2] ?? 0;
      const cur = (v1 - v2) / r.resistance;
      branchCurrents[r.id] = Math.abs(cur) < 1e-6 ? 0 : cur;
    }
  }

  // Check connectivity to GND (ignoring open resistors)
  const adj = new Map<string, string[]>();
  uniqueNodes.forEach((n) => adj.set(n, []));
  for (const r of resistors) {
    if (Number.isFinite(r.resistance)) {
      adj.get(r.n1)?.push(r.n2);
      adj.get(r.n2)?.push(r.n1);
    }
  }
  for (const vs of voltageSources) {
    adj.get(vs.pos)?.push(vs.neg);
    adj.get(vs.neg)?.push(vs.pos);
  }
  const visited = new Set<string>(['GND']);
  const queue = ['GND'];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  const connectedToGnd: Record<string, boolean> = {};
  uniqueNodes.forEach((n) => {
    connectedToGnd[n] = visited.has(n);
  });

  return { nodeVoltages, branchCurrents, connectedToGnd };
}

/**
 * Measures equivalent resistance between nodeA and nodeB on a passive resistor network.
 * Returns Infinity if open circuit.
 */
export function measureEquivalentResistance(
  nodes: string[],
  resistors: ResistorElement[],
  nodeA: string,
  nodeB: string
): number {
  if (nodeA === nodeB) return 0.05; // probe lead resistance

  // Inject 1A test source from nodeA to nodeB (using nodeB as temporary reference)
  const remappedNodes = nodes.map((n) => (n === nodeB ? 'GND' : n === 'GND' ? '__ORIG_GND__' : n));
  const mapName = (n: string) => (n === nodeB ? 'GND' : n === 'GND' ? '__ORIG_GND__' : n);
  const targetA = mapName(nodeA);

  const mappedRes: ResistorElement[] = resistors
    .filter((r) => Number.isFinite(r.resistance))
    .map((r) => ({
      ...r,
      n1: mapName(r.n1),
      n2: mapName(r.n2),
    }));

  // Check if targetA is reachable from GND (nodeB)
  const adj = new Map<string, string[]>();
  for (const n of remappedNodes) adj.set(n, []);
  adj.set('GND', []);
  for (const r of mappedRes) {
    if (!adj.has(r.n1)) adj.set(r.n1, []);
    if (!adj.has(r.n2)) adj.set(r.n2, []);
    adj.get(r.n1)!.push(r.n2);
    adj.get(r.n2)!.push(r.n1);
  }
  const visited = new Set<string>(['GND']);
  const q = ['GND'];
  while (q.length) {
    const c = q.shift()!;
    for (const nxt of adj.get(c) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        q.push(nxt);
      }
    }
  }
  if (!visited.has(targetA)) return Infinity;

  // Apply 1V voltage source between targetA and GND, measure current through source
  const unique = Array.from(new Set(['GND', ...remappedNodes]));
  const nonGnd = unique.filter((n) => n !== 'GND');
  const idxMap = new Map<string, number>();
  nonGnd.forEach((n, i) => idxMap.set(n, i));
  const N = nonGnd.length;
  const size = N + 1;
  const A: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const b: number[] = Array(size).fill(0);
  for (let i = 0; i < N; i++) A[i][i] += G_MIN;
  for (const r of mappedRes) {
    const g = 1 / Math.max(r.resistance, 1e-5);
    const i1 = r.n1 === 'GND' ? -1 : (idxMap.get(r.n1) ?? -1);
    const i2 = r.n2 === 'GND' ? -1 : (idxMap.get(r.n2) ?? -1);
    if (i1 >= 0) A[i1][i1] += g;
    if (i2 >= 0) A[i2][i2] += g;
    if (i1 >= 0 && i2 >= 0) {
      A[i1][i2] -= g;
      A[i2][i1] -= g;
    }
  }
  const ia = idxMap.get(targetA)!;
  A[ia][N] = 1;
  A[N][ia] = 1;
  b[N] = 1.0;

  const sol = solveLinearSystem(A, b);
  const current = Math.abs(sol[N]);
  if (current < 1e-8) return Infinity;
  return 1.0 / current;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) {
        maxRow = row;
      }
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-14) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) < 1e-14 ? 0 : sum / M[i][i];
  }
  return x;
}
