# OpenAnato — 3D 人体解剖学・バイオメカニクス・ポーズスタジオ

**言語:** [한국어](README.md) | [English](README.en.md) | **日本語** | [简体中文](README.zh.md) | [Español](README.es.md)

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-10b981?style=flat-square)](https://hobby-programmer-5000.github.io/open-anato/)
[![Code License](https://img.shields.io/badge/Code-Apache%202.0-3b82f6?style=flat-square)](LICENSE)
[![Anatomy Assets](https://img.shields.io/badge/3D%20Anatomy-CC%20BY--SA%204.0-f59e0b?style=flat-square)](THIRD_PARTY_LICENSES.md)
[![Pose Assets](https://img.shields.io/badge/3D%20Poses-CC0%201.0-8b5cf6?style=flat-square)](public/poses/LICENSE_CC0.txt)

OpenAnato は、ブラウザ上で動作するオープンソースの 3D 人体解剖学・運動学・デッサン用ポーズ学習ツールです。5つの医学標準用語体系（韓国語・英語・日本語・簡体字中国語・スペイン語）に対応し、GitHub Pages でのオンライン利用と、[`docs/index.html`](docs/index.html) を直接開くオフライン利用（`file:///`）の両方をサポートします。

- **オンライン版 (GitHub Pages):** <https://hobby-programmer-5000.github.io/open-anato/>
- **オフライン実行:** リポジトリを取得後、[`docs/index.html`](docs/index.html) をそのままブラウザで開くだけ
- **生体組織光学・ハイパーリアリズム研究レポート:** [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md) · [`docs/hyperrealism-report.html`](docs/hyperrealism-report.html)
- **WebGL 2.0 最適化・クロッキー視覚人間工学レポート:** [`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md) · [`docs/optimization-report.html`](docs/optimization-report.html)

---

## 4つのスタジオモード

1. **PBR 筋アトラス (`pbr-muscles`)**: 126構造（63領域）の骨格筋探索、多層表皮 SSS トグル、起始・停止・3D 作用線表示、関節運動別の主動筋・協働筋・拮抗筋分析、3D クイズ、学習ノート
2. **全身 骨・筋解剖 (`full-dissection`)**: 826構造（骨・筋・腱・軟骨・滑液包）の実写組織光学解剖（筋線維微細条理・筋腱移行部・ハバース皮質骨）、レイヤー非表示（`H`）・復元（`Z`）、水平・矢状断面スライス
3. **関節・筋操作 (`articulation`)**:
   - 64骨 GPU Dual-Quaternion Skinning (Kavan et al., 2008) ＋ OpenSim 方式の15個の骨ラッピング曲面 ＋ 8骨脊椎チェーン
   - 24関節・74-DOF 生理的可動域（JOA/AAOS 準拠）、ISB 標準 `XZY` 股関節オイラー系、2:1 肩甲上腕リズム、5手指・5足趾の個別関節
   - 解析的等体積（体積一定）筋腹膨隆・伸長連動の生体光学シェーダとリアルタイム `%ΔL` ヒートマップ
   - 3D 骨ギズモ直接操作、28筋収縮アクチュエータ、20種ポーズプリセット、カスタムポーズ JSON 保存・読込
   - **74-DOF モーションタイムライン**: NVIDIA `GEM-X` 実写モキャップ 5種 ＋ 再学習 `CyclicMotion74VAE` 2種 ＋ 内蔵バイオメカニクス動作 5種（計12種）＋ `.openanato-motion.json` ドラッグ＆ドロップ
4. **ポーズ・クロッキー (`pose-studio`)**: CC0 男女リグ付きマネキン、241種ヒューマノイドモーション/ポーズ、コマ送り、**実写肌（`skin` 多層 SSS）**・石膏・木彫・セル・ワイヤーシェーダ、3種スタジオソフトボックス HDRI（`臨床実写`・`エコルシェ`・`自然光`）、構図ガイド、クロッキータイマー

---

## Phase 別開発履歴

| Phase | 主な開発内容と検証結果 |
| --- | --- |
| **Phase 1 — 3D 解剖アトラス・5言語標準用語** | Z-Anatomy / BodyParts3D 由来 GLB（`male.glb` 126構造、`body.glb` 826構造）を統合。起始・停止・3D 作用線、12種関節運動の筋協調分析、3D クイズ、学習ノート、5言語標準解剖学用語 DB を構築。 |
| **Phase 2 — ポーズ・クロッキースタジオ** | Mesh2Motion / Quaternius CC0 男女マネキンと241種ポーズを統合。フレーム操作、材質切替、スタジオ照明、三分割・8頭身ガイド、タイマードリルを実装。 |
| **Phase 3 — 64骨・74-DOF 関節・筋バイオメカニクスエンジン** | GPU DQS スキニング、OpenSim 方式15ラッピング曲面、8骨脊椎、手指・足趾個別関節、3D ギズモ、等体積筋腹変形近似シェーダ、`%ΔL` ヒートマップ、20種プリセットを実装。 |
| **Phase 4 — サーバー不要 `file:///` オフライン実行・Pages ビルド** | IIFE バンドル、`fileProtocolBridge.ts`、メインスレッド Draco デコーダ、247個の遅延アセット（`docs/file-assets/`）により `docs/index.html` の単独起動と GitHub Pages 公開を両立。 |
| **Phase 5 — 74-DOF モーションプレイヤー・Colab GPU パイプライン** | Catmull-Rom 60Hz+ 補間プレイヤー、`.openanato-motion.json` 仕様、[`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb)（Track 1〜4）および [`colab/openanato_retarget.py`](colab/openanato_retarget.py) を実装。 |
| **Phase 6 — NVIDIA `GEM-X` 抽出・目視 RLAIF 修正・`CyclicMotion74VAE` 再学習** | Chrome 目視検査で判明した深いスクワット時の股関節 `90°` ジンバルロックを ISB 標準 `XZY` へ変更（単体テスト誤差 `0.0°`）、SOMA-77 `HeadEnd` 頭蓋軸補正および肘伸展時の連続肩回旋補間を実装。不具合のあった単眼 `RTMW3D` 6種と旧 `VAE` を破棄し、**NVIDIA `GEM-X` 5種**（スクワット・デッドリフト・オーバーヘッドプレス・懸垂・ベントオーバーロウ）と Colab T4 GPU で再学習した **循環1D-Conv `CyclicMotion74VAE` 2種**（`loss 0.00488`、ループ段差 `≤ 1.2°`）を内蔵し Chrome `file:///` で全クリップ目視検証済み。 |
| **Phase 7 — 多層生体組織光学・ソフトボックス HDRI・深度復元 GTAO ハイパーリアリズム** | 生体光学定数（$n \approx 1.38\text{--}1.55$）に基づく多層組織シェーダ（`AnatomicalTissueShader.ts`）を実装した。`body.glb` 全826メッシュに UV 非依存3D筋線維条理・羽毛状筋腱移行部（MTJ）・湿潤筋外膜2ローブ GGX 反射（$F_0 = 0.0272$）・ヘモグロビン SSS・ハバース皮質骨/海綿骨・硝子軟骨・実写肌（`skin`）SSS を導入。さらに3種ソフトボックス HDRI（`AnatomicalStudioEnvironment.ts`）、`2048×2048` `PCFSoftShadowMap` 接地シャドウ、4x MSAA 深度復元 `GTAOShader`＋ポアソンデノイズ＋**Khronos PBR Neutral**（`AnatomicalPostProcessor.ts`）を統合し、単体テスト30/30および Chrome WebGL 2.0 全4モード E2E 無エラー検証を完了。 |
| **Phase 8 — WebGL 2.0 需要ベース最適化・目の負担を抑えたクロッキーアトリエ刷新** | 静止時の待機 GPU ドローコールを 0 に抑える需要ベース描画（`needsRender`）・非表示タブ一時停止、カメラ回転時のシャドウパスを省くシャドウキャッシュ（`shadowMap.autoUpdate = false`）、2.4M px 動的 DPR 予算、0.60× バイラテラル GTAO＋Rec.709 グレースケール統合、共有ノイズ最適化（`88 → 32` 参照、`-64%`）を実装。クロッキーモードには **中立グレー N5・画用紙・チャコール** の3種低刺激背景、線形アルベド補正、低彩度マット UI を導入し、32/32単体テストと Chrome E2E 無エラー検証完了（[`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)）。 |
| **Phase 9 — 実写操作の高速化・モバイル GPU プロファイル・レスポンシブタッチ対応** | カメラ回転・ギズモ操作・モーション再生中およびモバイル端末ではオフスクリーン MSAA/GTAO を省き1パス直接描画へ切り替え、デスクトップ静止 `170ms` 後に遅延初期化 `2x MSAA`＋`0.50×` 8タップ GTAO を1回適用する。全9種組織シェーダを代数 `oaPow4`/`oaPow5` と主光単一 GGX へ軽量化し、共有ノイズ統合（筋 `88 → 16` `-82%`・骨 `56 → 16` `-71%`・腱 `32 → 8` `-75%`）と30Hz モーションシャドウ間引き、`webglcontextlost` 復帰を追加した。モバイル（`390×844`）ではオフスクリーン FBO VRAM `0 MB`・DPR `≤ 1.5x`・折りたたみドロワー・2段ヘッダー・縦画面カメラ距離補正を導入し、32/32単体テストとデスクトップ・モバイル E2E 無エラー検証を完了（[`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)）。 |

---

## ローカル開発・ビルド

```bash
npm install
npm run dev          # 開発サーバー (http://localhost:5173)
npm run build        # dist/ プロダクションビルド
npm run build:pages  # docs/ 静的 GitHub Pages・オフラインバンドル再生成
npm run serve:docs   # docs/ ローカル確認 (http://127.0.0.1:4173)
```

---

## Contributors（役割分担）

| Contributor | 役割 | 主な担当 |
| --- | --- | --- |
| **[@hobby-programmer-5000](https://github.com/hobby-programmer-5000)** | Creator · Product & QA Lead | 企画・機能設計、解剖学・デッサン観点での UX およびモーション目視検収、不具合指摘・再学習判断、Colab GPU 実行環境提供、リポジトリ・GitHub Pages 管理 |
| **[@antigravity-bot](https://github.com/antigravity-bot)** (Antigravity) | AI Engineering Partner | React/Three.js 3D エンジン・GPU DQS/OpenSim 方式リギング実装、5言語解剖学 DB・UI 構築、ISB `XZY` リタゲッタおよび Colab NVIDIA `GEM-X` / `CyclicMotion74VAE` パイプライン実装、自動単体テスト・Chrome E2E 検証 |

---

## 参考文献・標準規格

- Jacques (2013), *Phys. Med. Biol.* 58(11), R37–R61 — 生体組織光学特性レビュー (https://doi.org/10.1088/0031-9155/58/11/R37)
- Bashkatov, Genina, & Tuchin (2011), *J. Innov. Opt. Health Sci.* 04(1), 9–38 — 皮膚・皮下・筋組織の光学特性 (https://doi.org/10.1142/S1793545811001319)
- Donner & Jensen (2005), *ACM Trans. Graph.* 24(3), 1032–1039 · Jimenez et al. (2015), *Comput. Graph. Forum* 34(6), 188–197 — 多層皮下散乱（全18文献：[`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md)）
- Kavan et al. (2008), *ACM Trans. Graph.* 27(4) — Dual Quaternion Skinning
- Delp et al. (2007), *IEEE Trans. Biomed. Eng.* 54(11) — OpenSim
- Rajagopal et al. (2016), *IEEE Trans. Biomed. Eng.* 63(10) — Full-Body Musculoskeletal Model
- Scheepers et al. (1997), *SIGGRAPH '97* — Anatomy-Based Modeling of the Human Musculature
- Zajac (1989), *Crit. Rev. Biomed. Eng.* 17(4) — Musculotendon Actuator Model
- Azizi, Brainerd, & Roberts (2008), *PNAS* 105(5) — Variable gearing in pennate muscles
- Wu et al. (2002, 2005), *J. Biomech.* — ISB Joint Coordinate System (Part I & II)
- 用語・ROM 基準：日本解剖学会『解剖学用語 改訂13版』(2007)、FIPAT *Terminologia Anatomica* (`TA2`, 2019)、大韓解剖学会 第6版 (2014)、全国科学技術名詞審定委員会《人体解剖学名詞》第2版 (2014)、SAE (2001)、JOA/JARM、AAOS

> ※ 筋腹変形および `%ΔL` ヒートマップは教育用の解析的近似であり、臨床診断や有限要素法（FEM）解析を目的としたものではありません。PBR 筋線維法線マップも実測筋束データではなく教育用表現です。

---

## ライセンス・素材帰属

- **ソースコード (`src/`, `scripts/`, `colab/`):** [Apache License 2.0](LICENSE)
- **3D 解剖モデル (`public/models/`, `docs/models/`):** **CC BY-SA 4.0** (Z-Anatomy) / **CC BY-SA 2.1 JP** (DBCLS BodyParts3D) — [`public/models/NOTICE.txt`](public/models/NOTICE.txt)
- **3D ポーズ・マネキン (`public/poses/`):** **CC0 1.0 Public Domain** (Mesh2Motion, Quaternius) — [`public/poses/LICENSE_CC0.txt`](public/poses/LICENSE_CC0.txt)
- **内蔵モーションデータ (`src/data/colabMotionsData.ts`):** FitnessScape 運動実演動画 (Wikimedia Commons, **CC BY 3.0**) より NVIDIA `NVlabs/GEM-X` (Apache-2.0 / NVIDIA Open Model License) で抽出および `CyclicMotion74VAE` で学習
- 詳細は [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) をご参照ください。
