import { type Entry } from './api';

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function matchesSearch(text: string, query: string) {
  const searchable = normalize(text);
  return normalize(query.trim()).split(/\s+/).every((term) => searchable.includes(term));
}

export function filterEntries<T extends Pick<Entry, 'number' | 'team' | 'model' | 'drivers' | 'category'>>(
  entries: T[],
  query: string,
) {
  const search = query.trim().replace(/^#/, '');
  return entries.filter((entry) => matchesSearch(
    [entry.number, entry.team, entry.category, entry.model, ...entry.drivers].join(' '),
    search,
  ));
}
