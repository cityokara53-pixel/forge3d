"""Exercise the artifact the model actually receives, with site packages disabled."""

import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from importlib.util import find_spec
from pathlib import Path

from forge3d import Invalid
from forge3d.tools import catalog, run

ROOT = Path(__file__).resolve().parents[1]


class Portable(unittest.TestCase):
    def test_standalone_agent(self):
        code = """import json,forge3d_ai as f
spec=f.asset_catalog()['scene']
result=f.make_asset(json.dumps(spec),stem='button',fmt='bundle',mode='studio',size=112)
print(json.dumps(result))
"""
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            (path / "forge3d_ai.py").write_bytes((ROOT / "portable" / "forge3d_ai.py").read_bytes())
            response = subprocess.run(
                [sys.executable, "-S", "-c", code],
                cwd=path,
                text=True,
                capture_output=True,
                check=True,
            )
            info = json.loads(response.stdout)
            self.assertEqual(info["renderer"], "portable")
            self.assertEqual(len(info["files"]), 3)
            spec = json.loads((path / "out" / "button.json").read_bytes())
            self.assertEqual(spec, catalog()["scene"])
            self.assertEqual((path / "out" / "button.glb").read_bytes(), run(spec)[1]["asset.glb"])
            png = (path / "out" / "button.png").read_bytes()
            self.assertEqual(png[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(struct.unpack_from(">II", png, 16), (112, 112))
            offset = 8
            while offset < len(png):
                length, tag = struct.unpack_from(">I4s", png, offset)
                data = png[offset + 8 : offset + 8 + length]
                self.assertEqual(
                    zlib.crc32(tag + data), struct.unpack_from(">I", png, offset + 8 + length)[0]
                )
                if tag == b"IDAT":
                    pixels = zlib.decompress(data)
                    self.assertEqual(len(pixels), 112 * (1 + 112 * 3))
                    self.assertGreater(len(set(pixels)), 60)
                offset += length + 12
            self.assertEqual(tag, b"IEND")

    def test_modes(self):
        spec = catalog()["scene"]
        for mode in ("portable", "fast", "standard", "studio"):
            with self.subTest(mode=mode):
                report, files = run(spec, ["glb", "png"], mode=mode, size=96)
                self.assertEqual(
                    report["renderer"], mode if find_spec("numpy") and find_spec("PIL") else "portable"
                )
                self.assertGreater(report["render_ms"], 0)
                self.assertTrue(files["asset.png"].startswith(b"\x89PNG"))
                self.assertEqual(files["asset.glb"], run(spec)[1]["asset.glb"])
        with self.assertRaises(Invalid):
            run(spec, ["png"], mode="unknown")

    def test_gemini_validation(self):
        from integrations.gemini_tool import make_asset

        result = make_asset(json.dumps(catalog()["scene"]), fmt="check")
        self.assertNotIn("files", result)
        self.assertGreater(result["triangles"], 0)
        self.assertIn(
            "error", make_asset(json.dumps(catalog()["scene"]), fmt="bundle", stem="../path")
        )
