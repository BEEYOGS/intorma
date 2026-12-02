export default function Loading() {
  return (
    <div className="wrap py-10 sm:py-16" aria-busy="true" aria-live="polite">
      <div className="skeleton mb-6 h-8 w-40" />
      <div className="skeleton mb-4 h-4 w-full max-w-xl" />
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-20 w-full" />
        ))}
      </div>
    </div>
  );
}
