# OpenAnato — 3D Human Anatomy, Biomechanics & Pose Studio

**Language:** [한국어](README.md) | **English** | [日本語](README.ja.md) | [简体中文](README.zh.md) | [Español](README.es.md)

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-10b981?style=flat-square)](https://hobby-programmer-5000.github.io/open-anato/)
[![Code License](https://img.shields.io/badge/Code-Apache%202.0-3b82f6?style=flat-square)](LICENSE)
[![Anatomy Assets](https://img.shields.io/badge/3D%20Anatomy-CC%20BY--SA%204.0-f59e0b?style=flat-square)](THIRD_PARTY_LICENSES.md)
[![Pose Assets](https://img.shields.io/badge/3D%20Poses-CC0%201.0-8b5cf6?style=flat-square)](public/poses/LICENSE_CC0.txt)

OpenAnato is an open-source browser-based 3D human anatomy, kinesiology, and figure-drawing pose studio supporting five standard anatomical terminology sets (Korean, English, Japanese, Simplified Chinese, and Spanish). It runs both online via GitHub Pages and completely offline by opening [`docs/index.html`](docs/index.html) directly over `file:///`.

- **Live Web App (GitHub Pages):** <https://hobby-programmer-5000.github.io/open-anato/>
- **Offline Local Launch:** Clone/download the repository and open [`docs/index.html`](docs/index.html) in any modern browser.
- **Biomedical Optics & Hyperrealism Research Report:** [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md) · [`docs/hyperrealism-report.html`](docs/hyperrealism-report.html)
- **WebGL 2.0 Optimization & Croquis Ergonomics Report:** [`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md) · [`docs/optimization-report.html`](docs/optimization-report.html)

---

## Four Studio Modes

1. **PBR Muscles (`pbr-muscles`)**: 126 musculoskeletal structures across 63 anatomical regions, outer living-skin SSS toggle, origin/insertion markers, 3D lines of action, joint-motion agonist/synergist/antagonist analysis, interactive 3D quiz, and study notes.
2. **Full Dissection (`full-dissection`)**: 826 skeletal, muscular, tendinous, cartilaginous, and bursal structures with histological tissue optics (striated fascicles, feathered myotendinous junctions, Haversian cortical bone), layer peeling (`H`), undo (`Z`), isolation (`I`), and axial/sagittal cross-section clipping.
3. **Articulation Lab (`articulation`)**:
   - 64-bone GPU Dual-Quaternion Skinning (Kavan et al., 2008) + 15 OpenSim-style bone wrapping surfaces + 8-bone articulated spine chain.
   - 24 joints / 74 physiological DOFs (AAOS/JOA reference ROM), ISB-standard `XZY` hip kinematics, 2:1 scapulohumeral rhythm, and individual 5-finger / 5-toe joints.
   - Analytical constant-volume belly bulge/thinning coupled with dynamic tissue optics and real-time `%ΔL` shortening/lengthening strain heatmap.
   - Direct 3D bone gizmos, 28 muscle contraction actuators, 20 anatomical/figure-drawing presets, and custom pose JSON export/import.
   - **74-DOF Motion Timeline Player**: 5 real-video mocap clips extracted with NVIDIA `GEM-X` (SOMA-77) + 2 retrained `CyclicMotion74VAE` clips + 5 procedural biomechanics cycles (12 built-in) + drag-and-drop `.openanato-motion.json`.
4. **Pose & Croquis (`pose-studio`)**: CC0 male/female rigged mannequins, 241 humanoid motion/pose clips, frame scrubbing, **Real Skin (`skin`) multi-layer SSS** / Carrara plaster / 3D carved wood / cel / wireframe shaders, 3 procedural studio softbox HDRI atmospheres (`Surgical`, `Écorché`, `Daylight`), composition guides, and timed croquis drills.

---

## Phase-by-Phase Development History

| Phase | Summary of Work & Verification |
| --- | --- |
| **Phase 1 — 3D Anatomy Atlas & 5-Language Terminology** | Integrated Z-Anatomy / BodyParts3D derived GLBs (`male.glb` 126 structures, `body.glb` 826 structures) with origin/insertion/line-of-action overlays, 12 kinesiology movement studies, 3D quiz, notes, and 5-language standard nomenclature. |
| **Phase 2 — Pose & Croquis Studio** | Added Mesh2Motion / Quaternius CC0 male/female mannequins and 241 pose/motion clips with frame scrubbing, drawing shaders, directional lighting, rule-of-thirds / 8-head guides, and timed gesture drills. |
| **Phase 3 — 64-Bone / 74-DOF Articulation Engine** | Implemented GPU DQS skinning, 15 OpenSim-style bone wrap surfaces, 8-bone spine, individual fingers/toes, 3D bone gizmos, analytical isovolumetric belly deformation shader, live `%ΔL` heatmap, and 20 presets. |
| **Phase 4 — Zero-Server `file:///` Offline Bridge & Pages Build** | Configured classic IIFE bundling, `fileProtocolBridge.ts`, main-thread Draco decoding, and 247 lazy asset shims (`docs/file-assets/`) so `docs/index.html` opens directly over `file:///` as well as GitHub Pages. |
| **Phase 5 — 74-DOF Motion Player & Colab GPU Pipeline** | Added Catmull-Rom 60+ Hz timeline interpolation, `.openanato-motion.json` format, [`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb) (Tracks 1–4: RTMW3D, NVIDIA Kimodo, NVIDIA GEM-X, PyTorch VAE), and [`colab/openanato_retarget.py`](colab/openanato_retarget.py). |
| **Phase 6 — NVIDIA `GEM-X` Capture, Visual RLAIF Fixes & `CyclicMotion74VAE` Retraining** | Replaced `ZXY` hip kinematics (which caused gimbal lock at 90° deep squats) with ISB-standard `XZY` (`0.0°` round-trip unit test error), calibrated SOMA-77 cranium orientation via `Head→HeadEnd` + eye line, and added smooth shoulder axial-rotation continuity near elbow lockout. Discarded defective monocular `RTMW3D` clips and the initial VAE; embedded 5 verified **NVIDIA `GEM-X`** clips (Squat, Deadlift, Shoulder Press, Pull-Ups, Bent-Over Row) and 2 **retrained `CyclicMotion74VAE`** clips (`loss 0.00488`, loop seam `≤ 1.2°`), verified frame-by-frame in Chrome over `file:///`. |
| **Phase 7 — Multi-Layer Tissue Optics, Studio Softbox HDRI & Depth GTAO Hyperrealism** | Implemented physically grounded histological shaders (`AnatomicalTissueShader.ts`, $n \approx 1.38\text{--}1.55$) across all 826 untextured `body.glb` meshes with UV-free 3D striated fascicles, feathered collagen myotendinous junctions, wet serous epimysium dual-lobe GGX specular ($F_0 = 0.0272$), RGB hemoglobin wrap SSS, Haversian cortical/trabecular bone, hyaline cartilage, and living `skin` SSS. Combined procedural 3-atmosphere softbox HDRI (`AnatomicalStudioEnvironment.ts`), `2048×2048` `PCFSoftShadowMap` floor shadow catcher, and disjoint 4x MSAA depth-reconstructed `GTAOShader` + Poisson denoise + multi-bounce crimson AO + **Khronos PBR Neutral** tone mapping (`AnatomicalPostProcessor.ts`), verified across 30/30 unit tests and zero-error Chrome WebGL 2.0 E2E. |
| **Phase 8 — WebGL 2.0 Demand Optimization & Eye-Ergonomic Croquis Atelier** | Added demand rendering (`needsRender`) with background tab pause (0 idle GPU draw calls), dirty-flagged shadow map caching (`shadowMap.autoUpdate = false`, halving orbit draw calls), adaptive 2.4M px DPR budget, 0.60× bilateral GTAO + zero-pass Rec.709 grayscale, shared-noise muscle shading (`88 → 32` lookups, `-64%`), and cached raycast arrays. Redesigned `pose-studio` with 3 low-strain studio backdrops (**Neutral N5**, **Warm Paper**, **Charcoal**), linear-calibrated skin/plaster/wood albedos, desaturated matte stone chrome, and off-by-default muted drafting-pencil axes, verified with 32/32 unit tests and Chrome WebGL 2.0 E2E ([`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)). |
| **Phase 9 — Real-Time Photoreal Acceleration & Mobile Responsive Studio** | Implemented a progressive interactive photoreal pipeline that renders 1-pass directly to the hardware backbuffer during orbit, gizmo drag, motion playback, and on mobile GPUs, then refines settled desktop frames `170ms` after interaction stops with lazily initialized `2x MSAA` + `0.50×` 8-tap GTAO. Consolidated all 9 tissue shaders with algebraic `oaPow4`/`oaPow5` Fresnel, key-light-only GGX clearcoat, and shared 3D noise (muscle `88 → 16` `-82%`, bone `56 → 16` `-71%`, tendon `32 → 8` `-75%`), added 30Hz motion shadow throttling and `webglcontextlost`/`webglcontextrestored` recovery, and introduced a mobile GPU/touch profile (`0 MB` offscreen FBO VRAM, `≤ 1.5x` DPR / `1.05M px`, `1024px` shadows, collapsible slide-over drawers, compact 2-row header, single-row scrollable bottom docks, and portrait camera framing), verified across 32/32 unit tests and zero-error Desktop + `390×844` Mobile WebGL 2.0 E2E ([`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)). |

---

## Colab GPU Motion Pipeline (`colab/`)

- **[`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb)**: Ready-to-upload Google Colab notebook (T4 / L4 / A100)
  - **Track 1 (`rtmlib` / `RTMW3D-x`, Apache-2.0):** Single-video 133-keypoint 3D capture without an HF token.
  - **Track 2 (NVIDIA `nv-tlabs/kimodo`, Apache-2.0 / NVIDIA Open Model License):** Text prompt to `Kimodo-SOMA-SEED-v1` SOMA-77 motion.
  - **Track 3 (NVIDIA `NVlabs/GEM-X`, Apache-2.0 / NVIDIA Open Model License):** Single-video SOMA-77 world-grounded motion with Contact/IK using public weights (`nvidia/GEM-X`, `nvidia/SOMA-X@v0.3.3`; verified on free Colab T4).
  - **Track 4 (PyTorch 74-DOF Motion Training):** Packs collected `.openanato-motion.json` clips into `[N, T, 74]` `.npz` datasets and trains a 1D-Conv motion VAE.
- **[`colab/openanato_retarget.py`](colab/openanato_retarget.py)**: Standalone RTMW3D-133 and NVIDIA SOMA-77 to OpenAnato 74-DOF retargeter.

---

## Local Usage & Build

```bash
npm install
npm run dev          # Dev server (http://localhost:5173)
npm run build        # Production dist/ build
npm run build:pages  # Rebuild docs/ static GitHub Pages + offline file:/// bundle
npm run serve:docs   # Preview docs/ locally (http://127.0.0.1:4173)
```

---

## Contributors

| Contributor | Role | Key Responsibilities |
| --- | --- | --- |
| **[@hobby-programmer-5000](https://github.com/hobby-programmer-5000)** | Creator · Product & QA Lead | Project direction and feature scope, anatomical/artistic UX and visual motion QA, defect identification and retraining decisions, Colab GPU execution environment, repository & GitHub Pages stewardship |
| **[@antigravity-bot](https://github.com/antigravity-bot)** (Antigravity) | AI Engineering Partner | React/Three.js 3D viewport, GPU DQS & OpenSim-style rigging engine, 5-language anatomical DB & UI, ISB `XZY` 74-DOF retargeter, Colab NVIDIA `GEM-X` & `CyclicMotion74VAE` pipeline, unit tests & Chrome E2E verification |

---

## References & Standards

- **Biological Tissue Optics, Subsurface Scattering & Microfacet Shading** (Full 18-paper bibliography: [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md))
  - Jacques, S. L. (2013). *Optical properties of biological tissues: A review*. Physics in Medicine and Biology, 58(11), R37–R61. https://doi.org/10.1088/0031-9155/58/11/R37
  - Bashkatov, A. N., Genina, E. A., & Tuchin, V. V. (2011). *Optical properties of skin, subcutaneous, and muscle tissues: A review*. Journal of Innovative Optical Health Sciences, 04(1), 9–38. https://doi.org/10.1142/S1793545811001319
  - Bolin, F. P., Preuss, L. E., Taylor, R. C., & Ference, R. J. (1989). *Refractive index of some mammalian tissues using a fiber optic cladding method*. Applied Optics, 28(12), 2297–2303. https://doi.org/10.1364/AO.28.002297
  - Donner, C., & Jensen, H. W. (2005). *Light diffusion in multi-layered translucent materials*. ACM Transactions on Graphics, 24(3), 1032–1039. https://doi.org/10.1145/1073204.1073308
  - Jimenez, J., et al. (2015). *Separable subsurface scattering*. Computer Graphics Forum, 34(6), 188–197. https://doi.org/10.1111/cgf.12529
  - Walter, B., Marschner, S. R., Li, H., & Torrance, K. E. (2007). *Microfacet models for refraction through rough surfaces*. Rendering Techniques (EGSR), 195–206. https://doi.org/10.2312/EGWR/EGSR07/195-206
- **Skinning, Musculoskeletal Biomechanics & Joint Coordinate Systems**
  - Kavan, L., Collins, S., Žára, J., & O'Sullivan, C. (2008). *Geometric Skinning with Approximate Dual Quaternion Blending*. ACM Transactions on Graphics, 27(4). https://doi.org/10.1145/1409625.1409627
- Delp, S. L., et al. (2007). *OpenSim: Open-source software to create and analyze dynamic simulations of movement*. IEEE Transactions on Biomedical Engineering, 54(11), 1940–1950.
- Rajagopal, A., et al. (2016). *Full-body musculoskeletal model for muscle-driven simulation of human gait*. IEEE Transactions on Biomedical Engineering, 63(10), 2068–2079.
- Scheepers, F., Parent, R. E., Carlson, W. E., & May, S. F. (1997). *Anatomy-Based Modeling of the Human Musculature*. SIGGRAPH '97.
- Zajac, F. E. (1989). *Muscle and tendon: properties, models, scaling, and application to biomechanics and motor control*. Critical Reviews in Biomedical Engineering, 17(4), 359–411.
- Azizi, E., Brainerd, E. L., & Roberts, T. J. (2008). *Variable gearing in pennate muscles*. PNAS, 105(5), 1745–1750.
- Wu, G., et al. (2002, 2005). *ISB recommendation on definitions of joint coordinate system of various joints for the reporting of human joint motion (Part I & II)*. Journal of Biomechanics.
- Terminology & ROM: FIPAT *Terminologia Anatomica* (`TA2`, 2019), Korean Anatomical Society 6th Ed. (2014), JAA 13th Ed. (2007), CNCTST *Human Anatomy* 2nd Ed. (2014), SAE *Terminología anatómica internacional* (2001), AAOS, JOA/JARM.

> Note: Muscle belly bulging/thinning and `%ΔL` heatmaps are educational analytical approximations, not clinical finite-element simulations. PBR muscle fiber normal maps are illustrative teaching detail rather than scanned fascicle data.

---

## License & Attribution

- **Source Code (`src/`, `scripts/`, `colab/`):** [Apache License 2.0](LICENSE)
- **3D Anatomical Meshes (`public/models/`, `docs/models/`):** **CC BY-SA 4.0** (Z-Anatomy) / **CC BY-SA 2.1 JP** (DBCLS BodyParts3D) — see [`public/models/NOTICE.txt`](public/models/NOTICE.txt)
- **3D Poses & Mannequins (`public/poses/`):** **CC0 1.0 Public Domain** (Mesh2Motion, Quaternius) — see [`public/poses/LICENSE_CC0.txt`](public/poses/LICENSE_CC0.txt)
- **Embedded Motion Data (`src/data/colabMotionsData.ts`):** Derived from FitnessScape exercise demonstration videos (Wikimedia Commons, **CC BY 3.0**) via NVIDIA `NVlabs/GEM-X` (Apache-2.0 / NVIDIA Open Model License) and `CyclicMotion74VAE`.
- Full third-party notices: [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).
