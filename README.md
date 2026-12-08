# 江尘 · 一束光，从智利到北京

> 在线预览：https://gitgpt-jpg.github.io/homepage/

科技感个人主页第二版。点状画布世界地图上，一束光从智利飞向北京（真实航线走向：经欧洲上空），点击两端可以进入我在那里的经历。

## 技术

纯 HTML + CSS + JavaScript，无框架、无构建步骤、无外部依赖：

- 开场使用 WebGL2 地球与 Canvas 2D 多平面合成，全长 32.6 秒。镜头由卫星地球下降到马波乔河，沿圣地亚哥大塔的玻璃反光进入安第斯山谷。越过前景山脊后，一束光沿地球飞向北京，在祈年殿的琉璃檐口收束，最后由金顶拉远，从真实地球连续变为数字地球，再沿地理坐标展开至互动地图。
- 城市和山谷采用原创数字绘景与前后景分层。移动指针可改变视角，手机有独立的天坛竖构图。时间条支持双向拖动，空格暂停，方向键切换镜头，Esc 进入主页。开启减少动态效果或直接打开项目链接会直达内容。节省流量时浏览器使用合成场景和较小的地球图集。[影像来源与复现方式](assets/atmosphere/CREDITS.md)
- Canvas 手绘点状世界地图（Miller 投影 + 点阵采样）
- 光弧航线：三层辉光 + 流光动画，按两地时区实时显示「光行时间」
- 响应式：宽屏展示地图全景，窄屏自动切换为卡片模式
- 磨砂玻璃质感介绍卡、标签防遮挡自适应布局
- 内置测试：`node --test`

## 本地预览

```bash
python3 -m http.server 47613
# 浏览器打开 http://127.0.0.1:47613/
```

## 开场性能与回归

- 电影字幕优先使用已安装的禹卫书法行书简体；无本地字体时使用自托管 OFL 志莽行书 12 字子集（不分发禹卫字库）；数字地球点阵由 WebGL2 一次批量绘制，保留全部采样点、地理坐标和 Canvas 回退路径。

- `?flightProfile=1`：播放完毕后在开发者工具读取 `window.ZTFlightProfile`，查看分镜头 P95/P99 帧时间、绘制 CPU 耗时、长任务、资源等待。慢网络下使用现有备用图像；16K 源纹理及 4K 区域资源仍完整保留。普通 DPR1 屏幕使用 8K 地球源，高物理分辨率且具备条件时使用 16K；云层和灯光可使用不损失空间像素的单通道 GPU 纹理。
- `node --test`：确定性回归，包含纹理准备、加载并发、数字地球地理坐标衔接。
- `npm install --no-save --package-lock=false playwright@1.55.0`，`npx playwright install chromium` 后运行 `node build/flight-e2e.mjs [基线目录]`：真实 Chromium 播放、截图、双向 seek、桌面和手机原生 DPR 检查。报告在 `flight-artifacts/`。CI 使用软件 GPU，仅作同环境对照，不代表实际设备 60 FPS 保证。

## 部署

纯静态文件，由 GitHub Pages 托管 `main` 分支，推送到仓库即自动更新。

- flight13：常规高清绘景使用浏览器原生图层合成，地球与数字点阵直接显示 GPU 画布；需要光学遮罩的转场保留 Canvas 路径。性能采样增加 16.7ms / 8.3ms 帧预算覆盖率。原始图像、点阵密度和画布 DPR 保持不变。

- flight14：持久化全分辨率图层，区域卫星图、玻璃穿越、光场渐变、山脊拉升使用浏览器原生图层合成。严重长帧时限制时间轴跳跃，所有损失时间计入性能报告；不会以跳过整幕来伪造流畅度。

### 60 FPS 验收（flight14）
功能回归和流畅度验收独立。目标 60 FPS：每个镜头至少覆盖 95% 的预期帧数，至少 95% 帧落在 16.67 ms ± 6% 预算内，P99 不超过 20 ms，无超过约 34 ms 的长帧、播放中资源等待或时间轴损失。必须记录实际 GPU，软件渲染不能签收。120 FPS 使用同样规则及 8.33 ms 预算。rAF 数据不是物理屏幕显示帧的绝对证明，还要在实际设备重复播放并肉眼验收。

- 实际浏览器：访问 `?flightProfile=1&targetFps=60`，完整播放后右下角展开性能报告、复制 JSON；不上传遥测。
- 本机真实 GPU 三轮门槛：`FLIGHT_NATIVE_GPU=1 FLIGHT_HEADLESS=0 FLIGHT_CHANNEL=chrome FLIGHT_VIEWPORT=1440x900 FLIGHT_DPR=2 FLIGHT_STRICT=1 FLIGHT_REPEATS=3 node build/flight-e2e.mjs`。需本机有 Chrome、Node 和 Playwright。CI 软件 GPU 只输出诊断报告 `flight-artifacts/performance-gate.json`，不能宣布 60 FPS 达标。

- flight15：玻璃穿越的放大变换下沉到各原始图片，避免大尺寸中间合成面；完全被遮挡的旧镜头不再合成，移出视口的图层停止绘制，区域图节点复用。地球数字化阶段直接合成 GPU 图层。可选性能诊断增加异步 GPU timer query（设备支持时），分别记录地球和点阵 GPU 时间；不使用阻塞 GPU 的 readPixels/gl.finish。GPU 时间不包含浏览器最终合成或显示延迟。

- flight16 字体：去除旧工业字体作为电影字幕回退；实际字体使用 Chromium CDP 的 CSS.getPlatformFontsForNode 验证，不再仅检查 CSS 声明。页脚「字幕字体」或 `?fontSetup=1` 可导入自己合法取得的禹卫原字体，文件仅保存于本地浏览器 IndexedDB，不上传；检测不到禹卫时明确显示志莽行书回退。公共访客统一显示禹卫需要版权方允许网页嵌入的许可。
