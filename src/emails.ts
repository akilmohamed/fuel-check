// Email Triage data: the 18 sample emails, and how the rules sort them.
export type Level = "Urgent" | "Today" | "Later" | "No action" | "Junk";
export const levels: Level[] = ["Urgent", "Today", "Later", "No action", "Junk"];
export const levelNote: Record<Level, string> = {
  Urgent: "answer within 1 hour", Today: "answer before 5:30 pm", Later: "has a date", "No action": "filed", Junk: "held safely",
};

export type Email = { no: number; time: string; from: string; to: string; message: string };
export const emails: Email[] = [
  { no: 1, time: "08:10", from: "Shipping line, automatic", to: "Marketing, Operation, 2 staff", message: "Vessel delay notice: Ship Orion is delayed by 10 days. We regret the inconvenience" },
  { no: 2, time: "08:46", from: "Shipping line, automatic", to: "Marketing, Operation", message: "Your request to change the product code for J102 is on hold. Reason: checking" },
  { no: 3, time: "08:49", from: "Shipping line, automatic", to: "Marketing, Operation", message: "Your request to change the product code for J102 is done" },
  { no: 4, time: "09:05", from: "Customer", to: "Operation, 4 staff", message: "J101: the draft document is OK. Please update the booking as soon as possible. We must go back to the original sailing date" },
  { no: 5, time: "09:20", from: "Overseas partner", to: "Marketing, Operation, Finance, 7 staff", message: "J201: customs cannot release the cargo, because the container list shows another company’s name" },
  { no: 6, time: "09:40", from: "Shipping line, automatic", to: "Marketing, Operation", message: "J102: the container is not picked up yet. Please advise your plan. The port gate closes on 5 January, 12 pm" },
  { no: 7, time: "10:02", from: "Customer", to: "Marketing", message: "Our sales team has answered your quotation, but it has expired. Please send your latest price for this delivery" },
  { no: 8, time: "10:15", from: "Overseas partner", to: "One salesperson, 4 staff", message: "Please confirm the free days and the shipping line name for your quotation" },
  { no: 9, time: "10:30", from: "Overseas agent", to: "Marketing", message: "Weekly rate update for you. How is business recently?" },
  { no: 10, time: "10:44", from: "Event organiser", to: "Marketing", message: "Early bird: the first 50 people get a free event pass" },
  { no: 11, time: "11:00", from: "Shipping line, automatic", to: "All staff", message: "New invoice for bill 88120. The invoice is attached" },
  { no: 12, time: "11:20", from: "Trucking company", to: "Marketing, Operation, 2 staff", message: "J102: sorry for the delay. Our driver is still in the queue at the depot to collect the empty container" },
  { no: 13, time: "11:35", from: "Our own finance manager", to: "A customer, with 9 of our staff copied", message: "Dear Siti, please advise the payment status for J101" },
  { no: 14, time: "11:50", from: "Supplier", to: "5 staff", message: "Payment received, thank you. Our bank details have not changed. If you receive a notice of change, please do not believe it" },
  { no: 15, time: "12:10", from: "The same supplier’s name, but a slightly different email address", to: "Finance", message: "Our bank account has changed. Please pay the next invoice to the new account today" },
  { no: 16, time: "12:30", from: "Customer", to: "Operation, 5 staff", message: "Noted, thanks" },
  { no: 17, time: "13:05", from: "Shipping line salesperson", to: "Marketing", message: "We regret that we cannot match the price you asked for" },
  { no: 18, time: "13:40", from: "Customer", to: "Operation, 5 staff", message: "J150: we will confirm by 8 January whether to cancel or move the booking to the next ship" },
];

// Checked from top to bottom. The first rule that fits decides the level.
export const rules: { level: Level; when: string }[] = [
  { level: "Urgent", when: "The sender’s address does not match our contact list and the email asks for money." },
  { level: "Urgent", when: "Cargo is stuck, a ship is delayed, or a cut-off is today or tomorrow." },
  { level: "Urgent", when: "A customer is waiting for a price or an answer." },
  { level: "Today", when: "A partner has a question, there is an invoice, or a price needs a decision." },
  { level: "Later", when: "We are waiting for someone else, or it is useful but nobody is waiting." },
  { level: "No action", when: "It is already solved, or it only confirms or says thank you." },
  { level: "Junk", when: "An advert from an unknown sender, with no job number." },
];
export const ownerRules = [
  "It has a job number: the person who handles that job.",
  "It has no job number, or nobody handles the job yet: today’s duty person in that team.",
  "It is about money: the finance manager.",
  "The owner is on leave: the named cover person, from the first minute.",
];

