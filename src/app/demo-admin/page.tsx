import type { Metadata } from "next";
import { DemoAdmin } from "@/components/workspace/DemoAdmin";

export const metadata: Metadata = { title: "Operations admin demo" };

export default function Page() {
  return <DemoAdmin />;
}
