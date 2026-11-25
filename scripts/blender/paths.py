"""Shared path helpers for the headless Blender asset scripts.

Scripts in scripts/blender/ must never hardcode machine-specific absolute
paths. Resolve everything from this file's location instead:

    from paths import out_path
    OUT_GLB = out_path('public/models/props/voice-tube.glb')

`blender -b -P scripts/blender/foo.py` puts the script's directory on
sys.path, so the plain import works. When a script is exec()ed in-process
by another script, the execing script's directory is already on sys.path.
As a last resort, set FURIAPOLIS_ROOT to the repo root.
"""

import os
from pathlib import Path


def repo_root() -> Path:
    """Repository root, regardless of checkout location."""
    env = os.environ.get('FURIAPOLIS_ROOT')
    if env:
        return Path(env).resolve()
    # paths.py lives at <repo>/scripts/blender/paths.py
    return Path(__file__).resolve().parents[2]


def out_path(rel: str) -> str:
    """Absolute path (str, for Blender exporters) under the repo root.

    A trailing slash in `rel` is preserved in the result ( callers like
    ``DIR + 'file.glb'`` rely on it)::

        out_path('public/models/kit')   # -> <repo>/public/models/kit
        out_path('public/models/kit/')  # -> <repo>/public/models/kit/
    """
    trailing = rel.endswith('/')
    path = repo_root() / rel
    s = str(path)
    return s + '/' if trailing and not s.endswith('/') else s
