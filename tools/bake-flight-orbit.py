#!/usr/bin/env python3
"""Prepare a rectilinear 8x8 scrub atlas and registered, higher resolution end plates.

Inputs are the public, already-attributed Earth textures shipped with the site.
Run from the repository root: python tools/bake-flight-orbit.py --assets assets --out assets/atmosphere
Requires NumPy and Pillow with WebP support.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

SCL = (-33.417, -70.607)
PEK = (39.8837, 116.4066)
RADIUS = 0.45
SPACE = np.array([6, 10, 18], np.float32) / 255
STILL_SIZE = 1536
CELL = 384
COUNT = 64


def ease(low, high, values):
    t = np.clip((values - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def normalized(v):
    return v / np.linalg.norm(v)


def route(t):
    """Ease across South America, the Atlantic, southern Europe, and Eurasia."""
    u = t * t * (3 - 2 * t)
    lat = SCL[0] + (PEK[0] - SCL[0]) * u + 37 * np.sin(np.pi * u) ** 2
    lon = SCL[1] + (PEK[1] - SCL[1]) * u
    return lat, lon


class EarthAtlas:
    def __init__(self, assets, width):
        size = (width, width // 2)
        self.day = self.texture(assets / 'earth-day-8192.webp', 'RGB', size)
        self.cloud = self.texture(assets / 'earth-clouds-4096.webp', 'L', size)
        lights = self.texture(assets / 'earth-night-4096.webp', 'RGB', size)
        # The source includes terrain rendered in very dark blue. Warm excess
        # isolates the light field and keeps polar ice from turning orange.
        warm = np.maximum(0, lights[:, :, 0].astype(np.int16) - lights[:, :, 2])
        self.night = np.uint8(np.minimum(255, 1.30 * warm + 0.45 * lights[:, :, 0]))
        self.width, self.height = size

    @staticmethod
    def texture(path, mode, size):
        with Image.open(path) as source:
            return np.asarray(source.convert(mode).resize(size, Image.Resampling.LANCZOS))

    def lookup(self, lon, lat):
        sx = (lon / (2 * np.pi) + 0.5) * self.width - 0.5
        sy = np.clip((0.5 - lat / np.pi) * self.height - 0.5, 0, self.height - 1)
        ix, iy = np.floor(sx).astype(np.int32), np.floor(sy).astype(np.int32)
        fx, fy = (sx - ix).astype(np.float32), (sy - iy).astype(np.float32)
        ix0, ix1 = ix % self.width, (ix + 1) % self.width
        iy1 = np.minimum(iy + 1, self.height - 1)

        def bilinear(tex):
            ax, ay = (fx[:, None], fy[:, None]) if tex.ndim == 3 else (fx, fy)
            a = tex[iy, ix0] * (1 - ax) + tex[iy, ix1] * ax
            b = tex[iy1, ix0] * (1 - ax) + tex[iy1, ix1] * ax
            return (a * (1 - ay) + b * ay) / 255

        return bilinear(self.day), bilinear(self.cloud), bilinear(self.night)


def encode_rgb(rgb):
    return np.uint8(np.clip(rgb * 255 + 0.5, 0, 255))


class Globe:
    def __init__(self, size):
        radius = size * RADIUS
        # Pixel centres; east to screen-right and local geographic north to screen-up.
        axis = (np.arange(size, dtype=np.float32) + 0.5 - 0.5 * size) / radius
        x, y = np.meshgrid(axis, -axis)
        radial = np.hypot(x, y)
        self.inside = radial <= 1
        self.x = x[self.inside]
        self.y = y[self.inside]
        self.z = np.sqrt(np.maximum(0, 1 - self.x**2 - self.y**2))
        self.edge = np.clip((1 - radial[self.inside]) * radius + 0.5, 0, 1)[:, None]

        # A cinematic compressing of local solar time throughout the journey: the
        # camera-relative illumination remains coherent between the plates and atlas.
        light = normalized(np.array([-0.69, 0.65, 0.32], np.float32))
        self.ndl = self.x * light[0] + self.y * light[1] + self.z * light[2]
        self.day = ease(-0.10, 0.16, self.ndl)
        self.sun = ((0.12 + 1.16 * np.maximum(self.ndl, 0) ** 0.45) * self.day)[:, None]
        self.twilight = np.exp(-((self.ndl - 0.025) / 0.15) ** 2)
        h = normalized(light + np.array([0, 0, 1], np.float32))
        self.glint = np.maximum(0, self.x * h[0] + self.y * h[1] + self.z * h[2]) ** 43
        limb = ease(0.01, 0.75, self.ndl)
        grazing = (1 - self.z) ** 4.6
        self.rim_blue = (grazing * (0.035 + 0.35 * limb))[:, None]
        self.rim_amber = (np.exp(-((1 - radial[self.inside]) / 0.006) ** 2)
                          * self.twilight * ease(-0.6, 0.25, self.y))[:, None]

        delta = np.maximum(0, radial - 1)
        limb_dot = (x * light[0] + y * light[1]) / np.maximum(radial, 0.01)
        sunlight = ease(0.04, 0.83, limb_dot)
        silver = (0.13 * np.exp(-delta / 0.0042) + 0.04 * np.exp(-delta / 0.013)) * sunlight
        amber = np.exp(-delta / 0.0028) * np.exp(-((limb_dot - 0.045) / 0.17) ** 2) * ease(-0.6, 0.25, y)
        glow = SPACE + silver[:, :, None] * np.array([0.32, 0.65, 1.0])
        glow += amber[:, :, None] * np.array([0.40, 0.16, 0.035])
        self.base = encode_rgb(glow)
        self.alpha = Image.fromarray(np.uint8(255 * (1 - ease(1.04, 1.075, radial))))

    def render(self, textures, center):
        lat0, lon0 = np.deg2rad(center)
        lat = np.arcsin(np.clip(self.y * np.cos(lat0) + self.z * np.sin(lat0), -1, 1))
        lon = lon0 + np.arctan2(self.x, self.z * np.cos(lat0) - self.y * np.sin(lat0))
        ground, density, lights = textures.lookup(lon, lat)

        water = ease(0.015, 0.105, ground[:, 2] - np.maximum(ground[:, 0], ground[:, 1]))
        land = ground * np.array([0.89, 0.92, 0.85], np.float32) + np.array([0.029, 0.020, 0.021], np.float32)
        ocean = ground * np.array([0.59, 0.69, 0.73]) + np.array([0.027, 0.084, 0.136])
        surface = land + (ocean - land) * water[:, None]
        day = surface * self.sun
        day += (self.glint * water * self.day)[:, None] * np.array([0.27, 0.34, 0.39])
        cloud = np.clip(density ** 1.15 * 0.87, 0, 0.94)
        # Dense cloud decks carry sunlight; wisps keep some silver-blue sky fill.
        cloud_light = (0.106 + 1.01 * np.maximum(self.ndl, 0) ** 0.42) * self.day
        cloud_color = cloud_light[:, None] * np.array([0.91, 0.96, 1.0])
        cloud_color += np.array([0.023, 0.038, 0.060]) * (1 - self.day[:, None])
        earth = day * (1 - cloud[:, None]) + cloud_color * cloud[:, None]
        night = 1 - self.day
        earth += (night[:, None] * (surface * 0.07 + np.array([0.009, 0.016, 0.029])))
        mapped_lights = np.clip((lights - 0.030) / 0.970, 0, 1) ** 0.76
        earth += (night * (1 - 0.80 * cloud) * mapped_lights)[:, None] * np.array([1.14, 0.77, 0.41])
        earth += (self.twilight * (0.40 + 0.60 * cloud))[:, None] * np.array([0.051, 0.024, 0.015])
        earth += self.rim_blue * np.array([0.33, 0.65, 0.96])
        earth += self.rim_amber * np.array([0.58, 0.26, 0.055])
        result = self.base.copy()
        result[self.inside] = encode_rgb(earth * self.edge + self.base[self.inside] / 255 * (1 - self.edge))
        image = Image.fromarray(result)
        image.putalpha(self.alpha)
        return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--assets', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    out = args.out
    out.mkdir(exist_ok=True, parents=True)
    high = EarthAtlas(args.assets, 6144)
    globe = Globe(STILL_SIZE)
    plates = [globe.render(high, center) for center in (SCL, PEK)]
    for name, img in zip(('earth-west', 'earth-east'), plates):
        img.save(out / (name + '.webp'), quality=88, method=6)
    del globe, high
    globe = Globe(CELL * 2)
    textures = EarthAtlas(args.assets, 2304)
    grid = Image.new('RGBA', (8 * CELL, 8 * CELL))
    for frame in range(COUNT):
        if frame in (0, COUNT - 1):
            view = plates[frame // (COUNT - 1)]
        else:
            view = globe.render(textures, route(frame / (COUNT - 1)))
        grid.paste(view.resize((CELL, CELL), Image.Resampling.LANCZOS), ((frame % 8) * CELL, (frame // 8) * CELL))
    grid.save(out / 'earth-turn.webp', quality=86, method=6)

    with Image.open(out / 'earth-turn.webp') as atlas:
        atlas.resize((1024, 1024), Image.Resampling.LANCZOS).save(out / 'earth-turn-small.webp', quality=78, method=6)


if __name__ == '__main__':
    main()
