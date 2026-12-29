import type { ReactNode } from "react";
const tones = { ok: "bg-green-100 text-green-800", check: "bg-amber-100 text-amber-900", urgent: "bg-red-100 text-red-800", plain: "bg-neutral-100 text-neutral-700" };
export const Badge = ({ tone = "plain", children }: { tone?: keyof typeof tones; children: ReactNode }) =>
  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
