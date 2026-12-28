import { refusal } from "./refusal";

/** Everything we ask AssemblyAI for: live speech tokens and quick language model answers. */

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
  if (!res.ok) throw await refusal("AssemblyAI token", res);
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
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw await refusal("AssemblyAI gateway", res);
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message.content ?? "";
}
