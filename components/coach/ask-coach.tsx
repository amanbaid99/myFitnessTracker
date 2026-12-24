"use client";

import { useState } from "react";
import { SheetFrame } from "@/components/ui/sheet-frame";
import { MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoachChat, type Message, type Starter } from "./coach-chat";

const WORKOUT_STARTERS: Starter[] = [
  { text: "What should I change next time?" },
  { text: "Explain this analysis" },
  { text: "Was this a good session?" },
];

/**
 * "Ask about this": the coach chat in a sheet, opened from a workout's
 * analysis with that workout as the focus. Closing the sheet ends the chat.
 * The full chat lives on the Coach tab.
 */
export function AskCoach({ workoutId, label = "Ask AI Coach", className }: { workoutId: string; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  return (
    <>
      <Button variant="outline" className={className} onClick={() => setOpen(true)}>
        <MessageCircle /> {label}
      </Button>
      {open && (
        <SheetFrame onClose={() => setOpen(false)} labelledBy="coach-title" className="flex h-[85dvh] flex-col">
            <div className="flex items-center justify-between px-5 pt-4">
              <div>
                <h2 id="coach-title" className="text-lg font-semibold">
                  AI Coach · this workout
                </h2>
                <p className="text-xs text-muted-foreground">AI that reads your logged training. Not medical advice.</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close">
                <X />
              </Button>
            </div>
            <CoachChat
              layout="sheet"
              messages={messages}
              onMessages={setMessages}
              workoutId={workoutId}
              starters={WORKOUT_STARTERS}
            />
          </SheetFrame>
      )}
    </>
  );
}
