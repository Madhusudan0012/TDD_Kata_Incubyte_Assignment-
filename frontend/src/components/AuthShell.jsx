import { Link } from 'react-router-dom';

/** Two-column layout shared by the login and register pages. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-linear-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-fuchsia-300/20 blur-3xl" />
        <Link to="/" className="relative flex items-center gap-2 text-xl font-extrabold">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/20 text-xl">🎟️</span>
          Eventful
        </Link>
        <div className="relative">
          <h2 className="text-4xl font-extrabold leading-tight">
            Your next favourite
            <br />
            night out is waiting.
          </h2>
          <p className="mt-4 max-w-md text-lg text-indigo-100">
            Browse concerts, conferences, sports and theatre. Pick your seats and book in seconds.
          </p>
          <ul className="mt-8 space-y-3 text-indigo-50">
            <li className="flex items-center gap-3">
              <span className="flex size-6 items-center justify-center rounded-full bg-white/20 text-sm">✓</span>
              Live seat availability
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-6 items-center justify-center rounded-full bg-white/20 text-sm">✓</span>
              Instant booking confirmation
            </li>
            <li className="flex items-center gap-3">
              <span className="flex size-6 items-center justify-center rounded-full bg-white/20 text-sm">✓</span>
              Cancel anytime before the event starts
            </li>
          </ul>
        </div>
        <p className="relative text-sm text-indigo-200">&copy; Eventful</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="animate-fade-in-up w-full max-w-md">
          <Link to="/" className="mb-8 flex items-center gap-2 text-xl font-extrabold lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-xl bg-linear-to-br from-indigo-600 to-fuchsia-600 text-lg text-white">
              🎟️
            </span>
            Eventful
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>
        </div>
      </main>
    </div>
  );
}