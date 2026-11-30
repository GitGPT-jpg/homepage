# 一束光，从智利到北京

## 场景与镜头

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
