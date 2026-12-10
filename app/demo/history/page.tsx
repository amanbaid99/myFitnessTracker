import { DemoNav } from "@/components/demo-nav";
import { HistoryTimeline } from "@/components/history/history-timeline";
import { MonthCalendar } from "@/components/history/month-calendar";
import { ScreenHeader } from "@/components/screen-header";
import { demoHistory } from "@/lib/demo";
export default function Page() {
  return <main className="mx-auto min-h-dvh w-full max-w-lg px-4 py-5">
    <DemoNav current="history"/>
    <ScreenHeader title="History" subtitle="Preview with sample workouts. Nothing is saved." />
    {(() => { const workouts = demoHistory(); return <><MonthCalendar demo workouts={workouts} /><HistoryTimeline demo workouts={workouts} /></>; })()}
  </main>;
}
