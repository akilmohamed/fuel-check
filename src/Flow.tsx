import { Card } from "./components/ui/card";
import { Badge } from "./components/ui/badge";

type StepProps = { title: string; type: "Person" | "Automatic" | "Approval"; how: string; fail: string };
const Step = ({ title, type, how, fail }: StepProps) => <Card>
  <div className="flex items-start justify-between gap-2"><b>{title}</b><Badge tone={type === "Automatic" ? "ok" : type === "Approval" ? "check" : "plain"}>{type}</Badge></div>
  <p className="text-sm">{how}</p>
  <p className="mt-2 text-sm"><span className="font-medium text-red-700">If it fails:</span> {fail}</p>
</Card>;
const Arrow = () => <div aria-hidden className="text-center text-2xl">↓</div>;

export default function Flow() {
  return <div className="mx-auto max-w-2xl">
    <Card className="mb-4"><b>About 22 hours saved each month</b>
      <p className="text-sm">Today: 3 days (24 hours). Target: about 2 hours reviewing Check items. That is about 264 hours a year. The 2 hours is an estimate to confirm in a trial.</p></Card>
    <p className="mb-4 text-sm text-neutral-600">“Planned” means it is part of the design but not in this demo.</p>

    <Step title="Driver fills up and submits" type="Person" how="Google Form on the phone (Planned): photo to Drive, litres and odometer to Sheets. In this demo, a form in the app."
      fail="No signal: submit later. No record by day end: Chat reminder (Planned)." />
    <Arrow />
    <Step title="Bill and job list arrive" type="Person" how="Mei puts the files in a Drive folder (Planned). In this demo she uploads them."
      fail="Wrong columns: file is rejected with the reason. Repeat rows are skipped." />
    <Arrow />
    <Step title="System matches every charge" type="Automatic" how="Apps Script runs on arrival (Planned) and marks OK or Check. In this demo the browser does it."
      fail="Script error: email Mei and run again (Planned). Nothing is counted twice." />

    {/* OK charges skip the people. Only Check charges go to Mei and Mr Tan. */}
    <div className="grid grid-cols-[5.5rem_1fr] gap-3 sm:grid-cols-[10rem_1fr]">
      <div className="flex flex-col items-center">
        <Arrow />
        <div className="w-full rounded-xl border border-green-700 bg-green-100 p-2 text-center text-sm text-green-800"><b>OK</b><p>Nobody needs to check it</p></div>
        <div aria-hidden className="mt-2 w-0.5 flex-1 bg-neutral-900" />
        <div aria-hidden className="-mt-3 text-2xl">↓</div>
      </div>
      <div>
        <Arrow />
        <div className="rounded-xl border border-amber-700 bg-amber-100 p-2 text-center text-sm text-amber-900"><b>Check</b><p>A person looks at it</p></div>
        <Arrow />
        <Step title="Mei asks the driver" type="Person" how="Through Google Chat (Planned). In this demo, in the app."
          fail="No reply in 1 day: reminder, then goes to Mr Tan (Planned)." />
        <Arrow />
        <Step title="Mr Tan decides" type="Approval" how="Accept, typing mistake, lost card or misuse. Logged and can be undone."
          fail="No decision in 2 days: emailed to him again (Planned). It stays unexplained until he decides." />
        <Arrow />
        <Step title="Lost card or misuse: next steps" type="Person" how="Mei or Mr Tan ticks each step, such as calling the card company. Mr Tan then closes it: money recovered, or the company paid the loss."
          fail="Steps not finished: it stays In progress, and the money stays in the Director’s “not explained” total." />
        <Arrow />
      </div>
    </div>

    <Step title="Director sees the result" type="Automatic" how="Total checked, money not explained, trucks to look at."
      fail="Data late or missing: show the last update time and what is missing (Planned)." />
    <Arrow />
    <Step title="Stop it happening again" type="Approval" how="Monthly review of repeat problems: block lost cards, adjust rules, coach drivers. Mr Tan approves it."
      fail="Same problem repeats: the Director sees that truck again." />
  </div>;
}
