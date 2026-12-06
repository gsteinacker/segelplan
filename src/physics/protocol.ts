import type { BoatPreset, Trims, WindState } from '../model/types';
import type { AeroResult } from './aero';
import type { SliceField, Streamline } from './flow';
import type { HydroModel, Resistance } from './hydro';
import type { PolarPoint } from './vpp';

export type AeroLite = Omit<AeroResult, 'flow'>;

export interface VppLite {
  aero: AeroLite;
  hydro: HydroModel;
  res: Resistance | null;
  speed: number; heel: number; vmg: number;
  rightingMoment: number; heelMomentTotal: number;
  converged: boolean;
  trims: Trims;
}

export interface FlowRequest { height: number; lines: number; tips: boolean; field: boolean }

export type TrimKey = 'sheet' | 'twist' | 'camber' | 'draft';
export interface Variant { label: string; boat: BoatPreset; trims: Trims; wind: WindState; optimize: boolean | TrimKey[] }

export interface VariantResult { label: string; result: VppLite; trims: Trims }

export type ToWorker =
  | { id: number; type: 'solve'; boat: BoatPreset; trims: Trims; wind: WindState; flow: FlowRequest | null }
  | { id: number; type: 'optimize'; boat: BoatPreset; trims: Trims; wind: WindState }
  | { id: number; type: 'polar'; boat: BoatPreset; trims: Trims; crew: number; tws: number[]; twa: number[] }
  | { id: number; type: 'compare'; variants: Variant[] }
  | { id: number; type: 'cancel' };

export type FromWorker =
  | { id: number; type: 'solved'; result: VppLite }
  | { id: number; type: 'flow'; lines: Streamline[]; field: SliceField | null }
  | { id: number; type: 'optimized'; trims: Trims }
  | { id: number; type: 'polarPoint'; point: PolarPoint; done: number; total: number }
  | { id: number; type: 'polarDone' }
  | { id: number; type: 'compared'; results: VariantResult[] }
  | { id: number; type: 'error'; message: string };
