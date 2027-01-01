import { describe, expect, it } from "vitest";
import { type Job, type ProofProfile, blockText, isDigital, jobPlaces, languageAsked, likelySpeeches, match, postingLanguage, translator } from "../src/index.js";

const de = "Wir suchen für unser Team in Berlin eine Person, die gerne mit Menschen arbeitet und das Produkt versteht. Du bist neugierig und hast Lust, mit uns die Zukunft der Energie zu bauen. Das bringst du mit: Erfahrung mit Zahlen und Freude an der Arbeit. Wir bieten dir ein offenes Team und flexible Zeiten.";
const en = "We are looking for a person who likes to work with people and understands the product. You will build the future of energy with our team and own the numbers. We offer you an open team and flexible hours, and you are free to choose the place you work from every day.";
const p = (x: Partial<ProofProfile>): ProofProfile => ({ userId: "u", targetRoles: ["Account Executive"], skills: [], facts: [], locations: [], workplaces: [], workAuthorization: ["DE"], ...x });
const job = (x: Partial<Job>): Job => ({ id: "ashby:x:1", source: "ashby", board: "x", externalId: "1", company: "X", title: "Account Executive", url: "https://x", locations: ["Berlin"], workplace: "hybrid", description: en, ...x });

describe("the language of a job", () => {
  it("is told by the text, or asked for in the title", () => {
    expect([postingLanguage(de), postingLanguage(en), postingLanguage("Short text")]).toEqual(["de", "en", undefined]);
    expect([languageAsked("Account Executive - German Speaker"), languageAsked("Support (Japanese-speaking)"), languageAsked("QA Lead (German C1+)"), languageAsked("Recruiter with French"), languageAsked("German Market Lead")]).toEqual(["de", "ja", "de", "fr", undefined]);
  });
  it("keeps the job from those who said they do not speak it, and only lowers it for those we have not asked", () => {
    const j = job({ signals: { language: "de" } });
    const no = match(p({ languages: ["fr"] }), j);
    expect(no.blockers).toEqual([{ kind: "speech", asks: "de" }]);
    expect(blockText(translator("en"), no.blockers[0]!)).toBe("The job needs another language: German");
    expect(match(p({ languages: ["de"] }), j).eligible).toBe(true);
    const here = match(p({}), j), abroad = match(p({ workAuthorization: ["EU"] }), j);
    expect([here.eligible, abroad.eligible, here.score - abroad.score]).toEqual([true, true, 20]);
  });
  it("is guessed from the country, the site and the CV before the person says it", () => {
    expect(likelySpeeches(["AT"], ["uk", undefined])).toEqual(["de", "uk"]);
  });
});

describe("where the office is", () => {
  it("rules out another city for office work, and leaves remote work alone", () => {
    const mine = p({ locations: ["Munich"] });
    expect(match(mine, job({})).blockers).toEqual([{ kind: "city", places: ["Berlin"] }]);
    expect(match(mine, job({ workplace: "remote" })).eligible).toBe(true);
    expect(match(mine, job({ locations: ["München, Germany"] })).eligible).toBe(true);
    expect(match(p({}), job({})).eligible).toBe(true);
  });
  it("is read from the title when the board says only Remote", () => {
    expect(jobPlaces(job({ locations: ["Remote"], title: "Account Executive - USA (Chicago)" })).countries).toEqual(["US"]);
    expect(jobPlaces(job({ locations: ["Berlin"], title: "Account Executive, Spain" })).countries).toEqual(["DE"]);
  });
});

it("leaves out work that is not done at a computer", () => {
  expect(["Agente Stone - Consultor(a) Comercial Externo", "Account Executive im Außendienst", "Field Sales Representative", "Senior Avionics Engineer II", "Supplier Quality Engineer", "Avionics Test Engineer I", "Mechanical Designer"].map(isDigital)).toEqual(Array(7).fill(false));
  expect(["Field Sales Engineer", "Product Manager, New Driver Experience", "Engenheira de Dados", "Mitarbeiter im Kundenservice", "Avionics Software Engineer", "Sr. Production Engineer"].map(isDigital)).toEqual(Array(6).fill(true));
});
