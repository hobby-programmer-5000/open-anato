# Third-Party Assets, Models, and License Notices

Original source code in OpenAnato (`src/`, `scripts/`, `colab/`, build configuration) is licensed under the **Apache License 2.0** (see [`LICENSE`](LICENSE)).

Bundled 3D anatomical meshes, rigged pose assets, and embedded motion capture datasets remain subject to their respective upstream open licenses listed below.

---

## 1. 3D Anatomical Meshes (`public/models/`, `docs/models/`, `docs/file-assets/models/`)

- **License:** **CC BY-SA 4.0 International** (with upstream **CC BY-SA 2.1 Japan** attribution)
- **Z-Anatomy — The libre 3D atlas of anatomy** (CC BY-SA 4.0)
  - Repository: <https://github.com/Z-Anatomy/Models-of-human-anatomy>
  - Design, 3D, anatomy: Gauthier Kervyn; Blender add-on: Marcin Zielinski
- **BodyParts3D — Database Center for Life Science (DBCLS)** (CC BY-SA 2.1 Japan)
  - Source: <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/>
  - Original model: Kousaku Okubo / BodyParts3D
- **Derived Web GLB pipelines referenced:** `SirwanAfifi/anatomy-atlas` (`male.glb`), `hpfrei/body-anatomy-3d-viewer` (`body.glb`)
- Full mesh modification history and upstream license text are preserved in [`public/models/NOTICE.txt`](public/models/NOTICE.txt).
- **Important ShareAlike Notice:** Any redistribution or derivative of `male.glb`, `body.glb`, or their packaged `docs/file-assets/models/*.glb.js` shims must comply with CC BY-SA 4.0. The source authors do not endorse this application.

---

## 2. 3D Pose Mannequins & 241 Motion/Pose Clips (`public/poses/`, `docs/poses/`, `docs/file-assets/poses/`)

- **License:** **CC0 1.0 Universal (Public Domain Dedication)**
- **Sources:** Mesh2Motion and Quaternius rigged male/female mannequins and humanoid pose/motion GLBs.
- Full notice preserved in [`public/poses/LICENSE_CC0.txt`](public/poses/LICENSE_CC0.txt).

---

## 3. Embedded 74-DOF Real-Video Mocap & Neural Motion Data (`src/data/colabMotionsData.ts`)

### 3.1 Source Exercise Demonstration Videos (5 Clips)
- **Creator:** FitnessScape (<https://www.youtube.com/@FitnessScapeFitness>) — *"Half Rack Workout"*
- **Host:** Wikimedia Commons (<https://commons.wikimedia.org/wiki/File:Half_rack_resistance_exercise_workout.webm>)
- **License:** **CC BY 3.0** (<https://creativecommons.org/licenses/by/3.0>)
- **Individual files:**
  1. `File:Squat_-_exercise_demonstration_video.webm`
  2. `File:Deadlift_-_exercise_demonstration_video.webm`
  3. `File:Shoulder_press_-_exercise_demonstration_video.webm`
  4. `File:Pull-ups_-_exercise_demonstration_video.webm`
  5. `File:Bent-over_row_-_exercise_demonstration_video.webm`

### 3.2 Motion Capture & Retargeting Toolchain Used in Colab (`colab/`)
- **NVIDIA `NVlabs/GEM-X`**: Code licensed under **Apache-2.0**; model weights (`nvidia/GEM-X`) licensed under **NVIDIA Open Model License**.
- **NVIDIA `NVlabs/SOMA-X`** (`py-soma-x`, `nvidia/SOMA-X@v0.3.3`): **Apache-2.0**.
- **NVIDIA `nv-tlabs/kimodo`** (optional Track 2 in Colab notebook): Code **Apache-2.0**; `Kimodo-SOMA-SEED-v1` weights **NVIDIA Open Model License** (commercial-restricted `SMPLX-RP` weights are intentionally excluded).
- **`rtmlib` / `RTMW3D-x`** (optional Track 1 in Colab notebook): **Apache-2.0**.
- **Retrained `CyclicMotion74VAE` Clips (2 Clips):** Generated from a PyTorch 1D circular-convolution VAE trained exclusively on the 5 retargeted NVIDIA GEM-X SOMA-77 clips above.

---

## 4. Runtime & Build Libraries (`package.json`, `public/draco/`)

- **React 19, Three.js, three-mesh-bvh, Tailwind CSS, Vite, Lucide Icons:** MIT / ISC licenses.
- **Google Draco 3D Decoder (`public/draco/`):** Apache-2.0.
