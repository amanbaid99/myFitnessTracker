"use client";

import { Button } from "@/components/ui/button";
import { resetAnalytics } from "@/lib/analytics";
import { disableReminders } from "@/lib/push-client";

/**
 * Signs out, forgets the account in analytics and stops workout reminders on
 * this device, so the next person on this phone starts fresh.
 */
export function SignOutButton() {
  return (
    <form
      action="/auth/signout"
      method="post"
      className="mt-8"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        resetAnalytics();
        // Never hold sign-out for more than a moment.
        const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
        Promise.race([disableReminders().catch(() => null), timeout]).finally(() => form.submit());
      }}
    >
      <Button type="submit" variant="outline" size="lg" className="w-full">
        Sign out
      </Button>
    </form>
  );
}
