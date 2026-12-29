import type { ButtonHTMLAttributes } from "react";
export function Button({ variant = "default", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "outline" }) {
  const v = variant === "default" ? "bg-neutral-900 text-white hover:bg-neutral-700" : "border border-neutral-300 bg-white hover:bg-neutral-100";
  return <button type="button" className={`rounded-md px-3 py-2 text-sm font-medium focus-visible:ring-2 disabled:opacity-50 ${v} ${className}`} {...p} />;
}
