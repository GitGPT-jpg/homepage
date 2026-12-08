import hashlib, urllib.request, urllib.parse, io, pathlib, base64
from PIL import Image, ImageOps
sources=[
 ("beijing-hero-wide.webp","Hall_of_Prayer_for_Harvest_with_white_marble_foudation_@_Temple_of_Heaven_in_Beijing_-_panoramio.jpg","1fb7341de1fff87869a37753a88ffac187e462dc",(3600,2160)),
 ("beijing-hero-alt.webp","Beijing_Temple_of_Heaven_-_Flickr.jpg","9dc7796af241b4ffda6fe1f67f882bb7c4a36555",(3888,2592))
]
for dest,filename,sha,size in sources:
    h=hashlib.md5(filename.encode()).hexdigest()
    url=f"https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(filename)}"
    request=urllib.request.Request(url,headers={"User-Agent":"GitGPT-homepage/1.0 (personal website; https://github.com/GitGPT-jpg/homepage)"})
    with urllib.request.urlopen(request,timeout=45) as r: raw=r.read(20*1024*1024+1)
    assert hashlib.sha1(raw).hexdigest()==sha
    with Image.open(io.BytesIO(raw)) as orig:
        im=ImageOps.exif_transpose(orig).convert("RGB")
        assert im.size==size,im.size
        path=pathlib.Path("assets/atmosphere/hd")/dest
        im.save(path,format="WEBP",quality=96,method=6,icc_profile=im.info.get("icc_profile"))
        print("VERIFIED",dest,im.size,hashlib.sha256(path.read_bytes()).hexdigest())
        im.thumbnail((800,560))
        buf=io.BytesIO();im.save(buf,format="JPEG",quality=82)
        print("HERO_PREVIEW_"+dest+"="+base64.b64encode(buf.getvalue()).decode())
