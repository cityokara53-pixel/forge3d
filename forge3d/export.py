"""Binary glTF 2.0, Wavefront OBJ with MTL, and binary STL."""

import json
import re
import sys
from array import array
from io import StringIO
from itertools import chain
from struct import Struct, pack

from .core import IDENTITY, normals, transform
from .geometry import Invalid, cross, norm, sub


def packed(code, rows):
    data = array(code, chain.from_iterable(rows))
    if sys.byteorder != "little":
        data.byteswap()
    return data.tobytes()


def glb(asset):
    doc = {
        "asset": {"generator": "Forge3D", "version": "2.0"},
        "scene": 0,
        "scenes": [],
        "nodes": [],
        "materials": [],
        "meshes": [],
        "bufferViews": [],
        "accessors": [],
    }
    binary = bytearray()
    primitives = {}
    meshes = {}
    mat_ids = {}

    def accessor(rows, kind, code, target, bounds=False):
        raw = packed(code, rows)
        view = {"buffer": 0, "byteOffset": len(binary), "byteLength": len(raw), "target": target}
        acc = {
            "bufferView": len(doc["bufferViews"]),
            "componentType": {"f": 5126, "H": 5123, "I": 5125}[code],
            "type": kind,
            "count": len(rows) if code == "f" else len(rows) * 3,
        }
        if bounds:
            acc.update(min=list(map(min, zip(*rows))), max=list(map(max, zip(*rows))))
        binary.extend(raw)
        binary.extend(bytes(-len(binary) % 4))
        doc["bufferViews"].append(view)
        doc["accessors"].append(acc)
        return len(doc["accessors"]) - 1

    def node(part):
        d = {"name": part.name}
        index = len(doc["nodes"])
        doc["nodes"].append(d)
        if part.local != IDENTITY:
            d["matrix"] = list(chain.from_iterable(zip(*part.local, (0, 0, 0, 1))))
        if part.children:
            d["children"] = [node(c) for c in part.children]
        m = part.mesh
        if m is not None:
            if part.mat not in mat_ids:
                mat_ids[part.mat] = len(doc["materials"])
                doc["materials"].append({"name": part.mat, **asset.materials[part.mat]})
            key = (id(m), part.mat)
            if id(m) not in primitives:
                primitives[id(m)] = {
                    "attributes": {
                        "POSITION": accessor(m.p, "VEC3", "f", 34962, True),
                        "NORMAL": accessor(m.n, "VEC3", "f", 34962),
                        "TEXCOORD_0": accessor(m.uv, "VEC2", "f", 34962),
                    },
                    "indices": accessor(m.faces, "SCALAR", "H" if len(m.p) < 65535 else "I", 34963),
                }
            if key not in meshes:
                meshes[key] = len(doc["meshes"])
                doc["meshes"].append(
                    {
                        "name": part.name,
                        "primitives": [{**primitives[id(m)], "material": mat_ids[part.mat]}],
                    }
                )
            d["mesh"] = meshes[key]
        return index

    doc["scenes"].append({"name": asset.name, "nodes": [node(p) for p in asset.roots]})
    doc["buffers"] = [{"byteLength": len(binary)}]
    meta = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
    meta += b" " * (-len(meta) % 4)
    return (
        pack("<4sIII4s", b"glTF", 2, 28 + len(meta) + len(binary), len(meta), b"JSON")
        + meta
        + pack("<I4s", len(binary), b"BIN\0")
        + binary
    )


def obj(asset, stem="asset"):
    out, mtl = StringIO(), StringIO()
    out.write(f"mtllib {stem}.mtl\n")
    offset = 1
    names = {}
    for part in asset.parts:
        if part.mat not in names:
            name = names[part.mat] = "m" + str(len(names) + 1)
            mat = asset.materials[part.mat]
            pbr = mat["pbrMetallicRoughness"]
            mtl.write(f"newmtl {name}\nKd %.7g %.7g %.7g\n" % tuple(pbr["baseColorFactor"][:3]))
            mtl.write("Ke %.7g %.7g %.7g\n" % tuple(mat["emissiveFactor"]))
            mtl.write(f"Pr {pbr['roughnessFactor']}\nPm {pbr['metallicFactor']}\n\n")
        clean = re.sub(r"[^a-zA-Z0-9_.-]", "_", part.name)
        out.write(f"o {clean}\nusemtl {names[part.mat]}\n")
        m = part.mesh
        for p in transform(part.world, m.p):
            out.write("v %.9g %.9g %.9g\n" % p)
        for u, v in m.uv:
            out.write("vt %.8g %.8g\n" % (u, 1 - v))
        for n in normals(part.world, m.n):
            out.write("vn %.8g %.8g %.8g\n" % n)
        ids = [f"{i}/{i}/{i}" for i in range(offset, offset + len(m.p))]
        for a, b, c in m.faces:
            out.write(f"f {ids[a]} {ids[b]} {ids[c]}\n")
        offset += len(m.p)
    return {"obj": out.getvalue().encode(), "mtl": mtl.getvalue().encode()}


def stl(asset):
    buf = bytearray(84 + 50 * asset.triangles)
    buf[:84] = pack("<80sI", b"Forge3D Y-up, coordinates in meters", asset.triangles)
    record = Struct("<12fH")
    i = 84
    for part in asset.parts:
        ps = transform(part.world, part.mesh.p)
        for ia, ib, ic in part.mesh.faces:
            a, b, c = ps[ia], ps[ib], ps[ic]
            normal = norm(cross(sub(b, a), sub(c, a)))
            record.pack_into(buf, i, *normal, *a, *b, *c, 0)
            i += 50
    return bytes(buf)


def encode(asset, fmt, stem="asset"):
    if fmt == "obj":
        return obj(asset, stem)
    if fmt == "glb":
        return {"glb": glb(asset)}
    if fmt == "stl":
        return {"stl": stl(asset)}
    raise Invalid("Use glb, obj or stl")
