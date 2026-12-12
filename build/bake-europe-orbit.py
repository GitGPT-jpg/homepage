"""Render the eastbound, 64-view non-WebGL fallback from the shipped Earth textures."""
import importlib.util
import json
import math
from pathlib import Path
import subprocess
import sys

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
HD = ROOT / 'assets/atmosphere/hd'


def centres():
    script = """
    global.window={};
    require('./assets/atmosphere/journey-path.js');
    const path=window.ZTPalaceJourney.europe;
    console.log(JSON.stringify(Array.from({length:64},(_,i)=>path.at(i/63))));
    """
    points = json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))
    for i, (lat, lon) in enumerate(points):
        t = i / 63
        ref_lat = -33.417 * (1-t) + 39.915888888889 * t + 50 * math.sin(t * math.pi)
        ref_lon = -70.607 * (1-t) + 116.39066666667 * t
        if max(abs(lat-ref_lat), abs(lon-ref_lon)) > 1e-9:
            raise ValueError(f'Camera {i} is off the eastbound route')
    return points


def bake():
    spec = importlib.util.spec_from_file_location('orbit', ROOT / 'tools/bake-flight-orbit.py')
    orbit = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(orbit)
    Image.MAX_IMAGE_PIXELS = 16384 * 8192

    class Fields(orbit.NativeTextures):
        def __init__(self):
            self.day = self.read(HD / 'earth-day-16384.jpg', 'RGB', 5400)
            self.cloud = self.read(HD / 'earth-clouds-8192.webp', 'L', 4096)
            self.night = self.read(HD / 'earth-lights-8192.webp', 'L', 4096)

    globe, fields = orbit.Globe(1024), Fields()
    size = 768
    atlas = Image.new('RGBA', (size * 8, size * 8))
    for i, centre in enumerate(centres()):
        if i in (0, 63):
            name = 'west' if i == 0 else 'palace'
            frame = Image.open(HD / f'earth-{name}-4k.webp')
        else:
            frame = globe.render(fields, centre)
        with frame:
            atlas.paste(frame.resize((size, size), Image.Resampling.LANCZOS),
                        (i % 8 * size, i // 8 * size))
    atlas.save(HD / 'earth-europe-turn-hd.webp', quality=86, method=5)


if __name__ == '__main__':
    sys.dont_write_bytecode = True
    bake()
