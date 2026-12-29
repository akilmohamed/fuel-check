// Second-level navigation inside a tab. Underlined, so it does not look like the main tabs.
export const Sections = ({ label, names, current, onPick }: { label: string; names: readonly string[]; current: string; onPick: (name: string) => void }) =>
  <nav aria-label={label} className="flex flex-wrap gap-x-4 border-b border-neutral-300">
    {names.map(n => <button key={n} type="button" aria-pressed={n === current} onClick={() => onPick(n)}
      className={`-mb-px border-b-2 py-2 text-sm font-medium focus-visible:ring-2 ${n === current ? "border-neutral-900" : "border-transparent text-neutral-600 hover:text-neutral-900"}`}>{n}</button>)}
  </nav>;
