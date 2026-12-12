export default function EmptyState({ icon = '🎟️', title, children, action }) {
  return (
    <div className="animate-fade-in flex flex-col items-center rounded-3xl border-2 border-dashed border-slate-200 bg-white px-6 py-14 text-center">
      <div className="flex size-16 items-center justify-center rounded-2xl bg-indigo-50 text-3xl">{icon}</div>
      <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}