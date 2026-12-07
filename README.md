# OpenAnato — 3D 인체 해부학 · 생체역학 · 포즈 스튜디오

**언어 선택:** **한국어** | [English](README.en.md) | [日本語](README.ja.md) | [简体中文](README.zh.md) | [Español](README.es.md)

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-10b981?style=flat-square)](https://hobby-programmer-5000.github.io/open-anato/)
[![Code License](https://img.shields.io/badge/Code-Apache%202.0-3b82f6?style=flat-square)](LICENSE)
[![Anatomy Assets](https://img.shields.io/badge/3D%20Anatomy-CC%20BY--SA%204.0-f59e0b?style=flat-square)](THIRD_PARTY_LICENSES.md)
[![Pose Assets](https://img.shields.io/badge/3D%20Poses-CC0%201.0-8b5cf6?style=flat-square)](public/poses/LICENSE_CC0.txt)

OpenAnato는 브라우저에서 별도 설치 없이 바로 실행되는 오픈소스 3D 인체 해부학·운동학·미술 포즈 학습 도구입니다. 5개 의학 표준 언어(한국어 · English · 日本語 · 中文 · Español)를 지원하며, GitHub Pages 웹 배포와 로컬 `docs/index.html` 더블클릭(`file:///`) 단독 실행을 모두 지원합니다.

- **웹에서 바로 실행 (GitHub Pages):** <https://hobby-programmer-5000.github.io/open-anato/>
- **오프라인 로컬 실행:** 저장소를 내려받은 뒤 [`docs/index.html`](docs/index.html)을 브라우저로 바로 열기
- **생체 조직 광학 · 하이퍼리얼리즘 설계 보고서:** [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md) · [`docs/hyperrealism-report.html`](docs/hyperrealism-report.html)
- **WebGL 2.0 최적화 · 크로키 시각 인체공학 보고서:** [`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md) · [`docs/optimization-report.html`](docs/optimization-report.html)

---

## 4가지 스튜디오 모드

1. **PBR 근육 (`pbr-muscles`)**: 126개 근육 구조(63개 양측/정중 영역) 탐색, 다층 외피(`외형`) SSS 토글, 기시·정지·3D 작용선 시각화, 관절 동작별 주동·협동·길항근 분석, 3D 퀴즈, 학습 노트
2. **전신 뼈·근육 (`full-dissection`)**: 826개 전신 골격·근육·힘줄·연골·윤활낭 실사 조직 해부(근섬유 미세결·근건이행부·하버스 피질골 광학), 레이어 벗기기(`H`) 및 복원(`Z`), 가로·세로 단면 절단
3. **관절·근육 조종 (`articulation`)**:
   - 64-본 GPU Dual-Quaternion Skinning(Kavan et al., 2008) + OpenSim 방식 15개 뼈 감싸기 표면 + 8-본 척추 체인
   - 24개 관절 · 74-DOF 생리적 가동범위(AAOS/JOA 기준), ISB 표준 `XZY` 고관절 오일러 체계, 2:1 견갑상완리듬, 5개 손가락·5개 발가락 개별 관절
   - 해석적 등체적(일정 부피) 근복 팽창·이완 연동 조직 광학 셰이더 및 실시간 `%ΔL` 단축/신장 히트맵
   - 3D 뼈 기즈모 직접 조작, 28종 근육 수축 구동, 20종 해부학·크로키 포즈 프리셋, 커스텀 포즈 JSON 저장/불러오기
   - **74-DOF 모션 타임라인 플레이어**: NVIDIA `GEM-X` 실사 모캡 5종 + 재학습 `CyclicMotion74VAE` 2종 + 기본 생체역학 모션 5종(총 12종) + `.openanato-motion.json` 드래그&드롭
4. **포즈 · 크로키 (`pose-studio`)**: CC0 남·녀 리깅 마네킹, 241종 휴머노이드 모션/포즈, 프레임 스크럽, 눈부심을 억제한 **실사 피부(`skin`)** · 석고(`plaster`) · 목각(`wood`) · 셀 · 와이어 재질, **눈 보호 3종 배경(`중성 회색 N5` · `미색지` · `차콜`)**, 저채도 아틀리에 UI, 구도 가이드, 크로키 타이머 드릴

---

## Phase별 개발 이력

| Phase | 주요 개발 내용 및 검증 결과 |
| --- | --- |
| **Phase 1 — 3D 해부학 아틀라스 & 다국어 표준 용어** | Z-Anatomy / BodyParts3D 파생 GLB(`male.glb` 126구조, `body.glb` 826구조) 통합. 기시·정지·3D 작용선, 12종 관절 운동 협응 분석, 3D 퀴즈, 학습 노트 및 5개 언어 표준 해부학 용어 체계 구축. |
| **Phase 2 — 포즈 · 크로키 스튜디오** | Mesh2Motion / Quaternius CC0 남·녀 마네킹과 241종 모션/포즈 통합. 프레임 정지·미세 이동, 석고/목각/셀/와이어 재질, 스튜디오 조명, 3분할·8등신 가이드, 타이머 드릴 추가. |
| **Phase 3 — 64-본 · 74-DOF 관절·근육 조종 엔진** | GPU DQS 스키닝, OpenSim 방식 15개 뼈 감싸기 표면, 8-본 척추 체인, 5손가락·5발가락 개별 관절, 3D 뼈 기즈모, 등체적 근복 변형 근사 셰이더, `%ΔL` 히트맵 및 20종 포즈 프리셋 구현. |
| **Phase 4 — 무서버 `file:///` 오프라인 브리지 & Pages 빌드** | 클래식 IIFE 번들, `fileProtocolBridge.ts`, 메인스레드 Draco 디코더, 247개 지연 에셋(`docs/file-assets/`)을 구성해 서버 없이 `docs/index.html` 단독 실행 및 GitHub Pages 배포 동시 지원. |
| **Phase 5 — 74-DOF 모션 플레이어 & Colab GPU 파이프라인** | Catmull-Rom 60Hz+ 보간 타임라인 플레이어, `.openanato-motion.json` 스키마, [`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb)(Track 1~4: RTMW3D · NVIDIA Kimodo · NVIDIA GEM-X · PyTorch VAE) 및 [`colab/openanato_retarget.py`](colab/openanato_retarget.py) 구현. |
| **Phase 6 — NVIDIA `GEM-X` 모캡 · RLAIF 결함 수정 · `CyclicMotion74VAE` 재학습** | Chrome 육안 검수에서 발견된 깊은 스쿼트 고관절 `90°` 짐벌락을 ISB 표준 `XZY`로 교체(단위 테스트 오차 `0.0°`), SOMA-77 `HeadEnd` 두개골 축 보정 및 팔 신전 시 연속 회전 보간 적용. 결함이 있던 단안 `RTMW3D` 6종과 기존 `VAE`를 폐기하고 **NVIDIA `GEM-X` 5종**(스쿼트·데드리프트·숄더 프레스·턱걸이 풀업·벤트오버 로우)과 이를 기반으로 Colab T4 GPU에서 재학습한 **원형합성곱 `CyclicMotion74VAE` 2종**(`loss 0.00488`, 루프 이음새 `≤ 1.2°`)을 내장해 전수 시각 검증 완료. |
| **Phase 7 — 다층 생체 조직 광학 · 스튜디오 소프트박스 HDRI · 깊이 복원 GTAO 하이퍼리얼리즘** | 생체 광학 문헌($n \approx 1.38\text{--}1.55$) 기반 다층 조직 셰이더(`AnatomicalTissueShader.ts`)를 도입해 826개 무텍스처 해부 메쉬(`body.glb`) 전체에 UV 독립 3D 근섬유 미세결, 깃털형 근건이행부(MTJ) 콜라겐 전이, 습윤 근외막 이중 GGX 반사($F_0 = 0.0272$), 혈색소 랩 SSS, 하버스 피질골·해면골, 유리연골 광학 및 다층 실사 피부(`skin`) SSS를 구현. 절차적 3종 소프트박스 HDRI(`AnatomicalStudioEnvironment.ts`) + `2048×2048` `PCFSoftShadowMap` 바닥 섀도 캐처 + 4x MSAA 단일 패스 깊이 복원 `GTAOShader`·포아송 디노이즈·다중 반사 혈색소 AO·**Khronos PBR Neutral** 톤매핑(`AnatomicalPostProcessor.ts`)을 결합하여 30/30 단위 테스트 및 Chrome WebGL 2.0 4대 모드 전수 E2E 무오류 검증 완료. |
| **Phase 8 — WebGL 2.0 수요 기반 최적화 · 눈 보호 크로키 아틀리에 개편** | 정지 화면 유휴 GPU 드로우콜을 0으로 줄이는 수요 기반 렌더링(`needsRender`)·탭 일시 정지, 카메라 회전 시 826메쉬 그림자 패스를 생략하는 그림자 맵 캐싱(`shadowMap.autoUpdate = false`), 2.4M px 동적 DPR 예산·0.60× 양방향 GTAO·공유 3D 노이즈 통합(`88 → 32` 해시 조회, `-64%`) 및 피킹 캐시를 도입. 크로키 모드에는 **중성 회색 N5 · 따뜻한 미색지 · 차콜 매트** 3종 저피로 배경, 선형 색공간 피부·석고·목각 알베도 보정, 저채도 웜스톤 UI 및 셰이더 내 Rec.709 흑백 명도를 적용해 32/32 단위 테스트 및 브라우저 E2E 무오류 검증 완료([`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)). |
| **Phase 9 — 실사 조작 가속 · 모바일 GPU 프로파일 및 반응형 터치 스튜디오** | 회전·기즈모·모션 재생 중 오프스크린 MSAA FBO·GTAO를 생략하고 단일 패스 하드웨어 백버퍼로 직접 렌더링한 뒤 데스크톱 정지 `170ms` 후 지연 초기화된 `2x MSAA` + `0.50×` 8샘플 GTAO를 1회 보강하는 점진적 실사 파이프라인을 구현. 9종 조직 셰이더의 `pow()`를 대수 `oaPow4`/`oaPow5`로 치환하고 주광 단일 GGX 클리어코트 및 노이즈 통합(근육 `88 → 16` `-82%`, 뼈 `56 → 16` `-71%`, 힘줄 `32 → 8` `-75%`), 연속 모션 30Hz 소프트 섀도 스로틀링, `webglcontextlost`/`webglcontextrestored` 복구를 추가. 모바일(`390×844`)에는 오프스크린 FBO VRAM `0 MB`, DPR `≤ 1.5x`(`1.05M px`), `1024px` 섀도 맵, 접이식 슬라이드 드로어(`탐색 · 목록` / `설정 · 조명`), 2단 컴팩트 헤더(`77.75px`), 단일 행 스크롤 하단 독 및 세로 화면 카메라 보정(`portraitScale`)을 적용해 32/32 단위 테스트 및 데스크톱·모바일 WebGL 2.0 E2E 무오류 검증 완료([`OPTIMIZATION_RESEARCH.md`](OPTIMIZATION_RESEARCH.md)). |

---

## Colab GPU 모션 추출 · 학습 파이프라인 (`colab/`)

- **[`colab/OpenAnato_Colab_Motion_Pipeline.ipynb`](colab/OpenAnato_Colab_Motion_Pipeline.ipynb)**: Google Colab GPU(T4 / L4 / A100)에서 바로 실행할 수 있는 통합 노트북
  - **Track 1 (`rtmlib` / `RTMW3D-x`, Apache-2.0):** HF 토큰 없이 단일 오픈 영상에서 133개 3D 키포인트 추출 → `.openanato-motion.json` 변환
  - **Track 2 (NVIDIA `nv-tlabs/kimodo`, Apache-2.0 / NVIDIA Open Model License):** 텍스트 프롬프트 → `Kimodo-SOMA-SEED-v1` SOMA 77-관절 3D 모션 생성
  - **Track 3 (NVIDIA `NVlabs/GEM-X`, Apache-2.0 / NVIDIA Open Model License):** 공개 가중치(`nvidia/GEM-X`, `nvidia/SOMA-X@v0.3.3`) 기반 단일 영상 → SOMA 77-관절 월드 궤적 + Contact/IK 복원 (Colab 무료 T4 GPU 검증 완료)
  - **Track 4 (PyTorch 74-DOF 모션 학습):** 수집된 JSON 클립을 `[N, T, 74]` 텐서(`.npz`)로 패킹하고 1D-Conv 모션 VAE 학습·샘플링
- **[`colab/openanato_retarget.py`](colab/openanato_retarget.py)**: RTMW3D 133키포인트 및 NVIDIA SOMA-77 `.npz` → OpenAnato 74-DOF 변환 모듈

---

## 로컬 실행 및 빌드

### 1. 별도 빌드 없이 바로 열기
- [`docs/index.html`](docs/index.html)을 브라우저에서 직접 열거나(`file:///`)
- Windows에서 [`open-local.bat`](open-local.bat) 실행 또는 `npm run serve:docs`로 로컬 HTTP 서버 실행

### 2. 개발 및 배포 번들 빌드
```bash
npm install
npm run dev          # 개발 서버 (http://localhost:5173)
npm run build        # dist/ 프로덕션 빌드
npm run build:pages  # docs/ 정적 GitHub Pages 및 오프라인 번들 갱신
npm run serve:docs   # docs/ 로컬 미리보기 (http://127.0.0.1:4173)
```

---

## Contributors (역할 분담)

| Contributor | 역할 | 주요 담당 영역 |
| --- | --- | --- |
| **[@hobby-programmer-5000](https://github.com/hobby-programmer-5000)** | Creator · Product & QA Lead | 프로젝트 기획 및 기능 범위 정의, 해부학·미술 실사용 관점 UX/모션 육안 검수, 결함 진단 및 재학습 방향 결정, Colab GPU 실행 환경 제공, 공개 저장소 및 GitHub Pages 운영 |
| **[@antigravity-bot](https://github.com/antigravity-bot)** (Antigravity) | AI Engineering Partner | React/Three.js 3D 뷰포트·GPU DQS/OpenSim 방식 리깅 구현, 5개 언어 해부학 DB·UI 구축, ISB `XZY` 74-DOF 리타게터 및 Colab NVIDIA `GEM-X` / `CyclicMotion74VAE` 파이프라인 개발, 단위 테스트 및 Chrome E2E 검증 |

---

## 참고 문헌 및 표준 (References)

- **생체 조직 광학 · 다층 피하산란 · 미세면 렌더링** (상세 18편 전체 서지: [`HYPERREALISM_RESEARCH.md`](HYPERREALISM_RESEARCH.md))
  - Jacques, S. L. (2013). *Optical properties of biological tissues: A review*. Physics in Medicine and Biology, 58(11), R37–R61. https://doi.org/10.1088/0031-9155/58/11/R37
  - Bashkatov, A. N., Genina, E. A., & Tuchin, V. V. (2011). *Optical properties of skin, subcutaneous, and muscle tissues: A review*. Journal of Innovative Optical Health Sciences, 04(1), 9–38. https://doi.org/10.1142/S1793545811001319
  - Bolin, F. P., Preuss, L. E., Taylor, R. C., & Ference, R. J. (1989). *Refractive index of some mammalian tissues using a fiber optic cladding method*. Applied Optics, 28(12), 2297–2303. https://doi.org/10.1364/AO.28.002297
  - Donner, C., & Jensen, H. W. (2005). *Light diffusion in multi-layered translucent materials*. ACM Transactions on Graphics, 24(3), 1032–1039. https://doi.org/10.1145/1073204.1073308
  - Jimenez, J., et al. (2015). *Separable subsurface scattering*. Computer Graphics Forum, 34(6), 188–197. https://doi.org/10.1111/cgf.12529
  - Walter, B., Marschner, S. R., Li, H., & Torrance, K. E. (2007). *Microfacet models for refraction through rough surfaces*. Rendering Techniques (EGSR), 195–206. https://doi.org/10.2312/EGWR/EGSR07/195-206
- **스킨 변형 · 근골격 모델링 · 관절 좌표계**
  - Kavan, L., Collins, S., Žára, J., & O'Sullivan, C. (2008). *Geometric Skinning with Approximate Dual Quaternion Blending*. ACM Transactions on Graphics, 27(4).
  - Delp, S. L., et al. (2007). *OpenSim: Open-source software to create and analyze dynamic simulations of movement*. IEEE Transactions on Biomedical Engineering, 54(11), 1940–1950.
  - Rajagopal, A., et al. (2016). *Full-body musculoskeletal model for muscle-driven simulation of human gait*. IEEE Transactions on Biomedical Engineering, 63(10), 2068–2079.
  - Scheepers, F., Parent, R. E., Carlson, W. E., & May, S. F. (1997). *Anatomy-Based Modeling of the Human Musculature*. SIGGRAPH '97.
  - Zajac, F. E. (1989). *Muscle and tendon: properties, models, scaling, and application to biomechanics and motor control*. Critical Reviews in Biomedical Engineering, 17(4), 359–411.
  - Azizi, E., Brainerd, E. L., & Roberts, T. J. (2008). *Variable gearing in pennate muscles*. PNAS, 105(5), 1745–1750.
  - Wu, G., et al. (2002, 2005). *ISB recommendation on definitions of joint coordinate system of various joints for the reporting of human joint motion (Part I & II)*. Journal of Biomechanics.
  - AAOS (*Joint Motion: Method of Measuring and Recording*) · JOA / JARM (*Joint Range of Motion Indication and Measurement Methods*).
- **해부학 표준 용어**
  - FIPAT *Terminologia Anatomica* 2nd ed. (`TA2`, 2019)
  - 대한해부학회 『해부학용어』 제6판 (2014)
  - 日本解剖学会 『解剖学用語』 改訂13版 (2007)
  - 全国科学技术名词审定委员会 《人体解剖学名词》 第2版 (2014)
  - Sociedad Anatómica Española (SAE), *Terminología anatómica internacional* (2001)

> 참고: 본 프로젝트의 근복 팽창·이완 및 `%ΔL` 히트맵은 교육용 해석적 근사 모델이며, 의료 진단이나 유한요소(FEM) 임상 시뮬레이션 용도가 아닙니다. PBR 근섬유 노멀맵 또한 실측 근섬유 데이터가 아닌 교육용 일러스트 표현입니다.

---

## 라이선스 및 에셋 출처

- **소스 코드 (`src/`, `scripts/`, `colab/`):** [Apache License 2.0](LICENSE)
- **3D 해부학 모델 (`public/models/`, `docs/models/`):** **CC BY-SA 4.0** (Z-Anatomy) / **CC BY-SA 2.1 JP** (DBCLS BodyParts3D) — 상세 고지: [`public/models/NOTICE.txt`](public/models/NOTICE.txt)
- **3D 포즈·마네킹 (`public/poses/`):** **CC0 1.0 Public Domain** (Mesh2Motion, Quaternius) — [`public/poses/LICENSE_CC0.txt`](public/poses/LICENSE_CC0.txt)
- **내장 모션 데이터 (`src/data/colabMotionsData.ts`):** FitnessScape 운동 시연 영상(Wikimedia Commons, **CC BY 3.0**) 기반 NVIDIA `NVlabs/GEM-X`(Apache-2.0 / NVIDIA Open Model License) 추출 및 `CyclicMotion74VAE` 학습 결과
- 전체 서드파티 라이선스 내역은 [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md)에서 확인할 수 있습니다.
