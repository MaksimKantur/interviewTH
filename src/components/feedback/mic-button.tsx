"use client";

import type { useVoiceInput } from "./client";

export function MicButton({ voice }: { voice: ReturnType<typeof useVoiceInput> }) {
  if (!voice.supported) return null;
  return (
    <button
      type="button"
      onClick={voice.toggle}
      aria-label={voice.listening ? "Stop listening" : "Speak instead of typing"}
      title={voice.listening ? "Listening… click to stop" : "Speak instead of typing"}
      className={`rounded-xl px-3 py-2 ${voice.listening ? "animate-pulse bg-rose-600 text-white" : "border border-zinc-200 text-zinc-600 hover:bg-zinc-50"}`}
    >
      🎤
    </button>
  );
}
