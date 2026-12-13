import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { bookingsApi } from '../api/index.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { categoryMeta, formatDateTime, formatPrice, hasStarted, plural } from '../utils/format.js';
import Button from '../components/Button.jsx';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'cancelled', label: 'Cancelled' },
];

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-slate-900">{value}</p>
    </div>
  );
}

function StatusBadge({ status }) {
  return status === 'cancelled' ? (
    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">Cancelled</span>
  ) : (
    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">Confirmed</span>
  );
}

/** Explains, in words, why a confirmed booking has no Cancel button. */
function cancelNote(booking) {
  if (booking.status !== 'confirmed' || booking.canCancel) return '';
  if (!booking.event) return 'This event has been removed.';
  return hasStarted(booking.event.date) ? 'The event has started, so this booking can no longer be cancelled.' : '';
}

function BookingCard({ booking, onCancel }) {
  const { event } = booking;
  const meta = categoryMeta(event?.category);
  const note = cancelNote(booking);
  const cancelled = booking.status === 'cancelled';

  return (
    <article
      className={`animate-fade-in-up flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 sm:flex-row ${
        cancelled ? 'opacity-75' : ''
      }`}
    >
      <div
        className={`flex items-center justify-center bg-linear-to-br p-6 text-5xl sm:w-36 ${
          cancelled ? 'from-slate-300 to-slate-400 grayscale' : meta.gradient
        }`}
        aria-hidden="true"
      >
        {meta.emoji}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={booking.status} />
            <span className="text-xs font-semibold text-slate-400">Booking #{booking.id.slice(-6).toUpperCase()}</span>
          </div>
          <h3 className="mt-2 text-lg font-bold text-slate-900">{event ? event.name : 'Event no longer available'}</h3>
          {event && (
            <p className="mt-1 text-sm text-slate-600">
              📍 {event.venue} &nbsp;·&nbsp; 🕒 {formatDateTime(event.date)}
            </p>
          )}
          <p className="mt-2 text-sm text-slate-500">
            {plural(booking.tickets, 'ticket')} &times; {formatPrice(booking.pricePerTicket)}
            &nbsp;·&nbsp; Booked {formatDateTime(booking.bookedAt)}
            {cancelled && booking.cancelledAt && <> &nbsp;·&nbsp; Cancelled {formatDateTime(booking.cancelledAt)}</>}
          </p>
          {note && <p className="mt-2 text-xs font-medium text-slate-500">{note}</p>}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-center">
          <div className="sm:text-right">
            <p className="text-xs text-slate-400">Total paid</p>
            <p className={`text-xl font-extrabold ${cancelled ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
              {formatPrice(booking.totalPrice)}
            </p>
          </div>
          {booking.canCancel && (
            <Button variant="secondary" size="sm" onClick={() => onCancel(booking)} className="text-rose-600">
              Cancel booking
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

function BookingSkeleton() {
  return (
    <div className="flex animate-pulse overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200" aria-hidden="true">
      <div className="hidden w-36 bg-slate-200 sm:block" />
      <div className="flex-1 space-y-3 p-5">
        <div className="h-4 w-24 rounded bg-slate-200" />
        <div className="h-5 w-2/3 rounded bg-slate-200" />
        <div className="h-4 w-1/2 rounded bg-slate-200" />
      </div>
    </div>
  );
}

export default function MyBookingsPage() {
  const toast = useToast();
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await bookingsApi.mine();
      setBookings(data.bookings);
      setError('');
    } catch (err) {
      setError(err.message);
      setBookings((current) => current ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const list = bookings ?? [];
    return {
      all: list.length,
      confirmed: list.filter((b) => b.status === 'confirmed').length,
      cancelled: list.filter((b) => b.status === 'cancelled').length,
    };
  }, [bookings]);

  const summary = useMemo(() => {
    const list = bookings ?? [];
    const upcoming = list.filter((b) => b.status === 'confirmed' && b.event && !hasStarted(b.event.date));
    return {
      upcoming: upcoming.length,
      tickets: upcoming.reduce((sum, b) => sum + b.tickets, 0),
      spent: list.filter((b) => b.status === 'confirmed').reduce((sum, b) => sum + b.totalPrice, 0),
    };
  }, [bookings]);

  const visible = useMemo(
    () => (bookings ?? []).filter((booking) => tab === 'all' || booking.status === tab),
    [bookings, tab],
  );

  async function confirmCancel() {
    setCancelling(true);
    try {
      await bookingsApi.cancel(cancelTarget.id);
      toast.success(`Booking cancelled. ${plural(cancelTarget.tickets, 'seat')} released.`);
      setCancelTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message);
      setCancelTarget(null);
      await load(); // the booking may have changed (e.g. the event started), so show the latest state
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">My bookings</h1>
        <p className="mt-1 text-slate-500">Every ticket you have booked, in one place.</p>
      </header>

      <ErrorBanner message={error} onRetry={load} />

      {bookings !== null && bookings.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Upcoming bookings" value={summary.upcoming} />
          <Stat label="Tickets you hold" value={summary.tickets} />
          <Stat label="Total spent" value={formatPrice(summary.spent)} />
        </div>
      )}

      <div role="tablist" aria-label="Filter bookings" className="inline-flex rounded-xl bg-slate-100 p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === item.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {item.label} <span className="ml-1 text-xs opacity-70">{counts[item.id]}</span>
          </button>
        ))}
      </div>

      {bookings === null ? (
        <div className="space-y-4">
          <BookingSkeleton />
          <BookingSkeleton />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon="🎫"
          title={tab === 'all' ? 'No bookings yet' : `No ${tab} bookings`}
          action={
            tab === 'all' && (
              <Link
                to="/"
                className="inline-flex rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Browse events
              </Link>
            )
          }
        >
          {tab === 'all' ? 'When you book tickets, they will show up here.' : 'Nothing to show in this tab.'}
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {visible.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onCancel={setCancelTarget} />
          ))}
        </div>
      )}

      {cancelTarget && (
        <ConfirmDialog
          title="Cancel this booking?"
          message={`You are about to cancel ${plural(cancelTarget.tickets, 'ticket')} for ${
            cancelTarget.event?.name ?? 'this event'
          }. The seats go back on sale and this cannot be undone.`}
          confirmLabel="Yes, cancel booking"
          cancelLabel="Keep booking"
          danger
          busy={cancelling}
          onConfirm={confirmCancel}
          onCancel={() => setCancelTarget(null)}
        />
      )}
    </div>
  );
}