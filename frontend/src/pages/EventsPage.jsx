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

  const hasFilters = Object.values(filters).some((value) => String(value).trim() !== '');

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
        {events !== null && (
          <p className="mb-4 text-sm font-medium text-slate-500">
            {loading ? 'Searching…' : `${plural(events.length, 'event')} found`}
          </p>
        )}

        {events === null ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <EventCardSkeleton key={index} />
            ))}
          </div>
        ) : events.length === 0 ? (
          <EmptyState
            icon={hasFilters ? '🔎' : '🎟️'}
            title={hasFilters ? 'No events match your search' : 'No upcoming events yet'}
            action={
              hasFilters ? (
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
            {hasFilters
              ? 'Try a different name, a wider date range or a higher price limit.'
              : 'Check back soon. New events are added regularly.'}
          </EmptyState>
        ) : (
          <div className={`grid gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
            {events.map((event) => (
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