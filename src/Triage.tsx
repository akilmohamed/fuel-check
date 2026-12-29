import { useEffect, useState } from "react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { Sections } from "./components/ui/sections";
import { EmailView } from "./EmailView";
import { canBeJunk, cover, emails, emailsOf, items, levelNote, levelOf, levels, onLeave, ownerRules, rules, staff, type Item, type Level } from "./emails";

type Ev = { id: string; at: string; type: "close" | "owner" | "junk" | "restore" | "toggle"; target: string; value: string; text: string };
type Sim = { step: number; leave: boolean; replied: boolean };
type Filter = "All" | Level | "Done";
type Live = Item & { level: Level; closed?: string };

const NOW = 14 * 60; // The brief says it is 2 pm on Monday, 4 January 2027.
const views = ["18 emails", "Who decides", "No reply or leave", "Junk and undo", "25 staff and Gmail"];
const firstSim: Sim = { step: 0, leave: false, replied: false };
const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

// State that is still there after a refresh. Broken saved data is ignored.
function useSaved<T>(key: string, start: T, valid: (v: unknown) => boolean) {
  const [value, setValue] = useState<T>(() => {
    try { const v: unknown = JSON.parse(localStorage.getItem(key) ?? "null"); return valid(v) ? v as T : start; } catch { return start; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is full or blocked */ } }, [key, value]);
  return [value, setValue] as const;
}
const isLog = (v: unknown) => Array.isArray(v) && v.every(e => e && ["id", "at", "type", "target", "text"].every(k => typeof e[k] === "string"));
const isSim = (v: unknown) => !!v && typeof v === "object" && "step" in v && typeof v.step === "number" && v.step >= 0 && v.step <= 3;

const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
const waited = (item: Item) => { const [h, m] = emailsOf(item)[0].time.split(":").map(Number); return NOW - h * 60 - m; };
const span = (mins: number) => mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
const count = (list: Item[]) => list.reduce((n, i) => n + i.emails.length, 0);
const label = (item: Item) => `email${item.emails.length > 1 ? "s" : ""} ${item.emails.join(" and ")}`;

// Undo and redo are log entries too, as in Tab 1. An odd number of them means "undone".
function undone(log: Ev[]) {
  const off = new Set<string>();
  for (const e of log) if (e.type === "toggle") off.has(e.target) ? off.delete(e.target) : off.add(e.target);
  return off;
}

// The current state is always worked out from the log.
function current(log: Ev[]): Live[] {
  const off = undone(log);
  return items.map(item => {
    const now: Live = { ...item, level: levelOf(item) };
    for (const e of log) {
      if (e.target !== item.id || e.type === "toggle" || off.has(e.id)) continue;
      if (e.type === "close") now.closed = e.value;
      if (e.type === "owner") now.owner = e.value;
      if (e.type === "junk") Object.assign(now, { level: "Junk", next: "Held for 30 days, then a person confirms the delete.", why: "A person moved it to junk." });
      if (e.type === "restore") Object.assign(now, levelOf(item) === "Junk"
        ? { level: "Later", next: "Read it this week. This sender will not go to junk again.", why: "A person said it is not junk." }
        : { level: levelOf(item), next: item.next, why: item.why });
    }
    return now;
  });
}

