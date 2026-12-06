import { useEffect, useRef, useState } from 'react';
import { type Entry } from './api';

function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function filterEntries(entries: Entry[], query: string) {
  const terms = normalize(query.trim().replace(/^#/, '')).split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    const searchable = normalize([entry.number, entry.team, ...entry.drivers].join(' '));
    return terms.every((term) => searchable.includes(term));
  });
}

interface Props {
  entries: Entry[];
  selected: string;
  onSelect: (number: string) => void;
}

export function CarPicker({ entries, selected, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const matches = filterEntries(entries, query);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(number: string) {
    onSelect(number);
    close();
  }

  return (
    <div className="car-picker" ref={wrapper} onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        close();
      }
    }}>
      <button
        ref={trigger}
        type="button"
        className="control car-trigger"
        aria-label="Choose car"
        aria-expanded={open}
        aria-controls={open ? 'car-picker-panel' : undefined}
        onClick={() => {
          setQuery('');
          setOpen((isOpen) => !isOpen);
        }}
      >
        <span className="mono">#{selected}</span>
        <span>Choose car</span>
        <span className="chevron" aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="picker-panel" id="car-picker-panel">
          <label htmlFor="car-search">Find a car</label>
          <input
            id="car-search"
            ref={input}
            type="search"
            placeholder="Team, car number, or driver"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches.length > 0) {
                event.preventDefault();
                choose(matches[0].number);
              }
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                wrapper.current?.querySelector<HTMLButtonElement>('.picker-option')?.focus();
              }
            }}
          />
          <div className="picker-options">
            {matches.map((entry) => (
              <button
                key={entry.number}
                type="button"
                className="picker-option"
                aria-current={entry.number === selected ? 'true' : undefined}
                onClick={() => choose(entry.number)}
              >
                <span className="mono">#{entry.number}</span>
                <span><strong>{entry.team}</strong><small>{entry.drivers.join(' · ')}</small></span>
                <span className="mono picker-position">{entry.position ? 'P' + entry.position : 'DNF'}</span>
              </button>
            ))}
            {matches.length === 0 && <p className="empty-search" role="status">No matching cars.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
