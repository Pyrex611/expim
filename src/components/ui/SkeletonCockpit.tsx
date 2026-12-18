export function SkeletonCockpit() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[118px] rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-3 h-7 w-28 rounded bg-slate-200" />
            <div className="mt-4 h-3 w-36 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-[372px] rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8" />
        <div className="h-[372px] rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4" />
      </div>

      <div className="h-[320px] rounded-2xl border border-slate-200 bg-white p-5" />
    </div>
  );
}