# 断潮行动 · 美术和技术来源

作者为 [抓耳挠腮](https://github.com/lookme2012)。项目使用 Codex 和 Three.js 开发，原创代码采用 [MIT](LICENSE) 许可。第三方资产保留各自许可。

Breakwater was built by 抓耳挠腮 with Codex and Three.js. The MIT license covers project code. The following third-party assets retain their own terms. The three NVIDIA models were converted from USD, simplified, recolored and exported as GLB. See the source links and modification notes below.

第一人称武器、持枪动作、敌方模型、直升机、场景布局、工业建筑、界面、战斗逻辑、粒子效果及合成音频为本项目制作。取景地为虚构的诺维克水电站。

## 画面资源

项目使用 [Poly Haven 的 CC0 资源](https://polyhaven.com/license)。以下资产已在本地打包，运行时无须联网。

| 本地用途 | 原资产 | 作者 |
| --- | --- | --- |
| 沥青道路 | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel |
| 厂房混凝土 | [Concrete Layers](https://polyhaven.com/a/concrete_layers) | Amal Kumar |
| 预制墙 | [Concrete Slab Wall 02](https://polyhaven.com/a/concrete_slab_wall_02) | Amal Kumar |
| 压型板 | [Box Profile Metal Sheet](https://polyhaven.com/a/box_profile_metal_sheet) | Amal Kumar |
| 钢板 | [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) | Rob Tuytel |
| 锈蚀构件 | [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) | Rob Tuytel |
| 油桶 | [Barrel 03](https://polyhaven.com/a/barrel_03) | Serhii Khromov |
| 水泥路障 | [Concrete Road Barrier 02](https://polyhaven.com/a/concrete_road_barrier_02) | Amal Kumar |
| 军用箱 | [Old Military Crate](https://polyhaven.com/a/old_military_crate) | Jack Mavar |
| 岩壁 | [Rock Face 01](https://polyhaven.com/a/rock_face_01) | Dario Barresi |

雪山远景由OpenAI 图像生成工具生成，保存在 [assets/fjord.png](assets/fjord.png)。[完整生成提示词](tools/sky-prompt.txt)随项目提供。

游戏内截图和录屏来自本项目的实际运行画面。

## 引擎与工具

- Three.js r180 与 Three.js addons 采用 MIT 许可。离线 HTML 内含许可全文。
- Meshoptimizer 0.24.0 用于离线网格简化。esbuild 0.25.10 负责打包。Playwright Core 1.55.0 和 Chrome 用于实测。

## NVIDIA SimReady 工业道具

[NVIDIA SimReady Assets](https://huggingface.co/datasets/nvidia/simready-assets) 提供以下三件道具。由 NVIDIA 发布，按 [Creative Commons 署名 4.0 国际许可协议](https://creativecommons.org/licenses/by/4.0/) 使用。项目包含 [原许可文本](SIMREADY_LICENSE.txt)。

| 原始资产 | 游戏文件 | 用途 |
|---|---|---|
| [cabinet_drum_flammable_a02](https://huggingface.co/datasets/nvidia/simready-assets/tree/main/cabinet_drum_flammable_a02) | sim_cabinet.glb | 黄色易燃品柜 |
| [construction_fireSafetyPoint_trolley_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/main/construction_fireSafetyPoint_trolley_a01) | sim_trolley.glb | 红色消防推车 |
| [barrier_fence_metal_a02](https://huggingface.co/datasets/nvidia/simready-assets/tree/main/barrier_fence_metal_a02) | sim_fence.glb | 安全栏杆 |

本项目展开 USD 实例和父级变换，转换为米制 Y 轴向上坐标，居中、简化部分网格，按材质区分顶点色并打包为 GLB。使用自制表面着色、标签、地面接触阴影和游戏碰撞体。未使用原版纹理、仿真物理层或传感器标注。道具为静态场景物件。三件道具合计 35,040 个三角面。
