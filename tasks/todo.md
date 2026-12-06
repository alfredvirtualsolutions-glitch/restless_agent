# Voice feature
- [x] Add `agent/tools/transcribe_audio.ts` (AI Gateway whisper-1, per eve voice-notes pattern)
- [x] Instruct the agent to transcribe audio attachments first
- [x] Typecheck (tsc --noEmit clean)
- [ ] Optional next: Twilio phone calls (needs numbers + credentials), spoken replies

# Voice conversation (web chat)
- [x] `use-voice-conversation.ts`: browser SpeechRecognition -> send -> wait for turn -> speechSynthesis reply -> listen again
- [x] Mic toggle + status line in `agent-chat.tsx`; README updated
- [x] Typecheck clean; not exercised in a real browser (needs mic)

# AI voices
- [x] `app/api/speak/route.ts`: signed-in only, AI Gateway `generateSpeech`, mp3, 1500 char cap
- [x] Hook plays the AI voice, falls back to browser voice on any failure
- [x] Typecheck clean; route not exercised (needs a signed-in session + gateway)
