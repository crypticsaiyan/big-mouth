import { Component, type ReactNode } from "react";

/**
 * Error reporting. Off when VITE_SENTRY_DSN is not set, and then not even downloaded. Never sends what a player said,
 * their nickname or their key: only what broke, in which part of the show, on what kind of graphics.
 */
const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
type Sentry = typeof import("@sentry/react");

let sentry: Promise<Sentry> | null = null;
/** The first page does not wait for it. Whatever breaks before that is told afterwards. */
function tell(say: (s: Sentry) => void): void {
  if (!dsn) return;
  sentry ??= import("@sentry/react").then((s) => {
    s.init({
      dsn,
      environment: import.meta.env.MODE,
      tracesSampleRate: 0.2,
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
