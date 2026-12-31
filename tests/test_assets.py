import json
import struct
import subprocess
import sys
import tempfile
import unittest
from importlib.util import find_spec
from pathlib import Path

from forge3d import Invalid, compile_scene
from forge3d.geometry import cross, dot, sub
from forge3d.server import change
from forge3d.tools import catalog, parse, run

ROOT = Path(__file__).resolve().parents[1]


def scene(*parts):
    return {"objects": list(parts)}


def model(kind, **args):
    return compile_scene(scene(dict(type=kind, **args)))


def glb_document(data):
    magic, version, length, jlen, tag = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, length, tag) == (b"glTF", 2, len(data), b"JSON") and jlen % 4 == 0
    binary, kind = struct.unpack_from("<I4s", data, 20 + jlen)
    assert binary == len(data) - 28 - jlen and kind == b"BIN\0"
    return json.loads(data[20 : 20 + jlen])


class Assets(unittest.TestCase):
    def test_closed_primitives(self):
        for shape, settings in [
            ("box", {}),
            ("box", {"bevel": 0.2}),
            ("box", {"bevel": 0.5}),
            ("sphere", {}),
            ("capsule", {}),
            ("torus", {}),
            ("cone", {}),
            ("cylinder", {"top": 0.2}),
            ("cylinder", {"bevel": 0.08}),
            ("tube", {"path": [[0, 0, 0], [1, 1, 0], [2, 1, 1]]}),
            ("lathe", {"profile": [[0, 0], [1, 0], [1, 0.5], [0.2, 1], [0, 1]]}),
            ("extrude", {"points": [[0, 0], [0, 2], [1, 1], [2, 2], [2, 0]]}),
        ]:
            with self.subTest(shape=shape, settings=settings):
                m = model(shape, **settings).parts[0].mesh
                self.assertEqual(len(m.p), len(m.n))
                self.assertEqual(len(m.p), len(m.uv))
                self.assertTrue(all(abs(dot(n, n) - 1) < 1e-6 for n in m.n))
                edges = {}
                volume = 0
                for i, j, k in m.faces:
                    a, b, c = (m.p[t] for t in (i, j, k))
                    normal = cross(sub(b, a), sub(c, a))
                    self.assertGreater(dot(normal, m.n[i]), 0)
                    volume += dot(a, cross(b, c)) / 6
                    pts = [tuple(round(x, 7) for x in p) for p in (a, b, c)]
                    for a, b in zip(pts, pts[1:] + pts[:1]):
                        edges[a, b] = edges.get((a, b), 0) + 1
                self.assertGreater(volume, 0)
                self.assertTrue(
                    all(count == 1 and edges.get((b, a)) == 1 for (a, b), count in edges.items())
                )

    def test_material_and_instancing(self):
        asset = compile_scene(
            {
                "materials": {"Paint": {"color": "#FF0000", "metallic": 0.4}},
                "objects": [
                    {
                        "type": "group",
                        "name": "Row",
                        "position": [0, 1, 3],
                        "material": "Paint",
                        "children": [{"type": "box", "repeat": {"count": 5, "offset": [1, 0, 0]}}],
                    }
                ],
            }
        )
        self.assertEqual(asset.report()["size"], [5, 1, 1])
        doc = glb_document(asset.export()["glb"])
        self.assertEqual(len(doc["meshes"]), 1)
        self.assertEqual(len(doc["nodes"][0]["children"]), 5)
        self.assertEqual(doc["materials"][0]["pbrMetallicRoughness"]["baseColorFactor"], [1, 0, 0, 1])
        self.assertEqual(doc["nodes"][0]["matrix"][12:], [0, 1, 3, 1])
        self.assertEqual(doc["accessors"][3]["count"], 36)

    def test_radial(self):
        asset = model(
            "box", size=[1, 2, 3], position=[3, 0, 0], repeat={"count": 4, "rotation": [0, 90, 0]}
        )
        for size, want in zip(asset.report()["size"], (7, 2, 7)):
            self.assertAlmostEqual(size, want)

    def test_mesh_obj_stl(self):
        a = model(
            "mesh",
            vertices=[[0, 0, 0], [1, 0, 0], [0, 1, 0]],
            faces=[[0, 1, 2]],
            rotation=[90, 0, 0],
            scale=[1, 2, 1],
        )
        raw = a.export("stl")["stl"]
        self.assertEqual(len(raw), 134)
        self.assertEqual(struct.unpack_from("<I", raw, 80)[0], 1)
        self.assertAlmostEqual(struct.unpack_from("<f", raw, 88)[0], -1)
        obj = a.export("obj")
        self.assertIn(b"mtllib asset.mtl", obj["obj"])
        self.assertIn(b"newmtl m1", obj["mtl"])

    def test_invalid(self):
        for d in [
            {},
            {"type": []},
            {"type": "box", "size": [1, 2]},
            {"type": "box", "scale": True},
            {"type": "extrude", "points": [[0, 0], [1, 1], [1, 0], [0, 1]]},
            {"type": "cone", "radius": float("inf")},
            {"type": "box", "bevel": 1},
            {"type": "sphere", "segments": -1},
            {"type": "box", "material": "missing"},
            {"type": "tube", "path": [[0, 0, 0], [0, 0, 0]]},
            {"type": "box", "repeat": {"count": 513}},
            {"type": "box", "script": "unknown"},
            {"type": "group", "children": []},
            {"type": "sphere", "segments": 128, "repeat": {"count": 120}},
        ]:
            with self.subTest(d=d), self.assertRaises(Invalid):
                compile_scene(scene(d))
        for stem in ("../bad", "a/b", "NUL", "x\\x", ".hidden", None):
            with self.assertRaises(Invalid):
                run(catalog()["scene"], stem=stem)

    def test_invalid_json(self):
        with self.assertRaises(Invalid):
            parse(b'{"x":')
        with self.assertRaises(Invalid):
            parse(b" " * 2000001)

    def test_batch(self):
        req = {"scene": scene({"type": "box"}), "stem": "cube"}
        with tempfile.TemporaryDirectory() as folder:
            p = subprocess.run(
                [sys.executable, "-m", "forge3d", "batch", "--out", folder],
                input="bad json\n" + json.dumps(req) + "\n",
                text=True,
                capture_output=True,
                cwd=ROOT,
                check=True,
            )
            a, b = map(json.loads, p.stdout.splitlines())
            self.assertFalse(a["ok"])
            self.assertTrue(b["ok"])
            self.assertEqual(b["triangles"], 12)
            self.assertTrue((Path(folder) / "cube.glb").is_file())

    def test_examples(self):
        for name in ("scout", "starter", "vase"):
            data = parse((ROOT / "examples" / (name + ".json")).read_bytes())
            report, files = run(data)
            self.assertGreater(report["triangles"], 0)
            self.assertEqual(report["name"], glb_document(files["asset.glb"])["scenes"][0]["name"])
            self.assertEqual(files, run(data)[1])

    def test_edits(self):
        s = scene({"name": "A", "type": "box"})
        updated = change(s, [{"name": "A", "set": {"scale": 2}}])
        self.assertEqual(compile_scene(updated).report()["size"], [2, 2, 2])
        self.assertNotIn("scale", s["objects"][0])
        with self.assertRaises(Invalid):
            change(s, [{"name": "missing", "set": {"scale": 2}}])

    @unittest.skipUnless(find_spec("manifold3d"), "optional solid")
    def test_boolean_volumes(self):
        for op, want in [("difference", 0.5), ("intersection", 0.5), ("union", 1.5)]:
            part = model(
                op, children=[dict(type="box"), dict(type="box", position=[0.5, 0, 0])]
            ).parts[0]
            p = part.mesh.p
            volume = sum(dot(p[a], cross(p[b], p[c])) / 6 for a, b, c in part.mesh.faces)
            self.assertAlmostEqual(volume, want)

    @unittest.skipUnless(find_spec("PIL") and find_spec("numpy"), "optional preview")
    def test_preview(self):
        from io import BytesIO

        from PIL import Image

        p = model("sphere").preview(size=112)
        im = Image.open(BytesIO(p))
        self.assertEqual(im.size, (112, 112))
        self.assertGreater(len(im.getcolors(maxcolors=112**2)), 20)


if __name__ == "__main__":
    unittest.main()
