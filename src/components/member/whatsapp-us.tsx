import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** "WhatsApp us": opens a chat with the gym's own number. Renders nothing until the gym sets one. */
export function WhatsappUs({ number, gymName, text, variant = "outline" }: { number: string | null; gymName: string; text?: string; variant?: "outline" | "default" }) {
  if (!number) return null;
  const href = `https://wa.me/${number.replace(/^\+/, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
  return (
    <Button asChild variant={variant} className="self-start">
      <a href={href} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${gymName}`}><MessageCircle /> WhatsApp us</a>
    </Button>
  );
}
