import { AnatomyStructureInfo, AnatomyCategory } from '../types/anatomy';
import { MUSCLES_DB } from './musclesDb';

/**
 * Curated Korean anatomical plates for major human bones in body.glb
 */
export const BONES_DB: Record<string, AnatomyStructureInfo> = {
  'frontal-bone': {
    id: 'frontal-bone',
    koNew: '이마뼈',
    koOld: '전두골',
    en: 'Frontal bone',
    latin: 'Os frontale',
    group: '머리뼈',
    category: 'bone',
    origin: '머리뼈 앞쪽 이마 및 눈확(안와) 천장 형성',
    insertion: '마루뼈(관상봉합), 코뼈, 광대뼈, 나비뼈와 관절',
    actions: ['대뇌 전두엽 보호', '눈썹활(미간)과 이마 평면의 입체 기준 제공'],
    landmarks: ['이마융기(Frontal eminence)', '눈썹활(Superciliary arch)', '미간(Glabella)', '관자선(Temporal line)'],
    visualNote: '얼굴 앞면과 측면이 꺾이는 "관자선(Temporal line)"이 드로잉에서 두상의 박스 형태를 잡는 핵심 경계입니다.',
  },
  'parietal-bone': {
    id: 'parietal-bone',
    koNew: '마루뼈',
    koOld: '두정골',
    en: 'Parietal bone',
    latin: 'Os parietale',
    group: '머리뼈',
    category: 'bone',
    origin: '머리뼈 천장과 양쪽 상부 측면 형성 (좌우 쌍)',
    insertion: '시상봉합·관상봉합·시옷봉합으로 인접 두개골과 결합',
    actions: ['대뇌 두정엽 보호', '두상의 가장 넓은 폭(마루융기) 결정'],
    landmarks: ['마루융기(Parietal eminence)', '위·아래관자선'],
    visualNote: '두상에서 가장 좌우 폭이 넓은 마루융기가 위치합니다.',
  },
  'occipital-bone': {
    id: 'occipital-bone',
    koNew: '뒤통수뼈',
    koOld: '후두골',
    en: 'Occipital bone',
    latin: 'Os occipitale',
    group: '머리뼈',
    category: 'bone',
    origin: '머리뼈 뒤쪽·바닥면 (큰구멍 포함)',
    insertion: '고리뼈(C1)와 고리뒤통수관절 형성 (고개 끄덕임)',
    actions: ['소뇌·후두엽 보호', '목빗근·등세모근·널판근 등 목 근육의 상부 부착점'],
    landmarks: ['바깥뒤통수뼈융기(EOP)', '위목덜미선(Superior nuchal line)', '뒤통수관절융기'],
    visualNote: '뒤통수 아래쪽 톡 튀어나온 바깥뒤통수뼈융기가 목덜미가 시작되는 랜드마크입니다.',
  },
  'temporal-bone': {
    id: 'temporal-bone',
    koNew: '관자뼈',
    koOld: '측두골',
    en: 'Temporal bone',
    latin: 'Os temporale',
    group: '머리뼈',
    category: 'bone',
    origin: '귀 주변 머리뼈 측면·바닥',
    insertion: '아래턱뼈와 턱관절(TMJ) 형성, 광대뼈와 광대활 구성',
    actions: ['청각·평형기관 보호', '목빗근 부착(꼭지돌기)', '턱관절 축 제공'],
    landmarks: ['꼭지돌기(유양돌기)', '광대돌기', '바깥귀길(외이도)', '턱관절오목'],
    visualNote: '귀 바로 뒤 아래의 꼭지돌기에서 목빗근(흉쇄유돌근)이 시작해 쇄골로 사선 하강합니다.',
  },
  'zygomatic-bone': {
    id: 'zygomatic-bone',
    koNew: '광대뼈',
    koOld: '관골 (협골)',
    en: 'Zygomatic bone',
    latin: 'Os zygomaticum',
    group: '머리뼈',
    category: 'bone',
    origin: '눈확 바깥·아래 테두리와 볼 측면 돌출부',
    insertion: '이마뼈, 위턱뼈, 관자뼈(광대활)와 결합',
    actions: ['얼굴 측면 하이라이트 구조 형성', '깨물근(교근) 및 큰/작은광대근 부착'],
    landmarks: ['광대활(Zygomatic arch)', '이마돌기'],
    visualNote: '얼굴 앞면과 옆면을 가르는 가장 중요한 광대 평면이며, 그 아래로 깨물근이 수직으로 매달립니다.',
  },
  'maxilla': {
    id: 'maxilla',
    koNew: '위턱뼈',
    koOld: '상악골',
    en: 'Maxilla',
    latin: 'Maxilla',
    group: '머리뼈',
    category: 'bone',
    origin: '얼굴 중앙부 (윗입술·코 옆·눈확 바닥)',
    insertion: '광대뼈, 코뼈, 이마뼈와 결합 및 윗니 지지',
    actions: ['얼굴 중안부 원통형 볼륨(입주위 머즐) 형성', '저작 시 교합력 지지'],
    landmarks: ['앞코가시', '눈확아래구멍', '이틀돌기(치조돌기)'],
    visualNote: '입 둘레는 평면이 아니라 위턱뼈의 치아궁을 따라 둥글게 감기는 원기둥 형태입니다.',
  },
  'mandible': {
    id: 'mandible',
    koNew: '아래턱뼈',
    koOld: '하악골',
    en: 'Mandible',
    latin: 'Mandibula',
    group: '머리뼈',
    category: 'bone',
    origin: '얼굴 하부의 유일한 가동성(움직이는) 뼈',
    insertion: '관자뼈와 턱관절(TMJ, 경첩+활주 복합관절) 형성',
    actions: ['저작(씹기) 및 발음 운동', '깨물근·관자근·날개근이 부착되어 강력한 폐구력 생성'],
    landmarks: ['턱끝융기', '아래턱각(하악각)', '아래턱가지', '관절돌기(과두)'],
    visualNote: '입을 벌릴 때 아래턱뼈는 단순 회전 후 앞으로 살짝 미끄러지며, 턱각(하악각)이 얼굴 측면의 꺾임점이 됩니다.',
  },
  'atlas-c1': {
    id: 'atlas-c1',
    koNew: '고리뼈 (제1목뼈 · C1)',
    koOld: '환추 (제1경추)',
    en: 'Atlas (C1)',
    latin: 'Atlas',
    group: '척추',
    category: 'bone',
    origin: '척추 최상단, 머리뼈를 직접 떠받치는 고리형 뼈',
    insertion: '뒤통수뼈(끄덕임 "Yes" 관절) 및 중쇠뼈 C2(도리도리 "No" 관절)',
    actions: ['머리 무게 지지', '고개 끄덕임(굴곡/신전) 운동의 약 50% 담당'],
    landmarks: ['척추몸통이 없는 고리 구조', '가쪽덩어리'],
    visualNote: '척추몸통과 가시돌기가 없고 반지처럼 생겨 머리를 얹는 받침대 역할을 합니다.',
  },
  'axis-c2': {
    id: 'axis-c2',
    koNew: '중쇠뼈 (제2목뼈 · C2)',
    koOld: '축추 (제2경추)',
    en: 'Axis (C2)',
    latin: 'Axis',
    group: '척추',
    category: 'bone',
    origin: '치아돌기(치돌기)가 위로 솟은 회전축 척추뼈',
    insertion: '고리뼈 C1과 정중고리중쇠관절(중쇠관절 / Pivot joint) 형성',
    actions: ['목 좌우 돌림(회전) 운동의 약 50% 담당'],
    landmarks: ['치아돌기(Dens / Odontoid process)', '두 갈래 가시돌기'],
    visualNote: '치아돌기가 수직 기둥 역할을 해 고리뼈가 팽이처럼 좌우로 회전할 수 있게 합니다.',
  },
  'manubrium-of-sternum': {
    id: 'manubrium-of-sternum',
    koNew: '복장뼈자루',
    koOld: '흉골병',
    en: 'Manubrium of sternum',
    latin: 'Manubrium sterni',
    group: '가슴우리',
    category: 'bone',
    origin: '복장뼈 최상단의 넥타이 매듭 모양 뼈',
    insertion: '양쪽 빗장뼈(복장빗장관절) 및 제1~2 갈비연골 연결',
    actions: ['팔 전체 골격을 몸통 축뼈대에 연결하는 유일한 뼈 관절점', '목빗근·큰가슴근 부착'],
    landmarks: ['목정맥패임(경정맥절흔 · 쇄골 사이 V자 홈)', '복장뼈각(루이스각, 제2갈비뼈 기준)'],
    visualNote: '상체 중심선을 잡을 때 가장 먼저 찍는 "목패임(Suprasternal notch)"이 바로 여기입니다.',
  },
  'body-of-sternum': {
    id: 'body-of-sternum',
    koNew: '복장뼈몸통',
    koOld: '흉골체',
    en: 'Body of sternum',
    latin: 'Corpus sterni',
    group: '가슴우리',
    category: 'bone',
    origin: '가슴 정중앙의 납작한 검 모양 뼈',
    insertion: '제2~7 갈비연골과 관절',
    actions: ['심장·폐 앞쪽 보호', '양쪽 큰가슴근 복장갈비부분의 중앙 부착벽'],
    landmarks: ['복장뼈각(위쪽)', '갈비패임'],
    visualNote: '양쪽 큰가슴근 사이에 좁은 골짜기로 드러나는 정중앙 뼈 랜드마크입니다.',
  },
  'xiphoid-process': {
    id: 'xiphoid-process',
    koNew: '칼돌기',
    koOld: '검상돌기',
    en: 'Xiphoid process',
    latin: 'Processus xiphoideus',
    group: '가슴우리',
    category: 'bone',
    origin: '복장뼈 최하단 끝의 작은 뾰족한 뼈/연골',
    insertion: '복장뼈몸통 하단과 결합',
    actions: ['배곧은근(복직근), 백색선(백선), 가로막(횡격막)의 앞쪽 부착점'],
    visualNote: '명치 정중앙 위쪽 끝으로, 가슴우리 아치(갈비활)가 시작되는 꼭짓점입니다.',
  },
  'clavicle': {
    id: 'clavicle',
    koNew: '빗장뼈',
    koOld: '쇄골',
    en: 'Clavicle',
    latin: 'Clavicula',
    group: '팔이음뼈',
    category: 'bone',
    origin: '복장뼈자루에서 어깨뼈 봉우리까지 가로지르는 S자형 버팀대 뼈',
    insertion: '안쪽: 복장빗장관절(SC) / 바깥쪽: 봉우리빗장관절(AC)',
    actions: ['어깨관절을 몸통 바깥쪽으로 넓게 버텨 주는 지렛대(Strut)', '팔을 들 때 함께 올라가고 뒤로 회전(약 30~40° 거상)'],
    landmarks: ['복장끝(안쪽 둥근 돌출)', '봉우리끝(가쪽 평평한 끝)', '앞으로 볼록 → 뒤로 오목한 S자 곡선'],
    visualNote: '피부 바로 아래 전체 길이가 드러나는 최중요 랜드마크입니다. 팔을 들어 올리면 빗장뼈도 V자처럼 위로 들립니다!',
  },
  'scapula': {
    id: 'scapula',
    koNew: '어깨뼈',
    koOld: '견갑골 (날개뼈)',
    en: 'Scapula',
    latin: 'Scapula',
    group: '팔이음뼈',
    category: 'bone',
    origin: '등 위쪽(제2~7 갈비뼈 뒷면) 위를 미끄러지는 역삼각형 뼈',
    insertion: '위팔뼈와 어깨관절(절구관절) 형성, 빗장뼈와 봉우리빗장관절 형성',
    actions: ['17개 이상의 근육이 붙는 상지 움직임의 플랫폼', '어깨위팔리듬(2:1 비율)으로 팔이 180° 올라가도록 위쪽돌림 수행'],
    landmarks: ['어깨뼈가시(견갑극)', '봉우리(견봉)', '부리돌기(오훼돌기)', '관절오목', '안쪽모서리 · 아래각'],
    visualNote: '어깨뼈가시(견갑극)는 등세모근과 뒤삼각근을 나누는 뼈 능선으로, 살이 찌거나 근육이 커져도 고랑처럼 선명히 남습니다.',
  },
  'humerus': {
    id: 'humerus',
    koNew: '위팔뼈',
    koOld: '상완골',
    en: 'Humerus',
    latin: 'Humerus',
    group: '팔뼈',
    category: 'bone',
    origin: '어깨에서 팔꿈치까지 이어지는 상지 최대 긴뼈',
    insertion: '위쪽: 어깨관절(절구관절) / 아래쪽: 팔꿈치관절(경첩관절)',
    actions: ['팔의 지렛대 축 제공', '큰가슴근·삼각근·회전근개·광배근 부착 및 전완 굽힘/폄근 기시'],
    landmarks: ['위팔뼈머리', '큰결절·작은결절', '세모근거친면', '안쪽/가쪽위관절융기(상과)', '도르래·작은머리'],
    visualNote: '팔꿈치 양옆의 안쪽·가쪽위관절융기(상과)는 피부 바로 아래 만져지며, 아래팔 굽힘근(안쪽)과 폄근(가쪽)의 출발점입니다.',
  },
  'radius': {
    id: 'radius',
    koNew: '노뼈',
    koOld: '요골 (엄지쪽 아래팔뼈)',
    en: 'Radius',
    latin: 'Radius',
    group: '팔뼈',
    category: 'bone',
    origin: '아래팔 엄지손가락(가쪽)에 위치한 회전 뼈',
    insertion: '위쪽: 팔꿈치(중쇠관절로 회전) / 아래쪽: 손목관절 주된 관절면',
    actions: ['자뼈 위로 X자 교차 회전하여 아래팔 엎침·뒤침(손바닥 뒤집기) 구현', '손목 충격의 약 80% 전달'],
    landmarks: ['노뼈머리(원반형)', '노뼈거친면(이두근 부착)', '붓돌기(손목 엄지쪽 끝)'],
    visualNote: '손바닥을 위로(뒤침) 하면 노뼈와 자뼈가 나란하고, 손바닥을 아래로(엎침) 하면 노뼈가 자뼈 위로 X자로 교차해 아래팔 모양이 확 바뀝니다.',
  },
  'ulna': {
    id: 'ulna',
    koNew: '자뼈',
    koOld: '척골 (새끼쪽 아래팔뼈)',
    en: 'Ulna',
    latin: 'Ulna',
    group: '팔뼈',
    category: 'bone',
    origin: '아래팔 새끼손가락(안쪽)의 고정축 뼈',
    insertion: '위쪽: 팔꿈치머리(위팔뼈 도르래와 단단한 경첩관절) / 아래쪽: 노자관절',
    actions: ['팔꿈치관절 안정적 굽힘·폄 경첩 역할', '위팔세갈래근(삼두근)과 위팔근의 부착점'],
    landmarks: ['팔꿈치머리(주두 · 팔꿈치 뾰족한 끝)', '자뼈 뒤모서리(피하 능선)', '자뼈머리(손목 새끼쪽 돌출)'],
    visualNote: '팔꿈치 뾰족한 끝(주두)에서 손목 새끼쪽 둥근 뼈까지 쭉 이어지는 "자뼈 고랑(Ulna furrow)"이 전완 굽힘근과 폄근을 나누는 기준선입니다.',
  },
  'hip-bone': {
    id: 'hip-bone',
    koNew: '볼기뼈',
    koOld: '관골 (골반뼈: 장골+좌골+치골)',
    en: 'Hip bone (Pelvis)',
    latin: 'Os coxae',
    group: '골반·다리뼈',
    category: 'bone',
    origin: '엉덩뼈(장골)·궁둥뼈(좌골)·두덩뼈(치골)가 융합된 골반 좌우 벽',
    insertion: '뒤쪽: 엉치뼈(엉치엉덩관절) / 앞쪽: 두덩결합 / 가쪽: 넙다리뼈(절구관절)',
    actions: ['상체 하중을 양다리로 분산 전달', '복근·둔근·햄스트링·사두근·내전근의 거대한 부착 기반'],
    landmarks: ['엉덩뼈능선(장골능)', '위앞엉덩뼈가시(ASIS)', '위뒤엉덩뼈가시(PSIS · 허리 보조개)', '궁둥뼈결절', '절구(Acetabulum)'],
    visualNote: 'ASIS(앞쪽 골반 뼈 돌출)와 PSIS(엉덩이 위 보조개 2개)를 연결하면 골반의 기울기(전방/후방경사)를 단번에 파악할 수 있습니다.',
  },
  'sacrum': {
    id: 'sacrum',
    koNew: '엉치뼈',
    koOld: '천골',
    en: 'Sacrum',
    latin: 'Os sacrum',
    group: '척추',
    category: 'bone',
    origin: '척추 5개(S1~S5)가 융합된 역삼각형 쐐기 뼈',
    insertion: '위: L5 허리뼈 / 양옆: 볼기뼈(엉치엉덩관절) / 아래: 꼬리뼈',
    actions: ['척추 전체 하중을 골반 고리로 전달하는 아치의 쐐기돌(Keystone)'],
    landmarks: ['엉치삼각(등 아래쪽 평평한 역삼각형)', '정중엉치능선'],
    visualNote: '근육이 덮지 않는 등 최하단 정중앙의 단단한 삼각형 평면(Sacral triangle)으로 인체 비율의 중심점입니다.',
  },
  'coccyx': {
    id: 'coccyx',
    koNew: '꼬리뼈',
    koOld: '미골',
    en: 'Coccyx',
    latin: 'Os coccygis',
    group: '척추',
    category: 'bone',
    origin: '척추 최하단 3~5개 퇴화 분절 융합 뼈',
    insertion: '엉치뼈 하단과 연결',
    actions: ['골반바닥근 및 큰볼기근 일부 부착', '앉을 때 삼각 지지점 보조'],
    visualNote: '엉덩이 골 상단 깊숙이 위치하는 척추의 종착점입니다.',
  },
  'femur': {
    id: 'femur',
    koNew: '넙다리뼈',
    koOld: '대퇴골',
    en: 'Femur',
    latin: 'Femur',
    group: '골반·다리뼈',
    category: 'bone',
    origin: '인체에서 가장 길고 튼튼한 긴뼈 (약간 안쪽으로 기울어진 Q-각)',
    insertion: '위: 볼기뼈 절구(엉덩관절) / 아래: 정강뼈·무릎뼈(무릎관절)',
    actions: ['체중 지지 및 보행·점프의 핵심 지렛대', '큰돌기에 둔근·회전근, 거친선에 내전근·광근 부착'],
    landmarks: ['넙다리뼈머리·목', '큰돌기(대전자 · 골반 옆 튀어나온 뼈)', '작은돌기', '거친선', '안쪽/가쪽관절융기'],
    visualNote: '큰돌기(대전자)는 서 있을 때 측면 엉덩이 아래쪽에서 만져지는 가장 넓은 뼈 기준점이며, 인체 전체 키의 딱 절반 지점입니다.',
  },
  'patella': {
    id: 'patella',
    koNew: '무릎뼈',
    koOld: '슬개골 (종지뼈)',
    en: 'Patella',
    latin: 'Patella',
    group: '골반·다리뼈',
    category: 'bone',
    origin: '넙다리네갈래근 힘줄 속에 묻힌 인체 최대 종자뼈(Sesamoid bone)',
    insertion: '넙다리뼈 도르래 고랑 위를 상하로 미끄러짐 (무릎인대로 정강뼈에 연결)',
    actions: ['도르래 원리로 사두근의 지렛대 팔(모멘트 암)을 약 30% 증폭', '무릎 앞쪽 관절 보호'],
    landmarks: ['무릎뼈바닥(위)', '무릎뼈꼭지(아래)', '무릎아래 지방패드'],
    visualNote: '다리에 힘을 빼면 살짝 움직이며, 무릎을 굽힐수록 넙다리뼈 홈 속으로 깊게 들어가 무릎 앞면이 평평해집니다.',
  },
  'tibia': {
    id: 'tibia',
    koNew: '정강뼈',
    koOld: '경골',
    en: 'Tibia',
    latin: 'Tibia',
    group: '골반·다리뼈',
    category: 'bone',
    origin: '종아리 안쪽의 주 체중 부하 뼈 (하중의 약 85~90% 지지)',
    insertion: '위: 넙다리뼈(무릎관절) / 아래: 목말뼈(발목관절 안쪽복사)',
    actions: ['체중을 발목으로 직접 전달', '정강뼈거친면에 사두근 힘줄(무릎인대) 부착'],
    landmarks: ['정강뼈거친면(무릎 바로 아래 볼록점)', '앞모서리(정강이뼈 능선)', '안쪽복사(내과 · 높은 복사뼈)'],
    visualNote: '정강이뼈 앞날은 근육이 덮지 않고 S자 곡선으로 피부 바로 밑에 드러나며, 안쪽 복사뼈가 바깥 복사뼈보다 더 높고 앞쪽에 위치합니다.',
  },
  'fibula': {
    id: 'fibula',
    koNew: '종아리뼈',
    koOld: '비골',
    en: 'Fibula',
    latin: 'Fibula',
    group: '골반·다리뼈',
    category: 'bone',
    origin: '종아리 바깥쪽의 가느다란 지지·근육 부착 뼈',
    insertion: '위: 정강뼈 가쪽관절융기 아래(무릎관절에 직접 참여 안 함) / 아래: 바깥복사(외과)',
    actions: ['발목 관절의 바깥쪽 벽(안정화 갈퀴) 형성', '종아리근·가자미근·대퇴이두근 부착'],
    landmarks: ['종아리뼈머리(무릎 바깥 아래 돌출)', '가쪽복사(외과 · 더 낮고 뒤쪽인 복사뼈)'],
    visualNote: '무릎 바깥쪽 아래에 만져지는 종아리뼈머리와 발목 바깥쪽의 낮고 뒤로 빠진 가쪽복사뼈가 종아리 외곽선의 양 끝 기준점입니다.',
  },
  'talus': {
    id: 'talus',
    koNew: '목말뼈',
    koOld: '거골',
    en: 'Talus',
    latin: 'Talus',
    group: '발뼈',
    category: 'bone',
    origin: '정강뼈·종아리뼈 갈퀴 사이에 끼워진 발목 회전 뼈',
    insertion: '위: 발목관절(경첩) / 아래: 발꿈치뼈(목말밑관절)',
    actions: ['근육 부착 없이 순수하게 하중 전달과 발목 굽힘·폄 경첩 역할 수행'],
    visualNote: '발등 가장 높은 곳 아래에서 다리와 발을 연결하는 중심 쐐기뼈입니다.',
  },
  'calcaneus': {
    id: 'calcaneus',
    koNew: '발꿈치뼈',
    koOld: '종골',
    en: 'Calcaneus',
    latin: 'Calcaneus',
    group: '발뼈',
    category: 'bone',
    origin: '발뼈 중 가장 큰 뒤꿈치 뼈',
    insertion: '위: 목말뼈 / 앞: 입방뼈 / 뒤: 발꿈치힘줄(아킬레스건) 부착',
    actions: ['서 있을 때 체중의 절반 이상 지지', '발꿈치힘줄(아킬레스건)이 당기는 강력한 지렛대 팔 제공'],
    visualNote: '발꿈치힘줄(아킬레스건)이 뒤쪽 면에 꽂히며 발바닥 뒤쪽 아치의 후방 기둥을 이룹니다.',
  },
};

