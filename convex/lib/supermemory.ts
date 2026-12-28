import { refusal } from "./refusal";

/** Supermemory keeps what a player shouted in earlier fights. Every player has a space of their own, and nothing crosses over. */

export const hasSupermemory = () => Boolean(process.env.SUPERMEMORY_API_KEY);

/** `mayMiss`: a player nobody knows yet has no space, and that is fine when we search it or delete it. */
async function call(method: "POST" | "DELETE", path: string, body?: object, mayMiss = true): Promise<Response> {
  const res = await fetch(`https://api.supermemory.ai/ns/${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.SUPERMEMORY_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(8000),
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!res.ok && !(mayMiss && res.status === 404)) throw await refusal("Supermemory", res);
  return res;
}

/** The name of a player's space. The key of a player is a secret, so only a hash of it leaves the server. */
export async function spaceOf(playerKey: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`big mouth tapes ${playerKey}`));
  return `fighter_${[...new Uint8Array(hash)]
    .slice(0, 20)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Files one fight. The same id again adds to the same note. */
export const remember = async (space: string, id: string, content: string): Promise<void> =>
  void (await call("POST", `${space}/document`, { id, content }, false));

/** What fits the question best: facts Supermemory has worked out, and the notes themselves. */
export async function recall(space: string, query: string, limit: number): Promise<string[]> {
  const res = await call("POST", `${space}/search`, { query, searchMode: "hybrid", limit });
  if (!res.ok) return [];
  const { results = [] } = (await res.json()) as { results?: { memory?: string; chunk?: string }[] };
  return results.map((r) => r.chunk ?? r.memory ?? "");
}

/** Deletes the space with everything in it. */
export const forgetAll = async (space: string): Promise<void> => void (await call("DELETE", space));
