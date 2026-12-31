import { jobAsks } from "../profile/asks.js";
import { ROLES, SEVERAL, TECH, type TitleRead, UNDER, WIDER, ownWords, readTitle, wholeWords } from "../profile/roles.js";
import type { Job, ProofProfile } from "../types.js";

const meets = (a: Set<string>, b: Set<string>) => [...a].some((x) => b.has(x));

function kindsFit(role: string, want: Set<string>, got: Set<string>, description: string): boolean {
  const { apart = [], strict, kinds = {} } = ROLES[role]!;
  if (!want.size) return !got.size || [...got].some((k) => !apart.includes(k));
  if (got.size) return meets(want, got);
  // A general title still fits when the description keeps coming back to the person's speciality.
  return !strict || [...want].some((k) => (description.match(new RegExp(kinds[k]!.source, "giu"))?.length ?? 0) >= 4);
}

/** Skills as the title dictionary calls them. */
const SKILL_TECH: Record<string, string> = { typescript: "javascript", nextjs: "react", django: "python", fastapi: "python", flask: "python", laravel: "php", rails: "ruby", swift: "ios" };
const techOf = (skills: Iterable<string>) => new Set([...skills].map((k) => SKILL_TECH[k] ?? k).filter((k) => k in TECH && k !== "sql"));

function devFit(want: TitleRead, job: TitleRead, department: string | undefined, skills: Set<string>, asks: () => Set<string>): boolean {
  if (job.roles.size || !job.dev) return false;
  const mine = techOf(skills), ok = new Set(want.tech);
  for (const t of want.tech) for (const w of WIDER[t] ?? []) ok.add(w);
  // "Backend Developer" on its own is about the languages the person knows.
  for (const b of want.broad) for (const w of WIDER[b] ?? []) if (!mine.size || mine.has(w) || b === "mobile" || b === "game") ok.add(w);
  if (!want.tech.size && !want.broad.size) for (const w of mine) ok.add(w);

  if (want.broad.size && !want.tech.size && job.broad.size && !job.broad.has("fullstack") && !meets(job.broad, want.broad) && !want.broad.has("fullstack")) return false;
  const named = job.tech;
  if (named.size) return meets(named, ok) || (!ok.size && job.software);
  if (meets(job.broad, want.broad)) return true;
  if (!job.software) return false;
  if (!want.tech.size && !want.broad.size) return !job.broad.size || !mine.size || [...job.broad].some((b) => (UNDER[b] ?? []).some((t) => mine.has(t)));
  if (job.broad.size && ![...job.broad].some((b) => (UNDER[b] ?? []).some((t) => ok.has(t)))) return false;
  // The title names no technology: the board's category or the requirements have to.
  const dep = department ? readTitle(department) : undefined;
  return !!dep && meets(dep.tech, ok) || [...techOf(asks())].some((t) => ok.has(t) && (t !== "javascript" || want.tech.has(t)));
}

/** Whether a vacancy is about one of the roles the person is looking for. */
export function titleFits(profile: Pick<ProofProfile, "targetRoles" | "skills">, job: Job): boolean {
  const got = readTitle(job.title), skills = new Set(profile.skills.map((s) => s.key));
  const asks = () => new Set(jobAsks(job).required);
  return profile.targetRoles.some((role) => {
    const want = readTitle(role), several = SEVERAL.find(([re]) => re.test(role.trim()))?.[1];
    const roles: [string, Set<string>][] = several ? several.map((r) => [r, new Set<string>()]) : [...want.roles].map(([r, k]) => [r, r === role.trim().toLowerCase() ? new Set<string>() : k]);
    if (roles.length) return roles.some(([r, kinds]) => got.roles.has(r) && kindsFit(r, kinds, got.roles.get(r)!, job.description));
    if (want.software || want.tech.size) return devFit(want, got, job.department, skills, asks);
    const mine = ownWords(role);
    return mine.length > 0 && mine.every((w) => wholeWords(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(job.title));
  });
}
