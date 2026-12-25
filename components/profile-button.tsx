"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * The round initials button in the top-right of every tab screen. It opens
 * Settings, which used to be a bottom tab.
 */
export function ProfileButton({ initials, label }: { initials: string; label: string }) {
  const active = usePathname().startsWith("/settings");
  return (
    <Link
      href="/settings"
      aria-label={`Profile and settings for ${label}`}
      aria-current={active ? "page" : undefined}
      data-guide="profile"
      className={cn(
        "flex size-11 items-center justify-center rounded-full text-sm font-semibold tracking-wide",
        // Ascent avatar: an ink circle with the initials (Aman, 25 Dec).
        active ? "bg-primary text-primary-foreground" : "bg-foreground text-background active:opacity-90",
      )}
    >
      {initials}
    </Link>
  );
}
