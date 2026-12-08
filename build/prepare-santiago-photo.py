"""Vendor the licensed Melnavala summer skyline photograph at native size.
Source page: https://commons.wikimedia.org/wiki/File:Sky_Costanera_2024.jpg
CC BY-SA 4.0. Only the WebP derivative is kept, never an upscaled image.
"""
import hashlib, io, pathlib, urllib.request
from PIL import Image, ImageOps

url="https://upload.wikimedia.org/wikipedia/commons/8/80/Sky_Costanera_2024.jpg"
dest=pathlib.Path("assets/atmosphere/hd/santiago-cinema.webp")
expected_size=(3898,2041)
if not dest.exists():
    req=urllib.request.Request(url,headers={"User-Agent":"GitGPT-homepage/1.0 (personal noncommercial site; https://github.com/GitGPT-jpg/homepage)"})
    with urllib.request.urlopen(req,timeout=45) as res:
        raw=res.read(12*1024*1024+1)
    assert len(raw)<12*1024*1024
    assert hashlib.sha256(raw).hexdigest()=="4c9a605f83e6506c88c227d7141072a379eba28aae35887f772f2417ccae652d", "Unexpected source revision"
    with Image.open(io.BytesIO(raw)) as original:
        im=ImageOps.exif_transpose(original).convert("RGB")
        assert im.size==expected_size, im.size
        im.save(dest,format="WEBP",quality=94,method=6,icc_profile=im.info.get("icc_profile"))
with Image.open(dest) as im:
    assert im.size==expected_size, im.size
    assert hashlib.sha256(dest.read_bytes()).hexdigest()=="6b8ed4cba02a25dbcd400471673b97296cda9677a7e7279e6fb09aef45f3a5c1", "Unexpected vendored image revision"
    print("Verified native Santiago photograph",im.size)
