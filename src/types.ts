export type DialPosition =
  | 'OFF_L'
  | 'V'
  | 'mV'
  | 'OHM_CONT_DIODE'
  | 'HZ'
  | 'A'
  | 'mA'
  | 'OFF_R';

export type OhmSubMode = 'OHM' | 'CONT' | 'DIODE';
export type AcDcSubMode = 'DC' | 'AC';
export type RedJack = 'V_OHM' | '10A';
export type ActiveProbe = 'RED' | 'BLACK';

export interface MultimeterState {
  dial: DialPosition;
  ohmSubMode: OhmSubMode;
  acDcSubMode: AcDcSubMode;
  redJack: RedJack;
  hold: boolean;
  backlight: boolean;
  activeProbe: ActiveProbe;
  redPoint: string | null;
  blackPoint: string | null;
}

export interface MeasurementOutput {
  display: string;
  unit: string;
  subLabel?: string;
  beep?: boolean;
  warning?: string;
  rawValue?: number | null;
}

export interface TestPointDef {
  id: string;
  label: string;
  x: number;
  y: number;
  description?: string;
}

export interface ClampMeterState {
  enabled: boolean;
  attachedPoint: string | null;
}
