export default function Loading() {
  return (
    <div className="wrap py-10 sm:py-16" aria-busy="true" aria-live="polite">
      <div className="skeleton mb-6 h-8 w-40" />
      <div className="skeleton h-64 w-full" />
    </div>
  );
}
