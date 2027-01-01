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
  [/\b(americas)\b/i, ["US", "CA", ...LATAM], msg("Americas")],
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
  GB: "uk|u\\.k\\.|united kingdom|great britain|england|scotland|wales|london|manchester|edinburgh|bristol|cambridge, uk|oxford|leeds|glasgow|belfast|birmingham, uk",
  IE: "dublin|cork, ireland|galway", DE: "berlin|munich|m[uü]nchen|hamburg|cologne|k[oö]ln|frankfurt|stuttgart|d[uü]sseldorf|leipzig|німеччина", FR: "paris|lyon|toulouse|nantes|bordeaux|lille", ES: "madrid|barcelona|valencia, spain|m[aá]laga|іспанія", PT: "lisbon|lisboa|porto\\b(?! alegre)|португалія",
  NL: "amsterdam|rotterdam|utrecht|the hague|eindhoven|нідерланди", BE: "brussels|antwerp|ghent", CH: "zurich|z[uü]rich|geneva|lausanne|basel|bern", AT: "vienna|wien", IT: "milan|milano|rome|roma, italy|turin|bologna", SE: "stockholm|gothenburg|malm[oö]", NO: "oslo", DK: "copenhagen|aarhus", FI: "helsinki|espoo", IS: "reykjavik",
  PL: "warsaw|warszawa|krak[oó]w|cracow|wroc[lł]aw|gda[nń]sk|pozna[nń]|katowice|[lł][oó]d[zź]|польща|варшава|краків", CZ: "czech republic|prague|brno|чехія", SK: "bratislava", HU: "budapest", RO: "bucharest|cluj|ia[sș]i|timi[sș]oara|румунія", BG: "sofia|болгарія", GR: "athens|thessaloniki", HR: "zagreb|split, croatia", SI: "ljubljana", RS: "belgrade|novi sad", LT: "vilnius|kaunas", LV: "riga", EE: "tallinn|tartu", CY: "nicosia|limassol|кіпр",
  UA: "kyiv|kiev|lviv|kharkiv|dnipro|odesa|odessa|україна|київ|львів|харків|дніпро|одеса|вінниця|запоріжжя|івано-франківськ|тернопіль|чернівці|ужгород|полтава|черкаси|житомир|рівне|луцьк|хмельницький|суми|чернігів|миколаїв|херсон|кропивницький",
  MD: "chisinau|chi[sș]in[aă]u", GE: "tbilisi", AM: "yerevan", TR: "turkey|istanbul|ankara|izmir", IL: "tel aviv|tel-aviv|jerusalem|haifa|herzliya", AE: "dubai|abu dhabi|uae|u\\.a\\.e\\.", SA: "riyadh|jeddah", QA: "doha", EG: "cairo", ZA: "cape town|johannesburg", NG: "lagos|abuja", KE: "nairobi", MA: "casablanca",
  IN: "bangalore|bengaluru|mumbai|delhi|new delhi|hyderabad|pune|chennai|gurgaon|gurugram|noida|kolkata|ahmedabad", PK: "karachi|lahore|islamabad", BD: "dhaka", LK: "colombo", SG: "singapore", MY: "kuala lumpur", ID: "jakarta", PH: "manila|cebu|makati", TH: "bangkok", VN: "ho chi minh( city)?|hanoi|vietnam", JP: "tokyo|osaka", KR: "seoul|south korea|korea", CN: "beijing|shanghai|shenzhen|guangzhou|hangzhou", HK: "hong kong", TW: "taipei|taiwan", AU: "sydney|melbourne|brisbane|perth|adelaide|canberra", NZ: "auckland|wellington|christchurch",
  BR: "brasil|s[aã]o paulo|rio de janeiro|belo horizonte|curitiba|florian[oó]polis|porto alegre|recife", MX: "m[eé]xico|mexico city|guadalajara|monterrey", AR: "buenos aires|c[oó]rdoba, argentina", CO: "bogot[aá]|medell[ií]n", CL: "santiago", PE: "lima", UY: "montevideo", CR: "san jos[eé], costa rica",
};
const STATES = /(?:,\s*|\b[Rr]emote\s*[-–(,]\s*|^)(?:US-)?(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b(?!,?\s*(canada|india|germany|CAN|IND))(?=$|\s*[-,|()/]|\s+(?:US|metro|Metro|area))/;
const STATE_NAMES = /\b(california|new york|texas|florida|colorado|massachusetts|illinois|virginia|north carolina|south carolina|ohio|oregon|utah|arizona|michigan|minnesota|new jersey|pennsylvania|tennessee|maryland|wisconsin|missouri|indiana|connecticut|nevada|idaho|nebraska|kansas|iowa|kentucky|louisiana|alabama|oklahoma|hawaii|vermont|maine|delaware|montana|wyoming|new mexico|new hampshire|rhode island|north dakota|south dakota|west virginia|arkansas|mississippi|alaska)\b/i;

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
const CODE: Record<string, string> = { USA: "US", UK: "GB", GBR: "GB", IRL: "IE", DEU: "DE", FRA: "FR", ESP: "ES", PRT: "PT", POL: "PL", UKR: "UA", NLD: "NL", CAN: "CA", AUS: "AU", IND: "IN" };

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
  for (const [c, re] of COUNTRY_RE) if (re.test(where)) found.add(c);
  for (const l of locations) { const c = CODE[l.trim()] ?? l.trim(); if (/^[A-Z]{2}$/.test(c) && ISO.includes(c)) found.add(c); else if (l.trim() === "Georgia") found.add("GE"); }
  if (STATES.test(where) || STATE_NAMES.test(where)) found.add("US");
  const out = { world: WORLD.test(where) || (ANYWHERE.test(where) && !found.size), countries: [...found], regions };
  if (KEPT.size > 20_000) KEPT.clear();
  KEPT.set(where, out);
  return out;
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
