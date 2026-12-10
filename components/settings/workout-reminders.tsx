"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Bell } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { SettingsRow } from "@/components/settings/settings-row";
import { currentReminder, detectPushSupport, disableReminders, enableReminders } from "@/lib/push-client";
import { DEFAULT_IDLE_MINUTES, IDLE_CHOICES, type PushSupport } from "@/lib/workout-reminders";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const noop = () => () => {};

const UNAVAILABLE: Record<Exclude<PushSupport, "ok">, string> = {
  "needs-install": "On iPhone and iPad, add Repd to your Home Screen first (Share, then Add to Home Screen), then open it from there.",
  unsupported: "This browser cannot show notifications.",
  "not-configured": "Reminders are not switched on for Repd yet.",
};

/**
 * Settings row: workout notifications on this device. Turning them on shows
 * "workout in progress" while the app is in the background and sends a
 * reminder when a workout has no new set for the chosen minutes, then again
 * at 3x. Per device, since each phone or browser subscribes on its own.
 */
export function WorkoutReminders() {
  // Server render assumes nothing; corrected after hydration.
  const support = useSyncExternalStore(noop, detectPushSupport, () => null);
  const [saved, setSaved] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number>(DEFAULT_IDLE_MINUTES);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (support === "ok") currentReminder().then((r) => setSaved(r?.idleMinutes ?? null)).catch(() => {});
  }, [support]);

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    const error = await enableReminders(minutes);
    setBusy(false);
    if (error) return setMessage(error);
    track("workout_reminders_on", { minutes });
    setSaved(minutes);
    setOpen(false);
  }

  async function turnOff() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    const error = await disableReminders({ optOut: true });
    setBusy(false);
    if (error) return setMessage(error);
    track("workout_reminders_off");
    setSaved(null);
    setOpen(false);
  }

  return (
    <section>
      <SettingsRow
        icon={Bell}
        label="Workout reminders"
        hint="Notifications while a workout is open"
        value={support === null ? undefined : saved != null ? `On · ${saved} min` : "Off"}
        onClick={() => { setMinutes(saved ?? DEFAULT_IDLE_MINUTES); setMessage(""); setOpen(true); }}
      />
      {open && (
        <Sheet title="Workout reminders" onClose={() => { if (!busy) setOpen(false); }} disabled={busy}>
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              On by default. While a workout is open, Repd keeps it in your notifications. When rest ends with the phone locked, you get a Rest over alert. If you log no sets for a while, you get a reminder to keep going or finish, and one more later. This device only.
            </p>
            {support !== "ok" && support !== null ? (
              <p role="status" className="rounded-xl bg-muted p-3 text-sm">{UNAVAILABLE[support]}</p>
            ) : (
              <>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">Remind me after no sets for</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {IDLE_CHOICES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={minutes === m}
                        onClick={() => setMinutes(m)}
                        className={cn(
                          "min-h-11 rounded-xl border text-sm font-medium transition-colors",
                          minutes === m ? "border-primary bg-primary text-primary-foreground" : "bg-card active:bg-muted",
                        )}
                      >
                        {m} min
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">A second reminder comes after {minutes * 3} min.</p>
                </fieldset>
                <Button size="lg" className="w-full" disabled={busy} onClick={turnOn}>
                  {busy ? "Saving…" : saved != null ? "Save" : "Turn on"}
                </Button>
                {saved != null && (
                  <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={turnOff}>Turn off</Button>
                )}
              </>
            )}
            {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
          </div>
        </Sheet>
      )}
    </section>
  );
}
