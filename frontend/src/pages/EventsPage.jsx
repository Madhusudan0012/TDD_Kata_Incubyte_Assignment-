import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { eventsApi } from '../api/index.js';
import BookModal from '../components/BookModal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import EventCard, { EventCardSkeleton } from '../components/EventCard.jsx';
import SearchFilters from '../components/SearchFilters.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatPrice, plural } from '../utils/format.js';

const EMPTY_FILTERS = { name: '', venue: '', category: '', dateFrom: '', dateTo: '', minPrice: '', maxPrice: '' };

/** Sold-out events always go last, so the interesting ones stay on top. */
const seatsLeft = (event) => (event.seatsAvailable > 0 ? event.seatsAvailable : Number.POSITIVE_INFINITY);

const SORTS = {
  soonest: { label: 'Soonest first', compare: (a, b) => new Date(a.date) - new Date(b.date) },
  priceLow: { label: 'Price: low to high', compare: (a, b) => a.price - b.price },
  priceHigh: { label: 'Price: high to low', compare: (a, b) => b.price - a.price },
  seats: { label: 'Fewest seats left', compare: (a, b) => seatsLeft(a) - seatsLeft(b) },
};

/** Checks the filters before calling the API, so the user gets instant feedback. */
function validateFilters({ dateFrom, dateTo, minPrice, maxPrice }) {
  if (dateFrom && dateTo && dateFrom > dateTo) return '"From date" must not be after "To date".';
  if (minPrice !== '' && (Number.isNaN(Number(minPrice)) || Number(minPrice) < 0)) return 'Min price must be 0 or more.';
  if (maxPrice !== '' && (Number.isNaN(Number(maxPrice)) || Number(maxPrice) < 0)) return 'Max price must be 0 or more.';
  if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) {
    return 'Min price must not be higher than max price.';
  }
  return '';
}

export default function EventsPage() {
  const toast = useToast();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [events, setEvents] = useState(null); // null until the first load finishes
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [bookingEvent, setBookingEvent] = useState(null);
  const [sort, setSort] = useState('soonest');
  const [hideSoldOut, setHideSoldOut] = useState(false);

  const filterError = useMemo(() => validateFilters(filters), [filters]);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    if (filterError) return undefined;

    let cancelled = false;
    setLoading(true);
    // Wait a moment after typing stops, so we do not call the API on every keystroke.
    const timer = setTimeout(async () => {
      try {
        const data = await eventsApi.search(filters);
        if (cancelled) return;
        setEvents(data.events);
        setError('');
      } catch (err) {
        if (cancelled) return;
        setError(err.message);
        setEvents((current) => current ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters, filterError, reloadKey]);

  // Sorting and "hide sold out" happen in the browser, on the results already loaded.
  const shown = useMemo(() => {
    if (events === null) return null;
    const list = hideSoldOut ? events.filter((event) => event.seatsAvailable > 0) : events;
    return [...list].sort(SORTS[sort].compare);
  }, [events, sort, hideSoldOut]);

  const hasFilters = Object.values(filters).some((value) => String(value).trim() !== '');
  const everythingSoldOut = shown !== null && shown.length === 0 && events.length > 0 && hideSoldOut;

  function handleBooked(booking, event) {
    setBookingEvent(null);
    reload();
    toast.success(
      `Booked ${plural(booking.tickets, 'ticket')} for ${event.name}. Total ${formatPrice(booking.totalPrice)}.`,
    );
  }

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-indigo-600 via-violet-600 to-fuchsia-600 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute -right-16 -top-16 size-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-fuchsia-300/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-indigo-200">Upcoming events</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-5xl">Find your next unforgettable experience</h1>
          <p className="mt-3 text-base text-indigo-100 sm:text-lg">
            Concerts, conferences, sports and theatre. Pick a date, grab your seats and you are in.
          </p>
        </div>
      </section>

      <SearchFilters
        filters={filters}
        onChange={setFilters}
        onClear={() => setFilters(EMPTY_FILTERS)}
        error={filterError}
      />

      <ErrorBanner message={error} onRetry={reload} />

      <section aria-live="polite" aria-busy={loading}>
        {shown !== null && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-500">
              {loading ? 'Searching…' : `${plural(shown.length, 'event')} found`}
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={hideSoldOut}
                  onChange={(e) => setHideSoldOut(e.target.checked)}
                  className="size-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                />
                Hide sold out
              </label>
              <div className="flex items-center gap-2">
                <label htmlFor="events-sort" className="text-sm font-medium text-slate-500">
                  Sort by
                </label>
                <select
                  id="events-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-lg border-0 bg-white py-1.5 pl-3 pr-8 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-indigo-600"
                >
                  {Object.entries(SORTS).map(([id, option]) => (
                    <option key={id} value={id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {shown === null ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <EventCardSkeleton key={index} />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={everythingSoldOut ? '🔥' : hasFilters ? '🔎' : '🎟️'}
            title={
              everythingSoldOut
                ? 'Everything here is sold out'
                : hasFilters
                  ? 'No events match your search'
                  : 'No upcoming events yet'
            }
            action={
              everythingSoldOut ? (
                <button
                  type="button"
                  onClick={() => setHideSoldOut(false)}
                  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  Show sold-out events
                </button>
              ) : hasFilters ? (
                <button
                  type="button"
                  onClick={() => setFilters(EMPTY_FILTERS)}
                  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  Clear all filters
                </button>
              ) : (
                <Link to="/bookings" className="text-sm font-semibold text-indigo-600 hover:underline">
                  View my bookings
                </Link>
              )
            }
          >
            {everythingSoldOut
              ? 'Untick "Hide sold out" to see them anyway.'
              : hasFilters
                ? 'Try a different name, a wider date range or a higher price limit.'
                : 'Check back soon. New events are added regularly.'}
          </EmptyState>
        ) : (
          <div className={`grid gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
            {shown.map((event) => (
              <EventCard key={event.id} event={event} onBook={setBookingEvent} />
            ))}
          </div>
        )}
      </section>

      {bookingEvent && (
        <BookModal
          event={bookingEvent}
          onClose={() => setBookingEvent(null)}
          onBooked={handleBooked}
          onRefresh={reload}
        />
      )}
    </div>
  );
}