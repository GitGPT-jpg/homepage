# 从圣地亚哥到北京 · 影像来源

| 镜头 | 摄影及来源 | 片中处理 |
| --- | --- | --- |
| 马波乔河与圣地亚哥大塔 | 2112ST，[Costanera Center, Mapocho River](https://pixabay.com/videos/costanera-center-mapocho-river-172509/) · [Pixabay Content License](https://pixabay.com/service/license-summary/) | 取原片约第 1 秒起的片段，变速、裁切，保留河道和塔身 |
| 智利安第斯山脉 | Florian Delée，[Drone View of Snow-Capped Andes Mountains](https://www.pexels.com/video/drone-view-of-snow-capped-andes-mountains-35639121/) · [Pexels License](https://www.pexels.com/license/) | 取原片约第 1.5 秒起的片段，变速、裁切。原作者未标注具体山峰 |
| 北京天坛祈年殿，横屏 | LayG Traveller，[Explore the Temple of Heaven in Beijing, China](https://www.pexels.com/video/explore-the-temple-of-heaven-in-beijing-china-34722989/) · [Pexels License](https://www.pexels.com/license/) | 取 0.42 至 5.22 秒的殿前近景 |
| 北京天坛祈年殿，竖屏 | LayG Traveller，[Exploring the Temple of Heaven in Beijing](https://www.pexels.com/video/exploring-the-temple-of-heaven-in-beijing-34722969/) · [Pexels License](https://www.pexels.com/license/) | 取 0.08 至 4.88 秒的中轴远景，裁切为 9∶16，保留三层屋檐 |

**轨道与区域影像**　地表使用 [NASA Blue Marble](https://visibleearth.nasa.gov/images/57735/the-blue-marble-land-surface-ocean-color-sea-ice-and-clouds)。云与夜灯使用 [Solar System Scope](https://www.solarsystemscope.com/textures/)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。影片以同一圆形正射投影合成地球的朝向、光照和拉远。两地的四级卫星裁片使用 [EOxCloudless](https://cloudless.eox.at/) by [EOX IT Services GmbH](https://eox.at/)（Contains modified Copernicus Sentinel data 2016），[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。裁片以地标为中心重投影并与轨道画幅对齐。

地标和雪山段使用摄影者在当地拍摄的视频。两地间的飞行通过卫星影像合成。所有镜头经剪辑，未使用原片音轨；低带宽模式的城市与雪山图片截自对应镜头。

## 重新合成

需要 Python、NumPy、SciPy、Pillow 和带 libx264 的 FFmpeg。下列命令从仓库根目录执行。将上述取段另存为素材目录里的 santiago.mp4、andes.mp4、beijing.mp4、beijing-portrait.mp4。两段南美素材分别变速剪为 4.5 秒及 3.8 秒，两段北京素材均为 4.8 秒。

```sh
python tools/build-journey-orbit.py --out ../journey-inputs
python tools/build-journey-regions.py --out ../journey-inputs
python tools/render-journey.py --inputs ../journey-inputs
python tools/render-journey.py --inputs ../journey-inputs --portrait
```

横屏与竖屏各有一份无声 H.264 成片。播放时只加载匹配视口的一份，支持直接跳过和减少动态效果。