// Direct mapping from body.glb raw names (normalized) to MUSCLES_DB ids.
// IMPORTANT: In upstream Z-Anatomy / body.glb, trapezius upper & lower labels are swapped
// (verified via GLB vertex bounds: "Ascending part" sits at Y=1.416..1.574 [upper neck],
//  while "Descending part" sits at Y=1.121..1.413 [lower back]). We map by true 3D placement!
const BODY_GLB_MUSCLE_ALIASES: Record<string, string> = {
  'clavicular-part-of-deltoid-muscle': 'anterior-deltoid',
  'acromial-part-of-deltoid-muscle': 'lateral-deltoid',
  'scapular-spinal-part-of-deltoid-muscle': 'posterior-deltoid',
  'ascending-part-of-trapezius-muscle': 'upper-trapezius-descending-fibres',
  'transverse-part-of-trapezius-muscle': 'middle-trapezius-transverse-fibres',
  'descending-part-of-trapezius-muscle': 'lower-trapezius-ascending-fibres',
};

const ORDINAL_KO: Record<string, string> = {
  first: '첫째',
  second: '둘째',
  third: '셋째',
  fourth: '넷째',
  fifth: '다섯째',
  sixth: '여섯째',
  seventh: '일곱째',
  eighth: '여덟째',
  ninth: '아홉째',
  tenth: '열째',
  eleventh: '열한째',
  twelfth: '열두째',
};

