import { ConvexProvider } from "convex/react";
import { lazy, Suspense } from "react";
import { convex } from "../net/backend";

// Phones in the crowd never download the 3D engine.
const Show = lazy(() => import("./Show"));
const Wall = lazy(() => import("../pages/Wall"));
const Crowd = lazy(() => import("../pages/Crowd"));

export function App() {
  const [, page, detail] = location.pathname.split("/");
  return (
    <ConvexProvider client={convex}>
      <Suspense fallback={<div className="loading">Big Mouth</div>}>
        {page === "wall" ? <Wall /> : page === "crowd" ? <Crowd code={detail ?? ""} /> : <Show invited={page === "duel" ? detail : undefined} />}
      </Suspense>
    </ConvexProvider>
  );
}
