import { errorText } from "@/lib/errors";
import { getT } from "@/lib/i18n";

/** The message under a page title: an error code from the URL, or a short confirmation. */
export async function Notice({ error, ok }: { error?: string; ok?: string | false }) {
  const t = await getT();
  if (error) return <p className="notice error" role="alert">{errorText(t, error)}</p>;
  return ok ? <p className="notice ok" role="status">{ok}</p> : null;
}
