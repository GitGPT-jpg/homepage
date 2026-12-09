"""Fetch explicitly licensed sources, verify original SHA1, retain native pixels.
Generated photo derivatives stay under the respective CC BY-SA license.
"""
import hashlib
import io
import pathlib
import urllib.request
from PIL import Image, ImageOps
SOURCES=[
 ("beijing-cinema.webp","https://upload.wikimedia.org/wikipedia/commons/2/21/Beijing_China_Hall-of-Prayer-for-Good-Harvests-01.jpg","09a7fbb7c673eceae7bc81e98914154b32640788",(3601,2783)),
 ("beijing-tall-cinema.webp","https://upload.wikimedia.org/wikipedia/commons/b/b6/Beijing_-_Hall_of_Prayer_for_Good_Harvests_at_the_Temple_of_Heaven.jpg","ce5550e1348b319c324e668aaeef76bd57930021",(2894,3835)),
]
base=pathlib.Path("assets/atmosphere/hd")
for file,url,digest,size in SOURCES:
    dest=base/file
    if dest.exists():
        with Image.open(dest) as im: assert im.size==size
        print("existing",file,size)
        continue
    req=urllib.request.Request(url,headers={"User-Agent":"GitGPT-homepage/1.0 (personal noncommercial website; https://github.com/GitGPT-jpg/homepage)"})
    with urllib.request.urlopen(req,timeout=45) as response:
        raw=response.read(20*1024*1024+1)
    assert hashlib.sha1(raw).hexdigest()==digest, "Original image checksum changed"
    with Image.open(io.BytesIO(raw)) as im:
        im=ImageOps.exif_transpose(im).convert("RGB")
        assert im.size==size
        im.save(dest,format="WEBP",quality=94,method=6,icc_profile=im.info.get("icc_profile"))
    print("verified",file,size,dest.stat().st_size,hashlib.sha256(dest.read_bytes()).hexdigest())

# A real February panorama, with the historic central axis retained.
# Crop the outermost side wings to fit 16:9 / 21:9 without a 60 MiB decode.
PANORAMA_URL="https://upload.wikimedia.org/wikipedia/commons/2/23/Hall_of_Prayer_for_Good_Harvests.JPG"
PANORAMA_SHA1="b060efaa424e9d71a396fd2c573971fe44be971c"
PANORAMA_SIZE=(8192,1856)
PANORAMA_CROP=(1220,0,6260,1856)
dest=base/"beijing-panorama-cinema.webp"
if dest.exists():
    with Image.open(dest) as im: assert im.size==(5040,1856)
    print("existing panorama",dest)
else:
    req=urllib.request.Request(PANORAMA_URL,headers={"User-Agent":"GitGPT-homepage/1.0 (personal noncommercial website; https://github.com/GitGPT-jpg/homepage)"})
    with urllib.request.urlopen(req,timeout=45) as response:
        raw=response.read(20*1024*1024+1)
    assert hashlib.sha1(raw).hexdigest()==PANORAMA_SHA1, "Panorama source checksum changed"
    with Image.open(io.BytesIO(raw)) as im:
        im=ImageOps.exif_transpose(im).convert("RGB")
        assert im.size==PANORAMA_SIZE
        im.crop(PANORAMA_CROP).save(dest,format="WEBP",quality=92,method=6,icc_profile=im.info.get("icc_profile"))
    print("verified panorama",dest.stat().st_size,hashlib.sha256(dest.read_bytes()).hexdigest())