const CARPAL_TARSAL_KO: Record<string, [string, string, string]> = {
  'scaphoid bone': ['손배뼈', '주상골', '손목뼈'],
  'lunate bone': ['반달뼈', '월상골', '손목뼈'],
  'triquetrum bone': ['세모뼈', '삼각골', '손목뼈'],
  'pisiform bone': ['콩알뼈', '두상골', '손목뼈'],
  'trapezium bone': ['큰마름뼈', '대능형골', '손목뼈'],
  'trapezoid bone': ['작은마름뼈', '소능형골', '손목뼈'],
  'capitate bone': ['알머리뼈', '유두골', '손목뼈'],
  'hamate bone': ['갈고리뼈', '유구골', '손목뼈'],
  'navicular bone': ['발배뼈', '주상골', '발뼈'],
  'cuboid bone': ['입방뼈', '입방골', '발뼈'],
  'medial cuneiform bone': ['안쪽쐐기뼈', '내측설상골', '발뼈'],
  'intermediate cuneiform bone': ['중간쐐기뼈', '중간설상골', '발뼈'],
  'lateral cuneiform bone': ['가쪽쐐기뼈', '외측설상골', '발뼈'],
  'sphenoid bone': ['나비뼈', '접형골', '머리뼈'],
  'ethmoid bone': ['벌집뼈', '사골', '머리뼈'],
  'lacrimal bone': ['눈물뼈', '누골', '머리뼈'],
  'nasal bone': ['코뼈', '비골', '머리뼈'],
  'palatine bone': ['입천장뼈', '구개골', '머리뼈'],
  'vomer': ['보습뼈', '서골', '머리뼈'],
  'inferior nasal concha bone': ['아래코선반뼈', '하비갑개', '머리뼈'],
  'hyoid bone': ['목뿔뼈', '설골', '머리·목'],
  'thyroid cartilage': ['방패연골', '갑상연골 (목젖)', '연골'],
  'cricoid cartilage': ['반지연골', '윤상연골', '연골'],
  'arytenoid cartilage': ['모뿔연골', '피열연골', '연골'],
  'corniculate cartilage': ['잔뿔연골', '소각연골', '연골'],
  'nasal septal cartilage': ['코중격연골', '비중격연골', '연골'],
  'major alar cartilage': ['큰콧방울연골', '대비익연골', '연골'],
  'malleus': ['망치뼈', '추골 (귓속뼈)', '머리뼈'],
  'incus': ['모루뼈', '침골 (귓속뼈)', '머리뼈'],
  'stapes': ['등자뼈', '등골 (귓속뼈)', '머리뼈'],
};

