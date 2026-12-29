import { useState, type Dispatch, type DragEvent, type SetStateAction } from "react";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Badge } from "./components/ui/badge";
import { Sections } from "./components/ui/sections";
import { Compare } from "./Compare";
import { caseOf, doneSteps, nextSteps, NextSteps } from "./NextSteps";
import { applyUndo, buildState, conflicts, match, parseCsv, problems, rowKey, worst, UNASSIGNED, type Ev, type Problem, type Result, type Rules } from "./logic";
import trucksCsv from "../test-data/trucks.csv?raw";
import fuelCsv from "../test-data/fuel_bill.csv?raw";
import recordsCsv from "../test-data/driver_records.csv?raw";
import jobsCsv from "../test-data/jobs.csv?raw";

const samples = [["trucks.csv", trucksCsv], ["fuel_bill.csv", fuelCsv], ["driver_records.csv", recordsCsv], ["jobs.csv", jobsCsv]];

type Props = { events: Ev[]; setEvents: Dispatch<SetStateAction<Ev[]>> };
type New = Ev extends infer E ? (E extends Ev ? Omit<E, "id" | "at" | "who"> : never) : never;
const roles = ["Director", "Mr Tan (manager)", "Mei (admin)", "Driver"];
const sections = ["Charges", "Settings", "Log"]; // for Mei and Mr Tan
const decisions = ["Charge accepted", "Typing mistake", "Lost card", "Misuse"];
const explains = ["Charge accepted", "Typing mistake"];
const monthName = (m: string) => m === "all" ? "All months" : new Date(`${m}-01T00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const when = (v: string) => new Date(v.replace(" ", "T")).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const total = (rows: Result[]) => rows.reduce((s, r) => s + +r.charge.RM, 0);
// Always two decimals, so 600.5 shows as RM 600.50.
const money = (n: number) => "RM " + n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rm = (rows: Result[]) => money(total(rows));
// A charge still needs explaining until Mr Tan clears it or the money is refunded. Lost card and Misuse end when he closes them.
const needsAnswer = (r: Result, decision = "") => r.reasons.length > 0 && !r.refunded && !explains.includes(decision);
// Money owed never goes down because of a refund that matches nothing.
const owed = (rows: Result[]) => rm(rows.filter(r => +r.charge.RM > 0));
const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; // randomUUID needs https
const remembered = (key: string, fallback: string) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* only a convenience */ } };
const numberRules = [["windowMin", "Minutes allowed between bill and record"], ["litreTol", "Litres difference allowed"], ["dupMin", "Minutes to treat as a double charge"], ["maxPrice", "Highest RM per litre (0 turns it off)"]] as const;
const flagRules = [["tank", "Check tank size"], ["odometer", "Check odometer"], ["job", "Check station against job"]] as const;
function ruleChanges(from: Rules, to: Rules) {
  const list = [
    ...numberRules.filter(([k]) => from[k] !== to[k]).map(([k, label]) => `${label.replace(" (0 turns it off)", "")}: ${from[k]} to ${to[k]}`),
    ...flagRules.filter(([k]) => from[k] !== to[k]).map(([k, label]) => `${label}: turned ${to[k] ? "on" : "off"}`),
  ];
  return list.length ? `Changed rules. ${list.join("; ")}.` : "Saved the rules with no changes.";
}
// Entries saved by the earlier version held the raw rule settings.
const readable = (text: string) => text.replace(/Rules: \{.*\}/, "Changed the matching rules");

export default function System({ events: saved, setEvents }: Props) {
  const events = applyUndo(saved);
  const [role, pickRole] = useState(() => { const r = remembered("fuel-role", ""); return roles.includes(r) ? r : "Mei (admin)"; });
  const [driverName, pickDriver] = useState(() => remembered("fuel-driver", "Ali"));
  const setRole = (r: string) => { pickRole(r); remember("fuel-role", r); setWriting(null); };
  const setDriver = (d: string) => { pickDriver(d); remember("fuel-driver", d); setWriting(null); };
  const [section, pickSection] = useState(() => { const s = remembered("fuel-section", ""); return sections.includes(s) ? s : sections[0]; });
  const setSection = (s: string) => { pickSection(s); remember("fuel-section", s); setRuleNote(""); };
  const [writing, setWriting] = useState<{ key: string; type: "ask" | "reply"; text: string; to: string } | null>(null);
  const [clearing, setClearing] = useState(false);
  // A message on screen. "undo" is the log entry its Undo button takes back.
  const [{ message, undo }, setNote] = useState({ message: "", undo: "" });
  const setMessage = (message: string, undo = "") => setNote({ message, undo });
  const [picked, setMonth] = useState("");
  const [ruleNote, setRuleNote] = useState("");
  const [show, setShow] = useState("All");
  const state = buildState(events);
  // Match across all data first, so a fill near midnight on the last day still finds its record.
  const all = match(state);
  const months = [...new Set(all.map(r => r.charge.DateTime.slice(0, 7)))].sort().reverse();
  const month = picked === "all" || months.includes(picked) ? picked : months[0] ?? "all";
  const results = month === "all" ? all : all.filter(r => r.charge.DateTime.startsWith(month));
  const isDriver = role === "Driver", isMei = role.startsWith("Mei"), isTan = role.startsWith("Mr Tan");
  const drivers = [...new Set(state.records.map(r => r.Driver))];
  const me = drivers.includes(driverName) ? driverName : drivers[0] ?? "Ali";
  const who = isDriver ? me : role;
  // The Director and the drivers have short pages, so only Mei and Mr Tan get sections.
  const office = isMei || isTan;
  const inSection = (s: string) => office && section === s;

  const add = (e: New) => {
    const id = newId();
    setEvents(all => [...all, { ...e, id, at: new Date().toISOString(), who } as Ev]);
    return id;
  };
  const toggle = (e: { id: string; undone?: boolean; text: string }) => add({ type: "toggle", target: e.id, text: `${e.undone ? "Redid" : "Undid"}: ${e.text}` });
  const last = (type: "decide" | "close", key: string) => events.filter(e => !e.undone && e.type === type && e.key === key).pop();
  const latest = (key: string) => {
    const e = last("decide", key);
    return e && "value" in e ? e.value : undefined;
  };
  // Questions and answers on a charge. A driver only gets questions sent to him and his own answers.
  const talk = (r: Result) => events.flatMap(e => {
    if (e.undone || (e.type !== "ask" && e.type !== "reply") || e.key !== r.key) return [];
    const person = e.type === "ask" ? e.to ?? r.driver : e.who;
    return isDriver && person !== me ? [] : [{ id: e.id, type: e.type, person, value: e.value }];
  });
  const stillOpen = (r: Result) => needsAnswer(r, latest(r.key)) && !caseOf(events, r.key)?.closed;
  const isProblem = (r: Result) => r.reasons.length > 0 && !r.refunded;
  const status = (r: Result) => {
    if (!r.reasons.length) return "OK";
    if (r.refunded) return "Refunded";
    const next = caseOf(events, r.key);
    if (next) return next.closed ? "Closed" : "In progress";
    return stillOpen(r) ? "Check" : "OK";
  };
  const open = results.filter(stillOpen);
  // Who Mei picked to answer for a charge that has no driver record.
  const askedTo = (key: string) => events.filter(e => !e.undone).reduce<string | undefined>((to, e) => e.type === "ask" && e.key === key ? e.to : to, undefined);
  const hasData = events.some(e => !e.undone && e.type === "upload");

  async function upload(files: FileList | File[] | null) {
    const notes: string[] = [];
    const known = buildState(events);
    const newMonths: string[] = []; // months of the charges added now
    for (const f of Array.from(files ?? [])) {
      try {
        if (f.size > 1_000_000) throw new Error("The file is over 1 MB. Check that it is the right file.");
        const { kind, rows } = parseCsv(await f.text());
        const clash = conflicts(kind, known[kind], rows);
        if (clash.length) throw new Error(clash.slice(0, 8).join("\n"));
        const seen = new Set(known[kind].map(r => rowKey(kind, r)));
        const fresh = rows.filter(r => !seen.has(rowKey(kind, r)) && !!seen.add(rowKey(kind, r)));
        known[kind].push(...fresh);
        if (kind === "fuel") newMonths.push(...fresh.map(r => r.DateTime.slice(0, 7)));
        if (fresh.length) add({ type: "upload", kind, rows: fresh, text: `Added ${fresh.length} rows from ${f.name}` });
        notes.push(`${f.name}: ${fresh.length} added, ${rows.length - fresh.length} already there.`);
      } catch (err) { notes.push(`${f.name}: nothing was added. Check the file and upload it again.\n${(err as Error).message}`); }
    }
    // A bill for another month would change nothing on screen, so show that month.
    const newest = newMonths.sort().pop();
    if (all.length && newest && month !== "all" && month !== newest && !newMonths.includes(month)) {
      setMonth(newest);
      notes.push(`Now showing ${monthName(newest)}.`);
    }
    setMessage(notes.join("\n"));
  }

  const noProblem = results.filter(r => !r.reasons.length).length;
  const count = (s: string) => results.filter(r => status(r) === s).length;
  const cleared = count("OK") - noProblem; // A charge Mr Tan has cleared counts as OK.

  function saveRules(rules: Rules) {
    const next = match({ ...state, rules });
    const flipped = next.filter((r, i) => !r.reasons.length !== !all[i].reasons.length).length;
    const changed = next.filter((r, i) => r.reasons.join() !== all[i].reasons.join()).length;
    setRuleNote(`Rules saved. Reasons changed on ${changed} charge(s); ${flipped} moved between OK and Check (all months).`);
    add({ type: "rules", rules, text: ruleChanges(state.rules, rules) });
  }

  function downloadClosing() {
    // Text that starts like a formula gets a quote mark. A negative number stays a number, so refunds add up.
    const cell = (v: string) => `"${(/^[=+\-@]/.test(v) && !/^-\d+(\.\d+)?$/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const lines = [["DateTime", "Card", "Truck", "Driver", "Station", "Litres", "RM", "Status", "Reasons", "Decision", "Next steps done", "Outcome"],
      ...results.map(r => {
        const next = caseOf(events, r.key);
        const c = r.charge;
        return [c.DateTime, c.Card, r.truck, r.driver, c.Station, c.Litres, (+c.RM).toFixed(2), status(r), r.reasons.join(" "), latest(r.key) ?? "", next ? doneSteps(next).join("; ") : "", next?.closed ?? ""];
      })].map(row => row.map(cell).join(","));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" }));
    link.download = `fuel-closing-${month}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // Drivers only ever receive their own charges, and unassigned ones Mei asked them about. Directors only see trucks.
  const isMine = (r: Result) => r.driver === me || (r.driver === UNASSIGNED && askedTo(r.key) === me);
  const visible = isDriver ? results.filter(isMine) : results;
  const grouped = (rows: Result[]) => [...new Set(rows.map(r => r.truck))]
    .map(t => ({ t, rows: rows.filter(r => r.truck === t) }))
    .sort((a, b) => total(b.rows) - total(a.rows));
  const byTruck = grouped(open);
  const repeats = grouped(all.filter(stillOpen)).filter(x => x.rows.length > 1);
  const mainProblem = (rows: Result[]) => { const p = worst(rows.flatMap(r => r.tags)); return p ? problems[p][0] : ""; };
  const myTruck = state.records.find(r => r.Driver === me)?.Truck;

  function submitFill(form: HTMLFormElement) {
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!f.time || !f.truck || !(+f.litres > 0) || !(+f.odometer > 0)) return setMessage("Fill in the truck, time, litres and odometer. Numbers must be above 0.");
    const row = { DateTime: f.time.replace("T", " "), Truck: f.truck, Driver: me, Odometer: f.odometer, Litres: f.litres };
    if (state.records.some(r => rowKey("records", r) === rowKey("records", row))) return setMessage("This fill is already recorded.");
    add({ type: "upload", kind: "records", rows: [row], text: `Submitted a fill for ${f.truck}: ${f.litres} L` });
    setMessage("Fill submitted.");
    form.reset();
  }
  const log = events.filter(e => !isDriver || e.who === me).slice().reverse();

  // Problems come first. A charge keeps its place after a decision, so the list does not jump.
  const listed = visible.filter(r => isDriver || show === "All" || status(r) === show)
    .sort((a, b) => Number(isProblem(b)) - Number(isProblem(a)));
  // Questions this driver has not answered yet, from any month.
  const waiting = isDriver ? all.filter(isMine).filter(r => stillOpen(r) && !latest(r.key) && talk(r).pop()?.type === "ask") : [];
  const start = (r: Result, type: "ask" | "reply") => {
    if (month !== "all") setMonth(r.charge.DateTime.slice(0, 7));
    setWriting({ key: r.key, type, text: "", to: r.driver === UNASSIGNED ? askedTo(r.key) ?? drivers[0] ?? "" : r.driver });
  };
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16); // local time, for the form

  const repeatProblems = !isDriver && repeats.length > 0 && <Card>
    <h2 className="font-semibold">Repeat problems</h2>
    <p className="text-sm text-neutral-600">Trucks with 2 or more charges still to explain, across all months.</p>
    {repeats.map(x => <div key={x.t} className="mt-2 border-t border-neutral-200 pt-2 text-sm">
      <p><b>{x.t}</b>: {x.rows.length} charges, {owed(x.rows)}</p>
      <ul className="list-disc pl-5">{(Object.keys(problems) as Problem[]).filter(p => x.rows.some(r => r.tags.includes(p))).map(p =>
        <li key={p}><span className="font-medium">{problems[p][0][0].toUpperCase() + problems[p][0].slice(1)}.</span> {problems[p][1]}</li>)}</ul>
    </div>)}
  </Card>;

  const demo = <>
    {!hasData && <Button variant={office ? "outline" : "default"} onClick={() => { setSection("Charges"); upload(samples.map(([name, text]) => new File([text], name))); }}>Load sample data</Button>}
    {saved.length > 0 && !clearing && <Button variant="outline" onClick={() => setClearing(true)}>Clear data</Button>}
    {clearing && <>
      <span>Delete all data and the log in this browser? This cannot be undone.</span>
      <Button onClick={() => { setEvents([]); setClearing(false); setMessage(""); setSection("Charges"); setWriting(null); }}>Yes, delete</Button>
      <Button variant="outline" onClick={() => setClearing(false)}>Keep</Button>
    </>}
  </>;
  const drop = { onDragOver: (e: DragEvent) => e.preventDefault(), onDrop: (e: DragEvent) => { e.preventDefault(); upload(e.dataTransfer.files); } };
  const filePicker = <input className="sr-only" type="file" accept=".csv" multiple onChange={e => { upload(e.target.files); e.target.value = ""; }} />;
  const loaded = [["trucks", state.trucks], ["charges", state.fuel], ["driver records", state.records], ["jobs", state.jobs]] as const;
  const missing = loaded.filter(([, rows]) => !rows.length).map(([name]) => name);
  // Always at the top for Mei and Mr Tan. Large while there is no data, one short row after that.
  const uploadBox = !hasData ? <Card>
    <h2 className="font-semibold">Add data</h2>
    <p className="mb-3 text-sm text-neutral-600">Choose the CSV files for trucks, fuel bill, driver records and jobs. You can select all four together.</p>
    <label {...drop} className="flex cursor-pointer justify-center rounded-lg border-2 border-dashed border-neutral-400 p-3 hover:bg-neutral-100 focus-within:ring-2">
      <span className="rounded-md bg-neutral-900 px-5 py-3 font-medium text-white">Upload CSV files</span>{filePicker}
    </label>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-neutral-600">Demo:</span>{demo}</div>
  </Card> : <div {...drop}>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label className="cursor-pointer rounded-md bg-neutral-900 px-4 py-2 font-medium text-white hover:bg-neutral-700 focus-within:ring-2 focus-within:ring-offset-2">Upload CSV files{filePicker}</label>
      {demo}
    </div>
    <p className="mt-1 text-sm text-neutral-600">Loaded: {loaded.filter(([, rows]) => rows.length).map(([name, rows]) => `${rows.length} ${name}`).join(", ")}.
      {missing.length > 0 && <b className="text-amber-800"> Still missing: {missing.join(", ")}.</b>}</p>
  </div>;
  // Two totals share a row on a phone for Mei and Mr Tan, so the sections are on the first screen.
  const big = `font-semibold ${office ? "text-xl sm:text-3xl" : "text-3xl"}`;
  const undoable = events.find(e => e.id === undo && !e.undone);

  return (
    <div className={`space-y-4 ${message ? "pb-40" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">View as</span>
        {roles.map(r => <Button key={r} variant={r === role ? "default" : "outline"} onClick={() => { setRole(r); setMessage(""); }}>{r}</Button>)}
        {isDriver && <select aria-label="Driver" className="rounded-md border px-2" value={me} onChange={e => setDriver(e.target.value)}>
          {(drivers.length ? drivers : ["Ali"]).map(d => <option key={d}>{d}</option>)}
        </select>}
      </div>

      {office ? uploadBox : <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-neutral-600">Demo:</span>{demo}</div>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-medium">Month{" "}
          <select className="rounded-md border px-2 py-1" value={month} onChange={e => setMonth(e.target.value)}>
            {months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}
            <option value="all">All months</option>
          </select>
        </label>
        {!isDriver && results.length > 0 && <Button variant="outline" onClick={downloadClosing}>Download closing report (CSV)</Button>}
      </div>

      {waiting.length > 0 && <Card className="border-amber-500!">
        <h2 className="font-semibold">Mei has a question for you</h2>
        {waiting.map(r => <div key={r.key} className="mt-2 text-sm">
          <p className="text-neutral-600">{when(r.charge.DateTime)}, {r.charge.Station}, {money(+r.charge.RM)}</p>
          <p className="mb-2 break-words font-medium">{talk(r).pop()?.value}</p>
          <Button onClick={() => start(r, "reply")}>Reply to Mei</Button>
        </div>)}
      </Card>}

      {isDriver && <Card>
        <h2 className="mb-2 font-semibold">Submit a fill</h2>
        <form noValidate className="grid gap-2 text-sm sm:grid-cols-4" onSubmit={e => { e.preventDefault(); submitFill(e.currentTarget); }}>
          <label>Truck<select key={myTruck} name="truck" defaultValue={myTruck} className="mt-1 block w-full rounded-md border px-2 py-2 text-base">
            {state.trucks.map(t => <option key={t.Truck}>{t.Truck}</option>)}</select></label>
          {[["time", "Date and time", "datetime-local"], ["litres", "Litres", "number"], ["odometer", "Odometer (km)", "number"]].map(([n, label, type]) =>
            <label key={n}>{label}<input name={n} type={type} defaultValue={n === "time" ? now : undefined}
              inputMode={n === "litres" ? "decimal" : n === "odometer" ? "numeric" : undefined} className="mt-1 block w-full rounded-md border px-2 py-2 text-base" /></label>)}
          <button type="submit" className="rounded-md bg-neutral-900 px-3 py-2 font-medium text-white sm:col-span-4">Submit fill</button>
        </form>
        {!state.trucks.length && <p className="mt-2 text-sm">No trucks yet. Ask Mei to add the truck file.</p>}
        {message && <p role="status" className="mt-2 whitespace-pre-line text-sm">{message}</p>}
      </Card>}

      {!isDriver && <div className={`grid gap-3 ${role === "Director" ? "sm:grid-cols-3" : "grid-cols-2 lg:grid-cols-4"}`}>
        <Card><p className="text-sm">Total money checked</p><p className={big}>{rm(results)}</p></Card>
        <Card><p className="text-sm">Still not explained</p><p className={`${big} text-amber-700`}>{owed(open)}</p></Card>
        {role !== "Director" && <Card className="col-span-2 sm:col-span-1"><p className="text-sm">Charges</p>
          <p className="text-2xl font-semibold whitespace-nowrap"><span className="text-green-700">{count("OK")} OK</span> · <span className="text-amber-700">{count("Check")} Check</span></p>
          {cleared > 0 && <p className="text-sm">OK includes {cleared} cleared by Mr Tan</p>}
          {["In progress", "Closed", "Refunded"].filter(s => count(s) > 0).map(s => <p key={s} className="text-sm">{count(s)} {s.toLowerCase()}</p>)}
        </Card>}
        <Card className={office ? "col-span-2 sm:col-span-1" : ""}><p className="text-sm">Trucks to look at</p>
          {byTruck.map(x => <p key={x.t} className={office ? "text-sm sm:text-base" : ""}><b>{x.t}: {owed(x.rows)}</b>, {mainProblem(x.rows)}</p>)}
          {!byTruck.length && <p>{results.length ? "None" : "No data yet"}</p>}
        </Card>
      </div>}

      {role === "Director" && repeatProblems}

      {office && <Sections label="System sections" names={sections} current={section} onPick={setSection} />}

      {(isDriver || inSection("Charges")) && <>
        {!isDriver && results.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Filter charges">
          {["All", "Check", "In progress", "OK", "Closed", "Refunded"].map(f => ({ f, n: f === "All" ? results.length : count(f) })).filter(x => x.n > 0 || ["Check", "OK", show].includes(x.f)).map(({ f, n }) =>
            <Button key={f} className="rounded-full!" variant={f === show ? "default" : "outline"} aria-pressed={f === show} onClick={() => setShow(f)}>{f} {n}</Button>)}
        </div>}
        {!listed.length && <Card>{all.length ? "No charges for this view." : "No charges to show. Load the sample data above, or upload the CSV files as Mei."}</Card>}
        {listed.map(r => {
          const decision = latest(r.key), chat = talk(r);
          const c = r.charge;
          const unassigned = r.driver === UNASSIGNED, refund = +c.RM < 0;
          const send = () => {
            const value = writing?.text.trim();
            if (!writing || !value) return;
            add(writing.type === "ask"
              ? { type: "ask", key: r.key, value, to: writing.to, text: `Asked ${writing.to} on charge ${c.No}: ${value}` }
              : { type: "reply", key: r.key, value, text: `Driver replied on charge ${c.No}: ${value}` });
            setWriting(null);
          };
          const next = caseOf(events, r.key), state = status(r);
          const following = next && (state === "In progress" || state === "Closed");
          const decide = (value: string) => {
            const text = `Decided charge ${c.No}: ${value}`;
            setMessage(value in nextSteps ? `${text}. It is now In progress, with next steps on the card.` : text, add({ type: "decide", key: r.key, value, text }));
          };
          const close = (value: string) => {
            const text = `Closed charge ${c.No}: ${value}`;
            setMessage(text, add({ type: "close", key: r.key, value, text }));
          };
          // Ticking the same step again reuses its log entry, so a step is never counted twice.
          const tick = (name: string, entry?: Ev) => { entry ? toggle(entry) : add({ type: "step", key: r.key, value: name, text: `Done on charge ${c.No}: ${name}` }); };
          // Mr Tan can take back his last action on the card: the closing first, then the decision.
          const mine = isTan ? (following && last("close", r.key)) || last("decide", r.key) : undefined;
          // A driver must not learn that a charge is seen as misuse, so both cases look the same to the driver.
          const badge = isDriver && following ? (next.closed ? "Closed" : "Under review") : state;
          return <Card key={r.key}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={state === "Check" || state === "In progress" ? "check" : state === "OK" ? "ok" : "plain"}>{badge}</Badge>
                <b>{r.truck} · {r.driver}</b>
                <span className="text-sm text-neutral-600">Charge {c.No}</span>
                {refund && <Badge>Refund</Badge>}
                {decision && !(isDriver && next) && <Badge>Decided: {decision}</Badge>}
              </div>
              <span className="whitespace-nowrap text-lg font-semibold">{money(+c.RM)}</span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {[["Date and time", when(c.DateTime)], ["Station", c.Station], ["Litres", `${(+c.Litres).toLocaleString("en-MY")} L`]].map(([label, value]) =>
                <div key={label}><dt className="text-neutral-500">{label}</dt><dd className="font-medium">{value}</dd></div>)}
            </dl>
            <ul className={`mt-3 text-sm ${stillOpen(r) ? "text-amber-800" : "text-neutral-600"}`}>{(r.reasons.length ? r.reasons : [refund ? "Refund matches an earlier charge." : "Bill matches the driver record."]).map(x => <li key={x}>{x}</li>)}</ul>
            {/* Closed at first, so the list stays short. The reasons above already say what is wrong. */}
            {!refund && <details className="mt-1 text-sm"><summary className="cursor-pointer py-1 font-medium underline">Compare with driver record</summary>
              <Compare r={r} when={when} viewer={isDriver ? me : undefined} /></details>}
            {chat.map(m => <p key={m.id} className="mt-2 break-words text-sm">{m.type === "ask" ? `Mei asked ${m.person}` : m.person}: {m.value}</p>)}
            {r.refunded && r.reasons.length > 0 && <p className="mt-2 text-sm">A refund on the bill covers this charge.</p>}
            {stillOpen(r) && !decision && <div className="mt-2 flex flex-wrap gap-2">
              {isMei && (!unassigned || drivers.length > 0) && <Button variant="outline" onClick={() => start(r, "ask")}>Ask driver</Button>}
              {isDriver && chat.some(m => m.type === "ask") && <Button onClick={() => start(r, "reply")}>Reply</Button>}
              {isTan && decisions.map(d => <Button key={d} variant="outline" onClick={() => decide(d)}>{d}</Button>)}
            </div>}
            {following && !isDriver && <NextSteps item={next} canClose={isTan} onTick={tick} onClose={close} />}
            {mine && <Button variant="outline" className="mt-2" onClick={() => { toggle(mine); setMessage(""); }}>{mine.type === "close" ? "Undo closing" : "Undo decision"}</Button>}
            {writing?.key === r.key && (writing.type === "ask" ? isMei : isDriver) && <form className="mt-2 space-y-2 text-sm" onSubmit={e => { e.preventDefault(); send(); }}>
              {writing.type === "ask" && unassigned && <label className="block">No driver record. Ask{" "}
                <select className="rounded-md border px-2 py-1" value={writing.to} onChange={e => setWriting({ ...writing, to: e.target.value })}>{drivers.map(d => <option key={d}>{d}</option>)}</select></label>}
              <label className="block">{writing.type === "ask" ? "Question for the driver" : "Your answer"}
                <textarea autoFocus rows={2} className="mt-1 block w-full rounded-md border px-2 py-1 text-base" value={writing.text} onChange={e => setWriting({ ...writing, text: e.target.value })} /></label>
              <div className="flex gap-2">
                <button type="submit" disabled={!writing.text.trim()} className="rounded-md bg-neutral-900 px-3 py-2 font-medium text-white disabled:opacity-50">Send</button>
                <Button variant="outline" onClick={() => setWriting(null)}>Cancel</Button>
              </div>
            </form>}
          </Card>;
        })}
      </>}

      {inSection("Charges") && repeatProblems}

      {/* Hidden, not removed, so rule changes that are not saved yet are kept when he looks at another section. */}
      {office && <div hidden={section !== "Settings"}><RuleForm key={JSON.stringify(state.rules)} rules={state.rules} editable={isTan}
        save={saveRules} note={ruleNote} /></div>}

      {(isDriver || inSection("Log")) && <Card>
        <h2 className="mb-2 font-semibold">Log</h2>
        {!log.length && <p className="text-sm">Nothing yet. Every action appears here.</p>}
        {log.map(e => <div key={e.id} className="flex items-center justify-between gap-2 border-t py-1 text-sm">
          <span className={`min-w-0 break-words ${e.undone ? "line-through opacity-50" : ""}`}>{when(e.at)}, {e.who}. {readable(e.text)}</span>
          {e.type !== "toggle" && (isTan || e.who === who) && <Button variant="outline" onClick={() => toggle(e)}>{e.undone ? "Redo" : "Undo"}</Button>}
        </div>)}
      </Card>}

      {/* Stays on screen wherever Mei or Mr Tan is on the page, so a rejected file is not missed. */}
      {!isDriver && message && <div role="status" className="fixed inset-x-4 bottom-4 mx-auto flex max-w-xl items-start justify-between gap-3 rounded-lg bg-neutral-900 p-3 text-sm text-white shadow-lg">
        <span className="max-h-60 min-w-0 overflow-y-auto whitespace-pre-line break-words">{message}</span>
        <span className="flex shrink-0 gap-3">
          {undoable && <button type="button" className="font-semibold underline" onClick={() => { toggle(undoable); setMessage(""); }}>Undo</button>}
          <button type="button" className="underline" onClick={() => setMessage("")}>Close</button>
        </span>
      </div>}
    </div>
  );
}

