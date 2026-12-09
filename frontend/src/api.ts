export interface Source {
  id: string;
  label: string;
  url: string;
  pages: string;
}

export interface Race {
  id: string;
  label: string;
  name: string;
  venue: string;
  date: string;
  class_name: string;
  revision: string;
  featured_car: string;
  featured_rival: string;
  track_layout?: TrackLayout | null;
}

export type TrackLayout = 'nls' | '24h';

export function trackLayout(race: Race, sources: Source[]): TrackLayout | undefined {
  if (!sources.some((source) => source.id === 'sector-map')) return undefined;
  return race.track_layout ?? (race.id === 'n24-2026' ? '24h' : undefined);
}

export interface Entry {
  number: string;
  team: string;
  model: string;
  drivers: string[];
  status: 'classified' | 'dnf' | 'dnc' | 'dns' | 'dsq';
  category: string | null;
  position: number | null;
  sp9_position: number | null;
  completed_laps: number;
  official_time_ms: number | null;
  penalty_ms: number;
  penalty_reason: string | null;
  clock_offset_ms?: number;
}

export interface RaceDetail {
  race: Race & { sources: Source[] };
  entries: Entry[];
}

export interface DriverSummary {
  id: string;
  name: string;
  race_count: number;
}

export interface DriverEntry {
  race_id: string;
  race_label: string;
  race_name: string;
  date: string;
  number: string;
  team: string;
  model: string;
  category: string;
  status: Entry['status'];
  position: number | null;
  completed_laps: number;
}

export interface DriverProfile {
  id: string;
  name: string;
  entries: DriverEntry[];
}

export interface LapSample {
  lap: number;
  time_ms: number;
  driver: string;
  pit_in: boolean;
  pit_out: boolean;
}

export interface Stint {
  start_lap: number;
  end_lap: number;
  driver: string;
  driver_code: number | null;
  pit_in: boolean;
  stationary_ms: number | null;
}

export interface LeaderCheckpoint {
  lap: number;
  leader: string;
  gaps_ms: Partial<Record<string, number>>;
}

export interface FieldAnalysis {
  cars: Record<string, { laps: LapSample[]; stints: Stint[]; best_lap: LapSample | null }>;
  gaps: Record<string, LeaderCheckpoint[]>;
}

export interface RaceSummary extends Race {
  entry_count: number;
  winner: Entry | null;
}

export interface SeasonRound {
  id: string;
  label: string;
  name?: string;
  date: string;
  end_date?: string;
  hours?: number;
  status: 'completed' | 'cancelled' | 'abandoned' | 'provisional' | 'scheduled';
  source_url?: string;
  race: RaceSummary | null;
  entries: Pick<Entry, 'number' | 'team' | 'model' | 'drivers' | 'category'>[];
}

export interface Season {
  year: number;
  name: string;
  source_url: string;
  rounds: SeasonRound[];
  events: SeasonRound[];
}

export interface GapPoint {
  lap: number;
  gap_ms: number | null;
  selected_elapsed_ms: number | null;
  rival_elapsed_ms: number | null;
  selected_driver: string | null;
  rival_driver: string | null;
  selected_change: boolean;
  rival_change: boolean;
  selected_pit: boolean;
  rival_pit: boolean;
  in_pit_window: boolean;
}

export interface PitStop {
  stop: number;
  clock: string;
  duration_ms: number;
  lap: number | null;
  page: number;
}

export interface Moment {
  kind: 'gain' | 'loss' | 'pit_cycle' | 'largest_lead' | 'order_change';
  start_lap: number;
  end_lap: number;
  start_gap_ms: number;
  end_gap_ms: number;
  delta_ms: number;
  peak_lap: number | null;
  peak_gap_ms: number | null;
}

export interface Finish {
  selected_lap_sum_ms: number | null;
  rival_lap_sum_ms: number | null;
  raw_gap_ms: number | null;
  official_gap_ms: number | null;
  penalty_reversal: boolean;
  selected_reconciles: boolean;
  rival_reconciles: boolean;
}

export interface Fight {
  number: string;
  close_laps: number;
  order_changes: number;
  raw_finish_gap_ms: number | null;
  penalty_reversal: boolean;
  start_lap: number;
  end_lap: number;
  start_gap_ms: number;
  end_gap_ms: number;
}

export interface Comparison {
  points: GapPoint[];
  moments: Moment[];
  finish: Finish;
  pit_stops: PitStop[];
  pit_markers: number[];
}

export interface SectorChange {
  lap: number;
  sector: number;
  ahead: string;
  behind: string;
  before_ms: number;
  after_ms: number;
}

export interface SectorAnalysis {
  splits: Partial<Record<string, Partial<Record<number, number[]>>>>;
  changes: SectorChange[];
  theoretical_laps?: Partial<Record<string, TheoreticalLap>>;
}

export interface TheoreticalLap {
  time_ms: number;
  sectors: { lap: number; time_ms: number }[];
}

export interface Recap {
  car: Entry;
  lap_sum_ms: number | null;
  time_reconciles: boolean;
  pit_stops: PitStop[];
  pit_markers: number[];
  fights: Fight[];
  comparisons: Record<string, Comparison>;
  sources: Source[];
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/v1' + path, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail ?? 'Race data could not be loaded.');
  }
  return response.json();
}

export function loadRaces(signal?: AbortSignal) {
  return request<Race[]>('/races', signal);
}

export function loadDrivers(query: string, limit: number, offset: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query, limit: String(limit), offset: String(offset) });
  return request<DriverSummary[]>('/drivers?' + params, signal);
}

export function loadDriver(pathSegment: string, signal?: AbortSignal) {
  return request<DriverProfile>('/drivers/' + pathSegment, signal);
}

export function loadSeason(year: number, signal?: AbortSignal) {
  return request<Season>('/seasons/' + year, signal);
}

export function loadRace(id: string, signal?: AbortSignal) {
  return request<RaceDetail>('/races/' + encodeURIComponent(id), signal);
}

export function loadAnalysis(id: string, signal?: AbortSignal) {
  return request<FieldAnalysis>('/races/' + encodeURIComponent(id) + '/analysis', signal);
}

export function loadSectors(id: string, signal?: AbortSignal) {
  return request<SectorAnalysis>('/races/' + encodeURIComponent(id) + '/sectors', signal);
}

export function loadRecap(id: string, car: string, signal?: AbortSignal) {
  return request<Recap>('/races/' + encodeURIComponent(id) + '/cars/' + encodeURIComponent(car) + '/recap', signal);
}
