import type { ReactNode } from "react";
import { mins, type Result } from "./logic";

const num = (v: string | number) => (+v).toLocaleString("en-MY");
const Mark = ({ bad, children }: { bad?: boolean; children: ReactNode }) =>
  <span className={`block break-words ${bad ? "font-semibold text-amber-800" : "text-neutral-600"}`}>{children}</span>;

// The fuel bill next to the driver record, so a person can see what does not match.
// "viewer" is set for a driver, who must not see a reading that another driver took on the same truck.
export function Compare({ r, when, viewer }: { r: Result; when: (v: string) => string; viewer?: string }) {
  const { charge: c, record: rec, trips, tank, tags } = r;
  const own = (row?: Record<string, string>) => row && (!viewer || row.Driver === viewer) ? row : undefined;
  const before = own(r.before), next = own(r.next);
  const minutes = rec ? Math.round(Math.abs(mins(rec.DateTime) - mins(c.DateTime))) : 0;
  const litres = rec ? Math.round(Math.abs(+rec.Litres - +c.Litres) * 100) / 100 : 0;
  const none = <td rowSpan={3} className="px-2 py-2 font-semibold text-amber-800">No driver record</td>;
  return <table className="mt-3 w-full table-fixed text-left align-top text-sm [&_td]:align-top [&_th]:align-top">
    <thead><tr className="border-b border-neutral-300">
      <th scope="col" className="w-20 py-1"><span className="sr-only">Detail</span></th>
      <th scope="col" className="px-2 py-1 font-semibold">Fuel bill</th>
      <th scope="col" className="px-2 py-1 font-semibold">Driver record</th>
    </tr></thead>
    <tbody className="[&_tr]:border-b [&_tr]:border-neutral-200 [&_th]:py-2 [&_th]:font-normal [&_th]:text-neutral-600 [&_td]:px-2 [&_td]:py-2">
      <tr><th scope="row">Time</th><td>{when(c.DateTime)}</td>
        {rec ? <td>{when(rec.DateTime)}{minutes > 0 && <Mark>{minutes} min apart</Mark>}</td> : none}</tr>
      <tr><th scope="row">Litres</th><td>{num(c.Litres)} L{tags.includes("tank") && tank && <Mark bad>Tank holds {num(tank)} L</Mark>}</td>
        {rec && <td>{num(rec.Litres)} L{litres > 0 && <Mark bad={tags.includes("litres")}>Different by {num(litres)} L{tags.includes("litres") ? "" : " (allowed)"}</Mark>}</td>}</tr>
      <tr><th scope="row">Odometer</th><td className="text-neutral-600">Not on the bill</td>
        {rec && <td>{num(rec.Odometer)} km
          {tags.includes("odometer") && <Mark bad>{r.next ? "Looks too high" : "Did not go up"}</Mark>}
          {r.next ? next && <Mark>Next fill: {num(next.Odometer)} km</Mark> : before && <Mark>Last fill: {num(before.Odometer)} km</Mark>}</td>}</tr>
      <tr><th scope="row">Place</th><td>{c.Station}</td>
        <td>{trips.length ? <>Job: {trips.join(", ")}{tags.includes("station") && <Mark bad>Different place</Mark>}</> : <Mark bad={tags.includes("nojob")}>No job that day</Mark>}</td></tr>
    </tbody>
  </table>;
}
