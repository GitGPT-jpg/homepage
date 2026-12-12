# 一束光，从智利到北京

## 越洋与归雁

开场沿片尾地图的东向弧线飞行，从圣地亚哥出发，越过大西洋和欧洲上空，抵达故宫太和殿。经度向东连续推进，跨越欧洲时镜头减速。这条展示路线与两地之间最短的大圆航线不同。

在无法使用 WebGL 时，开场改用同一条路线的 64 个地球视角。可在仓库根目录运行 `python3 build/bake-europe-orbit.py`，用下文列出的原始地球贴图和两端的 4K 画面重新渲染。原先的太平洋路线和素材仍供旧版使用。

故宫实拍原片未修改。薄雾、暖色天光、远雁和朱印由页面叠加，归雁的飞行和雪花可随进度条回放。

## 雪线与宫阙

- 圣地亚哥选用 Pablo García Saldaña 的 [Skyline of Santiago, Chile](https://commons.wikimedia.org/wiki/File:Skyline_of_Santiago,_Chile.jpg)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，原片 5760 × 3840。
- 北京选用 N509FZ 的 [Forbidden City after snow (20200106114634)](https://commons.wikimedia.org/wiki/File:Forbidden_City_after_snow_(20200106114634).jpg)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，原片 7291 × 4861。镜头从景山向南，沿中轴线望向故宫。
- 两张原片均逐字节保留。播放时按屏幕比例取景，加入镜头移动、明暗渐变及天气效果。故宫照片的演绎沿用 CC BY-SA 4.0。画面为历史影像，天气文字单独获取。安第斯山谷沿用分层绘景。
- 在地址后加 `?cut=classic` 可看原先的圣地亚哥和角楼落日，加 `?palaceLayout=album` 可看旧版故宫相册。

## 相册版故宫镜头与连续航线（Palace58）

相册版保留圣地亚哥实景，穿过分层安第斯绘景后，沿圣地亚哥至故宫的球面大圆跨越太平洋并下降。故宫画面采用历史实拍原件，完整保留各自源图边界；它们不是实时摄像头，也不是地理正射纹理。原天坛版本及其摄影、字幕保护和视觉验收保留在显式 `?beijingScene=temple` 路径。

- 桌面：Picrazy2（EXIF 作者 ALEXANDER GUO），[Forbidden City, as viewed from Jingshan.jpg](https://commons.wikimedia.org/wiki/File:Forbidden_City,_as_viewed_from_Jingshan.jpg)，拍摄日期 2017-12-24，原始 7273×2937 JPEG，14,306,815 字节，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。原件 SHA-256 `b708b99654fc71ac405b256c60e2431c64ecce029e7b118a06be62992adadf23`。
- 手机：Another Believer，[Beijing (November 2016) - 110.jpg](https://commons.wikimedia.org/wiki/File:Beijing_(November_2016)_-_110.jpg)，拍摄日期 2016-11-20，原始编码 4000×3000 JPEG，EXIF 方向 6，浏览器显示为 3000×4000，3,761,407 字节，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。原件 SHA-256 `54693884db93cbdee59c0567a0fad9f4f42ccdd9731232d94f8261e105eac6f8`。这是中轴宫阙、神武门与庭院的竖幅实景，原摄影并未包含东西两侧全部宫界。
- 两张 JPEG 字节、EXIF 和原始像素均原样保存，未转码、旋转重编码、重建建筑、去人物或调色。播放中的缩放、鼠标视差、轻雪与克制暖光为独立艺术叠加；摄影日期与天气数据的含义分别标注。任何由这些照片构成的衍生影像继续遵循原 CC BY-SA 4.0。
- 新区域卫星影像以太和殿为正射中心，WGS84 `39.915888888889, 116.39066666667`，对应 [Wikidata Q3393365](https://www.wikidata.org/wiki/Q3393365) P625。该来源未给出测量精度；小数位数仅用于复现，不代表厘米级定位。四级 2400/460/88/17 公里范围保持原 4096/4096/4096/1700 输出尺寸与采样方法，使用 EOX 官方 WMS 的 `s2cloudless_3857` 2016 数据层与 CC BY 4.0 许可。景山摄影机位不冒充飞行目的地。
- 当前北京天气使用这个固定故宫坐标与 Asia/Shanghai 时区；圣地亚哥仍使用固定大塔坐标与 America/Santiago。页面不读取访客定位，天气模型请求失败不会阻塞影片。历史照片中的雪与当前模型的降雪状态不等同；季节意境和写意暖光另行说明。
- 详细身份与原始出处见 [palace-sources.json](palace-sources.json)。原件核验入口为 `python build/prepare-palace-photos.py`；地区配准入口为 `build/prepare-palace-regions.py`，默认仅生成计划，执行使用冻结计划和精确 SHA。
- 故宫备用地球端图和新航线图集沿用原正射投影、布光和采样器，端图保持 4096×4096，轨道保持 64 帧、每帧 768×768。新端图使用保留的 16384×8192 昼面及 8192×4096 云、夜灯场；图集保留原 5400/4096 预滤和 1024 中间投影。它与历史 21K 来源的烘焙并非相同像素，实时 WebGL 的源纹理、原生 DPR 和采样设置未因此降低。实际来源、64 个相机中心和产物身份见 [hd/palace-orbit.json](hd/palace-orbit.json)，四级地区图身份见 [hd/palace-regions.json](hd/palace-regions.json)。旧天坛端图和轨道仅供显式历史路径使用，完整保留。

## 早期场景与镜头（历史素材）

圣地亚哥、安第斯山谷和天坛使用 OpenAI ImageGen 为本次开场制作的数字绘景。圣地亚哥的构图取自马波乔河、大塔和群山的空间关系。北京的横竖画幅分别构图，建筑参考为 LayG Traveller 拍摄的祈年殿。安第斯镜头为综合山谷景观。晨昏和倒影经过艺术化处理。[北京建筑参考](https://www.pexels.com/video/explore-the-temple-of-heaven-in-beijing-china-34722989/)

每幅图配有同视点的近远深度蒙版。天空、山体、建筑、树枝和石栏按距离分层，摄像机移动时各层有不同的位移。安第斯的近山脊另有独立轮廓，初始深度来自 Depth Anything V2 Small，随后依据山脊与地平线校正。[深度模型](https://huggingface.co/onnx-community/depth-anything-v2-small)

圣地亚哥大塔的窗面、安第斯山脊与祈年殿金顶是三个转场的空间锚点。由物体带出下一镜的节奏参考了 *The Last Boring Slide*。[动画参考](https://claude.ai/artifact/Cy2d8Vn63CnzCtonA1LSah)

## 地球与卫星影像

- 地表使用 NASA Blue Marble。云与夜灯纹理来自 Solar System Scope，按 CC BY 4.0 使用。这里对纹理重新采样、投影和布光，生成两个高分辨率端点和 包含首尾在内的 64 帧轨道图集。日照与云层用于场景叙事。[NASA Blue Marble](https://visibleearth.nasa.gov/images/57735/the-blue-marble-land-surface-ocean-color-sea-ice-and-clouds) · [Solar System Scope](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 两地的区域卫星图使用 EOxCloudless by EOX IT Services GmbH，包含经过处理的 2016 年 Copernicus Sentinel 数据。影像以大塔和祈年殿为中心重新投影，生成宽度为 2400、460、88、17 公里的四级裁片，用于连接城区与轨道画面。[EOxCloudless](https://cloudless.eox.at/) · [EOX](https://eox.at/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## 重新生成分层画面与地球

在仓库根目录执行。分层脚本读取此目录的原始绘景及 `tools/flight-mattes/` 中的蒙版，输出裁好的透明图层、配准坐标和薄雾纹理。地球脚本读取仓库自带的昼面、云层和夜灯纹理。依赖为 Python、NumPy、Pillow、SciPy。

```sh
python tools/bake-flight-planes.py
python tools/bake-flight-orbit.py --assets assets --out assets/atmosphere
```

## 高清版本（2026-12）

- 地球采用逐像素 WebGL 采样，基础昼面为 8192×4096；支持 16384 纹理、至少 8 GB 设备内存且宽屏的设备继续加载 16384×8192 昼面。原始昼面为 NASA Blue Marble 2004 年 7 月 21600×10800 数据。云与夜灯为 8192×4096。无 WebGL 时使用 4096×4096 正射端点及 768×768 单帧轨道图集；节省流量模式保留原来的小图路径。
- 两地 2400、460、88 公里范围的卫星裁片从 EOX 2016 原始服务重新生成至 4096×4096；17 公里城区裁片为 1700×1700，对应 Sentinel 约 10 米源像元。并未把这些城区影像描述成可分辨每栋建筑的摄影测量数据。完整投影与采样元数据见 [hd/regions.json](hd/regions.json)。
- 圣地亚哥与安第斯绘景使用 Real-ESRGAN General x4v3 重建高频细节并校正色彩至原图，再生成 4096×2305 画面和对应的透明分层。这是数字绘景的细节重建，不是原生 4K 实地摄影。逻辑坐标保持 1672×941，高清图层使用独立的物理像素与逻辑矩形，避免缩放后错位。[Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN)（BSD-3-Clause）。
- 地图改用 Natural Earth v5.1.2 1:10m 地形与海岸线。陆地掩码步长为 0.125°，海岸线以矢量描绘；智利海岸保留更细的岛屿与峡湾。只绘制海岸线，不绘制国家边界。[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)（公有领域）。
- 大标题使用 Noto Sans CJK SC Bold 的字符子集，依 SIL Open Font License 1.1 使用，许可见 [flight-font-LICENSE.txt](../flight-font-LICENSE.txt)。

高清卫星影像可复现：

```sh
python tools/bake-region-hd.py --out assets/atmosphere/hd --cache /tmp/flight-eox --workers 6
```

高清绘景在恢复后的 `santiago-4k.png`、`andes-4k.png` 目录上重建图层：

```sh
python tools/restore-flight-detail.py --model /path/to/realesr-general-x4v3.onnx --input /path/to/santiago.png /path/to/andes.png --output /tmp/flight-restored/santiago-4k.png /tmp/flight-restored/andes-4k.png
python tools/bake-flight-planes-hd.py --restored /tmp/flight-restored
```

地图原始 GeoJSON 位于 `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/`。将 `ne_10m_land.geojson`、`ne_10m_admin_0_countries.geojson`、`ne_10m_lakes.geojson`、`ne_10m_coastline.geojson` 下载到 `/tmp/flight-ne/`，去掉文件名中的 `ne_10m_` 前缀，然后运行：

```sh
node tools/make-land.mjs /tmp/flight-ne
python tools/make-coastlines.py --input /tmp/flight-ne/coastline.geojson
```

## 开场中文标题设计（非商业个人主页）
- 禹卫书法行书简体，作者禹卫；作者自行上传的非商业网站设计说明：https://www.zhaozi.cn/html/fonts/china/yuwei/2018-04-09/24434.html
- 个人非商用来源：https://www.ziku.net.cn/yuwei/2845.html
- 原字体文件 MD5：4ee73b2fd6177697ac915e91551bbf2e；PostScript 名称 yuweij。已在构建任务 48059651202 校验原字体身份并生成四组固定成品标题图。
- 仓库只保留已排版的四组标题 SVG；不包含禹卫原字库、字体子集或可安装字体文件。不得将成品视为对原字库再分发的授权。

## 北京新镜头摄影与天气
- 横屏摄影：Photo by CEphoto, Uwe Aranas，原图 3601×2783，CC BY-SA 3.0，https://commons.wikimedia.org/wiki/File:Beijing_China_Hall-of-Prayer-for-Good-Harvests-01.jpg 。WebP 重新编码，运行时裁切、调色及动态叠加；衍生照片同许可 https://creativecommons.org/licenses/by-sa/3.0/ 。
- 竖屏摄影：Marek Śliwecki，2024-02-28，原图 2894×3835，CC BY-SA 4.0，https://commons.wikimedia.org/wiki/File:Beijing_-_Hall_of_Prayer_for_Good_Harvests_at_the_Temple_of_Heaven.jpg 。WebP 重新编码，运行时裁切、调色及动态叠加；衍生照片同许可 https://creativecommons.org/licenses/by-sa/4.0/ 。
- 天气模型数据：Open-Meteo https://open-meteo.com/ ，CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ 。使用固定祈年殿坐标，不读取访客定位。冬季意境飘雪与真实天气分别标记。

## 圣地亚哥新镜头
- Melnavala, *Sky Costanera 2024.jpg*, 2024-01-12，3898×2041，CC BY-SA 4.0。https://commons.wikimedia.org/wiki/File:Sky_Costanera_2024.jpg ，https://creativecommons.org/licenses/by-sa/4.0/ 。WebP 重新编码，运行时裁切、色调与动态叠加；衍生照片继续使用相同许可。原始 SHA-256 4c9a605f83e6506c88c227d7141072a379eba28aae35887f772f2417ccae652d。
- 天气数据固定圣地亚哥大塔坐标、America/Santiago 时区。12–2 月为南半球夏季，夏日光尘与电影灯光为艺术效果，天气码及温度不代表照片实时拍摄。

## 北京完整祈年殿主镜头（flight26）
- Daniel Case, *Hall of Prayer for Good Harvest full exterior view.jpg*, 2014-03-31，5887×3790，CC BY-SA 3.0。https://commons.wikimedia.org/wiki/File:Hall_of_Prayer_for_Good_Harvest_full_exterior_view.jpg ，https://creativecommons.org/licenses/by-sa/3.0/ 。原始 SHA-256 19a1e777b47016d8bcd65febcf2f4ac4b02986b38c85aa91eb59775421d598d4；原生分辨率色彩、对比度、清晰度校正后 WebP，衍生 SHA-256 fbace0084f093a70f1ddffba9a9e510c2bc0c4697a2f9205942d8513e2fbeb1f。没有合成建筑、增减真实人物或改变建筑结构，冬季飘雪是电影化实时叠加。衍生照片同原许可。

## 历史 Flight 24 全景资产（非当前默认）
- [Hall of Prayer for Good Harvests.JPG](https://commons.wikimedia.org/wiki/File:Hall_of_Prayer_for_Good_Harvests.JPG), photographed 2011-02-02 by Zcm11, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). 原始 8192×1856；中央取景 (1220,0,6260,1856)，WebP 5040×1856。裁切及编码后的影像仍为 CC BY-SA 3.0；原照片未声称是当前天气。`hd/beijing-panorama-cinema.webp` 与其来源、构建记录保留为历史资产；它们在历史天坛版本中的后继是上方 Daniel Case 完整摄影；当前默认故宫的两张原件见本文开头。

## 故宫角楼日落

默认北京镜头使用 Czzhermit 拍摄的 [Corner Tower of Forbidden City](https://commons.wikimedia.org/wiki/File:Corner_Tower_of_Forbidden_City.jpg)，采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。本站以原始 4752 × 3168 分辨率转为 WebP，展示时按屏幕取景，照片衍生版本沿用同一许可。镜头中的夕照来自摄影原片，两地天气效果独立叠加。
