import type { Headline } from "../../shared/hotWords";

export const hasFirecrawl = () => Boolean(process.env.FIRECRAWL_API_KEY);

/** Headlines from the last day about one topic. Two credits per question. */
export async function headlines(topic: string, limit: number): Promise<Headline[]> {
  const res = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(40_000),
    body: JSON.stringify({ query: topic, limit, sources: ["news"], tbs: "qdr:d", highlights: false }),
  });
  if (!res.ok) throw new Error(`Firecrawl search: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const { data } = (await res.json()) as { data?: { news?: Partial<Headline>[] } };
  return (data?.news ?? []).flatMap(({ title, url }) => (title && url ? [{ title, url }] : []));
}
