export default function Loading() {
  return (
    <div className="wrap py-10 sm:py-16" aria-busy="true" aria-live="polite">
      <div className="mx-auto max-w-md space-y-3">
        <div className="skeleton h-8 w-40" />
        <div className="skeleton h-12 w-full" />
        <div className="skeleton h-12 w-full" />
        <div className="skeleton h-12 w-full max-w-xs" />
      </div>
    </div>
  );
}
