"use client";
import { createContext, useContext, useMemo } from "react";
import { type Locale, type Messages, makeT } from "@air/core/src/i18n/t";
import { type W, makeW } from "@/lib/t";

const Ctx = createContext<W | null>(null);

/** Each language is its own file for the browser, so nobody downloads the words of another one. */
export function Speak({ locale, tz, country, messages, children }: { locale: Locale; tz: string; country?: string | null; messages: Messages; children: React.ReactNode }) {
  const t = useMemo(() => makeW(makeT(locale, messages, country), tz), [locale, tz, country, messages]);
  return <Ctx value={t}>{children}</Ctx>;
}
export function useT(): W {
  const t = useContext(Ctx);
  if (!t) throw new Error("useT outside of a page");
  return t;
}
