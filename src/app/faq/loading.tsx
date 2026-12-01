export default function Loading() {
  return (
    <div className="wrap py-10 sm:py-16" aria-busy="true" aria-live="polite">
      <div className="skeleton mb-6 h-8 w-32" />
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="skeleton mb-3 h-16 w-full" />
      ))}
    </div>
  );
}
