"""Build an importable agent archive from an explicit allowlist."""

import subprocess
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable, str(root / "scripts" / "bundle.py")], check=True)
release = root / "dist" / "Forge3D-AI.zip"
with ZipFile(release, "w", compression=ZIP_DEFLATED) as z:
    z.write(root / "dist" / "forge3d.pyz", "forge3d.pyz")
    for pattern in [
        "FOR_AI.md",
        "CHAT.md",
        "web/*.mjs",
        "web/*.md",
        "web/gpu.js",
        "web/realix/*",
        "realix/**/*",
        "examples/amir-hd/*",
        "examples/Amir.glb",
        "examples/Amir.md",
        "GEMINI.md",
        "portable/forge3d_ai.py",
        "README.md",
        "pyproject.toml",
        "forge3d/*.py",
        "integrations/*.py",
        "integrations/*.json",
        "examples/*.json",
        "examples/*.png",
        "scripts/*.py",
        "benchmarks/*.py",
        "benchmarks/*.json",
        "tests/*.py",
        ".github/workflows/test.yml",
        ".gitignore",
    ]:
        for file in sorted(root.glob(pattern)):
            if not file.is_file() or "__pycache__" in file.parts or file.name in {"render", "fast"}:
                continue
            z.write(file, file.relative_to(root).as_posix())
print(release)
