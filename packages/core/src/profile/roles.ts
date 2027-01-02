/**
 * What a job title is about. People write "QA", "тестувальник" or "Go Developer", employers
 * write "Middle Manual QA Engineer (Networking)". Words such as engineer, developer or manager
 * say nothing on their own, so both sides are read into a role first and compared after that.
 */
export const wholeWords = (src: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, "iu");

interface Role {
  /** Shown as a suggestion in the form, in the words employers use. */
  label: string;
  re: RegExp;
  /** Narrower specialities inside the role. */
  kinds?: Record<string, RegExp>;
  /** Specialities a general request ("Designer") does not mean. */
  apart?: string[];
  /** A person after one speciality does not want the general titles: "SMM" is not "Head of Marketing". */
  strict?: boolean;
  /** Words that mean this role only when the title names no other: "Analytics" in "Product Lead, Analytics" does not. */
  weak?: RegExp;
  /** The same words in another trade: a supplier quality engineer looks at metal parts. */
  not?: RegExp;
}

export const ROLES: Record<string, Role> = {
  qa: {
    label: "QA Engineer",
    re: wholeWords("qa|aqa|q\\.a\\.|sdet|tester\\p{L}*|test engineer|test automation|quality assurance|quality engineer|тест(?:ер|увальни)\\p{L}*|інженер\\p{L}* з якості"),
    weak: wholeWords("testing"), not: wholeWords("supplier|mechanical|manufacturing|production quality|penetration|pen[- ]?tester|clinical|food|materials?|hardware|battery|compliance|fcc|concrete|weld\\p{L}*"),
    kinds: { manual: wholeWords("manual|general qa|ручн\\p{L}*|мануальн\\p{L}*"), auto: wholeWords("aqa|sdet|automation|auto|автоматиз\\p{L}*") },
  },
  design: {
    label: "UI/UX Designer",
    re: wholeWords("(?:ui|ux|web|product|graphic|game|motion|brand|email|3d|sound|interior|digital)?[ /-]?designer\\p{L}*|дизайнер\\p{L}*|diseñador\\p{L}*|ui ?/ ?ux|ux ?/ ?ui|ux(?: researcher)?|ui|user experience|product design|service design|art director|creative director|design lead|head of design|illustrator|ілюстратор\\p{L}*|motion|(?:2d|3d|concept) artist"),
    kinds: {
      uiux: wholeWords("ui|ux|user experience|product design(?:er)?|content designer|service design(?:er)?|web[ -]?designer\\p{L}*|веб[ -]?дизайнер\\p{L}*|digital designer"),
      graphic: wholeWords("graphic|brand|email|digital|illustrator|графічн\\p{L}*|ілюстратор\\p{L}*|art director|creative director"),
      motion: wholeWords("motion|video|моушн\\p{L}*"), art: wholeWords("2d|3d|concept|game artist"), sound: wholeWords("sound|звук\\p{L}*"), production: wholeWords("production|interior|print|packaging"),
      game: wholeWords("game|level designer|systems designer|combat|narrative|геймдизайнер\\p{L}*"), learning: wholeWords("instructional|learning|curriculum"),
    },
    apart: ["sound", "production", "art", "game", "learning"],
  },
  ba: { label: "Business Analyst", re: wholeWords("business[ /-](?:/ ?system )?analyst|business/system analyst|system analyst|ba|бізнес[ -]?аналітик\\p{L}*|системн\\p{L}* аналітик\\p{L}*|analista (?:funcional|de neg[oó]cios?)|business analyste") },
  analyst: {
    label: "Data Analyst",
    re: wholeWords("data analyst|product analyst|marketing analyst|web analyst|bi|bi analyst|analista de (?:datos|dados|bi)|datenanalyst\\p{L}*|bi developer|power ?bi|tableau|analytics (?:engineer|analyst|manager|lead|specialist|consultant)|аналітик\\p{L}* даних|продуктов\\p{L}* аналітик\\p{L}*|дата[ -]?аналітик\\p{L}*"),
    weak: wholeWords("analytics"),
  },
  ds: {
    label: "Data Scientist / ML Engineer",
    re: wholeWords("data scien\\p{L}*|cient[ií]fic\\p{L}* de datos|cientista de dados|machine learning|ml|mlops|ml ?/ ?ai|ai ?/ ?ml|ai engineer|llm engineer|deep learning|computer vision|nlp|дата[ -]?саєнтист\\p{L}*|машинн\\p{L}* навчанн\\p{L}*"),
  },
  de: { label: "Data Engineer", re: wholeWords("data engineer\\p{L}*|engenheir\\p{L}* de dados|ingenier\\p{L}* de datos|etl|dwh|databricks|big data|data platform|дата[ -]?інженер\\p{L}*|інженер\\p{L}* даних") },
  devops: {
    label: "DevOps Engineer",
    re: wholeWords("devops|dev ops|devsecops|sre|site reliability|platform engineer|cloud engineer|cloud infrastructure|infrastructure engineer|sysadmin|system\\p{L}* administrator|network engineer|network infrastructure|девопс\\p{L}*|сисадмін\\p{L}*|системн\\p{L}* адміністратор\\p{L}*"),
    kinds: { admin: wholeWords("sysadmin|system\\p{L}* administrator|сисадмін\\p{L}*|системн\\p{L}* адміністратор\\p{L}*"), network: wholeWords("network\\p{L}*|мереж\\p{L}*") },
    apart: ["admin", "network"],
  },
  security: { label: "Security Engineer", re: wholeWords("security (?:engineer|analyst|specialist|architect|officer|consultant)|pentest\\p{L}*|penetration|soc analyst|appsec|infosec|кібербезпек\\p{L}*|інформаційн\\p{L}* безпек\\p{L}*") },
  product: {
    label: "Product Manager",
    re: wholeWords("product manager|product owner|head of product|product lead|product director|cpo|product ?/ ?project|project ?/ ?product|product discovery|product operations|продакт\\p{L}*(?:[ -]менеджер\\p{L}*)?|продуктов\\p{L}* менеджер\\p{L}*|менеджер\\p{L}* продукт\\p{L}*|власни\\p{L}* продукт\\p{L}*"),
  },
  project: {
    label: "Project Manager",
    re: wholeWords("project manager|projektmanager\\p{L}*|projektleit\\p{L}*|chef\\p{L}* de projet|jef\\p{L}* de proyectos?|gerente de (?:projetos|proyectos)|project management|project coordinator|project lead|pm|program manager|delivery manager|scrum master|product ?/ ?project|project ?/ ?product|проджект\\p{L}*(?:[ -]менеджер\\p{L}*)?|про[єе]ктн\\p{L}* менеджер\\p{L}*|менеджер\\p{L}* про[єе]кт\\p{L}*|скрам[ -]?майстер\\p{L}*"),
  },
  marketing: {
    label: "Marketing Manager",
    re: wholeWords("marketing|marketer|маркет(?:инг|олог)\\p{L}*|інтернет[ -]маркетолог\\p{L}*|smm|смм|social media|seo|сео|ppc|media ?buy\\p{L}*|медіабаєр\\p{L}*|таргетолог\\p{L}*|paid (?:ads|media|social)|google ads|content (?:manager|marketer|creator|writer|strategist|lead)|контент[ -]?\\p{L}*|copywriter|копірайтер\\p{L}*|crm (?:manager|specialist|marketing|team|lead)|affiliate\\p{L}*|brand manager|бренд[ -]менеджер\\p{L}*|pr[ -]?(?:manager|specialist)|influence\\p{L}*|user acquisition|aso|media director"),
    weak: wholeWords("performance|retention|email|pr|communications?|growth"),
    kinds: {
      smm: wholeWords("smm|смм|social media|influence\\p{L}*"), seo: wholeWords("seo|сео|aso"),
      paid: wholeWords("ppc|media ?buy\\p{L}*|медіабаєр\\p{L}*|таргетолог\\p{L}*|paid|google ads|performance|user acquisition"),
      content: wholeWords("content|контент\\p{L}*|copywriter|копірайтер\\p{L}*"), crm: wholeWords("retention|crm|email"), affiliate: wholeWords("affiliate\\p{L}*"),
      brand: wholeWords("brand|бренд\\p{L}*|pr|communications?"), product: wholeWords("product marketing"),
    },
    apart: ["seo", "paid", "affiliate"], strict: true,
  },
  sales: {
    label: "Sales Manager",
    re: wholeWords("sales|vertrieb\\p{L}*|vendas|ventas|ejecutiv\\p{L}* comercial|(?:business developer|commercial(?:e)?)(?= ?\\(?[fh]/[fh])|sdr|bdr|business development|bizdev|lead[ -]?gen\\p{L}*|lead research\\p{L}*|account (?:manager|executive)|partnerships?|partner (?:manager|development)|closer|продаж\\p{L}*|сейлз\\p{L}*|лідоген\\p{L}*|лідогенерац\\p{L}*|акаунт[ -]менеджер\\p{L}*|розвит\\p{L}* бізнес\\p{L}*"),
    kinds: {
      leads: wholeWords("sdr|bdr|lead[ -]?gen\\p{L}*|lead research\\p{L}*|sales development|лідоген\\p{L}*|лідогенерац\\p{L}*"),
      account: wholeWords("account (?:manager|executive)|акаунт[ -]менеджер\\p{L}*"), partner: wholeWords("partnerships?|partner"),
    },
    strict: true,
  },
  hr: {
    label: "HR Manager",
    re: wholeWords("hr|hrbp|hr[ -]?(?:bp|manager|generalist|менеджер\\p{L}*)|recruit\\p{L}*|recrut\\p{L}*|reclutador\\p{L}*|selección|talent acquisition|talent sourcer|sourcer|headhunter|people (?:partner|business partner|operations|manager|ops|engagement)|employer brand\\p{L}*|рекрутер\\p{L}*|ейчар\\p{L}*|кадр\\p{L}*"),
    kinds: { recruiter: wholeWords("recruit\\p{L}*|talent acquisition|talent sourcer|sourcer|headhunter|рекрутер\\p{L}*"), people: wholeWords("hr|hrbp|people\\p{L}*|employer brand\\p{L}*|ейчар\\p{L}*|кадр\\p{L}*") }, strict: true,
  },
  support: {
    label: "Customer Support",
    re: wholeWords("(?:customer|technical|tech|client|application|it) support|support (?:engineer|agent|specialist|manager|team)|(?:customer|client) (?:service|care|success)|kundenservice|kundenbetreu\\p{L}*|atenci[oó]n al cliente|atendimento|support client|service client|csm|help ?desk|саппорт\\p{L}*|підтримк\\p{L}*"),
    weak: wholeWords("support"),
    kinds: { success: wholeWords("(?:customer|client) success|csm") }, apart: ["success"], strict: true,
  },
  ops: {
    label: "Operations Manager",
    re: wholeWords("coo|chief operating officer|(?:director|head|vp|vice president),?(?: of)? (?:business )?operations|(?:business )?operations (?:director|manager|lead)|операційн\\p{L}* (?:директор\\p{L}*|менеджер\\p{L}*)"),
    not: wholeWords("(?:sales|marketing|revenue|people|product|design|it|security|network|data|legal|clinical|warehouse|store|retail|field|hr|finance|customer|support) operations"),
  },
  ceo: { label: "CEO", re: wholeWords("ceo|chief executive officer|managing director|(?:генеральн|виконавч)\\p{L}* директор\\p{L}*"), not: wholeWords("(?:assistant|office|advisor|staff)(?: to| of)?(?: the)? (?:ceo|managing director)|ceo(?:'s|’s)? (?:office|assistant)") },
  finance: { label: "Accountant", re: wholeWords("accountant|bookkeeper|comptable|contador\\p{L}*|contable|buchhalter\\p{L}*|finanzas|finanças|finance|financial (?:analyst|manager)|бухгалтер\\p{L}*|фінанс\\p{L}*") },
  writer: { label: "Technical Writer", re: wholeWords("technical writer|tech writer|технічн\\p{L}* письменни\\p{L}*") },
  assistant: { label: "Personal Assistant", re: wholeWords("(?:personal|executive|virtual) assistant|office manager|асистент\\p{L}*|офіс[ -]менеджер\\p{L}*|помічни\\p{L}*") },
  architect: { label: "Solution Architect", re: wholeWords("(?:solutions?|software|system|enterprise|cloud) architect|архітектор\\p{L}*") },
};

