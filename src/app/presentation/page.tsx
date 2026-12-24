import type { Metadata } from "next";
import { PresentationDeck } from "@/components/showcase/Decks";

export const metadata: Metadata = { title: "Presentation" };

export default function Page() {
  return (
    <div className="page">
      <h1 className="h1 mb-4">Presentation</h1>
      <PresentationDeck />
    </div>
  );
}
