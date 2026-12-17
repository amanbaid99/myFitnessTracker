"use client";

import { useEffect } from "react";
import { markRecapSeen } from "@/lib/recap-seen";

/** Opening a workout's recap clears its "Recap ready" label in History. */
export function MarkRecapSeen({ id }: { id: string }) {
  useEffect(() => markRecapSeen(id), [id]);
  return null;
}