/** Technologies a title names. The broad ones say where in the product, not with what. */
export const TECH: Record<string, RegExp> = {
  python: wholeWords("python|django|fastapi|flask|пайтон\\p{L}*"), java: wholeWords("java|spring|джава"), kotlin: wholeWords("kotlin"), scala: wholeWords("scala"),
  javascript: wholeWords("javascript|(?<!\\.)js|typescript|ts"), react: wholeWords("react(?:\\.?js)?(?! ?native)|next\\.?js"), vue: wholeWords("vue(?:\\.?js)?|nuxt"), angular: wholeWords("angular"), node: wholeWords("node(?:\\.?js)?|nest(?:\\.?js)?|express\\.?js"),
  php: wholeWords("php|laravel|symfony|yii"), csharp: wholeWords("c#|c sharp|\\.?net|asp\\.net|dotnet|шарп\\p{L}*"), cpp: wholeWords("c\\+\\+|c/c\\+\\+|qt"), go: wholeWords("go(?![- ]?(?:to[- ]market|live))|golang"), rust: wholeWords("rust"), ruby: wholeWords("ruby|rails|ror"), elixir: wholeWords("elixir"),
  ios: wholeWords("ios|swift"), android: wholeWords("android"), flutter: wholeWords("flutter|dart"), reactnative: wholeWords("react ?native"),
  unity: wholeWords("unity(?:3d)?"), unreal: wholeWords("unreal|ue[45]"), embedded: wholeWords("embedded|firmware|mcu|stm32|fpga|c(?![+#\\-/])"), solidity: wholeWords("solidity|blockchain|web3|smart contracts?"),
  salesforce: wholeWords("salesforce|sfdc|apex"), sap: wholeWords("sap|abap"), odoo: wholeWords("odoo"), wordpress: wholeWords("wordpress|wp"), shopify: wholeWords("shopify"), magento: wholeWords("magento"), sql: wholeWords("sql|database|dba|oracle|pl/sql"),
  onec: wholeWords("1c|1с|bas"), dynamics: wholeWords("dynamics|d365|business central"),
};
const BROAD: Record<string, RegExp> = {
  frontend: wholeWords("front[ -]?end|markup|html|верстальни\\p{L}*|фронтенд\\p{L}*"), backend: wholeWords("back[ -]?end|бекенд\\p{L}*"), fullstack: wholeWords("full[ -]?stack|фул[ -]?стек\\p{L}*"), mobile: wholeWords("mobile|мобільн\\p{L}*"), game: wholeWords("game ?dev\\p{L}*|game developer|gameplay"),
};
export const WIDER: Record<string, string[]> = {
  frontend: ["react", "vue", "angular", "javascript"], javascript: ["react", "vue", "angular", "node"], mobile: ["ios", "android", "flutter", "reactnative"], game: ["unity", "unreal"],
  backend: ["python", "java", "kotlin", "node", "php", "csharp", "go", "rust", "ruby", "scala", "elixir"],
  fullstack: ["javascript", "react", "vue", "angular", "node", "python", "php", "java", "csharp", "ruby"],
};
/** The broad titles a technology belongs under: "Frontend Developer" may well be a React job. */
export const UNDER: Record<string, string[]> = {
  frontend: ["react", "vue", "angular", "javascript"], mobile: WIDER.mobile!, game: WIDER.game!, backend: WIDER.backend!, fullstack: WIDER.fullstack!,
};
const DEV = wholeWords("developer\\p{L}*|engineer\\p{L}*|programmer|dev|software|swe|розробни\\p{L}*|програміст\\p{L}*|інженер\\p{L}*|девелопер\\p{L}*|desarrollador\\p{L}*|desenvolvedor\\p{L}*|développeu\\p{L}*|(?:software)?entwickler\\p{L}*");
/** An engineer of something else (electrical, field, process) is not a developer. */
const SOFTWARE = wholeWords("software|developer\\p{L}*|programmer|swe|web|розробни\\p{L}*|програміст\\p{L}*|девелопер\\p{L}*|desarrollador\\p{L}*|desenvolvedor\\p{L}*|développeu\\p{L}*|(?:software)?entwickler\\p{L}*");

