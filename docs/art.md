# How the art is made

No character is a downloaded 3D model. The game plays in the Blocks look (`src/engine/looks/blocks/`). The town is built in code, brick by brick. The six outfits are sculpted in code too, from rings and curves (`figure/`), so any head goes with any top and any legs. The bosses (`bosses/`) follow the same toy style. The Champion is carved from blended shapes by `art/figures/bake.ts` and stored as one file.

Three earlier looks, Toon, Anime and Legend, are still in the code but not offered to players. In development, `?look=toon` opens one. Their bosses, heroes and crowd started as flat paintings. `art/split.py` cuts a painted sheet into body parts, `art/paint.py` gives each part a depth, and `art/bake.ts` turns the parts into a jointed 3D model. The results are committed in `public/looks`, so the game does not need the `art/` folder to run.

A look is one entry in `src/engine/looks/look.ts` plus a kit with a world, a hero and three bosses. Only the chosen one is downloaded. A look never touches the rules.

Nobody is animated by a recording. Feet are planted in the world and the legs bend to reach them (`src/engine/actors/legs.ts`), joints fold softly (`src/engine/gfx/skin.ts`), and coats and capes are simulated cloth (`src/engine/actors/cloth.ts`). Attack poses are short lists of angles with springs on top.

There are three ways to shade: soft sculpted paint, flat drawn cels with an ink line, and measured materials (`src/engine/gfx/shading/`). Attack effects are drawn by shaders that change twelve times a second, like hand-drawn animation (`src/engine/fx/sheets.ts`).

## Credits for the pictures

- Paintings were generated with GPT Astra 6.3 for this project.
- Legend, one of the three earlier looks, uses surface scans, a sky photograph and one statue from Poly Haven (CC0).
