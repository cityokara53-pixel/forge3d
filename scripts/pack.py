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
        "README.md",
        "pyproject.toml",
        "forge3d/*.py",
        "integrations/*.py",
        "integrations/*.json",
        "examples/*.json",
        "examples/scout.png",
        "scripts/*.py",
        "benchmarks/*.py",
        "benchmarks/linux.json",
        "tests/*.py",
        ".github/workflows/test.yml",
        ".gitignore",
    ]:
        for file in sorted(root.glob(pattern)):
            z.write(file, file.relative_to(root).as_posix())
print(release)
