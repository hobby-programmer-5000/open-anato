import {
  AnatomicalDofMap,
  MotionClipSource,
  OpenAnatoMotionClip,
} from '../types/anatomy';
import { createNeutralDofMap, DOF_BY_ID } from './articulationDb';
import { Lang } from '../i18n/types';

export function getMotionDuration(clip: OpenAnatoMotionClip): number {
  const fps = Math.max(1, clip.fps || 30);
  if (clip.frames.length <= 1) return 1 / fps;
  return (clip.frames.length - 1) / fps;
}

export function getLocalizedMotionName(clip: OpenAnatoMotionClip, lang: Lang): string {
  return clip.localizedName?.[lang] || clip.localizedName?.en || clip.name;
}

export function getLocalizedMotionDesc(clip: OpenAnatoMotionClip, lang: Lang): string {
  return clip.localizedDesc?.[lang] || clip.localizedDesc?.en || clip.description || '';
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Samples a smooth interpolated 74-DOF map from a motion clip at `timeSec`.
 * Uses Catmull-Rom cubic interpolation for smooth 60+ Hz anatomical motion from 24-30 FPS mocap.
 */
export function sampleMotionClipDofs(
  clip: OpenAnatoMotionClip,
  timeSec: number,
  options: { loop?: boolean; mirrored?: boolean } = {}
): AnatomicalDofMap {
  const { loop = true, mirrored = false } = options;
  const base = createNeutralDofMap();
  const n = clip.frames.length;
  if (n === 0 || clip.dofIds.length === 0) return base;

  const fps = Math.max(1, clip.fps || 30);
  const duration = getMotionDuration(clip);

  let t = timeSec;
  if (loop && duration > 0) {
    t = ((t % duration) + duration) % duration;
  } else {
    t = Math.max(0, Math.min(duration, t));
  }

  const exactFrame = t * fps;
  const i1 = Math.min(n - 1, Math.max(0, Math.floor(exactFrame)));
  const frac = Math.max(0, Math.min(1, exactFrame - i1));

  const idx = (k: number) => {
    if (loop && n > 1) return ((k % n) + n) % n;
    return Math.max(0, Math.min(n - 1, k));
  };

  const f0 = clip.frames[idx(i1 - 1)];
  const f1 = clip.frames[i1];
  const f2 = clip.frames[idx(i1 + 1)];
  const f3 = clip.frames[idx(i1 + 2)];

  const rawMap: AnatomicalDofMap = { ...base };
  for (let c = 0; c < clip.dofIds.length; c++) {
    const id = clip.dofIds[c];
    if (!(id in rawMap)) continue;
    const v1 = f1[c] ?? rawMap[id];
    const v2 = f2[c] ?? v1;
    // Use smooth Catmull-Rom unless there's an angle wrap jump > 120 deg (e.g., body_yaw -180 <-> +180)
    if (Math.abs(v2 - v1) > 120) {
      rawMap[id] = frac < 0.5 ? v1 : v2;
    } else if (n >= 4) {
      const v0 = f0[c] ?? v1;
      const v3 = f3[c] ?? v2;
      if (Math.abs(v1 - v0) > 120 || Math.abs(v3 - v2) > 120) {
        rawMap[id] = v1 + (v2 - v1) * frac;
      } else {
        rawMap[id] = catmullRom(v0, v1, v2, v3, frac);
      }
    } else {
      rawMap[id] = v1 + (v2 - v1) * frac;
    }
  }

  if (!mirrored) return rawMap;

  const out: AnatomicalDofMap = { ...rawMap };
  for (const [id, def] of Object.entries(DOF_BY_ID)) {
    if (def.mirrorId) {
      const srcVal = rawMap[def.mirrorId] ?? def.defaultVal;
      out[id] = srcVal * (def.mirrorSign ?? 1);
    }
  }
  return out;
}

const VALID_SOURCES = new Set<MotionClipSource>([
  'builtin',
  'nvidia-kimodo',
  'nvidia-gem-x',
  'rtmw3d',
  'custom',
]);

function normalizeSingleClip(obj: Record<string, unknown>, fallbackName: string, index: number): OpenAnatoMotionClip | null {
  const fpsRaw = Number(obj.fps);
  const fps = Number.isFinite(fpsRaw) && fpsRaw > 0 && fpsRaw <= 240 ? fpsRaw : 30;
  const rawFrames = obj.frames;
  if (!Array.isArray(rawFrames) || rawFrames.length === 0) return null;

  let dofIds: string[] = [];
  let frames: number[][] = [];

  // Format A (compact matrix): { dofIds: string[], frames: number[][] }
  if (Array.isArray(obj.dofIds) && Array.isArray(rawFrames[0])) {
    const rawDofIds = (obj.dofIds as unknown[]).map((x) => String(x));
    const keepIndices: number[] = [];
    for (let i = 0; i < rawDofIds.length; i++) {
      if (rawDofIds[i] in DOF_BY_ID) {
        keepIndices.push(i);
        dofIds.push(rawDofIds[i]);
      }
    }
    if (dofIds.length === 0) return null;
    for (const row of rawFrames) {
      if (!Array.isArray(row)) continue;
      const cleanRow: number[] = [];
      for (let j = 0; j < keepIndices.length; j++) {
        const val = Number(row[keepIndices[j]]);
        const def = DOF_BY_ID[dofIds[j]];
        cleanRow.push(Number.isFinite(val) ? val : def.defaultVal);
      }
      frames.push(cleanRow);
    }
  } else if (typeof rawFrames[0] === 'object' && rawFrames[0] !== null && !Array.isArray(rawFrames[0])) {
    // Format B (verbose frame objects): { frames: Array<Record<string, number>> }
    const keySet = new Set<string>();
    for (const f of rawFrames) {
      if (f && typeof f === 'object') {
        for (const k of Object.keys(f as Record<string, unknown>)) {
          if (k in DOF_BY_ID) keySet.add(k);
        }
      }
    }
    dofIds = Array.from(keySet);
    if (dofIds.length === 0) return null;
    for (const f of rawFrames) {
      if (!f || typeof f !== 'object') continue;
      const rec = f as Record<string, unknown>;
      frames.push(
        dofIds.map((id) => {
          const val = Number(rec[id]);
          return Number.isFinite(val) ? val : DOF_BY_ID[id].defaultVal;
        })
      );
    }
  } else {
    return null;
  }

  if (frames.length === 0) return null;

  const rawSource = typeof obj.source === 'string' ? obj.source : 'custom';
  const source: MotionClipSource = VALID_SOURCES.has(rawSource as MotionClipSource)
    ? (rawSource as MotionClipSource)
    : 'custom';

  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim()
      : `${fallbackName}${index > 0 ? ` #${index + 1}` : ''}`;

  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : `imported-${Date.now()}-${index}`;

  const clip: OpenAnatoMotionClip = {
    schema: 'openanato-motion-v1',
    id,
    name,
    source,
    fps,
    dofIds,
    frames,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
  };

  if (typeof obj.description === 'string') clip.description = obj.description;
  if (typeof obj.prompt === 'string') clip.prompt = obj.prompt;
  if (typeof obj.videoRef === 'string') clip.videoRef = obj.videoRef;
  if (typeof obj.license === 'string') clip.license = obj.license;
  if (Array.isArray(obj.footContacts)) {
    clip.footContacts = obj.footContacts as number[][];
  }

  return clip;
}

/**
 * Parses an imported JSON payload (single clip, array of clips, or `{ clips: [...] }`)
 * generated by Colab NVIDIA Kimodo / GEM-X / RTMW3D or exported from OpenAnato.
 */
export function parseOpenAnatoMotionJson(raw: unknown, fallbackName = 'Imported Motion'): OpenAnatoMotionClip[] {
  const candidates: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).clips)
      ? ((raw as Record<string, unknown>).clips as unknown[])
      : [raw];

  const clips: OpenAnatoMotionClip[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c || typeof c !== 'object' || Array.isArray(c)) continue;
    const normalized = normalizeSingleClip(c as Record<string, unknown>, fallbackName, i);
    if (normalized) clips.push(normalized);
  }
  return clips;
}

