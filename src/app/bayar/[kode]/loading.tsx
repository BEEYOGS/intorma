export default function Loading() {
  return (
    <div className="wrap py-10 sm:py-16" aria-busy="true" aria-live="polite">
      <div className="skeleton mb-6 h-8 w-40" />
      <div className="skeleton mb-4 h-24 w-full" />
      <div className="skeleton mb-4 h-40 w-full" />
      <div className="skeleton h-12 w-full max-w-xs" />
    </div>
  );
}
