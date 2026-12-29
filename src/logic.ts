export type Kind = "trucks" | "fuel" | "records" | "jobs";
export type Row = Record<string, string>;
export type Rules = { windowMin: number; litreTol: number; dupMin: number; maxPrice: number; tank: boolean; odometer: boolean; job: boolean };
export const defaultRules: Rules = { windowMin: 30, litreTol: 5, dupMin: 30, maxPrice: 5, tank: true, odometer: true, job: true };

export type Ev = { id: string; at: string; who: string; undone?: boolean; text: string } & (
  | { type: "upload"; kind: Kind; rows: Row[] }
  | { type: "rules"; rules: Rules }
  | { type: "ask"; key: string; value: string; to?: string }
  | { type: "reply" | "decide" | "step" | "close"; key: string; value: string }
  | { type: "toggle"; target: string });

// Undo and redo are log entries too. An odd number of them means "undone".
export function applyUndo(events: Ev[]): Ev[] {
  const off = new Set<string>();
  for (const e of events) if (e.type === "toggle") off.has(e.target) ? off.delete(e.target) : off.add(e.target);
  return events.map(e => ({ ...e, undone: off.has(e.id) }));
}

// Canonical column names, followed by the other headings we accept.
const columns: Record<Kind, string[]> = {
  trucks: ["Truck", "Card", "TankLitres"], fuel: ["DateTime", "Card", "Station", "Litres", "RM"],
  records: ["DateTime", "Truck", "Driver", "Odometer", "Litres"], jobs: ["Date", "Truck", "Trip"],
};
const aliases: Record<string, string[]> = {
  DateTime: ["datetime", "dateandtime", "dateofpurchase", "transactiondatetime", "transactiondateandtime"],
  Date: ["date", "jobdate", "transactiondate"], Time: ["time", "transactiontime"],
  Card: ["card", "fuelcard", "cardno", "cardid", "cardnumber", "fuelcardno", "fuelcardnumber"],
  TankLitres: ["tanklitres", "tanksize", "tank", "tanklitre", "tankl", "tanksizel", "tankcapacity", "tankcapacityl"],
  RM: ["rm", "amount", "amountrm", "totalrm", "total", "amountmyr", "myr", "totalamount", "totalamountrm"],
  Litres: ["litres", "liters", "litre", "litresl", "volume", "volumel", "quantity", "qty", "quantityl", "qtyl"],
  Truck: ["truck", "truckno", "truckid", "vehicle", "vehicleno", "plate", "plateno", "lorry", "lorryno"],
  Station: ["station", "stationname", "petrolstation", "merchant", "location"], Driver: ["driver", "drivername"],
  Odometer: ["odometer", "odometerkm", "odo", "odometerreading", "mileage"], Trip: ["trip", "route", "destination", "job"], No: ["no"],
};
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

function cells(line: string, sep = ",") {
  const out = [""]; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (quoted && line[i + 1] === '"') { out[out.length - 1] += ch; i++; } else quoted = !quoted; }
    else if (ch === sep && !quoted) out.push("");
    else out[out.length - 1] += ch;
  }
  if (quoted) throw new Error("a quote mark is not closed.");
  return out.map(s => s.replace(/[\u0000-\u001F\u007F\u200B\uFEFF]/g, " ").replace(/\s+/g, " ").trim());
}

