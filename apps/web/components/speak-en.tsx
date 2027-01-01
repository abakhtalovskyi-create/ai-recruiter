"use client";
import { Speak } from "./i18n";

const NONE = {};
export default function SpeakEn(p: { tz: string; country?: string | null; children: React.ReactNode }) { return <Speak locale="en" messages={NONE} {...p} />; }
