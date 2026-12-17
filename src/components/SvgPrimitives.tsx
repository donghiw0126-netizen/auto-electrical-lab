import React from 'react';

interface ProbeNodeProps {
  id: string;
  label: string;
  x: number;
  y: number;
  redPoint: string | null;
  blackPoint: string | null;
  onClick: (id: string) => void;
  radius?: number;
  darkBg?: boolean;
}

export const ProbeNode: React.FC<ProbeNodeProps> = ({
  id,
  label,
  x,
  y,
  redPoint,
  blackPoint,
  onClick,
  radius = 15,
  darkBg = false,
}) => {
  const isRed = redPoint === id;
  const isBlack = blackPoint === id;

  return (
    <g onClick={() => onClick(id)} style={{ cursor: 'pointer' }}>
      {/* Outer ring highlight when probed */}
      {isRed && (
        <circle
          cx={x}
          cy={y}
          r={radius + 6}
          fill="none"
          stroke="#ef4444"
          strokeWidth={3}
          strokeDasharray="4 2"
        />
      )}
      {isBlack && (
        <circle
          cx={x}
          cy={y}
          r={radius + (isRed ? 10 : 6)}
          fill="none"
          stroke={darkBg ? '#e2e8f0' : '#0f172a'}
          strokeWidth={3}
        />
      )}

      <circle
        className="tp-circle"
        cx={x}
        cy={y}
        r={radius}
        fill={isRed ? '#fee2e2' : isBlack ? '#e2e8f0' : darkBg ? '#1e293b' : '#ffffff'}
        stroke={isRed ? '#dc2626' : isBlack ? '#0f172a' : darkBg ? '#38bdf8' : '#1e293b'}
        strokeWidth={2.2}
      />
      <text
        x={x}
        y={y + 4.5}
        textAnchor="middle"
        fontSize={label.length > 2 ? 10 : 13}
        fontWeight={800}
        fill={isRed ? '#991b1b' : isBlack ? '#0f172a' : darkBg ? '#f8fafc' : '#0f172a'}
        style={{ userSelect: 'none' }}
      >
        {label}
      </text>

      {/* Probe Tip Indicators */}
      {isRed && (
        <g transform={`translate(${x - 16}, ${y - radius - 16})`}>
          <rect x={0} y={0} width={16} height={13} rx={3} fill="#dc2626" />
          <text x={8} y={10} textAnchor="middle" fontSize={9} fontWeight={800} fill="#fff">
            +
          </text>
        </g>
      )}
      {isBlack && (
        <g transform={`translate(${x + 2}, ${y - radius - 16})`}>
          <rect x={0} y={0} width={16} height={13} rx={3} fill="#0f172a" stroke="#94a3b8" strokeWidth={0.8} />
          <text x={8} y={10} textAnchor="middle" fontSize={9} fontWeight={800} fill="#fff">
            -
          </text>
        </g>
      )}
    </g>
  );
};

export const BatterySymbol: React.FC<{ x: number; y: number; voltageLabel?: string }> = ({
  x,
  y,
  voltageLabel = '12V',
}) => (
  <g>
    {/* Top wire down to positive plate */}
    <line x1={x} y1={y - 32} x2={x} y2={y - 16} stroke="#1e293b" strokeWidth={2.5} />
    {/* Long plate (+) */}
    <line x1={x - 16} y1={y - 16} x2={x + 16} y2={y - 16} stroke="#dc2626" strokeWidth={3} />
    {/* Short thick plate (-) */}
    <line x1={x - 9} y1={y - 7} x2={x + 9} y2={y - 7} stroke="#1e293b" strokeWidth={4} />
    {/* Second cell */}
    <line x1={x - 16} y1={y + 4} x2={x + 16} y2={y + 4} stroke="#dc2626" strokeWidth={2.5} />
    <line x1={x - 9} y1={y + 13} x2={x + 9} y2={y + 13} stroke="#1e293b" strokeWidth={4} />
    {/* Bottom wire */}
    <line x1={x} y1={y + 13} x2={x} y2={y + 32} stroke="#1e293b" strokeWidth={2.5} />
    <text x={x - 24} y={y - 13} fontSize={13} fontWeight={800} fill="#dc2626">
      +
    </text>
    <text x={x - 23} y={y + 17} fontSize={14} fontWeight={800} fill="#1e293b">
      -
    </text>
    <text x={x + 22} y={y + 4} fontSize={13} fontWeight={800} fill="#0f172a">
      {voltageLabel}
    </text>
  </g>
);

