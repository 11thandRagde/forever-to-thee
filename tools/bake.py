"""Bake OSM + elevation into data/world.json (local metres, +x east, +z south, origin = Horseshoe)."""
import json, math, os, random, struct, zlib, urllib.request, collections, statistics
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', 'data')
LAT0, LON0 = 33.99832, -81.02846
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
def proj(lat, lon): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)
BOUNDS = (-800.0, -520.0, 1430.0, 1100.0)          # x0,z0,x1,z1 of the playable world
STAD_C = (150.0, 860.0)                             # where Williams-Brice is moved to (really ~2.8 km south)
PREC = (-110.0, 640.0, 420.0, 1090.0)               # stadium precinct: real features removed here
random.seed(1801)

def load(name):
    els = json.load(open(os.path.join(DATA, f'osm_{name}.json')))['elements']
    nodes = {e['id']: proj(e['lat'], e['lon']) for e in els if e['type'] == 'node'}
    ways = {e['id']: e for e in els if e['type'] == 'way'}
    return els, nodes, ways

def area(r): return 0.5 * sum(r[i][0]*r[(i+1) % len(r)][1] - r[(i+1) % len(r)][0]*r[i][1] for i in range(len(r)))
def centroid(r): return (sum(p[0] for p in r)/len(r), sum(p[1] for p in r)/len(r))
def dp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dz = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dz) or 1e-9
    md, mi = 0, 0
    for i in range(1, len(pts)-1):
        d = abs((pts[i][0]-a[0])*dz - (pts[i][1]-a[1])*dx) / L
        if d > md: md, mi = d, i
    if md <= eps: return [a, b]
    return dp(pts[:mi+1], eps)[:-1] + dp(pts[mi:], eps)
def simp_ring(r, eps):
    if r[0] == r[-1]: r = r[:-1]
    if len(r) < 4: return r
    # split at the two farthest-apart points so DP works on a closed ring
    j = max(range(len(r)), key=lambda i: (r[i][0]-r[0][0])**2 + (r[i][1]-r[0][1])**2)
    out = dp(r[:j+1], eps)[:-1] + dp(r[j:] + [r[0]], eps)[:-1]
    return out if len(out) >= 3 else r
def pip(x, z, r):
    c = False; n = len(r); j = n-1
    for i in range(n):
        xi, zi = r[i]; xj, zj = r[j]
        if (zi > z) != (zj > z) and x < (xj-xi)*(z-zi)/(zj-zi)+xi: c = not c
        j = i
    return c
def in_rect(p, R): return R[0] <= p[0] <= R[2] and R[1] <= p[1] <= R[3]
def dm(pts): return [round(v*10) for p in pts for v in p]
def num(s, d=None):
    try: return float(str(s).replace('m', '').split()[0])
    except Exception: return d

els, nodes, ways = load('core')
def way_pts(w): return [nodes[i] for i in w['nodes'] if i in nodes]
def rel_ring(e):
    segs = [list(ways[m['ref']]['nodes']) for m in e.get('members', []) if m['type'] == 'way' and m.get('role') != 'inner' and m['ref'] in ways]
    if not segs: return None
    ring = segs.pop(0)
    while segs and ring[0] != ring[-1]:
        for i, s in enumerate(segs):
            if s[0] == ring[-1]: ring += s[1:]; segs.pop(i); break
            if s[-1] == ring[-1]: ring += s[::-1][1:]; segs.pop(i); break
        else: break
    return [nodes[i] for i in ring if i in nodes]

