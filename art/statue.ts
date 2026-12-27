import { Model } from "./kit/model.ts";
import { scan } from "./kit/scan.ts";

/** Poly Haven "Gothic Statue" (CC0), thinned for the web. */
const s = await scan("statue", 9000);
export const sculpt = (): Model => new Model("statue").joint("statue", null, [0, 0, 0]).addMesh("statue", s.mesh, s.uv);