const EXTRA_MUSCLE_NAMES_KO: Record<string, [string, string, string]> = {
  'splenius capitis muscle': ['머리널판근', '두판상근', '머리·목'],
  'splenius colli muscle': ['목널판근', '경판상근', '머리·목'],
  'scalenus anterior muscle': ['앞목갈비근', '전사각근', '머리·목'],
  'scalenus medius muscle': ['중간목갈비근', '중사각근', '머리·목'],
  'scalenus posterior muscle': ['뒤목갈비근', '후사각근', '머리·목'],
  'external intercostal muscles': ['바깥갈비사이근', '외늑간근', '가슴'],
  'internal intercostal muscles': ['속갈비사이근', '내늑간근', '가슴'],
  'innermost intercostal muscles': ['맨속갈비사이근', '최내늑간근', '가슴'],
  'subclavius muscle': ['빗장밑근', '쇄골하근', '가슴'],
  'linea alba': ['백색선 (배정중널힘줄)', '백선', '복부'],
  'pyramidalis muscle': ['배피라미드근', '추체근', '복부'],
  'serratus posterior superior muscle': ['위뒤톱니근', '상후거근', '등'],
  'serratus posterior inferior muscle': ['아래뒤톱니근', '하후거근', '등'],
  'multifidus lumborum muscle': ['허리뭇갈래근', '요다열근', '허리'],
  'multifidus thoracis muscle': ['등뭇갈래근', '흉다열근', '등'],
  'multifidus colli muscle': ['목뭇갈래근', '경다열근', '머리·목'],
  'rotatores': ['돌림근', '회선근', '등'],
  'obturator internus': ['속폐쇄근', '내폐쇄근', '엉덩이'],
  'obturator externus': ['바깥폐쇄근', '외폐쇄근', '엉덩이'],
  'superior gemellus muscle': ['위쌍둥이근', '상쌍자근', '엉덩이'],
  'inferior gemellus muscle': ['아래쌍둥이근', '하쌍자근', '엉덩이'],
  'quadratus femoris muscle': ['넙다리네모근', '대퇴방형근', '엉덩이'],
  'popliteus muscle': ['오금근', '슬와근', '종아리'],
  'plantaris muscle': ['장딴지빗근', '족척근', '종아리'],
  'fibularis tertius muscle': ['셋째종아리근', '제3비골근', '종아리'],
  'extensor digitorum longus': ['긴발가락폄근', '장지신근', '종아리'],
  'extensor hallucis longus': ['긴엄지발가락폄근', '장무지신근', '종아리'],
  'flexor digitorum longus': ['긴발가락굽힘근', '장지굴근', '종아리'],
  'flexor hallucis longus': ['긴엄지발가락굽힘근', '장무지굴근', '종아리'],
  'flexor digitorum profundus': ['깊은손가락굽힘근', '심지굴근', '아래팔'],
  'flexor pollicis longus': ['긴엄지굽힘근', '장무지굴근', '아래팔'],
  'extensor indicis': ['집게폄근', '시지신근', '아래팔'],
  'deep head of pronator teres': ['원엎침근 · 깊은갈래', '원회내근 · 심두', '아래팔'],
  'occipitalis muscle': ['뒤통수근', '후두근', '머리·목'],
  'epicranial aponeurosis': ['머리덮개널힘줄', '모상건막', '머리·목'],
  'orbital part of orbicularis oculi': ['눈둘레근 · 눈확부분', '안륜근', '머리·목'],
  'palpebral part of orbicularis oculi': ['눈둘레근 · 눈꺼풀부분', '안륜근', '머리·목'],
  'bucinator': ['볼근', '협근', '머리·목'],
  'mentalis muscle': ['턱끝근', '이근', '머리·목'],
  'risorius muscle': ['입꼬리당김근', '소근', '머리·목'],
  'corrugator supercilii': ['눈썹주름근', '추미근', '머리·목'],
  'procerus muscle': ['눈살근', '비근근', '머리·목'],
  'nasalis muscle': ['코근', '비근', '머리·목'],
  'zygomaticus minor muscle': ['작은광대근', '소관골근', '머리·목'],
  'depressor anguli oris': ['입꼬리내림근', '구각하제근', '머리·목'],
  'depressor labii inferioris': ['아래입술내림근', '하순하제근', '머리·목'],
  'levator labii superioris': ['위입술올림근', '상순거근', '머리·목'],
  'levator anguli oris': ['입꼬리올림근', '구각거근', '머리·목'],
  'medial pterygoid muscle': ['안쪽날개근', '내측익돌근', '머리·목'],
  'superior head of lateral pterygoid muscle': ['가쪽날개근 · 위갈래', '외측익돌근', '머리·목'],
  'inferior head of lateral pterygoid muscle': ['가쪽날개근 · 아래갈래', '외측익돌근', '머리·목'],
  'mylohyoid muscle': ['턱목뿔근', '악설골근', '머리·목'],
  'anterior belly of digastric muscle': ['두힘살근 · 앞힘살', '이복근 전복', '머리·목'],
  'posterior belly of digastric muscle': ['두힘살근 · 뒤힘살', '이복근 후복', '머리·목'],
  'sternohyoid muscle': ['복장목뿔근', '흉골설골근', '머리·목'],
  'omohyoid muscle': ['어깨목뿔근', '견갑설골근', '머리·목'],
  'sternothyroid muscle': ['복장방패근', '흉골갑상근', '머리·목'],
  'thyrohyoid muscle': ['방패목뿔근', '갑상설골근', '머리·목'],
  'longissimus capitis muscle': ['머리가장긴근', '두최장근', '머리·목'],
  'longissimus colli muscle': ['목가장긴근', '경최장근', '머리·목'],
  'obliquus superior capitis muscle': ['위머리빗근', '상두사근', '머리·목'],
  'obliquus inferior capitis muscle': ['아래머리빗근', '하두사근', '머리·목'],
  'rectus capitis posterior major muscle': ['큰뒤머리곧은근', '대후두직근', '머리·목'],
  'rectus capitis posterior minor muscle': ['작은뒤머리곧은근', '소후두직근', '머리·목'],
  'iliocostalis colli muscle': ['목엉덩갈비근', '경장늑근', '머리·목'],
  'semispinalis thoracis muscle': ['등반가시근', '흉반극근', '등'],
  'semispinalis colli muscle': ['목반가시근', '경반극근', '머리·목'],
  'transversus thoracis muscle': ['가슴가로근', '흉횡근', '가슴'],
  'abductor pollicis brevis': ['짧은엄지벌림근', '단무지외전근', '손'],
  'superficial head of flexor pollicis brevis': ['짧은엄지굽힘근 · 얕은갈래', '단무지굴근 천두', '손'],
  'deep head of flexor pollicis brevis': ['짧은엄지굽힘근 · 깊은갈래', '단무지굴근 심두', '손'],
  'oblique head of adductor pollicis': ['엄지모음근 · 빗갈래', '무지내전근 사두', '손'],
  'transverse head of adductor pollicis': ['엄지모음근 · 가로갈래', '무지내전근 횡두', '손'],
  'opponens pollicis muscle': ['엄지맞섬근', '무지대립근', '손'],
  'abductor digiti minimi of hand': ['새끼벌림근 (손)', '소지외전근', '손'],
  'flexor digiti minimi of hand': ['짧은새끼굽힘근 (손)', '단소지굴근', '손'],
  'opponens digiti minimi muscle of hand': ['새끼맞섬근 (손)', '소지대립근', '손'],
  'dorsal interossei muscles of hand': ['등쪽뼈사이근 (손)', '배측골간근', '손'],
  'palmar interossei muscles': ['바닥쪽뼈사이근 (손)', '장측골간근', '손'],
  'lumbrical muscles of hand': ['벌레근 (손)', '충양근', '손'],
  'interspinales thoracis muscles': ['등가시사이근', '흉극간근', '등'],
  'interspinales lumborum muscles': ['허리가시사이근', '요극간근', '등'],
  'interspinales colli muscles': ['목가시사이근', '경극간근', '머리·목'],
  'levatores longi costarum': ['긴갈비올림근', '장늑골거근', '등'],
  'levatores breves costarum': ['짧은갈비올림근', '단늑골거근', '등'],
};

