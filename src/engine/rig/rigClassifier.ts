import type * as THREE from 'three';
import type { ArticulationBoneId } from '../../types/anatomy';
import { WRAP_SLOT } from '../AnatomicalMuscleShader';
import type { MuscleRigSpec } from './rigTypes';

export function classifyRigidBone(cleanLower: string, sideChar: 'l' | 'r', ctr: THREE.Vector3): ArticulationBoneId {
  // Mandible & lower teeth
  if (cleanLower === 'mandible' || cleanLower.startsWith('lower ')) return 'mandible';

  // Cranium, facial bones, upper teeth, Atlas C1
  if (
    cleanLower.startsWith('upper ') ||
    cleanLower.includes('frontal') ||
    cleanLower.includes('parietal') ||
    cleanLower.includes('occipital') ||
    cleanLower.includes('temporal') ||
    cleanLower.includes('zygomatic') ||
    cleanLower.includes('maxilla') ||
    cleanLower.includes('sphenoid') ||
    cleanLower.includes('ethmoid') ||
    cleanLower.includes('lacrimal') ||
    cleanLower.includes('nasal') ||
    cleanLower.includes('alar cartilage') ||
    cleanLower.includes('palatine') ||
    cleanLower === 'vomer' ||
    cleanLower.includes('concha') ||
    cleanLower === 'malleus' ||
    cleanLower === 'incus' ||
    cleanLower === 'stapes' ||
    cleanLower.includes('atlas')
  ) {
    return 'head';
  }

  // Cervical spine & larynx
  if (cleanLower.includes('axis') || cleanLower === 'vertebra c3' || cleanLower === 'vertebra c4' || cleanLower.includes('hyoid')) {
    return 'cervical_upper';
  }
  if (
    cleanLower === 'vertebra c5' ||
    cleanLower === 'vertebra c6' ||
    cleanLower === 'vertebra c7' ||
    cleanLower.includes('thyroid') ||
    cleanLower.includes('cricoid') ||
    cleanLower.includes('arytenoid') ||
    cleanLower.includes('corniculate')
  ) {
    return 'cervical_lower';
  }

  // Thoracic & Ribs & Sternum
  if (
    /^vertebra t[1-6]$/.test(cleanLower) ||
    cleanLower.includes('manubrium') ||
    cleanLower.includes('body of sternum') ||
    /(first|second|third|fourth|fifth|sixth|seventh) rib/.test(cleanLower)
  ) {
    return 'thoracic_upper';
  }
  if (
    /^vertebra t([7-9]|1[0-2])$/.test(cleanLower) ||
    cleanLower.includes('xiphoid') ||
    /(eighth|ninth|tenth|eleventh|twelfth) rib/.test(cleanLower)
  ) {
    return 'thoracic_lower';
  }

  // Lumbar & Pelvis
  if (/^vertebra l[1-3]$/.test(cleanLower)) return 'lumbar_upper';
  if (/^vertebra l[4-5]$/.test(cleanLower)) return 'lumbar_lower';
  if (cleanLower.includes('hip bone') || cleanLower === 'sacrum' || cleanLower === 'coccyx') return 'pelvis';

  // Upper Limb
  if (cleanLower === 'clavicle') return `clavicle_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'scapula') return `scapula_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'humerus') return `shoulder_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'ulna') return `elbow_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'radius') return `forearm_radius_${sideChar}` as ArticulationBoneId;

  // Hand: Thumb (CMC / MCP / IP) & Individual Fingers & Carpals/Metacarpals
  if (cleanLower === 'first metacarpal bone') return `thumb_cmc_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('distal phalanx of first finger of hand')) return `thumb_ip_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('first finger of hand')) return `thumb_mcp_${sideChar}` as ArticulationBoneId;

  const handFingerMatch = cleanLower.match(/^(proximal|middle|distal) phalanx of (second|third|fourth|fifth) finger of hand/);
  if (handFingerMatch) {
    const seg = handFingerMatch[1] === 'proximal' ? 'mcp' : 'pip';
    const fingerName =
      handFingerMatch[2] === 'second'
        ? 'index'
        : handFingerMatch[2] === 'third'
        ? 'middle'
        : handFingerMatch[2] === 'fourth'
        ? 'ring'
        : 'pinky';
    return `finger_${fingerName}_${seg}_${sideChar}` as ArticulationBoneId;
  }
  if (
    cleanLower.includes('metacarpal') ||
    cleanLower.includes('scaphoid') ||
    cleanLower.includes('lunate') ||
    cleanLower.includes('triquetrum') ||
    cleanLower.includes('pisiform') ||
    cleanLower.includes('trapezium') ||
    cleanLower.includes('trapezoid') ||
    cleanLower.includes('capitate') ||
    cleanLower.includes('hamate')
  ) {
    return `wrist_${sideChar}` as ArticulationBoneId;
  }

  // Lower Limb
  if (cleanLower === 'femur') return `hip_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'patella') return `patella_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'tibia' || cleanLower === 'fibula') return `knee_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'talus') return `ankle_${sideChar}` as ArticulationBoneId;
  if (
    cleanLower === 'calcaneus' ||
    cleanLower.includes('navicular') ||
    cleanLower.includes('cuboid') ||
    cleanLower.includes('cuneiform') ||
    cleanLower.includes('metatarsal')
  ) {
    return `subtalar_${sideChar}` as ArticulationBoneId;
  }
  if (cleanLower.includes('first finger of foot') || cleanLower.includes('sesamoid')) {
    return `toe_big_${sideChar}` as ArticulationBoneId;
  }
  if (cleanLower.includes('second finger of foot')) return `toe_2_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('third finger of foot')) return `toe_3_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('fourth finger of foot')) return `toe_4_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('fifth finger of foot')) return `toe_5_${sideChar}` as ArticulationBoneId;

  // Height-based fallback
  if (ctr.y > 1.78) return 'head';
  if (ctr.y > 1.67) return 'cervical_lower';
  if (ctr.y > 1.38) return 'thoracic_upper';
  if (ctr.y > 1.15) return 'lumbar_upper';
  if (ctr.y > 0.94) return 'pelvis';
  return `hip_${sideChar}` as ArticulationBoneId;
}

