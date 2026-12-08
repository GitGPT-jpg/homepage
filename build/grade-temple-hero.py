"""Native-resolution color and detail restoration; no fabricated architecture."""
import hashlib, urllib.request, io, pathlib, base64
from PIL import Image, ImageOps, ImageEnhance, ImageFilter
name="Hall_of_Prayer_for_Good_Harvest_full_exterior_view.jpg"
h=hashlib.md5(name.encode()).hexdigest()
url=f"https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{name}"
req=urllib.request.Request(url,headers={"User-Agent":"GitGPT-homepage/1.0 (personal website; https://github.com/GitGPT-jpg/homepage)"})
with urllib.request.urlopen(req,timeout=45) as r: raw=r.read(20*1024*1024+1)
assert hashlib.sha256(raw).hexdigest()=="19a1e777b47016d8bcd65febcf2f4ac4b02986b38c85aa91eb59775421d598d4"
with Image.open(io.BytesIO(raw)) as orig:
    im=ImageOps.exif_transpose(orig).convert("RGB")
    assert im.size==(5887,3790)
    # Recover local contrast without inventing detail or darkening the scene.
    anchors=[(0,0),(30,21),(70,61),(120,116),(170,177),(220,224),(255,255)]
    def curve(x):
        for (a,b),(c,d) in zip(anchors,anchors[1:]):
            if x<=c: return round(b+(x-a)*(d-b)/(c-a))
        return 255
    lut=[curve(x) for x in range(256)]
    im=im.point(lut*3)
    im=ImageEnhance.Color(im).enhance(1.20)
    im=im.filter(ImageFilter.UnsharpMask(radius=2.1,percent=65,threshold=4))
    # Gentle cold daylight; keep the gilding, red paint and blue tiles distinct.
    bands=im.split()
    im=Image.merge("RGB",(bands[0].point([round(x*.985) for x in range(256)]),bands[1],bands[2].point([min(255,round(x*1.017)) for x in range(256)])))
    dest=pathlib.Path("assets/atmosphere/hd/beijing-hero-cinema.webp")
    im.save(dest,format="WEBP",quality=95,method=4,icc_profile=orig.info.get("icc_profile"))
    print("TEMPLE_GRADED_SHA256",hashlib.sha256(dest.read_bytes()).hexdigest(),"SIZE",im.size)
    im.thumbnail((1000,700));buf=io.BytesIO();im.save(buf,format="JPEG",quality=83)
    print("TEMPLE_GRADED_PREVIEW="+base64.b64encode(buf.getvalue()).decode())
