"""Generate the self-contained browser studio, no build dependencies."""

import json, base64
from pathlib import Path

root = Path(__file__).parent


def encoded(name):
    return base64.b64encode((root / "assets" / name).read_bytes()).decode("ascii")


def build():
    examples = {p.stem: p.read_text() for p in sorted((root / "scenes").glob("*.rlx"))}
    script = (
        "const examples="
        + json.dumps(examples)
        + ";\nconst env64='"
        + encoded("studio.hdr")
        + "';\n"
    )
    script += ";\n".join(
        (root / f).read_text()
        for f in ["core.js", "webgl.js", "exchange.js", "video.js", "app.js"]
    )
    html = (
        (root / "index.html")
        .read_text()
        .replace(
            "__STYLE__",
            (root / "ui.css").read_text().replace("__FONT__", encoded("inter.woff2")),
        )
        .replace("__BUNDLE__", script.replace("</script", "<\\/script"))
    )
    html += (
        "\n<!-- Studio Small 08 from Poly Haven (CC0).\n"
        + (root / "assets/Inter-OFL.txt").read_text()
        + " -->"
    )
    (root.parent / "Realix.html").write_text(html)


if __name__ == "__main__":
    build()
