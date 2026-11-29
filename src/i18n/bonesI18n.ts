import { AnatomyStructureInfo } from '../types/anatomy';
import { Lang } from './types';
import { LocalizedPlateFields, MUSCLES_I18N_UPPER, StructureTranslationsMap } from './musclesI18nUpper';
import { MUSCLES_I18N_LOWER_AND_DEEP } from './musclesI18nLower';
import { UI_STRINGS } from './uiStrings';

/**
 * Medically verified 5-language plates for the 25 major human bones in bonesDb.ts
 * (EN: TA2, JA: 日本解剖学会 改訂13版, ZH: 人体解剖学名词 第2版, ES: FIPAT TA / SAE)
 */
const BONES_I18N: StructureTranslationsMap = {
  'frontal-bone': {
    en: {
      name: 'Frontal bone',
      origin: 'Forms the forehead and orbital roof of the anterior cranium',
      insertion: 'Articulates with parietals (coronal suture), nasal, zygomatic & sphenoid bones',
      actions: ['Protects frontal lobes of brain', 'Defines anterior forehead plane & temporal line border'],
      landmarks: ['Frontal eminence', 'Superciliary arch', 'Glabella', 'Temporal line'],
      visualNote: 'The temporal line marks the sharp corner between the front and side planes of the head in figure drawing.',
    },
    ja: {
      name: '前頭骨',
      origin: '頭蓋前面の額および眼窩上壁を形成',
      insertion: '頭頂骨（冠状縫合）・鼻骨・頬骨・蝶形骨と連結',
      actions: ['大脳前頭葉の保護', '眉弓と側頭線による頭部の面構成基準'],
      landmarks: ['前頭結節', '眉弓', '眉間', '側頭線'],
      visualNote: '側頭線は顔の前面と側面が折れ曲がるデッサン上の重要境界線です。',
    },
    zh: {
      name: '额骨',
      origin: '构成颅前部额面及眶上壁',
      insertion: '与顶骨（冠状缝）、鼻骨、颧骨及蝶骨相连',
      actions: ['保护大脑额叶', '提供眉弓与颞线的头骨块面转折基准'],
      landmarks: ['额结节', '眉弓', '眉间', '颞线'],
      visualNote: '颞线是绘画中区分头颅正面与侧面转折的关键骨性界线。',
    },
    es: {
      name: 'Hueso frontal',
      origin: 'Forma la frente y el techo de las órbitas',
      insertion: 'Se articula con parietales (sutura coronal), nasales, cigomáticos y esfenoides',
      actions: ['Protege los lóbulos frontales', 'Define la línea temporal que separa plano frontal y lateral'],
      landmarks: ['Eminencia frontal', 'Arco superciliar', 'Glabela', 'Línea temporal'],
      visualNote: 'La línea temporal marca el cambio de plano entre frente y sien al dibujar la cabeza.',
    },
  },
  'parietal-bone': {
    en: {
      name: 'Parietal bone',
      origin: 'Paired bones forming the roof and upper lateral walls of the cranium',
      insertion: 'Joins via sagittal, coronal, lambdoid & squamous sutures',
      actions: ['Protects parietal lobes', 'Determines maximum cranial width at parietal eminence'],
      landmarks: ['Parietal eminence', 'Superior & inferior temporal lines'],
      visualNote: 'The parietal eminence marks the widest horizontal dimension of the skull.',
    },
    ja: {
      name: '頭頂骨',
      origin: '脳頭蓋の上壁と側壁上部を形成（左右1対）',
      insertion: '矢状縫合・冠状縫合・ラムダ縫合で隣接骨と結合',
      actions: ['大脳頭頂葉の保護', '頭頂結節で頭蓋最大幅を決定'],
      landmarks: ['頭頂結節', '上・下側頭線'],
      visualNote: '頭頂結節は頭蓋で最も横幅が広いランドマークです。',
    },
    zh: {
      name: '顶骨',
      origin: '成对构成颅顶及颅侧壁上部',
      insertion: '经矢状缝、冠状缝及人字缝与邻骨相连',
      actions: ['保护顶叶脑组织', '顶结节处决定头颅最宽处'],
      landmarks: ['顶结节', '上、下颞线'],
      visualNote: '顶结节为头颅左右最宽的骨性标志点。',
    },
    es: {
      name: 'Hueso parietal',
      origin: 'Hueso par que forma bóveda y paredes superolaterales del cráneo',
      insertion: 'Suturas sagital, coronal y lambdoidea',
      actions: ['Protección cerebral', 'Define la anchura máxima craneal'],
      landmarks: ['Eminencia parietal', 'Líneas temporales'],
      visualNote: 'La eminencia parietal marca el punto más ancho de la cabeza.',
    },
  },
  'occipital-bone': {
    en: {
      name: 'Occipital bone',
      origin: 'Posterior and inferior cranium surrounding foramen magnum',
      insertion: 'Articulates with Atlas (C1) at atlanto-occipital joint (nodding)',
      actions: ['Protects cerebellum & occipital lobes', 'Superior attachment for trapezius, SCM & splenius'],
      landmarks: ['External occipital protuberance (EOP)', 'Superior nuchal line', 'Occipital condyles'],
      visualNote: 'The palpable EOP at the back of the skull marks where the posterior neck begins.',
    },
    ja: {
      name: '後頭骨',
      origin: '頭蓋の後面・底部（大後頭孔を含む）',
      insertion: '環椎（C1）と環椎後頭関節を形成',
      actions: ['小脳・後頭葉の保護', '僧帽筋・胸鎖乳突筋・板状筋の付着部'],
      landmarks: ['外後頭隆起', '上項線', '後頭顆'],
      visualNote: '後頭部下端の突出（外後頭隆起）がうなじの開始点となります。',
    },
    zh: {
      name: '枕骨',
      origin: '构成颅后部及颅底后部（含枕骨大孔）',
      insertion: '与寰椎（C1）构成寰枕关节（点头运动）',
      actions: ['保护小脑与枕叶', '斜方肌、胸锁乳突肌等颈肌上部附着点'],
      landmarks: ['枕外隆凸', '上项线', '枕髁'],
      visualNote: '后脑勺下方的枕外隆凸是颈项起始的重要体表标志。',
    },
    es: {
      name: 'Hueso occipital',
      origin: 'Porción posterior e inferior del cráneo',
      insertion: 'Se articula con el atlas (C1) en la articulación atlantooccipital',
      actions: ['Protege cerebelo y lóbulos occipitales', 'Inserción de trapecio y esternocleidomastoideo'],
      landmarks: ['Protuberancia occipital externa', 'Línea nucal superior', 'Cóndilos occipitales'],
      visualNote: 'La protuberancia occipital externa marca el inicio posterior del cuello.',
    },
  },
  'temporal-bone': {
    en: {
      name: 'Temporal bone',
      origin: 'Inferolateral cranium housing ear structures',
      insertion: 'Forms temporomandibular joint (TMJ) with mandible & zygomatic arch',
      actions: ['Protects auditory/vestibular organs', 'Mastoid attachment for SCM', 'TMJ socket'],
      landmarks: ['Mastoid process', 'Zygomatic process', 'External acoustic meatus', 'Mandibular fossa'],
      visualNote: 'The mastoid process just behind the earlobe anchors the diagonal band of the sternocleidomastoid.',
    },
    ja: {
      name: '側頭骨',
      origin: '耳周囲の頭蓋側壁・底部',
      insertion: '下顎骨と顎関節（TMJ）を形成、頬骨と頬骨弓を構成',
      actions: ['聴覚・平衡器の保護', '乳様突起への胸鎖乳突筋付着', '顎関節窩の提供'],
      landmarks: ['乳様突起', '頬骨突起', '外耳道', '下顎窩'],
      visualNote: '耳介直後の乳様突起から胸鎖乳突筋が鎖骨へ斜走します。',
    },
    zh: {
      name: '颞骨',
      origin: '位于耳周颅侧壁及颅底',
      insertion: '与下颌骨构成颞下颌关节（TMJ），与颧骨构成颧弓',
      actions: ['保护听觉平衡器官', '乳突供胸锁乳突肌附着', '构成下颌窝'],
      landmarks: ['乳突', '颧突', '外耳道', '下颌窝'],
      visualNote: '耳后乳突是胸锁乳突肌斜向锁骨走行的起点地标。',
    },
    es: {
      name: 'Hueso temporal',
      origin: 'Región inferolateral del cráneo',
      insertion: 'Forma la articulación temporomandibular (ATM) y el arco cigomático',
      actions: ['Protege el oído interno', 'Inserción del ECM en la mastoides'],
      landmarks: ['Proceso mastoides', 'Proceso cigomático', 'Meato acústico externo', 'Fosa mandibular'],
      visualNote: 'Detrás de la oreja se palpa el proceso mastoides donde se inserta el ECM.',
    },
  },
  'zygomatic-bone': {
    en: {
      name: 'Zygomatic bone',
      origin: 'Cheek prominence and inferolateral orbital rim',
      insertion: 'Articulates with frontal, maxilla, temporal & sphenoid bones',
      actions: ['Forms lateral cheek plane & highlight', 'Origin of masseter and zygomaticus muscles'],
      landmarks: ['Zygomatic arch', 'Frontal process'],
      visualNote: 'Key corner turning the front of the face into the side plane; masseter suspends directly beneath it.',
    },
    ja: {
      name: '頬骨',
      origin: '眼窩の外下縁と頬の突出部',
      insertion: '前頭骨・上顎骨・側頭骨（頬骨弓）と結合',
      actions: ['頬側面のハイライト面を形成', '咬筋・大小頬骨筋の起始'],
      landmarks: ['頬骨弓', '前頭突起'],
      visualNote: '顔の前面と側面を分ける最重要面で、下方に咬筋が垂れ下がります。',
    },
    zh: {
      name: '颧骨',
      origin: '构成眼眶外下缘及面颊高点',
      insertion: '与额骨、上颌骨、颞骨（颧弓）相连',
      actions: ['塑造侧面颊高光块面', '咬肌及颧大/小肌起点'],
      landmarks: ['颧弓', '额突'],
      visualNote: '区分正面脸与侧面脸的核心高点，下方垂直悬挂咬肌。',
    },
    es: {
      name: 'Hueso cigomático',
      alt: 'Malar',
      origin: 'Pómulo y borde inferolateral de la órbita',
      insertion: 'Articula con frontal, maxilar y temporal (arco cigomático)',
      actions: ['Define el plano lateral del pómulo', 'Origen del masetero y cigomáticos'],
      landmarks: ['Arco cigomático', 'Proceso frontal'],
      visualNote: 'Arista clave entre el plano frontal y lateral del rostro.',
    },
  },
  'maxilla': {
    en: {
      name: 'Maxilla',
      origin: 'Central midface, upper jaw, nasal border & orbital floor',
      insertion: 'Articulates with zygomatic, nasal & frontal bones; supports upper teeth',
      actions: ['Creates cylindrical perioral muzzle volume', 'Transmits masticatory load'],
      landmarks: ['Anterior nasal spine', 'Infraorbital foramen', 'Alveolar process'],
      visualNote: 'The mouth wraps around a curved cylinder formed by the maxillary dental arch—never a flat plane.',
    },
    ja: {
      name: '上顎骨',
      origin: '顔面中央部（上唇・鼻側・眼窩底）',
      insertion: '頬骨・鼻骨・前頭骨と連結、上歯を支持',
      actions: ['口周りの円筒形ボリュームを形成', '咀嚼圧の支持'],
      landmarks: ['前鼻棘', '眼窩下孔', '歯槽突起'],
      visualNote: '口元は平面ではなく上顎歯槽弓に沿った円柱曲面として捉えます。',
    },
    zh: {
      name: '上颌骨',
      origin: '面中部中央（上唇、鼻旁及眶底）',
      insertion: '与颧骨、鼻骨、额骨相连并承托上牙',
      actions: ['构成口周圆柱体块', '承受咀嚼咬合力'],
      landmarks: ['前鼻棘', '眶下孔', '牙槽突'],
      visualNote: '口周并非平面，而是沿上颌牙弓弧度弯曲的圆柱结构。',
    },
    es: {
      name: 'Maxilar',
      origin: 'Tercio medio facial y arcada dental superior',
      insertion: 'Articula con cigomático, nasal y frontal',
      actions: ['Forma el volumen cilíndrico perioral', 'Soporta la masticación'],
      landmarks: ['Espina nasal anterior', 'Foramen infraorbitario', 'Proceso alveolar'],
      visualNote: 'La boca envuelve la curvatura cilíndrica del arco dental maxilar.',
    },
  },
  'mandible': {
    en: {
      name: 'Mandible',
      origin: 'Sole mobile bone of the skull forming the lower jaw',
      insertion: 'Forms temporomandibular joint (hinge + gliding) with temporal bone',
      actions: ['Mastication & speech', 'Attachment for masseter, temporalis & pterygoids'],
      landmarks: ['Mental protuberance', 'Mandibular angle', 'Ramus', 'Condylar process'],
      visualNote: 'Opening the mouth combines hinge rotation with anterior translation; the mandibular angle defines the jawline corner.',
    },
    ja: {
      name: '下顎骨',
      origin: '頭蓋で唯一の可動骨（下顎）',
      insertion: '側頭骨と顎関節（蝶番＋滑走複合関節）を形成',
      actions: ['咀嚼と発音', '咬筋・側頭筋・翼突筋の停止'],
      landmarks: ['オトガイ隆起', '下顎角', '下顎枝', '関節突起'],
      visualNote: '開口時は回転に加え前方滑走が生じ、下顎角がフェイスラインの折れ点となります。',
    },
    zh: {
      name: '下颌骨',
      origin: '颅骨中唯一可活动的骨（下颌）',
      insertion: '与颞骨构成颞下颌关节（转动+滑动复合关节）',
      actions: ['咀嚼与语言运动', '咬肌、颞肌、翼肌附着处'],
      landmarks: ['颏隆凸', '下颌角', '下颌支', '髁突'],
      visualNote: '张口时先转动再前滑，下颌角是侧脸轮廓的关键转折点。',
    },
    es: {
      name: 'Mandíbula',
      origin: 'Único hueso móvil del cráneo',
      insertion: 'Articulación temporomandibular con el hueso temporal',
      actions: ['Masticación y fonación', 'Inserción de masetero y temporal'],
      landmarks: ['Protuberancia mentoniana', 'Ángulo mandibular', 'Rama', 'Cóndilo'],
      visualNote: 'Al abrir la boca combina bisagra con deslizamiento anterior.',
    },
  },
  'atlas-c1': {
    en: {
      name: 'Atlas (C1 vertebra)',
      origin: 'Topmost ring-shaped cervical vertebra supporting the skull directly',
      insertion: 'Atlanto-occipital joint ("Yes" nodding) & atlanto-axial joint ("No" rotation)',
      actions: ['Supports cranial weight', 'Accounts for ~50% of cervical flexion/extension (nodding)'],
      landmarks: ['No vertebral body (ring architecture)', 'Lateral masses'],
      visualNote: 'Lacks a vertebral body and spinous process, acting as a ring cradle for the skull.',
    },
    ja: {
      name: '環椎（第1頸椎・C1）',
      origin: '脊柱最上端で頭蓋を直接支える輪状の骨',
      insertion: '後頭骨（頷き運動）および軸椎C2（回旋運動）と関節',
      actions: ['頭部の支持', '頸部屈伸（頷き）の約50%を担当'],
      landmarks: ['椎体のない輪状構造', '外側塊'],
      visualNote: '椎体も棘突起もなく指輪状に頭蓋を受け止めます。',
    },
    zh: {
      name: '寰椎（第1颈椎 · C1）',
      origin: '脊柱最顶端直接承托颅骨的环形骨',
      insertion: '上接枕骨（寰枕关节点头），下接枢椎C2（寰枢关节转头）',
      actions: ['承托头颅重量', '承担约50%的颈部屈伸点头幅度'],
      landmarks: ['无椎体环形结构', '侧块'],
      visualNote: '无椎体与棘突，呈环状如底座般托举头骨。',
    },
    es: {
      name: 'Atlas (Vértebra C1)',
      origin: 'Primera vértebra cervical anular que sostiene el cráneo',
      insertion: 'Articulación atlantooccipital y atlantoaxial (C2)',
      actions: ['Soporte craneal', 'Aproximadamente 50% de la flexoextensión cervical'],
      landmarks: ['Anillo sin cuerpo vertebral', 'Masas laterales'],
      visualNote: 'Carece de cuerpo vertebral y proceso espinoso.',
    },
  },
  'axis-c2': {
    en: {
      name: 'Axis (C2 vertebra)',
      origin: 'Second cervical vertebra featuring the upward-projecting dens (odontoid process)',
      insertion: 'Forms median atlanto-axial pivot joint with C1',
      actions: ['Accounts for ~50% of total cervical axial rotation'],
      landmarks: ['Dens (odontoid process)', 'Bifid spinous process'],
      visualNote: 'The vertical dens acts as a pivot post around which C1 and the skull rotate left and right.',
    },
    ja: {
      name: '軸椎（第2頸椎・C2）',
      origin: '歯突起が上方へ突出する回旋軸の頸椎',
      insertion: '環椎C1と正中環軸関節（車軸関節）を形成',
      actions: ['頸部回旋運動の約50%を担当'],
      landmarks: ['歯突起', '二分棘突起'],
      visualNote: '歯突起が回転軸となり環椎と頭蓋が左右へ回旋します。',
    },
    zh: {
      name: '枢椎（第2颈椎 · C2）',
      origin: '具向上突出齿突的旋转轴颈椎',
      insertion: '与寰椎C1构成寰枢正中关节（车轴关节）',
      actions: ['承担约50%的颈部左右旋转幅度'],
      landmarks: ['齿突', '分叉棘突'],
      visualNote: '垂直齿突充当转轴，使寰椎带动头骨左右灵活转动。',
    },
    es: {
      name: 'Axis (Vértebra C2)',
      origin: 'Segunda vértebra cervical con diente (proceso odontoides)',
      insertion: 'Articulación atlantoaxial media (trocoide / pivote)',
      actions: ['Aproximadamente 50% de la rotación cervical'],
      landmarks: ['Diente (proceso odontoides)', 'Proceso espinoso bífido'],
      visualNote: 'El diente vertical sirve de pivote para la rotación del atlas y el cráneo.',
    },
  },
  'manubrium-of-sternum': {
    en: {
      name: 'Manubrium of sternum',
      origin: 'Superior broad segment of the sternum',
      insertion: 'Sternoclavicular joints (only bony link of upper limb to axial skeleton) & ribs 1–2',
      actions: ['Anchors upper limb girdle to thorax', 'Attachment for SCM & pectoralis major'],
      landmarks: ['Jugular (suprasternal) notch', 'Sternal angle (Louis, 2nd rib level)'],
      visualNote: 'The suprasternal notch at its top edge is the #1 centerline anchor for drawing the upper torso.',
    },
    ja: {
      name: '胸骨柄',
      origin: '胸骨最上部の幅広い骨',
      insertion: '左右の鎖骨（胸鎖関節）および第1・2肋軟骨と連結',
      actions: ['上肢骨格と体幹を結ぶ唯一の骨性関節点', '胸鎖乳突筋・大胸筋の付着'],
      landmarks: ['頸切痕（鎖骨間のV字窪み）', '胸骨角（第2肋骨指標）'],
      visualNote: '上縁の頸切痕は上半身の正中線を取る最重要ポイントです。',
    },
    zh: {
      name: '胸骨柄',
      origin: '胸骨最上端宽阔部',
      insertion: '两侧锁骨（胸锁关节——上肢连接躯干唯一骨性关节）及第1、2肋软骨',
      actions: ['将上肢带骨锚定于躯干中轴', '胸锁乳突肌与胸大肌附着点'],
      landmarks: ['颈静脉切迹（锁骨间V形窝）', '胸骨角（平对第2肋）'],
      visualNote: '上缘的颈静脉切迹是绘画定位上身中线的第一基准点。',
    },
    es: {
      name: 'Manubrio del esternón',
      origin: 'Segmento superior ancho del esternón',
      insertion: 'Articulación esternoclavicular y cartílagos costales 1.º–2.º',
      actions: ['Único enlace óseo entre miembro superior y esqueleto axial'],
      landmarks: ['Incisura yugular', 'Ángulo esternal (2.ª costilla)'],
      visualNote: 'La incisura yugular es la referencia central principal del torso superior.',
    },
  },
  'body-of-sternum': {
    en: {
      name: 'Body of sternum',
      origin: 'Flat central anterior thoracic bone',
      insertion: 'Articulates with costal cartilages of ribs 2–7',
      actions: ['Protects heart & lungs anteriorly', 'Medial origin wall of sternocostal pectoralis major'],
      landmarks: ['Sternal angle (superior)', 'Costal notches'],
      visualNote: 'Forms the narrow bony valley separating left and right pectoralis major.',
    },
    ja: {
      name: '胸骨体',
      origin: '胸部正中の扁平な骨',
      insertion: '第2〜7肋軟骨と関節',
      actions: ['心臓・肺の前面保護', '左右大胸筋胸肋部の内側起始壁'],
      landmarks: ['胸骨角', '肋骨切痕'],
      visualNote: '左右の大胸筋に挟まれた正中の谷間として触知できます。',
    },
    zh: {
      name: '胸骨体',
      origin: '胸前正中扁长形骨板',
      insertion: '与第2～7肋软骨相连',
      actions: ['保护心肺前侧', '左右胸大肌胸肋部的正中起点壁'],
      landmarks: ['胸骨角', '肋切迹'],
      visualNote: '在左右胸大肌之间显露为正中窄沟骨性标志。',
    },
    es: {
      name: 'Cuerpo del esternón',
      origin: 'Hueso plano central del tórax anterior',
      insertion: 'Cartílagos costales 2.º–7.º',
      actions: ['Protección cardiopulmonar', 'Origen medial del pectoral mayor'],
      landmarks: ['Ángulo esternal', 'Incisuras costales'],
      visualNote: 'Valle óseo estrecho entre ambos pectorales mayores.',
    },
  },
  'xiphoid-process': {
    en: {
      name: 'Xiphoid process',
      origin: 'Small pointed inferior tip of the sternum',
      insertion: 'Xiphisternal junction',
      actions: ['Anterior attachment for rectus abdominis, linea alba & diaphragm'],
      visualNote: 'Marks the superior apex of the epigastric costal arch.',
    },
    ja: {
      name: '剣状突起',
      origin: '胸骨最下端の小さな突起',
      insertion: '胸骨体下端と結合',
      actions: ['腹直筋・白線・横隔膜の前面付着点'],
      visualNote: 'みぞおち上部、肋骨弓の頂点を示します。',
    },
    zh: {
      name: '剑突',
      origin: '胸骨最下端尖形薄骨/软骨',
      insertion: '连于胸骨体下端',
      actions: ['腹直肌、白线及膈肌前部附着点'],
      visualNote: '位于心窝正中上端，标志肋弓夹角顶点。',
    },
    es: {
      name: 'Proceso xifoides',
      alt: 'Apófisis xifoides',
      origin: 'Extremo inferior puntiagudo del esternón',
      insertion: 'Sínfisis xifoesternal',
      actions: ['Inserción de recto abdominal, línea alba y diafragma'],
      visualNote: 'Vértice superior del arco costal epigástrico.',
    },
  },
  'clavicle': {
    en: {
      name: 'Clavicle',
      origin: 'S-shaped strut spanning from manubrium to scapular acromion',
      insertion: 'Medial: sternoclavicular joint / Lateral: acromioclavicular joint',
      actions: ['Maintains shoulder width as a rigid strut', 'Elevates ~30–40° and rotates posteriorly during overhead arm elevation'],
      landmarks: ['Sternal end', 'Acromial end', 'Anterior-convex / posterior-concave S-curve'],
      visualNote: 'Subcutaneous along its entire length—tilts upward into a distinct V-angle whenever the arms lift overhead.',
    },
    ja: {
      name: '鎖骨',
      origin: '胸骨柄から肩峰までを結ぶS字型の支柱骨',
      insertion: '内側：胸鎖関節 / 外側：肩鎖関節',
      actions: ['肩関節を外側へ広く保つ支柱機能', '上肢挙上時に約30〜40°挙上・後方回旋'],
      landmarks: ['胸骨端', '肩峰端', '前方凸→後方凹のS字弯曲'],
      visualNote: '全長が皮下に明瞭に現れ、腕を上げるとV字に持ち上がります。',
    },
    zh: {
      name: '锁骨',
      origin: '横跨胸骨柄与肩峰间的S形支撑长骨',
      insertion: '内侧：胸锁关节 / 外侧：肩锁关节',
      actions: ['撑开肩关节宽度', '举臂时同步上抬约30°～40°并后旋'],
      landmarks: ['胸骨端', '肩峰端', '内凸外凹S形曲线'],
      visualNote: '全长位于皮下极易辨认，举手过头时锁骨同步呈V字上扬。',
    },
    es: {
      name: 'Clavícula',
      origin: 'Hueso en S desde el manubrio hasta el acromion',
      insertion: 'Articulaciones esternoclavicular y acromioclavicular',
      actions: ['Mantiene la anchura del hombro', 'Se eleva ~30–40° al levantar el brazo'],
      landmarks: ['Extremo esternal', 'Extremo acromial', 'Curva en S'],
      visualNote: 'Subcutánea en toda su longitud; se inclina en V al elevar los brazos.',
    },
  },
  'scapula': {
    en: {
      name: 'Scapula',
      origin: 'Triangular flat bone gliding across posterior ribs 2–7',
      insertion: 'Glenohumeral joint with humerus & AC joint with clavicle',
      actions: ['Attachment platform for 17+ muscles', 'Upward rotation (2:1 scapulohumeral rhythm) enabling 180° arm elevation'],
      landmarks: ['Spine of scapula', 'Acromion', 'Coracoid process', 'Glenoid cavity', 'Medial border & inferior angle'],
      visualNote: 'The scapular spine forms a persistent recessed furrow separating trapezius and posterior deltoid regardless of build.',
    },
    ja: {
      name: '肩甲骨',
      origin: '第2〜7肋骨後面上を滑走する逆三角形の扁平骨',
      insertion: '上腕骨（肩関節）および鎖骨（肩鎖関節）と連結',
      actions: ['17以上の筋が付着する上肢運動の基盤', '肩甲上腕リズム（2:1）により180°挙上を実現'],
      landmarks: ['肩甲棘', '肩峰', '烏口突起', '関節窩', '内側縁・下角'],
      visualNote: '肩甲棘は僧帽筋と三角筋後部を分ける不動の体表指標です。',
    },
    zh: {
      name: '肩胛骨',
      origin: '紧贴第2～7肋背面的三角形扁骨',
      insertion: '与肱骨构成肩关节，与锁骨构成肩锁关节',
      actions: ['逾17块上肢带肌的附着平台', '借肩肱节律（2:1）上回旋实现180°举臂'],
      landmarks: ['肩胛冈', '肩峰', '喙突', '关节盂', '内侧缘与下角'],
      visualNote: '肩胛冈是分隔斜方肌与三角肌后束的清晰骨嵴标志。',
    },
    es: {
      name: 'Escápula',
      alt: 'Omóplato',
      origin: 'Hueso plano triangular sobre las costillas posteriores 2.ª–7.ª',
      insertion: 'Articulaciones glenohumeral y acromioclavicular',
      actions: ['Plataforma para más de 17 músculos', 'Rotación superior en ritmo escapulohumeral 2:1'],
      landmarks: ['Espina escapular', 'Acromion', 'Coracoides', 'Cavidad glenoidea', 'Ángulo inferior'],
      visualNote: 'La espina escapular separa de forma constante el trapecio del deltoides posterior.',
    },
  },
  'humerus': {
    en: {
      name: 'Humerus',
      origin: 'Largest long bone of the upper limb',
      insertion: 'Proximal: glenohumeral joint / Distal: elbow (humeroulnar & humeroradial)',
      actions: ['Primary upper-arm lever', 'Attachment for deltoid, pec major, lats, rotator cuff & forearm origins'],
      landmarks: ['Humeral head', 'Greater & lesser tubercles', 'Deltoid tuberosity', 'Medial & lateral epicondyles', 'Trochlea & capitulum'],
      visualNote: 'The subcutaneous medial and lateral epicondyles frame the elbow and originate the forearm flexors and extensors.',
    },
    ja: {
      name: '上腕骨',
      origin: '上肢最大の長骨',
      insertion: '近位：肩関節（球関節） / 遠位：肘関節（蝶番関節）',
      actions: ['上腕の主たるてこ軸', '大胸筋・三角筋・腱板・広背筋の停止および前腕筋群の起始'],
      landmarks: ['上腕骨頭', '大結節・小結節', '三角筋粗面', '内側・外側上顆', '滑車・小頭'],
      visualNote: '肘両側の内側・外側上顆は皮下に触れ、前腕屈筋群（内側）と伸筋群（外側）の出発点となります。',
    },
    zh: {
      name: '肱骨',
      origin: '上肢最粗大的长骨',
      insertion: '近端：肩关节 / 远端：肘关节',
      actions: ['上臂核心杠杆支柱', '肩部肌群止点及前臂屈伸肌群共同起点'],
      landmarks: ['肱骨头', '大/小结节', '三角肌粗隆', '内/外上髁', '滑车与小头'],
      visualNote: '肘两侧皮下易触及的肱骨内、外上髁分别是前臂屈肌与伸肌总腱起点。',
    },
    es: {
      name: 'Húmero',
      origin: 'Hueso largo más grande del miembro superior',
      insertion: 'Proximal: hombro / Distal: codo',
      actions: ['Palanca principal del brazo', 'Inserción escapulohumeral y origen de músculos del antebrazo'],
      landmarks: ['Cabeza humeral', 'Tubérculos mayor y menor', 'Tuberosidad deltoidea', 'Epicóndilos medial y lateral'],
      visualNote: 'Los epicóndilos medial y lateral originan respectivamente los flexores y extensores del antebrazo.',
    },
  },
  'radius': {
    en: {
      name: 'Radius',
      origin: 'Lateral (thumb-side) rotating forearm bone',
      insertion: 'Proximal: pivot joint at elbow / Distal: main radiocarpal wrist articulation',
      actions: ['Crosses over ulna in an X during pronation/supination', 'Transmits ~80% of axial wrist load'],
      landmarks: ['Radial head', 'Radial tuberosity (biceps)', 'Styloid process'],
      visualNote: 'Parallel to ulna in supination (palm up) and crosses obliquely over ulna in pronation (palm down).',
    },
    ja: {
      name: '橈骨',
      origin: '前腕の母指側（外側）に位置する回旋骨',
      insertion: '近位：上橈尺関節（車軸） / 遠位：手関節の主関節面',
      actions: ['尺骨上でX字交差して前腕の回内・回外を実現', '手首荷重の約80%を伝達'],
      landmarks: ['橈骨頭', '橈骨粗面（二頭筋停止）', '茎状突起'],
      visualNote: '回外位では尺骨と平行、回内位では尺骨の上をX字に跨ぎ前腕の形が大きく変化します。',
    },
    zh: {
      name: '桡骨',
      origin: '位于前臂外侧（拇指侧）的旋转长骨',
      insertion: '近端：桡尺近侧关节 / 远端：构成桡腕关节主体',
      actions: ['绕尺骨呈X形交叉旋转实现前臂旋前旋后', '传导腕部约80%轴向负荷'],
      landmarks: ['桡骨头', '桡骨粗隆', '桡骨茎突'],
      visualNote: '掌心向上（旋后）时与尺骨平行，掌心向下（旋前）时斜跨尺骨上方改变前臂形态。',
    },
    es: {
      name: 'Radio',
      origin: 'Hueso lateral (lado del pulgar) del antebrazo',
      insertion: 'Proximal: codo / Distal: articulación radiocarpiana principal',
      actions: ['Rota sobre la ulna en pronosupinación', 'Transmite ~80% de la carga de la muñeca'],
      landmarks: ['Cabeza radial', 'Tuberosidad del radio', 'Proceso estiloides'],
      visualNote: 'Paralelo a la ulna en supinación y cruzado en X en pronación.',
    },
  },
  'ulna': {
    en: {
      name: 'Ulna',
      origin: 'Medial (little-finger side) stabilizing forearm bone',
      insertion: 'Proximal: olecranon hinge with humeral trochlea / Distal: radioulnar joint',
      actions: ['Forms stable 1-axis elbow hinge', 'Attachment for triceps brachii and brachialis'],
      landmarks: ['Olecranon (elbow point)', 'Posterior subcutaneous border (ulnar furrow)', 'Ulnar head'],
      visualNote: 'The subcutaneous posterior border runs straight from elbow point to pinky-side wrist knob, dividing flexors and extensors.',
    },
    ja: {
      name: '尺骨',
      origin: '前腕の小指側（内側）の固定軸骨',
      insertion: '近位：肘頭（上腕骨滑車と蝶番関節） / 遠位：遠位橈尺関節',
      actions: ['肘関節の安定な蝶番運動', '上腕三頭筋・上腕筋の停止'],
      landmarks: ['肘頭', '尺骨後縁（皮下稜）', '尺骨頭'],
      visualNote: '肘頭から手首小指側の丸い骨まで一直線に皮下を走る尺骨溝が前腕デッサンの基準軸です。',
    },
    zh: {
      name: '尺骨',
      origin: '前臂内侧（小指侧）固定轴长骨',
      insertion: '近端：鹰嘴与肱骨滑车构成稳固屈戌关节 / 远端：桡尺远侧关节',
      actions: ['肘关节单轴屈伸稳定支点', '肱三头肌与肱肌止点'],
      landmarks: ['鹰嘴', '尺骨后缘（皮下骨嵴）', '尺骨头'],
      visualNote: '从肘尖至腕部小指侧隆起的皮下尺骨沟是划分前臂屈伸肌群的基准直线。',
    },
    es: {
      name: 'Ulna',
      alt: 'Cúbito',
      origin: 'Hueso medial (lado del meñique) estabilizador del antebrazo',
      insertion: 'Proximal: olécranon en gínglimo con húmero / Distal: articulación radioulnar',
      actions: ['Bisagra estable del codo', 'Inserción de tríceps y braquial'],
      landmarks: ['Olécranon', 'Borde posterior subcutáneo', 'Cabeza ulnar'],
      visualNote: 'Su borde subcutáneo separa limpiamente flexores y extensores desde el codo hasta la muñeca.',
    },
  },
  'hip-bone': {
    en: {
      name: 'Hip bone (Os coxae / Pelvis)',
      origin: 'Fused ilium, ischium, and pubis forming lateral pelvic wall',
      insertion: 'Sacroiliac joint posteriorly, pubic symphysis anteriorly, hip socket laterally',
      actions: ['Transfers trunk weight to lower limbs', 'Massive anchor for core, glutes, quads, hamstrings & adductors'],
      landmarks: ['Iliac crest', 'ASIS', 'PSIS (lumbar dimples)', 'Ischial tuberosity', 'Acetabulum'],
      visualNote: 'Connecting ASIS in front to PSIS dimples in back immediately reveals anterior/posterior pelvic tilt.',
    },
    ja: {
      name: '寛骨（腸骨・坐骨・恥骨の癒合）',
      origin: '骨盤の左右壁を成す大型不規則骨',
      insertion: '後方：仙腸関節 / 前方：恥骨結合 / 外側：股関節（寛骨臼）',
      actions: ['上半身荷重を下肢へ分散伝達', '体幹・殿筋・大腿筋群の広大な付着基盤'],
      landmarks: ['腸骨稜', '上前腸骨棘（ASIS）', '上後腸骨棘（PSIS）', '坐骨結節', '寛骨臼'],
      visualNote: 'ASISと背面のPSIS（腰のえくぼ）を結ぶ傾きで骨盤の前傾・後傾が一目でわかります。',
    },
    zh: {
      name: '髋骨（髂骨+坐骨+耻骨）',
      origin: '三骨融合构成的骨盆左右侧壁',
      insertion: '后接骶骨（骶髂关节）、前接耻骨联合、外构髋臼',
      actions: ['将躯干重量分配传导至双下肢', '腹肌、臀肌、大腿肌群核心附着基座'],
      landmarks: ['髂嵴', '髂前上棘（ASIS）', '髂后上棘（腰窝）', '坐骨结节', '髋臼'],
      visualNote: '连接前侧ASIS与后侧PSIS腰窝即可准确判断骨盆前倾或后倾角度。',
    },
    es: {
      name: 'Hueso coxal (Pelvis)',
      origin: 'Fusión de ilion, isquion y pubis',
      insertion: 'Articulación sacroilíaca, sínfisis púbica y acetábulo',
      actions: ['Transmite carga del tronco a extremidades inferiores', 'Anclaje muscular central'],
      landmarks: ['Cresta ilíaca', 'EIAS', 'EIPS (hoyuelos sacros)', 'Tuberosidad isquiática', 'Acetábulo'],
      visualNote: 'La línea entre EIAS y EIPS revela de inmediato la inclinación pélvica.',
    },
  },
  'sacrum': {
    en: {
      name: 'Sacrum',
      origin: 'Inverted triangular keystone formed by 5 fused vertebrae (S1–S5)',
      insertion: 'L5 superiorly, hip bones laterally (SI joints), coccyx inferiorly',
      actions: ['Keystone transmitting spinal load into the pelvic ring'],
      landmarks: ['Sacral triangle', 'Median sacral crest'],
      visualNote: 'Subcutaneous flat inverted triangle at the base of the back—key anatomical center landmark.',
    },
    ja: {
      name: '仙骨',
      origin: '5個の仙椎（S1〜S5）が癒合した逆三角形の楔状骨',
      insertion: '上：L5 / 両側：寛骨（仙腸関節） / 下：尾骨',
      actions: ['脊柱荷重を骨盤輪へ伝えるアーチの要石'],
      landmarks: ['仙骨三角', '正中仙骨稜'],
      visualNote: '腰最下部の筋に覆われない平坦な逆三角形面で人体比率の基準点です。',
    },
    zh: {
      name: '骶骨',
      origin: '5块骶椎融合而成的倒三角形楔骨',
      insertion: '上接L5，两侧接髋骨（骶髂关节），下接尾骨',
      actions: ['将脊柱负荷传导至骨盆环的拱心石'],
      landmarks: ['骶三角', '骶正中嵴'],
      visualNote: '下背正中无肌覆盖的平坦倒三角平面，是人体比例中心标志。',
    },
    es: {
      name: 'Sacro',
      origin: 'Cuña triangular formada por 5 vértebras fusionadas (S1–S5)',
      insertion: 'L5 arriba, coxales a los lados y cóccix abajo',
      actions: ['Clave de bóveda que transfiere la carga espinal a la pelvis'],
      landmarks: ['Triángulo sacro', 'Cresta sacra media'],
      visualNote: 'Plano triangular subcutáneo firme en la base de la espalda.',
    },
  },
  'coccyx': {
    en: {
      name: 'Coccyx',
      origin: 'Terminal fused tailbone segments (3–5 vertebrae)',
      insertion: 'Sacrococcygeal joint',
      actions: ['Attachment for pelvic floor & inferior gluteus maximus'],
      visualNote: 'Terminal landmark at the inferior apex of the vertebral column.',
    },
    ja: {
      name: '尾骨',
      origin: '脊柱最下端の3〜5個が癒合した尾椎',
      insertion: '仙骨下端と連結',
      actions: ['骨盤底筋および大殿筋一部の付着'],
      visualNote: '脊柱の終着点です。',
    },
    zh: {
      name: '尾骨',
      origin: '脊柱最下端3～5块退化融合骨',
      insertion: '连于骶骨下端',
      actions: ['盆底肌及臀大肌部分附着'],
      visualNote: '脊柱最下端终点标志。',
    },
    es: {
      name: 'Cóccix',
      origin: 'Segmento terminal fusionado de la columna',
      insertion: 'Articulación sacrococcígea',
      actions: ['Inserción del suelo pélvico y glúteo mayor'],
      visualNote: 'Extremo terminal inferior de la columna.',
    },
  },
  'femur': {
    en: {
      name: 'Femur',
      origin: 'Longest, strongest long bone in the human body (angled medially via Q-angle)',
      insertion: 'Proximal: hip socket / Distal: tibiofemoral & patellofemoral knee joint',
      actions: ['Primary weight-bearing & locomotion lever'],
      landmarks: ['Femoral head & neck', 'Greater trochanter', 'Lesser trochanter', 'Linea aspera', 'Medial & lateral condyles'],
      visualNote: 'The palpable greater trochanter marks the widest bony width of the lower hip and roughly half of standing height.',
    },
    ja: {
      name: '大腿骨',
      origin: '人体最長・最強の長骨（内側へ傾斜するQ角）',
      insertion: '近位：股関節 / 遠位：膝関節',
      actions: ['体重支持および歩行・跳躍の主たるてこ'],
      landmarks: ['大腿骨頭・頸', '大転子', '小転子', '粗線', '内側・外側顆'],
      visualNote: '大転子は立位で側面に触れる骨性基準点で、全身長のほぼ中間点に一致します。',
    },
    zh: {
      name: '股骨',
      origin: '人体最长最粗壮的长骨（自然内倾形成Q角）',
      insertion: '近端：髋关节 / 远端：膝关节',
      actions: ['承重与行走跳跃核心杠杆'],
      landmarks: ['股骨头与颈', '大转子', '小转子', '粗线', '内/外侧髁'],
      visualNote: '体表可触及的大转子标志髋下最宽骨点，接近全身身高的中点。',
    },
    es: {
      name: 'Fémur',
      origin: 'Hueso largo más largo y fuerte del cuerpo',
      insertion: 'Proximal: cadera / Distal: rodilla',
      actions: ['Soporte de peso y palanca de locomoción'],
      landmarks: ['Cabeza y cuello femoral', 'Trocánter mayor', 'Trocánter menor', 'Línea áspera', 'Cóndilos medial y lateral'],
      visualNote: 'El trocánter mayor marca la anchura ósea lateral de la cadera y el punto medio aproximado de la estatura.',
    },
  },
  'patella': {
    en: {
      name: 'Patella',
      origin: 'Largest sesamoid bone embedded in the quadriceps tendon',
      insertion: 'Glides over femoral trochlear groove (linked to tibia via patellar ligament)',
      actions: ['Increases quadriceps extensor moment arm by ~30–50%', 'Protects anterior knee joint'],
      landmarks: ['Base (superior)', 'Apex (inferior)', 'Infrapatellar fat pad'],
      visualNote: 'Sinks deeply into the femoral groove during deep knee flexion, flattening the anterior knee profile.',
    },
    ja: {
      name: '膝蓋骨',
      origin: '大腿四頭筋腱内に埋没する人体最大の種子骨',
      insertion: '大腿骨滑車溝を滑走（膝蓋靭帯で脛骨へ連結）',
      actions: ['滑車作用で大腿四頭筋のモーメントアームを約30〜50%増幅', '膝前面の保護'],
      landmarks: ['膝蓋骨底', '膝蓋骨尖', '膝蓋下脂肪体'],
      visualNote: '膝を深く曲げると大腿骨溝に収まり膝前面が平坦になります。',
    },
    zh: {
      name: '髌骨',
      origin: '嵌于股四头肌腱内的人体最大籽骨',
      insertion: '沿股骨滑车沟上下滑移（借髌韧带连于胫骨）',
      actions: ['滑车杠杆将股四头肌伸膝力矩增大约30%～50%', '保护膝关节前方'],
      landmarks: ['髌底', '髌尖', '髌下脂肪垫'],
      visualNote: '深屈膝时髌骨嵌入股骨髁间沟，膝前方轮廓随之趋于平缓。',
    },
    es: {
      name: 'Patela',
      alt: 'Rótula',
      origin: 'Mayor hueso sesamoideo del cuerpo dentro del tendón del cuádriceps',
      insertion: 'Desliza sobre la tróclea femoral hacia el ligamento patelar (rotuliano)',
      actions: ['Aumenta el brazo de palanca del cuádriceps ~30–50%', 'Protege la rodilla'],
      landmarks: ['Base superior', 'Vértice inferior', 'Cuerpo adiposo infrapatelar'],
      visualNote: 'Se aloja en el surco femoral al flexionar la rodilla.',
    },
  },
  'tibia': {
    en: {
      name: 'Tibia',
      origin: 'Medial primary weight-bearing bone of lower leg (~85–90% of axial load)',
      insertion: 'Proximal: knee joint / Distal: talocrural ankle joint (medial malleolus)',
      actions: ['Transmits body weight directly to ankle', 'Tibial tuberosity anchors patellar ligament'],
      landmarks: ['Tibial tuberosity', 'Anterior crest (shin)', 'Medial malleolus (higher & anterior)'],
      visualNote: 'Subcutaneous S-curved anterior shin border; medial malleolus sits higher and more anterior than lateral malleolus.',
    },
    ja: {
      name: '脛骨',
      origin: '下腿内側の主荷重骨（軸荷重の約85〜90%を支持）',
      insertion: '近位：膝関節 / 遠位：足関節（内果）',
      actions: ['体重を足首へ直接伝達', '脛骨粗面への膝蓋靭帯停止'],
      landmarks: ['脛骨粗面', '前縁（すね稜線）', '内果（外果より高位・前方）'],
      visualNote: 'すねの前縁はS字に皮下へ露出し、内くるぶしは外くるぶしより高く前方に位置します。',
    },
    zh: {
      name: '胫骨',
      origin: '小腿内侧主要承重长骨（承担约85%～90%轴向负荷）',
      insertion: '近端：膝关节 / 远端：踝关节（内踝）',
      actions: ['直接将体重传递至距骨', '胫骨粗隆供髌韧带止点'],
      landmarks: ['胫骨粗隆', '前缘（皮下胫嵴）', '内踝（较外踝偏高偏前）'],
      visualNote: '小腿前侧S形胫骨前缘直接露于皮下，内踝位置高于且偏前于外踝。',
    },
    es: {
      name: 'Tibia',
      origin: 'Hueso medial principal de carga de la pierna (~85–90%)',
      insertion: 'Proximal: rodilla / Distal: tobillo (maléolo medial)',
      actions: ['Transmite el peso al tobillo', 'Inserción del ligamento patelar (rotuliano)'],
      landmarks: ['Tuberosidad tibial', 'Cresta anterior', 'Maléolo medial (más alto y anterior)'],
      visualNote: 'Su cresta anterior subcutánea traza una ligera S; el maléolo medial es más alto que el lateral.',
    },
  },
  'fibula': {
    en: {
      name: 'Fibula',
      origin: 'Slender lateral leg bone (~10% axial load; mainly muscle attachment & ankle stability)',
      insertion: 'Proximal: below lateral tibial condyle / Distal: lateral malleolus',
      actions: ['Forms lateral ankle mortise wall', 'Attachment for fibularis, soleus & biceps femoris'],
      landmarks: ['Head of fibula', 'Lateral malleolus (lower & posterior)'],
      visualNote: 'The fibular head below the outer knee and the lower, posterior lateral malleolus anchor the outer leg rhythm.',
    },
    ja: {
      name: '腓骨',
      origin: '下腿外側の細長い支持・筋付着骨（荷重約10%）',
      insertion: '近位：脛骨外側顆下方（膝関節に直接関与せず） / 遠位：外果',
      actions: ['足関節外側壁（果部）の安定化', '腓骨筋・ヒラメ筋・大腿二頭筋の付着'],
      landmarks: ['腓骨頭', '外果（内果より低位・後方）'],
      visualNote: '膝外下の腓骨頭と、低く後方に位置する外くるぶしが下腿外側の基準点です。',
    },
    zh: {
      name: '腓骨',
      origin: '小腿外侧细长辅助骨（仅承担约10%负荷，重在稳定与肌附着）',
      insertion: '近端：胫骨外侧髁下方（不直接构成膝关节） / 远端：外踝',
      actions: ['构成踝穴外侧壁稳定踝关节', '腓骨肌、比目鱼肌及股二头肌附着'],
      landmarks: ['腓骨头', '外踝（较内踝偏低偏后）'],
      visualNote: '膝外下方腓骨头与偏低偏后的外踝界定了小腿外侧轮廓两端。',
    },
    es: {
      name: 'Fíbula',
      alt: 'Peroné',
      origin: 'Hueso lateral delgado de la pierna (~10% de carga)',
      insertion: 'Proximal: bajo cóndilo tibial lateral / Distal: maléolo lateral',
      actions: ['Forma la pared lateral de la mortaja del tobillo', 'Inserción muscular'],
      landmarks: ['Cabeza fibular', 'Maléolo lateral (más bajo y posterior)'],
      visualNote: 'La cabeza fibular y el maléolo lateral marcan el contorno externo de la pierna.',
    },
  },
  'talus': {
    en: {
      name: 'Talus',
      origin: 'Ankle hinge bone cradled between tibial and fibular malleoli',
      insertion: 'Superior: talocrural joint / Inferior: subtalar joint with calcaneus',
      actions: ['No muscular attachments—pure mechanical load transfer and ankle hinge'],
      visualNote: 'Central keystone transferring weight from the leg into the arches of the foot.',
    },
    ja: {
      name: '距骨',
      origin: '脛骨・腓骨の果部に挟まれる足首の回転骨',
      insertion: '上：距腿関節 / 下：距骨下関節',
      actions: ['筋付着を持たず純粋に荷重伝達と足関節蝶番を担う'],
      visualNote: '下腿から足部アーチへ荷重を繋ぐ要石です。',
    },
    zh: {
      name: '距骨',
      origin: '嵌于胫腓骨踝穴之间的踝关节旋转枢纽骨',
      insertion: '上构成距小腿关节，下与跟骨构成距下关节',
      actions: ['无任何肌肉附着，纯力学传导体重并完成踝部屈伸'],
      visualNote: '连接小腿与足弓的核心承重楔骨。',
    },
    es: {
      name: 'Talus',
      alt: 'Astrágalo',
      origin: 'Hueso tarsiano encajado entre ambos maléolos',
      insertion: 'Articulación talocrural arriba y subtalar (subastragalina) abajo',
      actions: ['Sin inserciones musculares; transmite toda la carga al pie'],
      visualNote: 'Piedra angular central entre la pierna y el arco del pie.',
    },
  },
  'calcaneus': {
    en: {
      name: 'Calcaneus',
      origin: 'Largest tarsal bone forming the heel',
      insertion: 'Articulates with talus & cuboid; posterior tuberosity receives Achilles tendon',
      actions: ['Bears over half of standing body weight', 'Provides strong lever arm for Achilles tendon'],
      visualNote: 'Anchors the posterior heel pillar of the longitudinal foot arch.',
    },
    ja: {
      name: '踵骨',
      origin: '足根骨最大の踵の骨',
      insertion: '上：距骨 / 前：立方骨 / 後：踵骨腱（アキレス腱）付着',
      actions: ['立位体重の半数以上を支持', '踵骨腱（アキレス腱）の強力なてこ腕を形成'],
      visualNote: '足底縦アーチの後方支柱をなします。',
    },
    zh: {
      name: '跟骨',
      origin: '足部最大的跗骨（脚后跟）',
      insertion: '上接距骨、前接骰骨，后结节供跟腱止点',
      actions: ['站立时承受半数以上体重', '为跟腱提供强力杠杆力臂'],
      visualNote: '构成足纵弓后方坚实支点。',
    },
    es: {
      name: 'Calcáneo',
      origin: 'Hueso más grande del tarso (talón)',
      insertion: 'Articula con talus y cuboides; recibe el tendón calcáneo',
      actions: ['Soporta gran parte del peso corporal', 'Brazo de palanca del tendón calcáneo'],
      visualNote: 'Pilar posterior del arco longitudinal del pie.',
    },
  },
};

