export default function UploadProgress({ percent = 0, label = 'Uploading' }) {
  const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  return (
    <div className="w-full py-0.5">
      <div className="mb-1 flex items-center justify-between gap-3 text-xs font-medium text-neutral-800">
        <span>{label}</span>
        <span className="tabular-nums">{value}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
        <div className="h-full bg-black" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
