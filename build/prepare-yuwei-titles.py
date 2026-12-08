"""Generate four finished, fixed caption artworks; never publish font bytes.
Source: author statement at https://www.zhaozi.cn/html/fonts/china/yuwei/2018-04-09/24434.html
Noncommercial download: https://www.ziku.net.cn/yuwei/2845.html
Original font MD5 from https://www.fonts.net.cn/font-31851788386.html
"""
import hashlib
import json
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

raw=open(sys.argv[1], "rb").read()
assert hashlib.md5(raw).hexdigest()=="4ee73b2fd6177697ac915e91551bbf2e", "Unexpected font revision; don't publish an unidentified file"
font=TTFont(sys.argv[1])
assert any("yuweij" == n.toUnicode().lower() for n in font["name"].names if n.nameID in (1,4,6))
cmap=font.getBestCmap()
glyphs=font.getGlyphSet()
em=font["head"].unitsPerEm
for key,title in {"santiago":"圣地亚哥","andes":"安第斯","beijing":"北京","digital":"一束光"}.items():
    assert all(ord(c) in cmap for c in title)
    bounds=BoundsPen(glyphs)
    svg=SVGPathPen(glyphs)
    x=0
    for char in title:
        name=cmap[ord(char)]
        for pen in (bounds,svg):
            glyphs[name].draw(TransformPen(pen,(1,0,0,-1,x,0)))
        x+=font["hmtx"][name][0]+round(em*.035)
    x0,y0,x1,y1=bounds.bounds
    pad=em*.025
    view=" ".join(str(round(v,3)) for v in (x0-pad,y0-pad,x1-x0+pad*2,y1-y0+pad*2))
    art=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" role="img" aria-label="{title}"><title>{title}</title><path fill="#f5ecdb" d="{svg.getCommands()}"/></svg>'
    print("YUWEI_TITLE_"+key+"="+json.dumps(art,ensure_ascii=False))
print("YUWEI_FIXED_ART_COMPLETE")