export default function Triage() {
  const [log, setLog] = useSaved<Ev[]>("triage-log", [], isLog);
  const [sim, setSim] = useSaved<Sim>("triage-sim", firstSim, isSim);
  const [view, setView] = useSaved("triage-view", views[0], v => views.includes(v as string));
  const [filter, setFilter] = useState<Filter>("All");
  const [note, setNote] = useState<{ text: string; undo?: Ev } | null>(null);
  const [resetting, setResetting] = useState(false);
  const [opened, setOpened] = useState<string[]>([]); // cards that show the original email

  const all = current(log);
  const off = undone(log);
  const urgent = all.filter(i => i.level === "Urgent" && !i.closed);
  const late = urgent.filter(i => waited(i) > 60);
  const longest = [...urgent].sort((a, b) => waited(b) - waited(a))[0];
  const j201 = urgent.find(i => i.coverFor), bank = urgent.find(i => i.id === "bank");

  function add(type: Ev["type"], target: string, value: string, text: string) {
    const e = { id: newId(), at: new Date().toISOString(), type, target, value, text };
    setLog(old => [...old, e]);
    setNote({ text, undo: type === "toggle" ? undefined : e });
  }
  const toggle = (e: Ev) => add("toggle", e.id, "", `${off.has(e.id) ? "Redid" : "Undid"}: ${e.text}`);
  const close = (i: Live, value: string, text: string) => add("close", i.id, value, text);
  const restore = (i: Live) => add("restore", i.id, "", `Moved ${label(i)} back to the inbox. This sender is now remembered as safe.`);
  const toJunk = (i: Live) => add("junk", i.id, "", `Moved ${label(i)} to junk. It is held for 30 days.`);
  function changeOwner(i: Live, name: string) {
    if (name === onLeave) return setNote({ text: `Not changed. ${onLeave} is on leave today. ${cover} covers for him.` });
    if (name !== i.owner) add("owner", i.id, name, `Changed the owner of ${label(i)} from ${i.owner} to ${name}.`);
  }

  // Counts are emails, not cards, so that they add up to 18.
  const inFilter = (f: Filter) => all.filter(i => f === "All" || (f === "Done" ? !!i.closed : i.level === f && !i.closed));
  const shown = inFilter(filter).sort((a, b) => Number(!!a.closed) - Number(!!b.closed) || levels.indexOf(a.level) - levels.indexOf(b.level) || waited(b) - waited(a));

  const card = (i: Live) => <Card key={i.id}>
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone={i.closed ? "ok" : i.level === "Urgent" ? "urgent" : i.level === "Today" ? "check" : "plain"}>{i.closed ?? `${i.level}: ${levelNote[i.level]}`}</Badge>
      {i.personal && <Badge>Personal inbox</Badge>}
      {!i.closed && i.level === "Urgent" && <span className="text-sm font-medium text-red-700 sm:ml-auto">Waiting {span(waited(i))}</span>}
    </div>
    <h3 className="mt-2 text-lg font-semibold leading-snug">{i.title}</h3>
    <dl className="mt-2 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2 text-sm [&_dt]:text-neutral-500">
      <dt>Owner</dt><dd className="font-medium">{i.owner} {i.coverFor && <Badge tone="check">{i.coverFor} is on leave</Badge>}</dd>
      <dt>Next step</dt><dd className="font-medium">{i.next}</dd>
      <dt>Why</dt><dd className="text-neutral-700">{i.why} <span className="text-neutral-500">(Rule {i.rule})</span></dd>
    </dl>
    <button type="button" aria-expanded={opened.includes(i.id)} className="mt-1 rounded py-2 text-sm font-medium underline focus-visible:ring-2"
      onClick={() => setOpened(old => old.includes(i.id) ? old.filter(id => id !== i.id) : [...old, i.id])}>{opened.includes(i.id) ? "Hide" : "Show"} {label(i)}</button>
    {opened.includes(i.id) && <div className="mb-3 mt-1 space-y-4">{emailsOf(i).map(e => <EmailView key={e.no} email={e} time={clock(e.time)} />)}</div>}
    {opened.includes(i.id) && i.personal && <p className="text-sm text-neutral-500">Sorted only inside the person’s own Gmail, by filters they turn on themselves. The system and the manager cannot read it.</p>}
    {!i.closed && <div className="mt-1 flex flex-wrap items-center gap-2">
      {i.level === "Junk" ? <Button onClick={() => restore(i)}>Not junk</Button> : <>
        {i.id === "bank" ? <>
          <Button onClick={() => close(i, "Fake, blocked", `${i.owner} called the supplier. Email 15 is fake. Sender blocked and nothing was paid.`)}>Supplier called: fake, block sender</Button>
          <Button variant="outline" onClick={() => close(i, "Real, checked", `${i.owner} called the supplier. The bank change in email 15 is real.`)}>Supplier called: real</Button>
        </> : i.level !== "No action" && <Button onClick={() => i.level === "Later" ? close(i, "Done", `${i.owner} finished ${label(i)}.`) : close(i, "Answered", `${i.owner} answered ${label(i)}.`)}>{i.level === "Later" ? "Mark as done" : "Mark as answered"}</Button>}
        {canBeJunk(i) && <Button variant="outline" onClick={() => toJunk(i)}>Move to junk</Button>}
        {!i.personal && <label className="text-sm">Change owner{" "}
          <select className="rounded-md border px-2 py-2" value={i.owner} onChange={e => changeOwner(i, e.target.value)}>{staff.map(s => <option key={s}>{s}</option>)}</select></label>}
      </>}
    </div>}
  </Card>;

  return <div className="space-y-4 pb-24">
    <h2 className="font-semibold">What the manager sees in 10 seconds</h2>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Card><p className="text-sm">Urgent cases open</p><p className="text-3xl font-semibold">{urgent.length} <span className="whitespace-nowrap text-base font-normal">({count(urgent)} {count(urgent) === 1 ? "email" : "emails"})</span></p>
        <p className={`text-sm font-medium ${late.length ? "text-red-700" : "text-green-700"}`}>{late.length ? `${late.length} ${late.length === 1 ? "case" : "cases"} past 1 hour` : "None past 1 hour"}</p></Card>
      <Card><p className="text-sm">Emails with one owner</p><p className="text-3xl font-semibold">{count(all.filter(i => i.owner))} of {emails.length}</p>
        <p className="text-sm">Nothing is left without an owner</p></Card>
      <Card className="col-span-2 sm:col-span-1"><p className="text-sm">Needs you, Mr Tan</p>
        {j201 && <p className="text-sm"><b>J201:</b> {j201.coverFor} is on leave. {j201.owner} covers.</p>}
        {bank && <p className="text-sm"><b>Payment on hold:</b> possible fake bank change.</p>}
        {!j201 && !bank && <p className="font-semibold text-green-700">Nothing now</p>}</Card>
    </div>
    <p className="text-sm">{longest ? <><b>Longest wait:</b> {longest.title}, since {clock(emailsOf(longest)[0].time)}, {span(waited(longest))}. Owner: {longest.owner}.</> : <b>No urgent email is waiting.</b>}</p>

    <Sections label="Email Triage sections" names={views} current={view} onPick={setView} />

    {view === "18 emails" && <>
      <p className="text-sm">Counts are emails. Emails about one case share a card.</p>
      <p className="text-sm"><b>In the real system, a case closes by itself when our staff reply.</b> “Mark as answered” is for this demo, or for an answer by phone.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter emails">
        {(["All", ...levels, "Done"] as Filter[]).map(f => <Button key={f} className="rounded-full!" variant={f === filter ? "default" : "outline"} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f} {count(inFilter(f))}</Button>)}
      </div>
      {!shown.length && <Card>No emails here.</Card>}
      {shown.map(card)}
      <p className="text-sm text-neutral-600">Hafiz (Operation team lead and duty person), Farah (Marketing duty person), Dan (salesperson) and Lina (finance manager) are invented names. Finance and All staff are treated as shared addresses. Text from personal inboxes is visible here only because it is sample data.</p>
    </>}

    {view === "Who decides" && <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card><h2 className="mb-2 font-semibold">Runs by itself</h2><List of={["Reads only the shared addresses", "Finds the job number and links emails about the same job", "Sets the level and the owner", "Checks who is on leave", "Sends reminders", "Closes the case when our staff reply", "Files emails that need no action", "Holds junk", "Compares the sender’s address with our contact list"]} /></Card>
        <Card><h2 className="mb-2 font-semibold">A person decides</h2><List of={["Prices", "Promises to customers", "Sailing changes", "Payments and bank changes", "Releasing or deleting junk", "Changing these rules"]} /></Card>
      </div>
      <Card><h2 className="mb-2 font-semibold">How urgent is it?</h2>
        <p className="mb-2 text-sm">Checked from top to bottom. The first rule that fits wins.</p>
        <ol className="space-y-2 text-sm">{rules.map((r, n) => <li key={r.when}>{n + 1}. <b>{r.level}.</b> {r.when} <span className="text-neutral-500">Emails: {items.filter(i => i.rule === n + 1).flatMap(i => i.emails).sort((a, b) => a - b).join(", ")}</span></li>)}</ol></Card>
      <Card><h2 className="mb-2 font-semibold">Who owns it?</h2><List of={ownerRules} /></Card>
    </>}

    {view === "No reply or leave" && <NoReply sim={sim} setSim={setSim} />}

    {view === "Junk and undo" && <>
      <Card><h2 className="mb-2 font-semibold">How junk is removed safely</h2>
        <List of={["Junk gets a label and nobody gets an alert. It is not deleted.", "It is held for 30 days. One person checks a short list every day.", "We do not use Gmail Trash, because Trash deletes by itself after 30 days.", "The system never sends these to junk: known contacts, job numbers, invoices, or anything about payment.", "“Not junk” puts the email back and remembers the sender."]} /></Card>
      <h2 className="font-semibold">In junk now</h2>
      {all.some(i => i.level === "Junk") ? all.filter(i => i.level === "Junk").map(card) : <Card>Junk is empty.</Card>}
      <Card><h2 className="mb-2 font-semibold">Log</h2>
        {!log.length && <p className="text-sm">No actions yet. Every action you take appears here and can be undone.</p>}
        {[...log].reverse().map(e => <div key={e.id} className="flex items-center justify-between gap-2 border-t py-1 text-sm">
          <span className={`min-w-0 break-words ${off.has(e.id) ? "line-through opacity-50" : ""}`}>{new Date(e.at).toLocaleString("en-GB")}. {e.text}</span>
          {e.type !== "toggle" && <Button variant="outline" onClick={() => toggle(e)}>{off.has(e.id) ? "Redo" : "Undo"}</Button>}
        </div>)}
      </Card>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {!resetting ? <Button variant="outline" onClick={() => setResetting(true)}>Reset demo</Button> : <>
          <span>Delete all Email Triage actions and the log? This cannot be undone.</span>
          <Button onClick={() => { setLog([]); setSim(firstSim); setFilter("All"); setResetting(false); setNote({ text: "The Email Triage demo is back to the start." }); }}>Yes, reset</Button>
          <Button variant="outline" onClick={() => setResetting(false)}>Keep</Button></>}
      </div>
    </>}

    {view === "25 staff and Gmail" && <>
      <Card><h2 className="mb-2 font-semibold">What changes for the 25 staff</h2>
        <List of={["Today, everyone gets every email. In this design, group copies stop coming to your inbox. You get a Google Chat alert only for the emails you own.", "You reply to all in Google Groups, so the group stays copied. You do not press anything else.", "Every person has a named cover for leave.", "Every email stays in the group, so anyone can still look it up."]} /></Card>
      <Card><div className="mb-2 flex flex-wrap items-center gap-2"><h2 className="font-semibold">How it connects to Gmail</h2><Badge>Planned</Badge></div>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li><b>Copy.</b> One staff member joins every shared address, so their Gmail gets a copy of each email.</li>
          <li><b>Label.</b> A Gmail filter labels those copies. The script reads only that label.</li>
          <li><b>Sort.</b> Every 5 minutes, Google Apps Script applies the rules from a Google Sheet, checks leave in Google Calendar, and writes the level, owner and next step in the Sheet.</li>
          <li><b>Alert.</b> Google Chat tells the owner.</li>
          <li><b>Close.</b> When our staff reply with the group copied, the script closes the case and stops the reminders.</li>
        </ol>
        <p className="mt-2 text-sm text-neutral-600">We ask the main admin only if scripts or Chat alerts are blocked. If the script stops, emails still arrive in the group.</p></Card>
      <Card><h2 className="mb-2 font-semibold">How this stops emails being missed again</h2>
        <List of={["Every hour, a check finds any email with no owner.", "Every week, we review wrongly sorted emails and improve the rules."]} /></Card>
      <Card><h2 className="mb-2 font-semibold">Private emails stay private</h2>
        <p className="text-sm">Emails 8, 13 and 14 went to people, not to a shared address, so the system does not read them. The script runs in one person’s Gmail, with their approval, and cannot open anyone else’s inbox.</p></Card>
    </>}

    <p className="text-sm text-neutral-600">The time here is Monday, 4 January 2027, 2 pm. This is a design: the results are prepared to show the rules, not read from Gmail. The sample does not say who has replied, so every case starts as not answered.</p>

    {note && <div role="status" className="fixed inset-x-4 bottom-4 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-lg bg-neutral-900 p-3 text-sm text-white shadow-lg">
      <span className="min-w-0 break-words">{note.text}</span>
      <span className="flex shrink-0 gap-3">
        {note.undo && <button type="button" className="font-semibold underline" onClick={() => note.undo && toggle(note.undo)}>Undo</button>}
        <button type="button" className="underline" onClick={() => setNote(null)}>Close</button>
      </span>
    </div>}
  </div>;
}