/**
 * Medically verified 5-language official nomenclature for carpal/tarsal/cranial/cartilage structures
 * (strictly respecting JA 日本解剖学会 13版 vs ZH 人体解剖学名词 第2版 vs ES FIPAT TA differences!)
 */
const SECONDARY_BONES_NAMES: Record<string, Record<Exclude<Lang, 'ko'>, string>> = {
  'scaphoid-bone': { en: 'Scaphoid bone', ja: '舟状骨（手）', zh: '手舟骨', es: 'Hueso escafoides' },
  'lunate-bone': { en: 'Lunate bone', ja: '月状骨', zh: '月骨', es: 'Hueso semilunar' },
  'triquetrum-bone': { en: 'Triquetrum', ja: '三角骨', zh: '三角骨', es: 'Hueso triquetro (piramidal)' },
  'pisiform-bone': { en: 'Pisiform', ja: '豆状骨', zh: '豌豆骨', es: 'Hueso pisiforme' },
  'trapezium-bone': { en: 'Trapezium', ja: '大菱形骨', zh: '大多角骨', es: 'Hueso trapecio' },
  'trapezoid-bone': { en: 'Trapezoid', ja: '小菱形骨', zh: '小多角骨', es: 'Hueso trapezoide' },
  'capitate-bone': { en: 'Capitate', ja: '有頭骨', zh: '头状骨', es: 'Hueso capitado (grande)' },
  'hamate-bone': { en: 'Hamate', ja: '有鉤骨', zh: '钩骨', es: 'Hueso hamato (ganchoso)' },
  'navicular-bone': { en: 'Navicular bone', ja: '舟状骨（足）', zh: '足舟骨', es: 'Hueso navicular' },
  'cuboid-bone': { en: 'Cuboid bone', ja: '立方骨', zh: '骰骨', es: 'Hueso cuboides' },
  'medial-cuneiform-bone': { en: 'Medial cuneiform', ja: '内側楔状骨', zh: '内侧楔骨', es: 'Hueso cuneiforme medial' },
  'intermediate-cuneiform-bone': { en: 'Intermediate cuneiform', ja: '中間楔状骨', zh: '中间楔骨', es: 'Hueso cuneiforme intermedio' },
  'lateral-cuneiform-bone': { en: 'Lateral cuneiform', ja: '外側楔状骨', zh: '外侧楔骨', es: 'Hueso cuneiforme lateral' },
  'sphenoid-bone': { en: 'Sphenoid bone', ja: '蝶形骨', zh: '蝶骨', es: 'Hueso esfenoides' },
  'ethmoid-bone': { en: 'Ethmoid bone', ja: '篩骨', zh: '筛骨', es: 'Hueso etmoides' },
  'lacrimal-bone': { en: 'Lacrimal bone', ja: '涙骨', zh: '泪骨', es: 'Hueso lagrimal' },
  'nasal-bone': { en: 'Nasal bone', ja: '鼻骨', zh: '鼻骨', es: 'Hueso nasal' },
  'palatine-bone': { en: 'Palatine bone', ja: '口蓋骨', zh: '腭骨', es: 'Hueso palatino' },
  'vomer': { en: 'Vomer', ja: '鋤骨', zh: '犁骨', es: 'Vómer' },
  'inferior-nasal-concha-bone': { en: 'Inferior nasal concha', ja: '下鼻甲介', zh: '下鼻甲', es: 'Concha nasal inferior (cornete)' },
  'hyoid-bone': { en: 'Hyoid bone', ja: '舌骨', zh: '舌骨', es: 'Hueso hioides' },
  'thyroid-cartilage': { en: 'Thyroid cartilage', ja: '甲状軟骨', zh: '甲状软骨', es: 'Cartílago tiroides' },
  'cricoid-cartilage': { en: 'Cricoid cartilage', ja: '輪状軟骨', zh: '环状软骨', es: 'Cartílago cricoides' },
  'arytenoid-cartilage': { en: 'Arytenoid cartilage', ja: '披裂軟骨', zh: '杓状软骨', es: 'Cartílago aritenoides' },
  'corniculate-cartilage': { en: 'Corniculate cartilage', ja: '小角軟骨', zh: '小角软骨', es: 'Cartílago corniculado' },
  'nasal-septal-cartilage': { en: 'Nasal septal cartilage', ja: '鼻中隔軟骨', zh: '鼻中隔软骨', es: 'Cartílago del tabique nasal' },
  'major-alar-cartilage': { en: 'Major alar cartilage', ja: '大鼻翼軟骨', zh: '大翼软骨', es: 'Cartílago alar mayor' },
  'malleus': { en: 'Malleus', ja: 'ツチ骨', zh: '锤骨', es: 'Martillo' },
  'incus': { en: 'Incus', ja: 'キヌタ骨', zh: '砧骨', es: 'Yunque' },
  'stapes': { en: 'Stapes', ja: 'アブミ骨', zh: '镫骨', es: 'Estribo' },
};

