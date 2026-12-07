# OpenAnato — Estudio 3D de Anatomía Humana, Biomecánica y Poses

**Idioma:** [한국어](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [简体中文](README.zh.md) | **Español**

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-10b981?style=flat-square)](https://hobby-programmer-5000.github.io/open-anato/)
[![Code License](https://img.shields.io/badge/Code-Apache%202.0-3b82f6?style=flat-square)](LICENSE)
[![Anatomy Assets](https://img.shields.io/badge/3D%20Anatomy-CC%20BY--SA%204.0-f59e0b?style=flat-square)](THIRD_PARTY_LICENSES.md)
[![Pose Assets](https://img.shields.io/badge/3D%20Poses-CC0%201.0-8b5cf6?style=flat-square)](public/poses/LICENSE_CC0.txt)

OpenAnato es una herramienta web de código abierto para el estudio de anatomía humana 3D, kinesiología y dibujo de figura humana en cinco terminologías médicas estándar (coreano, inglés, japonés, chino simplificado y español). Funciona tanto en línea mediante GitHub Pages como sin conexión abriendo [`docs/index.html`](docs/index.html) directamente por `file:///`.

- **Aplicación web (GitHub Pages):** <https://hobby-programmer-5000.github.io/open-anato/>
- **Ejecución local sin servidor:** Descargue el repositorio y abra [`docs/index.html`](docs/index.html) en el navegador.
- **Informe de Óptica Biomédica e Hiperrealismo:** [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md) · [`docs/hyperrealism-report.html`](docs/hyperrealism-report.html)
- **Informe de Optimización WebGL 2.0 y Ergonomía Visual para Croquis:** [`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md) · [`docs/optimization-report.html`](docs/optimization-report.html)

---

## 4 Modos de Estudio

1. **Músculos PBR (`pbr-muscles`)**: 126 estructuras musculares (63 regiones anatómicas), superficie cutánea SSS conmutable, origen, inserción y líneas de acción 3D, análisis de agonistas/sinergistas/antagonistas, cuestionario 3D y notas de estudio.
2. **Disección Completa (`full-dissection`)**: 826 estructuras óseas, musculares, tendinosas, cartilaginosas y bursas con óptica histológica realista (estrías fasciculares, uniones miotendinosas y hueso cortical haversiano), ocultación por capas (`H`), deshacer (`Z`), aislamiento (`I`) y cortes axiales/sagitales.
3. **Articulación y Músculos (`articulation`)**:
   - Skinning por cuaterniones duales en GPU de 64 huesos (Kavan et al., 2008) + 15 superficies de envoltura ósea al estilo OpenSim + columna articulada de 8 huesos.
   - 24 articulaciones / 74 DOF con rangos fisiológicos (AAOS/JOA), orden Euler ISB `XZY` para la cadera, ritmo escapulohumeral 2:1 y articulaciones individuales para los 5 dedos de manos y pies.
   - Shader isovolumétrico del vientre muscular acoplado con óptica tisular dinámica y mapa de tensión `%ΔL` en tiempo real.
   - Gizmos óseos 3D, 28 actuadores musculares, 20 poses predefinidas y guardado/carga de poses en JSON.
   - **Reproductor de mocap 74-DOF**: 5 capturas reales extraídas con NVIDIA `GEM-X` (SOMA-77) + 2 clips reentrenados con `CyclicMotion74VAE` + 5 ciclos biomecánicos integrados (12 en total) + arrastrar y soltar `.openanato-motion.json`.
4. **Poses y Croquis (`pose-studio`)**: Maniquíes masculino/femenino CC0 con esqueleto, 241 clips de movimiento/pose, avance fotograma a fotograma, materiales de **Piel Real (`skin` SSS multicapa)** / yeso / madera tallada / cel / malla, 3 atmósferas HDRI de estudio (`Clínica`, `Écorché`, `Luz Día`), guías de composición y temporizador de croquis.

---

## Historial de Desarrollo por Fases

| Fase | Resumen de implementación y verificación |
| --- | --- |
| **Phase 1 — Atlas Anatómico 3D y Terminología en 5 Idiomas** | Integración de GLB derivados de Z-Anatomy / BodyParts3D (`male.glb` 126 estructuras, `body.glb` 826 estructuras), origen/inserción/vector de acción, 12 movimientos kinesiológicos, cuestionario 3D, notas y terminología estándar en 5 idiomas. |
| **Phase 2 — Estudio de Poses y Croquis** | Incorporación de maniquíes CC0 de Mesh2Motion / Quaternius y 241 clips con control de fotogramas, materiales de dibujo, iluminación, guías de tercios / 8 cabezas y temporizador. |
| **Phase 3 — Motor de Articulación de 64 Huesos / 74-DOF** | Implementación de GPU DQS, 15 superficies de envoltura ósea estilo OpenSim, columna de 8 huesos, dedos individuales, gizmos 3D, deformación analítica del vientre muscular, mapa `%ΔL` y 20 poses. |
| **Phase 4 — Puente Offline `file:///` y Compilación para Pages** | Empaquetado IIFE clásico, `fileProtocolBridge.ts`, decodificador Draco en hilo principal y 247 módulos de carga diferida (`docs/file-assets/`) para ejecución directa sin servidor y despliegue en GitHub Pages. |
| **Phase 5 — Reproductor 74-DOF y Pipeline Colab GPU** | Interpolación Catmull-Rom a 60+ Hz, esquema `.openanato-motion.json`, [`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb) (Tracks 1–4) y [`colab/openanato_retarget.py`](colab/openanato_retarget.py). |
| **Phase 6 — Captura NVIDIA `GEM-X`, Correcciones RLAIF y Reentrenamiento `CyclicMotion74VAE`** | Sustitución del orden `ZXY` de cadera (que sufría bloqueo de cardán a 90° en sentadilla) por el estándar ISB `XZY` (error `0.0°` en pruebas unitarias), calibración craneal SOMA-77 mediante `Head→HeadEnd` y continuidad suave de rotación humeral. Eliminación de los 6 clips defectuosos de `RTMW3D` y del VAE inicial; integración de **5 clips NVIDIA `GEM-X`** (Sentadilla, Peso muerto, Press militar, Dominadas, Remo inclinado) y **2 clips reentrenados `CyclicMotion74VAE`** (`loss 0.00488`, salto de bucle `≤ 1.2°`), verificados visualmente fotograma a fotograma en Chrome sobre `file:///`. |
| **Phase 7 — Óptica Tisular Multicapa, HDRI Softbox de Estudio y GTAO Hiperrealista** | Implementación de shaders histológicos basados en constantes ópticas biomédicas ($n \approx 1.38\text{--}1.55$, `AnatomicalTissueShader.ts`) sobre las 826 mallas sin textura de `body.glb` con estrías fasciculares 3D sin UV, uniones miotendinosas de colágeno, brillo especular GGX húmedo del epimisio ($F_0 = 0.0272$), SSS de hemoglobina, hueso cortical/trabecular, cartílago hialino y SSS multicapa de `skin`. Integración de 3 entornos HDRI softbox (`AnatomicalStudioEnvironment.ts`), receptor de sombras `PCFSoftShadowMap` `2048×2048` y pipeline 4x MSAA `GTAOShader` + denoise de Poisson + AO carmesí multirrebote + mapeo tonal **Khronos PBR Neutral** (`AnatomicalPostProcessor.ts`), verificado con 30/30 pruebas unitarias y E2E WebGL 2.0 sin errores. |
| **Phase 8 — Optimización WebGL 2.0 Bajo Demanda y Taller de Croquis Ergonómico** | Incorporación de renderizado bajo demanda (`needsRender`) con pausa en segundo plano, caché de mapa de sombras (`shadowMap.autoUpdate = false`), presupuesto adaptativo de 2.4M px DPR, GTAO bilateral a 0.60× con escala de grises Rec.709 integrada y ruido 3D compartido (`88 → 32` consultas, `-64%`). Rediseño de `pose-studio` con 3 fondos de confort visual (**Gris N5**, **Papel**, **Carbón**), albedos lineales calibrados y controles mate de baja saturación, verificado con 32/32 pruebas unitarias y E2E en Chrome ([`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)). |
| **Phase 9 — Aceleración Fotorrealista en Tiempo Real y Estudio Móvil Responsivo** | Implementación de un pipeline fotorrealista progresivo que renderiza en 1 pasada directa durante órbita, gizmo, reproducción de movimiento y en móviles, refinando los fotogramas estáticos de escritorio `170ms` después con `2x MSAA` + GTAO `0.50×` de 8 muestras con inicialización diferida. Optimización de los 9 shaders tisulares con Fresnel algebraico `oaPow4`/`oaPow5`, clearcoat GGX solo en luz principal y ruido 3D consolidado (músculo `88 → 16` `-82%`, hueso `56 → 16` `-71%`, tendón `32 → 8` `-75%`), throttling de sombras a 30Hz y recuperación `webglcontextlost`. En móvil (`390×844`): `0 MB` VRAM de FBO offscreen, DPR `≤ 1.5x`, paneles laterales deslizables, cabecera compacta de 2 filas y encuadre automático vertical, verificado con 32/32 pruebas unitarias y E2E WebGL 2.0 sin errores ([`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)). |

---

## Desarrollo y Compilación Local

```bash
npm install
npm run dev          # Servidor de desarrollo (http://localhost:5173)
npm run build        # Compilación de producción en dist/
npm run build:pages  # Regeneración de docs/ para GitHub Pages y modo offline
npm run serve:docs   # Vista previa local de docs/ (http://127.0.0.1:4173)
```

---

## Contributors

| Contributor | Rol | Responsabilidades principales |
| --- | --- | --- |
| **[@hobby-programmer-5000](https://github.com/hobby-programmer-5000)** | Creator · Product & QA Lead | Dirección del proyecto y alcance funcional, revisión visual de anatomía/UX/mocap, detección de defectos y decisiones de reentrenamiento, entorno Colab GPU y administración del repositorio y GitHub Pages |
| **[@antigravity-bot](https://github.com/antigravity-bot)** (Antigravity) | AI Engineering Partner | Motor 3D React/Three.js con GPU DQS y envoltura estilo OpenSim, base de datos anatómica y UI en 5 idiomas, retargeting ISB `XZY` 74-DOF, pipeline Colab NVIDIA `GEM-X` / `CyclicMotion74VAE`, pruebas unitarias y verificación E2E en Chrome |

---

## Referencias y Estándares

- Jacques (2013), *Phys. Med. Biol.* 58(11), R37–R61 — Propiedades ópticas de tejidos biológicos (https://doi.org/10.1088/0031-9155/58/11/R37)
- Bashkatov, Genina, & Tuchin (2011), *J. Innov. Opt. Health Sci.* 04(1), 9–38 — Propiedades ópticas de piel, tejido subcutáneo y músculo (https://doi.org/10.1142/S1793545811001319)
- Donner & Jensen (2005), *ACM Trans. Graph.* 24(3), 1032–1039 · Jimenez et al. (2015), *Comput. Graph. Forum* 34(6), 188–197 — Dispersión subsuperficial multicapa (bibliografía completa de 18 artículos en [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md))
- Kavan et al. (2008), *ACM Trans. Graph.* 27(4) — Dual Quaternion Skinning
- Delp et al. (2007), *IEEE Trans. Biomed. Eng.* 54(11) — OpenSim
- Rajagopal et al. (2016), *IEEE Trans. Biomed. Eng.* 63(10) — Full-Body Musculoskeletal Model
- Scheepers et al. (1997), *SIGGRAPH '97* — Anatomy-Based Modeling of the Human Musculature
- Zajac (1989), *Crit. Rev. Biomed. Eng.* 17(4) — Musculotendon Actuator Model
- Azizi, Brainerd, & Roberts (2008), *PNAS* 105(5) — Variable gearing in pennate muscles
- Wu et al. (2002, 2005), *J. Biomech.* — ISB Joint Coordinate System (Part I & II)
- Terminología y ROM: FIPAT *Terminologia Anatomica* (`TA2`, 2019), Sociedad Anatómica Española (SAE, 2001), Korean Anatomical Society 6.ª ed. (2014), JAA 13.ª ed. (2007), CNCTST 2.ª ed. (2014), AAOS, JOA/JARM.

> Nota: La deformación del vientre muscular y los mapas `%ΔL` son aproximaciones analíticas didácticas, no simulaciones clínicas de elementos finitos (FEM). Los mapas normales PBR de fibras musculares son ilustraciones educativas, no datos escaneados de fascículos.

---

## Licencias y Atribución

- **Código fuente (`src/`, `scripts/`, `colab/`):** [Apache License 2.0](LICENSE)
- **Modelos anatómicos 3D (`public/models/`, `docs/models/`):** **CC BY-SA 4.0** (Z-Anatomy) / **CC BY-SA 2.1 JP** (DBCLS BodyParts3D) — [`public/models/NOTICE.txt`](public/models/NOTICE.txt)
- **Poses y maniquíes 3D (`public/poses/`):** **CC0 1.0 Dominio Público** (Mesh2Motion, Quaternius) — [`public/poses/LICENSE_CC0.txt`](public/poses/LICENSE_CC0.txt)
- **Datos de movimiento integrados (`src/data/colabMotionsData.ts`):** Extraídos de videos de demostración de FitnessScape (Wikimedia Commons, **CC BY 3.0**) mediante NVIDIA `NVlabs/GEM-X` (Apache-2.0 / NVIDIA Open Model License) y `CyclicMotion74VAE`.
- Detalles completos en [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).
