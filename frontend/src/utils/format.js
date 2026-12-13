/** The categories the app offers. The backend accepts any text, these are the ones the UI uses. */
export const CATEGORIES = [
  { value: 'concert', label: 'Concert', emoji: '🎸', gradient: 'from-fuchsia-500 to-indigo-600' },
  { value: 'conference', label: 'Conference', emoji: '🎤', gradient: 'from-sky-500 to-indigo-600' },
  { value: 'sports', label: 'Sports', emoji: '⚽', gradient: 'from-emerald-500 to-teal-600' },
  { value: 'theatre', label: 'Theatre', emoji: '🎭', gradient: 'from-rose-500 to-orange-500' },
];

const FALLBACK = { emoji: '🎟️', gradient: 'from-slate-500 to-slate-700' };

export function categoryMeta(value) {
  const found = CATEGORIES.find((category) => category.value === value);
  if (found) return found;
  const label = value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Event';
  return { value, label, ...FALLBACK };
}

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatPrice = (amount) => (amount === 0 ? 'Free' : currency.format(amount));

/** Same rounding as the backend, so the total shown before booking matches the booking. */
export const calculateTotal = (price, tickets) => (Math.round(price * 100) * tickets) / 100;

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export const formatDateTime = (iso) => dateTime.format(new Date(iso));

const monthShort = new Intl.DateTimeFormat('en-IN', { month: 'short' });
export function dateBadge(iso) {
  const date = new Date(iso);
  return { month: monthShort.format(date).toUpperCase(), day: date.getDate() };
}

export const hasStarted = (iso) => new Date(iso).getTime() <= Date.now();

const DAY_MS = 86_400_000;
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** A friendly countdown: "Today", "Tomorrow", "In 5 days", "In 3 weeks", "In 2 months". */
export function startsIn(iso) {
  const start = new Date(iso);
  if (start.getTime() <= Date.now()) return 'Started';
  const days = Math.round((startOfDay(start) - startOfDay(new Date())) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

const pad = (n) => String(n).padStart(2, '0');

/** ISO string -> value for <input type="datetime-local"> (local time, minutes precision). */
export function toDateTimeLocal(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Value of <input type="datetime-local"> -> ISO string for the API. */
export const fromDateTimeLocal = (value) => new Date(value).toISOString();

export const nowAsDateTimeLocal = () => toDateTimeLocal(new Date().toISOString());

export const plural = (count, singular, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`;