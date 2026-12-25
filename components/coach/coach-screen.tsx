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
      <header className="mb-4 flex items-start justify-between gap-3 pr-14">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">AI Coach</h1>
          <p className="mt-1 text-sm text-muted-foreground">AI that reads your logged training. Not medical advice.</p>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" size="icon" onClick={() => { setMessages([]); setScope("weeks"); }} aria-label="New chat" className="-mr-2 shrink-0">
            <RotateCcw />
          </Button>
        )}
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
