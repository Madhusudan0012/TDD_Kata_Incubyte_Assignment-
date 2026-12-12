import { useState } from 'react';
import { eventsApi } from '../api/index.js';
import { plural } from '../utils/format.js';
import { inputClass } from '../utils/ui.js';
import Button from './Button.jsx';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

const PRESETS = [10, 50, 100];

export default function AddSeatsModal({ event, onSaved, onClose }) {
  const [seats, setSeats] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const amount = Number(seats);
  const valid = seats !== '' && Number.isInteger(amount) && amount >= 1;

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    if (!valid) {
      setError('Enter a whole number of seats, 1 or more.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const { event: updated } = await eventsApi.addSeats(event.id, amount);
      onSaved(updated, amount);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Add seats" onClose={saving ? () => {} : onClose} size="sm">
      <form onSubmit={handleSubmit} noValidate>
        <p className="text-sm text-slate-600">
          <strong className="text-slate-900">{event.name}</strong> currently has{' '}
          <strong className="text-slate-900">{plural(event.seatsAvailable, 'seat')}</strong> available.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        )}

        <div className="mt-5">
          <Field label="Seats to add" htmlFor="add-seats">
            <input
              id="add-seats"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              autoFocus
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
              placeholder="50"
              className={inputClass}
            />
          </Field>
          <div className="mt-3 flex gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSeats(String(preset))}
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                +{preset}
              </button>
            ))}
          </div>
        </div>

        {valid && (
          <p className="mt-4 rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
            New total: <strong>{plural(event.seatsAvailable + amount, 'seat')}</strong>
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Add seats
          </Button>
        </div>
      </form>
    </Modal>
  );
}