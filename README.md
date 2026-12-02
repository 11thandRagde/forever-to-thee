# Forever to Thee

An unofficial, walkable University of South Carolina (Columbia) in the browser: the Horseshoe, Thomas Cooper
Library and its reflecting-pool fountain, Williams-Brice Stadium, the Salty Nut Cafe in Five Points, and 30
gamecocks to find. Not affiliated with or endorsed by the university.

## Run
    python3 tools/serve.py 8123      # then open http://localhost:8123

Controls: WASD move, Shift run, Space jump, drag or click to look, wheel zoom, M map (click a pin to travel),
Esc menu. On a phone: left thumb moves, right thumb looks.

## Rebuild the map data
    python3 tools/fetch_osm.py       # one cached Overpass request per area
    python3 tools/bake.py            # writes data/world.json

## Publish
    sh tools/build.sh                # writes dist/ (about 1.3 MB); upload that folder to any static host

## What is real and what is not
- Building footprints, streets, paths, lawns and mapped trees come from OpenStreetMap; terrain from elevation tiles.
- Williams-Brice Stadium really sits about 2.8 km south of the Horseshoe. Here it is moved to just below Blossom
  Street, on request; the buildings that stand there in reality are removed and "Gamecock Walk" is invented.
- Landmark models are simplified and built from memory of the places plus public descriptions, not from surveyed
  drawings. Building heights and facade styles away from the landmarks are estimates.

## Credits
- Map data (c) OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright. `data/world.json` is a
  derived database under the same licence.
- Elevation: AWS Terrain Tiles (in the US derived from USGS 3DEP, public domain).
- three.js (MIT), loaded from jsDelivr.
