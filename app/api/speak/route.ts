import { experimental_generateSpeech as generateSpeech } from "ai";
import { auth } from "@/lib/auth";

// Low-latency AI voice through the AI Gateway, so it needs no extra API key.
const SPEECH_MODEL = process.env.SPEECH_MODEL ?? "elevenlabs/eleven-flash-v2.5";
const MAX_CHARS = 1500;

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const body = (await request.json().catch(() => undefined)) as { text?: unknown } | undefined;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, MAX_CHARS) : "";
  if (text.length === 0) return new Response("Missing text", { status: 400 });

  try {
    const { audio } = await generateSpeech({
      abortSignal: request.signal,
      model: SPEECH_MODEL,
      outputFormat: "mp3",
      text,
    });
    return new Response(audio.uint8Array as BodyInit, {
      headers: { "cache-control": "no-store", "content-type": audio.mediaType ?? "audio/mpeg" },
    });
  } catch {
    return new Response("Speech generation failed", { status: 502 });
  }
}
