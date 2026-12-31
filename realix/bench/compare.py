"""Compare one identical off-screen WebGL 2 draw. Browser binaries are optional dependencies."""

import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from build import encoded, root


def page():
    model = json.dumps((root / "scenes/rangefinder.rlx").read_text()).replace(
        "</", "<\\/"
    )
    js = (root / "core.js").read_text() + "\n" + (root / "webgl.js").read_text()
    return (
        """<!doctype html><meta charset=utf-8><canvas width=320 height=240></canvas>
    <script>window.stats={};window.onerror=function(e){window.stats.error=String(e)}</script>
    <script>"""
        + js
        + "\nconst modelText="
        + model
        + ',env64="'
        + encoded("studio.hdr")
        + '";</script>'
        + """
    <script>
    try{
    let s=window.stats,c=document.querySelector('canvas'),gl=c.getContext('webgl2');
    let ext=gl.getExtension('WEBGL_debug_renderer_info');
    s.renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
    function measure(key,fn){
      let t=performance.now(),out=fn();
      s[key]=Math.round((performance.now()-t)*10)/10;
      return out
    }
    let project=measure('parse_ms',()=>R.parse(modelText));
    let model=measure('build_ms',()=>R.bake(project));
    s.triangles=model.tris;
    let renderer=measure('setup_ms',()=>{
      let r=Renderer.create(c,atob(env64));r.load(project,model);return r
    });
    let w=new R.World(project,model);
    function draw(cam){
      renderer.render(cam,w,320,240);
      let px=new Uint8Array(4);gl.readPixels(160,120,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
      s.pixel=Array.from(px);
      const err=gl.getError();if(err)throw Error('WebGL error '+err)
    }
    measure('first_draw_ms',()=>draw(project.camera));
    measure('same_frame_ms',()=>draw(project.camera));
    let alt=project.camera.slice();alt[0]+=8;
    measure('orbit_ms',()=>draw(alt));
    s.done=true
    }catch(e){window.stats.error=String(e)}
    </script>"""
    )


def blood(path, exe):
    result = subprocess.run(
        [
            exe,
            "eval",
            path.as_uri(),
            "--script",
            "window.stats",
            "--settle-ms",
            "95000",
            "--timeout",
            "110000",
        ],
        check=True,
        capture_output=True,
        text=True,
        timeout=120,
    )
    return json.loads(result.stdout)


def chrome(path, exe):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=exe,
            args=[
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--disable-dev-shm-usage",
            ],
        )
        tab = browser.new_page()
        tab.set_content(path.read_text(), timeout=120000)
        stats = tab.evaluate("window.stats")
        browser.close()
        return stats


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chromium", default=shutil.which("chromium"))
    parser.add_argument("--blood", default=shutil.which("blood-browser"))
    parser.add_argument("--runs", type=int, default=1)
    args = parser.parse_args()
    if not (args.blood or args.chromium):
        parser.error("Pass a browser binary")
    failed = False
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "compare.html"
        path.write_text(page())
        for i in range(args.runs):
            order = [("Blood", args.blood, blood), ("Chromium", args.chromium, chrome)]
            if i % 2:
                order.reverse()
            for name, exe, fn in order:
                if not exe:
                    continue
                result = fn(path, exe)
                print(json.dumps(dict(run=i + 1, browser=name, **result)), flush=True)
                if not result.get("done"):
                    failed = True
    if failed:
        raise SystemExit("Incomplete render")


if __name__ == "__main__":
    main()
