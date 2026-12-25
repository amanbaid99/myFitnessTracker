import { getSupersets } from "@/lib/supersets";
import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { DataError } from "@/components/data-error";
import { PlanDays } from "@/components/plan-days";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getActivePlan, getLastWorkingSets, getPersonalRecords, getProfile, load } from "@/lib/data";
import { MASK } from "@/lib/mask";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your plan" };

export default async function RoutinesPage() {
  const supabase = await createClient();
  const [profile, result] = await Promise.all([
    getProfile(supabase),
    load(() => Promise.all([getActivePlan(supabase), getLastWorkingSets(supabase), getPersonalRecords(supabase)])),
  ]);

  if (result.error !== null) {
    return (
      <>
        <ScreenHeader eyebrow="Plan" title="Your plan" />
        <DataError message={result.error} />
      </>
    );
  }
  const [active, lastSets, prs] = result.data;

  if (!active) {
    return (
      <>
        <ScreenHeader eyebrow="Plan" title="Your plan" subtitle="No active plan yet." />
        <Button asChild size="lg" className="w-full">
          <Link href="/plans/new">
            <Plus /> Create a workout plan
          </Link>
        </Button>
      </>
    );
  }

  const { plan, routines } = active;
  const pairing=Object.fromEntries(await Promise.all(routines.map(async r=>[r.id,await getSupersets(supabase,"routine",r.id)])));

  return (
    <>
      <header className={`${MASK} mb-6`}>
        <p className="text-eyebrow mb-1 flex min-h-11 items-center pr-14">Active plan</p>
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 break-words text-title">{plan.name}</h1>
          {plan.isCustom && plan.template && <Badge variant="outline">Custom</Badge>}
        </div>
        {/* One action, two quieter links (Aman, 25 Dec). */}
        <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2">
          <Button asChild variant="secondary">
            <Link href={`/plans/${plan.id}`}>
              <Pencil /> Edit plan
            </Link>
          </Button>
          <Button asChild variant="ghost" className="px-3 text-muted-foreground">
            <Link href="/plans">All plans</Link>
          </Button>
          <Button asChild variant="ghost" className="px-3 text-muted-foreground">
            <Link href="/starting-weights">Starting weights</Link>
          </Button>
        </div>
      </header>

      <PlanDays pairing={pairing} allowOptionalStart routines={routines} lastSets={lastSets} prs={prs} units={profile.units} startingWeightsHref="/starting-weights" />
    </>
  );
}
