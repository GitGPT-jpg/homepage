"""Vendor the licensed Melnavala summer skyline photograph at native size.
Source page: https://commons.wikimedia.org/wiki/File:Sky_Costanera_2024.jpg
CC BY-SA 4.0. Only the WebP derivative is kept, never an upscaled image.
"""
import base64, hashlib, io, pathlib, urllib.request
from PIL import Image, ImageOps

url="https://upload.wikimedia.org/wikipedia/commons/8/80/Sky_Costanera_2024.jpg"
dest=pathlib.Path("assets/atmosphere/hd/santiago-cinema.webp")
expected_size=(3898,2041)
if not dest.exists():
    req=urllib.request.Request(url,headers={"User-Agent":"GitGPT-homepage/1.0 (personal noncommercial site; https://github.com/GitGPT-jpg/homepage)"})
    with urllib.request.urlopen(req,timeout=45) as res:
        raw=res.read(12*1024*1024+1)
    assert len(raw)<12*1024*1024
    print("SOURCE_SHA256="+hashlib.sha256(raw).hexdigest())
    with Image.open(io.BytesIO(raw)) as original:
        im=ImageOps.exif_transpose(original).convert("RGB")
        assert im.size==expected_size, im.size
        im.save(dest,format="WEBP",quality=94,method=6,icc_profile=im.info.get("icc_profile"))
with Image.open(dest) as im:
    assert im.size==expected_size, im.size
    print("DERIVATIVE_SHA256="+hashlib.sha256(dest.read_bytes()).hexdigest())
    im.thumbnail((640,400))
    buf=io.BytesIO()
    im.save(buf,format="JPEG",quality=78)
    print("PHOTO_PREVIEW="+base64.b64encode(buf.getvalue()).decode())
