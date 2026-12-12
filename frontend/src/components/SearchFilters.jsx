import { useState } from 'react';
import { CATEGORIES } from '../utils/format.js';
import { inputClass } from '../utils/ui.js';
import Field from './Field.jsx';

const ADVANCED_KEYS = ['venue', 'dateFrom', 'dateTo', 'minPrice', 'maxPrice'];

export default function SearchFilters({ filters, onChange, onClear, error }) {
  const [showMore, setShowMore] = useState(false);

  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });
  const activeAdvanced = ADVANCED_KEYS.filter((key) => String(filters[key]).trim() !== '').length;
  const hasAnyFilter = activeAdvanced > 0 || filters.name.trim() !== '' || filters.category !== '';

  return (
    <section aria-label="Search and filter events" className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-slate-400" aria-hidden="true">
            🔍
          </span>
          <label htmlFor="filter-name" className="sr-only">
            Search by event name
          </label>
          <input
            id="filter-name"
            type="search"
            value={filters.name}
            onChange={set('name')}
            placeholder="Search events by name"
            className={`${inputClass} py-3 pl-11`}
          />
        </div>
        <button
          type="button"
          onClick={() => setShowMore((value) => !value)}
          aria-expanded={showMore}
          className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50"
        >
          More filters
          {activeAdvanced > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-indigo-600 text-xs text-white">
              {activeAdvanced}
            </span>
          )}
          <span aria-hidden="true" className={`transition ${showMore ? 'rotate-180' : ''}`}>
            ▾
          </span>
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Category">
        <button
          type="button"
          onClick={() => onChange({ ...filters, category: '' })}
          aria-pressed={filters.category === ''}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
            filters.category === '' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          All
        </button>
        {CATEGORIES.map((category) => (
          <button
            key={category.value}
            type="button"
            onClick={() => onChange({ ...filters, category: filters.category === category.value ? '' : category.value })}
            aria-pressed={filters.category === category.value}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              filters.category === category.value
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {category.emoji} {category.label}
          </button>
        ))}
        {hasAnyFilter && (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto text-sm font-semibold text-indigo-600 underline-offset-2 hover:underline"
          >
            Clear all filters
          </button>
        )}
      </div>

      {showMore && (
        <div className="animate-fade-in mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Venue" htmlFor="filter-venue">
            <input
              id="filter-venue"
              value={filters.venue}
              onChange={set('venue')}
              placeholder="e.g. City Arena"
              className={inputClass}
            />
          </Field>
          <Field label="From date" htmlFor="filter-date-from">
            <input id="filter-date-from" type="date" value={filters.dateFrom} onChange={set('dateFrom')} className={inputClass} />
          </Field>
          <Field label="To date" htmlFor="filter-date-to">
            <input id="filter-date-to" type="date" value={filters.dateTo} onChange={set('dateTo')} className={inputClass} />
          </Field>
          <Field label="Min price (₹)" htmlFor="filter-min-price">
            <input
              id="filter-min-price"
              type="number"
              min="0"
              inputMode="decimal"
              value={filters.minPrice}
              onChange={set('minPrice')}
              placeholder="0"
              className={inputClass}
            />
          </Field>
          <Field label="Max price (₹)" htmlFor="filter-max-price">
            <input
              id="filter-max-price"
              type="number"
              min="0"
              inputMode="decimal"
              value={filters.maxPrice}
              onChange={set('maxPrice')}
              placeholder="Any"
              className={inputClass}
            />
          </Field>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800 ring-1 ring-amber-200">
          {error}
        </p>
      )}
    </section>
  );
}