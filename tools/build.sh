#!/bin/sh
# Copies only what the site needs into dist/ (no raw OSM dumps, DEM tiles or tools). Upload dist/ to any static host.
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/data
cp index.html dist/ && cp -R src dist/src && cp data/world.json dist/data/
if ls dist | grep -qE 'tools|labs'; then echo "dev files leaked into dist" >&2; exit 1; fi
du -sh dist