/**
 * Medically verified 5-language nomenclature for deep/intrinsic/facial muscles in body.glb
 * (matching EXTRA_MUSCLE_NAMES_KO in bonesDb.ts)
 */
const SECONDARY_MUSCLES_NAMES: Record<string, Record<Exclude<Lang, 'ko'>, string>> = {
  'splenius-capitis-muscle': { en: 'Splenius capitis', ja: '頭板状筋', zh: '头夹肌', es: 'Músculo esplenio de la cabeza' },
  'splenius-colli-muscle': { en: 'Splenius cervicis', ja: '頸板状筋', zh: '颈夹肌', es: 'Músculo esplenio del cuello' },
  'scalenus-anterior-muscle': { en: 'Anterior scalene', ja: '前斜角筋', zh: '前斜角肌', es: 'Músculo escaleno anterior' },
  'scalenus-medius-muscle': { en: 'Middle scalene', ja: '中斜角筋', zh: '中斜角肌', es: 'Músculo escaleno medio' },
  'scalenus-posterior-muscle': { en: 'Posterior scalene', ja: '後斜角筋', zh: '后斜角肌', es: 'Músculo escaleno posterior' },
  'external-intercostal-muscles': { en: 'External intercostal muscles', ja: '外肋間筋', zh: '肋间外肌', es: 'Músculos intercostales externos' },
  'internal-intercostal-muscles': { en: 'Internal intercostal muscles', ja: '内肋間筋', zh: '肋间内肌', es: 'Músculos intercostales internos' },
  'innermost-intercostal-muscles': { en: 'Innermost intercostal muscles', ja: '最内肋間筋', zh: '肋间最内肌', es: 'Músculos intercostales íntimos' },
  'subclavius-muscle': { en: 'Subclavius muscle', ja: '鎖骨下筋', zh: '锁骨下肌', es: 'Músculo subclavio' },
  'linea-alba': { en: 'Linea alba', ja: '白線', zh: '白线', es: 'Línea alba' },
  'pyramidalis-muscle': { en: 'Pyramidalis muscle', ja: '錐体筋', zh: '锥状肌', es: 'Músculo piramidal' },
  'serratus-posterior-superior-muscle': { en: 'Serratus posterior superior', ja: '上後鋸筋', zh: '上后锯肌', es: 'Músculo serrato posterior superior' },
  'serratus-posterior-inferior-muscle': { en: 'Serratus posterior inferior', ja: '下後鋸筋', zh: '下后锯肌', es: 'Músculo serrato posterior inferior' },
  'multifidus-lumborum-muscle': { en: 'Lumbar multifidus', ja: '腰多裂筋', zh: '腰多裂肌', es: 'Músculo multífido lumbar' },
  'multifidus-thoracis-muscle': { en: 'Thoracic multifidus', ja: '胸多裂筋', zh: '胸多裂肌', es: 'Músculo multífido torácico' },
  'multifidus-colli-muscle': { en: 'Cervical multifidus', ja: '頸多裂筋', zh: '颈多裂肌', es: 'Músculo multífido cervical' },
  'rotatores': { en: 'Rotatores muscles', ja: '回旋筋', zh: '回旋肌', es: 'Músculos rotadores' },
  'obturator-internus': { en: 'Obturator internus', ja: '内閉鎖筋', zh: '闭孔内肌', es: 'Músculo obturador interno' },
  'obturator-externus': { en: 'Obturator externus', ja: '外閉鎖筋', zh: '闭孔外肌', es: 'Músculo obturador externo' },
  'superior-gemellus-muscle': { en: 'Superior gemellus', ja: '上双子筋', zh: '上孖肌', es: 'Músculo gemelo superior' },
  'inferior-gemellus-muscle': { en: 'Inferior gemellus', ja: '下双子筋', zh: '下孖肌', es: 'Músculo gemelo inferior' },
  'quadratus-femoris-muscle': { en: 'Quadratus femoris', ja: '大腿方形筋', zh: '股方肌', es: 'Músculo cuadrado femoral' },
  'popliteus-muscle': { en: 'Popliteus muscle', ja: '膝窩筋', zh: '腘肌', es: 'Músculo poplíteo' },
  'plantaris-muscle': { en: 'Plantaris muscle', ja: '足底筋', zh: '跖肌', es: 'Músculo plantar' },
  'fibularis-tertius-muscle': { en: 'Fibularis tertius', ja: '第三腓骨筋', zh: '第三腓骨肌', es: 'Músculo tercer fibular (peroneo)' },
  'extensor-digitorum-longus': { en: 'Extensor digitorum longus', ja: '長趾伸筋', zh: '趾长伸肌', es: 'Músculo extensor largo de los dedos' },
  'extensor-hallucis-longus': { en: 'Extensor hallucis longus', ja: '長母趾伸筋', zh: '踇长伸肌（足拇长伸肌）', es: 'Músculo extensor largo del dedo gordo' },
  'flexor-digitorum-longus': { en: 'Flexor digitorum longus', ja: '長趾屈筋', zh: '趾长屈肌', es: 'Músculo flexor largo de los dedos' },
  'flexor-hallucis-longus': { en: 'Flexor hallucis longus', ja: '長母趾屈筋', zh: '踇长屈肌（足拇长屈肌）', es: 'Músculo flexor largo del dedo gordo' },
  'flexor-digitorum-profundus': { en: 'Flexor digitorum profundus', ja: '深指屈筋', zh: '指深屈肌', es: 'Músculo flexor profundo de los dedos' },
  'flexor-pollicis-longus': { en: 'Flexor pollicis longus', ja: '長母指屈筋', zh: '拇长屈肌', es: 'Músculo flexor largo del pulgar' },
  'extensor-indicis': { en: 'Extensor indicis', ja: '示指伸筋', zh: '示指伸肌', es: 'Músculo extensor del índice' },
  'deep-head-of-pronator-teres': { en: 'Pronator teres · Ulnar (deep) head', ja: '円回内筋・尺骨頭', zh: '旋前圆肌 · 尺骨头（深头）', es: 'Músculo pronador redondo · Cabeza ulnar' },
  'occipitalis-muscle': { en: 'Occipitofrontalis · Occipital belly', ja: '後頭筋（後頭前頭筋・後頭腹）', zh: '枕额肌 · 枕腹', es: 'Músculo occipitofrontal · Vientre occipital' },
  'epicranial-aponeurosis': { en: 'Epicranial aponeurosis (Galea)', ja: '帽状腱膜', zh: '帽状腱膜', es: 'Aponeurosis epicraneal' },
  'orbital-part-of-orbicularis-oculi': { en: 'Orbicularis oculi · Orbital part', ja: '眼輪筋・眼窩部', zh: '眼轮匝肌 · 眶部', es: 'Músculo orbicular del ojo · Porción orbitaria' },
  'palpebral-part-of-orbicularis-oculi': { en: 'Orbicularis oculi · Palpebral part', ja: '眼輪筋・眼瞼部', zh: '眼轮匝肌 · 睑部', es: 'Músculo orbicular del ojo · Porción palpebral' },
  'bucinator': { en: 'Buccinator muscle', ja: '頬筋', zh: '颊肌', es: 'Músculo buccinador' },
  'mentalis-muscle': { en: 'Mentalis muscle', ja: 'オトガイ筋', zh: '颏肌', es: 'Músculo mentoniano' },
  'risorius-muscle': { en: 'Risorius muscle', ja: '笑筋', zh: '笑肌', es: 'Músculo risorio' },
  'corrugator-supercilii': { en: 'Corrugator supercilii', ja: '皺眉筋', zh: '皱眉肌', es: 'Músculo corrugador superciliar' },
  'procerus-muscle': { en: 'Procerus muscle', ja: '鼻根筋', zh: '降眉间肌', es: 'Músculo prócer' },
  'nasalis-muscle': { en: 'Nasalis muscle', ja: '鼻筋', zh: '鼻肌', es: 'Músculo nasal' },
  'zygomaticus-minor-muscle': { en: 'Zygomaticus minor', ja: '小頬骨筋', zh: '颧小肌', es: 'Músculo cigomático menor' },
  'depressor-anguli-oris': { en: 'Depressor anguli oris', ja: '口角下制筋', zh: '降口角肌', es: 'Músculo depresor del ángulo de la boca' },
  'depressor-labii-inferioris': { en: 'Depressor labii inferioris', ja: '下唇下制筋', zh: '降下唇肌', es: 'Músculo depresor del labio inferior' },
  'levator-labii-superioris': { en: 'Levator labii superioris', ja: '上唇挙筋', zh: '提上唇肌', es: 'Músculo elevador del labio superior' },
  'levator-anguli-oris': { en: 'Levator anguli oris', ja: '口角挙筋', zh: '提口角肌', es: 'Músculo elevador del ángulo de la boca' },
  'medial-pterygoid-muscle': { en: 'Medial pterygoid', ja: '内側翼突筋', zh: '翼内肌', es: 'Músculo pterigoideo medial' },
  'superior-head-of-lateral-pterygoid-muscle': { en: 'Lateral pterygoid · Superior head', ja: '外側翼突筋・上頭', zh: '翼外肌 · 上头', es: 'Músculo pterigoideo lateral · Cabeza superior' },
  'inferior-head-of-lateral-pterygoid-muscle': { en: 'Lateral pterygoid · Inferior head', ja: '外側翼突筋・下頭', zh: '翼外肌 · 下头', es: 'Músculo pterigoideo lateral · Cabeza inferior' },
  'mylohyoid-muscle': { en: 'Mylohyoid muscle', ja: '顎舌骨筋', zh: '下颌舌骨肌', es: 'Músculo milohioideo' },
  'anterior-belly-of-digastric-muscle': { en: 'Digastric · Anterior belly', ja: '顎二腹筋・前腹', zh: '二腹肌 · 前腹', es: 'Músculo digástrico · Vientre anterior' },
  'posterior-belly-of-digastric-muscle': { en: 'Digastric · Posterior belly', ja: '顎二腹筋・後腹', zh: '二腹肌 · 后腹', es: 'Músculo digástrico · Vientre posterior' },
  'sternohyoid-muscle': { en: 'Sternohyoid muscle', ja: '胸骨舌骨筋', zh: '胸骨舌骨肌', es: 'Músculo esternohioideo' },
  'omohyoid-muscle': { en: 'Omohyoid muscle', ja: '肩甲舌骨筋', zh: '肩胛舌骨肌', es: 'Músculo omohioideo' },
  'sternothyroid-muscle': { en: 'Sternothyroid muscle', ja: '胸骨甲状筋', zh: '胸骨甲状肌', es: 'Músculo esternotiroideo' },
  'thyrohyoid-muscle': { en: 'Thyrohyoid muscle', ja: '甲状舌骨筋', zh: '甲状舌骨肌', es: 'Músculo tirohioideo' },
  'longissimus-capitis-muscle': { en: 'Longissimus capitis', ja: '頭最長筋', zh: '头最长肌', es: 'Músculo longísimo de la cabeza' },
  'longissimus-colli-muscle': { en: 'Longissimus cervicis', ja: '頸最長筋', zh: '颈最长肌', es: 'Músculo longísimo del cuello' },
  'obliquus-superior-capitis-muscle': { en: 'Obliquus capitis superior', ja: '上頭斜筋', zh: '头上斜肌', es: 'Músculo oblicuo superior de la cabeza' },
  'obliquus-inferior-capitis-muscle': { en: 'Obliquus capitis inferior', ja: '下頭斜筋', zh: '头下斜肌', es: 'Músculo oblicuo inferior de la cabeza' },
  'rectus-capitis-posterior-major-muscle': { en: 'Rectus capitis posterior major', ja: '大後頭直筋', zh: '头后大直肌', es: 'Músculo recto posterior mayor de la cabeza' },
  'rectus-capitis-posterior-minor-muscle': { en: 'Rectus capitis posterior minor', ja: '小後頭直筋', zh: '头后小直肌', es: 'Músculo recto posterior menor de la cabeza' },
  'iliocostalis-colli-muscle': { en: 'Iliocostalis cervicis', ja: '頸腸肋筋', zh: '颈髂肋肌', es: 'Músculo iliocostal cervical' },
  'semispinalis-thoracis-muscle': { en: 'Semispinalis thoracis', ja: '胸半棘筋', zh: '胸半棘肌', es: 'Músculo semiespinoso torácico' },
  'semispinalis-colli-muscle': { en: 'Semispinalis cervicis', ja: '頸半棘筋', zh: '颈半棘肌', es: 'Músculo semiespinoso cervical' },
  'transversus-thoracis-muscle': { en: 'Transversus thoracis', ja: '胸横筋', zh: '胸横肌', es: 'Músculo transverso del tórax' },
  'abductor-pollicis-brevis': { en: 'Abductor pollicis brevis', ja: '短母指外転筋', zh: '拇短展肌', es: 'Músculo abductor corto del pulgar' },
  'superficial-head-of-flexor-pollicis-brevis': { en: 'Flexor pollicis brevis · Superficial head', ja: '短母指屈筋・浅頭', zh: '拇短屈肌 · 浅头', es: 'Flexor corto del pulgar · Cabeza superficial' },
  'deep-head-of-flexor-pollicis-brevis': { en: 'Flexor pollicis brevis · Deep head', ja: '短母指屈筋・深頭', zh: '拇短屈肌 · 深头', es: 'Flexor corto del pulgar · Cabeza profunda' },
  'oblique-head-of-adductor-pollicis': { en: 'Adductor pollicis · Oblique head', ja: '母指内転筋・斜頭', zh: '拇收肌 · 斜头', es: 'Aductor del pulgar · Cabeza oblicua' },
  'transverse-head-of-adductor-pollicis': { en: 'Adductor pollicis · Transverse head', ja: '母指内転筋・横頭', zh: '拇收肌 · 横头', es: 'Aductor del pulgar · Cabeza transversa' },
  'opponens-pollicis-muscle': { en: 'Opponens pollicis', ja: '母指対立筋', zh: '拇对掌肌', es: 'Músculo oponente del pulgar' },
  'abductor-digiti-minimi-of-hand': { en: 'Abductor digiti minimi (hand)', ja: '小指外転筋（手）', zh: '小指展肌', es: 'Músculo abductor del meñique' },
  'flexor-digiti-minimi-of-hand': { en: 'Flexor digiti minimi brevis (hand)', ja: '短小指屈筋（手）', zh: '小指短屈肌', es: 'Músculo flexor corto del meñique' },
  'opponens-digiti-minimi-muscle-of-hand': { en: 'Opponens digiti minimi (hand)', ja: '小指対立筋（手）', zh: '小指对掌肌', es: 'Músculo oponente del meñique' },
  'dorsal-interossei-muscles-of-hand': { en: 'Dorsal interossei of hand', ja: '背側骨間筋（手）', zh: '手骨间背侧肌', es: 'Músculos interóseos dorsales de la mano' },
  'palmar-interossei-muscles': { en: 'Palmar interossei of hand', ja: '掌側骨間筋（手）', zh: '手骨间掌侧肌', es: 'Músculos interóseos palmares' },
  'lumbrical-muscles-of-hand': { en: 'Lumbricals of hand', ja: '虫様筋（手）', zh: '手蚓状肌', es: 'Músculos lumbricales de la mano' },
  'interspinales-thoracis-muscles': { en: 'Interspinales thoracis', ja: '胸棘間筋', zh: '胸棘间肌', es: 'Músculos interespinosos torácicos' },
  'interspinales-lumborum-muscles': { en: 'Interspinales lumborum', ja: '腰棘間筋', zh: '腰棘间肌', es: 'Músculos interespinosos lumbares' },
  'interspinales-colli-muscles': { en: 'Interspinales cervicis', ja: '頸棘間筋', zh: '颈棘间肌', es: 'Músculos interespinosos cervicales' },
  'levatores-longi-costarum': { en: 'Levatores costarum longi', ja: '長肋骨挙筋', zh: '长肋提肌', es: 'Músculos elevadores largos de las costillas' },
  'levatores-breves-costarum': { en: 'Levatores costarum breves', ja: '短肋骨挙筋', zh: '短肋提肌', es: 'Músculos elevadores cortos de las costillas' },
};

