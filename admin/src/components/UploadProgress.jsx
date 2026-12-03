export default function UploadProgress({ percent = 0, label = 'Uploading', live = false, compact = false }) {
  const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const moving = !live || value <= 0 || value >= 99;

  return (
    <div className={compact ? 'w-36' : 'w-full max-w-xs py-1'}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
        <span>{label}</span>
        {moving ? <span>Uploading</span> : <span className="tabular-nums">{value}%</span>}
      </div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-slate-200">
        {moving ? (
          <div className="absolute inset-y-0 w-2/5 rounded-full bg-slate-900 upload-bar" />
        ) : (
          <div className="h-full rounded-full bg-slate-900 transition-[width] duration-200" style={{ width: `${value}%` }} />
        )}
      </div>
      <style>{`@keyframes upload-bar { 0% { transform: translateX(-120%); } 100% { transform: translateX(280%); } } .upload-bar { animation: upload-bar 1.1s ease-in-out infinite; }`}</style>
    </div>
  );
}