buildings, roads, areas, trees, fountains, pois = [], [], [], [], [], {}
salty_node = None
ROADW = {'motorway': 14, 'trunk': 14, 'primary': 13, 'secondary': 11, 'tertiary': 9, 'residential': 7.5, 'unclassified': 7,
         'service': 4.5, 'living_street': 6, 'pedestrian': 7, 'footway': 2.4, 'path': 1.8, 'cycleway': 2.4, 'steps': 2.4, 'track': 3}
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'node':
        p = nodes[e['id']]
        if t.get('natural') == 'tree': trees.append([p[0], p[1], -1])
        if t.get('amenity') == 'fountain': fountains.append(p)
        if t.get('name') == 'Salty Nut Cafe': salty_node = p
        continue
    ring = way_pts(e) if e['type'] == 'way' else rel_ring(e)
    if not ring or len(ring) < 2: continue
    closed = e['type'] == 'relation' or e['nodes'][0] == e['nodes'][-1]
    if 'building' in t and closed and t['building'] not in ('roof', 'construction'):
        r = simp_ring(ring, 0.5)
        if len(r) < 3: continue
        a = area(r)
        if abs(a) < 12: continue
        if a < 0: r = r[::-1]           # consistent winding
        c = centroid(r)
        if in_rect(c, PREC): continue
        lv = num(t.get('building:levels')); h = num(t.get('height'))
        bt = t['building']
        if h is None:
            if lv: h = lv * 3.7 + 1.5
            elif bt in ('house', 'detached', 'semidetached_house', 'residential'): h = 7
            elif bt in ('shed', 'kiosk', 'carport', 'garage', 'garages'): h = 3.5
            else: h = min(6 + math.sqrt(abs(a)) / 6, 19) if abs(a) > 250 else 5.5
        buildings.append({'id': e['id'], 'n': t.get('name', ''), 't': bt, 'h': round(h, 1), 'lv': int(lv or max(1, round((h-1.5)/3.7))),
                          'rs': t.get('roof:shape', ''), 'am': t.get('amenity', '') or t.get('shop', ''), 'r': r})
        continue
    if 'highway' in t and e['type'] == 'way':
        hw = t['highway']
        if hw not in ROADW: 
            if hw.endswith('_link'): hw = 'tertiary'
            else: continue
        if t.get('footway') == 'crossing' and False: continue
        w = num(t.get('width')) or ROADW[hw]
        if hw in ('primary', 'secondary', 'tertiary') and num(t.get('lanes')): w = max(w, num(t['lanes']) * 3.3 + 1)
        pts = dp(ring, 0.4)
        # split where it runs through the stadium precinct
        run = []
        for p in pts + [None]:
            if p is None or in_rect(p, PREC):
                if len(run) > 1: roads.append({'c': hw, 'w': round(w, 1), 'n': t.get('name', ''), 's': 'crossing' if t.get('footway') == 'crossing' else t.get('surface', ''), 'p': run})
                run = []
            else: run.append(p)
        continue
    if closed:
        kind = None
        if t.get('natural') == 'water' or t.get('amenity') == 'fountain': kind = 'water'
        elif t.get('leisure') == 'pitch': kind = 'pitch'
        elif t.get('leisure') in ('park', 'garden', 'playground'): kind = 'park'
        elif t.get('landuse') in ('grass', 'meadow', 'village_green', 'recreation_ground') or t.get('natural') == 'grassland': kind = 'grass'
        elif t.get('landuse') == 'forest' or t.get('natural') in ('wood', 'scrub'): kind = 'wood'
        elif t.get('amenity') == 'parking' and t.get('parking', 'surface') == 'surface': kind = 'parking'
        elif t.get('natural') == 'sand': kind = 'sand'
        if kind:
            r = simp_ring(ring, 0.3 if kind == 'water' else 0.8)
            if len(r) >= 3 and abs(area(r)) > 4 and not in_rect(centroid(r), PREC):
                areas.append({'k': kind, 'n': t.get('name', ''), 'sp': t.get('sport', ''), 'id': e['id'], 'r': r})
    elif t.get('natural') == 'tree_row':
        for i in range(len(ring)-1):
            a, b = ring[i], ring[i+1]; L = math.hypot(b[0]-a[0], b[1]-a[1]); n = max(1, int(L/9))
            for k in range(n): trees.append([a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n, -1])

