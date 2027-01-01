import "server-only";
import type { Job } from "@air/core";
import { openJobs } from "@air/db";
import { sql } from "./db";

const TTL = 2 * 60_000;
const g = globalThis as unknown as { __jobs?: { at: number; jobs: Promise<Job[]>; next?: boolean } };

/** Open vacancies of the last 30 days. Shared for two minutes: the crawler writes twice a day, every page reads. */
export function currentJobs(): Promise<Job[]> {
  const old = g.__jobs && Date.now() - g.__jobs.at < 3_600_000 ? g.__jobs : undefined;
  // Nobody waits for a fresh list: the last one is given at once while the new one is being read.
  if (old && Date.now() - old.at > TTL && !old.next) {
    old.next = true;
    openJobs(sql, { days: 30 }).then((list) => { if (list.length) g.__jobs = { at: Date.now(), jobs: Promise.resolve(list) }; else g.__jobs = undefined; }, () => { old.next = false; });
  }
  if (!old) {
    const jobs = openJobs(sql, { days: 30 });
    g.__jobs = { at: Date.now(), jobs };
    // Nothing found or an error is not worth remembering: the first crawl may finish any second.
    const forget = () => { if (g.__jobs?.jobs === jobs) g.__jobs = undefined; };
    jobs.then((list) => { if (!list.length) forget(); }, forget);
  }
  return g.__jobs!.jobs;
}
