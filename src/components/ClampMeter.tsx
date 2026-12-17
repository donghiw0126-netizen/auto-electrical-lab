import React from 'react';
import { Gauge } from 'lucide-react';

interface ClampMeterProps {
  title: string;
  currentAmps: number | null;
  attachedLabel: string | null;
  onDetach?: () => void;
  hint?: string;
}

export const ClampMeter: React.FC<ClampMeterProps> = ({
  title,
  currentAmps,
  attachedLabel,
  onDetach,
  hint,
}) => {
  return (
    <div
      className="card"
      style={{
        background: 'linear-gradient(160deg, #1e293b 0%, #0f172a 100%)',
        border: '1px solid #f59e0b',
        padding: '12px 14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Gauge size={16} color="#fbbf24" />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fef08a' }}>
            {title}
          </span>
        </div>
        <span className="badge-pill badge-warn">DC 400A</span>
      </div>

      <div
        style={{
          background: '#8fa18a',
          border: '3px solid #1f2937',
          borderRadius: 6,
          padding: '8px 12px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          color: '#141c13',
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 700 }}>
          {attachedLabel ? `측정중: ${attachedLabel}` : '배선 미집게'}
        </span>
        <div>
          <span className="mono" style={{ fontSize: 24, fontWeight: 700 }}>
            {currentAmps === null ? '0.0' : currentAmps.toFixed(1)}
          </span>
          <span className="mono" style={{ fontSize: 13, fontWeight: 700, marginLeft: 4 }}>
            A
          </span>
        </div>
      </div>

      {hint && (
        <p style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 8 }}>{hint}</p>
      )}
      {attachedLabel && onDetach && (
        <button
          type="button"
          className="btn"
          style={{ marginTop: 8, width: '100%', justifyContent: 'center' }}
          onClick={onDetach}
        >
          클램프 해제
        </button>
      )}
    </div>
  );
};