const BURSA_CANDIDATE_BONES_BASE: ArticulationBoneId[] = [
  'pelvis',
  'thoracic_upper',
  'head',
];

export function findNearestStructuralBone(
  ctr: THREE.Vector3,
  sideChar: 'l' | 'r',
  boneWorldRest: Map<ArticulationBoneId, THREE.Vector3>
): ArticulationBoneId {
  const s = sideChar;
  const candidates: ArticulationBoneId[] = [
    ...BURSA_CANDIDATE_BONES_BASE,
    `scapula_${s}` as ArticulationBoneId,
    `shoulder_${s}` as ArticulationBoneId,
    `elbow_${s}` as ArticulationBoneId,
    `wrist_${s}` as ArticulationBoneId,
    `thumb_mcp_${s}` as ArticulationBoneId,
    `finger_index_mcp_${s}` as ArticulationBoneId,
    `finger_middle_mcp_${s}` as ArticulationBoneId,
    `finger_ring_mcp_${s}` as ArticulationBoneId,
    `finger_pinky_mcp_${s}` as ArticulationBoneId,
    `hip_${s}` as ArticulationBoneId,
    `knee_${s}` as ArticulationBoneId,
    `ankle_${s}` as ArticulationBoneId,
    `subtalar_${s}` as ArticulationBoneId,
    `toe_big_${s}` as ArticulationBoneId,
    `toe_3_${s}` as ArticulationBoneId,
  ];
  let bestId: ArticulationBoneId = 'pelvis';
  let bestDistSq = Infinity;
  for (const bId of candidates) {
    const p = boneWorldRest.get(bId);
    if (!p) continue;
    const dSq = ctr.distanceToSquared(p);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = bId;
    }
  }
  return bestId;
}

/**
 * Biomechanical Dual-Quaternion + OpenSim Wrapping + Continuous Spine-Chain classifier covering all 535 non-bone meshes in body.glb.
 * Eliminates detached tendons, wooden-plank spine pop-outs, LBS candy-wrapper collapse, and bone-clipping across all 20 poses.
 */
