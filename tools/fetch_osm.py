"""Fetch OSM data once (bake time) and cache to data/osm_*.json."""
import json, os, sys, urllib.request, urllib.parse, time
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data')
MIRRORS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.osm.jp/api/interpreter', 'https://overpass.kumi.systems/api/interpreter',
           'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
Q = """[out:json][timeout:180];
(
  way["building"]({b});
  relation["building"]({b});
  way["building:part"]({b});
  way["highway"]({b});
  way["landuse"~"grass|meadow|forest|recreation_ground|village_green"]({b});
  way["leisure"~"park|garden|pitch|track|stadium|playground"]({b});
  relation["leisure"~"park|garden|stadium"]({b});
  way["natural"~"wood|scrub|water|grassland|sand"]({b});
  relation["natural"~"wood|water"]({b});
  way["amenity"~"parking|fountain"]({b});
  node["natural"="tree"]({b});
  way["natural"="tree_row"]({b});
  node["amenity"~"fountain|bar|pub|restaurant|cafe"]({b});
);
out body;
>;
out skel qt;"""
def fetch(name, bbox):
    out = os.path.join(DATA, f'osm_{name}.json')
    if os.path.exists(out) and os.path.getsize(out) > 1000:
        print(name, 'cached'); return
    q = Q.replace('{b}', bbox)
    for m in MIRRORS:
        try:
            req = urllib.request.Request(m, data=urllib.parse.urlencode({'data': q}).encode(),
                                         headers={'User-Agent': 'campus-walk-bake/1.0'})
            raw = urllib.request.urlopen(req, timeout=200).read()
            json.loads(raw)
            open(out, 'wb').write(raw); print(name, len(raw), 'bytes from', m); return
        except Exception as e:
            print('fail', m, e); time.sleep(3)
    sys.exit('all mirrors failed for ' + name)
fetch('core', '33.9895,-81.0370,34.0030,-81.0130')
fetch('stadium', '33.9700,-81.0225,33.9758,-81.0160')
