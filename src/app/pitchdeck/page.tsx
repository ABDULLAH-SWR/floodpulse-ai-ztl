import type { Metadata } from "next";
import { PitchDeck } from "@/components/showcase/Decks";

export const metadata: Metadata = { title: "Pitch deck" };

export default function Page() {
  return (
    <div className="page">
      <h1 className="h1 mb-4">Pitch deck</h1>
      <PitchDeck />
    </div>
  );
}