export function slugifyAnatomyName(raw: string): string {
  return raw
    .replace(/\.\d+$/, '')
    // Three.js GLTFLoader sanitizes ".001" -> "001" glued to the word; strip trailing 3-digit Blender duplicate suffixes
    .replace(/([a-zA-Z_)])\d{3}$/, '$1')
    .replace(/[_]+/g, ' ')
    .replace(/^\(|\)$/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves any raw mesh name from male.glb or body.glb to a rich Korean AnatomyStructureInfo.
 */
export function resolveStructureInfo(
  rawName: string,
  defaultCategory: AnatomyCategory,
  explicitRegionId?: string
): AnatomyStructureInfo {
  if (explicitRegionId && MUSCLES_DB[explicitRegionId]) {
    return MUSCLES_DB[explicitRegionId];
  }

  const cleaned = rawName
    .replace(/\.\d+$/, '')
    .replace(/([a-zA-Z_)])\d{3}$/, '$1')
    .replace(/_/g, ' ')
    .replace(/^\(|\)$/g, '')
    .trim();
  const slug = slugifyAnatomyName(cleaned);
  const lower = cleaned.toLowerCase();

  // 1. Direct match in MUSCLES_DB or alias
  const mappedMuscleId = BODY_GLB_MUSCLE_ALIASES[slug] || slug;
  if (MUSCLES_DB[mappedMuscleId]) return MUSCLES_DB[mappedMuscleId];
  if (MUSCLES_DB[slug + '-muscle']) return MUSCLES_DB[slug + '-muscle'];
  const withoutMuscleSuffix = slug.replace(/-muscle$/, '');
  if (MUSCLES_DB[withoutMuscleSuffix]) return MUSCLES_DB[withoutMuscleSuffix];

  // 2. Direct match in BONES_DB
  if (BONES_DB[slug]) return BONES_DB[slug];

  // 3. Carpal / Tarsal / Skull / Cartilage dictionary
  if (CARPAL_TARSAL_KO[lower]) {
    const [koNew, koOld, grp] = CARPAL_TARSAL_KO[lower];
    const cat: AnatomyCategory = lower.includes('cartilage') ? 'cartilage' : 'bone';
    return {
      id: slug,
      koNew,
      koOld,
      en: cleaned,
      group: grp,
      category: cat,
      origin: `${grp} 구성 해부 구조`,
      insertion: '인접 뼈/연골과 관절 연결',
      actions: [cat === 'cartilage' ? '탄성 지지 및 관절·기도 구조 유지' : `${grp} 골격 지지 및 미세 관절 운동`],
      visualNote: '전신 정밀 해부 모델(Z-Anatomy)에서 개별 분리된 구조입니다. 주변 레이어를 숨겨 정확한 3차원 위치 관계를 관찰해 보세요.',
    };
  }

  // 4. Extra curated Korean muscles
  if (EXTRA_MUSCLE_NAMES_KO[lower]) {
    const [koNew, koOld, grp] = EXTRA_MUSCLE_NAMES_KO[lower];
    return {
      id: slug,
      koNew,
      koOld,
      en: cleaned,
      group: grp,
      category: 'muscle',
      origin: `${grp} 영역 심부/세부 골격근`,
      insertion: '인접 골격 및 근막 부착',
      actions: [`${grp} 부위의 정밀 운동 및 관절 안정화`],
      visualNote: '표층 근육을 숨기거나(H 키) X-ray 투명도를 조절하면 심부 근육의 입체 주행 경로를 선명하게 확인할 수 있습니다.',
    };
  }

  // 5. Rule-based Korean translators for systematic anatomical structures
  // Vertebrae C3..C7, T1..T12, L1..L5
  const vertMatch = cleaned.match(/^Vertebra ([CTL])(\d+)$/i);
  if (vertMatch) {
    const type = vertMatch[1].toUpperCase();
    const num = vertMatch[2];
    const typeMap: Record<string, [string, string, string]> = {
      C: ['목뼈', '경추', '머리와 목의 넓은 가동성과 회전 지원'],
      T: ['등뼈', '흉추', '갈비뼈와 관절하여 가슴우리(흉곽) 형성 및 폄 제한 가시돌기 보유'],
      L: ['허리뼈', '요추', '상체 전체 체중 지지, 두꺼운 척추몸통으로 앞뒤 굽힘·폄 중심'],
    };
    const [kNew, kOld, desc] = typeMap[type];
    return {
      id: slug,
      koNew: `제${num}${kNew} (${type}${num})`,
      koOld: `제${num}${kOld}`,
      en: cleaned,
      group: '척추',
      category: 'bone',
      origin: `척추기둥 ${kNew} 분절`,
      insertion: '위·아래 척추뼈와 추간판 및 후관절(Facet joint)로 연결',
      actions: [desc, '척수 보호 및 척추세움근 부착'],
      visualNote:
        type === 'T'
          ? '등뼈의 가시돌기는 아래로 길게 처져 있어 척추가 뒤로 과도하게 꺾이는 것(과신전)을 물리적으로 제한합니다.'
          : '위·아래 척추뼈의 곡선(만곡)을 측면(가쪽) 뷰에서 관찰해 보세요.',
    };
  }

  // Ribs & Costal cartilages
  const ribCartMatch = lower.match(/^costal cartilage of (\w+) rib$/);
  if (ribCartMatch && ORDINAL_KO[ribCartMatch[1]]) {
    const ord = ORDINAL_KO[ribCartMatch[1]];
    return {
      id: slug,
      koNew: `${ord} 갈비연골`,
      koOld: `${ord} 늑연골`,
      en: cleaned,
      group: '가슴우리',
      category: 'cartilage',
      origin: `${ord} 갈비뼈 앞쪽 끝`,
      insertion: '복장뼈(흉골) 또는 인접 갈비연골',
      actions: ['호흡 시 가슴우리의 탄력적 팽창과 수축 허용'],
      visualNote: '갈비뼈가 복장뼈에 직접 닿지 않고 유연한 연골로 이어져 숨 쉴 때 흉곽이 들릴 수 있습니다.',
    };
  }

  const ribMatch = lower.match(/^(\w+) rib$/);
  if (ribMatch && ORDINAL_KO[ribMatch[1]]) {
    const ord = ORDINAL_KO[ribMatch[1]];
    return {
      id: slug,
      koNew: `${ord} 갈비뼈`,
      koOld: `${ord} 늑골`,
      en: cleaned,
      group: '가슴우리',
      category: 'bone',
      origin: '뒤쪽 등뼈(흉추)와 갈비척추관절 형성',
      insertion: '앞쪽 갈비연골을 통해 복장뼈 연결 (11~12번은 뜬갈비뼈)',
      actions: ['심장·폐 보호', '들숨 시 양동이 손잡이처럼 위로 들려 흉곽 부피 확장'],
      visualNote: '갈비뼈는 수평이 아니라 뒤에서 앞으로 비스듬히 아래로 기울어져 있습니다.',
    };
  }

  // Metacarpals / Metatarsals
  const metaMatch = lower.match(/^(\w+) (metacarpal|metatarsal) bone$/);
  if (metaMatch && ORDINAL_KO[metaMatch[1]]) {
    const ord = ORDINAL_KO[metaMatch[1]];
    const isHand = metaMatch[2] === 'metacarpal';
    return {
      id: slug,
      koNew: `${ord} ${isHand ? '손허리뼈' : '발허리뼈'}`,
      koOld: `${ord} ${isHand ? '중수골' : '중족골'}`,
      en: cleaned,
      group: isHand ? '손뼈' : '발뼈',
      category: 'bone',
      origin: isHand ? '손등(손바닥)의 골격 기둥' : '발등 및 발아치의 앞쪽 기둥',
      insertion: isHand ? '손목뼈와 손가락 첫마디뼈 연결' : '발목뼈와 발가락 첫마디뼈 연결',
      actions: [isHand ? '손바닥 아치 및 주먹 너클(관절) 형성' : '보행 시 발 앞쪽 추진 지렛대'],
      visualNote: isHand ? '주먹을 쥘 때 튀어나오는 너클은 손가락뼈가 아니라 손허리뼈의 머리 부분입니다.' : '발아치의 탄성 지지에 기여합니다.',
    };
  }

  // Phalanges (hand/foot)
  const phalMatch = lower.match(/^(proximal|middle|distal) phalanx of (\w+) finger of (hand|foot)$/);
  if (phalMatch && ORDINAL_KO[phalMatch[2]]) {
    const segKo = phalMatch[1] === 'proximal' ? '첫마디뼈' : phalMatch[1] === 'middle' ? '중간마디뼈' : '끝마디뼈';
    const ord = ORDINAL_KO[phalMatch[2]];
    const isHand = phalMatch[3] === 'hand';
    return {
      id: slug,
      koNew: `${ord} ${isHand ? '손가락' : '발가락'} ${segKo}`,
      koOld: `${ord} ${isHand ? '수지' : '족지'} ${phalMatch[1] === 'proximal' ? '기절골' : phalMatch[1] === 'middle' ? '중절골' : '말절골'}`,
      en: cleaned,
      group: isHand ? '손뼈' : '발뼈',
      category: 'bone',
      origin: `${isHand ? '손가락' : '발가락'} 관절 분절`,
      insertion: '인접 마디뼈와 경첩관절 연결',
      actions: [isHand ? '정밀 쥐기 및 손가락 굽힘·폄' : '보행 시 지면 균형 및 밀어내기'],
      visualNote: '각 마디 관절은 단일 축 경첩관절로 움직입니다.',
    };
  }

  // Teeth
  const toothMatch = lower.match(/^(upper|lower) (medial|lateral|first|second)?\s?(incisor|canine|premolar|molar)/);
  if (toothMatch) {
    const jaw = toothMatch[1] === 'upper' ? '위' : '아래';
    const posMap: Record<string, string> = { medial: '가운데', lateral: '가쪽', first: '첫째', second: '둘째' };
    const kindMap: Record<string, string> = { incisor: '앞니', canine: '송곳니', premolar: '작은어금니', molar: '큰어금니' };
    const pos = toothMatch[2] ? posMap[toothMatch[2]] + ' ' : '';
    return {
      id: slug,
      koNew: `${jaw} ${pos}${kindMap[toothMatch[3]]}`,
      koOld: cleaned,
      en: cleaned,
      group: '머리뼈',
      category: 'bone',
      origin: `${jaw}턱뼈 치아틀(치조)`,
      insertion: '치주인대로 고정',
      actions: ['음식물 절단·저작 및 발음 보조'],
      visualNote: '입술과 볼 윤곽의 지지 곡선을 형성합니다.',
    };
  }

  // Bursae & Tendon sheaths
  if (lower.includes('bursa')) {
    return {
      id: slug,
      koNew: `윤활주머니 (${cleaned.replace(/bursa/i, '').trim()})`,
      koOld: `활액낭 (${cleaned})`,
      en: cleaned,
      group: '힘줄·윤활낭',
      category: 'bursa',
      origin: '관절·힘줄·뼈 사이 마찰 지점',
      insertion: '윤활액이 채워진 쿠션 주머니',
      actions: ['움직임 시 힘줄과 뼈 사이의 마찰 감소 및 충격 완화'],
      visualNote: '관절이 반복적으로 움직일 때 힘줄이 뼈에 쓸리지 않도록 보호하는 윤활 쿠션입니다.',
    };
  }

  if (lower.includes('tendon sheath') || lower.includes('sheath')) {
    return {
      id: slug,
      koNew: `힘줄집 (${cleaned.replace(/tendon sheath( of)?/i, '').trim()})`,
      koOld: `건초 (${cleaned})`,
      en: cleaned,
      group: '힘줄·윤활낭',
      category: 'tendon',
      origin: '손목·발목·손가락 힘줄 주행 경로',
      insertion: '힘줄을 감싸는 원통형 윤활 터널',
      actions: ['힘줄이 뼈 모서리를 꺾여 지나갈 때 마찰 없이 활주하도록 안내'],
      visualNote: '과사용 시 건초염(힘줄집 염증)이 발생하는 부위입니다.',
    };
  }

  // Fallback
  const inferredCat: AnatomyCategory = lower.includes('cartilage')
    ? 'cartilage'
    : lower.includes('tendon') || lower.includes('aponeurosis')
    ? 'tendon'
    : defaultCategory;

  return {
    id: slug,
    koNew: cleaned,
    koOld: inferredCat === 'bone' ? '골격 구조' : '세부 근육/연부조직',
    en: cleaned,
    group: inferredCat === 'bone' ? '기타 뼈대' : '세부 근육',
    category: inferredCat,
    origin: 'Z-Anatomy 3D 전신 해부 모델 구조',
    insertion: '주변 골격·근막과 해부학적 연결',
    actions: [inferredCat === 'bone' ? '구조 지지 및 근육 부착점 제공' : '국소 관절 운동 및 자세 안정화'],
    visualNote: '클릭 후 H 키로 주변 근육을 벗겨내면 이 구조가 어떤 뼈와 인접해 있는지 입체적으로 확인할 수 있습니다.',
  };
}
