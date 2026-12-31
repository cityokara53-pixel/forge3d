import unittest, tempfile, subprocess, sys, json, struct
from pathlib import Path
import numpy as np
from geometry import Wind
from realix import compile_scene
from studio import inspect, unpack


class Studio(unittest.TestCase):
    def test_motion(self):
        w = Wind(6)
        old = w.cloth.copy()
        hair = w.hair.copy()
        for _ in range(100):
            w.step(1 / 96)
        for a, b in ((old, w.cloth), (hair, w.hair)):
            np.testing.assert_array_equal(a[0], b[0])
            self.assertGreater(np.linalg.norm(a[-1] - b[-1]), 0.04)
            self.assertTrue(np.isfinite(b).all())
            self.assertLess(abs(b).max(), 3)

    def test_geometry(self):
        data, errors = compile_scene(Path("orbit.rlx"))
        self.assertFalse(errors)
        v = unpack(data)
        self.assertEqual(v.shape, (4 * 4096 * 3, 14))
        np.testing.assert_allclose(np.linalg.norm(v[:, 3:6], axis=1), 1, atol=0.001)

    def test_gate(self):
        for value in (0, 127, 255):
            with self.assertRaises(ValueError):
                inspect(np.full((64, 64, 3), value))
        v = np.zeros((64, 64, 3))
        v[:32] += 200
        prev = inspect(v)
        with self.assertRaises(ValueError):
            inspect(255 - v, prev)

    def test_repair(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "shot.rlx"
            raw = (
                "shadows off\ncamra 10 -30 2\n"
                + Path("vessel.rlx").read_text().split("camera")[0]
            )
            path.write_text(raw)
            r = subprocess.run(
                [sys.executable, "realix.py", str(path), "--repair"],
                capture_output=True,
            )
            self.assertEqual(r.returncode, 0, r.stdout)
            self.assertEqual(path.read_text(), raw)
            self.assertFalse(compile_scene(path.with_suffix(".fixed.rlx"))[1])

    def test_effects(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "test.rlx"

            def check(call):
                path.write_text(
                    "asset test missing.r3d fails MissingFile InvalidModel\n" + call
                )
                return compile_scene(path)

            self.assertEqual(
                check("place @test 0 0 0 1")[1][0]["kind"], "UnhandledFailure"
            )
            self.assertEqual(check("place @test? 0 0 0 1")[1][0]["kind"], "MissingFile")
            data, _ = compile_scene(Path("orbit.rlx"))
            Path(d, "backup.r3d").write_bytes(b"R3D1" + data[16:])
            call = "place @test? 0 0 0 1 catch MissingFile backup.r3d"
            self.assertFalse(check(call)[1])
            Path(d, "missing.r3d").write_bytes(b"bad")
            self.assertEqual(check(call)[1][0]["kind"], "InvalidModel")

    def test_bad_shape(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "bad.rlx"
            for line in [
                "sphere a 0 0 0 -1 1 1",
                "torus a 0 0 0 1 .2 0 0 0",
                "human sentinel nan",
            ]:
                path.write_text("material a FFFFFF 0 .3\n" + line)
                self.assertTrue(compile_scene(path)[1])

    def test_drop(self):
        from geometry import Drop, integrate

        a = Drop(0, 1, [0, 1, 0], 0.2, 0.8)
        b = Drop(1, 2, [0, 0.2, 0], 0.2, 0.8)
        collision = False
        for _ in range(300):
            integrate([a, b], 1 / 288)
            self.assertGreaterEqual(b.p[1], 0.2)
            self.assertGreater(a.p[1] - b.p[1], 0.398)
            collision |= a.v[1] > 0.1
        self.assertTrue(collision)

    def test_subject_gate(self):
        from studio import draw

        data, _ = compile_scene(Path("orbit.rlx"))
        # Collapse triangles while preserving scene bounds.
        encoded = bytearray(data)
        n, nf = struct.unpack_from("<II", data, 16)
        for i in range(nf):
            struct.pack_into("<3I", encoded, 24 + 24 * n + 44 * i, i % n, i % n, i % n)
        with self.assertRaisesRegex(ValueError, "RLX5003"):
            next(draw(encoded, [], 320, True))

    def test_panel_and_handle(self):
        from geometry import beveled_box, sweep

        vertices, faces = beveled_box([1, 2, 3], [4, 2, 1], 0.1)
        xyz, n = np.array(vertices).transpose(1, 0, 2)
        np.testing.assert_allclose(xyz.min(0), [-1, 1, 2.5])
        np.testing.assert_allclose(xyz.max(0), [3, 3, 3.5])
        np.testing.assert_allclose(np.linalg.norm(n, axis=1), 1)
        path = [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]
        vs, fs = sweep(path, 0.1)
        np.testing.assert_allclose(np.linalg.norm(np.array(vs)[:49, 0], axis=1), 0.1)
        with self.assertRaises(ValueError):
            sweep([[0, 0, 0]] * 4, 0.1)
