// How far a long task is. Without a total yet, the bar stays empty.
export function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <p className="flex justify-between gap-4 text-sm font-medium">
        <span>{label}…</span>
        {total > 0 && (
          <span className="text-text-muted tabular-nums">
            {done} of {total}
          </span>
        )}
      </p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={total}
        className="h-2 overflow-hidden rounded-full bg-text/8"
      >
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}
