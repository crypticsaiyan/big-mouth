import { Component, type ReactNode } from "react";

/**
 * Sentry: errors, how long a shout takes to become a weapon, and logs. Off when VITE_SENTRY_DSN is not set, and then not
 * even downloaded. Never sends what a player said, their nickname or their key, so there is no session replay either.
 */
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
type Sentry = typeof import("@sentry/react");

const SHOUT = "shout to weapon";

let sentry: Promise<Sentry> | null = null;
/** The first page does not wait for it. Whatever breaks before that is told afterwards. */
function tell(say: (s: Sentry) => void): void {
  if (!dsn) return;
  sentry ??= import("@sentry/react").then((s) => {
    s.init({
      dsn,
      environment: import.meta.env.MODE,
      release: import.meta.env.VITE_RELEASE as string | undefined,
      dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false },
      // Every shout is measured. Page loads are many and alike, so one in five is enough once real people play.
      tracesSampler: ({ name }) => (import.meta.env.DEV || name === SHOUT ? 1 : 0.2),
      // Convex talks over a socket. No other server should get our headers.
      tracePropagationTargets: [],
      integrations: [s.browserTracingIntegration()],
      beforeBreadcrumb: (crumb) => (crumb.category === "ui.input" || crumb.category === "console" ? null : crumb),
    });
    return s;
  });
  void sentry.then(say).catch(() => {});
}
if (typeof window !== "undefined") window.addEventListener("load", () => setTimeout(() => tell(() => {}), 3000));

type Part = "forge" | "voice" | "interview" | "graphics" | "crowd" | "duel";

/** Something failed but the show went on with a fallback. Worth knowing about all the same. */
export function noteFailure(part: Part, error: unknown, extra: Record<string, string | number | boolean> = {}): void {
  tell((s) => s.withScope((scope) => {
    scope.setTag("part", part);
    scope.setLevel("warning");
    scope.setExtras(extra);
    s.captureException(error instanceof Error ? error : new Error(String(error)));
  }));
}

/** How long a player waited between the shout and the weapon, the number this game lives from. */
export function timeShout(mode: "boss" | "duel", began: number, outcome: string): void {
  const ms = Math.round(performance.now() - began), end = Date.now();
  tell((s) => {
    s.startInactiveSpan({ name: SHOUT, op: "game.shout", forceTransaction: true, startTime: (end - ms) / 1000, attributes: { mode, outcome } }).end(end / 1000);
    s.logger.info(SHOUT, { mode, outcome, ms });
  });
}

/** Tags every later report with where in the show the player is. */
export function markScene(phase: string, bossId: string): void {
  tell((s) => s.setTags({ phase, boss: bossId }));
}

export function crashHandler(error: unknown): void {
  console.error(error);
  tell((s) => s.captureException(error));
}

/** Shows `fallback` when a screen breaks, so nobody looks at a white page. */
export class SafetyNet extends Component<{ fallback: ReactNode; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch(error: unknown): void {
    crashHandler(error);
  }
  override render(): ReactNode {
    return this.state.broken ? this.props.fallback : this.props.children;
  }
}