# ---- landmarks ----
def find_b(name): return next(b for b in buildings if b['n'] == name)
hs = next(a for a in areas if a['n'] == 'The Horseshoe')
pool = next(a for a in areas if a['n'] == 'Reflection Pool')
pois['horseshoe'] = dm(hs['r']); pois['pool'] = dm(pool['r'])
pois['poolJets'] = dm([f for f in fountains if pip(f[0], f[1], pool['r']) or math.dist(f, centroid(pool['r'])) < 40])
pois['library'] = find_b('Thomas Cooper Library')['id']
# Salty Nut: the building holding (or nearest to) the cafe node
sb = min(buildings, key=lambda b: 0 if pip(salty_node[0], salty_node[1], b['r']) else math.dist(centroid(b['r']), salty_node))
sb['n'] = sb['n'] or 'Salty Nut Cafe'; pois['saltyNut'] = sb['id']; pois['saltyNode'] = dm([salty_node])
print('salty nut building', sb['id'], sb['t'], sb['h'], round(area(sb['r'])), [tuple(round(v) for v in p) for p in sb['r']], 'node', salty_node)
# Stadium: real pitch + outline, moved next to campus
sels, snodes, sways = load('stadium')
for e in sels:
    t = e.get('tags', {})
    if e['type'] == 'way' and t.get('name') == 'Williams-Brice Stadium':
        r = [snodes[i] for i in e['nodes']][:-1]
        if t.get('leisure') == 'pitch': pitch = r
        else: outline = r
pc = centroid(pitch); d = (STAD_C[0]-pc[0], STAD_C[1]-pc[1])
mv = lambda r: [(p[0]+d[0], p[1]+d[1]) for p in r]
pois['pitch'] = dm(mv(simp_ring(pitch, 0.3))); pois['stadium'] = dm(mv(simp_ring(outline, 1.0))); pois['precinct'] = list(PREC)
xs = [p[0] for p in mv(outline)]; zs = [p[1] for p in mv(outline)]
print('stadium moved by', [round(v) for v in d], 'outline bbox', round(min(xs)), round(min(zs)), round(max(xs)), round(max(zs)), 'pitch pts', len(pitch))
print('horseshoe bbox', [round(v) for v in (min(p[0] for p in hs['r']), min(p[1] for p in hs['r']), max(p[0] for p in hs['r']), max(p[1] for p in hs['r']))])

# ---- elevation (AWS Terrain Tiles, terrarium encoding; US data derives from USGS 3DEP) ----
def png_rgb(raw):
    assert raw[:8] == b'\x89PNG\r\n\x1a\n'; pos = 8; idat = b''
    while pos < len(raw):
        ln, typ = struct.unpack('>I4s', raw[pos:pos+8]); body = raw[pos+8:pos+8+ln]; pos += 12+ln
        if typ == b'IHDR': w, h, bd, ct = struct.unpack('>IIBB', body[:10]); bpp = {2: 3, 6: 4}[ct]
        elif typ == b'IDAT': idat += body
    d = zlib.decompress(idat); st = w*bpp; out = bytearray(); prev = bytearray(st); p = 0
    for _ in range(h):
        f = d[p]; line = bytearray(d[p+1:p+1+st]); p += 1+st
        for i in range(st):
            a = line[i-bpp] if i >= bpp else 0; b = prev[i]; c = prev[i-bpp] if i >= bpp else 0
            if f == 1: line[i] = (line[i]+a) & 255
            elif f == 2: line[i] = (line[i]+b) & 255
            elif f == 3: line[i] = (line[i]+(a+b)//2) & 255
            elif f == 4:
                pa, pb, pc_ = abs(b-c), abs(a-c), abs(a+b-2*c)
                line[i] = (line[i]+(a if pa <= pb and pa <= pc_ else b if pb <= pc_ else c)) & 255
        out += line; prev = line
    return w, h, bpp, out
Z = 15; tiles = {}
def tile(tx, ty):
    if (tx, ty) not in tiles:
        fn = os.path.join(DATA, f'dem_{Z}_{tx}_{ty}.png')
        if not os.path.exists(fn):
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png'
            open(fn, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'campus-walk-bake/1.0'}), timeout=60).read())
        tiles[(tx, ty)] = png_rgb(open(fn, 'rb').read())
    return tiles[(tx, ty)]
