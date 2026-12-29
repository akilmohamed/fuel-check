import { Badge } from "./components/ui/badge";
import type { Email } from "./emails";

// The brief describes the sender of email 15 instead of naming it. Show the name, and make the difference a warning.
const LOOKALIKE = "The same supplier’s name, but a slightly different email address";

// One original email, laid out like an inbox: who, when and to whom at the top, the message below.
export function EmailView({ email: e, time }: { email: Email; time: string }) {
  const fake = e.from === LOOKALIKE, automatic = e.from.endsWith(", automatic");
  const sender = fake ? "Supplier" : e.from.replace(", automatic", "");
  return <article aria-label={`Email ${e.no}`} className={`overflow-hidden rounded-lg border ${fake ? "border-red-300" : "border-neutral-300"}`}>
    <header className="flex gap-3 border-b border-neutral-200 bg-neutral-50 p-3">
      <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-full font-semibold ${fake ? "bg-red-100 text-red-800" : "bg-neutral-200 text-neutral-700"}`}>{fake ? "!" : sender[0]}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words font-semibold">{sender} {automatic && <Badge>Automatic</Badge>}</p>
          <p className="shrink-0 whitespace-nowrap text-sm text-neutral-600">{time}</p>
        </div>
        <div className="flex items-start justify-between gap-3 text-sm text-neutral-600">
          <p className="min-w-0 break-words">To: {e.to}</p>
          <p className="shrink-0 whitespace-nowrap">Email {e.no}</p>
        </div>
      </div>
    </header>
    {fake && <p className="border-b border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">Warning: the same supplier’s name, but a slightly different email address.</p>}
    <p className="break-words p-3 text-base leading-relaxed">{e.message}</p>
  </article>;
}
