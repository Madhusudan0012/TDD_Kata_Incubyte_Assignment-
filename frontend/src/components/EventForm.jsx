import { useState } from 'react';
import { eventsApi } from '../api/index.js';
import { CATEGORIES, fromDateTimeLocal, nowAsDateTimeLocal, toDateTimeLocal } from '../utils/format.js';
import { inputClass, inputErrorClass } from '../utils/ui.js';
import Button from './Button.jsx';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

const EMPTY = { eventCode: '', name: '', venue: '', category: 'concert', date: '', price: '', seatsAvailable: '' };

function formFromEvent(event) {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    date: toDateTimeLocal(event.date),
    price: String(event.price),
    seatsAvailable: '',
  };
}

function validate(form, isEdit, dateChanged) {
  const errors = {};
  if (!form.eventCode.trim()) errors.eventCode = 'Enter an event code.';
  if (!form.name.trim()) errors.name = 'Enter a name.';
  if (!form.venue.trim()) errors.venue = 'Enter a venue.';
  if (!form.category) errors.category = 'Choose a category.';

  if (!form.date) errors.date = 'Choose a date and time.';
  else if (dateChanged && new Date(form.date).getTime() <= Date.now()) errors.date = 'The event must be in the future.';

  if (form.price === '' || Number.isNaN(Number(form.price)) || Number(form.price) < 0) {
    errors.price = 'Enter a price of 0 or more.';
  }
  if (!isEdit) {
    const seats = Number(form.seatsAvailable);
    if (form.seatsAvailable === '' || !Number.isInteger(seats) || seats < 0) {
      errors.seatsAvailable = 'Enter a whole number of seats (0 or more).';
    }
  }
  return errors;
}

/** Create (no `event`) or edit (`event` given) form, shown in a dialog. */
export default function EventForm({ event, onSaved, onClose }) {
  const isEdit = Boolean(event);
  const [initial] = useState(() => (isEdit ? formFromEvent(event) : EMPTY));
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  const update = (field) => (e) => setForm((current) => ({ ...current, [field]: e.target.value }));
  const fieldClass = (field) => `${inputClass} ${errors[field] ? inputErrorClass : ''}`;

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    setSubmitError('');

    const dateChanged = !isEdit || form.date !== initial.date;
    const found = validate(form, isEdit, dateChanged);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      let saved;
      if (isEdit) {
        // Send only what changed, so an untouched date is never re-validated.
        const changes = {};
        if (form.eventCode.trim() !== initial.eventCode) changes.eventCode = form.eventCode.trim();
        if (form.name.trim() !== initial.name) changes.name = form.name.trim();
        if (form.venue.trim() !== initial.venue) changes.venue = form.venue.trim();
        if (form.category !== initial.category) changes.category = form.category;
        if (dateChanged) changes.date = fromDateTimeLocal(form.date);
        if (Number(form.price) !== Number(initial.price)) changes.price = Number(form.price);

        if (Object.keys(changes).length === 0) {
          onClose();
          return;
        }
        ({ event: saved } = await eventsApi.update(event.id, changes));
      } else {
        ({ event: saved } = await eventsApi.create({
          eventCode: form.eventCode.trim(),
          name: form.name.trim(),
          venue: form.venue.trim(),
          category: form.category,
          date: fromDateTimeLocal(form.date),
          price: Number(form.price),
          seatsAvailable: Number(form.seatsAvailable),
        }));
      }
      onSaved(saved, isEdit);
    } catch (err) {
      setSubmitError(err.message); // e.g. "Event code CONC-001 already exists"
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={isEdit ? 'Edit event' : 'Add a new event'} onClose={saving ? () => {} : onClose} size="lg">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {submitError && (
          <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
            {submitError}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Event code" htmlFor="ev-code" error={errors.eventCode} hint="Unique, e.g. CONC-001">
            <input
              id="ev-code"
              autoFocus
              value={form.eventCode}
              onChange={update('eventCode')}
              placeholder="CONC-001"
              className={`${fieldClass('eventCode')} uppercase`}
            />
          </Field>
          <Field label="Category" htmlFor="ev-category" error={errors.category}>
            <select id="ev-category" value={form.category} onChange={update('category')} className={fieldClass('category')}>
              {CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.emoji} {category.label}
                </option>
              ))}
              {isEdit && !CATEGORIES.some((c) => c.value === initial.category) && (
                <option value={initial.category}>{initial.category}</option>
              )}
            </select>
          </Field>
        </div>

        <Field label="Event name" htmlFor="ev-name" error={errors.name}>
          <input id="ev-name" value={form.name} onChange={update('name')} placeholder="Rock Night" className={fieldClass('name')} />
        </Field>

        <Field label="Venue" htmlFor="ev-venue" error={errors.venue}>
          <input id="ev-venue" value={form.venue} onChange={update('venue')} placeholder="City Arena" className={fieldClass('venue')} />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Date and time" htmlFor="ev-date" error={errors.date}>
            <input
              id="ev-date"
              type="datetime-local"
              min={nowAsDateTimeLocal()}
              value={form.date}
              onChange={update('date')}
              className={fieldClass('date')}
            />
          </Field>
          <Field label="Ticket price (₹)" htmlFor="ev-price" error={errors.price} hint="Use 0 for a free event.">
            <input
              id="ev-price"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={form.price}
              onChange={update('price')}
              placeholder="499"
              className={fieldClass('price')}
            />
          </Field>
        </div>

        {isEdit ? (
          <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
            Currently <strong className="text-slate-700">{event.seatsAvailable}</strong> seats available. To change
            seats, use <strong className="text-slate-700">Add seats</strong> on the event.
          </p>
        ) : (
          <Field label="Seats available" htmlFor="ev-seats" error={errors.seatsAvailable}>
            <input
              id="ev-seats"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={form.seatsAvailable}
              onChange={update('seatsAvailable')}
              placeholder="100"
              className={fieldClass('seatsAvailable')}
            />
          </Field>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isEdit ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}