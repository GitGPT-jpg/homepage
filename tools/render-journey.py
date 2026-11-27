#!/usr/bin/env python3
"""Composite the opening in landscape or portrait. See assets/journey/CREDITS.md."""
import argparse
import math
from pathlib import Path
import subprocess

from PIL import Image

FPS = 24
DURATION = 28.5
RADIUS_KM = 6371
DISC_FRACTION = .91
SPANS = (2400, 460, 88, 17)
SPACE = (4, 7, 13)
BICUBIC = Image.Resampling.BICUBIC


def ease(t, start, end):
    u = max(0, min(1, (t-start) / (end-start)))
    return u*u*(3-2*u)


def geometric(start, end, progress):
    return start * (end/start)**progress


def weighted(a, b, alpha):
    if alpha <= 0:
        return a
    if alpha >= 1:
        return b
    return Image.blend(a, b, alpha)


class Clip:
    """Decode sequentially at the output cadence; freeze the last frame at EOF."""
    def __init__(self, path, size, focal_x, focal_y=.5):
        w,h = size
        vf = (f'fps={FPS},scale={w}:{h}:force_original_aspect_ratio=increase,'
              f'crop={w}:{h}:(iw-ow)*{focal_x}:(ih-oh)*{focal_y},setsar=1')
        self.process = subprocess.Popen(
            ['ffmpeg','-loglevel','error','-threads','2','-i',str(path),'-an',
             '-vf',vf,'-filter_threads','2','-threads','1','-f','rawvideo','-pix_fmt','rgb24','-'],
            stdout=subprocess.PIPE)
        self.size = size
        self.frame = None
        self.index = -1

    def at(self, seconds):
        index = max(0, math.floor(seconds*FPS + .001))
        while self.index < index:
            data = self.process.stdout.read(self.size[0]*self.size[1]*3)
            if not data:
                if self.frame is None:
                    raise RuntimeError('No frames decoded from clip')
                break
            self.frame = Image.frombytes('RGB', self.size, data)
            self.index += 1
        return self.frame

    def close(self):
        self.process.terminate()
        self.process.stdout.read()
        self.process.wait()
        self.process.stdout.close()


class Flight:
    def __init__(self, size, inputs, regions):
        self.size = size
        self.long = max(size)
        self.full = self.long / min(size) * 2*RADIUS_KM/DISC_FRACTION
        self.plates = {}
        for city in ('santiago','beijing'):
            globe = Image.open(inputs/f'orbit-{city}.webp').convert('RGB')
            self.plates[city] = [(2*RADIUS_KM/DISC_FRACTION, globe)]
            for km in SPANS:
                img = Image.open(regions/f'{city}-{km}.webp').convert('RGB')
                self.plates[city].append((km,img))
        side = min(size)
        self.orbit = Clip(inputs/'orbit-transit.mp4', (side,side), .5)
        self.city = Clip(inputs/'santiago.mp4', size, .87)
        self.andes = Clip(inputs/'andes.mp4', size, .50)
        temple_clip = 'beijing-portrait.mp4' if size[1] > size[0] else 'beijing.mp4'
        self.temple = Clip(inputs/temple_clip, size, .50, .42)

    def project(self, city, span):
        # Every plate is centred on the same landmark in the same orthographic basis.
        # Both screen axes are sampled at the same km/pixel, in both aspect ratios.
        layers = self.plates[city]
        last = 0
        for i,(km,_) in enumerate(layers[1:],1):
            if km/span >= 1.45:
                last = i
        frame = None
        for i in range(last,len(layers)):
            km,plate = layers[i]
            coverage = km/span
            if i > 0 and coverage <= 1:
                break
            pixel = plate.width * span / (self.long * km)
            hw,hh = self.size[0]*pixel/2, self.size[1]*pixel/2
            c = plate.width/2
            box = (c-hw,c-hh,c+hw,c+hh)
            layer = plate.transform(self.size, Image.Transform.EXTENT, box, BICUBIC, fillcolor=SPACE)
            if frame is None:
                frame = layer
            else:
                frame = weighted(frame, layer, ease(coverage,1,1.45))
        return frame

    def frame(self,t):
        if t < 4.35:
            span = geometric(self.full,13,ease(t,.65,4.2))
            ground = self.project('santiago',span)
            if t < 3.65:
                return ground
            return weighted(ground,self.city.at(t-3.65),ease(t,3.65,4.35))
        if t < 7.85:
            city = self.city.at(t-3.65)
            if t < 7.45:
                return city
            return weighted(city,self.andes.at(t-7.45),ease(t,7.45,7.85))
        if t < 11.7:
            if t < 10.2:
                return self.andes.at(t-7.45)
            span = geometric(380,self.full,ease(t,10.2,11.7))
            earth = self.project('santiago',span)
            if t < 10.85:
                return weighted(self.andes.at(t-7.45),earth,ease(t,10.2,10.85))
            return earth
        if t < 16.7:
            frame = Image.new('RGB',self.size,SPACE)
            orbit = self.orbit.at(t-11.7)
            frame.paste(orbit,((self.size[0]-orbit.width)//2,(self.size[1]-orbit.height)//2))
            return frame
        if t < 20.25:
            span = geometric(self.full,13,ease(t,16.7,20.15))
            ground = self.project('beijing',span)
            if t < 19.55:
                return ground
            return weighted(ground,self.temple.at(t-19.55),ease(t,19.55,20.25))
        if t < 23.65:
            return self.temple.at(t-19.55)
        span = geometric(13,self.full,ease(t,23.65,27.75))
        ground = self.project('beijing',span)
        if t < 24.35:
            return weighted(self.temple.at(t-19.55),ground,ease(t,23.65,24.35))
        return ground

    def close(self):
        for clip in (self.orbit,self.city,self.andes,self.temple):
            clip.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inputs', required=True, type=Path)
    parser.add_argument('--regions',type=Path,help='Optional separate region-plate directory')
    parser.add_argument('--out',type=Path,default=Path('assets/journey'))
    parser.add_argument('--portrait',action='store_true')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    size = (720,1280) if args.portrait else (1600,900)
    rate, buf = ('1350k', '2400k') if args.portrait else ('2200k','3600k')
    name = 'portrait' if args.portrait else 'landscape'
    flight = Flight(size,args.inputs,args.regions or args.inputs)
    cmd = ['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
           '-s',f'{size[0]}x{size[1]}','-r',str(FPS),'-i','-','-an',
           '-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-profile:v','high',
           '-preset','fast','-crf','24','-maxrate',rate,'-bufsize',buf,
           '-g',str(FPS*2),'-threads','3','-pix_fmt','yuv420p','-colorspace','bt709',
           '-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',
           str(args.out/f'{name}.mp4')]
    try:
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
            for i in range(round(DURATION*FPS)):
                frame = flight.frame(i/FPS)
                encoder.stdin.write(frame.tobytes())
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError('ffmpeg failed')
    finally:
        flight.close()


if __name__ == '__main__':
    main()
