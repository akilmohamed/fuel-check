import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import System from "./System";
import Flow from "./Flow";
import Triage from "./Triage";
import type { Ev } from "./logic";

export default function App() {
  // Stand-in for a Google Sheet: an append-only event log kept in this browser.
  const [events, setEvents] = useState<Ev[]>(() => {
    try { return JSON.parse(localStorage.getItem("fuel-log") ?? "[]"); } catch { return []; }
  });
  useEffect(() => localStorage.setItem("fuel-log", JSON.stringify(events)), [events]);
  return (
    <main className="min-h-screen bg-neutral-50 p-4 text-neutral-900">
      <div className="mx-auto max-w-5xl">
        <h1 className="mb-3 text-2xl font-semibold">Fuel Check</h1>
        <Tabs defaultValue="system">
          <TabsList>
            <TabsTrigger value="system">System</TabsTrigger>
            <TabsTrigger value="flow">Flow</TabsTrigger>
            <TabsTrigger value="q2">Email Triage</TabsTrigger>
          </TabsList>
          <TabsContent value="system"><System events={events} setEvents={setEvents} /></TabsContent>
          <TabsContent value="flow"><Flow /></TabsContent>
          <TabsContent value="q2"><Triage /></TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
