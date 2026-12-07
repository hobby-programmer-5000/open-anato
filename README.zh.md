# OpenAnato — 3D 人体解剖学 · 生物力学 · 姿势工作室

**语言:** [한국어](README.md) | [English](README.en.md) | [日本語](README.ja.md) | **简体中文** | [Español](README.es.md)

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-10b981?style=flat-square)](https://hobby-programmer-5000.github.io/open-anato/)
[![Code License](https://img.shields.io/badge/Code-Apache%202.0-3b82f6?style=flat-square)](LICENSE)
[![Anatomy Assets](https://img.shields.io/badge/3D%20Anatomy-CC%20BY--SA%204.0-f59e0b?style=flat-square)](THIRD_PARTY_LICENSES.md)
[![Pose Assets](https://img.shields.io/badge/3D%20Poses-CC0%201.0-8b5cf6?style=flat-square)](public/poses/LICENSE_CC0.txt)

OpenAnato 是一款在浏览器中直接运行的开源 3D 人体解剖学、运动学与绘画姿势学习工具，支持 5 套医学标准术语（韩语、英语、日语、简体中文、西班牙语），同时支持 GitHub Pages 在线访问与双击 [`docs/index.html`](docs/index.html) 的无服务器本地离线运行（`file:///`）。

- **在线体验 (GitHub Pages):** <https://hobby-programmer-5000.github.io/open-anato/>
- **本地离线运行:** 下载仓库后直接用浏览器打开 [`docs/index.html`](docs/index.html)
- **生物组织光学与超写实渲染研究报告:** [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md) · [`docs/hyperrealism-report.html`](docs/hyperrealism-report.html)
- **WebGL 2.0 优化与速写护眼人因报告:** [`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md) · [`docs/optimization-report.html`](docs/optimization-report.html)

---

## 4 种工作室模式

1. **PBR 肌肉 (`pbr-muscles`)**：126 个肌肉结构（63 个解剖区域）、外层真实皮肤 SSS 开关、起止点与 3D 拉力线显示、关节运动主动肌/协同肌/拮抗肌分析、3D 测验与学习笔记
2. **全身骨骼与肌肉 (`full-dissection`)**：826 个骨骼、肌肉、肌腱、软骨与滑液囊超写实组织学解剖（肌纤维纹理、肌腱移行部、哈弗斯皮质骨光学），支持逐层剥离（`H`）、恢复（`Z`）、孤立（`I`）及横断面/矢状面剖切
3. **关节与肌肉操控 (`articulation`)**：
   - 64 骨骼 GPU 双四元数蒙皮（Kavan et al., 2008）+ 15 个 OpenSim 风格骨骼包裹曲面 + 8 节脊柱链
   - 24 个关节 / 74-DOF 生理活动度（AAOS/JOA 参考范围）、ISB 标准 `XZY` 髋关节欧拉顺序、2:1 肩肱节律、独立五指与五趾关节
   - 解析等体积肌腹隆起/拉长耦合组织光学着色器与实时 `%ΔL` 收缩·拉伸热力图
   - 3D 骨骼操纵轴、28 种肌肉收缩驱动、20 种解剖与速写姿势预设、自定义姿势 JSON 导出/导入
   - **74-DOF 动作时间轴播放器**：5 段 NVIDIA `GEM-X` 实拍动捕（SOMA-77）+ 2 段重训练 `CyclicMotion74VAE` 动作 + 5 段内置生物力学循环（共 12 段），支持拖放 `.openanato-motion.json`
4. **姿势与速写 (`pose-studio`)**：CC0 男女绑定人偶、241 种人形动作/姿势、逐帧拖动、**写实皮肤（`skin` 多层 SSS）** / 石膏 / 木偶 / 赛璐璐 / 线框材质、3 种柔光箱 HDRI 氛围（`临床写实` · `解剖雕像` · `自然光`）、构图辅助线与限时速写训练

---

## 分阶段开发历程 (Phase History)

| Phase | 核心开发内容与验证结果 |
| --- | --- |
| **Phase 1 — 3D 解剖图谱与 5 语言标准术语** | 集成源自 Z-Anatomy / BodyParts3D 的 GLB 模型（`male.glb` 126 结构、`body.glb` 826 结构），实现起止点与 3D 拉力线、12 种关节运动协同分析、3D 测验、笔记及 5 语言标准医学术语库。 |
| **Phase 2 — 姿势与速写工作室** | 集成 Mesh2Motion / Quaternius CC0 男女绑定人偶与 241 种姿势动作，加入逐帧微调、绘画材质、灯光控制、三分法/八头身辅助线与速写计时器。 |
| **Phase 3 — 64 骨骼 / 74-DOF 关节肌肉引擎** | 实现 GPU DQS 蒙皮、15 个 OpenSim 风格包裹曲面、8 节脊柱链、五指五趾关节、3D 骨骼轴、解析等体积肌腹变形着色器、`%ΔL` 热力图及 20 种预设姿势。 |
| **Phase 4 — 无服务器 `file:///` 离线桥接与 Pages 构建** | 通过经典 IIFE 打包、`fileProtocolBridge.ts`、主线程 Draco 解码与 247 个按需脚本资产（`docs/file-assets/`），实现 `docs/index.html` 直接离线双击与 GitHub Pages 双兼容。 |
| **Phase 5 — 74-DOF 动作播放器与 Colab GPU 流程** | 实现 Catmull-Rom 60Hz+ 插值播放器、`.openanato-motion.json` 格式、[`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb)（Track 1–4）及 [`colab/openanato_retarget.py`](colab/openanato_retarget.py)。 |
| **Phase 6 — NVIDIA `GEM-X` 提取、目视 RLAIF 修复与 `CyclicMotion74VAE` 重训练** | 针对 Chrome 逐帧目视审查中发现的深蹲髋关节 `90°` 万向节死锁，将髋关节旋转顺序改为 ISB 标准 `XZY`（单元测试误差 `0.0°`），并修正 SOMA-77 `HeadEnd` 颅骨朝向与肘伸直时的连续肩旋转插值。移除存在畸变的单目 `RTMW3D` 6 段与旧版 `VAE`，内置 **NVIDIA `GEM-X` 5 段**（深蹲、硬拉、推举、引体向上、俯身划船）及在 Colab T4 GPU 上基于该数据重新训练的 **循环 1D-Conv `CyclicMotion74VAE` 2 段**（`loss 0.00488`，循环接缝 `≤ 1.2°`），并完成 Chrome `file:///` 全量视觉验证。 |
| **Phase 7 — 多层生物组织光学 · 柔光箱 HDRI · 深度重建 GTAO 超写实渲染** | 基于生物医学光学常数（$n \approx 1.38\text{--}1.55$）实现多层组织着色器（`AnatomicalTissueShader.ts`），为 `body.glb` 全部 826 个无贴图网格赋予无 UV 三维肌纤维条纹、羽毛状肌腱移行部（MTJ）、湿润肌外膜双瓣 GGX 高光（$F_0 = 0.0272$）、血红蛋白次表面散射、哈弗斯皮质骨/松质骨、透明软骨及写实皮肤（`skin`）SSS；结合 3 种程序化柔光箱 HDRI（`AnatomicalStudioEnvironment.ts`）、`2048×2048` `PCFSoftShadowMap` 地面阴影捕手与 4x MSAA 单通道深度重建 `GTAOShader` + 泊松降噪 + 血红蛋白多次反弹 AO + **Khronos PBR Neutral** 色调映射（`AnatomicalPostProcessor.ts`），通过 30/30 单元测试与 Chrome WebGL 2.0 四大模式零错误 E2E 验证。 |
| **Phase 8 — WebGL 2.0 按需渲染优化与护眼速写工作室改造** | 引入按需渲染（`needsRender`）与后台标签页暂停（静止状态 GPU 绘制归零）、脏标记阴影缓存（`shadowMap.autoUpdate = false`）、2.4M px 动态 DPR 预算、0.60× 双边 GTAO 与片内 Rec.709 灰度、共享噪声优化（`88 → 32` 次查询，`-64%`）及拾取缓存；为速写模式配备 **中性灰 N5 · 素描纸 · 炭灰** 三种护眼背景、线性反照率校准与低饱和哑光界面，通过 32/32 单元测试与 Chrome E2E 零错误验证（[`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)）。 |
| **Phase 9 — 写实交互加速 · 移动端 GPU 配置与触控响应式工作室** | 实现渐进式写实渲染管线：旋转、轴控、动作播放及移动端均直接单通道输出至硬件帧缓冲，桌面端停止操作 `170ms` 后再以延迟初始化的 `2x MSAA` + `0.50×` 8采样 GTAO 精修一帧；将全部 9 种组织着色器优化为代数 `oaPow4`/`oaPow5`、主光单次 GGX 清漆与共享三维噪声（肌肉 `88 → 16` `-82%`、骨骼 `56 → 16` `-71%`、肌腱 `32 → 8` `-75%`），新增连续动作 30Hz 阴影节流与 `webglcontextlost` 恢复。移动端（`390×844`）实现离屏 FBO 显存 `0 MB`、`≤ 1.5x` DPR、折叠抽屉、双行紧凑顶栏、单行横滑底栏及竖屏相机构图自适应，通过 32/32 单元测试与桌面/移动端 WebGL 2.0 E2E 零错误验证（[`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)）。 |

---

## 本地运行与构建

```bash
npm install
npm run dev          # 开发服务器 (http://localhost:5173)
npm run build        # dist/ 生产构建
npm run build:pages  # 重新生成 docs/ GitHub Pages 与离线包
npm run serve:docs   # 本地预览 docs/ (http://127.0.0.1:4173)
```

---

## Contributors（分工）

| Contributor | 角色 | 主要职责 |
| --- | --- | --- |
| **[@hobby-programmer-5000](https://github.com/hobby-programmer-5000)** | Creator · Product & QA Lead | 项目规划与需求定义、解剖与绘画视角的 UX/动作目视审核、缺陷定位与重训练决策、Colab GPU 环境提供及仓库与 GitHub Pages 维护 |
| **[@antigravity-bot](https://github.com/antigravity-bot)** (Antigravity) | AI Engineering Partner | React/Three.js 3D 渲染与 GPU DQS/OpenSim 风格绑定引擎开发、5 语言解剖数据库与 UI、ISB `XZY` 74-DOF 重定向器、Colab NVIDIA `GEM-X` 与 `CyclicMotion74VAE` 流程开发及自动化测试验证 |

---

## 参考文献与术语标准

- Jacques (2013), *Phys. Med. Biol.* 58(11), R37–R61 — 生物组织光学特性综述 (https://doi.org/10.1088/0031-9155/58/11/R37)
- Bashkatov, Genina, & Tuchin (2011), *J. Innov. Opt. Health Sci.* 04(1), 9–38 — 皮肤、皮下与肌肉组织光学特性 (https://doi.org/10.1142/S1793545811001319)
- Donner & Jensen (2005), *ACM Trans. Graph.* 24(3), 1032–1039 · Jimenez et al. (2015), *Comput. Graph. Forum* 34(6), 188–197 — 多层次表面散射（完整 18 篇文献见 [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md)）
- Kavan et al. (2008), *ACM Trans. Graph.* 27(4) — Dual Quaternion Skinning
- Delp et al. (2007), *IEEE Trans. Biomed. Eng.* 54(11) — OpenSim
- Rajagopal et al. (2016), *IEEE Trans. Biomed. Eng.* 63(10) — Full-Body Musculoskeletal Model
- Scheepers et al. (1997), *SIGGRAPH '97* — Anatomy-Based Modeling of the Human Musculature
- Zajac (1989), *Crit. Rev. Biomed. Eng.* 17(4) — Musculotendon Actuator Model
- Azizi, Brainerd, & Roberts (2008), *PNAS* 105(5) — Variable gearing in pennate muscles
- Wu et al. (2002, 2005), *J. Biomech.* — ISB Joint Coordinate System (Part I & II)
- 术语与活动度标准：全国科学技术名词审定委员会《人体解剖学名词》第二版 (2014)、FIPAT *Terminologia Anatomica* (`TA2`, 2019)、大韩解剖学会第 6 版 (2014)、日本解剖学会改订 13 版 (2007)、SAE (2001)、AAOS、JOA/JARM

> 说明：本应用的肌腹隆起/拉长及 `%ΔL` 热力图为教学用解析近似模型，不用于临床诊断或有限元（FEM）力学仿真；PBR 肌纤维法线贴图亦为教学示意而非实测肌束数据。

---

## 许可协议与第三方署名

- **源代码 (`src/`, `scripts/`, `colab/`)：** [Apache License 2.0](LICENSE)
- **3D 解剖模型 (`public/models/`, `docs/models/`)：** **CC BY-SA 4.0** (Z-Anatomy) / **CC BY-SA 2.1 JP** (DBCLS BodyParts3D) — 详见 [`public/models/NOTICE.txt`](public/models/NOTICE.txt)
- **3D 姿势与人偶 (`public/poses/`)：** **CC0 1.0 公有领域** (Mesh2Motion, Quaternius) — 详见 [`public/poses/LICENSE_CC0.txt`](public/poses/LICENSE_CC0.txt)
- **内置动作数据 (`src/data/colabMotionsData.ts`)：** 基于 FitnessScape 运动示范视频 (Wikimedia Commons, **CC BY 3.0**)，通过 NVIDIA `NVlabs/GEM-X` (Apache-2.0 / NVIDIA Open Model License) 提取并训练 `CyclicMotion74VAE`
- 完整第三方许可说明请见 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)。
