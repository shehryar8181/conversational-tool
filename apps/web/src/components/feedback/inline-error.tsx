export function InlineError({ id, message }: { id?: string; message?: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} className="field-error" role="alert">
      {message}
    </p>
  );
}
