import { ConvexProvider } from "convex/react";
import { lazy, Suspense } from "react";
import { convex } from "../net/backend";

const Show = lazy(() => import("./Show"));

export function App() {
  const [, page, detail] = location.pathname.split("/");
  return (
    <ConvexProvider client={convex}>
      <Suspense fallback={<div className="loading">Big Mouth</div>}>
        <Show invited={page === "duel" ? detail : undefined} />
      </Suspense>
    </ConvexProvider>
  );
}
