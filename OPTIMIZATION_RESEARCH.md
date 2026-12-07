# OpenAnato WebGL 2.0 렌더링 최적화 및 크로키 시각 인체공학 설계 연구

OpenAnato는 단일 페이지에서 826개 해부 메쉬(`body.glb`), 4x MSAA 깊이 복원 GTAO 후처리, 2048×2048 소프트 섀도 맵, 그리고 241종 포즈 크로키 스튜디오를 동시에 구동한다. 실사 광학(Phase 7) 도입 이후 실렌더링 품질은 확보되었으나, 정적 학습 상태의 GPU 점유율과 크로키 모드의 장시간 시지각 피로 측면에서 구조적 개선 과제가 확인되었다. 본 문서는 소스 코드 프로파일링과 1차 그래픽스·시각 인체공학 문헌을 대조해 최적화와 크로키 색채 개편의 정량 기준을 도출한다.

---

## 1. WebGL 2.0 · Three.js 런타임 병목 진단 및 최적화 전략

현재 뷰포트 엔진([AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L2820-L2995))과 후처리 파이프라인([AnatomicalPostProcessor.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalPostProcessor.ts#L148-L385))을 감사한 결과, 5가지 연산 낭비가 확인되었다.

| 병목 지점 | 기존 동작 (Phase 7) | 최적화 설계 (Phase 8) | 이론·정량 근거 |
| --- | --- | --- | --- |
| **정지 화면 상시 60fps 루프** | 조작이 없어도 매 프레임 4패스 후처리와 826개 메쉬 재렌더링 실행 | 상태 변경·카메라 감쇠·재생 중에만 렌더링하는 수요 기반 렌더링(`needsRender`) 및 비활성 탭(`document.hidden`) 자동 일시 정지 | 정적 해부 판독·크로키 대기 구간의 유휴 GPU 드로우콜을 초당 약 99,000회에서 0회로 절감 |
| **매 프레임 그림자 맵 재생성** | `shadowMap.autoUpdate = true` 기본값으로 카메라 회전 중에도 매 프레임 2048×2048 PCF 그림자 맵 826메쉬 재계산 | `shadowMap.autoUpdate = false` 전환 및 포즈·조명·단면·가시성 변경 시에만 `needsUpdate = true` 갱신 | Percentage Closer Filtering 그림자 맵은 광원·지오메트리 변화 시에만 무효화 가능(Reeves et al., 1987) |
| **고해상도 MSAA · GTAO 픽셀 과부하** | `dpr <= 2`, GTAO·포아송 디노이즈 `0.75×` 해상도 + 12샘플, 흑백 명도 학습에 CSS `filter` 중복 합성 | 총 픽셀 예산(`<= 2.4M px`) 동적 DPR 상한, 양방향 깊이 보존 업샘플링 `0.60×` + 10샘플 전환, 합성 셰이더 내 Rec.709 흑백 통합 | 공간·범위 다운샘플링 양방향 필터는 경계 보존을 유지하며 후처리 연산량을 약 47% 절감(Paris & Durand, 2009) |
| **근육 프래그먼트 3D 노이즈 중복** | `muscle-proced` 프래그먼트 1개당 3옥타브 `oaFbm3` 3회 + `oaNoise3` 2회(총 11회 3D 노이즈 · 88회 해시 조회) | 2옥타브 `oaFbm2` 1회 + `oaNoise3` 2회(총 4회 · 32회 해시 조회)로 통합해 `color_fragment` 근다발 필드를 화면 공간 범프(`dFdx`/`dFdy`)에 재사용 | 비매개변수 화면 공간 범프 매핑은 단일 높이장 미분으로 충분하며 ALU 약 64% 절감 및 모아레 억제(Mikkelsen, 2010) |
| **포인터 이동 시 매 프레임 배열 할당** | `raycastInteractive` 호출마다 826개 메쉬 순회·신규 배열 생성 | 가시성 갱신(`applyVisualState`) 시점에만 피킹 캐시 배열 재구축, 포즈 관절 버퍼 재사용 | 가비지 컬렉션(GC) 스파이크 제거 및 호버 반응 지연 최소화 |

---

## 2. 크로키 스튜디오(`pose-studio`) 눈 피로 원인 분석 및 시각 인체공학 설계

장시간 디지털 화면을 응시하는 작업자의 절반 이상이 눈부심, 조절 피로, 안구 건조를 동반하는 디지털 눈 피로(Digital Eye Strain)를 겪는다(Blehm et al., 2005; Sheppard & Wolffsohn, 2018). 기존 크로키 스튜디오 코드를 광학·인체공학 기준으로 대조한 결과, 눈 피로를 유발하는 4가지 직접 원인이 도출되었다.

1. **암흑 배경(`#080b11`) 대비 과노출 선형 알베도:** 기존 셰이더([AnatomicalTissueShader.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalTissueShader.ts#L525-L645))는 Three.js의 선형(Linear) 색공간 내부에 `skin` `vec3(0.74, 0.52, 0.41)`(sRGB `#debdaa`)과 `plaster` `vec3(0.90, 0.88, 0.84)`(sRGB `#f3f1ed`)를 직접 기입했고, 키 라이트 강도가 최대 `3.10`까지 올라가 어두운 배경 위에서 마네킹이 형광등처럼 발광했다. 어두운 배경 위의 고휘도 대상은 동공 확장을 유도해 광학 수차와 난시성 번짐(halation)을 키우며 시인성과 시각 편안함을 저하시킨다(Dobres et al., 2017; Piepenbrock et al., 2013; Piepenbrock et al., 2014a; Piepenbrock et al., 2014b).
2. **동시 대비(Simultaneous Contrast)에 의한 명도 왜곡:** 채도가 있거나 극단적으로 어두운 배경은 인체 명암의 중간톤(halftone)을 실제보다 밝게 착시시켜 크로키 명도 판단을 방해한다. 무채색 중명도 배경(Munsell N4.5–N5, 반사율 약 18%)은 색 오염과 동시 대비 편향을 최소화해 정확한 명도·색온도 지각을 돕는다(Ekroll & Faul, 2012; Ekroll & Faul, 2013).
3. **고채도 네온 UI 및 기본 골격 레이저선 과다:** 크로키 모드에서 보라(`#8b5cf6`), 형광 로즈(`#f43f5e` 글로우 슬라이더), 에메랄드 점멸(`animate-pulse`), 그리고 기본 활성화된 4색 원색 골격선(`#38bdf8`, `#f43f5e`, `#fbbf24`, `#10b981`, 불투명도 `0.95`)과 순백(`#ffffff`) 관절 구체가 인체 전면에서 시각적 경쟁을 일으켰다.
4. **과격한 CSS 명도 필터:** 기존 `흑백 명도` 토글은 `filter: grayscale(1) contrast(1.14)`를 적용해 하이라이트를 클리핑하고 그림자를 과도하게 검게 뭉갰다.

### 크로키 시각 인체공학 개선 사양

| 항목 | 개선 전 | 개선 후 (Phase 8 아틀리에 사양) | 시각 인체공학 효과 |
| --- | --- | --- | --- |
| **기본 스튜디오 배경** | 청흑색 그라데이션(`#080b11`–`#1a2130`) 단일 고정 | **중성 회색 N5 (`#50545a`–`#30343a`)** 기본 + **따뜻한 미색지(`#d5cfc4`)** · **차콜 매트(`#2b2e33`)** 3종 배경 전환 | 피사체-배경 휘도비 `~2.2:1–3.5:1` 유지, 난시 번짐 및 동시 대비 착시 억제 |
| **선형 재질 알베도 (`skin`/`plaster`/`wood`)** | `skin` 선형 `0.74`, `plaster` 선형 `0.90`, 키 광원 최대 `3.10` | `skin` 선형 `0.41–0.47`, `plaster` 선형 `0.46–0.54`, `wood` `0.22–0.38`, 키 광원 `1.15–2.25` | 하이라이트 클리핑 제거, 5단계 명암(명부·중간톤·코어 섀도·반사광) 선명도 확보 |
| **골격 축(`showPoseSkeleton`)** | 기본 `ON`, 고채도 네온 4색(`0.95`) + 순백 구체 | 기본 `OFF`(필요 시 토글), 저채도 연필 톤(`0.68`) + 소형 상아색 관절점 | 크로키 시작 시 순수 인체 실루엣 집중 및 색 피로 제거 |
| **크로키 UI 크롬 & 흑백 명도** | 네온 보라·형광 로즈 글로우 + CSS `contrast(1.14)` | 저채도 웜스톤·슬레이트 크롬, 무발광 매트 슬라이더, 셰이더 내 무클리핑 Rec.709 명도 변환 | 주변부 시각 자극 최소화 및 추가 컴포지터 패스 제거 |

---

## 3. 실사 조작 지연 해소(Phase 9) 및 모바일 반응형 GPU · UI 아키텍처

Phase 8 이후 정지 화면의 유휴 부하는 0으로 줄었으나, **`실사 광학`이 켜진 상태에서 카메라를 회전하거나 60fps 모션을 재생할 때** 프레임이 무거워지는 병목이 남아 있었다. 826개 해부 메쉬 기준으로 `4x MSAA` HalfFloat 오프스크린 FBO·깊이 버퍼 블릿(프레임당 약 96 MB 메모리 대역폭)과 10샘플 GTAO·포아송 디노이즈 패스가 **조작 중인 매 프레임**마다 강제 실행되고, 9종 조직 셰이더가 3개 방향광 전체에서 GGX 클리어코트와 초월함수 `pow()`를 반복 계산했기 때문이다.

### 3.1 점진적 인터랙티브 실사 파이프라인 및 프래그먼트 ALU 경량화

| 최적화 축 | 기존 동작 (Phase 8) | Phase 9 실사 가속 아키텍처 | 측정·정량 효과 |
| --- | --- | --- | --- |
| **점진적 실사 렌더 경로** (`scheduleAoRefinement` [AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L664-L681), `renderFrame` [AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L779-L810), `uAoIntensity` [AnatomicalPostProcessor.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalPostProcessor.ts#L244-L280)) | 회전·기즈모 드래그·모션 재생 중 매 프레임 4패스 MSAA FBO + GTAO 실행 | 조작·재생 중에는 **단일 패스 하드웨어 백버퍼 직접 렌더**로 조직 광학·HDRI·그림자를 100% 유지하고, 데스크톱에서 조작이 멈춘 `170ms` 뒤 `2x MSAA` + `0.50×` 8샘플 GTAO를 1회 정밀 보강(`uAoIntensity = 0.58`) | 회전·모션 중 오프스크린 FBO 대역폭 100% 제거, 정지 시 화면 밝기 점프 없이 접촉 차폐 보강 |
| **조직 셰이더 ALU 및 노이즈 통합** (`oaPow4`/`oaPow5` [AnatomicalTissueShader.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalTissueShader.ts#L211-L241), `muscle-proced` [AnatomicalTissueShader.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalTissueShader.ts#L249-L335)) | 3개 방향광 전체 GGX 클리어코트 + `pow()`, 뼈(`bone`) `oaFbm3`(56회 해시) · 근육(`muscle-proced`) 32회 해시 | 대수 거듭제곱(`oaPow4`/`oaPow5`) 치환, 주광(`directionalLights[0]`) 단일 GGX 클리어코트, 근육 `88 → 16`회(`-82%`) · 뼈 `56 → 16`회(`-71%`) · 힘줄 `32 → 8`회(`-75%`) 해시 통합 | 전체 9종 조직 프래그먼트의 초월함수 SFU 지연 및 3D 노이즈 대역폭 대폭 축소 |
| **연속 모션 섀도 스로틀링 & 컨텍스트 복구** (`webglcontextlost` [AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L610-L619), `markShadowDirty` [AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L683-L693)) | 60fps 모션 재생 시 매 프레임 `2048×2048` 그림자 맵 재계산, `webglcontextlost` 핸들러 미등록 | 연속 재생 중 2프레임 주기(30Hz) 소프트 섀도 갱신 + 일시정지 시 즉시 정밀 그림자/GTAO 동기화, `webglcontextlost`/`webglcontextrestored` 안전 복구 | 모션 재생 중 그림자 패스 부하 `-50%`, 모바일 탭 복귀 시 검은 화면 방지 |

### 3.2 모바일 GPU 프로파일 및 반응형 터치 스튜디오 (`390×844` 실증)

- **모바일 GPU 메모리·픽셀 예산 (`computeOptimalPixelRatio` [AnatomicalPostProcessor.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalPostProcessor.ts#L11-L34), `ensureInitialized` [AnatomicalPostProcessor.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalPostProcessor.ts#L148-L165)):** `width < 900` 또는 터치 포인터(`pointer: coarse`) 환경에서는 DPR 상한 `<= 1.5x` · 픽셀 예산 `1.05M px`로 제한하고, 오프스크린 MSAA/GTAO FBO를 지연 초기화(`ensureInitialized`)하여 모바일 VRAM 할당량을 **0 MB**로 유지한다. 그림자 맵 역시 모바일에서 `1024×1024` `PCFShadowMap`으로 자동 전환한다.
- **모바일 반응형 드로어 · 2단 헤더 · 세로 카메라 보정:** `1024px` 미만 화면에서는 좌·우 사이드바를 기본 접힘 슬라이드 드로어(`mobileLeftCls` [App.tsx](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/App.tsx#L1670-L1678))로 전환하고, `TopHeaderBar` 2단 컴팩트 헤더([ViewportControls.tsx](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/components/ViewportControls.tsx#L74-L168))와 터치 `touch-action: none`을 적용했다. 세로 화면(`aspect < 0.78`)에서는 `portraitScale`로 카메라 거리를 자동 보정([AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L464-L470))해 전신 인체와 넓은 크로키 포즈가 잘리지 않도록 설계했으며, `390×844` 모바일 브라우저 E2E에서 헤더 높이 `77.75px`, 가로 넘침 `0px`, 콘솔·WebGL 오류 `0건`을 확인했다.

---

## 참고 문헌

- Blehm, C., Vishnu, S., Khattak, A., Mitra, S., & Yee, R. W. (2005). Computer vision syndrome: A review. *Survey of Ophthalmology*, *50*(3), 253–262. https://doi.org/10.1016/j.survophthal.2005.02.008
- Dobres, J., Chahine, N., & Reimer, B. (2017). Effects of ambient illumination, contrast polarity, and letter size on text legibility under glance-like reading. *Applied Ergonomics*, *60*, 68–73. https://doi.org/10.1016/j.apergo.2016.11.001
- Ekroll, V., & Faul, F. (2012). Basic characteristics of simultaneous color contrast revisited. *Psychological Science*, *23*(10), 1246–1255. https://doi.org/10.1177/0956797612443369
- Ekroll, V., & Faul, F. (2013). Transparency perception: The key to understanding simultaneous color contrast. *Journal of the Optical Society of America A*, *30*(3), 342–352. https://doi.org/10.1364/JOSAA.30.000342
- Mikkelsen, M. S. (2010). Bump mapping unparametrized surfaces on the GPU. *Journal of Graphics, GPU, and Game Tools*, *15*(1), 49–61. https://doi.org/10.1080/2151237X.2010.10390651
- Paris, S., & Durand, F. (2009). A fast approximation of the bilateral filter using a signal processing approach. *International Journal of Computer Vision*, *81*(1), 24–52. https://doi.org/10.1007/s11263-007-0110-8
- Piepenbrock, C., Mayr, S., Mund, I., & Buchner, A. (2013). Positive display polarity is advantageous for both younger and older adults. *Ergonomics*, *56*(7), 1116–1124. https://doi.org/10.1080/00140139.2013.790485
- Piepenbrock, C., Mayr, S., & Buchner, A. (2014a). Positive display polarity is particularly advantageous for small character sizes: Implications for display design. *Human Factors*, *56*(5), 942–951. https://doi.org/10.1177/0018720813515509
- Piepenbrock, C., Mayr, S., & Buchner, A. (2014b). Smaller pupil size and better proofreading performance with positive than with negative polarity displays. *Ergonomics*, *57*(11), 1670–1677. https://doi.org/10.1080/00140139.2014.948496
- Reeves, W. T., Salesin, D. H., & Cook, R. L. (1987). Rendering antialiased shadows with depth maps. *ACM SIGGRAPH Computer Graphics*, *21*(4), 283–291. https://doi.org/10.1145/37401.37435
- Sheppard, A. L., & Wolffsohn, J. S. (2018). Digital eye strain: Prevalence, measurement and amelioration. *BMJ Open Ophthalmology*, *3*(1), e000146. https://doi.org/10.1136/bmjophth-2018-000146