const ALL_CURATED_I18N: StructureTranslationsMap = {
  ...MUSCLES_I18N_UPPER,
  ...MUSCLES_I18N_LOWER_AND_DEEP,
  ...BONES_I18N,
};

const ORDINAL_NUM: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
};

const ORDINAL_ES = ['', '1.ª', '2.ª', '3.ª', '4.ª', '5.ª', '6.ª', '7.ª', '8.ª', '9.ª', '10.ª', '11.ª', '12.ª'];
const ORDINAL_ES_M = ['', '1.er', '2.º', '3.er', '4.º', '5.º', '6.º', '7.º', '8.º', '9.º', '10.º', '11.º', '12.º'];

function buildSystematicLocalized(info: AnatomyStructureInfo, lang: Exclude<Lang, 'ko'>): LocalizedPlateFields | null {
  const en = info.en;
  const lower = en.toLowerCase();

  // Vertebra C3..L5
  const vm = en.match(/^Vertebra ([CTL])(\d+)$/i);
  if (vm) {
    const t = vm[1].toUpperCase();
    const n = vm[2];
    const names: Record<Exclude<Lang, 'ko'>, Record<string, string>> = {
      en: { C: `Cervical vertebra C${n}`, T: `Thoracic vertebra T${n}`, L: `Lumbar vertebra L${n}` },
      ja: { C: `第${n}頸椎 (C${n})`, T: `第${n}胸椎 (T${n})`, L: `第${n}腰椎 (L${n})` },
      zh: { C: `第${n}颈椎 (C${n})`, T: `第${n}胸椎 (T${n})`, L: `第${n}腰椎 (L${n})` },
      es: { C: `Vértebra cervical C${n}`, T: `Vértebra torácica T${n}`, L: `Vértebra lumbar L${n}` },
    };
    const desc: Record<Exclude<Lang, 'ko'>, { o: string; i: string; a: string; v: string }> = {
      en: {
        o: 'Segment of the vertebral column',
        i: 'Articulates via intervertebral discs and zygapophyseal (facet) joints',
        a: 'Protects spinal cord, supports axial load, and anchors intrinsic back muscles',
        v: 'Inspect in lateral view to see spinal curvature and spinous process angulation.',
      },
      ja: {
        o: '脊柱の椎骨分節',
        i: '椎間円板および椎間関節で上下椎骨と連結',
        a: '脊髄保護・軸荷重支持・固有背筋の付着',
        v: '側面ビューで脊柱の生理的弯曲と棘突起の傾きを観察できます。',
      },
      zh: {
        o: '脊柱椎骨节段',
        i: '经椎间盘及关节突关节与上下椎骨相连',
        a: '保护脊髓、承重并为竖脊肌提供附着',
        v: '切换至侧面视图可清晰观察脊柱生理弯曲与棘突倾斜角度。',
      },
      es: {
        o: 'Segmento de la columna vertebral',
        i: 'Articula mediante discos intervertebrales y carillas cigapofisarias',
        a: 'Protege la médula espinal y sostiene el eje corporal',
        v: 'Observa en vista lateral las curvaturas fisiológicas y la inclinación espinosa.',
      },
    };
    const d = desc[lang];
    return { name: names[lang][t], origin: d.o, insertion: d.i, actions: [d.a], visualNote: d.v };
  }

  // Costal cartilage of Nth rib
  const rcm = lower.match(/^costal cartilage of (\w+) rib$/);
  if (rcm && ORDINAL_NUM[rcm[1]]) {
    const n = ORDINAL_NUM[rcm[1]];
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: `Costal cartilage of rib ${n}`,
      ja: `第${n}肋軟骨`,
      zh: `第${n}肋软骨`,
      es: `Cartílago costal de la ${ORDINAL_ES[n]} costilla`,
    };
    const oMap: Record<Exclude<Lang, 'ko'>, string> = {
      en: `Anterior end of rib ${n}`,
      ja: `第${n}肋骨前端`,
      zh: `第${n}肋骨前端`,
      es: `Extremo anterior de la ${ORDINAL_ES[n]} costilla`,
    };
    const iMap: Record<Exclude<Lang, 'ko'>, string> = {
      en: 'Sternum or adjacent costal arch',
      ja: '胸骨または隣接肋軟骨',
      zh: '胸骨或相邻肋弓',
      es: 'Esternón o arco costal adyacente',
    };
    const aMap: Record<Exclude<Lang, 'ko'>, string> = {
      en: 'Provides elastic thoracic expansion during breathing',
      ja: '呼吸時の胸郭の弾性拡張を許容',
      zh: '允许呼吸时胸廓弹性扩张与回缩',
      es: 'Permite la expansión elástica del tórax al respirar',
    };
    return { name: nm[lang], origin: oMap[lang], insertion: iMap[lang], actions: [aMap[lang]], visualNote: aMap[lang] };
  }

  // Nth rib
  const rm = lower.match(/^(\w+) rib$/);
  if (rm && ORDINAL_NUM[rm[1]]) {
    const n = ORDINAL_NUM[rm[1]];
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: `Rib ${n} (${en})`,
      ja: `第${n}肋骨`,
      zh: `第${n}肋骨`,
      es: `${ORDINAL_ES[n]} costilla`,
    };
    const aMap: Record<Exclude<Lang, 'ko'>, string> = {
      en: 'Protects thoracic viscera and elevates during inspiration',
      ja: '心肺保護および吸気時の胸郭拡大（バケツハンドル運動）',
      zh: '保护心肺并在吸气时提肋扩大胸腔',
      es: 'Protege vísceras torácicas y se eleva durante la inspiración',
    };
    return {
      name: nm[lang],
      origin: lang === 'ja' ? '胸椎（肋椎関節）' : lang === 'zh' ? '胸椎（肋椎关节）' : lang === 'es' ? 'Vértebra torácica' : 'Thoracic vertebra (costovertebral joint)',
      insertion: lang === 'ja' ? '肋軟骨を介し胸骨（第11・12は浮遊肋）' : lang === 'zh' ? '经肋软骨连于胸骨（第11、12为浮肋）' : lang === 'es' ? 'Esternón vía cartílago costal' : 'Sternum via costal cartilage (11–12 floating)',
      actions: [aMap[lang]],
      visualNote: aMap[lang],
    };
  }

  // Metacarpal / Metatarsal
  const mm = lower.match(/^(\w+) (metacarpal|metatarsal) bone$/);
  if (mm && ORDINAL_NUM[mm[1]]) {
    const n = ORDINAL_NUM[mm[1]];
    const isHand = mm[2] === 'metacarpal';
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: isHand ? `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} metacarpal bone` : `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} metatarsal bone`,
      ja: isHand ? `第${n}中手骨` : `第${n}中足骨`,
      zh: isHand ? `第${n}掌骨` : `第${n}跖骨`,
      es: isHand ? `${ORDINAL_ES_M[n]} metacarpiano` : `${ORDINAL_ES_M[n]} metatarsiano`,
    };
    return {
      name: nm[lang],
      origin: isHand ? (lang === 'ja' ? '手背・手掌骨格' : lang === 'zh' ? '手掌骨柱' : lang === 'es' ? 'Esqueleto de la mano' : 'Skeletal pillar of palm') : (lang === 'ja' ? '足背・足アーチ支柱' : lang === 'zh' ? '足背纵弓支柱' : lang === 'es' ? 'Arco del pie' : 'Foot arch pillar'),
      insertion: isHand ? (lang === 'ja' ? '手根骨と基節骨を連結' : lang === 'zh' ? '连接腕骨与近节指骨' : lang === 'es' ? 'Entre carpo y falange proximal' : 'Connects carpals to proximal phalanx') : (lang === 'ja' ? '足根骨と基節骨を連結' : lang === 'zh' ? '连接跗骨与近节趾骨' : lang === 'es' ? 'Entre tarso y falange proximal' : 'Connects tarsals to proximal phalanx'),
      actions: [isHand ? (lang === 'ja' ? '手掌アーチ・拳のナックル形成' : lang === 'zh' ? '构成掌弓与握拳指节' : lang === 'es' ? 'Arco palmar y nudillos' : 'Forms palmar arch & knuckles') : (lang === 'ja' ? '歩行時の前方推進てこ' : lang === 'zh' ? '步行蹬地推进杠杆' : lang === 'es' ? 'Palanca de impulso al caminar' : 'Forefoot propulsion lever')],
      visualNote: info.en,
    };
  }

  // Phalanges
  const pm = lower.match(/^(proximal|middle|distal) phalanx of (\w+) finger of (hand|foot)$/);
  if (pm && ORDINAL_NUM[pm[2]]) {
    const n = ORDINAL_NUM[pm[2]];
    const isHand = pm[3] === 'hand';
    const seg = pm[1];
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: `${seg.charAt(0).toUpperCase() + seg.slice(1)} phalanx (${isHand ? 'digit' : 'toe'} ${n})`,
      ja: `第${n}${isHand ? '指' : '趾'}${seg === 'proximal' ? '基節骨' : seg === 'middle' ? '中節骨' : '末節骨'}`,
      zh: `第${n}${isHand ? '指' : '趾'}${seg === 'proximal' ? '近节指骨' : seg === 'middle' ? '中节指骨' : '远节指骨'}`.replace(/趾(.*)指骨/, '趾$1趾骨'),
      es: `Falange ${seg === 'proximal' ? 'proximal' : seg === 'middle' ? 'media' : 'distal'} (${ORDINAL_ES_M[n]} dedo del ${isHand ? 'mano' : 'pie'})`.replace('del mano', 'de la mano'),
    };
    return {
      name: nm[lang],
      origin: info.en,
      insertion: lang === 'ja' ? '隣接指節骨（蝶番関節）' : lang === 'zh' ? '相邻指/趾节骨（屈戌关节）' : lang === 'es' ? 'Articulación interfalángica (gínglimo)' : 'Adjacent phalanges (interphalangeal hinge)',
      actions: [lang === 'ja' ? '精密把持・屈伸運動' : lang === 'zh' ? '精细屈伸与抓握/平衡' : lang === 'es' ? 'Flexoextensión de precisión' : 'Precision flexion & extension'],
      visualNote: info.en,
    };
  }

  // Secondary carpal/tarsal/skull dictionary
  const sec = SECONDARY_BONES_NAMES[info.id];
  if (sec) {
    const grp = UI_STRINGS[lang].groupLabels[info.group] || info.group;
    return {
      name: sec[lang],
      origin: lang === 'ja' ? `${grp}の構成構造` : lang === 'zh' ? `${grp}组成结构` : lang === 'es' ? `Estructura de ${grp}` : `Anatomical element of ${grp}`,
      insertion: lang === 'ja' ? '隣接骨・軟骨と関節連結' : lang === 'zh' ? '与相邻骨/软骨关节连接' : lang === 'es' ? 'Articulación con estructuras vecinas' : 'Articulates with adjacent skeletal elements',
      actions: [lang === 'ja' ? `${grp}の支持と微細関節運動` : lang === 'zh' ? `${grp}结构支撑与微动关节` : lang === 'es' ? `Soporte estructural de ${grp}` : `Structural support and gliding articulation of ${grp}`],
      visualNote: lang === 'ja' ? 'Hキーで周囲の表層筋を非表示にすると立体的な位置関係が確認できます。' : lang === 'zh' ? '按 H 键隐藏周围表层结构即可清晰观察其三维毗邻关系。' : lang === 'es' ? 'Usa la tecla H para ocultar capas superficiales y observar su relación 3D.' : 'Press H to peel surrounding layers and inspect its 3D anatomical relationships.',
    };
  }

  // Secondary deep/intrinsic/facial muscles
  const secM = SECONDARY_MUSCLES_NAMES[info.id];
  if (secM) {
    const grp = UI_STRINGS[lang].groupLabels[info.group] || info.group;
    return {
      name: secM[lang],
      origin: lang === 'ja' ? `${grp}の深層・固有骨格筋` : lang === 'zh' ? `${grp}深层/固有骨骼肌` : lang === 'es' ? `Músculo profundo/intrínseco de ${grp}` : `Deep or intrinsic skeletal muscle of ${grp}`,
      insertion: lang === 'ja' ? '隣接骨格・筋膜へ付着' : lang === 'zh' ? '附着于相邻骨骼与筋膜' : lang === 'es' ? 'Inserción en plano óseo/fascial adyacente' : 'Attaches to adjacent osseous/fascial structures',
      actions: [lang === 'ja' ? `${grp}の精密運動および関節安定化` : lang === 'zh' ? `${grp}精细运动与关节稳定` : lang === 'es' ? `Control motor fino y estabilización de ${grp}` : `Fine motor control and segmental stabilization of ${grp}`],
      visualNote: lang === 'ja' ? 'Hキーで表層筋を剥がすと深層筋の立体走行が明瞭に確認できます。' : lang === 'zh' ? '按 H 键剥离浅层肌肉即可清晰观察深层肌束的立体走行。' : lang === 'es' ? 'Pulsa H para ocultar músculos superficiales y ver el trayecto profundo en 3D.' : 'Press H to peel superficial muscles and inspect its deep 3D course.',
    };
  }

  // Teeth
  const tm = lower.match(/^(upper|lower) (medial|lateral|first|second)?\s?(incisor|canine|premolar|molar)/);
  if (tm) {
    const isUp = tm[1] === 'upper';
    const pos = tm[2] || '';
    const kind = tm[3];
    const jaPos: Record<string, string> = { medial: '中', lateral: '側', first: '第1', second: '第2' };
    const jaKind: Record<string, string> = { incisor: '切歯', canine: '犬歯', premolar: '小臼歯', molar: '大臼歯' };
    const zhPos: Record<string, string> = { medial: '中', lateral: '侧', first: '第一', second: '第二' };
    const zhKind: Record<string, string> = { incisor: '切牙', canine: '尖牙', premolar: '前磨牙', molar: '磨牙' };
    const esPos: Record<string, string> = { medial: 'central', lateral: 'lateral', first: 'primer', second: 'segundo' };
    const esKind: Record<string, string> = { incisor: 'Incisivo', canine: 'Canino', premolar: 'Premolar', molar: 'Molar' };
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: info.en,
      ja: `${isUp ? '上顎' : '下顎'}${pos ? jaPos[pos] : ''}${jaKind[kind]}`,
      zh: `${isUp ? '上颌' : '下颌'}${pos ? zhPos[pos] : ''}${zhKind[kind]}`,
      es: `${esKind[kind]} ${pos ? esPos[pos] + ' ' : ''}${isUp ? 'superior' : 'inferior'}`,
    };
    return {
      name: nm[lang],
      origin: lang === 'ja' ? (isUp ? '上顎骨歯槽突起' : '下顎骨歯槽部') : lang === 'zh' ? (isUp ? '上颌骨牙槽突' : '下颌骨牙槽部') : lang === 'es' ? (isUp ? 'Proceso alveolar del maxilar' : 'Porción alveolar mandibular') : (isUp ? 'Alveolar process of maxilla' : 'Alveolar part of mandible'),
      insertion: lang === 'ja' ? '歯根膜（釘植）で固定' : lang === 'zh' ? '借牙周膜固定于牙槽窝' : lang === 'es' ? 'Fijado por ligamento periodontal (gonfosis)' : 'Anchored by periodontal ligament (gomphosis)',
      actions: [lang === 'ja' ? '食物の切断・咀嚼および発音補助' : lang === 'zh' ? '切割咀嚼食物并辅助构音' : lang === 'es' ? 'Masticación y soporte de la articulación fonética' : 'Mastication and support of perioral contour'],
      visualNote: lang === 'ja' ? '歯列弓のカーブが口唇の円筒形ボリュームを支えます。' : lang === 'zh' ? '牙弓弧度支撑上下唇的圆柱体块形态。' : lang === 'es' ? 'El arco dental sostiene el volumen cilíndrico de los labios.' : 'The dental arch defines the curved cylindrical muzzle under the lips.',
    };
  }

  // Bursae & Tendon sheaths
  if (lower.includes('bursa')) {
    const cleanTarget = info.en.replace(/bursa/i, '').trim();
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: info.en,
      ja: `滑液包（${cleanTarget}）`,
      zh: `滑液囊（${cleanTarget}）`,
      es: `Bolsa sinovial (${cleanTarget})`,
    };
    return {
      name: nm[lang],
      origin: lang === 'ja' ? '関節・腱・骨の間の摩擦部位' : lang === 'zh' ? '关节、肌腱与骨骼间的摩擦部位' : lang === 'es' ? 'Zona de fricción entre tendón y hueso' : 'High-friction interface between tendon, muscle & bone',
      insertion: lang === 'ja' ? '滑液を満たした嚢状クッション' : lang === 'zh' ? '充满滑液的囊状缓冲结构' : lang === 'es' ? 'Saco fibroso lleno de líquido sinovial' : 'Synovial fluid-filled cushioning sac',
      actions: [lang === 'ja' ? '関節運動時の腱と骨の摩擦を軽減' : lang === 'zh' ? '减轻肌腱与骨骼间的机械摩擦与缓冲冲击' : lang === 'es' ? 'Reduce la fricción y amortigua el deslizamiento tendinoso' : 'Reduces friction and cushions tendon gliding over bone'],
      visualNote: lang === 'ja' ? '反復運動で腱が骨と擦れるのを防ぐ潤滑クッションです。' : lang === 'zh' ? '防止肌腱反复滑动时与骨突直接磨损的润滑垫。' : lang === 'es' ? 'Amortiguador sinovial que protege el tendón sobre prominencias óseas.' : 'Synovial cushion preventing tendon wear against bony prominences.',
    };
  }

  if (lower.includes('tendon sheath') || lower.includes('sheath')) {
    const cleanTarget = info.en.replace(/tendon sheath( of)?/i, '').trim();
    const nm: Record<Exclude<Lang, 'ko'>, string> = {
      en: info.en,
      ja: `腱鞘（${cleanTarget}）`,
      zh: `腱鞘（${cleanTarget}）`,
      es: `Vaina tendinosa (${cleanTarget})`,
    };
    return {
      name: nm[lang],
      origin: lang === 'ja' ? '手関節・足関節・指の腱走行路' : lang === 'zh' ? '腕部、踝部及手指肌腱走行通道' : lang === 'es' ? 'Trayecto tendinoso de muñeca, tobillo o dedos' : 'Tendon gliding tunnel around wrist, ankle, or digits',
      insertion: lang === 'ja' ? '腱を包む筒状の滑液トンネル' : lang === 'zh' ? '包绕肌腱的双层滑膜管鞘' : lang === 'es' ? 'Túnel sinovial tubular alrededor del tendón' : 'Tubular synovial sleeve enveloping the tendon',
      actions: [lang === 'ja' ? '骨の角を通過する腱の円滑な滑走を誘導' : lang === 'zh' ? '引导肌腱绕过骨面顺畅滑动并减少摩擦' : lang === 'es' ? 'Guía y lubrica el deslizamiento del tendón alrededor de relieves óseos' : 'Lubricates and guides tendon gliding around bony pulleys'],
      visualNote: lang === 'ja' ? '過負荷により腱鞘炎が生じやすい構造です。' : lang === 'zh' ? '过度劳损时易发生腱鞘炎的解剖部位。' : lang === 'es' ? 'Estructura susceptible a tenosinovitis por sobreuso.' : 'Site commonly affected by overuse tenosynovitis.',
    };
  }

  return null;
}