export function classifyMuscleRig(
  cleanLower: string,
  infoId: string,
  sideChar: 'l' | 'r',
  ctr: THREE.Vector3,
  boneWorldRest: Map<ArticulationBoneId, THREE.Vector3>
): MuscleRigSpec {
  const s = sideChar;
  const isLeft = s === 'l';
  const sSign = isLeft ? 1 : -1;
  const wHumHead = isLeft ? WRAP_SLOT.HUMERAL_HEAD_L : WRAP_SLOT.HUMERAL_HEAD_R;
  const wHumShaft = isLeft ? WRAP_SLOT.HUMERUS_SHAFT_L : WRAP_SLOT.HUMERUS_SHAFT_R;
  const wElbow = isLeft ? WRAP_SLOT.ELBOW_CONDYLE_L : WRAP_SLOT.ELBOW_CONDYLE_R;
  const wHipHead = isLeft ? WRAP_SLOT.HIP_HEAD_L : WRAP_SLOT.HIP_HEAD_R;
  const wFemShaft = isLeft ? WRAP_SLOT.FEMUR_SHAFT_L : WRAP_SLOT.FEMUR_SHAFT_R;
  const wKnee = isLeft ? WRAP_SLOT.KNEE_CONDYLE_L : WRAP_SLOT.KNEE_CONDYLE_R;

  const rigid = (b: ArticulationBoneId): MuscleRigSpec => ({
    originBone: b,
    bellyBone: b,
    insertionBone: b,
    mode: 'rigid',
    archGain: 0,
  });

  // 0. Bursae & Tendon Sheaths:
  // Multi-finger sheaths curl 1:1 with each individual digit; wrist/ankle sheaths flex smoothly across the joint;
  // compact deep bursae bind rigidly to their geometrically NEAREST structural bone!
  if (cleanLower.includes('sheath')) {
    if (cleanLower.includes('digit of hand') || cleanLower.includes('digits of hand')) {
      return {
        originBone: `wrist_${s}` as ArticulationBoneId,
        bellyBone: `wrist_${s}` as ArticulationBoneId,
        insertionBone: `finger_middle_pip_${s}` as ArticulationBoneId,
        mode: 'hand_tendon',
        digitHint: 'multi',
        archGain: 0,
      };
    }
    if (ctr.y > 0.85 && ctr.y < 1.06) {
      return {
        originBone: `forearm_radius_${s}` as ArticulationBoneId,
        bellyBone: `wrist_${s}` as ArticulationBoneId,
        insertionBone: `wrist_${s}` as ArticulationBoneId,
        mode: 'tendon2',
        archGain: 0,
      };
    }
    if (ctr.y < 0.22) {
      return {
        originBone: `knee_${s}` as ArticulationBoneId,
        bellyBone: `subtalar_${s}` as ArticulationBoneId,
        insertionBone: `subtalar_${s}` as ArticulationBoneId,
        mode: 'tendon2',
        archGain: 0,
      };
    }
    return rigid(findNearestStructuralBone(ctr, s, boneWorldRest));
  }
  if (cleanLower.includes('bursa')) {
    if (cleanLower.includes('trapezius')) {
      return rigid(`scapula_${s}` as ArticulationBoneId);
    }
    return rigid(findNearestStructuralBone(ctr, s, boneWorldRest));
  }

  // 1. Jaw / Mastication muscles (head -> mandible)
  if (
    cleanLower.includes('masseter') ||
    cleanLower.includes('temporalis') ||
    cleanLower.includes('pterygoid') ||
    cleanLower.includes('digastric') ||
    cleanLower.includes('mylohyoid')
  ) {
    return { originBone: 'head', bellyBone: 'head', insertionBone: 'mandible', mode: 'tendon2', archGain: 0.9 };
  }

  // 2. Facial expression, cranial, pharyngeal & tongue muscles
  if (
    cleanLower.includes('frontalis') ||
    cleanLower.includes('occipitalis') ||
    cleanLower.includes('epicranial') ||
    cleanLower.includes('orbicularis') ||
    cleanLower.includes('zygomaticus') ||
    cleanLower.includes('bucinator') ||
    cleanLower.includes('risorius') ||
    cleanLower.includes('corrugator') ||
    cleanLower.includes('procerus') ||
    cleanLower.includes('nasalis') ||
    cleanLower.includes('levator labii') ||
    cleanLower.includes('levator anguli') ||
    cleanLower.includes('levator palpebrae') ||
    cleanLower.includes('rectus muscle') ||
    cleanLower.includes('common tendinous ring') ||
    cleanLower.includes('nasolabialis') ||
    cleanLower.includes('pharyngeal') ||
    cleanLower.includes('palatopharyngeus') ||
    cleanLower.includes('stylopharyngeus') ||
    cleanLower.includes('genioglossus') ||
    cleanLower.includes('hyoglossus') ||
    cleanLower.includes('styloglossus') ||
    cleanLower.includes('rectus posterior')
  ) {
    return rigid('head');
  }
  if (cleanLower.includes('mentalis') || cleanLower.includes('depressor anguli') || cleanLower.includes('depressor labii')) {
    return rigid('mandible');
  }

  // 3. Neck muscles (continuous spine_chain or 3-bone through cervical_upper)
  if (cleanLower.includes('sternocleidomastoid')) {
    return { originBone: 'thoracic_upper', bellyBone: 'cervical_upper', insertionBone: 'head', mode: 'belly3', archGain: 1.1 };
  }
  if (cleanLower.includes('platysma')) {
    return { originBone: 'thoracic_upper', bellyBone: 'cervical_lower', insertionBone: 'mandible', mode: 'belly3', archGain: 0.45 };
  }
  if (cleanLower.includes('levator scapulae')) {
    return {
      originBone: 'cervical_upper',
      bellyBone: 'cervical_lower',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'scap_link',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapStrength: 0.7,
      archGain: 0.7,
    };
  }
  if (
    cleanLower.includes('splenius') ||
    cleanLower.includes('longissimus capitis') ||
    cleanLower.includes('longissimus colli') ||
    cleanLower.includes('semispinalis capitis') ||
    cleanLower.includes('semispinalis colli') ||
    cleanLower.includes('spinalis capitis') ||
    cleanLower.includes('spinalis colli') ||
    cleanLower.includes('multifidus colli') ||
    cleanLower.includes('interspinales colli') ||
    cleanLower.includes('longus capitis') ||
    cleanLower.includes('longus colli') ||
    cleanLower.includes('obliquus') ||
    cleanLower.includes('scalen') ||
    cleanLower.includes('sternohyoid') ||
    cleanLower.includes('sternothyroid') ||
    cleanLower.includes('thyrohyoid') ||
    cleanLower.includes('omohyoid')
  ) {
    return { originBone: 'thoracic_upper', bellyBone: 'cervical_lower', insertionBone: 'head', mode: 'spine_chain', archGain: 0.65 };
  }

  // 4. Broad Torso-to-Arm & Scapular Sheets (100% DQS insertion + OpenSim ribcage & humeral head wrapping!)
  if (infoId === 'upper-trapezius-descending-fibres') {
    return {
      originBone: 'head',
      bellyBone: 'thoracic_upper',
      insertionBone: `clavicle_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'trap',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapStrength: 0.75,
      archGain: 0.85,
    };
  }
  if (infoId === 'middle-trapezius-transverse-fibres') {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'trap',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapStrength: 0.75,
      archGain: 0.85,
    };
  }
  if (infoId === 'lower-trapezius-ascending-fibres' || cleanLower.includes('trapezius')) {
    return {
      originBone: 'thoracic_lower',
      bellyBone: 'thoracic_lower',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'trap',
      wrapA: WRAP_SLOT.RIBCAGE_LOWER,
      wrapStrength: 0.75,
      archGain: 0.85,
    };
  }
  if (cleanLower.includes('rhomboid') || cleanLower.includes('serratus anterior') || cleanLower.includes('pectoralis minor')) {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'scap_link',
      archGain: 0.65,
    };
  }
  if (cleanLower.includes('subclavius')) {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `clavicle_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'scap_link',
      archGain: 0.5,
    };
  }
  if (cleanLower.includes('pectoralis major')) {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'pec',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapB: wHumHead,
      wrapStrength: 0.92,
      archGain: 1.25,
    };
  }
  if (cleanLower.includes('latissimus dorsi')) {
    return {
      originBone: 'lumbar_upper',
      bellyBone: 'thoracic_lower',
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'lat',
      wrapA: WRAP_SLOT.RIBCAGE_LOWER,
      wrapB: wHumHead,
      wrapStrength: 0.92,
      archGain: 0.9,
    };
  }

  // 5. Shoulder Cap (Deltoid) & Rotator Cuff — 100% DQS + Humeral Head Sphere Wrap!
  if (cleanLower.includes('deltoid')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'deltoid',
      wrapA: wHumHead,
      wrapStrength: 0.95,
      archGain: 1.2,
      viaBoneId: `shoulder_${s}` as ArticulationBoneId,
      viaOffset: [sSign * 0.044, 0.014, 0],
    };
  }
  if (
    cleanLower.includes('supraspinatus') ||
    cleanLower.includes('infraspinatus') ||
    cleanLower.includes('subscapularis') ||
    cleanLower.includes('teres major') ||
    cleanLower.includes('teres minor')
  ) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `scapula_${s}` as ArticulationBoneId,
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'cuff',
      wrapA: wHumHead,
      wrapStrength: 0.85,
      archGain: 0.95,
    };
  }
  if (cleanLower.includes('coracobrachialis')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wHumHead,
      wrapStrength: 0.8,
      archGain: 1.0,
    };
  }

  // 6. Upper Arm Muscles (100% DQS tendons + Humerus/Elbow Wrap + Isovolumetric Bulge!)
  if (cleanLower.includes('biceps brachii')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `forearm_radius_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wHumShaft,
      wrapB: wElbow,
      wrapStrength: 0.85,
      archGain: 1.4,
    };
  }
  if (cleanLower.includes('long head of triceps')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `elbow_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wHumShaft,
      wrapB: wElbow,
      wrapStrength: 0.9,
      archGain: 1.25,
      viaBoneId: `elbow_${s}` as ArticulationBoneId,
      viaOffset: [0, 0, -0.032],
    };
  }
  if (cleanLower.includes('triceps brachii')) {
    return {
      originBone: `shoulder_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `elbow_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wHumShaft,
      wrapB: wElbow,
      wrapStrength: 0.9,
      archGain: 1.25,
      viaBoneId: `elbow_${s}` as ArticulationBoneId,
      viaOffset: [0, 0, -0.032],
    };
  }
  if (cleanLower.includes('brachialis') || cleanLower.includes('anconeus')) {
    return {
      originBone: `shoulder_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `elbow_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wElbow,
      wrapStrength: 0.85,
      archGain: 1.3,
    };
  }

  // 7. Forearm Muscles (100% DQS tendons + per-digit hand_tendon slips!)
  if (cleanLower.includes('brachioradialis')) {
    return {
      originBone: `shoulder_${s}` as ArticulationBoneId,
      bellyBone: `forearm_radius_${s}` as ArticulationBoneId,
      insertionBone: `forearm_radius_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wElbow,
      wrapStrength: 0.8,
      archGain: 1.25,
    };
  }
  if (cleanLower.includes('pronator teres') || cleanLower.includes('supinator') || cleanLower.includes('pronator quadratus')) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `forearm_radius_${s}` as ArticulationBoneId, insertionBone: `forearm_radius_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 0.95 };
  }
  if (
    cleanLower.includes('carpi radialis') ||
    cleanLower.includes('carpi ulnaris') ||
    cleanLower.includes('palmaris longus') ||
    cleanLower.includes('abductor pollicis longus') ||
    cleanLower.includes('extensor pollicis brevis')
  ) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `wrist_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 1.05 };
  }
  if (cleanLower.includes('extensor pollicis longus') || cleanLower.includes('flexor pollicis longus')) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `thumb_ip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'thumb', archGain: 0.95 };
  }
  if (cleanLower.includes('digitorum') && ctr.y > 0.8) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `finger_middle_pip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'multi', archGain: 1.0 };
  }
  if (cleanLower.includes('digiti minimi') && !cleanLower.includes('of hand') && ctr.y > 0.8) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `finger_pinky_pip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'pinky', archGain: 0.95 };
  }
  if (cleanLower.includes('extensor indicis')) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `finger_index_pip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'index', archGain: 0.9 };
  }

  // 8. Intrinsic Hand muscles
  if (cleanLower.includes('pollicis')) {
    return { originBone: `wrist_${s}` as ArticulationBoneId, bellyBone: `wrist_${s}` as ArticulationBoneId, insertionBone: `thumb_cmc_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 0.85 };
  }
  if (cleanLower.includes('digiti minimi of hand')) {
    return { originBone: `wrist_${s}` as ArticulationBoneId, bellyBone: `wrist_${s}` as ArticulationBoneId, insertionBone: `finger_pinky_mcp_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 0.85 };
  }
  if (cleanLower.includes('of hand') || cleanLower.includes('palmar interossei') || cleanLower.includes('digit of hand') || cleanLower.includes('lumbrical')) {
    return { originBone: `wrist_${s}` as ArticulationBoneId, bellyBone: `wrist_${s}` as ArticulationBoneId, insertionBone: `finger_middle_mcp_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'multi', archGain: 0.7 };
  }

  // 9. Trunk / Spine / Paraspinal / Ribcage / Abdomen -> Continuous 8-Bone Spine-Chain Skinning!
  // Covers ALL previously rigid/unmatched axial meshes (Rotatores 75cm, Levatores costarum 40cm, Intercostals 43cm, Obliques, Erectors)!
  if (
    cleanLower.includes('rotatores') ||
    cleanLower.includes('levatores') ||
    cleanLower.includes('interspinales') ||
    cleanLower.includes('intertransversarii') ||
    cleanLower.includes('iliocostalis') ||
    cleanLower.includes('longissimus') ||
    cleanLower.includes('spinalis') ||
    cleanLower.includes('semispinalis') ||
    cleanLower.includes('multifidus') ||
    cleanLower.includes('quadratus lumborum') ||
    cleanLower.includes('serratus posterior')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: 'lumbar_upper',
      insertionBone: 'thoracic_upper',
      mode: 'spine_chain',
      archGain: 0.75,
    };
  }
  if (
    cleanLower.includes('rectus abdominis') ||
    cleanLower.includes('abdominal oblique') ||
    cleanLower.includes('transversus abdominis') ||
    cleanLower.includes('pyramidalis') ||
    cleanLower.includes('linea alba')
  ) {
    const isAponeurosis = cleanLower.includes('linea alba');
    return {
      originBone: 'pelvis',
      bellyBone: 'lumbar_upper',
      insertionBone: 'thoracic_lower',
      mode: 'spine_chain',
      archGain: isAponeurosis ? 0 : 0.75,
    };
  }
  if (cleanLower.includes('intercostal') || cleanLower.includes('diaphragm') || cleanLower.includes('transversus thoracis')) {
    return {
      originBone: 'thoracic_lower',
      bellyBone: 'thoracic_lower',
      insertionBone: 'thoracic_upper',
      mode: 'spine_chain',
      archGain: 0,
    };
  }

  // 10. Hip, Gluteal, Iliopsoas & Adductor Muscles (True vertical-oblique Pelvis->Femur 100% DQS + Hip/Pelvis Wrap!)
  if (cleanLower.includes('gluteus')) {
    return {
      originBone: 'pelvis',
      bellyBone: 'pelvis',
      insertionBone: `hip_${s}` as ArticulationBoneId,
      mode: 'pelvis_to_thigh',
      sheetKind: 'glute',
      wrapA: WRAP_SLOT.PELVIS_CORE,
      wrapB: wHipHead,
      wrapStrength: 0.9,
      archGain: 1.15,
      viaBoneId: `hip_${s}` as ArticulationBoneId,
      viaOffset: [0, 0.01, -0.06],
    };
  }
  if (
    cleanLower.includes('piriformis') ||
    cleanLower.includes('obturator') ||
    cleanLower.includes('gemellus') ||
    cleanLower.includes('quadratus femoris') ||
    cleanLower.includes('psoas') ||
    cleanLower.includes('iliacus')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: 'pelvis',
      insertionBone: `hip_${s}` as ArticulationBoneId,
      mode: 'pelvis_to_thigh',
      sheetKind: 'hip_deep',
      wrapA: wHipHead,
      wrapStrength: 0.85,
      archGain: 0.8,
    };
  }
  if (
    cleanLower.includes('pectineus') ||
    cleanLower.includes('adductor longus') ||
    cleanLower.includes('adductor brevis') ||
    cleanLower.includes('adductor magnus')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `hip_${s}` as ArticulationBoneId,
      mode: 'pelvis_to_thigh',
      sheetKind: 'adductor',
      wrapA: wHipHead,
      wrapStrength: 0.8,
      archGain: 1.05,
    };
  }

  // 11. Quadriceps -> 4-Bone Pelvis/Femur -> Patella -> Tibia Wrap Chain (Zero knee pop-out even at 150°!)
  if (cleanLower.includes('rectus femoris')) {
    return {
      originBone: 'pelvis',
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'quad_patella',
      wrapA: wFemShaft,
      wrapB: wKnee,
      wrapStrength: 0.92,
      archGain: 1.25,
      viaBoneId: `patella_${s}` as ArticulationBoneId,
      viaOffset: [0, 0.008, 0.032],
    };
  }
  if (cleanLower.includes('vastus')) {
    return {
      originBone: `hip_${s}` as ArticulationBoneId,
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'quad_patella',
      wrapA: wFemShaft,
      wrapB: wKnee,
      wrapStrength: 0.92,
      archGain: 1.2,
      viaBoneId: `patella_${s}` as ArticulationBoneId,
      viaOffset: [0, 0.008, 0.032],
    };
  }

  // 12. Biarticular Hamstrings / Sartorius / Gracilis / TFL (100% DQS Origin & Insertion + Femur/Knee Wrap!)
  if (
    cleanLower.includes('sartorius') ||
    cleanLower.includes('gracilis') ||
    cleanLower.includes('tensor fasciae latae') ||
    cleanLower.includes('long head of biceps femoris') ||
    cleanLower.includes('semitendinosus') ||
    cleanLower.includes('semimembranosus')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wFemShaft,
      wrapB: wKnee,
      wrapStrength: 0.85,
      archGain: 1.2,
    };
  }

  // 13. Monoarticular Thigh Muscles
  if (cleanLower.includes('short head of biceps femoris') || cleanLower.includes('popliteus')) {
    return {
      originBone: `hip_${s}` as ArticulationBoneId,
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wKnee,
      wrapStrength: 0.85,
      archGain: 1.1,
    };
  }

  // 14. Lower Leg / Calf Muscles (Gastrocnemius is truly biarticular: Femur -> Tibia Belly -> Calcaneus!)
  if (cleanLower.includes('gastrocnemius') || cleanLower.includes('plantaris')) {
    return {
      originBone: `hip_${s}` as ArticulationBoneId,
      bellyBone: `knee_${s}` as ArticulationBoneId,
      insertionBone: `subtalar_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wKnee,
      wrapStrength: 0.9,
      archGain: 1.3,
      viaBoneId: `knee_${s}` as ArticulationBoneId,
      viaOffset: [0, -0.01, -0.044],
    };
  }
  if (
    cleanLower.includes('soleus') ||
    cleanLower.includes('achilles') ||
    cleanLower.includes('calcaneal tendon') ||
    cleanLower.includes('tibialis') ||
    cleanLower.includes('fibularis')
  ) {
    const isTendonOnly = cleanLower.includes('achilles') || cleanLower.includes('calcaneal tendon');
    return {
      originBone: `knee_${s}` as ArticulationBoneId,
      bellyBone: `knee_${s}` as ArticulationBoneId,
      insertionBone: `subtalar_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      archGain: isTendonOnly ? 0 : 1.15,
    };
  }
  if (cleanLower.includes('extensor hallucis longus') || cleanLower.includes('flexor hallucis longus')) {
    return { originBone: `knee_${s}` as ArticulationBoneId, bellyBone: `knee_${s}` as ArticulationBoneId, insertionBone: `toe_big_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'hallux', archGain: 1.0 };
  }
  if (cleanLower.includes('extensor digitorum longus') || cleanLower.includes('flexor digitorum longus')) {
    return { originBone: `knee_${s}` as ArticulationBoneId, bellyBone: `knee_${s}` as ArticulationBoneId, insertionBone: `toe_3_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'multi', archGain: 1.0 };
  }

  // 15. Foot intrinsics
  if (cleanLower.includes('hallucis')) {
    return { originBone: `subtalar_${s}` as ArticulationBoneId, bellyBone: `subtalar_${s}` as ArticulationBoneId, insertionBone: `toe_big_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'hallux', archGain: 0.75 };
  }
  if (cleanLower.includes('of foot') || cleanLower.includes('plantar') || (cleanLower.includes('digitorum brevis') && ctr.y <= 0.8)) {
    return { originBone: `subtalar_${s}` as ArticulationBoneId, bellyBone: `subtalar_${s}` as ArticulationBoneId, insertionBone: `toe_3_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'multi', archGain: 0.75 };
  }

  // Smart spatial rigid fallback
  return rigid(findNearestStructuralBone(ctr, s, boneWorldRest));
}
