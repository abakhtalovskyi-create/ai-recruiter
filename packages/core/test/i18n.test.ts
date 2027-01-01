import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOGUES, type Locale, LOCALES, format, pickLocale, translator } from "../src/index.js";
import { messagesInCode, names } from "./messages.js";

describe("languages", () => {
  const code = messagesInCode(join(import.meta.dirname, "../../.."));
  for (const locale of Object.keys(LOCALES).filter((l) => l !== "en") as Locale[]) {
    const own: Record<string, string> = CATALOGUES[locale], t = translator(locale);
    it(`${locale} has every text of the site, and nothing else`, () => {
      expect([...code].filter(([m]) => !(m in own)).map(([m, f]) => `${f}: ${m}`)).toEqual([]);
      expect(Object.keys(own).filter((m) => !code.has(m))).toEqual([]);
    });
    it(`${locale} uses the same names as the English text and reads without errors`, () => {
      const odd = Object.entries(own).filter(([en, x]) => names(en) !== names(x));
      expect(odd).toEqual([]);
      for (const en of Object.keys(own)) for (const n of [1, 2, 5]) expect(() => t(en, Object.fromEntries(names(en).split(" ").map((k) => [k, n])))).not.toThrow();
    });
  }
  it("fills in values and picks the plural form of the language", () => {
    const en = "{n, plural, one{# job} other{# jobs}} for {who}";
    expect(format(en, { n: 1, who: "you" }, "en-GB")).toBe("1 job for you");
    expect(format(en, { n: 1200, who: "you" }, "en-GB")).toBe("1,200 jobs for you");
    const uk = "{n, plural, one{# вікно} few{# вікна} many{# вікон} other{# вікна}}";
    expect([1, 3, 11, 25].map((n) => format(uk, { n }, "uk-UA"))).toEqual(["1 вікно", "3 вікна", "11 вікон", "25 вікон"]);
    expect(format("a '{' b", { }, "en-GB")).toBe("a { b");
  });
  it("says resume in the US and CV elsewhere, without touching what people wrote", () => {
    const us = translator("en", "US"), gb = translator("en", "GB");
    expect(us("CV first")).toBe("Resume first");
    expect(us("We read your CV. CV text, two CVs, conversion optimisation: {x}", { x: "CV of Ann" })).toBe("We read your resume. Resume text, two resumes, conversion optimization: CV of Ann");
    expect([us.tag, gb.tag, gb("CV first"), translator("uk", "US").tag]).toEqual(["en-US", "en-GB", "CV first", "uk-UA"]);
  });
  it("reads what the browser asks for", () => {
    expect(pickLocale("de-DE,de;q=0.9,uk;q=0.8,en;q=0.7")).toBe("uk");
    expect(pickLocale("en-US,en;q=0.9")).toBe("en");
    expect(pickLocale("ja")).toBeUndefined();
  });
});