export function serializeMotionClip(clip: OpenAnatoMotionClip): string {
  const roundedFrames = clip.frames.map((row) =>
    row.map((v) => Math.round(v * 10) / 10)
  );
  const out: OpenAnatoMotionClip = {
    schema: 'openanato-motion-v1',
    id: clip.id,
    name: clip.name,
    description: clip.description,
    source: clip.source,
    fps: clip.fps,
    dofIds: clip.dofIds,
    frames: roundedFrames,
    prompt: clip.prompt,
    videoRef: clip.videoRef,
    license: clip.license,
    createdAt: clip.createdAt ?? new Date().toISOString(),
  };
  return JSON.stringify(out, null, 2);
}

// ===================== BUILT-IN BIOMECHANICAL MOTION CYCLES (30 FPS) =====================

function buildProceduralMotion(
  spec: {
    id: string;
    name: string;
    localizedName: Record<Lang, string>;
    localizedDesc: Record<Lang, string>;
    fps: number;
    durationSec: number;
    dofIds: string[];
  },
  evalFrame: (phase01: number) => Record<string, number>
): OpenAnatoMotionClip {
  const numFrames = Math.max(2, Math.round(spec.durationSec * spec.fps) + 1);
  const frames: number[][] = [];
  for (let i = 0; i < numFrames; i++) {
    const phase = i / (numFrames - 1);
    const vals = evalFrame(phase);
    frames.push(
      spec.dofIds.map((id) => {
        const raw = vals[id] ?? DOF_BY_ID[id]?.defaultVal ?? 0;
        return Math.round(raw * 10) / 10;
      })
    );
  }
  return {
    schema: 'openanato-motion-v1',
    id: spec.id,
    name: spec.name,
    localizedName: spec.localizedName,
    description: spec.localizedDesc.ko,
    localizedDesc: spec.localizedDesc,
    source: 'builtin',
    fps: spec.fps,
    dofIds: spec.dofIds,
    frames,
    license: 'CC0-1.0 (OpenAnato Procedural Biomechanics)',
  };
}

