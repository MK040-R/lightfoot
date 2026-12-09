"use client";
import { useEffect, useState } from "react";
import { Share, SquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISS_KEY = "lf-install-dismissed";

/**
 * "Add to home screen". Android Chrome gives us an install prompt to trigger; iPhone Safari
 * doesn't, so there we show the two taps. Hidden once installed (opened from the icon) or dismissed.
 */
export function InstallCard({ appName }: { appName: string }) {
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios" | "other">("hidden");
  const [promptEvent, setPromptEvent] = useState<PromptEvent | null>(null);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (standalone || localStorage.getItem(DISMISS_KEY)) return;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    // Deciding after mount is the point: this depends on the device, which the server can't know.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(ios ? "ios" : "other");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as PromptEvent);
      setMode("prompt");
    };
    const onInstalled = () => setMode("hidden");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (mode === "hidden") return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setMode("hidden");
  };

  return (
    <Card className="relative gap-2" aria-label="Add to home screen">
      <button type="button" onClick={dismiss} className="absolute top-3 right-3 text-muted-foreground" aria-label="Not now">
        <X className="size-4" />
      </button>
      <div className="flex items-center gap-2 font-semibold">
        <SquarePlus className="size-5 text-brand" aria-hidden /> Add {appName} to your home screen
      </div>
      {mode === "prompt" && promptEvent && (
        <>
          <p className="text-sm text-muted-foreground">Open it like an app, without the browser.</p>
          <Button
            size="lg"
            onClick={async () => {
              await promptEvent.prompt();
              const { outcome } = await promptEvent.userChoice;
              if (outcome === "accepted") setMode("hidden");
            }}
          >
            Add to home screen
          </Button>
        </>
      )}
      {mode === "ios" && (
        <p className="text-sm text-muted-foreground">
          In Safari, tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> Share, then <strong>Add to Home Screen</strong>.
        </p>
      )}
      {mode === "other" && (
        <p className="text-sm text-muted-foreground">
          Open your browser&apos;s menu (⋮) and tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
        </p>
      )}
    </Card>
  );
}
