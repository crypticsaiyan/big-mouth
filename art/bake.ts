/** Bakes the bodies that art/paint.py cut from paintings and writes them to public/looks. Run: npm run sculpt -- anime/rustalot */
import { writeFileSync } from "node:fs";
import { body } from "./kit/body.ts";

const names = process.argv.slice(2);
if (!names.length) throw new Error("Say what to sculpt, for example: npm run sculpt -- anime/rustalot");
for (const name of names) {
  const start = performance.now();
  const model = await body(name);
  writeFileSync(`public/looks/${name}.clay`, await model.save());
  console.log(`  ${((performance.now() - start) / 1000).toFixed(1)} s`);
}
