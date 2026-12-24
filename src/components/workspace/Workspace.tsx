"use client";
import { useState } from "react";
import { Incidents } from "./Incidents";
import { ShipmentList } from "./Shipments";
import { ClinicStock, Corridors } from "./Stock";

const VIEWS = ["Incidents", "Clinic stock", "Corridors", "Shipments"] as const;

export function Workspace() {
  const [view, setView] = useState<(typeof VIEWS)[number]>("Incidents");
  return (
    <div className="page space-y-4">
      <h1 className="h1">Workspace</h1>
      <div role="tablist" aria-label="Workspace views" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {VIEWS.map((v) => <button key={v} role="tab" type="button" aria-selected={view === v} className={view === v ? "btn-primary" : "btn-ghost"} onClick={() => setView(v)}>{v}</button>)}
      </div>
      {view === "Incidents" && <Incidents />}
      {view === "Clinic stock" && <ClinicStock />}
      {view === "Corridors" && <Corridors />}
      {view === "Shipments" && <ShipmentList />}
    </div>
  );
}
