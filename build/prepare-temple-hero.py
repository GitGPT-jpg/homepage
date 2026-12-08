import hashlib, urllib.request, urllib.parse, io, pathlib, base64
from PIL import Image, ImageOps
sources=[
 ("beijing-hero-winter8.webp","20200110_Temple_of_Heaven-8.jpg",None,(5760,3840)),
 ("beijing-hero-winter12.webp","20200110_Temple_of_Heaven-12.jpg",None,(5760,3840)),
 ("beijing-hero-full.webp","Hall_of_Prayer_for_Good_Harvest_full_exterior_view.jpg",None,(5887,3790)),
 ("beijing-hero-portrait.webp","Hall_of_Prayer_for_Good_Harvests_tight_vertical.jpg",None,(3928,5352))
]
for dest,filename,sha,size in sources:
    h=hashlib.md5(filename.encode()).hexdigest()
    url=f"https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(filename)}"
    request=urllib.request.Request(url,headers={"User-Agent":"GitGPT-homepage/1.0 (personal website; https://github.com/GitGPT-jpg/homepage)"})
    with urllib.request.urlopen(request,timeout=45) as r: raw=r.read(20*1024*1024+1)
    if sha: assert hashlib.sha1(raw).hexdigest()==sha
    print("SOURCE",dest,hashlib.sha256(raw).hexdigest())
    with Image.open(io.BytesIO(raw)) as orig:
        im=ImageOps.exif_transpose(orig).convert("RGB")
        assert im.size==size,im.size
        path=pathlib.Path("assets/atmosphere/hd")/dest
        im.save(path,format="WEBP",quality=94,method=4,icc_profile=im.info.get("icc_profile"))
        print("VERIFIED",dest,im.size,hashlib.sha256(path.read_bytes()).hexdigest())
        im.thumbnail((800,560))
        buf=io.BytesIO();im.save(buf,format="JPEG",quality=82)
        print("HERO_PREVIEW_"+dest+"="+base64.b64encode(buf.getvalue()).decode())
