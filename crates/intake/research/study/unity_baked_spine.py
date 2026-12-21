"""Unity characters baked into textures -> Spine 4.0 JSON, atlas and images (0 tokens).

usage: ~/.daichi/research-venv/bin/python -I unity_baked_spine.py --out <dir> [--unity <version>] [--only <word>] <bundle, pack or folder>...
       (or `daichi ref baked --out <dir> <path>...`)
Use it when a Unity game ships no skeletons for its characters, yet its art has a position texture beside each one
(`*_position_all`, a material with `_VertexPositionTexture`, folders named "GPU Spine" or "VAT"): the game baked every
move into a texture so it can draw crowds. One row of that texture is one frame, one pixel is one corner of the
character's mesh, and a small table on the prefab names the moves and their rows. Each such prefab becomes
`<out>/<name>/<name>.json` + `<name>.atlas` + `images/`, the folder shape Daichi's rig and Study's player read.
What it carries: the mesh cut into its parts (pieces that hang together, in drawing order), each part's corners moved
frame by frame (30 per second, kept where they bend), parts fading and hiding, the drawing order each move uses, and
the moves' events. It rests in the first frame of its idle. What it leaves out, and says so: the attach points the table lists per frame, and prefabs whose
mesh, picture or table isn't in the files given.
The layout read here is the one in Lilith and Farlight games (two groups of moves side by side in one RGBA half
texture, positions scaled between the material's `minUnitRange` and `maxUnitRange`, alpha as two nibbles in the
colour texture). Another studio's bake keeps the idea and changes the details: read `table()` and `frames()` and
change them to what its files hold.
A file may hold many bundles back to back (downloaded packs do); every one is read. Give the app's bundles first
and what the game downloaded after: a prefab found twice is taken from the latest file that has all its parts. A
bundle with its Unity version stripped needs `--unity` (the app's globalgamemanagers names it).
For study only: the reference's rigs are learned from; nothing from here goes into our game.
"""
import collections
import json
import os
import re
import struct
import sys
import zlib

FPS = 30.0


def num(x, places=2):
    x = round(float(x), places)
    return int(x) if x == int(x) else x


def safe(n):
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", n).strip("_") or "character"


def bundles(path):
    """Each bundle in a file: (offset, size). A plain bundle is one; a pack holds many back to back."""
    with open(path, "rb") as f:
        data = f.read()
    p = 0
    while True:
        p = data.find(b"UnityFS\0", p)
        if p < 0:
            return
        try:
            e = data.index(b"\0", data.index(b"\0", p + 12) + 1)
            size = struct.unpack(">q", data[e + 1:e + 9])[0]
        except (ValueError, struct.error):
            return
        if size <= 0 or p + size > len(data):
            p += 8
            continue
        yield p, size
        p += size


