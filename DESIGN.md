# Forever to Thee — design

An unofficial, walkable University of South Carolina (Columbia). Name from the alma mater.

## Answers (user's words)
- **Campus:** University of South Carolina.
- **Landmarks:** "the horseshoe, library, fountain, and Williams-Brice stadium", later "Include the Salty Nut bar too".
  Read as: The Horseshoe, Thomas Cooper Library, the Reflection Pool fountain in front of it, Williams-Brice Stadium,
  Salty Nut Cafe (Five Points).
- **Stadium:** "make williams-brice closer even if it's unrealistic" → moved ~2.1 km north to sit just south of
  Blossom Street; real buildings in that precinct are removed.
- **Look and feel:** "realistic, like campus".
- **Signature:** "Include gamecocks/roosters walking around campus".
- **Phones:** "idk your pick" → yes, touch controls.
- **Host:** "use a free static host".
- **What the player does:** not answered; default is walking/exploring, plus finding every gamecock.

## Reading of the look
Natural daylight, real sky model, soft shadows, real materials drawn procedurally (no photos): red brick with
limestone trim, buff/cream painted brick with dark green shutters on the Horseshoe, white marble and glass at
Thomas Cooper, brick walks, deep green live oaks, palmettos. Accent: garnet `#73000a` and black.

| Use | Colour |
|---|---|
| Red brick | `#8e4a38` |
| Horseshoe buff | `#d8c59a` |
| Limestone / trim | `#e9e2d0` |
| Marble (library) | `#f1efe8` |
| Roof slate | `#4d5157` |
| Lawn | `#5d8a3c` |
| Brick walk | `#9a5b45` |
| Garnet accent | `#73000a` |

## World
- Origin (0,0,0): centre of the Horseshoe, 33.99832 N, -81.02846 E. +x east, +z south, metres.
- Bounds: x -800..1430, z -520..1100 (Assembly St to Five Points, Gervais St to below Blossom St).
- Stadium centre moved to (150, 860).
- Data: OpenStreetMap (ODbL); elevation from AWS Terrain Tiles (USGS 3DEP derived).