// Accepts 2027-01-04 08:10, "4 Jan 2027, 08:10" and 4/1/2027 8:10 (day first).
function date(v: string, withTime: boolean): string | null {
  const m = v.match(/^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})(?: |-|\/)([A-Za-z]+|\d{1,2})(?: |-|\/)(\d{4}))(?:(?:,\s*|\s+|T)(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?)?$/);
  if (!m) return null;
  const month = m[1] ? +m[2] : +m[5] || "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[5].slice(0, 3).toLowerCase()) / 3 + 1;
  const y = +(m[1] ?? m[6]), d = +(m[3] ?? m[4]);
  const check = new Date(Date.UTC(y, month - 1, d));
  if (!Number.isInteger(month) || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== d) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${y}-${two(month)}-${two(d)}`;
  if (!withTime) return day;
  if (!m[7]) return null;
  const h = m[9] ? (+m[7] % 12) + (m[9].toLowerCase() === "pm" ? 12 : 0) : +m[7];
  return h < 24 && +m[8] < 60 ? `${day} ${two(h)}:${m[8]}` : null;
}

// Returns plain digits, so 600 and 600.00 are the same amount. Null if it is not a number.
function number(v: string, sep: string): string | null {
  let n = v.replace(/^(-?)\s*RM\s*/i, "$1").replace(/\s*(litres|liters|L|km)$/i, "");
  // Semicolon files often write decimals with a comma: 600,50.
  if (sep === ";" && /^-?\d+,\d{1,2}$/.test(n)) n = n.replace(",", ".");
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(n)) n = n.replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(n) ? String(Number(n)) : null;
}

export function parseCsv(text: string): { kind: Kind; rows: Row[] } {
  const [head, ...lines] = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const sep = cells(head, ";").length > cells(head).length ? ";" : ",";
  const heads = cells(head, sep).map(plain);
  // The first name in each alias list wins, so a file with both Job and Trip columns uses Trip.
  const at = (c: string) => heads.indexOf((aliases[c] ?? [c.toLowerCase()]).find(name => heads.includes(name)) ?? "-");
  // A date column plus a time column can stand in for DateTime.
  const split = at("DateTime") < 0 && at("Date") >= 0 && at("Time") >= 0;
  const has = (c: string) => at(c) >= 0 || (c === "DateTime" && split);
  const kinds = Object.keys(columns) as Kind[];
  const kind = kinds.find(k => columns[k].every(has));
  if (!kind) {
    const found = (k: Kind) => columns[k].filter(has).length;
    const near = [...kinds].sort((a, b) => found(b) - found(a) || found(b) / columns[b].length - found(a) / columns[a].length)[0];
    const label = { trucks: "truck list", fuel: "fuel bill", records: "driver record file", jobs: "job list" }[near];
    if (found(near) < 2) throw new Error(`Columns not recognised. Expected one of: ${Object.values(columns).map(c => c.join(", ")).join(" | ")}.`);
    const missing = columns[near].filter(c => !has(c));
    throw new Error(`This looks like a ${label}, but the ${missing.join(" and ")} column${missing.length > 1 ? "s are" : " is"} missing.`);
  }
  const rows: Row[] = [], problems: string[] = [];
  const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, ch => ch.toUpperCase()).replace(/\b(Kl|Jb|Pj)\b/g, x => x.toUpperCase());
  lines.forEach((line, i) => { try {
    const v = cells(line, sep);
    if (v.every(x => !x)) return;
    const fail = (why: string) => { throw new Error(why); };
    if (v.slice(heads.length).some(x => x)) fail('too many values. Put quotes around numbers or dates that contain a comma.');
    const row: Row = kind === "fuel" ? { No: v[at("No")] || String(i + 1) } : {};
    // A negative amount on a fuel bill is a refund.
    const refund = kind === "fuel" && (number(v[at("RM")] ?? "", sep) ?? "").startsWith("-");
    for (const c of columns[kind]) {
      let x = c === "DateTime" && split ? [v[at("Date")], v[at("Time")]].filter(Boolean).join(" ") : v[at(c)];
      if (!x) fail(`${c} is missing.`);
      if (c === "DateTime" || c === "Date") x = date(x, c === "DateTime") ?? fail(`cannot read the date "${x}".`);
      else if (["TankLitres", "Litres", "RM", "Odometer"].includes(c)) {
        x = number(x, sep) ?? fail(`${c} "${x}" is not a number.`);
        const signed = refund && (c === "RM" || c === "Litres");
        if (+x < 0 && !signed) fail(`${c} must not be negative.`);
        if (+x === 0 && c !== "Odometer" && !signed) fail(`${c} must be above 0.`);
      }
      else {
        if (/^[=+\-@]/.test(x)) fail(`${c} must not start with ${x[0]}.`);
        if (c === "Truck" || c === "Card") x = x.toUpperCase().replace(/ /g, "");
        if (c === "Driver" || c === "Station") x = title(x);
      }
      row[c] = x;
    }
    // Two identical lines on a bill are two charges. Number the repeats so both are kept and flagged.
    if (kind === "fuel") {
      const n = rows.filter(r => rowKey(kind, { ...r, Copy: "" }) === rowKey(kind, row)).length;
      if (n) row.Copy = String(n + 1);
    }
    rows.push(row);
  } catch (e) { problems.push(`Line ${i + 2}: ${(e as Error).message}`); } });
  if (problems.length) throw new Error(problems.slice(0, 8).join("\n") + (problems.length > 8 ? `\nand ${problems.length - 8} more.` : ""));
  if (!rows.length) throw new Error("The file has headings but no rows.");
  return { kind, rows };
}

// Rows that claim to be the same thing but disagree. A person must say which is right.
export function conflicts(kind: Kind, known: Row[], incoming: Row[]) {
  const seen = new Map(known.map(r => [rowKey(kind, r), r]));
  const cards = new Map(kind === "trucks" ? known.map(r => [r.Card, r.Truck]) : []);
  const out: string[] = [];
  for (const r of incoming) {
    const old = seen.get(rowKey(kind, r));
    if (old && kind !== "fuel" && columns[kind].some(c => old[c].toLowerCase() !== r[c].toLowerCase() && !(Number(old[c]) === Number(r[c]))))
      out.push(`${rowKey(kind, r).replace(/\|/g, ", ")} appears twice with different values.`);
    if (kind === "trucks" && cards.has(r.Card) && cards.get(r.Card) !== r.Truck) out.push(`Card ${r.Card} is given to two trucks.`);
    seen.set(rowKey(kind, r), r); if (kind === "trucks") cards.set(r.Card, r.Truck);
  }
  return out;
}

// Identity of a row, so the same data is never counted twice.
export const rowKey = (kind: Kind, r: Row) => ({
  trucks: r.Truck, fuel: `${r.DateTime}|${r.Card}|${r.Station}|${Number(r.Litres)}|${Number(r.RM)}${r.Copy ? `|${r.Copy}` : ""}`,
  records: `${r.DateTime}|${r.Truck}`, jobs: `${r.Date}|${r.Truck}|${r.Trip}`,
})[kind];

export function buildState(events: Ev[]) {
  const data: Record<Kind, Map<string, Row>> = { trucks: new Map(), fuel: new Map(), records: new Map(), jobs: new Map() };
  let rules = defaultRules;
  const decided = new Map<string, string>();
  for (const e of events) {
    if (e.undone) continue;
    if (e.type === "upload") e.rows.forEach(r => data[e.kind].set(rowKey(e.kind, r), r));
    if (e.type === "rules") rules = { ...defaultRules, ...e.rules };
    if (e.type === "decide") decided.set(e.key, e.value);
  }
  const lost = [...decided].filter(([, v]) => v === "Lost card").map(([k]) => { const [time, card] = k.split("|"); return { time, card }; });
  return { rules, lost, trucks: [...data.trucks.values()], fuel: [...data.fuel.values()], records: [...data.records.values()], jobs: [...data.jobs.values()] };
}

export const mins = (s: string) => new Date(s.replace(" ", "T")).getTime() / 60000;

// "Petronas Klang" matches a "Klang area" job: any whole word of the station, ignoring filler words.
const filler = ["area", "petronas", "shell", "petron", "caltex", "bhp", "station", "to", "at", "of", "the", "and", "jalan", "jln", "sdn", "bhd"];
const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 1 && !filler.includes(w));
const sharesPlace = (trip: string, station: string) => words(station).some(w => words(trip).includes(w));

// Each problem has a short name and the action that stops it happening again. Most serious first.
export const problems = {
  lost: ["card used after being reported lost", "Ask the card company to block the card."],
  double: ["possible double charge", "Claim a refund and ask the station to check its terminal."],
  price: ["price per litre too high", "Ask the card company for the receipt and dispute the amount."],
  tank: ["more than the tank holds", "Check the receipt and set a per-fill litre limit on the card."],
  litres: ["litres do not match", "Require a receipt photo with every fill."],
  station: ["station away from the job", "Confirm the route with the driver before the next trip."],
  nojob: ["filled with no job", "Allow fills only on job days, or record the job first."],
  odometer: ["odometer did not add up", "Require an odometer photo with every fill."],
  record: ["no driver record", "Remind the driver to submit at the pump."],
  card: ["card not assigned to a truck", "Add the card to the truck list or cancel it."],
  refund: ["refund with no matching charge", "Ask the card company which charge it refunds."],
};
export type Problem = keyof typeof problems;
export const worst = (tags: Problem[]) => (Object.keys(problems) as Problem[]).find(p => tags.includes(p));
export const UNASSIGNED = "Unassigned";

export type Result = { key: string; charge: Row; truck: string; driver: string; reasons: string[]; tags: Problem[]; refunded: boolean;
  // What the charge was compared with, so the screen can show it.
  record?: Row; before?: Row; next?: Row; trips: string[]; tank?: string };

export function match({ fuel, trucks, records, jobs, rules, lost }: ReturnType<typeof buildState>): Result[] {
  const used = new Set<Row>();
  const sorted = [...fuel].sort((a, b) => a.DateTime.localeCompare(b.DateTime));
  // A reading typed too high: the truck's next reading is below it but still above the one before.
  // Leave it out, so that the next correct fill is not blamed for it.
  const tooHigh = new Map<Row, Row>();
  for (const id of new Set(records.map(r => r.Truck))) {
    const own = records.filter(r => r.Truck === id).sort((a, b) => a.DateTime.localeCompare(b.DateTime));
    let last: Row | undefined;
    own.forEach((r, i) => {
      const next = own[i + 1];
      if (last && next && +next.Odometer < +r.Odometer && +next.Odometer > +last.Odometer) tooHigh.set(r, next);
      else last = r;
    });
  }
  const results = sorted.map((c, i): Result => {
    const reasons: string[] = [], tags: Problem[] = [];
    const flag = (tag: Problem, why: string) => { tags.push(tag); reasons.push(why); };
    const truck = trucks.find(t => t.Card === c.Card);
    const id = truck?.Truck ?? "Unknown";
    const today = jobs.filter(j => j.Truck === id && j.Date === c.DateTime.slice(0, 10));
    const result = (driver: string, seen: Pick<Result, "record" | "before" | "next"> = {}): Result =>
      ({ key: rowKey("fuel", c), charge: c, truck: id, driver, reasons, tags, refunded: false, trips: today.map(j => j.Trip), tank: truck?.TankLitres, ...seen });
    if (!truck) flag("card", "This card is not assigned to a truck.");
    if (+c.RM < 0) return result(UNASSIGNED); // Refunds are paired with their charge below.
    const gap = (r: Row) => Math.abs(mins(r.DateTime) - mins(c.DateTime));
    const rec = records.filter(r => r.Truck === id && !used.has(r) && gap(r) <= rules.windowMin).sort((a, b) => gap(a) - gap(b))[0];
    if (sorted.slice(0, i).some(p => p.Card === c.Card && +p.Litres === +c.Litres && +p.RM > 0 && mins(c.DateTime) - mins(p.DateTime) <= rules.dupMin))
      flag("double", "Looks like the same fill was charged twice.");
    if (lost.some(l => l.card === c.Card && c.DateTime > l.time))
      flag("lost", `Card ${c.Card} was already reported lost. Ask the card company to block it.`);
    const price = +c.RM / +c.Litres;
    if (rules.maxPrice > 0 && price > rules.maxPrice + 1e-9)
      flag("price", `RM ${price.toFixed(2)} per litre is above the RM ${rules.maxPrice.toFixed(2)} limit.`);
    const next = rec && tooHigh.get(rec);
    const before = rec && records.filter(r => r.Truck === id && r.DateTime < rec.DateTime && !tooHigh.has(r)).sort((a, b) => b.DateTime.localeCompare(a.DateTime))[0];
    if (!rec) flag("record", "No driver record for this charge.");
    else {
      used.add(rec);
      if (Math.abs(+rec.Litres - +c.Litres) > rules.litreTol) flag("litres", `Bill says ${c.Litres} L, driver recorded ${rec.Litres} L.`);
      if (rules.odometer && next) flag("odometer", `Odometer ${rec.Odometer} looks too high: the next fill shows ${next.Odometer}.`);
      else if (rules.odometer && before && +rec.Odometer <= +before.Odometer) flag("odometer", "Odometer did not go up since the last fill.");
    }
    if (rules.tank && truck && +c.Litres > +truck.TankLitres) flag("tank", `${c.Litres} L is more than the ${truck.TankLitres} L tank.`);
    if (rules.job && truck) {
      if (!today.length) flag("nojob", "No job for this truck on this day.");
      else if (!today.some(j => sharesPlace(j.Trip, c.Station))) flag("station", `Filled in ${c.Station}, but the job was ${today.map(j => j.Trip).join(", ")}.`);
    }
    // Never guess a driver: without a record the charge belongs to nobody yet.
    return result(rec?.Driver ?? UNASSIGNED, { record: rec, before, next });
  });
  // A refund cancels one earlier charge of the same amount on the same card, flagged charges first.
  results.forEach((r, i) => {
    if (+r.charge.RM >= 0) return;
    const same = results.slice(0, i).filter(p => !p.refunded && p.charge.Card === r.charge.Card && +p.charge.RM === -r.charge.RM).reverse();
    const paid = same.find(p => p.reasons.length) ?? same[0];
    if (!paid) { r.tags.push("refund"); r.reasons.push("This refund does not match an earlier charge."); return; }
    paid.refunded = true;
    r.driver = paid.driver;
  });
  return results;
}
