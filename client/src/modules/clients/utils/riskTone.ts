// src/modules/clients/utils/riskTone.ts

import type { RiskLevel } from "../types";

export interface RiskToneClasses {
  chip: string;
  dot:  string;
  text: string;
  bar:  string;
}

/** Tailwind classes for each risk level, shared by the badge, card, page and alert. */
export function riskTone(level: RiskLevel, dark: boolean): RiskToneClasses {
  const tones: Record<RiskLevel, RiskToneClasses> = {
    low: {
      chip: dark ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" : "bg-emerald-50 text-emerald-700 ring-emerald-200",
      dot:  dark ? "bg-emerald-400" : "bg-emerald-500",
      text: dark ? "text-emerald-300" : "text-emerald-700",
      bar:  "bg-emerald-500",
    },
    medium: {
      chip: dark ? "bg-amber-500/10 text-amber-300 ring-amber-500/30" : "bg-amber-50 text-amber-800 ring-amber-200",
      dot:  dark ? "bg-amber-400" : "bg-amber-500",
      text: dark ? "text-amber-300" : "text-amber-700",
      bar:  "bg-amber-500",
    },
    high: {
      chip: dark ? "bg-red-500/10 text-red-300 ring-red-500/30" : "bg-red-50 text-red-700 ring-red-200",
      dot:  dark ? "bg-red-400" : "bg-red-500",
      text: dark ? "text-red-300" : "text-red-700",
      bar:  "bg-red-500",
    },
  };
  return tones[level];
}
