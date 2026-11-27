#!/usr/bin/env python3
"""Bake two orbital plates and the intervening spherical camera move from the homepage Earth textures.

From the repository root:
    python tools/build-journey-orbit.py --assets assets --out ../journey-inputs
Requires Python, Pillow, NumPy, and ffmpeg with libx264. The Earth is rendered in
an undistorted orthographic projection with geographic north up and a constant
angular radius. Screen-relative sunlight keeps the photographic journey readable.
"""
import argparse
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

SANTIAGO = (-33.417, -70.606)
BEIJING = (39.8837, 116.4066)
OCEAN = np.array([0.042, 0.113, 0.195], np.float32)
SPACE = np.array([4, 7, 13], np.float32) / 255
SUN = np.array([-0.60, 0.34, 0.72], np.float32)
SUN /= np.linalg.norm(SUN)


def smooth(low, high, x):
    f = np.clip((x - low) / (high - low), 0, 1)
    return f * f * (3 - 2 * f)


def bake_textures(path):
    day = Image.open(path / 'earth-day-8192.webp').convert('RGB')
    cloud = Image.open(path / 'earth-clouds-4096.webp').convert('L').resize(day.size, Image.Resampling.BILINEAR)
    night = Image.open(path / 'earth-night-4096.webp').convert('L').resize(day.size, Image.Resampling.BILINEAR)
    w, h = day.size
    # A single packed map avoids resampling all three source plates every frame.
    atlas = np.empty((h, w, 4), np.uint8)
    for y in range(0, h, 128):
        box = (0, y, w, min(y + 128, h))
        col = np.asarray(day.crop(box), np.float32) / 255
        density = np.asarray(cloud.crop(box), np.float32) / 255
        # The Blue Marble ocean is exceptionally dark; lift only the blue water.
        water = smooth(0.01, 0.09, col[:, :, 2] - np.maximum(col[:, :, 0], col[:, :, 1]))
        col += water[:, :, None] * OCEAN
        opacity = np.clip(density ** 1.18 * 0.85, 0, 0.93)
        shadow = np.roll(density, 2, axis=1)
        col *= (1 - 0.15 * shadow[:, :, None])
        col = col * (1 - opacity[:, :, None]) + np.array([0.97, 0.976, 0.982]) * opacity[:, :, None]
        dest = atlas[y:box[3]]
        dest[:, :, :3] = np.clip(col * 255 + 0.5, 0, 255).astype(np.uint8)
        dest[:, :, 3] = np.asarray(night.crop(box))
    return atlas


def sample(atlas, lon, lat):
    h, w = atlas.shape[:2]
    u = (lon / (2 * np.pi) + 0.5) * w - 0.5
    v = np.clip((0.5 - lat / np.pi) * h - 0.5, 0, h - 1)
    ux, vy = np.floor(u).astype(np.int32), np.floor(v).astype(np.int32)
    fu, fv = (u - ux).astype(np.float32)[:, None], (v - vy).astype(np.float32)[:, None]
    u0, u1, v1 = ux % w, (ux + 1) % w, np.minimum(vy + 1, h - 1)
    top = atlas[vy, u0] * (1 - fu) + atlas[vy, u1] * fu
    bottom = atlas[v1, u0] * (1 - fu) + atlas[v1, u1] * fu
    return (top * (1 - fv) + bottom * fv) / 255


