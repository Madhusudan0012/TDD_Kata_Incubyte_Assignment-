import { useCallback, useEffect, useMemo, useState } from 'react';
import { eventsApi } from '../api/index.js';
import AddSeatsModal from '../components/AddSeatsModal.jsx';
import Button from '../components/Button.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';
import EventForm from '../components/EventForm.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { categoryMeta, formatDateTime, formatPrice, plural } from '../utils/format.js';

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold ${tone}`}>{value}</p>
    </div>
  );
}

function SeatsPill({ seats }) {
  if (seats <= 0) return <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">Sold out</span>;
  if (seats <= 10) return <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">{plural(seats, 'seat')} left</span>;
  return <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">{plural(seats, 'seat')} left</span>;
}

export default function AdminPage() {
  const toast = useToast();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  // formEvent: undefined = closed, null = "new event", object = editing that event
  const [formEvent, setFormEvent] = useState(undefined);
  const [seatsEvent, setSeatsEvent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await eventsApi.search({});
      setEvents(data.events);
      setError('');
    } catch (err) {
      setError(err.message);
      setEvents((current) => current ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (events ?? []).filter(
      (event) => !text || `${event.name} ${event.eventCode} ${event.venue}`.toLowerCase().includes(text),
    );
  }, [events, query]);

  const stats = useMemo(() => {
    const list = events ?? [];
    return {
      total: list.length,
      seats: list.reduce((sum, event) => sum + event.seatsAvailable, 0),
      soldOut: list.filter((event) => event.seatsAvailable <= 0).length,
    };
  }, [events]);

  function handleSaved(saved, wasEdit) {
    setFormEvent(undefined);
    toast.success(`Event "${saved.name}" ${wasEdit ? 'updated' : 'created'}.`);
    load();
  }

  function handleSeatsAdded(updated, added) {
    setSeatsEvent(null);
    toast.success(`Added ${plural(added, 'seat')} to "${updated.name}". Now ${updated.seatsAvailable} available.`);
    load();
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await eventsApi.remove(deleteTarget.id);
      toast.success(`Event "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message); // e.g. "Cannot delete an event that has confirmed bookings"
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-violet-600">Admin</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Manage events</h1>
          <p className="mt-1 text-slate-500">Create events, edit details and add seats. Upcoming events are listed.</p>
        </div>
        <Button size="lg" onClick={() => setFormEvent(null)}>
          + New event
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Upcoming events" value={stats.total} tone="text-slate-900" />
        <Stat label="Seats available" value={stats.seats} tone="text-emerald-600" />
        <Stat label="Sold out" value={stats.soldOut} tone="text-rose-600" />
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-slate-400" aria-hidden="true">
          🔍
        </span>
        <label htmlFor="admin-search" className="sr-only">
          Filter events
        </label>
        <input
          id="admin-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name, code or venue"
          className="block w-full rounded-xl border-0 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-indigo-600"
        />
      </div>

      {events === null ? (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon="🗂️"
          title={events.length === 0 ? 'No upcoming events' : 'No events match your filter'}
          action={events.length === 0 && <Button onClick={() => setFormEvent(null)}>Create the first event</Button>}
        >
          {events.length === 0 ? 'Add an event to get started.' : 'Try a different name, code or venue.'}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {visible.map((event) => {
            const meta = categoryMeta(event.category);
            return (
              <li
                key={event.id}
                className="animate-fade-in-up flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <span
                    className={`flex size-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br ${meta.gradient} text-2xl`}
                    aria-hidden="true"
                  >
                    {meta.emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold tracking-wide text-slate-600">
                        {event.eventCode}
                      </span>
                      <SeatsPill seats={event.seatsAvailable} />
                    </div>
                    <p className="mt-1 truncate font-bold text-slate-900">{event.name}</p>
                    <p className="truncate text-sm text-slate-500">
                      📍 {event.venue} &nbsp;·&nbsp; 🕒 {formatDateTime(event.date)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                  <p className="text-lg font-extrabold text-slate-900 lg:mr-4">{formatPrice(event.price)}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setSeatsEvent(event)}>
                      + Seats
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setFormEvent(event)}>
                      Edit
                    </Button>
                    <Button variant="secondary" size="sm" className="text-rose-600" onClick={() => setDeleteTarget(event)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {formEvent !== undefined && (
        <EventForm event={formEvent ?? undefined} onSaved={handleSaved} onClose={() => setFormEvent(undefined)} />
      )}

      {seatsEvent && <AddSeatsModal event={seatsEvent} onSaved={handleSeatsAdded} onClose={() => setSeatsEvent(null)} />}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this event?"
          message={`"${deleteTarget.name}" will be removed permanently. Events that still have confirmed bookings cannot be deleted.`}
          confirmLabel="Delete event"
          cancelLabel="Keep event"
          danger
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}