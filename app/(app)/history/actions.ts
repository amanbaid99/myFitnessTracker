"use server";

import { getBodyweightOnly, getHistoryDetails } from "@/lib/history-data";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Set counts and recap status for the next batch of History rows. Owner RLS limits it to the caller's workouts. */
export async function loadHistoryDetails(ids: string[]): Promise<{ details: [string, { workingSets: number; recapReady: boolean }][]; unavailable: boolean }> {
  const valid = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && UUID.test(id)).slice(0, 60) : [];
  if (!valid.length) return { details: [], unavailable: false };
  const { details, unavailable } = await getHistoryDetails(await createClient(), valid);
  return { details: [...details], unavailable };
}

/** Which of a month's workouts were bodyweight only, for the calendar's BW days. Empty when the read fails. */
export async function loadBodyweightOnly(ids: string[]): Promise<string[]> {
  const valid = Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && UUID.test(id)).slice(0, 62) : [];
  if (!valid.length) return [];
  try {
    return await getBodyweightOnly(await createClient(), valid);
  } catch {
    return [];
  }
}