class Files:
    """Every bundle given, opened one at a time: where each is, and what the bake needs from it."""

    def __init__(self, paths):
        import UnityPy
        self.unitypy = UnityPy
        self.where = {}      # cab name -> (file, offset, size)
        self.baked = {}      # material -> {name, floats, tex}
        self.renderers = []  # (game object, [materials])
        self.open = collections.OrderedDict()
        self.unreadable = 0
        for path in paths:
            for off, size in bundles(path):
                try:
                    objects = self.read(path, off, size)
                except Exception as e:
                    if "version" in str(e).lower():
                        sys.exit("These bundles have their Unity version stripped: pass --unity <version> (the "
                                 "app's globalgamemanagers names it, e.g. 2022.3.62f3).")
                    self.unreadable += 1
                    continue
                for o in objects:
                    self.where[o.assets_file.name.lower()] = (path, off, size)
                    kind = o.type.name
                    if kind == "Material":
                        tt = o.read_typetree()
                        saved = tt["m_SavedProperties"]
                        tex = {k: self.ref(o, v["m_Texture"]) for k, v in saved["m_TexEnvs"]}
                        if tex.get("_VertexPositionTexture"):
                            self.baked[self.key(o)] = {"name": tt["m_Name"], "floats": dict(saved["m_Floats"]),
                                                       "tex": tex}
                    elif kind == "MeshRenderer":
                        tt = o.read_typetree()
                        self.renderers.append((self.ref(o, tt["m_GameObject"]),
                                               [self.ref(o, m) for m in tt["m_Materials"]]))

    def read(self, path, off, size):
        with open(path, "rb") as f:
            f.seek(off)
            return self.unitypy.load(f.read(size)).objects

    @staticmethod
    def key(o):
        return (o.assets_file.name.lower(), o.path_id)

    @staticmethod
    def ref(o, pptr):
        """A reference as (cab name, path id), whichever bundle it points into."""
        if not pptr or not pptr.get("m_PathID"):
            return None
        f = o.assets_file
        cab = f.name if pptr["m_FileID"] == 0 else os.path.basename(f.externals[pptr["m_FileID"] - 1].path)
        return (cab.lower(), pptr["m_PathID"])

    def get(self, ref):
        if not ref or ref[0] not in self.where:
            return None
        if ref[0] not in self.open:
            if len(self.open) >= 24:
                self.open.popitem(last=False)
            self.open[ref[0]] = {o.path_id: o for o in self.read(*self.where[ref[0]])}
        return self.open[ref[0]].get(ref[1])


def table(raw):
    """The prefab's table of moves: (moves, the triangles of each drawing order).

    After the script's own header: a count, then per move its name, length in seconds, first and last row of the
    position texture, the mesh it plays on, which drawing order it uses, which group of the texture its rows are in,
    its events (time, name) and its attach points (name, one x,y per frame). Then one list of triangle corners
    holding every drawing order one after the other.
    """
    p = [52]

    def i32():
        v = struct.unpack_from("<i", raw, p[0])[0]
        p[0] += 4
        return v

    def f32():
        v = struct.unpack_from("<f", raw, p[0])[0]
        p[0] += 4
        return v

    def text():
        n = i32()
        if not 0 <= n <= 64:
            raise ValueError("not a name")
        v = raw[p[0]:p[0] + n].decode("utf-8")
        p[0] += (n + 3) & ~3
        return v

    count = i32()
    if not 0 < count <= 256:
        raise ValueError("not a table of moves")
    moves = []
    for _ in range(count):
        name, length = text(), f32()
        i32()
        first, last, mesh, order, group = i32(), i32(), i32(), i32(), i32()
        p[0] += 24
        events = []
        for _ in range(i32()):
            t = f32()
            events.append((t, text()))
        points = 0
        for _ in range(i32()):
            text()
            n = i32()
            p[0] += 8 * n
            points += 1
        if not 0 <= first <= last:
            raise ValueError("rows out of order")
        moves.append({"name": name, "length": length, "first": first, "last": last, "mesh": mesh, "order": order,
                      "group": group, "events": events, "points": points})
    orders = []
    try:
        i32()
        text()
        i32()
        n = i32()
        orders = list(struct.unpack_from("<%di" % n, raw, p[0]))
    except (struct.error, ValueError, UnicodeDecodeError):
        pass
    return moves, orders