const smoothWave = (p: number) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p);

export const BUILTIN_ARTICULATION_MOTIONS: OpenAnatoMotionClip[] = [
  // 1. Biceps Curl Full Cycle (concentric bulging + eccentric thinning + supination/pronation)
  buildProceduralMotion(
    {
      id: 'builtin-biceps-curl',
      name: 'Biceps Curl Biomechanics Cycle',
      localizedName: {
        ko: '바이셉스 컬 · 이두근 수축/이완',
        en: 'Biceps Curl · Concentric/Eccentric',
        ja: 'バイセップスカール（上腕二頭筋収縮）',
        zh: '肱二头肌弯举 · 向心/离心循环',
        es: 'Curl de bíceps · Concéntrico/Excéntrico',
      },
      localizedDesc: {
        ko: '팔꿈치 10°→138° 굽힘과 노뼈 뒤침 연동 · 이두근 근복 팽창과 삼두근 이완 실시간 관찰',
        en: '10°→138° elbow flexion + supination coupling · observe live biceps belly bulge & triceps stretch',
        ja: '肘10°→138°屈曲＋前腕回外連動・上腕二頭筋の筋腹膨隆と三頭筋伸長を観察',
        zh: '肘部10°→138°屈曲联动前臂旋后，实时观察肱二头肌肌腹隆起与三头肌拉长',
        es: 'Flexión de codo 10°→138° + supinación · abultamiento del bíceps y estiramiento del tríceps',
      },
      fps: 30,
      durationSec: 3.2,
      dofIds: [
        'sh_flex_l', 'sh_flex_r', 'sh_abd_l', 'sh_abd_r', 'sh_rot_l', 'sh_rot_r',
        'elbow_flex_l', 'elbow_flex_r', 'forearm_pron_l', 'forearm_pron_r',
        'wrist_flex_l', 'wrist_flex_r', 'fingers_curl_l', 'fingers_curl_r',
        'thumb_opp_l', 'thumb_opp_r', 'thumb_flex_l', 'thumb_flex_r',
        'lumbar_flex', 'thoracic_flex',
      ],
    },
    (p) => {
      const w = smoothWave(p);
      const wSlow = Math.pow(w, 0.85);
      return {
        sh_flex_l: 6 + 18 * wSlow,
        sh_flex_r: 6 + 18 * wSlow,
        sh_abd_l: 8 + 4 * w,
        sh_abd_r: 8 + 4 * w,
        sh_rot_l: 8 + 12 * w,
        sh_rot_r: 8 + 12 * w,
        elbow_flex_l: 10 + 128 * w,
        elbow_flex_r: 10 + 128 * w,
        forearm_pron_l: -10 - 75 * w,
        forearm_pron_r: -10 - 75 * w,
        wrist_flex_l: 6 + 10 * w,
        wrist_flex_r: 6 + 10 * w,
        fingers_curl_l: 78 + 14 * w,
        fingers_curl_r: 78 + 14 * w,
        thumb_opp_l: 62,
        thumb_opp_r: 62,
        thumb_flex_l: 48,
        thumb_flex_r: 48,
        lumbar_flex: -4 - 4 * w,
        thoracic_flex: -4 - 3 * w,
      };
    }
  ),

  // 2. Overhead Press (2:1 Scapulohumeral Rhythm)
  buildProceduralMotion(
    {
      id: 'builtin-overhead-press',
      name: 'Overhead Press (2:1 Scapulohumeral)',
      localizedName: {
        ko: '오버헤드 프레스 (2:1 견갑상완리듬)',
        en: 'Overhead Press (2:1 Scapular Rhythm)',
        ja: 'オーバーヘッドプレス（肩甲上腕リズム）',
        zh: '过头推举（2:1 肩肱节律）',
        es: 'Press militar (Ritmo escapulohumeral 2:1)',
      },
      localizedDesc: {
        ko: '어깨 78°→166° 벌림 시 쇄골 V자 거상 · 견갑골 위쪽돌림 · 삼각근/대흉근/삼두근 협응',
        en: '78°→166° shoulder abduction with automatic clavicle/scapula 2:1 rhythm & deltoid/triceps drive',
        ja: '肩78°→166°外転での鎖骨・肩甲骨2:1連動と三角筋・上腕三頭筋の協調',
        zh: '肩部78°→166°外展联动锁骨与肩胛骨2:1上回旋，观察三角肌与肱三头肌协同',
        es: 'Abducción de hombro 78°→166° con ritmo 2:1 clavícula-escápula y deltoides/tríceps',
      },
      fps: 30,
      durationSec: 3.6,
      dofIds: [
        'sh_flex_l', 'sh_flex_r', 'sh_abd_l', 'sh_abd_r', 'sh_rot_l', 'sh_rot_r',
        'elbow_flex_l', 'elbow_flex_r', 'forearm_pron_l', 'forearm_pron_r',
        'wrist_flex_l', 'wrist_flex_r', 'fingers_curl_l', 'fingers_curl_r',
        'thumb_opp_l', 'thumb_opp_r', 'thoracic_flex', 'lumbar_flex', 'neck_flex',
      ],
    },
    (p) => {
      const w = smoothWave(p);
      return {
        sh_flex_l: 18 - 10 * w,
        sh_flex_r: 18 - 10 * w,
        sh_abd_l: 78 + 88 * w,
        sh_abd_r: 78 + 88 * w,
        sh_rot_l: 62 - 14 * w,
        sh_rot_r: 62 - 14 * w,
        elbow_flex_l: 105 - 97 * w,
        elbow_flex_r: 105 - 97 * w,
        forearm_pron_l: 35,
        forearm_pron_r: 35,
        wrist_flex_l: -16 + 10 * w,
        wrist_flex_r: -16 + 10 * w,
        fingers_curl_l: 84,
        fingers_curl_r: 84,
        thumb_opp_l: 65,
        thumb_opp_r: 65,
        thoracic_flex: -4 - 6 * w,
        lumbar_flex: -3 - 5 * w,
        neck_flex: -4 - 8 * w,
      };
    }
  ),

  // 3. Full Deep Squat (Hip-Knee-Ankle Kinetic Chain)
  buildProceduralMotion(
    {
      id: 'builtin-deep-squat',
      name: 'Deep Squat Kinetic Chain',
      localizedName: {
        ko: '풀 스쿼트 · 하체 복합 역학',
        en: 'Deep Squat · Lower-Body Chain',
        ja: 'フルスクワット（下肢運動連鎖）',
        zh: '深蹲 · 下肢复合动力学链',
        es: 'Sentadilla profunda · Cadena inferior',
      },
      localizedDesc: {
        ko: '고관절 115° · 무릎 120° · 발목 발등굽힘 28° 동시 협응과 대퇴사두근·대둔근 신장/수축',
        en: 'Synchronized 115° hip, 120° knee & 28° ankle dorsiflexion with quadriceps & glute strain',
        ja: '股関節115°・膝120°・足首背屈28°の協調と大腿四頭筋・大臀筋の収縮伸長',
        zh: '髋115°·膝120°·踝背屈28°同步联动，观察股四头肌与臀大肌拉长收缩',
        es: 'Cadera 115° · rodilla 120° · dorsiflexión 28° con cuádriceps y glúteos en tiempo real',
      },
      fps: 30,
      durationSec: 3.6,
      dofIds: [
        'pelvis_tilt', 'lumbar_flex', 'thoracic_flex', 'neck_flex',
        'sh_flex_l', 'sh_flex_r', 'sh_abd_l', 'sh_abd_r', 'elbow_flex_l', 'elbow_flex_r', 'forearm_pron_l', 'forearm_pron_r',
        'hip_flex_l', 'hip_flex_r', 'hip_abd_l', 'hip_abd_r', 'hip_rot_l', 'hip_rot_r',
        'knee_flex_l', 'knee_flex_r', 'ankle_flex_l', 'ankle_flex_r',
      ],
    },
    (p) => {
      const w = smoothWave(p);
      return {
        pelvis_tilt: 6 + 22 * w,
        lumbar_flex: 4 + 14 * w,
        thoracic_flex: 2 + 8 * w,
        neck_flex: -4 - 14 * w,
        sh_flex_l: 12 + 76 * w,
        sh_flex_r: 12 + 76 * w,
        sh_abd_l: 8 + 4 * w,
        sh_abd_r: 8 + 4 * w,
        elbow_flex_l: 12 + 8 * w,
        elbow_flex_r: 12 + 8 * w,
        forearm_pron_l: 0,
        forearm_pron_r: 0,
        hip_flex_l: 6 + 109 * w,
        hip_flex_r: 6 + 109 * w,
        hip_abd_l: 10 + 10 * w,
        hip_abd_r: 10 + 10 * w,
        hip_rot_l: 10 + 8 * w,
        hip_rot_r: 10 + 8 * w,
        knee_flex_l: 6 + 114 * w,
        knee_flex_r: 6 + 114 * w,
        ankle_flex_l: 2 + 26 * w,
        ankle_flex_r: 2 + 26 * w,
      };
    }
  ),

  // 4. Prone Push-Up Cycle
  buildProceduralMotion(
    {
      id: 'builtin-pushup',
      name: 'Prone Push-Up Mechanics',
      localizedName: {
        ko: '엎드림 푸시업 · 대흉근/삼두근',
        en: 'Prone Push-Up · Pecs & Triceps',
        ja: '腕立て伏せ（大胸筋・上腕三頭筋）',
        zh: '俯卧撑 · 胸大肌/肱三头肌力学',
        es: 'Flexiones prono · Pectoral y tríceps',
      },
      localizedDesc: {
        ko: '엎드림(body_pitch 82°→90°) + 손목 70° 폄 + 발가락 MTP 65° 폄 · 대흉근·삼두근 왕복',
        en: 'Prone plank (body_pitch 82°→90°), wrist 70° ext & toe MTP 65° ext cycling pectoralis & triceps',
        ja: '腹臥位＋手首70°背屈＋足趾65°伸展での大胸筋・上腕三頭筋サイクル',
        zh: '俯卧平板支撑（腕伸70°·足趾伸65°）循环驱动胸大肌与肱三头肌',
        es: 'Plancha prono (muñeca 70° · dedos pie 65°) alternando pectoral mayor y tríceps',
      },
      fps: 30,
      durationSec: 3.0,
      dofIds: [
        'body_pitch', 'neck_flex', 'lumbar_flex', 'thoracic_flex',
        'sh_flex_l', 'sh_flex_r', 'sh_abd_l', 'sh_abd_r', 'sh_rot_l', 'sh_rot_r',
        'elbow_flex_l', 'elbow_flex_r', 'forearm_pron_l', 'forearm_pron_r',
        'wrist_flex_l', 'wrist_flex_r', 'ankle_flex_l', 'ankle_flex_r',
        'toes_ext_l', 'toes_ext_r',
      ],
    },
    (p) => {
      const w = smoothWave(p); // 0 = top plank, 1 = bottom chest near floor
      return {
        body_pitch: 74 + 14 * w,
        neck_flex: -24 - 8 * w,
        lumbar_flex: -4,
        thoracic_flex: 4 - 6 * w,
        sh_flex_l: 78 - 54 * w,
        sh_flex_r: 78 - 54 * w,
        sh_abd_l: 14 + 34 * w,
        sh_abd_r: 14 + 34 * w,
        sh_rot_l: -8 - 10 * w,
        sh_rot_r: -8 - 10 * w,
        elbow_flex_l: 10 + 96 * w,
        elbow_flex_r: 10 + 96 * w,
        forearm_pron_l: 70,
        forearm_pron_r: 70,
        wrist_flex_l: -68 + 14 * w,
        wrist_flex_r: -68 + 14 * w,
        ankle_flex_l: 16 - 4 * w,
        ankle_flex_r: 16 - 4 * w,
        toes_ext_l: 65,
        toes_ext_r: 65,
      };
    }
  ),

  // 5. Natural Human Walking Gait Cycle (Full-Body Reciprocal Kinematics)
  buildProceduralMotion(
    {
      id: 'builtin-walking-gait',
      name: 'Natural Human Gait Cycle',
      localizedName: {
        ko: '자연 보행 사이클 (Gait Cycle)',
        en: 'Natural Walking Gait Cycle',
        ja: '自然歩行サイクル（ガイト運動学）',
        zh: '自然步态周期（全身交互摆动）',
        es: 'Ciclo de marcha humana natural',
      },
      localizedDesc: {
        ko: '입각기·유각기 보행 역학: 골반/흉추 반대 회전, 고관절·무릎·발목 추진기 및 팔 진자 연동',
        en: 'Stance/swing gait kinematics: counter-rotating pelvis & thorax, push-off ankle & arm swing',
        ja: '立脚期・遊脚期の歩行運動学：骨盤と胸郭の逆回旋、足関節蹴り出しと腕振り',
        zh: '支撑期/摆动期步态动力学：骨盆胸廓反向扭转、踝跖屈蹬伸与双臂交互摆动',
        es: 'Cinemática de marcha: contrarrotación pélvica/torácica, despegue plantar y balanceo de brazos',
      },
      fps: 30,
      durationSec: 1.4,
      dofIds: [
        'pelvis_rot', 'pelvis_obliq', 'pelvis_tilt',
        'lumbar_rot', 'thoracic_rot', 'thoracic_flex',
        'sh_flex_l', 'sh_flex_r', 'sh_abd_l', 'sh_abd_r',
        'elbow_flex_l', 'elbow_flex_r', 'forearm_pron_l', 'forearm_pron_r',
        'hip_flex_l', 'hip_flex_r', 'hip_abd_l', 'hip_abd_r',
        'knee_flex_l', 'knee_flex_r',
        'ankle_flex_l', 'ankle_flex_r',
        'toes_ext_l', 'toes_ext_r',
      ],
    },
    (p) => {
      const aL = 2 * Math.PI * p;
      const aR = aL + Math.PI;
      const sinL = Math.sin(aL);
      const sinR = Math.sin(aR);
      const kneeFromPhase = (ang: number) => {
        // Primary swing-phase knee flexion (~58°) + gentle stance loading response (~14°)
        const swing = Math.max(0, Math.sin(ang - 0.55));
        const stance = Math.max(0, Math.sin(ang + 1.8)) * 0.25;
        return 6 + 52 * Math.pow(swing, 1.35) + 14 * stance;
      };
      const ankleFromPhase = (ang: number) => {
        // Push-off plantarflexion (-22°) followed by swing dorsiflexion (+12°)
        return 12 * Math.sin(ang - 0.8) - 10 * Math.max(0, -Math.sin(ang + 0.3));
      };
      const toePush = (ang: number) => Math.max(0, -Math.sin(ang + 0.35)) * 38;
      return {
        pelvis_rot: 8 * sinL,
        pelvis_obliq: 4 * Math.cos(aL),
        pelvis_tilt: 6 + 2 * Math.cos(2 * aL),
        lumbar_rot: -5 * sinL,
        thoracic_rot: -9 * sinL,
        thoracic_flex: 4,
        sh_flex_l: -24 * sinL + 4,
        sh_flex_r: -24 * sinR + 4,
        sh_abd_l: 7,
        sh_abd_r: 7,
        elbow_flex_l: 18 + 18 * Math.max(0, -sinL),
        elbow_flex_r: 18 + 18 * Math.max(0, -sinR),
        forearm_pron_l: 0,
        forearm_pron_r: 0,
        hip_flex_l: 28 * sinL + 8,
        hip_flex_r: 28 * sinR + 8,
        hip_abd_l: 3 + 3 * Math.cos(aL),
        hip_abd_r: 3 + 3 * Math.cos(aR),
        knee_flex_l: kneeFromPhase(aL),
        knee_flex_r: kneeFromPhase(aR),
        ankle_flex_l: ankleFromPhase(aL),
        ankle_flex_r: ankleFromPhase(aR),
        toes_ext_l: toePush(aL),
        toes_ext_r: toePush(aR),
      };
    }
  ),
];
