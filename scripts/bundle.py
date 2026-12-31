"""Build a portable Python zip application without vendoring dependencies."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
dest = root / "dist" / "forge3d.pyz"
dest.parent.mkdir(exist_ok=True)
with ZipFile(dest, "w", compression=ZIP_DEFLATED) as z:
    z.writestr("__main__.py", "from forge3d.cli import main\nraise SystemExit(main())\n")
    for path in sorted((root / "forge3d").glob("*.py")):
        z.write(path, path.relative_to(root).as_posix())
print(dest)
