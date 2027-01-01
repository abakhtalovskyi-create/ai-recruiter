import { msg } from "./i18n/t.js";

/**
 * Where a vacancy lets you work, read from what boards write: "Remote - EMEA",
 * "London, UK", "San Francisco, CA; New York, NY", "Україна, Польща".
 */
const ISO = ("AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NZ OM PA PE PG PH PK PL PR PS PT PY QA RO RS RU RW SA SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW").split(" ");
/** Every country a person can choose in the settings. */
export const COUNTRIES: readonly string[] = ISO;
export const isCountry = (c: string): boolean => ISO.includes(c);

const NAMES = new Map<string, Intl.DisplayNames>();
export function countryName(code: string, tag = "en-GB"): string {
  const d = NAMES.get(tag) ?? NAMES.set(tag, new Intl.DisplayNames([tag], { type: "region" })).get(tag)!;
  return d.of(code) ?? code;
}

const EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
const EUROPE = [...EU, ..."GB CH NO IS LI UA MD GE RS BA ME MK AL XK AD MC SM TR AM".split(" ")];
const LATAM = "MX GT HN SV NI CR PA CO VE EC PE BO CL AR UY PY BR DO PR".split(" ");
const MIDDLE_EAST = "AE SA QA KW BH OM JO LB IL EG TR IQ".split(" ");
const AFRICA = "ZA NG KE GH EG MA TN DZ ET UG RW SN CI CM TZ ZM ZW BW NA MU".split(" ");
const APAC = "IN SG MY ID PH TH VN JP KR CN HK TW AU NZ PK BD LK".split(" ");
/** Regions as boards use them. */
const REGIONS: [RegExp, string[], string][] = [
  [/\b(european union|eu)\b|\bєс\b|європейськ\p{L}* союз/iu, EU, msg("EU")],
  [/\b(emea)\b/i, [...EUROPE, ...MIDDLE_EAST, ...AFRICA], msg("EMEA")],
  [/\b(europe|eea|european(?! union))\b|європа|країни європи/iu, EUROPE, msg("Europe")],
  [/\b(latam|latin america|south america|central america)\b/i, LATAM, msg("Latin America")],
  [/\b(north america|noram)\b/i, ["US", "CA", "MX"], msg("North America")],
  [/\b(americas|amer)\b/i, ["US", "CA", ...LATAM], msg("Americas")],
  [/\b(apac|asia[- ]pacific|asia|anz)\b/i, APAC, msg("APAC")],
  [/\b(middle east|mena|gcc)\b/i, MIDDLE_EAST, msg("Middle East")],
  [/\b(africa)\b(?<!south africa)/i, AFRICA, msg("Africa")],
  [/\b(nordics?|scandinavia)\b/i, ["SE", "NO", "DK", "FI", "IS"], msg("Nordics")],
  [/\b(benelux)\b/i, ["BE", "NL", "LU"], msg("Benelux")],
  [/\b(dach)\b/i, ["DE", "AT", "CH"], msg("DACH")],
  [/\b(cee|eastern europe)\b/i, ["PL", "CZ", "SK", "HU", "RO", "BG", "UA", "MD", "RS", "HR", "SI", "LT", "LV", "EE"], msg("Eastern Europe")],
];
/** Open to everybody, wherever they live. */
const WORLD = /\b(worldwide|world[- ]wide|global(ly)?|work from anywhere|international)\b|(весь|увесь) світ|будь-де/iu;
/** "Anywhere", unless a country follows: "Anywhere in the United States". */
const ANYWHERE = /\banywhere\b/i;