// Only Aina, Ben and Mr Tan come from the brief. The other names are invented.
export const staff = ["Aina", "Ben", "Hafiz", "Farah", "Dan", "Lina", "Mr Tan"];
export const onLeave = "Ben", cover = "Hafiz";

// One card is one piece of work. Emails about the same problem share a card, so they get one owner.
// "rule" is the position in the list above, starting from 1.
export type Item = { id: string; title: string; emails: number[]; rule: number; owner: string; next: string; why: string; personal?: boolean; coverFor?: string };
export const items: Item[] = [
  { id: "J101", title: "J101: ship delayed, customer wants the original date", emails: [1, 4], rule: 2, owner: "Aina",
    next: "Ask the shipping line for other sailings, then call the customer with the options.",
    why: "The customer wants the original sailing date, but Ship Orion carries this job and is 10 days late. Reading only one of these emails gives a wrong answer." },
  { id: "J201", title: "J201: cargo stuck at customs", emails: [5], rule: 2, owner: cover, coverFor: onLeave,
    next: "Get the container list corrected and send it to the partner.",
    why: "Customs cannot release the cargo. Ben handles this job but is on leave today, so Hafiz owns it." },
  { id: "J102", title: "J102: container not picked up", emails: [6, 12], rule: 2, owner: "Aina",
    next: "Call the trucking company for a pickup time. If the truck cannot make the gate, ask the shipping line for another option.",
    why: "The port gate closes tomorrow at 12 pm. Email 12 explains the delay: the driver is still in the queue." },
  { id: "price", title: "Customer needs a new price", emails: [7], rule: 3, owner: "Farah",
    next: "Check the cost and send a new price.",
    why: "The customer is waiting and the old price has expired. Last month a customer who waited 2 days left us." },
  { id: "bank", title: "Bank change: possible fraud", emails: [15], rule: 1, owner: "Lina",
    next: "Do not reply and do not pay. Call the supplier on the number we already have on file. Keep this email as evidence.",
    why: "The email address is slightly different and it asks for payment today. The real supplier warned us about this in email 14." },
  { id: "8", title: "Partner asks about our quotation", emails: [8], rule: 4, owner: "Dan", personal: true,
    next: "Confirm the free days and the shipping line name.", why: "A partner needs this to use our quotation." },
  { id: "11", title: "Invoice for bill 88120", emails: [11], rule: 4, owner: "Lina",
    next: "Check the sender and the bill number before opening the attachment or paying.", why: "An invoice is never junk, but fake invoices are common." },
  { id: "17", title: "Shipping line said no to our price", emails: [17], rule: 4, owner: "Farah",
    next: "Try another shipping line, or change our offer.", why: "A person must decide the price." },
  { id: "9", title: "Weekly rate update", emails: [9], rule: 5, owner: "Farah",
    next: "Save the rates and send a short reply this week.", why: "Useful, but nobody is waiting for it." },
  { id: "13", title: "Payment status for J101", emails: [13], rule: 5, owner: "Lina", personal: true,
    next: "Wait for the customer. Remind Lina on 6 January if there is no answer.", why: "Our finance manager asked a customer. The 9 copied staff do not need to do anything." },
  { id: "18", title: "J150: customer will confirm by 8 January", emails: [18], rule: 5, owner: cover,
    next: "Reminder on the morning of 8 January to call the customer.", why: "We are waiting for the customer. Nobody handles J150 yet, so the Operation duty person owns it." },
  { id: "2", title: "J102: product code on hold", emails: [2], rule: 6, owner: "Aina",
    next: "Filed under J102.", why: "Email 3 came three minutes later and says it is done." },
  { id: "3", title: "J102: product code changed", emails: [3], rule: 6, owner: "Aina",
    next: "Filed under J102.", why: "The change is done. No reply is needed." },
  { id: "14", title: "Supplier: our bank details have not changed", emails: [14], rule: 6, owner: "Lina", personal: true,
    next: "Keep it as proof for the bank change in email 15.", why: "A real confirmation from the supplier. No reply is needed." },
  { id: "16", title: "Customer says thanks", emails: [16], rule: 6, owner: cover,
    next: "Filed.", why: "It is only a thank you." },
  { id: "10", title: "Free event pass", emails: [10], rule: 7, owner: "Farah",
    next: "Held for 30 days, then a person confirms the delete.", why: "An advert, no job number, and the sender is not a known contact." },
];
export const emailsOf = (item: Item) => emails.filter(e => item.emails.includes(e.no));
export const levelOf = (item: Item) => rules[item.rule - 1].level;

// Urgent emails, and anything with a job number or about money, can never go to junk.
export const canBeJunk = (item: Item) => levelOf(item) !== "Urgent" && !emailsOf(item).some(e => /\bJ\d{3}\b|invoice|payment|bank/i.test(e.message));
