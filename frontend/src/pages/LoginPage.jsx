import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import Button from '../components/Button.jsx';
import Field from '../components/Field.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { inputClass } from '../utils/ui.js';

const TABS = [
  { id: 'user', label: 'User login' },
  { id: 'admin', label: 'Admin login' },
];

// Created by "npm run seed:demo" in the backend. Shown only while developing (npm run dev).
const DEMO_PASSWORD = 'Demo@12345';
const DEMO_USERS = ['asha', 'ravi', 'meera', 'kabir', 'zoya'].map((key) => ({
  name: key.charAt(0).toUpperCase() + key.slice(1),
  email: `demo.${key}@demo.eventful.test`,
}));

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();

  const [role, setRole] = useState('user');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isAdminTab = role === 'admin';

  function fillDemo(user) {
    setRole('user');
    setEmail(user.email);
    setPassword(DEMO_PASSWORD);
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      // After a successful login the route guard redirects to the right page.
      const user = await login(email.trim(), password, { admin: isAdminTab });
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to book tickets and manage your bookings."
      footer={
        <>
          New to Eventful?{' '}
          <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-500">
            Create an account
          </Link>
        </>
      }
    >
      <div role="tablist" aria-label="Login type" className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={role === tab.id}
            onClick={() => {
              setRole(tab.id);
              setError('');
            }}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
              role === tab.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error && (
          <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        )}

        <Field label="Email" htmlFor="login-email">
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClass}
          />
        </Field>

        <Field label="Password" htmlFor="login-password">
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              className={`${inputClass} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute inset-y-0 right-0 px-3.5 text-xs font-semibold text-slate-500 hover:text-slate-700"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </Field>

        <Button type="submit" size="lg" loading={loading} className="w-full">
          {isAdminTab ? 'Log in as admin' : 'Log in'}
        </Button>

        {isAdminTab && (
          <p className="text-center text-xs text-slate-500">
            Admin accounts are created by the system administrator, not through sign-up.
          </p>
        )}
      </form>

      {import.meta.env.DEV && (
        <div className="mt-6 rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/60 p-4 text-sm">
          <p className="font-semibold text-indigo-900">
            Demo accounts <span className="font-normal text-indigo-700">(development only)</span>
          </p>
          <p className="mt-1 text-indigo-800/80">
            Available after running <code className="rounded bg-white px-1">npm run seed:demo</code> in the backend.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_USERS.map((user) => (
              <button
                key={user.email}
                type="button"
                onClick={() => fillDemo(user)}
                className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-100"
              >
                {user.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthShell>
  );
}