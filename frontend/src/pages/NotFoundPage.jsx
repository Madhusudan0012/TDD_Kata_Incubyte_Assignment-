import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <p className="text-7xl">🎭</p>
      <h1 className="mt-6 text-4xl font-extrabold text-slate-900">Page not found</h1>
      <p className="mt-2 text-slate-500">The page you are looking for has left the building.</p>
      <Link
        to="/"
        className="mt-8 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500"
      >
        Back to events
      </Link>
    </div>
  );
}