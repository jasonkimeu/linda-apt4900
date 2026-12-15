/** A save error, announced to screen readers as soon as it appears. */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-control bg-red-tint px-3 py-2 text-sm text-red"
    >
      {message}
    </p>
  );
}
