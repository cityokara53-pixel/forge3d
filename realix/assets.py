"""Lazy .r3d imports with checked failure effects and per-compilation caching."""

import struct
import math


class ModelError(Exception):
    def __init__(self, kind, message):
        super().__init__(message)
        self.kind = kind


class Library:
    effects = {"MissingFile", "InvalidModel"}

    def __init__(self, folder):
        self.folder = folder
        self.functions = {}
        self.cache = {}

    def declare(self, name, file, word, *effects):
        if (
            not name.isidentifier()
            or name in self.functions
            or word != "fails"
            or set(effects) != self.effects
        ):
            raise ModelError(
                "InvalidDeclaration",
                "Asset loaders must declare MissingFile and InvalidModel",
            )
        self.functions[name] = file

    def load(self, file):
        if file in self.cache:
            return self.cache[file]
        try:
            blob = (self.folder / file).read_bytes()
        except FileNotFoundError as e:
            raise ModelError("MissingFile", str(e)) from e
        except OSError as e:
            raise ModelError("InvalidModel", str(e)) from e
        if len(blob) < 12:
            raise ModelError("InvalidModel", "Missing binary header")
        magic, nv, nf = struct.unpack_from("<4sII", blob)
        end = 12 + nv * 24
        if (
            magic != b"R3D1"
            or not 0 < nv <= 5000000
            or not 0 < nf <= 5000000
            or end + nf * 44 != len(blob)
        ):
            raise ModelError("InvalidModel", "Invalid model size or version")
        for x, y, z, *normal in struct.iter_unpack("<6f", blob[12:end]):
            if (
                not all(abs(a) <= 1e8 for a in (x, y, z))
                or not 0.9 < sum(a * a for a in normal) < 1.1
            ):
                raise ModelError("InvalidModel", "Bad vertex or normal")
        for a, b, c, *mat in struct.iter_unpack("<3I8f", blob[end:]):
            if max(a, b, c) >= nv or not all(0 <= v <= 1 for v in mat):
                raise ModelError("InvalidModel", "Bad face or surface")
        self.cache[file] = blob
        return blob

    def resolve(self, ref, handlers):
        if not ref.startswith("@"):
            if handlers:
                raise ModelError(
                    "InvalidDeclaration", "Declare an asset before using catch"
                )
            return self.load(ref)
        propagate = ref.endswith("?")
        key = ref[1:].removesuffix("?")
        if key not in self.functions:
            raise ModelError("InvalidDeclaration", "Unknown asset " + key)
        catches = {}
        if len(handlers) % 3:
            raise ModelError("InvalidDeclaration", "Expected catch Error fallback.r3d")
        for i in range(0, len(handlers), 3):
            word, e, file = handlers[i : i + 3]
            if word != "catch" or e not in self.effects or e in catches:
                raise ModelError("InvalidDeclaration", "Unknown or repeated handler")
            catches[e] = file
        if not propagate and set(catches) != self.effects:
            raise ModelError(
                "UnhandledFailure",
                "Append ? to propagate remaining failures or catch both effects",
            )
        try:
            return self.load(self.functions[key])
        except ModelError as exc:
            if exc.kind not in catches:
                raise
            return self.load(catches[exc.kind])
