import json
import sys
import tempfile
import unittest
from base64 import b64decode
from importlib.util import find_spec
from pathlib import Path

from forge3d import Invalid
from forge3d.server import create_app
from forge3d.tools import catalog


@unittest.skipUnless(find_spec("fastapi") and find_spec("httpx"), "optional API")
class Actions(unittest.TestCase):
    def test_auth_and_files(self):
        from fastapi.testclient import TestClient

        with self.assertRaises(Invalid):
            create_app("")
        token = "test-only-do-not-deploy-000"
        with TestClient(create_app(token)) as client:
            self.assertEqual(client.get("/catalog").status_code, 401)
            self.assertEqual(client.post("/build", json={"scene_json": "{}"}).status_code, 401)
            client.headers.update({"Authorization": "Bearer " + token})
            spec = client.get("/openapi.json").json()
            self.assertEqual(spec["paths"]["/build"]["post"]["operationId"], "buildAsset")
            scene = client.get("/catalog").json()["scene"]
            payload = {"scene_json": json.dumps(scene)}
            result = client.post("/build", json=payload)
            self.assertEqual(result.status_code, 200)
            file = result.json()["openaiFileResponse"][0]
            self.assertEqual(b64decode(file["content"])[:4], b"glTF")
            self.assertEqual(client.post("/build", json={"scene_json": "bad"}).status_code, 422)
            self.assertEqual(
                client.post(
                    "/build", json={"scene_json": json.dumps({"objects": [{"type": "difference"}]})}
                ).status_code,
                422,
            )


class Gemini(unittest.TestCase):
    def test_callable(self):
        from unittest.mock import patch

        from integrations.gemini_tool import asset_catalog, make_asset

        self.assertTrue("types" in asset_catalog())
        with tempfile.TemporaryDirectory() as dest:
            from forge3d.tools import job

            def save(*a, **kw):
                return job(*a, out=dest, **kw)

            with patch("integrations.gemini_tool.job", save):
                result = make_asset(json.dumps(catalog()["scene"]), "example")
                self.assertEqual(Path(result["files"][0]).read_bytes()[:4], b"glTF")
                self.assertIn("error", make_asset('{"objects":[]}'))


@unittest.skipUnless(find_spec("mcp"), "optional MCP")
class MCP(unittest.IsolatedAsyncioTestCase):
    async def test_stdio(self):
        from mcp import ClientSession, StdioServerParameters
        from mcp.client.stdio import stdio_client

        with tempfile.TemporaryDirectory() as dest:
            params = StdioServerParameters(
                command=sys.executable, args=["-m", "forge3d", "mcp", "--out", dest]
            )
            async with stdio_client(params) as (reader, writer):
                async with ClientSession(reader, writer) as client:
                    await client.initialize()
                    names = {t.name for t in (await client.list_tools()).tools}
                    self.assertEqual(
                        names,
                        {
                            "asset_catalog",
                            "check_asset",
                            "preview_asset",
                            "build_asset",
                            "revise_asset",
                        },
                    )
                    res = await client.call_tool("asset_catalog", {})
                    self.assertFalse(res.isError)
                    scene = {"objects": [{"name": "Base", "type": "box"}]}
                    res = await client.call_tool("check_asset", {"scene": scene})
                    self.assertFalse(res.isError)
                    self.assertFalse(list(Path(dest).iterdir()))
                    res = await client.call_tool("build_asset", {"scene": scene, "stem": "demo"})
                    self.assertFalse(res.isError)
                    file = Path(dest) / "demo.glb"
                    before = file.read_bytes()
                    self.assertEqual(before[:4], b"glTF")
                    for value in (-1, 2):
                        res = await client.call_tool(
                            "revise_asset", {"edits": [{"name": "Base", "set": {"scale": value}}]}
                        )
                        self.assertEqual(res.isError, value == -1)
                        self.assertEqual(before == file.read_bytes(), value == -1)
                    if find_spec("numpy") and find_spec("PIL"):
                        res = await client.call_tool("preview_asset", {"scene": scene, "size": 128})
                        self.assertFalse(res.isError)
                        self.assertEqual(res.content[0].type, "image")