export interface ResolvedLocalizedStructure {
  name: string;
  alt: string;
  en: string;
  latin?: string;
  groupLabel: string;
  origin: string;
  insertion: string;
  actions: string[];
  innervation?: string;
  landmarks?: string[];
  visualNote: string;
  clinicalOrExercise?: string;
}

export function getLocalizedStructure(info: AnatomyStructureInfo, lang: Lang): ResolvedLocalizedStructure {
  const groupLabel = UI_STRINGS[lang].groupLabels[info.group] || info.group;
  if (lang === 'ko') {
    return {
      name: info.koNew,
      alt: info.koOld !== info.koNew ? info.koOld : '',
      en: info.en,
      latin: info.latin,
      groupLabel,
      origin: info.origin,
      insertion: info.insertion,
      actions: info.actions,
      innervation: info.innervation,
      landmarks: info.landmarks,
      visualNote: info.visualNote,
      clinicalOrExercise: info.clinicalOrExercise,
    };
  }

  const curated = ALL_CURATED_I18N[info.id]?.[lang];
  if (curated) {
    return {
      name: curated.name,
      alt: curated.alt || '',
      en: info.en,
      latin: info.latin,
      groupLabel,
      origin: curated.origin,
      insertion: curated.insertion,
      actions: curated.actions,
      innervation: curated.innervation,
      landmarks: curated.landmarks,
      visualNote: curated.visualNote,
      clinicalOrExercise: curated.clinicalOrExercise,
    };
  }

  const sys = buildSystematicLocalized(info, lang);
  if (sys) {
    return {
      name: sys.name,
      alt: '',
      en: info.en,
      latin: info.latin,
      groupLabel,
      origin: sys.origin,
      insertion: sys.insertion,
      actions: sys.actions,
      visualNote: sys.visualNote,
    };
  }

  // Fallback for deep minor structures in body.glb (bursae, sheaths, minor facial/intrinsic muscles)
  const fallbackDesc: Record<Exclude<Lang, 'ko'>, { o: string; i: string; a: string; v: string }> = {
    en: {
      o: 'Z-Anatomy 3D full-body dissection structure',
      i: 'Anatomical attachment to adjacent skeletal/fascial plane',
      a: info.category === 'bursa' ? 'Reduces friction between tendon and bone' : info.category === 'bone' ? 'Skeletal support and attachment' : 'Localized joint movement & stabilization',
      v: 'Press H to peel superficial layers and inspect adjacent deep structures in 3D.',
    },
    ja: {
      o: 'Z-Anatomy 3D 全身解剖構造',
      i: '隣接骨格・筋膜との解剖学的連絡',
      a: info.category === 'bursa' ? '腱と骨の摩擦軽減' : info.category === 'bone' ? '骨格支持と筋付着' : '局所関節運動・安定化',
      v: 'Hキーで表層筋を非表示にすると深層構造の立体位置が確認できます。',
    },
    zh: {
      o: 'Z-Anatomy 3D 全身精细解剖结构',
      i: '与相邻骨骼/筋膜解剖连接',
      a: info.category === 'bursa' ? '缓冲肌腱与骨骼间摩擦' : info.category === 'bone' ? '骨骼支撑与肌肉附着' : '局部关节运动与稳定',
      v: '按 H 键剥离浅层肌肉即可清晰观察该深层结构的立体位置。',
    },
    es: {
      o: 'Estructura anatómica de disección 3D Z-Anatomy',
      i: 'Conexión anatómica con plano óseo/fascial adyacente',
      a: info.category === 'bursa' ? 'Reduce la fricción entre tendón y hueso' : info.category === 'bone' ? 'Soporte óseo' : 'Movimiento y estabilización articular local',
      v: 'Pulsa H para ocultar capas superficiales y observar esta estructura en 3D.',
    },
  };
  const fb = fallbackDesc[lang];
  return {
    name: info.en,
    alt: '',
    en: info.en,
    latin: info.latin,
    groupLabel,
    origin: fb.o,
    insertion: fb.i,
    actions: [fb.a],
    visualNote: fb.v,
  };
}

