"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoachChat, type Message, type Scope, type Starter } from "./coach-chat";

const STARTERS: Starter[] = [
  { text: "How did my last 3 workouts go?", scope: "recent" },
  { text: "What should I focus on this week?", scope: "weeks" },
  { text: "Which lift is progressing best?", scope: "weeks" },
  { text: "Am I training every muscle enough?", scope: "weeks" },
];

// Kept for this browser tab, so switching tabs does not lose the chat.
const STORE = "wt-coach-chat";

/**
 * The Coach tab: a chat about your own training, answered by free AI.
 * No scope switch (Aman, 25 Dec): a typed question reads the last 4 weeks,
 * a starter brings its own scope and the rest of that chat keeps it.
 */
export function CoachScreen() {
  const [restored,setRestored] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [scope, setScope] = useState<Scope>("weeks");

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null") as { messages: Message[]; scope: Scope } | null;
      /* eslint-disable react-hooks/set-state-in-effect -- restoring browser-only state after mount */
      if (saved?.messages?.length) setMessages(saved.messages);
      if (saved?.scope === "recent" || saved?.scope === "weeks") setScope(saved.scope);
      setRestored(true);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      // Nothing saved or storage unavailable.
      setRestored(true);
    }
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ messages, scope }));
    } catch {}
  }, [messages, scope, restored]);

  return (
    <>
      <header className="mb-5">
        <div className="mb-1 flex min-h-11 items-center gap-2 pr-14">
          <p className="text-eyebrow min-w-0 flex-1">Reads your logged training</p>
          {messages.length > 0 && (
            <Button variant="secondary" onClick={() => { setMessages([]); setScope("weeks"); }} className="shrink-0 px-4">
              <RotateCcw /> New chat
            </Button>
          )}
        </div>
        <h1 className="text-title">AI Coach</h1>
        <p className="mt-2 text-sm text-muted-foreground">Not medical advice.</p>
      </header>

      <CoachChat
        layout="page"
        messages={messages}
        onMessages={setMessages}
        scope={scope}
        onScope={setScope}
        starters={STARTERS}
      />
    </>
  );
}
