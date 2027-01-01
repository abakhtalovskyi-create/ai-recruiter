"use client";
import dynamic from "next/dynamic";
import type { Locale } from "@air/core/src/i18n/t";
import SpeakEn from "./speak-en";

// Chosen in the browser's own code, not in a server component: only then does a reader get the words of one language, not of all.
const SPEAK: Record<Locale, React.ComponentType<{ tz: string; country?: string | null; children: React.ReactNode }>> = { en: SpeakEn, uk: dynamic(() => import("./speak-uk")) };
export function SpeakIn({ locale, ...p }: { locale: Locale; tz: string; country?: string | null; children: React.ReactNode }) { const In = SPEAK[locale]; return <In {...p} />; }
