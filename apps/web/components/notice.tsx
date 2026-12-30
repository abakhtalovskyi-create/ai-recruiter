import { errorText } from "@/lib/errors";

/** The message under a page title: an error code from the URL, or a short confirmation. */
export function Notice({ error, ok }: { error?: string; ok?: string | false }) {
  if (error) return <p className="notice error" role="alert">{errorText(error)}</p>;
  return ok ? <p className="notice ok" role="status">{ok}</p> : null;
}
