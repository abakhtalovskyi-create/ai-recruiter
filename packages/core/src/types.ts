/** Normalised vacancy, whatever ATS it came from. */
export type Source = "greenhouse" | "lever" | "ashby" | "recruitee" | "teamtailor" | "workable" | "djinni" | "dou" | "jooble" | "himalayas" | "remoteok" | "jobicy" | "remotive" | "arbeitnow";

export type Workplace = "remote" | "hybrid" | "onsite" | "unknown";

export interface Salary {
  min?: number;
  max?: number;
  currency?: string;
  /** Normalised to a yearly figure when the source gives an hourly/monthly one. */
  period: "year";
}

export interface Job {
  /** Stable id: `${source}:${board}:${externalId}`. */
  id: string;
  source: Source;
  board: string;
  externalId: string;
  company: string;
  title: string;
  url: string;
  applyUrl?: string;
  locations: string[];
  workplace: Workplace;
  department?: string;
  employmentType?: string;
  salary?: Salary;
  /** Plain text, HTML stripped. */
  description: string;
  /** ISO date the posting was first published, when the source says. */
  publishedAt?: string;
  /** ISO date of the last update the source reports. */
  updatedAt?: string;
  /** When our crawler first and last saw it (set by the store, not the adapter). */
  firstSeenAt?: string;
  lastSeenAt?: string;
  /** Board-specific facts that feed ghost and competition scores. */
  signals?: JobSignals;
}

export interface JobSignals {
  /** Months of experience the employer asks for. */
  monthsExperience?: number;
  /** ISO-639 code of the language the posting is written in, or asks for in its title. */
  language?: string;
  englishLevel?: string;
  /** Djinni: "$".."$$$$" salary band relative to other jobs. */
  salaryBand?: number;
  /** Djinni: the company has confirmed hires on the board. */
  confirmedHires?: boolean;
  /** Djinni: when the post was last raised; publishedAt keeps the first publication. */
  bumpedAt?: string;
  views30d?: number;
  applications30d?: number;
  viewsTotal?: number;
  applicationsTotal?: number;
  industry?: string;
  /** Djinni: how often and how fast the recruiter answers, e.g. "Very high". */
  responseActivity?: string;
  /** Djinni: when the recruiter last answered any application on this job. */
  lastRespondedAt?: string;
  /** ISO date after which the site itself takes the posting down. */
  expiresAt?: string;
  /** Recruiting agency rather than the employer itself. */
  agency?: boolean;
}

export type Seniority = "intern" | "junior" | "mid" | "senior" | "staff" | "principal" | "lead" | "manager" | "director";

/** A fact the candidate can back up. Every CV line must cite at least one. */
export interface Fact {
  id: string;
  kind: "role" | "skill" | "achievement" | "education" | "certification" | "project";
  text: string;
  /** Where the fact comes from: the uploaded CV, GitHub, the user's own answer... */
  evidence: { type: "cv" | "github" | "linkedin_pdf" | "user_answer" | "portfolio"; ref: string }[];
  /** The user confirmed it is true. Unconfirmed facts never reach an application. */
  confirmed: boolean;
}

export interface Skill {
  name: string;
  /** Canonical key, e.g. "typescript". */
  key: string;
  years?: number;
  /** Fact ids that prove it. Empty = claimed only. */
  proof: string[];
}

export interface ProofProfile {
  userId: string;
  headline?: string;
  targetRoles: string[];
  seniority?: Seniority;
  yearsExperience?: number;
  skills: Skill[];
  facts: Fact[];
  locations: string[];
  /** Willing to work fully remote / relocate / hybrid. */
  workplaces: Workplace[];
  /** Countries the user can legally work in without sponsorship (ISO-2). */
  workAuthorization: string[];
  salaryFloor?: { amount: number; currency: string };
  /** CEFR level, e.g. "B2". */
  englishLevel?: string;
  /** Languages besides English the person can work in, ISO-639 codes. Undefined: we have not asked yet. */
  languages?: string[];
}