def mesh_of(o):
    """A mesh's corners, picture coordinates, columns in the position texture and triangles."""
    import numpy as np
    tt = o.read_typetree()
    vd = tt["m_VertexData"]
    n = vd["m_VertexCount"]
    ch = vd["m_Channels"]
    if n == 0 or any(ch[i]["dimension"] and (ch[i]["stream"] or ch[i]["format"]) for i in (0, 4, 5)):
        return None
    if not (ch[0]["dimension"] >= 2 and ch[4]["dimension"] >= 2 and ch[5]["dimension"] >= 1):
        return None
    data = np.frombuffer(bytes(vd["m_DataSize"]), dtype=np.float32)
    rows = data[:n * (len(data) // n)].reshape(n, -1).astype(np.float64)
    at = lambda i, k: rows[:, ch[i]["offset"] // 4:ch[i]["offset"] // 4 + k]
    index = np.frombuffer(bytes(tt["m_IndexBuffer"]), dtype=np.uint32 if tt.get("m_IndexFormat") else np.uint16)
    return at(0, 2), at(4, 2), at(5, 1)[:, 0].round().astype(int), index.astype(int)


def frames(files, mat):
    """Every row of the bake: positions [row, column, 4] in world units, alpha [row, column, group] 0..1."""
    import numpy as np
    o = files.get(mat["tex"]["_VertexPositionTexture"])
    if o is None:
        return None, None
    t = o.read()
    kind = {17: np.float16, 20: np.float32}.get(int(t.m_TextureFormat))
    if kind is None:
        return None, None
    w, h = t.m_Width, t.m_Height
    raw = np.frombuffer(bytes(t.get_image_data())[:w * h * 4 * np.dtype(kind).itemsize], dtype=kind)
    lo, hi = mat["floats"].get("minUnitRange", 0.0), mat["floats"].get("maxUnitRange", 1.0)
    pos = lo + raw.reshape(h, w, 4).astype(np.float64) * (hi - lo)
    alpha = np.ones((h, w, 2))
    c = files.get(mat["tex"].get("_ColorTexture"))
    if c is not None:
        # One byte per corner and frame: the high half is group 0's alpha, the low half group 1's. Pictures come
        # top row first, the texture's rows bottom first.
        byte = np.array(c.read().image.convert("RGBA"))[::-1, :, 0].astype(int)
        if byte.shape == (h, w):
            alpha = np.stack([(byte >> 4) / 15.0, (byte & 15) / 15.0], axis=-1)
    return pos, alpha


def rig(files, go, mat):
    """One baked prefab as a Spine document, or why it can't be one."""
    import numpy as np
    g = files.get(go)
    if g is None:
        return None, "its prefab isn't here"
    moves, orders, mesh = None, [], None
    for c in g.read_typetree()["m_Component"]:
        o = files.get(Files.ref(g, c["component"]))
        if o is None:
            continue
        if o.type.name == "MonoBehaviour" and moves is None:
            try:
                moves, orders = table(o.get_raw_data())
            except (struct.error, ValueError, UnicodeDecodeError):
                pass
        elif o.type.name == "MeshFilter":
            m = files.get(Files.ref(o, o.read_typetree()["m_Mesh"]))
            mesh = mesh_of(m) if m is not None else None
    if not moves:
        return None, "no table of moves on it"
    if mesh is None:
        return None, "its mesh isn't here"
    main = files.get(mat["tex"].get("_MainTex"))
    if main is None:
        return None, "its picture isn't here"
    pos, alpha = frames(files, mat)
    if pos is None:
        return None, "its position texture isn't here"
    v, uv, col, index = mesh
    if col.max() >= pos.shape[1] or max(m["last"] for m in moves) >= pos.shape[0]:
        return None, "its table and its position texture don't fit"
    image = main.read().image.convert("RGBA")
    W, H = image.size
    tris = index.reshape(-1, 3)

    # Pixels per world unit, from how big each triangle is in the picture and in the world.
    def area(p):
        a, b, c = p[tris[:, 0]], p[tris[:, 1]], p[tris[:, 2]]
        return np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1]))
    world, pixels = area(v), area(uv * [W, H])
    real = world > 1e-9
    if not real.any():
        return None, "its mesh is flat"
    ppu = float(np.median(np.sqrt(pixels[real] / world[real])))

    # Parts: corners joined by triangles hang together. Their order is the order they are first drawn in.
    parent = list(range(len(v)))

    def top(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for t in tris:
        for x in t[1:]:
            parent[top(int(x))] = top(int(t[0]))

    def drawn(corners):
        seen = []
        for x in corners[::3]:
            r = top(int(x))
            if r not in seen:
                seen.append(r)
        return seen
    roots = drawn(index)
    n = len(index)
    variants = [orders[i:i + n] for i in range(0, len(orders), n)] if n and len(orders) % n == 0 else []
    left = collections.Counter()

    # The resting pose is the first frame of its idle (else of its first move): a part a move doesn't show is
    # folded to a point in that move's rows, so the mesh's own pose would show every part at once.
    still = next((m for m in moves if "idle" in m["name"].lower()), moves[0])
    sg = 1 if still["group"] else 0
    base = pos[still["first"]][:, (0, 1) if sg else (2, 3)]

    slots, skin, atlas, parts = [], {}, ["%s.png", "size:%d,%d" % (W, H), "filter:Linear,Linear"], []
    for pi, r in enumerate(roots):
        name = "part%02d" % (pi + 1)
        mine = [t for t in tris if top(int(t[0])) == r]
        vs = sorted({int(x) for t in mine for x in t})
        at = {x: k for k, x in enumerate(vs)}
        px = uv[vs] * [W, H]
        x0, y0 = np.floor(px.min(0)).astype(int)
        x1, y1 = np.ceil(px.max(0)).astype(int)
        w, h = max(1, x1 - x0), max(1, y1 - y0)
        atlas += [name, "bounds:%d,%d,%d,%d" % (x0, H - y1, w, h)]
        uvs, verts = [], []
        for q in px:
            uvs += [num((q[0] - x0) / w, 5), num(1 - (q[1] - y0) / h, 5)]
        for x in vs:
            verts += [num(base[col[x], 0] * ppu), num(base[col[x], 1] * ppu)]
        skin[name] = {name: {"type": "mesh", "uvs": uvs, "triangles": [at[int(x)] for t in mine for x in t],
                             "vertices": verts, "hull": len(vs), "width": int(w), "height": int(h)}}
        parts.append((name, vs, col[vs]))

    # How see-through each part is on each row, per group.
    fade = [np.round(alpha[:, cols, :].mean(axis=1) * 15).astype(int) for _, _, cols in parts]
    rest = [int(a[still["first"], sg]) for a in fade]

    def colour(a):
        return "ffffff%02x" % round(a * 255 / 15)
    for (name, _, _), a in zip(parts, rest):
        slot = {"name": name, "bone": "root", "attachment": name}
        if a != 15:
            slot["color"] = colour(a)
        slots.append(slot)

    anims, events = {}, {}
    for m in moves:
        g = 1 if m["group"] else 0
        ch = (0, 1) if g else (2, 3)
        rows = pos[m["first"]:m["last"] + 1]
        anim, deform, tracks = {}, {}, {}
        for pi, (name, vs, cols) in enumerate(parts):
            d = (rows[:, cols][:, :, ch] - base[cols]) * ppu
            flat = d.reshape(len(d), -1)
            if np.abs(flat).max() >= 0.05:
                # Keep a frame only where a straight line between its neighbours misses it.
                keep, last = [0], 0
                for f in range(1, len(flat) - 1):
                    guess = flat[last] + (flat[f + 1] - flat[last]) * ((f - last) / (f + 1 - last))
                    if np.abs(guess - flat[f]).max() > 0.1:
                        keep.append(f)
                        last = f
                if len(flat) > 1:
                    keep.append(len(flat) - 1)
                deform[name] = {name: {"deform": [{"time": num(f / FPS, 4), "vertices": [num(x, 1) for x in flat[f]]}
                                                  for f in keep]}}
            a = fade[pi][m["first"]:m["last"] + 1, g]
            if (a != rest[pi]).any():
                keys = [{"time": num(f / FPS, 4), "color": colour(a[f]), "curve": "stepped"}
                        for f in range(len(a)) if f == 0 or a[f] != a[f - 1]]
                tracks[name] = {"rgba": keys}
        if tracks:
            anim["slots"] = tracks
        if deform:
            anim["attachments"] = {"default": deform}
        if m["order"] and m["order"] < len(variants):
            now = drawn(variants[m["order"]])
            if sorted(now) == sorted(roots) and now != roots:
                anim["drawOrder"] = [{"time": 0, "offsets": [
                    {"slot": parts[i][0], "offset": now.index(r) - i} for i, r in enumerate(roots) if now.index(r) != i
                ]}]
        elif m["order"]:
            left["drawing order of a move"] += 1
        if m["events"]:
            anim["events"] = [{"time": num(t, 4), "name": e} for t, e in m["events"]]
            for _, e in m["events"]:
                events[e] = {}
        if m["points"]:
            left["attach point"] = max(left["attach point"], m["points"])
        anims[m["name"]] = anim
    scaled = base[col] * ppu
    doc = {
        "skeleton": {"spine": "4.0.64", "x": num(scaled[:, 0].min()), "y": num(scaled[:, 1].min()),
                     "width": num(np.ptp(scaled[:, 0])), "height": num(np.ptp(scaled[:, 1])), "images": "./images/",
                     "fps": FPS},
        "bones": [{"name": "root"}],
        "slots": slots,
        "skins": [{"name": "default", "attachments": skin}],
        "events": events,
        "animations": anims,
    }
    return {"doc": doc, "atlas": atlas, "image": image, "ppu": ppu, "parts": len(parts), "moves": len(anims),
            "left": left}, None


def write(out, name, r):
    d = os.path.join(out, name)
    os.makedirs(os.path.join(d, "images"), exist_ok=True)
    r["image"].save(os.path.join(d, "images", name + ".png"))
    with open(os.path.join(d, name + ".atlas"), "w", encoding="utf-8") as f:
        f.write("\n".join([r["atlas"][0] % name] + r["atlas"][1:]) + "\n")
    r["doc"]["skeleton"]["hash"] = "%08x" % (zlib.crc32(name.encode("utf-8")) & 0xFFFFFFFF)
    with open(os.path.join(d, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(r["doc"], f, ensure_ascii=False, separators=(",", ":"))


def main():
    args, out, unity, only = sys.argv[1:], None, None, None
    paths = []
    while args:
        a = args.pop(0)
        if a == "--out":
            out = args.pop(0)
        elif a == "--unity":
            unity = args.pop(0)
        elif a == "--only":
            only = args.pop(0).lower()
        else:
            paths.append(a)
    if not out or not paths:
        sys.exit(__doc__)
    import warnings
    import UnityPy
    if unity:
        UnityPy.config.FALLBACK_UNITY_VERSION = unity
        warnings.simplefilter("ignore")
    listed = []
    for p in paths:
        if os.path.isdir(p):
            listed += [os.path.join(dp, f) for dp, _, fs in os.walk(p) for f in sorted(fs) if not f.startswith(".")]
        else:
            listed.append(p)
    files = Files(listed)
    # A prefab found twice (in the app and in what it downloaded since) is taken from the latest file whose
    # mesh, picture and texture are all here: a game downloads a newer prefab before the texture it plays.
    prefabs = collections.OrderedDict()
    for go, mats in files.renderers:
        mat = next((files.baked[m] for m in mats if m in files.baked), None)
        g = files.get(go) if mat else None
        if g is None:
            continue
        name = safe(g.peek_name() or "")
        if only and only not in name.lower():
            continue
        prefabs.setdefault(name, []).append((go, mat))
    made, why = 0, collections.Counter()
    for name, found in prefabs.items():
        for go, mat in reversed(found):
            r, reason = rig(files, go, mat)
            if r is not None:
                break
        if r is None:
            why[reason] += 1
            continue
        write(out, name, r)
        made += 1
        left = ", ".join("%d %s" % (n, k) for k, n in sorted(r["left"].items())) or "nothing"
        print("%s: %d parts, %d moves (%g px per unit); left out: %s" % (name, r["parts"], r["moves"], r["ppu"], left))
    if files.unreadable:
        print("unreadable bundles:", files.unreadable)
    for reason, n in sorted(why.items()):
        print("%d left out: %s" % (n, reason))
    print("%d baked characters written to %s" % (made, out))


if __name__ == "__main__":
    main()
