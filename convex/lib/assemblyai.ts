/** Everything we ask AssemblyAI for: live speech tokens, quick language model answers, and boss voices. */

const apiKey = () => {
  const key = process.env.ASSEMBLYAI_API_KEY;
  if (!key) throw new Error("ASSEMBLYAI_API_KEY is not set");
  return key;
};

export const hasAssemblyAI = () => Boolean(process.env.ASSEMBLYAI_API_KEY);

/** One-minute, one-session pass so the browser can open the live speech socket itself. The real key never leaves here. */
export async function mintSpeechToken(): Promise<string> {
  const res = await fetch("https://token.assemblyai.com/v1/token", {
    method: "POST",
    headers: { Authorization: apiKey(), "Content-Type": "application/json" },
    body: JSON.stringify({
      product: "streaming",
      expires_in_seconds: 60,
      max_session_duration_seconds: 900,
      access: { tts: { enabled: false }, speech_to_speech: { enabled: false }, llm_gateway: { enabled: false } },
    }),
  });
  if (!res.ok) throw new Error(`AssemblyAI token: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { token: string }).token;
}

interface Ask {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  temperature: number;
  timeoutMs: number;
}

/** AssemblyAI LLM Gateway, same key as the speech. */
export async function ask({ model, system, user, maxTokens, temperature, timeoutMs }: Ask): Promise<string> {
  const res = await fetch("https://llmgw.us.assemblyai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: apiKey(), "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({ model, temperature, max_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
  });
  if (!res.ok) throw new Error(`AssemblyAI gateway: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message.content ?? "";
}

/** Speech for a whole script as one MP3, plus its exact length for subtitles. */
export async function speak(text: string, voiceId: string): Promise<{ audio: Blob; seconds: number }> {
  const res = await fetch("https://tts.us.assemblyai.com/v1/speech", {
    method: "POST",
    headers: { Authorization: apiKey(), "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ text, voice_id: voiceId, encoding: "mp3", stream: false }),
  });
  if (!res.ok) throw new Error(`AssemblyAI speech: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const audio = new Blob([await res.arrayBuffer()], { type: "audio/mpeg" });
  const ms = Number(res.headers.get("X-TTS-Audio-Duration-Ms"));
  return { audio, seconds: ms > 0 ? ms / 1000 : text.length / 14 };
}
