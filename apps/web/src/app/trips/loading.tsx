export default function Loading() {
  return (
    <div className="mx-auto max-w-4xl" role="status">
      <p className="text-title">My trips</p>
      <span className="sr-only">Loading your trips</span>
      {[1, 2].map((n) => (
        <div
          key={n}
          aria-hidden="true"
          className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center"
        >
          <div className="skeleton aspect-[8/5] sm:w-60" />
          <div className="flex-1 space-y-3">
            <div className="skeleton h-6 w-48" />
            <div className="skeleton h-4 w-64 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
