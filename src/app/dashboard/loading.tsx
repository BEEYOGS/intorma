export default function Loading() {
  return (
    <div className="wrap py-10 sm:py-16" aria-busy="true" aria-live="polite">
      <div className="skeleton mb-6 h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-24" />
        ))}
      </div>
      <div className="mt-6 skeleton h-64 w-full" />
    </div>
  );
}
