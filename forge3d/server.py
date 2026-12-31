"""Optional transports. No network server or AI provider is started on import."""

import json
import os
from copy import deepcopy
from pathlib import Path
from threading import Lock

from .geometry import Invalid, require
from .tools import MAX_INPUT, catalog, job, parse, run, write_files


def change(scene, edits):
    """Apply an atomic batch to an in-memory copy. Never follow user-controlled paths."""
    require(isinstance(edits, list) and 1 <= len(edits) <= 128, "Supply a list of 1–128 edits")
    revised = deepcopy(scene)

    def visit(nodes):
        for node in nodes:
            yield node
            yield from visit(node.get("children", []))

    for edit in edits:
        require(
            isinstance(edit, dict)
            and set(edit) == {"name", "set"}
            and isinstance(edit["set"], dict)
            and isinstance(edit["name"], str),
            "Use {name, set} for each edit",
        )
        nodes = [n for n in visit(revised["objects"]) if n.get("name") == edit["name"]]
        require(len(nodes) == 1, "Edit requires one uniquely named object in the source scene")
        require(
            not {"name", "type", "children"} & set(edit["set"]),
            "Change geometry or transform fields only",
        )
        nodes[0].update(edit["set"])
    return revised


def mcp_server(out):
    try:
        from mcp.server.fastmcp import FastMCP, Image
    except ImportError:
        raise Invalid("Install the mcp extra or pip install 'mcp>=1.12,<2'") from None
    server = FastMCP(
        "Forge3D",
        instructions="Call asset_catalog first. Validate with check_asset, inspect preview_asset, then build_asset and revise_asset.",
    )
    folder = Path(out).resolve()
    state = {}
    lock = Lock()

    @server.tool()
    def asset_catalog() -> dict:
        """Read the Forge3D coordinate system, primitives, materials, repeats, example and limits."""
        return catalog()

    @server.tool()
    def check_asset(scene: dict) -> dict:
        """Validate a complete asset description and report geometry and bounds. No output files."""
        return job(scene, formats=[])

    @server.tool()
    def preview_asset(
        scene: dict, yaw: float = 28, pitch: float = 18, size: int = 384, mode: str = "standard"
    ) -> Image:
        """Return a PNG of a scene without writing a file. Angles in degrees. Set mode to fast, standard, studio or portable."""
        _, files = run(scene, ["png"], yaw=yaw, pitch=pitch, size=size, mode=mode)
        return Image(data=files["asset.png"], format="png")

    def save(scene, stem, fmt):
        require(fmt in ("glb", "obj", "stl"), "Use glb, obj or stl")
        data = json.dumps(scene, ensure_ascii=False, allow_nan=False).encode()
        require(len(data) <= MAX_INPUT, "Source scene exceeds 2 MB")
        report, files = run(scene, [fmt], stem=stem)
        files[stem + ".json"] = data
        report["files"] = write_files(folder, files)
        state.update(scene=scene, stem=stem, fmt=fmt)
        return report

    @server.tool()
    def build_asset(scene: dict, stem: str = "asset", fmt: str = "glb") -> dict:
        """Write a 3D asset (glb, obj or stl) and its editable JSON to the configured output folder. Same stem replaces previous files."""
        with lock:
            return save(scene, stem, fmt)

    @server.tool()
    def revise_asset(edits: list[dict]) -> dict:
        """Rebuild the last successful asset in this process. Example edits [{"name":"Helmet","set":{"material":"#1177CC"}}]. Use unique source names."""
        with lock:
            require("scene" in state, "First call build_asset in this process")
            return save(change(state["scene"], edits), state["stem"], state["fmt"])

    return server


