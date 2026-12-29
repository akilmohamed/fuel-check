# Fuel Check

Checks each fuel card charge against truck, driver and job records, and marks it **OK** or **Check** with a plain-English reason.

## Run

```
npm install
npm run dev
```

`npm run build` type-checks and builds.

## Demo

1. Press **Load sample data**, or view as **Mei (admin)** and upload all four files in `test-data/` together.
2. Expected with default rules: charges 1–3 OK, 4–8 Check. Total RM 5,250, not explained RM 3,660.
3. Upload the same files again: 0 rows added.
4. View as **Mr Tan**, untick *Check station against job* and save: 4 OK, 4 Check, RM 3,150 not explained.

Press **Clear data** for a clean start.

## Roles

These are view switches, not a login. Mei and Mr Tan have the CSV upload at the top and three sections: Charges, Settings (the matching rules) and Log.

| Role | Can do |
| --- | --- |
| Director | See total money, money not explained and trucks to look at; download the closing report |
| Mr Tan (manager) | Upload, decide on flagged charges, close them, change rules, undo any entry, download |
| Mei (admin) | Upload, ask drivers questions, tick next steps, download, undo own entries |
| Driver | See own charges, submit a fill, reply to questions, undo own entries |

## CSV files

| File | Columns |
| --- | --- |
| Trucks | Truck, Card, TankLitres |
| Fuel bill | DateTime, Card, Station, Litres, RM (No is optional) |
| Driver records | DateTime, Truck, Driver, Odometer, Litres |
| Jobs | Date, Truck, Trip |

- Common heading variants are accepted, such as `Card No`, `Amount (RM)`, `Vehicle No` and `Volume`.
- Separate `Date` and `Time` columns work, as do semicolon-separated files.
- A negative amount on a fuel bill is a refund. It cancels one earlier charge of the same amount on the same card, or is flagged if there is none.
- Dates: `2027-01-04 08:10`, `4 Jan 2027, 08:10` or `4/1/2027 8:10` (day first). Quote any value containing a comma.
- If a file has a bad row, nothing from that file is added and the line number is shown.
- Files can be uploaded one at a time. Charges stay **Check** until their supporting records arrive.
- Identical lines within one fuel bill are kept and flagged as a possible double charge.

## Matching rules

A charge is flagged when:

- the card is not assigned to a truck, or was reported lost
- there is no driver record within the time window (default 30 minutes). The charge shows as Unassigned
- the price per litre is above the limit (default RM 5.00)
- billed and recorded litres differ by more than the tolerance (default 5 L)
- the same card and litres were charged again within 30 minutes
- litres exceed the tank size
- the odometer did not go up, or looks too high compared with the next fill
- there is no job that day, or the station does not match the trip

Mr Tan can change the four numbers and switch the tank, odometer and job checks on or off.

## Decisions

**Charge accepted** and **Typing mistake** clear a charge: it counts as OK, and the card and closing report still show the decision and the original reasons.

**Lost card** and **Misuse** move the charge to **In progress** and show a short list of next steps. Mei or Mr Tan ticks the steps. Mr Tan then closes the charge as **Money recovered** or **Company paid the loss**, and it becomes **Closed**. The money counts as not explained until then. The app does not block the card: a person must call the card company. The driver sees only “Under review”, then “Closed”.

## Month view and closing

The month picker filters totals and charges. Matching uses all data. The closing report is a CSV of the selected view with status, reasons, decision, next steps done and outcome. It does not lock the month.

## Code

- `src/logic.ts`: parsing, duplicate handling and matching
- `src/System.tsx`: screens and roles
- `src/NextSteps.tsx`: what happens after Lost card or Misuse
- `src/Compare.tsx`: fuel bill next to driver record on each charge
- `src/Flow.tsx`: Flow tab
- `src/App.tsx`: tabs and the saved event log
- `src/emails.ts`: Email Triage data, sorting rules and owners
- `src/Triage.tsx`: Email Triage screens
- `src/EmailView.tsx`: one original email, laid out like an inbox

Every action is an entry in an append-only log, so undo and redo are recorded too.

## Email Triage tab (Question 2)

A clickable design. The 18 results are prepared to show the rules. Nothing reads Gmail.

- **Top cards**: what the manager sees in 10 seconds
- **18 emails**: all 18 emails with level, owner, next step, reason and rule number. Press **Show email** to read the original
- **Who decides**: what runs by itself, what a person decides, and the rules
- **No reply or leave**: click through the reminders for one extra example email
- **Junk and undo**: safe junk removal, the log, undo and redo, and Reset demo
- **25 staff and Gmail**: what changes for staff, the planned Gmail connection, prevention, and privacy

In the planned system a case closes by itself when staff reply. **Mark as answered** is for the demo, or for an answer by phone.

Emails about the same problem share one card: 1 and 4 (J101), and 6 and 12 (J102). Actions are saved in this browser under `triage-log`.

Hafiz, Farah, Dan and Lina are invented names. The reminder times are design choices.

## Limitations

- Data stays in this browser (`localStorage`). There is no server or real permission check.
- A corrected charge with a different amount is counted as a second charge.
- Station matching compares place names and can be wrong for unusual names.
- An odometer typed too high is only caught once the next fill arrives.
- The RM per litre limit is one figure for all dates, so review it when fuel prices move.

For production: Google sign-in, Sheets and Drive storage, Apps Script for matching, and server-side permission checks.