export interface TitleRead { roles: Map<string, Set<string>>; dev: boolean; software: boolean; tech: Set<string>; broad: Set<string> }

const hits = (dict: Record<string, RegExp>, t: string) => new Set(Object.entries(dict).filter(([, re]) => re.test(t)).map(([k]) => k));
function read(t: string): TitleRead {
  const roles = new Map<string, Set<string>>();
  for (const [k, r] of Object.entries(ROLES)) if (r.re.test(t) && !r.not?.test(t)) roles.set(k, hits(r.kinds ?? {}, t));
  if (!roles.size) for (const [k, r] of Object.entries(ROLES)) if (r.weak?.test(t) && !r.not?.test(t)) roles.set(k, hits(r.kinds ?? {}, t));
  const tech = hits(TECH, t), broad = hits(BROAD, t);
  return { roles, dev: DEV.test(t) || tech.size > 0 || broad.size > 0, software: SOFTWARE.test(t) || broad.size > 0, tech, broad };
}

const CACHE = new Map<string, TitleRead>();
/** Reads a title. What stands in brackets only counts when the rest says nothing: "QA (support team)" is QA. */
export function readTitle(title: string): TitleRead {
  let r = CACHE.get(title);
  if (r) return r;
  const t = title.normalize("NFC").toLowerCase(), bare = t.replace(/\([^)]*\)|\[[^\]]*\]/g, " ");
  const main = read(bare), full = bare === t ? main : read(t);
  r = main.roles.size ? { ...full, roles: main.roles } : main.dev ? { ...full, roles: main.roles } : full;
  if (main.roles.size) for (const [k, kinds] of full.roles) if (r.roles.has(k)) r.roles.set(k, kinds);
  if (CACHE.size > 20_000) CACHE.clear();
  CACHE.set(title, r);
  return r;
}

