"use client";
import { Copy } from "lucide-react";
import { useStore } from "@/lib/store";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { toast } = useStore();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied to the clipboard.");
    } catch {
      toast("Copy failed. Select the text and copy it by hand.", "warn");
    }
  };
  return <button type="button" className="btn-secondary" onClick={copy}><Copy size={16} aria-hidden /> {label}</button>;
}
