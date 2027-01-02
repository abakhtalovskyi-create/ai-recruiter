import { type FeedSource, type Fetch, type Post, SourceError, adapters, djinni, dou, isDigital, jooble, parseDjinniDetail, readFeed } from "@air/core";
import { type Board, type Sql, activeBoards, activeQueries, boardDone, closeExpired, closeMissing, closeStale, finishRun, jobsNeedingDetails, saveDetail, saveJobs, startRun } from "@air/db";

export interface TaskOpts {
  fetch: Fetch;
  /** Pause between requests to one site; be a polite crawler. */
  delayMs?: number;
  now?: () => Date;
  log?: (...a: unknown[]) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Djinni list pages for every active keyword, then close jobs unseen for 3 days. */
export async function crawlDjinni(sql: Sql, o: TaskOpts): Promise<{ seen: number; inserted: number; closed: number; failed: string[] }> {
  const now = o.now ?? (() => new Date()), log = o.log ?? (() => {}), delay = o.delayMs ?? 1200;
  const out = { seen: 0, inserted: 0, closed: 0, failed: [] as string[] };
  for (const q of await activeQueries(sql, "djinni")) {
    const run = await startRun(sql, "djinni", q.query);
    try {
      const jobs = await djinni({ primaryKeyword: q.query, pages: q.pages, delayMs: delay }, o.fetch);
      const r = await saveJobs(sql, jobs, now());
      await finishRun(sql, run, r);
      out.seen += r.seen; out.inserted += r.inserted;
      log("djinni", q.query, r);
    } catch (e) {
      await finishRun(sql, run, { error: String(e) });
      out.failed.push(q.query);
      log("djinni fail", q.query, String(e));
    }
    await sleep(delay);
  }
  // Don't close anything if the whole crawl failed (site down, blocked): absence means nothing then.
  if (out.seen > 0) out.closed = await closeStale(sql, "djinni", 3, now());
  return out;
}

/** Older openings on a career page are mostly forgotten ones. We do not walk people to them. */
const BOARD_DAYS = 60;
/**
 * Career pages of companies all over the world, through the open feeds of Greenhouse, Lever, Ashby, Recruitee, Teamtailor and Workable.
 * One company at a time per service, and a minute of silence when a service says "too many": nobody is
 * in a hurry here. One broken board never stops the rest.
 */
export async function crawlBoards(sql: Sql, o: TaskOpts & { pauseMs?: number }): Promise<{ boards: number; seen: number; inserted: number; closed: number; failed: string[] }> {
  const now = o.now ?? (() => new Date()), out = { boards: 0, seen: 0, inserted: 0, closed: 0, failed: [] as string[] };
  const boards = await activeBoards(sql), run = await startRun(sql, "boards", "all");
  const read = async (b: Board) => {
    for (let n = 0; ; n++) {
      try { return await adapters[b.source]({ board: b.board, company: b.company ?? undefined }, o.fetch); }
      catch (e) { if (!(e instanceof SourceError && e.status === 429) || n === 4) throw e; await sleep((o.pauseMs ?? 60_000) * (n + 1)); }
    }
  };
  await Promise.all([...new Set(boards.map((b) => b.source))].map(async (source) => {
    for (const b of boards.filter((x) => x.source === source)) {
      try {
        const old = +now() - BOARD_DAYS * 86_400_000;
        const jobs = (await read(b)).filter((j) => isDigital(j.title) && (!j.publishedAt || Date.parse(j.publishedAt) > old));
        const r = await saveJobs(sql, jobs, now());
        out.boards++; out.seen += r.seen; out.inserted += r.inserted;
        out.closed += await closeMissing(sql, b.source, b.board, jobs.map((j) => j.id), now());
        await boardDone(sql, b, null);
      } catch (e) {
        out.failed.push(`${b.source}:${b.board}`);
        await boardDone(sql, b, String(e).slice(0, 300));
        o.log?.("board fail", b.source, b.board, String(e).slice(0, 200));
      }
      // Workable answers about ten requests a minute.
      await sleep(o.delayMs ?? (source === "workable" ? 15_000 : 1500));
    }
  }));
  await finishRun(sql, run, { seen: out.seen, inserted: out.inserted, closed: out.closed, ...(out.boards === 0 && boards.length > 0 && { error: `All ${boards.length} boards failed` }) });
  return out;
}

/**
 * Job sites with open feeds, each at its own pace and saved page by page. A site that fails half-way
 * keeps what it gave. They show only their newest jobs, so a job is gone after a week unseen or on its last day.
 */
export async function crawlFeeds(sql: Sql, o: TaskOpts & { feeds: readonly FeedSource[]; pauseMs?: number; pages?: number; himalayasKey?: string }): Promise<{ seen: number; inserted: number; closed: number; failed: string[] }> {
  const now = o.now ?? (() => new Date()), out = { seen: 0, inserted: 0, closed: 0, failed: [] as string[] };
  await Promise.all(o.feeds.map(async (source) => {
    const run = await startRun(sql, source, source), r = { seen: 0, inserted: 0, closed: 0 }, met = new Set<string>();
    let error: string | undefined;
    try {
      for await (const page of readFeed(source, { fetch: o.fetch, sleep, delayMs: o.delayMs, pauseMs: o.pauseMs, pages: o.pages, himalayasKey: o.himalayasKey })) {
        const old = +now() - BOARD_DAYS * 86_400_000;
        const jobs = page.filter((j) => !met.has(j.id) && !!met.add(j.id) && (!j.publishedAt || Date.parse(j.publishedAt) > old) && !(Date.parse(j.signals?.expiresAt ?? "") <= +now()));
        const s = await saveJobs(sql, jobs, now());
        r.seen += s.seen; r.inserted += s.inserted;
      }
    } catch (e) { error = String(e).slice(0, 300); out.failed.push(source); o.log?.("feed fail", source, error); }
    r.closed = await closeExpired(sql, source, now());
    // Absence means nothing when the site gave nothing at all.
    if (r.seen > 0) r.closed += await closeStale(sql, source, 7, now());
    await finishRun(sql, run, { ...r, error });
    o.log?.("feed", source, r);
    out.seen += r.seen; out.inserted += r.inserted; out.closed += r.closed;
  }));
  return out;
}

/** Job pages for views, applications and recruiter response activity. */
export async function enrichDjinni(sql: Sql, o: TaskOpts & { limit?: number }): Promise<{ done: number; failed: number }> {
  const now = o.now ?? (() => new Date()), delay = o.delayMs ?? 1000;
  let done = 0, failed = 0;
  for (const j of await jobsNeedingDetails(sql, o.limit ?? 300, 24, now())) {
    try {
      const r = await o.fetch(j.url);
      if (r.status === 404 || r.status === 410) { await sql`update jobs set closed_at = ${now()} where id = ${j.id}`; continue; }
      if (!r.ok) { failed++; continue; }
      await saveDetail(sql, j.id, parseDjinniDetail(await r.text(), now()), now());
      done++;
    } catch { failed++; }
    await sleep(delay);
  }
  o.log?.("djinni details", { done, failed });
  return { done, failed };
}

/**
 * DOU RSS. DOU's terms forbid automated collection without consent, so this
 * only runs when DOU_ENABLED=1 (research, or after an agreement with DOU).
 */
export async function crawlDou(sql: Sql, o: TaskOpts): Promise<{ seen: number; inserted: number }> {
  const now = o.now ?? (() => new Date());
  const out = { seen: 0, inserted: 0 };
  for (const q of await activeQueries(sql, "dou")) {
    const run = await startRun(sql, "dou", q.query);
    try {
      const r = await saveJobs(sql, await dou({ category: q.query }, o.fetch), now());
      await finishRun(sql, run, r);
      out.seen += r.seen; out.inserted += r.inserted;
    } catch (e) { await finishRun(sql, run, { error: String(e) }); }
    await sleep(o.delayMs ?? 1200);
  }
  if (out.seen > 0) await closeStale(sql, "dou", 3, now());
  return out;
}

/** Jooble's partner API: only with JOOBLE_API_KEY. Covers design, marketing, support, sales. */
export async function crawlJooble(sql: Sql, o: TaskOpts & { key: string; post?: Post }): Promise<{ seen: number; inserted: number }> {
  const now = o.now ?? (() => new Date());
  const post: Post = o.post ?? ((url, body) => fetch(url, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
  }));
  const out = { seen: 0, inserted: 0 };
  for (const q of await activeQueries(sql, "jooble")) {
    const run = await startRun(sql, "jooble", q.query);
    try {
      const r = await saveJobs(sql, await jooble({ keywords: q.query, pages: q.pages, key: o.key }, post), now());
      await finishRun(sql, run, r);
      out.seen += r.seen; out.inserted += r.inserted;
    } catch (e) { await finishRun(sql, run, { error: String(e) }); o.log?.("jooble fail", q.query, String(e)); }
    await sleep(o.delayMs ?? 1000);
  }
  if (out.seen > 0) await closeStale(sql, "jooble", 5, now());
  return out;
}