const List = ({ of }: { of: string[] }) => <ul className="list-disc space-y-1 pl-5 text-sm">{of.map(x => <li key={x}>{x}</li>)}</ul>;

// One new urgent email, to show what happens when nobody answers. It is not one of the 18.
function NoReply({ sim, setSim }: { sim: Sim; setSim: (s: Sim) => void }) {
  const steps = sim.leave ? [
    ["0 min", `Aina is on leave, so ${cover} is the owner. He gets a Google Chat message.`],
    ["30 min", `No reply. ${cover} gets a reminder.`],
    ["45 min", `Still no reply. ${cover} is already the cover, so Mr Tan is told early.`],
    ["60 min", "Mr Tan must answer it or choose a new owner now."],
  ] : [
    ["0 min", "Aina is the owner. She gets a Google Chat message."],
    ["30 min", "No reply. Aina gets a reminder."],
    ["45 min", `Still no reply. ${cover}, her cover, becomes the owner.`],
    ["60 min", "Mr Tan is told. He must answer it or choose a new owner now."],
  ];
  const last = sim.step === steps.length - 1;
  const owner = sim.leave || sim.step >= 2 ? cover : "Aina";
  return <>
    <Card><h2 className="font-semibold">Try it: one new urgent email arrives</h2>
      <p className="mb-3 text-sm text-neutral-600">A customer asks where their cargo is. This is an extra example, not one of the 18.</p>
      <ol className="space-y-2 text-sm">{steps.slice(0, sim.step + 1).map(([time, text], n) => <li key={time} className={`rounded-md p-2 ${n === 3 ? "bg-red-100 text-red-800" : n > 0 ? "bg-amber-100 text-amber-900" : "bg-neutral-100"}`}><b>{time}.</b> {text}</li>)}
        {sim.replied && <li className="rounded-md bg-green-100 p-2 text-green-800"><b>{last ? "Mr Tan" : owner} replied.</b> The system sees the reply, closes the case and stops the reminders.</li>}</ol>
      <div className="mt-3 flex flex-wrap gap-2">
        {!sim.replied && !last && <Button onClick={() => setSim({ ...sim, step: sim.step + 1 })}>Nobody replies: next step</Button>}
        {!sim.replied && <Button variant="outline" onClick={() => setSim({ ...sim, replied: true })}>{last ? "Mr Tan" : owner} replies</Button>}
        {!sim.leave && sim.step === 0 && !sim.replied && <Button variant="outline" onClick={() => setSim({ ...sim, leave: true })}>Aina is on leave</Button>}
        {(sim.step > 0 || sim.leave || sim.replied) && <Button variant="outline" onClick={() => setSim(firstSim)}>Start again</Button>}
      </div></Card>
    <Card><h2 className="mb-2 font-semibold">The rules behind it</h2>
      <List of={["Leave comes from Google Calendar. Each person has a named cover.", "An email for someone on leave goes to the cover from the first minute. Today that is J201: Ben to Hafiz.", "Emails marked Today get a reminder at 4 pm. Mr Tan sees what is still open at 5:30 pm.", "Outside office hours, urgent emails go to the person on duty."]} /></Card>
  </>;
}
