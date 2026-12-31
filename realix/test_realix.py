import struct, unittest, tempfile, subprocess
from pathlib import Path
from realix import compile_scene


class Compiler(unittest.TestCase):
    def compile(self, text):
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder) / "test.rlx"
            src.write_text(text)
            return compile_scene(src)

    def test_locked(self):
        data, errors = self.compile("quality low\n   shadows off\ngeometry lowpoly")
        self.assertIsNone(data)
        self.assertEqual([e["code"] for e in errors], ["RLX3001", "RLX3001", "RLX1001"])
        self.assertEqual(errors[1]["column"], 4)

    def test_invalid(self):
        for text in (
            "",
            "lathe missing",
            "camera nan 0 1",
            "material x ffffff 1 2",
            "forge missing.json",
            "camra 0 1 2",
            "material x ffffff 0 .4\nlathe x 1:0 1:0 1:1",
        ):
            self.assertTrue(self.compile(text)[1])

    def test_binary(self):
        src = Path("vessel.rlx")
        data, errors = compile_scene(src)
        self.assertFalse(errors)
        self.assertEqual(data, compile_scene(src)[0])
        magic, yaw, sweep, duration, n, f = struct.unpack_from("<4s3fII", data)
        self.assertEqual(magic, b"RLX1")
        self.assertEqual(len(data), 24 + 24 * n + 44 * f)
        self.assertGreater(f, 6000)

    def test_corrupt(self):
        data, _ = compile_scene(Path("vessel.rlx"))
        for bad in (b"bad", data[:-1], data[:-44] + b"\xff" * 4 + data[-40:]):
            with tempfile.NamedTemporaryFile() as file:
                file.write(bad)
                file.flush()
                result = subprocess.run(
                    ["./render", file.name], capture_output=True, timeout=3
                )
                self.assertEqual(result.returncode, 1)
                self.assertIn(b"RLX4001", result.stderr)

    def test_reuse(self):
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder) / "duo.rlx"
            data, _ = compile_scene(Path("vessel.rlx"))
            asset = src.with_suffix(".r3d")
            asset.write_bytes(b"R3D1" + data[16:])
            src.write_text("place duo.r3d 0 0 0 1")
            result, errors = compile_scene(src)
            self.assertFalse(errors)
            self.assertEqual(data[16:], result[16:])
            asset.write_bytes(b"R3D1")
            self.assertIsNone(compile_scene(src)[0])