/**
 * Returns a combined multilingual search string (KO + EN + JA + ZH + ES + Latin + aliases)
 * so users can search in ANY language regardless of the active UI language.
 */
export function getStructureSearchHaystack(info: AnatomyStructureInfo): string {
  const parts: string[] = [
    info.koNew,
    info.koOld,
    info.en,
    info.latin || '',
    info.group,
    ...(info.aliases || []),
  ];
  const tr = ALL_CURATED_I18N[info.id];
  if (tr) {
    (['en', 'ja', 'zh', 'es'] as const).forEach((l) => {
      const entry = tr[l];
      if (entry) {
        parts.push(entry.name, entry.alt || '');
      }
    });
  }
  const sec = SECONDARY_BONES_NAMES[info.id];
  if (sec) {
    parts.push(sec.en, sec.ja, sec.zh, sec.es);
  }
  const secM = SECONDARY_MUSCLES_NAMES[info.id];
  if (secM) {
    parts.push(secM.en, secM.ja, secM.zh, secM.es);
  }
  (['en', 'ja', 'zh', 'es'] as const).forEach((l) => {
    const gl = UI_STRINGS[l].groupLabels[info.group];
    if (gl) parts.push(gl);
  });
  return parts.join(' ').toLowerCase();
}

export function getLocalizedMuscleShortName(id: string, fallbackKo: string, lang: Lang): string {
  if (lang === 'ko') return fallbackKo;
  const entry = ALL_CURATED_I18N[id]?.[lang];
  if (entry) return entry.name;
  return id.replace(/-/g, ' ');
}