const CITIES: Record<string, string> = {
  US: "united states|usa|u\\.s\\.a?\\.?|us|san francisco|sf bay area|bay area|new york( city)?|nyc|brooklyn|los angeles|seattle|boston|cambridge, ma|chicago|austin|denver|boulder|atlanta|miami|san diego|san jose, ca|palo alto|mountain view|menlo park|sunnyvale|redwood city|washington,? d\\.?c\\.?|portland|dallas|houston|philadelphia|salt lake city|lehi|phoenix|minneapolis|detroit|raleigh|nashville|pittsburgh|south san francisco|san mateo|santa clara|santa monica|bellevue|arlington|tampa|charlotte|columbus|irvine|jacksonville|frisco|cottonwood heights|ventura|indianapolis|milwaukee|orlando|tysons|east coast|west coast|sf|san jose office|foster city",
  CA: "toronto|vancouver|montr[eé]al|ottawa|calgary|waterloo, on|ontario|british columbia|qu[eé]bec|alberta",
  GB: "uk|u\\.k\\.|united kingdom|great britain|england|scotland|wales|london|manchester|edinburgh|bristol|cambridge, uk|oxford|leeds|exeter|plymouth|newcastle|sheffield|nottingham|liverpool|reading, uk|glasgow|belfast|birmingham, uk",
  IE: "dublin|cork, ireland|galway", DE: "berlin|munich|m[uü]nchen|hamburg|cologne|k[oö]ln|frankfurt|stuttgart|d[uü]sseldorf|leipzig|hannover|n[uü]rnberg|nuremberg|w[uü]rzburg|bamberg|wuppertal|dresden|bremen|essen|dortmund|bonn|mannheim|karlsruhe|німеччина", FR: "paris|lyon|toulouse|nantes|bordeaux|lille|saint-denis|orl[eé]ans|amiens|chamb[eé]ry|rennes|strasbourg|grenoble|montpellier|marseille|nice", ES: "madrid|barcelona|valencia, spain|m[aá]laga|іспанія", PT: "lisbon|lisboa|porto\\b(?! alegre)|португалія",
  NL: "amsterdam|rotterdam|utrecht|the hague|eindhoven|maastricht|groningen|haarlem|нідерланди", BE: "brussels|antwerp|ghent", CH: "zurich|z[uü]rich|geneva|lausanne|basel|bern", AT: "vienna|wien", IT: "milan|milano|rome|roma, italy|turin|bologna|reggio emilia", SE: "stockholm|gothenburg|malm[oö]", NO: "oslo", DK: "copenhagen|aarhus", FI: "helsinki|espoo", IS: "reykjavik",
  PL: "warsaw|warszawa|krak[oó]w|cracow|wroc[lł]aw|gda[nń]sk|pozna[nń]|katowice|[lł][oó]d[zź]|польща|варшава|краків", CZ: "czech republic|prague|praha|ostrava|brno|чехія", SK: "bratislava", HU: "budapest", RO: "bucharest|cluj|ia[sș]i|timi[sș]oara|румунія", BG: "sofia|болгарія", GR: "athens|thessaloniki", HR: "zagreb|split, croatia", SI: "ljubljana", RS: "belgrade|novi sad", LT: "vilnius|kaunas", LV: "riga", EE: "tallinn|tartu", CY: "nicosia|limassol|кіпр",
  UA: "zakarpattia|kyiv|kiev|lviv|kharkiv|dnipro|odesa|odessa|україна|київ|львів|харків|дніпро|одеса|вінниця|запоріжжя|івано-франківськ|тернопіль|чернівці|ужгород|полтава|черкаси|житомир|рівне|луцьк|хмельницький|суми|чернігів|миколаїв|херсон|кропивницький",
  MD: "chisinau|chi[sș]in[aă]u", GE: "tbilisi", AM: "yerevan", TR: "turkey|istanbul|ankara|izmir", IL: "tlv|tel aviv|tel-aviv|jerusalem|haifa|herzliya", AE: "dubai|abu dhabi|uae|u\\.a\\.e\\.", SA: "riyadh|jeddah", QA: "doha", EG: "cairo", ZA: "cape town|johannesburg", NG: "lagos|abuja", KE: "nairobi", MA: "casablanca", TN: "tunis", CI: "ivory coast|abidjan", AL: "tirana",
  IN: "bangalore|bengaluru|mumbai|delhi|new delhi|hyderabad|pune|chennai|gurgaon|gurugram|noida|kolkata|ahmedabad", PK: "karachi|lahore|islamabad", BD: "dhaka", LK: "colombo", SG: "singapore", MY: "kuala lumpur", ID: "jakarta", PH: "manila|cebu|makati", TH: "bangkok|chonburi", VN: "ho chi minh( city)?|hanoi|vietnam", JP: "tokyo|osaka", KR: "seoul|south korea|korea", CN: "beijing|shanghai|shenzhen|guangzhou|hangzhou|dongguan", HK: "hong kong", TW: "taipei|taiwan", AU: "sydney|melbourne|brisbane|perth|adelaide|canberra", NZ: "auckland|wellington|christchurch",
  BR: "brasil|s[aã]o paulo|rio de janeiro|belo horizonte|curitiba|florian[oó]polis|porto alegre|recife|jundia[ií]|vit[oó]ria|campinas|bras[ií]lia|salvador|fortaleza", MX: "m[eé]xico|mexico city|guadalajara|monterrey", AR: "buenos aires|c[oó]rdoba, argentina", CO: "bogot[aá]|medell[ií]n", CL: "santiago", PE: "lima", UY: "montevideo", CR: "san jos[eé], costa rica",
};
const STATES = /(?:,\s*|\b[Rr]emote\s*[-–(,]\s*|^)(?:US-)?(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b(?!,?\s*(canada|india|germany|CAN|IND))(?=$|\s*[-,|()/]|\s+(?:US|metro|Metro|area))/;
const STATE_NAMES = /\b(california|new york|texas|florida|colorado|massachusetts|illinois|virginia|north carolina|south carolina|ohio|oregon|utah|arizona|michigan|minnesota|new jersey|pennsylvania|tennessee|maryland|wisconsin|missouri|indiana|connecticut|nevada|idaho|nebraska|kansas|iowa|kentucky|louisiana|alabama|oklahoma|hawaii|vermont|maine|delaware|montana|wyoming|new mexico|new hampshire|rhode island|north dakota|south dakota|west virginia|arkansas|mississippi|alaska)\b/i;

const CANADA = /,\s*(?:ON|BC|QC|AB|MB|SK|NS|NB)\b/;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const W = "[\\p{L}\\p{N}]";
/** Short names that mean something else are taken only from the lists above. */
const AMBIGUOUS = new Set(["GE"]);
const COUNTRY_RE: [string, RegExp][] = ISO.map((c) => {
  const own = AMBIGUOUS.has(c) ? [] : [esc(countryName(c, "en").replace(/ \(.*/, "")), esc(countryName(c, "en").replace("&", "and"))];
  const list = [...new Set([...own, ...(CITIES[c] ? [CITIES[c]!] : [])])].filter(Boolean);
  return [c, list.length ? new RegExp(`(?<!${W})(?:${list.join("|")})(?!${W})`, "iu") : /(?!)/] as [string, RegExp];
});

/** Some boards write only a code. */
const CODE: Record<string, string> = { USA: "US", UK: "GB", GBR: "GB", IRL: "IE", DEU: "DE", FRA: "FR", ESP: "ES", PRT: "PT", POL: "PL", UKR: "UA", NLD: "NL", CAN: "CA", AUS: "AU", IND: "IN", CRI: "CR", KSA: "SA", DNK: "DK", SWE: "SE", ITA: "IT", MEX: "MX", BRA: "BR", JPN: "JP", SGP: "SG", ISR: "IL", CHE: "CH", AUT: "AT", BEL: "BE", ROU: "RO", CZE: "CZ" };

export interface Places {
  /** Anyone in the world, as the board says. */
  world: boolean;
  /** Countries the place is limited to; empty when we could not read any. */
  countries: string[];
  /** Region words behind them, to show instead of thirty countries. */
  regions: string[];
}
const KEPT = new Map<string, Places>();

export function readPlaces(locations: readonly string[]): Places {
  const where = locations.join(" | ");
  const had = KEPT.get(where);
  if (had) return had;
  const found = new Set<string>(), regions: string[] = [];
  for (const [re, list, name] of REGIONS) if (re.test(where)) { regions.push(name); for (const c of list) found.add(c); }
  // Each place on its own: "CA" is California after Los Angeles and Canada after Toronto.
  for (const l of locations.flatMap((x) => x.split(/[;|\n]/)).map((x) => x.trim())) {
    const here = COUNTRY_RE.filter(([, re]) => re.test(l)).map(([c]) => c), last = l.replace(/[\s-]+$/, "").split(/,\s*|\s-\s?|^-/).at(-1)!.trim(), code = CODE[last] ?? last;
    if (l === "Georgia") here.push("GE");
    if (CANADA.test(l)) here.splice(0, here.length, "CA");
    // "Munich, DE" is Germany and "Dover, DE" is Delaware: the code is a country only where no state has it, or the city has told already.
    else if (!here.length && (STATES.test(l) || STATE_NAMES.test(l)) && l !== last) here.push("US");
    else if (!here.length && /^[A-Z]{2}$/.test(code) && ISO.includes(code)) here.push(code);
    else if (!here.length && (STATES.test(l) || STATE_NAMES.test(l))) here.push("US");
    for (const c of here) found.add(c);
  }
  const out = { world: WORLD.test(where) || (ANYWHERE.test(where) && !found.size), countries: [...found], regions };
  if (KEPT.size > 20_000) KEPT.clear();
  KEPT.set(where, out);
  return out;
}

/** When the board says only "Remote", the title often knows more: "Account Executive - USA (Chicago)". */
export function jobPlaces(job: { locations: readonly string[]; title: string; source?: string }): Places {
  const at = readPlaces(job.locations);
  if (at.world || at.countries.length || !job.locations.length || job.source === "djinni") return at;
  const said = readPlaces([job.title]);
  return said.countries.length ? { ...said, world: false } : at;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/gi, "l").replace(/ø/gi, "o").normalize("NFC").toLowerCase().replace(/[-\s]+/g, " ").trim();
/** One city under several names, or so close that people go to an office from one to the other. */
const METRO = ["san francisco|sf|sf bay area|bay area|san francisco bay area|oakland|berkeley|san jose|palo alto|mountain view|menlo park|sunnyvale|santa clara|cupertino|redwood city|foster city|san mateo|south san francisco|burlingame|fremont",
  "new york|new york city|nyc|brooklyn|manhattan|jersey city|hoboken", "los angeles|la|santa monica|culver city|burbank|pasadena|el segundo|venice", "seattle|bellevue|redmond|kirkland|mercer island", "boston|cambridge|somerville|waltham",
  "washington|washington dc|washington d.c.|dc|arlington|reston|mclean|bethesda", "munich|munchen|muenchen", "cologne|koln|koeln", "dusseldorf|duesseldorf", "zurich|zuerich", "geneva|geneve", "vienna|wien", "prague|praha", "warsaw|warszawa|варшава", "krakow|cracow|краків",
  "lisbon|lisboa", "copenhagen|kobenhavn", "milan|milano", "rome|roma", "brussels|bruxelles|brussel", "bangalore|bengaluru", "delhi|new delhi|gurgaon|gurugram|noida", "mumbai|bombay", "tel aviv|tlv|herzliya|ramat gan", "mexico city|ciudad de mexico|cdmx", "bucharest|bucuresti",
  "kyiv|kiev|київ|киев", "lviv|львів", "kharkiv|харків", "dnipro|дніпро", "odesa|odessa|одеса"].map((x) => x.split("|").map((y) => plain(y)));
/** Words of a location that name no city. New York stays: it is a city first. */
const NO_CITY = new Set(["remote", "hybrid", "onsite", "on site", "in office", "office", "hq", "headquarter", "headquarters", "distributed", "flexible", "anywhere", "worldwide", "global", "home based", "multiple locations", "various", "location", "blank", "n/a", "na", "n", "a", "any", "metro", "area", "віддалено", "гібрид",
  ...ISO.flatMap((c) => [c.toLowerCase(), plain(countryName(c, "en")), plain(countryName(c, "uk"))]), ...Object.keys(CODE).map((c) => c.toLowerCase()), "usa", "us", "u.s.", "uk", "u.k.", "eu", "czech republic", "turkey", "england", "scotland", "wales", "ontario", "british columbia", "quebec", "alberta", "great britain"]);
const US_STATE = new RegExp(`^(?:${STATES.source.match(/\((AL\|[A-Z|]+)\)/)![1]}|${STATE_NAMES.source.replace(/\\b/g, "")})$`, "i");
/** Cities a location names, in one spelling each: "Munich, DE" is ["munich"], "Remote - US" is []. */
export function citiesOf(location: string): string[] {
  return location.split(/[,;|()/]|\s[-–]\s|^\s*-|-\s*$/).map((x) => plain(x).replace(/^(?:remote|hybrid|greater|based in)\s+|\s+(?:remote|hybrid|hq|office|metro area|metro|area)$/g, "").trim())
    .filter((x) => x.length > 1 && !/\d/.test(x) && !NO_CITY.has(x) && (x === "new york" || x === "washington" || !US_STATE.test(x)) && !REGIONS.some(([re]) => re.test(x)))
    .map((x) => METRO.find((m) => m.includes(x))?.[0] ?? x);
}
/** Whether an office can be reached from the person's cities. Null when the person or the job names none. */
export function cityFits(locations: readonly string[], mine: readonly string[]): boolean | null {
  const from = mine.flatMap(citiesOf), to = locations.map(citiesOf);
  if (!from.length || !to.length || to.some((x) => !x.length)) return null;
  return to.some((x) => x.some((c) => from.includes(c)));
}

/** Whether somebody who may work in these countries can take a job in these places. Unknown places do not rule a job out. */
export function placeFits(p: Places, allowed: readonly string[]): boolean {
  if (p.world || !p.countries.length) return true;
  const eu = allowed.some((c) => EU.includes(c));
  // The right to work in one EU country is not the right to work in all of them, except for EU citizens, who tick "EU".
  return p.countries.some((c) => allowed.includes(c) || (allowed.includes("EU") && EU.includes(c))) || (p.regions.includes("EU") && eu);
}

/** Currency people of a country are paid in, for the form's first guess. */
const MONEY: Record<string, string> = { US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", IN: "INR", SG: "SGD", JP: "JPY", BR: "BRL", MX: "MXN", ZA: "ZAR", TR: "TRY", UA: "USD", IL: "ILS", AE: "AED", HK: "HKD" };
export const currencyOf = (country?: string): string => (country && (MONEY[country] ?? (EU.includes(country) ? "EUR" : undefined))) || "USD";

/**
 * Rough dollar values, only to compare a wish in one currency with a salary in another.
 * Rounded from the ECB rates of 30 December 2026 (UAH and AED by hand); never shown to anyone.
 */
const USD: Record<string, number> = { USD: 1, EUR: 1.06, GBP: 1.27, CAD: 0.692, AUD: 0.647, CHF: 1.15, PLN: 0.239, CZK: 0.0433, SEK: 0.0943, NOK: 0.0998, DKK: 0.142, RON: 0.198, HUF: 0.00292, TRY: 0.0193, ILS: 0.301, AED: 0.272, INR: 0.0107, SGD: 0.768, JPY: 0.00615, HKD: 0.128, NZD: 0.535, BRL: 0.176, MXN: 0.0502, ZAR: 0.0557, UAH: 0.0238 };
export const CURRENCIES: readonly string[] = Object.keys(USD);
export function convert(amount: number, from: string, to: string): number | undefined {
  const a = USD[from], b = USD[to];
  return a && b ? (amount * a) / b : undefined;
}
