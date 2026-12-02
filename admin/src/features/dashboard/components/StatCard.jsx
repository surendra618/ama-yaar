import React from 'react';

const TONES = {
  indigo: 'text-indigo-600',
  emerald: 'text-emerald-600',
  amber: 'text-amber-600',
  rose: 'text-rose-600',
  purple: 'text-purple-600',
};

export default function StatCard({ icon: Icon, label, value, tone = 'indigo', subtext }) {
  const iconStyle = TONES[tone] || TONES.indigo;

  return (
    <div className="rounded-md bg-white px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
        <Icon className={`h-3.5 w-3.5 shrink-0 ${iconStyle}`} />
      </div>
      <p className="mt-0.5 text-lg font-bold leading-none tracking-tight text-slate-900">{value}</p>
      {subtext && <p className="mt-1 truncate text-[10px] font-medium text-slate-400">{subtext}</p>}
    </div>
  );
}
