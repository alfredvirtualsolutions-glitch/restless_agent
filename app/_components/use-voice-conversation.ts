"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** The slice of the browser Web Speech recognition API this hook uses. */
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult:
    | ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  abort: () => void;
  start: () => void;
}

type RecognitionConstructor = new () => Recognition;

const MAX_SPOKEN_CHARS = 1200;

function recognitionConstructor(): RecognitionConstructor | undefined {
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

/** Drop markdown and code so the voice reads prose, not symbols. */
export function toSpokenText(markdown: string): string {
  const prose = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/[*_~>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return prose.length > MAX_SPOKEN_CHARS ? `${prose.slice(0, MAX_SPOKEN_CHARS)}…` : prose;
}

/** Play audio and resolve when it ends; rejects if it cannot play. */
function playAudio(blob: Blob, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const done = (error?: unknown) => {
      URL.revokeObjectURL(url);
      signal.removeEventListener("abort", onAbort);
      if (error === undefined) resolve();
      else reject(error);
    };
    const onAbort = () => {
      audio.pause();
      done();
    };
    signal.addEventListener("abort", onAbort);
    audio.onended = () => done();
    audio.onerror = () => done(new Error("Audio playback failed"));
    audio.play().catch(done);
  });
}

/** Browser voice, used when the AI voice is unavailable. */
function speakWithBrowser(text: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language || "en-US";
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    signal.addEventListener("abort", () => resolve(), { once: true });
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

/** Speak with the AI voice, falling back to the browser voice on any failure. */
async function speak(text: string, signal: AbortSignal): Promise<void> {
  try {
    const response = await fetch("/api/speak", {
      body: JSON.stringify({ text }),
      headers: { "content-type": "application/json" },
      method: "POST",
      signal,
    });
    if (!response.ok) throw new Error(`Speech request failed (${response.status})`);
    await playAudio(await response.blob(), signal);
  } catch {
    if (!signal.aborted) await speakWithBrowser(text, signal);
  }
}

/**
 * Hands-free voice conversation: listen, send what was said, wait for the agent's turn
 * to finish, read the reply aloud, then listen again.
 */
export function useVoiceConversation({
  busy,
  latestReply,
  onTranscript,
}: {
  readonly busy: boolean;
  /** Text of the newest assistant message. */
  readonly latestReply: string;
  readonly onTranscript: (text: string) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string>();
  const [restartTick, setRestartTick] = useState(0);
  const sawBusy = useRef(false);
  const speechAbort = useRef<AbortController | undefined>(undefined);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  useEffect(() => {
    setSupported(recognitionConstructor() !== undefined && "speechSynthesis" in window);
  }, []);

  const stop = useCallback(() => {
    setEnabled(false);
    setWaiting(false);
    setSpeaking(false);
    sawBusy.current = false;
    speechAbort.current?.abort();
    window.speechSynthesis?.cancel();
  }, []);

  const toggle = useCallback(() => {
    setError(undefined);
    if (enabled) stop();
    else setEnabled(true);
  }, [enabled, stop]);

  // Listen whenever voice mode is on and nothing else holds the floor.
  useEffect(() => {
    if (!enabled || busy || speaking || waiting) return;
    const Ctor = recognitionConstructor();
    if (Ctor === undefined) return;

    const recognition = new Ctor();
    let active = true;
    let heard = false;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = navigator.language || "en-US";
    recognition.onresult = (event) => {
      const text = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (text.length === 0) return;
      heard = true;
      sawBusy.current = false;
      setWaiting(true);
      onTranscriptRef.current(text);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        active = false;
        setError("Microphone access was blocked. Allow it in your browser to use voice.");
        stop();
      }
    };
    recognition.onend = () => {
      setListening(false);
      // Silence or a dropped session: listen again after a beat.
      if (active && !heard) window.setTimeout(() => setRestartTick((tick) => tick + 1), 300);
    };
    try {
      recognition.start();
      setListening(true);
    } catch {
      // Already started; the next restart tick retries.
    }
    return () => {
      active = false;
      recognition.onend = null;
      recognition.abort();
      setListening(false);
    };
  }, [enabled, busy, speaking, waiting, restartTick, stop]);

  // When the turn we started finishes, read the reply aloud.
  useEffect(() => {
    if (!enabled || !waiting) return;
    if (busy) {
      sawBusy.current = true;
      return;
    }
    if (!sawBusy.current) return;
    sawBusy.current = false;
    setWaiting(false);
    const spoken = toSpokenText(latestReply);
    if (spoken.length === 0) return;
    setSpeaking(true);
    const controller = new AbortController();
    speechAbort.current = controller;
    void speak(spoken, controller.signal).finally(() => {
      if (speechAbort.current === controller) speechAbort.current = undefined;
      setSpeaking(false);
    });
  }, [enabled, waiting, busy, latestReply]);

  useEffect(
    () => () => {
      speechAbort.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );

  return { enabled, error, listening, speaking, stop, supported, toggle, waiting };
}