function RuleForm({ rules, editable, save, note }: { rules: Rules; editable: boolean; save: (r: Rules) => void; note: string }) {
  // Numbers are kept as typed, so that a decimal such as 4.50 can be entered.
  const [d, setD] = useState(() => ({ ...rules, ...Object.fromEntries(numberRules.map(([k]) => [k, String(rules[k])])) }) as unknown as Record<string, string | boolean>);
  const next = { ...d, ...Object.fromEntries(numberRules.map(([k]) => [k, Math.max(0, Number(d[k]) || 0)])) } as unknown as Rules;
  const changed = numberRules.some(([k]) => next[k] !== rules[k]) || flagRules.some(([k]) => next[k] !== rules[k]);
  const blank = numberRules.some(([k]) => d[k] === "");
  return <Card>
    <h2 className="mb-2 font-semibold">Matching rules</h2>
    <fieldset disabled={!editable} className="grid gap-2 text-sm sm:grid-cols-4">
      {numberRules.map(([k, label]) => <label key={k} className="flex flex-col justify-between">{label}
        <input type="number" min={0} step={k === "maxPrice" ? 0.01 : 1} className="mt-1 block w-full rounded-md border px-2 py-1" value={String(d[k])} onChange={e => setD({ ...d, [k]: e.target.value })} /></label>)}
      {flagRules.map(([k, label]) => <label key={k} className="flex gap-2"><input type="checkbox" checked={Boolean(d[k])} onChange={e => setD({ ...d, [k]: e.target.checked })} />{label}</label>)}
    </fieldset>
    {editable ? <Button className="mt-3" disabled={blank} onClick={() => save(next)}>Save rules</Button> : <p className="mt-2 text-sm">Only Mr Tan can change these.</p>}
    {editable && changed && <p className="mt-2 text-sm text-amber-700">Not saved yet.</p>}
    {note && <p role="status" className="mt-2 text-sm">{note}</p>}
  </Card>;
}
