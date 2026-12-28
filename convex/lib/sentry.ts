/** Sentry for the server half, over plain HTTP. Off without SENTRY_DSN. Only our own error texts go out, never a player's words. */

function target() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  const { username: key, host, pathname } = new URL(dsn);
  return { key, api: `https://${host}/api${pathname}` };
}
const environment = () => process.env.SENTRY_ENVIRONMENT ?? "development";

/** Sentry answers with an error status when it drops something, for example over quota. */
async function post(url: string, init: { headers: Record<string, string>; body: string }): Promise<void> {
  const res = await fetch(url, { method: "POST", signal: AbortSignal.timeout(8000), ...init });
  if (!res.ok) throw new Error(`Sentry: ${res.status}`);
}

/** One error as an issue, in the same project as the errors of the browser. */
export async function sendIssue(part: string, message: string): Promise<void> {
  const to = target();
  if (!to) return;
  const event = {
    event_id: crypto.randomUUID().replaceAll("-", ""),
    timestamp: Date.now() / 1000,
    platform: "javascript",
    level: "warning",
    environment: environment(),
    tags: { part, side: "convex" },
    fingerprint: [part, message.replace(/\d+/g, "#").slice(0, 60)],
    exception: { values: [{ type: `${part} failed`, value: message }] },
  };
  const envelope = [{ event_id: event.event_id }, { type: "event" }, event].map((line) => JSON.stringify(line)).join("\n");
  await post(`${to.api}/envelope/?sentry_version=7&sentry_key=${to.key}`, {
    headers: { "Content-Type": "application/x-sentry-envelope" },
    body: envelope,
  });
}

/** Tells Sentry Crons how a scheduled job went. A job that stops coming raises an alarm there. */
export async function checkIn(job: string, crontab: string, status: "ok" | "error"): Promise<void> {
  const to = target();
  if (!to || environment() !== "production") return;
  const monitor_config = { schedule: { type: "crontab", value: crontab }, checkin_margin: 60, max_runtime: 10, timezone: "UTC" };
  await post(`${to.api}/cron/${job}/${to.key}/`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, environment: environment(), monitor_config }),
  });
}
