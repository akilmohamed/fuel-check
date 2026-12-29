import { Button } from "./components/ui/button";
import type { Ev } from "./logic";

// What people must do after these two decisions. The other decisions clear the charge at once.
export const nextSteps: Partial<Record<string, string[]>> = {
  "Lost card": ["Call the card company to block the card", "Order a new card", "Dispute the charge with the card company"],
  Misuse: ["Talk to the driver in private", "Agree how to recover the money"],
};
const notes: Partial<Record<string, string>> = {
  "Lost card": "This app does not block the card. A person must call the card company.",
  Misuse: "The driver only sees “Under review”.",
};
export const outcomes = ["Money recovered", "Company paid the loss"];

export type Case = { decision: string; steps: { name: string; entry?: Ev }[]; closed?: string };
const isDone = (s: Case["steps"][number]) => !!s.entry && !s.entry.undone;
export const doneSteps = (c: Case) => c.steps.filter(isDone).map(s => s.name);

// The steps and the outcome of a charge, read from the log. Only entries made after the decision count.
export function caseOf(events: Ev[], key: string): Case | undefined {
  const decided = events.flatMap(e => e.type === "decide" && e.key === key && !e.undone ? [e] : []).pop();
  const names = decided && nextSteps[decided.value];
  if (!names) return undefined;
  const after = events.slice(events.indexOf(decided) + 1).flatMap(e => (e.type === "step" || e.type === "close") && e.key === key ? [e] : []);
  return {
    decision: decided.value,
    steps: names.map(name => ({ name, entry: after.find(e => e.type === "step" && e.value === name) })),
    closed: after.filter(e => e.type === "close" && !e.undone).pop()?.value,
  };
}

export function NextSteps({ item, canClose, onTick, onClose }: { item: Case; canClose: boolean; onTick: (name: string, entry?: Ev) => void; onClose: (outcome: string) => void }) {
  const left = item.steps.length - doneSteps(item).length;
  return <div className="mt-3 rounded-lg border border-neutral-300 bg-neutral-50 p-3 text-sm">
    <p className="font-semibold">Next steps: {item.steps.length - left} of {item.steps.length} done</p>
    {item.steps.map(s => <label key={s.name} className="flex items-start gap-2 py-1.5">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={isDone(s)} disabled={!!item.closed} onChange={() => onTick(s.name, s.entry)} />{s.name}</label>)}
    <p className="mt-1 text-neutral-600">{notes[item.decision]}</p>
    {item.closed ? <p className="mt-2 font-medium">Closed: {item.closed}</p>
      : left > 0 ? <p className="mt-2 text-neutral-600">Tick every step. Then Mr Tan can close it.</p>
      : canClose ? <div className="mt-2 flex flex-wrap items-center gap-2"><span className="font-medium">Close it as</span>
        {outcomes.map(o => <Button key={o} variant="outline" onClick={() => onClose(o)}>{o}</Button>)}</div>
      : <p className="mt-2 font-medium">All done. Waiting for Mr Tan to close it.</p>}
  </div>;
}