def create_app(token):
    """Local, authenticated GPT Actions adapter. Do not expose without HTTPS and resource controls."""
    from base64 import b64encode
    from secrets import compare_digest
    from threading import BoundedSemaphore
    from typing import Literal

    from fastapi import Depends, FastAPI, HTTPException, Request
    from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
    from pydantic import BaseModel, ConfigDict, Field

    require(
        isinstance(token, str) and len(token) >= 24 and token.isascii(),
        "Set FORGE3D_TOKEN to a random ASCII secret of at least 24 characters",
    )
    api = FastAPI(title="Forge3D", version="0.2.0", docs_url=None, redoc_url=None)
    auth = HTTPBearer(auto_error=False)
    busy = BoundedSemaphore(1)

    def authorize(credentials: HTTPAuthorizationCredentials = Depends(auth)):
        if not credentials or not compare_digest(credentials.credentials.encode(), token.encode()):
            raise HTTPException(401, "Invalid bearer token")

    @api.middleware("http")
    async def limit(request: Request, call_next):
        from fastapi.responses import JSONResponse

        if request.method == "POST":
            length = request.headers.get("content-length", "")
            if (
                not length.isdecimal()
                or len(length) > 7
                or int(length) > MAX_INPUT
                or "transfer-encoding" in request.headers
            ):
                return JSONResponse(
                    status_code=413, content={"detail": "Provide Content-Length up to 2 MB"}
                )
        return await call_next(request)

    class BuildInput(BaseModel):
        model_config = ConfigDict(extra="forbid")
        scene_json: str = Field(
            description="Complete Forge3D scene serialized as JSON. Call assetCatalog for examples.",
            max_length=MAX_INPUT,
        )
        format: Literal["glb", "stl", "obj", "png"] = "glb"
        yaw: float = 28
        pitch: float = 18
        mode: Literal["fast", "standard", "studio", "portable"] = "standard"

    class InlineFile(BaseModel):
        name: str
        mime_type: str
        content: str

    class BuildResult(BaseModel):
        model_config = ConfigDict(extra="allow")
        name: str
        triangles: int
        size: list[float]
        openaiFileResponse: list[InlineFile]

    class Guide(BaseModel):
        model_config = ConfigDict(extra="allow")
        purpose: str
        formats: list[str]
        guidance: list[str]

    @api.get(
        "/catalog",
        operation_id="assetCatalog",
        dependencies=[Depends(authorize)],
        response_model=Guide,
    )
    def guide() -> dict:
        """Get the 3D asset language and one example before generating a model."""
        return catalog(False)

    @api.post(
        "/build",
        operation_id="buildAsset",
        dependencies=[Depends(authorize)],
        response_model=BuildResult,
    )
    def build(data: BuildInput) -> dict:
        """Create one 3D asset or view. Files are returned inline to the client."""
        if not busy.acquire(blocking=False):
            raise HTTPException(429, "Busy, try again shortly")
        try:
            scene = parse(data.scene_json)
            report, files = run(
                scene,
                [data.format],
                yaw=data.yaw,
                pitch=data.pitch,
                mode=data.mode,
                size=384,
                allow_solids=False,
            )
            if sum(map(len, files.values())) > 7_000_000:
                raise HTTPException(
                    413, "Asset too large for inline output. Reduce quality or use CLI"
                )
            types = {
                "glb": "model/gltf-binary",
                "obj": "model/obj",
                "stl": "model/stl",
                "mtl": "text/plain",
                "png": "image/png",
            }
            return {
                **report,
                "openaiFileResponse": [
                    {
                        "name": name,
                        "mime_type": types[name.split(".")[-1]],
                        "content": b64encode(raw).decode("ascii"),
                    }
                    for name, raw in files.items()
                ],
            }
        except (ValueError, RecursionError) as e:
            raise HTTPException(422, str(e)[:400]) from None
        finally:
            busy.release()

    return api


def serve(port):
    try:
        import uvicorn

        api = create_app(os.environ.get("FORGE3D_TOKEN"))
    except ImportError:
        raise Invalid("Install the api extra or pip install fastapi uvicorn") from None
    uvicorn.run(api, host="127.0.0.1", port=port, access_log=False)
