import type { Metadata } from "next";
import { AdminView } from "@/components/governance/AdminView";

export const metadata: Metadata = { title: "Admin" };

export default function Page() {
  return <AdminView />;
}
