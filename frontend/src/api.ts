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
}

export interface Entry {
  number: string;
  team: string;
  model: string;
  drivers: string[];
  status: 'classified' | 'dnf';
  position: number | null;
  completed_laps: number;
  official_time_ms: number;
  penalty_ms: number;
  penalty_reason: string | null;
}

export interface RaceDetail {
  race: Race;
  entries: Entry[];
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
    throw new Error(body?.detail ?? 'The recap could not be loaded.');
  }
  return response.json();
}

export function loadRaces(signal?: AbortSignal) {
  return request<Race[]>('/races', signal);
}

export function loadRace(id: string, signal?: AbortSignal) {
  return request<RaceDetail>('/races/' + encodeURIComponent(id), signal);
}

export function loadRecap(id: string, car: string, signal?: AbortSignal) {
  return request<Recap>('/races/' + encodeURIComponent(id) + '/cars/' + encodeURIComponent(car) + '/recap', signal);
}
