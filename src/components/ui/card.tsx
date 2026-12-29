import type { HTMLAttributes } from "react";
export const Card = ({ className = "", ...p }: HTMLAttributes<HTMLDivElement>) =>
  <div className={`rounded-xl border border-neutral-200 bg-white p-4 shadow-sm ${className}`} {...p} />;
