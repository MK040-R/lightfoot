import { cn } from "@/lib/utils";

/** Member photo, or initials when there is none. `url` is a short-lived signed link. */
export function Avatar({ name, url, size = 56, className }: { name: string; url?: string | null; size?: number; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed Supabase link, expires; next/image would cache it
    <img src={url} alt={`Photo of ${name}`} width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <div
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand", className)}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials}
    </div>
  );
}
