import { useState } from 'react';
import { eventsApi } from '../api/index.js';
import { calculateTotal, categoryMeta, formatDateTime, formatPrice, plural } from '../utils/format.js';
import Button from './Button.jsx';
import Modal from './Modal.jsx';

export default function BookModal({ event, onClose, onBooked, onRefresh }) {
  const maxTickets = Math.max(1, event.seatsAvailable);
  const [tickets, setTickets] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const meta = categoryMeta(event.category);
  const total = calculateTotal(event.price, tickets);

  const clamp = (value) => Math.min(maxTickets, Math.max(1, value));

  function handleInput(inputEvent) {
    const parsed = parseInt(inputEvent.target.value, 10);
    setTickets(Number.isNaN(parsed) ? 1 : clamp(parsed));
  }

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { booking } = await eventsApi.book(event.id, tickets);
      onBooked(booking, event);
    } catch (err) {
      setError(err.message);
      onRefresh?.(); // seat numbers may have changed, so refresh the list behind the dialog
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Book tickets" onClose={loading ? () => {} : onClose}>
      <form onSubmit={handleSubmit}>
        <div className="flex items-start gap-4 rounded-2xl bg-slate-50 p-4">
          <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl bg-linear-to-br ${meta.gradient} text-2xl`}>
            {meta.emoji}
          </span>
          <div className="min-w-0">
            <p className="font-bold text-slate-900">{event.name}</p>
            <p className="text-sm text-slate-500">{event.venue}</p>
            <p className="text-sm text-slate-500">{formatDateTime(event.date)}</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        )}

        <div className="mt-6">
          <label htmlFor="book-tickets" className="block text-sm font-medium text-slate-700">
            Number of tickets
          </label>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTickets((value) => clamp(value - 1))}
              disabled={tickets <= 1}
              aria-label="Fewer tickets"
              className="flex size-11 items-center justify-center rounded-xl text-xl font-bold text-slate-700 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
            >
              −
            </button>
            <input
              id="book-tickets"
              type="number"
              min="1"
              max={maxTickets}
              inputMode="numeric"
              value={tickets}
              onChange={handleInput}
              className="h-11 w-20 rounded-xl border-0 text-center text-lg font-bold text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-indigo-600"
            />
            <button
              type="button"
              onClick={() => setTickets((value) => clamp(value + 1))}
              disabled={tickets >= maxTickets}
              aria-label="More tickets"
              className="flex size-11 items-center justify-center rounded-xl text-xl font-bold text-slate-700 ring-1 ring-inset ring-slate-300 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
            >
              +
            </button>
            <p className="ml-1 text-sm text-slate-500">{plural(event.seatsAvailable, 'seat')} left</p>
          </div>
        </div>

        <dl className="mt-6 space-y-2 rounded-2xl bg-indigo-50/60 p-4 text-sm">
          <div className="flex justify-between text-slate-600">
            <dt>Price per ticket</dt>
            <dd>{formatPrice(event.price)}</dd>
          </div>
          <div className="flex justify-between text-slate-600">
            <dt>Tickets</dt>
            <dd>&times; {tickets}</dd>
          </div>
          <div className="flex justify-between border-t border-indigo-100 pt-2 text-base font-extrabold text-slate-900">
            <dt>Total</dt>
            <dd>{formatPrice(total)}</dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Confirm booking
          </Button>
        </div>
      </form>
    </Modal>
  );
}