export const GroundSymbol: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g>
    <line x1={x - 14} y1={y} x2={x + 14} y2={y} stroke="#1e293b" strokeWidth={2.5} />
    <line x1={x - 10} y1={y} x2={x - 14} y2={y + 8} stroke="#1e293b" strokeWidth={2} />
    <line x1={x - 3} y1={y} x2={x - 7} y2={y + 8} stroke="#1e293b" strokeWidth={2} />
    <line x1={x + 4} y1={y} x2={x} y2={y + 8} stroke="#1e293b" strokeWidth={2} />
    <line x1={x + 11} y1={y} x2={x + 7} y2={y + 8} stroke="#1e293b" strokeWidth={2} />
  </g>
);

export const LampSymbol: React.FC<{
  x: number;
  y: number;
  resistanceLabel: string;
  nameLabel?: string;
  litIntensity: number; // 0..1
  isOpen?: boolean;
}> = ({ x, y, resistanceLabel, nameLabel, litIntensity, isOpen = false }) => {
  const glow = Math.min(1, Math.max(0, litIntensity));
  return (
    <g>
      {glow > 0.05 && !isOpen && (
        <circle
          cx={x}
          cy={y}
          r={28}
          fill={`rgba(250, 204, 21, ${0.18 + glow * 0.4})`}
        />
      )}
      <circle
        cx={x}
        cy={y}
        r={20}
        fill={isOpen ? '#fee2e2' : glow > 0.05 ? `rgba(254, 240, 138, ${0.35 + glow * 0.65})` : '#ffffff'}
        stroke={isOpen ? '#dc2626' : '#1e293b'}
        strokeWidth={2.4}
      />
      {/* Filament loop */}
      {isOpen ? (
        <>
          <path d={`M ${x - 14} ${y} L ${x - 5} ${y - 6}`} stroke="#dc2626" strokeWidth={2.2} fill="none" />
          <path d={`M ${x + 5} ${y - 6} L ${x + 14} ${y}`} stroke="#dc2626" strokeWidth={2.2} fill="none" />
          <line x1={x - 6} y1={y - 12} x2={x + 6} y2={y + 2} stroke="#dc2626" strokeWidth={2} />
          <line x1={x + 6} y1={y - 12} x2={x - 6} y2={y + 2} stroke="#dc2626" strokeWidth={2} />
        </>
      ) : (
        <path
          d={`M ${x - 16} ${y} L ${x - 7} ${y} C ${x - 7} ${y - 12}, ${x - 1} ${y - 12}, ${x} ${y} C ${x + 1} ${y - 12}, ${x + 7} ${y - 12}, ${x + 7} ${y} L ${x + 16} ${y}`}
          stroke={glow > 0.05 ? '#ca8a04' : '#1e293b'}
          strokeWidth={2.2}
          fill="none"
        />
      )}
      <text x={x} y={y - 26} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#0f172a">
        {resistanceLabel}
      </text>
      {nameLabel && (
        <text x={x} y={y + 35} textAnchor="middle" fontSize={12} fontWeight={700} fill={isOpen ? '#dc2626' : '#334155'}>
          {nameLabel} {isOpen ? '(단선)' : ''}
        </text>
      )}
    </g>
  );
};

export const SwitchSymbol: React.FC<{
  x1: number;
  x2: number;
  y: number;
  closed: boolean;
  onToggle: () => void;
}> = ({ x1, x2, y, closed, onToggle }) => (
  <g onClick={onToggle} style={{ cursor: 'pointer' }}>
    <rect x={x1 - 4} y={y - 22} width={x2 - x1 + 8} height={36} fill="transparent" />
    <circle cx={x1} cy={y} r={4} fill="#1e293b" />
    <circle cx={x2} cy={y} r={4} fill="#1e293b" />
    <line
      x1={x1}
      y1={y}
      x2={closed ? x2 : x2 - 4}
      y2={closed ? y : y - 18}
      stroke={closed ? '#16a34a' : '#dc2626'}
      strokeWidth={3}
      strokeLinecap="round"
    />
    <text
      x={(x1 + x2) / 2}
      y={y + 20}
      textAnchor="middle"
      fontSize={11}
      fontWeight={700}
      fill={closed ? '#15803d' : '#b91c1c'}
    >
      SW ({closed ? 'ON' : 'OFF'})
    </text>
  </g>
);
