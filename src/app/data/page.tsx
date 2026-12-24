import type { Metadata } from "next";
import { DataView } from "@/components/governance/DataView";

export const metadata: Metadata = { title: "Data" };

export default function Page() {
  return <DataView />;
}