/** Specialities said by one word that covers several roles. */
export const SEVERAL: [RegExp, string[]][] = [[/^(?:(?:middle|senior|junior|lead)\s+)?(?:аналітик\p{L}*|analyst)$/iu, ["analyst", "ba"]]];
const GENERIC = new Set("engineer developer manager specialist lead senior junior middle strong trainee intern head director team менеджер менеджерка спеціаліст спеціалістка фахівець фахівчиня інженер інженерка розробник розробниця програміст програмістка керівник керівниця директор директорка старший старша молодший молодша and і та of the".split(" "));
export const ownWords = (s: string) => s.normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).filter((w) => w && !GENERIC.has(w));

/** How we understood a role the person typed. "wide" means only a general word was given. */
export type RoleRead = "known" | "words" | "wide";
export function roleRead(role: string): RoleRead {
  const r = readTitle(role);
  if (r.roles.size || r.software || r.tech.size || SEVERAL.some(([re]) => re.test(role.trim()))) return "known";
  return ownWords(role).length ? "words" : "wide";
}

/** Ready answers for "what do you do", grouped the way the first page groups vacancies. */
export const ROLE_CHOICES: { field: string; roles: string[] }[] = [
  { field: "Розробка", roles: ["Python Developer", "JavaScript Developer", "Node.js Developer", "Java Developer", ".NET Developer", "PHP Developer", "Go Developer", "Frontend Developer", "Fullstack Developer", "iOS Developer", "Android Developer", "C++ Developer", "DevOps Engineer"] },
  { field: "Тестування", roles: ["Manual QA", "QA Automation"] },
  { field: "Дизайн", roles: ["UI/UX Designer", "Graphic Designer", "Motion Designer"] },
  { field: "Дані й аналітика", roles: ["Data Analyst", "Business Analyst", "Data Scientist", "Data Engineer"] },
  { field: "Менеджмент", roles: ["Project Manager", "Product Manager"] },
  { field: "Маркетинг", roles: ["Marketing Manager", "SMM Manager", "PPC Specialist", "SEO Specialist", "Content Manager", "Email Marketing", "Affiliate Manager"] },
  { field: "Продажі", roles: ["Sales Manager", "Lead Generation", "Account Manager"] },
  { field: "HR", roles: ["HR Manager", "Recruiter"] },
  { field: "Інше", roles: ["Customer Support", "Technical Writer", "Personal Assistant"] },
];