class Disc:
    def __init__(self, size):
        self.size = size
        radius = size * 0.455
        axis = (np.arange(size, dtype=np.float32) + 0.5 - size / 2) / radius
        x, y = np.meshgrid(axis, -axis)
        r = np.hypot(x, y)
        self.visible = r <= 1
        self.x = x[self.visible]
        self.y = y[self.visible]
        self.z = np.sqrt(np.maximum(0, 1 - self.x * self.x - self.y * self.y))
        ndl = self.x * SUN[0] + self.y * SUN[1] + self.z * SUN[2]
        daylight = smooth(-0.09, 0.22, ndl)
        self.day = (0.065 + 1.08 * (np.maximum(ndl, 0.0) ** 0.43))[:, None]
        warm = np.array([0.97, 0.69, 0.41], np.float32)
        self.lights = (1.15 * (1 - daylight))[:, None] * warm
        rim = (1 - self.z) ** 4 * (0.035 + 0.12 * daylight)
        self.haze = rim[:, None] * np.array([0.42, 0.7, 1], np.float32)
        self.edge = np.clip((1 - r[self.visible]) * radius + 0.5, 0, 1)[:, None]
        # Thin glow on the dayward limb; beyond this the backing is plain space.
        light = np.clip(x * SUN[0] + y * SUN[1] + 0.30, 0, 1)
        scatter = np.exp(-np.maximum(0, r - 1) / 0.009) * light
        space = SPACE + scatter[:, :, None] * np.array([0.045, 0.092, 0.15], np.float32)
        self.base = np.clip(space * 255 + 0.5, 0, 255).astype(np.uint8)

    def render(self, coords, atlas):
        lat0, lon0 = np.deg2rad(coords)
        sl, cl = np.sin(lat0), np.cos(lat0)
        latitude = np.arcsin(np.clip(self.y * cl + self.z * sl, -1, 1))
        longitude = lon0 + np.arctan2(self.x, self.z * cl - self.y * sl)
        tex = sample(atlas, longitude, latitude)
        earth = tex[:, :3] * self.day + tex[:, 3:] ** 1.35 * self.lights + self.haze
        output = self.base.copy()
        feathered = np.clip(earth * 255, 0, 255) * self.edge + output[self.visible] * (1 - self.edge)
        output[self.visible] = (feathered + 0.5).astype(np.uint8)
        return output


def camera(progress):
    # Soft endpoint slopes, increasing longitude through the Atlantic and Europe.
    t = progress * progress * (3 - 2 * progress)
    latitude = SANTIAGO[0] + (BEIJING[0] - SANTIAGO[0]) * t + 31 * np.sin(np.pi * t) ** 2
    longitude = SANTIAGO[1] + (BEIJING[1] - SANTIAGO[1]) * t
    return latitude, longitude


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--assets', type=Path, default=Path('assets'))
    ap.add_argument('--out', type=Path, default=Path('assets/journey'))
    ap.add_argument('--resolution', type=int, default=960)
    ap.add_argument('--still-size', type=int, default=1792)
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--seconds', type=float, default=5)
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    atlas = bake_textures(args.assets)

    plate = Disc(args.still_size)
    for location, coords in [('santiago', SANTIAGO), ('beijing', BEIJING)]:
        img = Image.fromarray(plate.render(coords, atlas))
        img.save(args.out / f'orbit-{location}.webp', quality=91, method=6)
    del plate

    # Match the source bandwidth to the projected disc. This suppresses the
    # high-frequency sparkle of subpixel terrain during a fast orbital move.
    film_width = int(np.ceil(np.pi * args.resolution))
    size = (film_width, film_width // 2)
    day = Image.fromarray(atlas[:, :, :3]).resize(size, Image.Resampling.LANCZOS)
    lights = Image.fromarray(atlas[:, :, 3]).resize(size, Image.Resampling.LANCZOS)
    atlas = np.dstack((np.asarray(day), np.asarray(lights)))
    disc = Disc(args.resolution)
    total = int(round(args.seconds * args.fps))
    name = args.out / 'orbit-transit.mp4'
    cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo',
           '-pix_fmt', 'rgb24', '-s', f'{disc.size}x{disc.size}', '-r', str(args.fps),
           '-i', '-', '-an', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '24',
           '-preset', 'medium', '-threads', '3', '-pix_fmt', 'yuv420p', '-vf',
           'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709',
           '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', str(name)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as process:
        for index in range(total):
            frame = disc.render(camera(index / (total - 1)), atlas)
            process.stdin.write(frame.tobytes())
        process.stdin.close()
        if process.wait():
            raise RuntimeError('ffmpeg failed to encode the orbit')
    print(f'Wrote {name} ({total} frames) and both endpoint plates.')


if __name__ == '__main__':
    main()
