"""Identify the ParticleGAN code that the release trainer and verifier load.

The upstream package has no __version__. Fingerprint all 230 Python files
in its source tree, including the training recipes. A checkout, a worktree
and an extracted source archive should give the same answer.
"""
from hashlib import sha256
from importlib.util import find_spec
from pathlib import Path

COMMIT = "0ee34a042146c8cfda9e0200783870b6b33eee83"
TREE = "606fa31666307abc8e899560a0d9907b0f0abe72d93fcb7a7935f7372e259e34"


def fingerprint(folder):
    files = sorted((f.relative_to(folder).as_posix(), f) for f in folder.rglob("*.py"))
    tree = sha256()
    for key, f in files:
        data = f.read_bytes().replace(b"\r\n", b"\n")
        tree.update(("particlegan/" + key).encode() + b"\0" + sha256(data).digest())
    return {"pythonFiles": len(files), "sha256": tree.hexdigest()}


def release(folder=None):
    if folder is None:
        spec = find_spec("particlegan")
        if not spec or not spec.origin:
            raise ImportError("Set PYTHONPATH to the ParticleGAN checkout described in docs/ROAD.md")
        folder = Path(spec.origin).resolve().parent
    result = fingerprint(folder)
    if result["sha256"] != TREE:
        raise ValueError(f"ParticleGAN in {folder} differs from {COMMIT}: {result}")
    return {"commit": COMMIT, **result}


if __name__ == "__main__":
    print(release())
