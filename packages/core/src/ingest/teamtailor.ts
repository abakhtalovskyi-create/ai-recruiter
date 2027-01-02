import { decodeEntities, htmlToText } from "../text.js";
import type { Job, Workplace } from "../types.js";
import { type Adapter, SourceError, firstKnown, guessWorkplace, isPool, jobId, salaryFromText, workplaceFromText } from "./common.js";

const WORKPLACE: Record<string, Workplace> = { fully: "remote", hybrid: "hybrid", onsite: "onsite", none: "onsite" };
const PER_PAGE = 100;

const raw = (xml: string, name: string) => new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? "";
/** The text of a tag, CDATA or escaped. */
const tag = (xml: string, name: string) => { const s = raw(xml, name).trim(), c = /^<!\[CDATA\[([\s\S]*)\]\]>$/.exec(s); return (c ? c[1]! : decodeEntities(s)).trim(); };

/** Public RSS of a career site: https://support.teamtailor.com/en/articles/11171756-rss-feed-how-to-guide */
export const teamtailor: Adapter = async ({ board, company }, fetch) => {
  const out = new Map<string, Job>();
  for (let offset = 0; offset < 1000; offset += PER_PAGE) {
    const res = await fetch(`https://${encodeURIComponent(board)}.teamtailor.com/jobs.rss?per_page=${PER_PAGE}&offset=${offset}`);
    if (!res.ok) throw new SourceError("teamtailor", board, res.status, "feed fetch failed");
    const xml = await res.text();
    if (!/<rss[\s>]/.test(xml)) throw new SourceError("teamtailor", board, res.status, "not a feed");
    const name = tag(xml.split("<item>")[0]!, "title");
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]!);
    for (const x of items) {
      const url = tag(x, "link"), id = tag(x, "guid"), title = tag(x, "title"), at = Date.parse(tag(x, "pubDate"));
      if (!id || !title || !url.startsWith("https://") || isPool(title)) continue;
      const description = htmlToText(tag(x, "description"));
      out.set(id, {
        id: jobId("teamtailor", board, id),
        source: "teamtailor",
        board,
        externalId: id,
        company: company ?? (name || board),
        title,
        url,
        locations: [...new Set([...x.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)]
          .map((m) => [tag(m[1]!, "tt:city") || tag(m[1]!, "tt:name"), tag(m[1]!, "tt:country")].filter(Boolean).join(", ")).filter(Boolean))],
        workplace: firstKnown(WORKPLACE[tag(x, "remoteStatus")] ?? "unknown", guessWorkplace(title), workplaceFromText(description)),
        department: tag(x, "tt:department") || undefined,
        salary: salaryFromText(description),
        description,
        publishedAt: Number.isNaN(at) ? undefined : new Date(at).toISOString(),
      });
    }
    if (items.length < PER_PAGE) break;
  }
  return [...out.values()];
};
