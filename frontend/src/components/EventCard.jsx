import {
  calculateTotal,
  categoryMeta,
  dateBadge,
  formatDateTime,
  formatPrice,
  hasStarted,
  startsIn,
} from '../utils/format.js';
import Button from './Button.jsx';

function SeatsBadge({ started, soldOut, seats }) {
  if (started) return <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">Started</span>;
  if (soldOut) return <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">Sold out</span>;
  if (seats <= 10) {
    return <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">Only {seats} left</span>;
  }
  return <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">{seats} seats left</span>;
}

export default function EventCard({ event, onBook }) {
  const meta = categoryMeta(event.category);
  const badge = dateBadge(event.date);
  const started = hasStarted(event.date);
  const soldOut = event.seatsAvailable <= 0;
  const unavailable = started || soldOut;

  return (
    <article className="animate-fade-in-up group flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 transition duration-200 hover:-translate-y-1 hover:shadow-xl">
      <div className={`relative flex h-36 items-end justify-between bg-linear-to-br ${meta.gradient} p-4 text-white`}>
        <span className="absolute right-4 top-3 text-6xl opacity-25 transition duration-300 group-hover:scale-110" aria-hidden="true">
          {meta.emoji}
        </span>
        <div className="rounded-xl bg-white px-3 py-1.5 text-center leading-none text-slate-900 shadow">
          <p className="text-[10px] font-bold tracking-wider text-indigo-600">{badge.month}</p>
          <p className="mt-0.5 text-xl font-extrabold">{badge.day}</p>
        </div>
        <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
          {meta.emoji} {meta.label}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold tracking-wide text-slate-400">{event.eventCode}</p>
        <h3 className="mt-1 text-lg font-bold leading-snug text-slate-900">{event.name}</h3>

        <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <dt className="sr-only">Venue</dt>
            <dd className="flex items-center gap-2">
              <span aria-hidden="true">📍</span>
              {event.venue}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="sr-only">Date and time</dt>
            <dd className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span aria-hidden="true">🕒</span>
              {formatDateTime(event.date)}
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                {startsIn(event.date)}
              </span>
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs text-slate-400">{event.price === 0 ? 'Admission' : 'From'}</p>
            <p className="text-xl font-extrabold text-slate-900">{formatPrice(calculateTotal(event.price, 1))}</p>
          </div>
          <SeatsBadge started={started} soldOut={soldOut} seats={event.seatsAvailable} />
        </div>

        <Button className="mt-4 w-full" disabled={unavailable} onClick={() => onBook(event)}>
          {started ? 'Event started' : soldOut ? 'Sold out' : 'Book tickets'}
        </Button>
      </div>
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200" aria-hidden="true">
      <div className="h-36 bg-slate-200" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-16 rounded bg-slate-200" />
        <div className="h-5 w-3/4 rounded bg-slate-200" />
        <div className="h-4 w-1/2 rounded bg-slate-200" />
        <div className="h-4 w-2/3 rounded bg-slate-200" />
        <div className="h-10 rounded-xl bg-slate-200" />
      </div>
    </div>
  );
}