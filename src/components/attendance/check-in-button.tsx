"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, LoaderCircle, MapPin } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { checkInAction, type CheckInState } from "@/app/check-in/actions";

type Phase = "idle" | "locating" | "sending";

const GEO_ERROR: Record<number, string> = {
  1: "Location is blocked for this site. Allow location in your browser settings, then try again. Or ask your trainer to mark your visit.",
  2: "Your phone couldn't find its location. Step near a window or the entrance and try again.",
  3: "Finding your location took too long. Try again.",
};

/**
 * Check in: asks the phone for its location, then the server checks it against the gym's pin.
 * The location is used for this check only; we keep the distance from the gym, not the coordinates.
 */
export function CheckInButton({ gymSlug, done, size = "lg" }: { gymSlug?: string; done?: boolean; size?: "default" | "lg" }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<CheckInState>({});
  const [, startTransition] = useTransition();
  const router = useRouter();

  if (done || state.ok) {
    return (
      <Alert variant="good" className="flex items-center gap-2" role="status">
        <CircleCheck className="size-5 shrink-0" aria-hidden />
        <span>
          {state.ok && !state.already
            ? <>Checked in. +{state.points} point{state.points === 1 ? "" : "s"}. Have a good session!</>
            : <>You&apos;re checked in for today.</>}
        </span>
      </Alert>
    );
  }

  function go() {
    setState({});
    if (!("geolocation" in navigator)) {
      setState({ error: "This browser can't share your location. Ask your trainer to mark your visit." });
      return;
    }
    setPhase("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPhase("sending");
        startTransition(async () => {
          const r = await checkInAction({ gymSlug, latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
          setState(r);
          setPhase("idle");
          if (r.ok) router.refresh();
        });
      },
      (err) => {
        setPhase("idle");
        setState({ error: GEO_ERROR[err.code] ?? GEO_ERROR[2] });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" size={size} onClick={go} disabled={phase !== "idle"} className="w-full">
        {phase === "idle" ? <MapPin /> : <LoaderCircle className="animate-spin" />}
        {phase === "locating" ? "Finding you…" : phase === "sending" ? "Checking in…" : "Check in"}
      </Button>
      {state.error && <Alert variant="bad" role="alert">{state.error}</Alert>}
      <p className="text-xs text-muted-foreground">Uses your location once, to confirm you&apos;re at the gym. We keep only how far from the gym you were.</p>
    </div>
  );
}
