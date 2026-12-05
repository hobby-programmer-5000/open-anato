# OpenAnato 생체 조직 광학 및 실시간 WebGL 2.0 하이퍼리얼리즘 설계 연구

본 문서는 OpenAnato의 4대 스튜디오 모드(`pbr-muscles`, `full-dissection`, `articulation`, `pose-studio`)를 기존의 단순 물리 기반 단색 렌더링에서 실제 해부학 표본 스튜디오 및 인물 아틀리에 사진 수준의 하이퍼리얼리즘(Photorealism)으로 고도화하기 위한 생체 광학(Biomedical Optics) 및 실시간 컴퓨터 그래픽스 연구 결과를 정리한다.

---

## 1. 기존 렌더링 파이프라인의 비실사(CG·플라스틱감) 근본 원인 진단

OpenAnato의 기존 뷰포트 코드와 GLB 바이너리 에셋을 정밀 대조한 결과, 시각적 플라스틱감을 유발하는 4가지 물리적·구조적 원인이 확인되었다.

1. **영화용 톤매퍼로 인한 고채도 혈색소 색상 왜곡:** 레거시 파이프라인은 `ACESFilmicToneMapping`과 노출값 `1.12`를 기본 적용하여 고휘도 영역에서 고채도 적색 파장(`600–650 nm`)의 색상각을 주황·살구색으로 회전시켰으며, 현재는 실사 모드 기본값으로 `THREE.NeutralToneMapping`을 적용하고 레거시 비교 토글에서만 `ACESFilmicToneMapping`(`1.12`)으로 폴백한다 ([AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L376-L382), [AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L588-L597)).
2. **826개 해부 메쉬(`body.glb`)의 무텍스처 단색 한계:** 전신 해부(`full-dissection`)와 64-본 관절 조종(`articulation`)이 공유하는 `models/body.glb`는 내장 텍스처가 없어 기존에는 `clonedMats`에서 단색(`cloned.color.set`)으로만 초기화되었으나, 현재는 전 메쉬에 `attachTissueAttributes`와 다층 조직 광학 셰이더(`patchStaticTissueMaterial`, `patchMuscleMaterialWithBiomechanicalDQS`)를 결합한다 ([AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L1846-L1909), [rigSkinning.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/rig/rigSkinning.ts#L749-L799)).
3. **자체 그림자·접지 차폐·스튜디오 광원 부재:** 기존에는 그림자 맵이 비활성화되고 바닥이 무광택 단색 원판으로만 구성되어 인체가 허공에 떠 보였으나, 현재는 절차적 소프트박스 HDRI(`buildStudioEnvironmentPMREM`), `2048×2048` `PCFSoftShadowMap`, 그리고 실시간 `ShadowMaterial` 바닥 섀도 캐처(`populatePhotorealStudioFloor`)를 구동한다 ([AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L387-L421), [AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L582-L586), [AnatomicalStudioEnvironment.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalStudioEnvironment.ts#L127-L333)).
4. **다층 피부 피하산란(SSS) 재질 부재:** 포즈·크로키 스튜디오(`pose-studio`)는 기존 `plaster`, `wood`, `cel`, `wire` 외에 다층 표피·진피 혈색소 산란과 미세 모공 반사를 구현한 실사 피부(`skin`) 재질을 기본값으로 제공한다 ([AnatomyViewportEngine.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomyViewportEngine.ts#L1219-L1268)).

---

## 2. 생체 조직별 광학 상수 및 다층 BSDF/BSSRDF 물리 모델

실제 생체 조직의 시각적 질감은 굴절률 불일치에 의한 표면 프레넬 반사($F_0$), 다발 구조에 의한 미세면 거칠기(Walter et al., 2007), 그리고 강한 전방 산란 이방성($g \approx 0.85\text{--}0.93$)과 발색단 흡수($\mu_a$)가 결합된 피하산란(Bashkatov et al., 2011; Jacques, 2013)에 의해 결정된다. 광섬유 클래딩 계측(Bolin et al., 1989)과 광간섭단층촬영(OCT) 실측(Tearney et al., 1995)에서 보고된 포유류 및 인체 연조직의 굴절률은 $n \approx 1.38\text{--}1.41$ 범위에 위치하며, 공기($n = 1.0$) 계면에서의 수직 입사 프레넬 반사율은 다음 식을 따른다.

$$F_0 = \left(\frac{n - 1}{n + 1}\right)^2 \approx 0.0255\text{--}0.0289$$

| 생체 조직 분류 | 굴절률 ($n$) 및 $F_0$ | 산란·흡수 특성 ($\mu_s'$, $\mu_a$, $g$) | 실시간 셰이더 구현 전략 | 주요 문헌 근거 |
| --- | --- | --- | --- | --- |
| **골격근 + 습윤 근외막 (`muscle`)** | 근육 $n \approx 1.395$ ($F_0 = 0.0272$), 장액막 $n \approx 1.35$ | $540\text{--}580\,\text{nm}$ 미오글로빈·헤모글로빈 강흡수, 적색($630\,\text{nm}$) 심부 산란, $g \approx 0.90$ | 거친 근원섬유 기저 로브($\alpha \approx 0.44$) + 습윤 근외막 클리어코트 로브($\alpha \approx 0.13$) + 혈색소 랩 피하산란 + 근섬유 축 방향 미세 줄무늬 | (Bashkatov et al., 2011; Bolin et al., 1989; Jacques, 2013) |
| **힘줄 · 건막 (`tendon`)** | 제1형 콜라겐 $n \approx 1.43$ ($F_0 = 0.0313$) | 혈색소 흡수 극소, 고밀도 정렬 콜라겐 섬유에 의한 높은 산란 $\mu_s'$ 및 진주광택 | 근복($u \in [0.15, 0.85]$)에서 기시·정지($u \to 0, 1$)로 이어지는 깃털형 근건이행부(MTJ) 알베도·거칠기 연속 전이 | (Jacques, 2013; Scheepers et al., 1997) |
| **피질골 · 해면골 (`bone`)** | 수산화인회석·콜라겐 기질 $n \approx 1.55$ ($F_0 = 0.0465$) | 전 조직 중 최고 수준의 환산 산란 계수 $\mu_s'$, 골단부 적색/황색 골수 온기 투과 | 골간(diaphysis) 치밀 피질골 세로 하버스관 미세결($\alpha \approx 0.36$)과 골단(epiphysis) 다공성 해면골($\alpha \approx 0.60$) 및 상아색 랩 산란 결합 | (Jacques, 2013; Walter et al., 2007) |
| **유리 관절연골 (`cartilage`)** | 제2형 콜라겐·프로테오글리칸 $n \approx 1.40$ ($F_0 = 0.0278$) | 활액 윤활 초저거칠기 표면 및 유백색-청백색 반투명 산란 | 초저거칠기($\alpha \approx 0.14$) + 습윤 활액 클리어코트 + 청백색 심부 랩 투과 | (Jacques, 2013; Tearney et al., 1995) |
| **인체 다층 피부 (`skin`)** | 각질·표피 $n \approx 1.38\text{--}1.41$ ($F_0 \approx 0.028$) | 표피 멜라닌 흡수 + 진피 헤모글로빈 적색 광폭 확산($\sigma_R > \sigma_G > \sigma_B$) | 다층 확산 근사 기반 3채널 RGB 사전적분/랩 SSS + 피지막 이중 스페큘러 + 3D 세포 미세 모공 노멀 | (Donner & Jensen, 2005; Donner & Jensen, 2006; Jimenez et al., 2010; Jimenez et al., 2015; Penner & Borshukov, 2018) |

---

## 3. 생체역학 변형과 조직 광학의 실시간 결합

OpenAnato의 관절 조종 엔진은 64-본 이중 사원수 스키닝(Kavan et al., 2008), 국제생체역학회(ISB) 표준 관절 좌표계(Wu et al., 2002; Wu et al., 2005), OpenSim 방식의 뼈 감싸기 타원체·캡슐 제약(Delp et al., 2007; Rajagopal et al., 2016), 그리고 등체적 근복 팽창·우상근 기어비 모델(Azizi et al., 2008; Blemker & Delp, 2005; Scheepers et al., 1997)을 단일 정점·프래그먼트 셰이더에서 통합 구동한다 ([AnatomicalMuscleShader.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalMuscleShader.ts#L151-L387)).

실사 구현에서는 이 생체역학적 변형 상태를 프래그먼트 광학 계층으로 직접 전달한다.

- **등체적 수축·신장 연동 미세 주름 및 관류 변화:** 근육이 단축 수축(`uMuscleBulge > 0`)할 때 근다발 횡단 장력 미세결이 깊어지고 산소화 혈류 온기가 소폭 증가하며, 신장(`uMuscleBulge < 0`)할 때는 근외막 콜라겐 막이 팽팽해지며 정반사 선명도가 높아진다.
- **UV 독립 3차원 조직 좌표계(`aTissueCoord`):** `body.glb`의 826개 메쉬 전체에 기시→정지 축 위치 $u \in [0, 1]$, 근복 엔벨로프, 표층 노출도, 해부 구조 고유 시드를 정점 속성으로 부여하여 UV 이음새 없이 근건이행부(MTJ) 콜라겐 섬유 깍지 끼임(interdigitation)과 근섬유 이방성 줄무늬를 생성한다 ([AnatomicalTissueShader.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalTissueShader.ts#L57-L123)).
- **단일 패스 깊이 복원 GTAO 및 혈색소 다중 반사 차폐:** Three.js `r176`의 기본 `GTAOPass`는 외부 깊이 텍스처 주입 시 내부 `normalRenderTarget` 미초기화 오류를 일으키며([GTAOPass.js](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/node_modules/three/examples/jsm/postprocessing/GTAOPass.js#L304-L343)), `MeshNormalMaterial` 오버라이드 패스가 커스텀 DQS 정점 변형 및 단면 절단(`clippingPlanes`)과 어긋나는 한계가 있다. 이를 해결하기 위해 4배 멀티샘플링(`samples: 4`, `stencilBuffer: false`) 렌더타겟의 단일 패스 깊이 버퍼로부터 화면 공간 법선을 직접 복원(`NORMAL_VECTOR_TYPE: 0`, [GTAOShader.js](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/node_modules/three/examples/jsm/shaders/GTAOShader.js#L116-L146))하고, 근육 고랑 사이에서 검은 그을음 대신 심홍색 간접 산란광이 남도록 알베도 기반 다중 반사 차폐와 **Khronos PBR Neutral (`THREE.NeutralToneMapping`)** 색공간 보존 톤매핑을 결합한다 ([AnatomicalPostProcessor.ts](file:///c:/Users/ckstn/.gemini/antigravity/scratch/Research/open-anato/src/engine/AnatomicalPostProcessor.ts#L18-L222)).

---

## 참고 문헌

- Azizi, E., Brainerd, E. L., & Roberts, T. J. (2008). Variable gearing in pennate muscles. *Proceedings of the National Academy of Sciences*, *105*(5), 1745–1750. https://doi.org/10.1073/pnas.0709212105
- Bashkatov, A. N., Genina, E. A., & Tuchin, V. V. (2011). Optical properties of skin, subcutaneous, and muscle tissues: A review. *Journal of Innovative Optical Health Sciences*, *04*(1), 9–38. https://doi.org/10.1142/S1793545811001319
- Blemker, S. S., & Delp, S. L. (2005). Three-dimensional representation of complex muscle architectures and geometries. *Annals of Biomedical Engineering*, *33*(5), 661–673. https://doi.org/10.1007/s10439-005-1433-7
- Bolin, F. P., Preuss, L. E., Taylor, R. C., & Ference, R. J. (1989). Refractive index of some mammalian tissues using a fiber optic cladding method. *Applied Optics*, *28*(12), 2297–2303. https://doi.org/10.1364/AO.28.002297
- Delp, S. L., Anderson, F. C., Arnold, A. S., Loan, P., Habib, A., John, C. T., Guendelman, E., & Thelen, D. G. (2007). OpenSim: Open-source software to create and analyze dynamic simulations of movement. *IEEE Transactions on Biomedical Engineering*, *54*(11), 1940–1950. https://doi.org/10.1109/TBME.2007.901024
- Donner, C., & Jensen, H. W. (2005). Light diffusion in multi-layered translucent materials. *ACM Transactions on Graphics*, *24*(3), 1032–1039. https://doi.org/10.1145/1073204.1073308
- Donner, C., & Jensen, H. W. (2006). A spectral BSSRDF for shading human skin. *Rendering Techniques*, 409–417. https://doi.org/10.2312/EGWR/EGSR06/409-417
- Jacques, S. L. (2013). Optical properties of biological tissues: A review. *Physics in Medicine and Biology*, *58*(11), R37–R61. https://doi.org/10.1088/0031-9155/58/11/R37
- Jimenez, J., Whelan, D., Sundstedt, V., & Gutierrez, D. (2010). Real-time realistic skin translucency. *IEEE Computer Graphics and Applications*, *30*(4), 32–41. https://doi.org/10.1109/MCG.2010.39
- Jimenez, J., Zsolnai, K., Jarabo, A., Freude, C., Auzinger, T., Wu, X.-C., von der Pahlen, J., Wimmer, M., & Gutierrez, D. (2015). Separable subsurface scattering. *Computer Graphics Forum*, *34*(6), 188–197. https://doi.org/10.1111/cgf.12529
- Kavan, L., Collins, S., Žára, J., & O'Sullivan, C. (2008). Geometric skinning with approximate dual quaternion blending. *ACM Transactions on Graphics*, *27*(4), 1–23. https://doi.org/10.1145/1409625.1409627
- Penner, E., & Borshukov, G. (2018). Pre-integrated skin shading. *GPU Pro 360 Guide to Rendering*, 41–55. https://doi.org/10.1201/9781351261524-5
- Rajagopal, A., Dembia, C. L., DeMers, M. S., Delp, D. D., Hicks, J. L., & Delp, S. L. (2016). Full-body musculoskeletal model for muscle-driven simulation of human gait. *IEEE Transactions on Biomedical Engineering*, *63*(10), 2068–2079. https://doi.org/10.1109/TBME.2016.2586891
- Scheepers, F., Parent, R. E., Carlson, W. E., & May, S. F. (1997). Anatomy-based modeling of the human musculature. *Proceedings of the 24th Annual Conference on Computer Graphics and Interactive Techniques*, 163–172. https://doi.org/10.1145/258734.258827
- Tearney, G. J., Brezinski, M. E., Southern, J. F., Bouma, B. E., Hee, M. R., & Fujimoto, J. G. (1995). Determination of the refractive index of highly scattering human tissue by optical coherence tomography. *Optics Letters*, *20*(21), 2258–2260. https://doi.org/10.1364/OL.20.002258
- Walter, B., Marschner, S. R., Li, H., & Torrance, K. E. (2007). Microfacet models for refraction through rough surfaces. *Rendering Techniques*, 195–206. https://doi.org/10.2312/EGWR/EGSR07/195-206
- Wu, G., Siegler, S., Allard, P., Kirtley, C., Leardini, A., Rosenbaum, D., Whittle, M., D'Lima, D. D., Cristofolini, L., Witte, H., Schmid, O., & Stokes, I. (2002). ISB recommendation on definitions of joint coordinate system of various joints for the reporting of human joint motion—Part I: Ankle, hip, and spine. *Journal of Biomechanics*, *35*(4), 543–548. https://doi.org/10.1016/S0021-9290(01)00222-6
- Wu, G., van der Helm, F. C. T., Veeger, H. E. J. D., Makhsous, M., Van Roy, P., Anglin, C., Nagels, J., Karduna, A. R., McQuade, K., Wang, X., Werner, F. W., & Buchholz, B. (2005). ISB recommendation on definitions of joint coordinate system of various joints for the reporting of human joint motion—Part II: Shoulder, elbow, wrist and hand. *Journal of Biomechanics*, *38*(5), 981–992. https://doi.org/10.1016/j.jbiomech.2004.05.042
