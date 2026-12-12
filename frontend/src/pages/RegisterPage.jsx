import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import Button from '../components/Button.jsx';
import Field from '../components/Field.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { inputClass, inputErrorClass } from '../utils/ui.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate({ name, email, password, confirm }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Enter your name.';
  if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address.';
  if (password.length < 8) errors.password = 'Use at least 8 characters.';
  else if (password.length > 72) errors.password = 'Use at most 72 characters.';
  if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      const user = await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      toast.success(`Account created. Welcome, ${user.name.split(' ')[0]}!`);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="It takes less than a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {submitError && (
          <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
            {submitError}
          </div>
        )}

        <Field label="Full name" htmlFor="reg-name" error={errors.name}>
          <input
            id="reg-name"
            autoComplete="name"
            autoFocus
            value={form.name}
            onChange={update('name')}
            placeholder="Asha Rao"
            className={`${inputClass} ${errors.name ? inputErrorClass : ''}`}
          />
        </Field>

        <Field label="Email" htmlFor="reg-email" error={errors.email}>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={update('email')}
            placeholder="you@example.com"
            className={`${inputClass} ${errors.email ? inputErrorClass : ''}`}
          />
        </Field>

        <Field label="Password" htmlFor="reg-password" error={errors.password} hint="At least 8 characters.">
          <input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={update('password')}
            className={`${inputClass} ${errors.password ? inputErrorClass : ''}`}
          />
        </Field>

        <Field label="Confirm password" htmlFor="reg-confirm" error={errors.confirm}>
          <input
            id="reg-confirm"
            type="password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={update('confirm')}
            className={`${inputClass} ${errors.confirm ? inputErrorClass : ''}`}
          />
        </Field>

        <Button type="submit" size="lg" loading={loading} className="w-full">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}