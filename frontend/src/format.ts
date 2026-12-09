import { type Entry } from './api';

export function seconds(value: number, precision = 3): string {
  return (Math.abs(value) / 1000).toFixed(precision) + 's';
}

export function signed(value: number, precision = 3): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return sign + seconds(value, precision);
}

export function gapLabel(value: number | null, precision = 3): string {
  if (value === null) return 'Unavailable';
  if (value === 0) return 'Level';
  return seconds(value, precision) + (value > 0 ? ' ahead' : ' behind');
}

export function raceTime(value: number): string {
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor(value / 60_000) % 60;
  const seconds = ((value % 60_000) / 1000).toFixed(3).padStart(6, '0');
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + seconds : minutes + ':' + seconds;
}

export function lapRange(from: number, to: number): string {
  return from === to ? 'Lap ' + from : 'Laps ' + from + '–' + to;
}
export function position(entry: Pick<Entry, 'position' | 'status'>): string {
  return entry.position == null ? entry.status.toUpperCase() : 'P' + entry.position;
}

export function sp9Position(entry: Entry): string {
  return entry.sp9_position == null ? position(entry) : 'P' + entry.sp9_position;
}

export function duelPosition(entry: Entry, other: Entry): string {
  return entry.category === other.category ? position(entry) : sp9Position(entry);
}

export function eventDate(date: string, year = false): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC',
  }).format(new Date(date));
}

export function eventDates(start: string, end?: string): string {
  if (!end || start === end) return eventDate(start);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
  }).formatRange(new Date(start), new Date(end));
}
