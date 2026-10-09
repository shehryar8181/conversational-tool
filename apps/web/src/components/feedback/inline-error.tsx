export function InlineError({ id, message }: { id?: string; message?: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} className="text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}
