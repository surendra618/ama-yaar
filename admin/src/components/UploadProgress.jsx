export default function UploadProgress({ percent = 0, label = 'Uploading' }) {
  const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  return (
    <div className="w-full max-w-xs py-1">
      <div className="mb-1 flex items-center justify-between gap-3 text-xs font-medium text-slate-700">
        <span>{label}</span>
        <span className="tabular-nums">{value}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-slate-900" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
