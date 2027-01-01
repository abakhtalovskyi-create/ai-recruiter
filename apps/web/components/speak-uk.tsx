"use client";
import { uk } from "@air/core/src/i18n/uk";
import { Speak } from "./i18n";

export default function SpeakUk(p: { tz: string; country?: string | null; children: React.ReactNode }) { return <Speak locale="uk" messages={uk} {...p} />; }