def elev_px(gx, gy):
    tx, ty = int(gx // 256), int(gy // 256); w, h, bpp, px = tile(tx, ty); i = (int(gy) % 256 * w + int(gx) % 256) * bpp
    return px[i]*256 + px[i+1] + px[i+2]/256 - 32768
def elev(x, z):
    lat = LAT0 - z/KZ; lon = LON0 + x/KX; n = 2**Z * 256
    gx = (lon+180)/360*n - 0.5; gy = (1 - math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n - 0.5
    fx, fy = gx-math.floor(gx), gy-math.floor(gy); gx, gy = math.floor(gx), math.floor(gy)
    return (elev_px(gx, gy)*(1-fx) + elev_px(gx+1, gy)*fx)*(1-fy) + (elev_px(gx, gy+1)*(1-fx) + elev_px(gx+1, gy+1)*fx)*fy
STEP = 8; GX0, GZ0 = BOUNDS[0]-200, BOUNDS[1]-200
NX = int((BOUNDS[2]-BOUNDS[0]+400)/STEP)+1; NZ = int((BOUNDS[3]-BOUNDS[1]+400)/STEP)+1
try:
    H = [[elev(GX0+i*STEP, GZ0+j*STEP) for i in range(NX)] for j in range(NZ)]
    for _ in range(2):   # light blur: the source is ~10 m data
        H = [[sum(H[min(NZ-1, max(0, j+b))][min(NX-1, max(0, i+a))] for a in (-1, 0, 1) for b in (-1, 0, 1))/9 for i in range(NX)] for j in range(NZ)]
except Exception as ex:
    print('DEM failed, flat world:', ex); H = [[0.0]*NX for _ in range(NZ)]
def hgrid(x, z):
    fx = min(NX-1.001, max(0, (x-GX0)/STEP)); fz = min(NZ-1.001, max(0, (z-GZ0)/STEP)); i, j = int(fx), int(fz); fx -= i; fz -= j
    return (H[j][i]*(1-fx)+H[j][i+1]*fx)*(1-fz) + (H[j+1][i]*(1-fx)+H[j+1][i+1]*fx)*fz
# flatten the stadium precinct to one pad, blended over 70 m
pad = statistics.median(hgrid(x, PREC[1]+10) for x in range(int(PREC[0]), int(PREC[2]), 20))
for j in range(NZ):
    for i in range(NX):
        x, z = GX0+i*STEP, GZ0+j*STEP
        dd = max(PREC[0]-x, x-PREC[2], PREC[1]-z, z-PREC[3], 0)
        k = max(0, 1-dd/70); k = k*k*(3-2*k); H[j][i] = H[j][i]*(1-k) + pad*k
h0 = hgrid(0, 0); H = [[v-h0 for v in row] for row in H]
print('terrain range', round(min(map(min, H)), 1), round(max(map(max, H)), 1), 'grid', NX, NZ)
for b in buildings:
    hs_ = sorted(hgrid(p[0], p[1]) for p in b['r']); b['y'] = round(hs_[len(hs_)//2], 2); b['ylo'] = round(hs_[0], 2)

# ---- trees: mapped ones + scattered where a campus has them ----
CELL = 40; bgrid = collections.defaultdict(list)
for b in buildings:
    xs = [p[0] for p in b['r']]; zs = [p[1] for p in b['r']]
    for cx in range(int(min(xs)//CELL)-1, int(max(xs)//CELL)+2):
        for cz in range(int(min(zs)//CELL)-1, int(max(zs)//CELL)+2): bgrid[(cx, cz)].append(b)
def near_building(x, z, m=3.0):
    for b in bgrid.get((int(x//CELL), int(z//CELL)), []):
        if pip(x, z, b['r']): return True
        r = b['r']
        for i in range(len(r)):
            if seg_d(x, z, r[i], r[(i+1) % len(r)]) < m: return True
    return False
def seg_d(x, z, a, b):
    dx, dz = b[0]-a[0], b[1]-a[1]; L2 = dx*dx+dz*dz or 1e-9; t = max(0, min(1, ((x-a[0])*dx+(z-a[1])*dz)/L2))
    return math.hypot(x-a[0]-dx*t, z-a[1]-dz*t)
rgrid = collections.defaultdict(list)
for r in roads:
    for i in range(len(r['p'])-1):
        a, b = r['p'][i], r['p'][i+1]
        for cx in range(int(min(a[0], b[0])//CELL)-1, int(max(a[0], b[0])//CELL)+2):
            for cz in range(int(min(a[1], b[1])//CELL)-1, int(max(a[1], b[1])//CELL)+2): rgrid[(cx, cz)].append((a, b, r['w']/2))
def on_road(x, z, m=1.2): return any(seg_d(x, z, a, b) < hw+m for a, b, hw in rgrid.get((int(x//CELL), int(z//CELL)), []))
hard = [a for a in areas if a['k'] in ('water', 'pitch', 'parking')]
def blocked(x, z, m=3.0):
    return not in_rect((x, z), BOUNDS) or in_rect((x, z), PREC) or near_building(x, z, m) or on_road(x, z) or any(pip(x, z, a['r']) for a in hard)
tgrid = collections.defaultdict(list); out_trees = []
def add_tree(x, z, kind, s, gap):
    c = (int(x//12), int(z//12))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            if any(math.hypot(x-t[0], z-t[1]) < gap for t in tgrid[(c[0]+a, c[1]+b)]): return False
    tgrid[c].append((x, z)); out_trees.append((x, z, kind, s)); return True
# kinds: 0 live oak (wide), 1 tall shade tree, 2 loblolly pine, 3 palmetto, 4 crepe myrtle
HSC = ((min(p[0] for p in hs['r'])+max(p[0] for p in hs['r']))/2, (min(p[1] for p in hs['r'])+max(p[1] for p in hs['r']))/2)
for x, z, _ in trees:
    if in_rect((x, z), BOUNDS) and not in_rect((x, z), PREC) and not near_building(x, z, 1.0):
        if not (pip(x, z, hs['r']) and math.hypot(x-HSC[0], z-HSC[1]) < 17): add_tree(x, z, 0 if pip(x, z, hs['r']) else random.choice([0, 1, 1, 1, 4]), random.uniform(0.8, 1.2), 3)
for a in areas:
    if a['k'] not in ('park', 'grass', 'wood'): continue
    r = a['r']; A = abs(area(r)); xs = [p[0] for p in r]; zs = [p[1] for p in r]
    is_hs = a is hs
    dens = 1/170 if is_hs else 1/60 if a['k'] == 'wood' else 1/330
    for _ in range(int(A*dens*3)+1):
        x, z = random.uniform(min(xs), max(xs)), random.uniform(min(zs), max(zs))
        if not pip(x, z, r) or blocked(x, z, 4): continue
        if is_hs:
            if math.hypot(x-(min(xs)+max(xs))/2, z-(min(zs)+max(zs))/2) > 17: add_tree(x, z, 0, random.uniform(1.0, 1.4), 17)
        else: add_tree(x, z, random.choice([0, 1, 1, 2, 2, 4]) if a['k'] != 'wood' else random.choice([1, 2, 2]), random.uniform(0.75, 1.25), 8)
for r in roads:   # street trees: Columbia's streets are lined with oaks
    if r['c'] not in ('residential', 'tertiary', 'secondary', 'pedestrian', 'unclassified'): continue
    off = r['w']/2 + 3.2; acc = random.uniform(0, 14)
    for i in range(len(r['p'])-1):
        a, b = r['p'][i], r['p'][i+1]; L = math.hypot(b[0]-a[0], b[1]-a[1])
        if L < 1: continue
        nx, nz = -(b[1]-a[1])/L, (b[0]-a[0])/L
        while acc < L:
            for sgn in (1, -1):
                if random.random() < 0.62:
                    x, z = a[0]+(b[0]-a[0])*acc/L+nx*off*sgn, a[1]+(b[1]-a[1])*acc/L+nz*off*sgn
                    if not blocked(x, z, 2.0):
                        k = 3 if (r['c'] == 'pedestrian' and random.random() < 0.5) else random.choice([0, 1, 1, 1, 4])
                        add_tree(x, z, k, random.uniform(0.8, 1.2), 7)
            acc += random.uniform(13, 20)
        acc -= L
pc_ = centroid(pool['r'])   # palmettos flanking the reflection pool
for p in pool['r']:
    for k in (4.5,):
        dx, dz = p[0]-pc_[0], p[1]-pc_[1]; L = math.hypot(dx, dz)
        x, z = p[0]+dx/L*k, p[1]+dz/L*k
        if not near_building(x, z, 1.5): add_tree(x, z, 3, random.uniform(0.9, 1.15), 5)
so = mv(outline)
for _ in range(900):   # stadium precinct: trees on the lawn outside the apron, clear of the promenade
    x, z = random.uniform(PREC[0], PREC[2]), random.uniform(PREC[1], PREC[3])
    if pip(x, z, so) or min(seg_d(x, z, so[i], so[(i+1) % len(so)]) for i in range(len(so))) < 46: continue
    if abs(x - STAD_C[0]) < 11 and z < 760: continue
    add_tree(x, z, random.choice([0, 1, 1, 2, 3]), random.uniform(0.8, 1.2), 10)
for z in range(650, 730, 13):
    for sx in (-9.5, 9.5): add_tree(STAD_C[0] + sx, z, 3, 1.05, 4)
print('trees', len(out_trees), collections.Counter(t[2] for t in out_trees))

# ---- places (for banners + map labels) ----
places = [{'n': a['n'], 'x': round(centroid(a['r'])[0]), 'z': round(centroid(a['r'])[1]), 'r': round(math.sqrt(abs(area(a['r']))/math.pi))} for a in areas if a['n'] and a['k'] in ('park', 'water')]
places += [{'n': b['n'], 'x': round(centroid(b['r'])[0]), 'z': round(centroid(b['r'])[1]), 'r': round(math.sqrt(area(b['r'])/math.pi)+10), 'b': 1} for b in buildings if b['n'] and area(b['r']) > 500]
places.append({'n': 'Williams-Brice Stadium', 'x': STAD_C[0], 'z': STAD_C[1], 'r': 190})
places.append({'n': 'Five Points', 'x': 1010, 'z': -190, 'r': 170})
world = {
    'origin': [LAT0, LON0], 'bounds': BOUNDS, 'stadiumCentre': STAD_C,
    'grid': {'x0': GX0, 'z0': GZ0, 'step': STEP, 'nx': NX, 'nz': NZ, 'h': [round(v*100) for row in H for v in row]},
    'buildings': [{**{k: b[k] for k in ('id', 'n', 't', 'h', 'lv', 'rs', 'am', 'y', 'ylo')}, 'p': dm(b['r'])} for b in buildings],
    'roads': [{**{k: r[k] for k in ('c', 'w', 'n', 's')}, 'p': dm(r['p'])} for r in roads if any(in_rect(p, (BOUNDS[0]-150, BOUNDS[1]-150, BOUNDS[2]+150, BOUNDS[3]+150)) for p in r['p'])],
    'areas': [{'k': a['k'], 'n': a['n'], 'sp': a['sp'], 'id': a['id'], 'p': dm(a['r'])} for a in areas],
    'trees': [v for t in out_trees for v in (round(t[0]*10), round(t[1]*10), t[2], round(t[3]*100))],
    'pois': pois, 'places': places,
}
out = os.path.join(DATA, 'world.json'); json.dump(world, open(out, 'w'), separators=(',', ':'))
print('buildings', len(world['buildings']), 'roads', len(world['roads']), 'areas', len(world['areas']), 'bytes', os.path.getsize(out))
print('surfaces', collections.Counter(r['s'] for r in roads).most_common(8))
print('btypes', collections.Counter(b['t'] for b in buildings).most_common(14))
print('named near horseshoe', [b['n'] for b in buildings if b['n'] and min(seg_d(centroid(b['r'])[0], centroid(b['r'])[1], hs['r'][i], hs['r'][(i+1) % len(hs['r'])]) for i in range(len(hs['r']))) < 60])
