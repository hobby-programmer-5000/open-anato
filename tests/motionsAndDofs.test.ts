import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LANG_OPTIONS, type Lang } from '../src/i18n/types';
import { MUSCLES_DB } from '../src/data/musclesDb';
import {
  ANATOMICAL_DOFS,
  DOF_BY_ID,
  createNeutralDofMap,
  normalizeLoadedDofs,
  ARTICULATION_JOINTS,
  JOINT_META_BY_BONE,
  MUSCLE_ACTUATORS,
  ARTICULATION_PRESETS,
  BODY_POSTURE_SHORTCUTS,
  HAND_GESTURE_PRESETS,
  TOE_GESTURE_PRESETS,
} from '../src/data/articulationDb';
import {
  BUILTIN_ARTICULATION_MOTIONS,
  getMotionDuration,
  getLocalizedMotionName,
  getLocalizedMotionDesc,
  sampleMotionClipDofs,
  serializeMotionClip,
  parseOpenAnatoMotionJson,
} from '../src/data/articulationMotions';
import { COLAB_GPU_CAPTURED_MOTIONS } from '../src/data/colabMotionsData';

const ALL_MOTIONS = [...BUILTIN_ARTICULATION_MOTIONS, ...COLAB_GPU_CAPTURED_MOTIONS];

const ALL_LANGS: Lang[] = LANG_OPTIONS.map((o) => o.code);

describe('74-DOF anatomical schema & symmetry invariants', () => {
  it('validates 74 unique DOFs, ROM bounds, neutral defaults, 5-language labels, and mirror symmetry', () => {
    assert.equal(ANATOMICAL_DOFS.length, 74, `Expected 74 DOFs, got ${ANATOMICAL_DOFS.length}`);
    assert.equal(Object.keys(DOF_BY_ID).length, 74, 'DOF_BY_ID count must equal ANATOMICAL_DOFS.length');

    const issues: string[] = [];
    const seen = new Set<string>();
    const neutral = createNeutralDofMap();

    for (const def of ANATOMICAL_DOFS) {
      if (seen.has(def.id)) issues.push(`Duplicate DOF id: ${def.id}`);
      seen.add(def.id);

      if (DOF_BY_ID[def.id] !== def) issues.push(`DOF_BY_ID["${def.id}"] reference mismatch`);
      if (!(def.min < def.max)) issues.push(`DOF "${def.id}" has min(${def.min}) >= max(${def.max})`);
      if (def.defaultVal < def.min || def.defaultVal > def.max) {
        issues.push(`DOF "${def.id}" defaultVal=${def.defaultVal} outside [${def.min}, ${def.max}]`);
      }
      if (neutral[def.id] !== def.defaultVal) {
        issues.push(`createNeutralDofMap()["${def.id}"]=${neutral[def.id]} !== ${def.defaultVal}`);
      }

      for (const lang of ALL_LANGS) {
        if (!def.label[lang]?.trim()) issues.push(`DOF "${def.id}" empty label.${lang}`);
        if (!def.negLabel[lang]?.trim()) issues.push(`DOF "${def.id}" empty negLabel.${lang}`);
        if (!def.posLabel[lang]?.trim()) issues.push(`DOF "${def.id}" empty posLabel.${lang}`);
      }

      if (def.mirrorId) {
        const pair = DOF_BY_ID[def.mirrorId];
        if (!pair) {
          issues.push(`DOF "${def.id}" mirrorId "${def.mirrorId}" does not exist in DOF_BY_ID`);
        } else {
          if (pair.mirrorId !== def.id) {
            issues.push(`DOF "${def.id}" <-> "${pair.id}" mirrorId is not reciprocal`);
          }
          if ((def.mirrorSign ?? 1) !== (pair.mirrorSign ?? 1)) {
            issues.push(`DOF "${def.id}" <-> "${pair.id}" mirrorSign mismatch`);
          }
          if (def.side === 'left' && pair.side !== 'right') {
            issues.push(`Left DOF "${def.id}" mirrors to non-right DOF "${pair.id}"`);
          }
          if (def.side === 'right' && pair.side !== 'left') {
            issues.push(`Right DOF "${def.id}" mirrors to non-left DOF "${pair.id}"`);
          }
        }
      }
    }

    assert.equal(issues.length, 0, `DOF schema issues (${issues.length}):\n${issues.slice(0, 30).join('\n')}`);
  });

  it('normalizes loaded DOF maps safely against unknown keys, non-finite inputs, and legacy spine DOFs', () => {
    const cleaned = normalizeLoadedDofs({
      elbow_flex_l: 85,
      knee_flex_r: Number.NaN,
      body_pitch: Number.POSITIVE_INFINITY,
      nonexistent_dof_xyz: 999,
      toString: 123 as unknown as number,
      constructor: 456 as unknown as number,
      spine_flex: 40,
      spine_lat: 20,
      spine_rot: -30,
    });
    assert.equal(cleaned.elbow_flex_l, 85);
    assert.equal(cleaned.knee_flex_r, DOF_BY_ID.knee_flex_r.defaultVal);
    assert.equal(cleaned.body_pitch, DOF_BY_ID.body_pitch.defaultVal);
    assert.equal('nonexistent_dof_xyz' in cleaned, false);
    assert.equal(Object.hasOwn(cleaned, 'toString'), false);
    assert.equal(Object.hasOwn(cleaned, 'constructor'), false);
    assert.equal(Object.keys(normalizeLoadedDofs(null as unknown as Partial<Record<string, number>>)).length, 74);
    assert.equal(cleaned.lumbar_flex, 22);
    assert.equal(cleaned.thoracic_flex, 18);
    assert.equal(cleaned.lumbar_lat, 10);
    assert.equal(cleaned.thoracic_lat, 10);
    assert.ok(Math.abs(cleaned.lumbar_rot - -10.5) < 1e-9);
    assert.ok(Math.abs(cleaned.thoracic_rot - -19.5) < 1e-9);
    assert.equal(Object.keys(cleaned).length, 74);
  });
});

describe('Joint metadata, actuators, presets, and quick gestures cross-reference', () => {
  it('validates ARTICULATION_JOINTS and JOINT_META_BY_BONE', () => {
    const issues: string[] = [];
    const seenBoneIds = new Set<string>();
    for (const j of ARTICULATION_JOINTS) {
      if (seenBoneIds.has(j.boneId)) issues.push(`Duplicate joint boneId: ${j.boneId}`);
      seenBoneIds.add(j.boneId);
      if (JOINT_META_BY_BONE[j.boneId] !== j) {
        issues.push(`JOINT_META_BY_BONE["${j.boneId}"] mismatch`);
      }
      for (const lang of ALL_LANGS) {
        if (!j.name[lang]?.trim()) issues.push(`Joint "${j.id}" empty name.${lang}`);
        if (!j.classification[lang]?.trim()) issues.push(`Joint "${j.id}" empty classification.${lang}`);
      }
    }
    assert.equal(issues.length, 0, `ARTICULATION_JOINTS issues:\n${issues.join('\n')}`);
  });

  it('validates MUSCLE_ACTUATORS against MUSCLES_DB and DOF_BY_ID', () => {
    const issues: string[] = [];
    for (const act of MUSCLE_ACTUATORS) {
      if (!(act.id in MUSCLES_DB)) {
        issues.push(`Actuator "${act.id}" not found in MUSCLES_DB`);
      }
      for (const lang of ALL_LANGS) {
        if (!act.name[lang]?.trim()) issues.push(`Actuator "${act.id}" empty name.${lang}`);
        if (!act.actionSummary[lang]?.trim()) issues.push(`Actuator "${act.id}" empty actionSummary.${lang}`);
      }
      if (act.effects.length === 0) issues.push(`Actuator "${act.id}" has zero effects`);
      for (const eff of act.effects) {
        if (!Number.isFinite(eff.deltaDeg) || eff.deltaDeg === 0) {
          issues.push(`Actuator "${act.id}" invalid deltaDeg=${eff.deltaDeg} for "${eff.dofTemplate}"`);
        }
        if (eff.dofTemplate.includes('{side}')) {
          for (const side of ['l', 'r']) {
            const expanded = eff.dofTemplate.replace('{side}', side);
            if (!(expanded in DOF_BY_ID)) {
              issues.push(`Actuator "${act.id}" expanded DOF "${expanded}" not in DOF_BY_ID`);
            }
          }
        } else if (!(eff.dofTemplate in DOF_BY_ID)) {
          issues.push(`Actuator "${act.id}" axial DOF "${eff.dofTemplate}" not in DOF_BY_ID`);
        }
      }
    }
    assert.equal(issues.length, 0, `MUSCLE_ACTUATORS issues:\n${issues.join('\n')}`);
  });

  it('validates ARTICULATION_PRESETS, BODY_POSTURE_SHORTCUTS, HAND_GESTURE_PRESETS, TOE_GESTURE_PRESETS', () => {
    const issues: string[] = [];
    const seenPresetIds = new Set<string>();

    for (const p of ARTICULATION_PRESETS) {
      if (seenPresetIds.has(p.id)) issues.push(`Duplicate preset id: ${p.id}`);
      seenPresetIds.add(p.id);
      for (const lang of ALL_LANGS) {
        if (!p.name[lang]?.trim()) issues.push(`Preset "${p.id}" empty name.${lang}`);
        if (!p.desc[lang]?.trim()) issues.push(`Preset "${p.id}" empty desc.${lang}`);
      }
      for (const [k, v] of Object.entries(p.dofs)) {
        if (!(k in DOF_BY_ID)) issues.push(`Preset "${p.id}" references unknown DOF "${k}"`);
        if (typeof v !== 'number' || !Number.isFinite(v)) issues.push(`Preset "${p.id}" non-finite value for "${k}"`);
      }
    }

    for (const sc of BODY_POSTURE_SHORTCUTS) {
      for (const lang of ALL_LANGS) {
        if (!sc.name[lang]?.trim()) issues.push(`BODY_POSTURE_SHORTCUTS "${sc.id}" empty name.${lang}`);
      }
      for (const [k, v] of Object.entries(sc.values)) {
        if (!(k in DOF_BY_ID)) issues.push(`BODY_POSTURE_SHORTCUTS "${sc.id}" unknown DOF "${k}"`);
        if (!Number.isFinite(v)) issues.push(`BODY_POSTURE_SHORTCUTS "${sc.id}" non-finite ${k}`);
      }
    }

    for (const [groupName, list] of [
      ['HAND_GESTURE_PRESETS', HAND_GESTURE_PRESETS],
      ['TOE_GESTURE_PRESETS', TOE_GESTURE_PRESETS],
    ] as const) {
      for (const g of list) {
        for (const lang of ALL_LANGS) {
          if (!g.name[lang]?.trim()) issues.push(`${groupName} "${g.id}" empty name.${lang}`);
        }
        for (const [k, v] of Object.entries(g.values)) {
          if (!Number.isFinite(v)) issues.push(`${groupName} "${g.id}" non-finite ${k}`);
          const validDirect = k in DOF_BY_ID;
          const validBilateral = `${k}_l` in DOF_BY_ID && `${k}_r` in DOF_BY_ID;
          if (!validDirect && !validBilateral) {
            issues.push(`${groupName} "${g.id}" key "${k}" matches neither direct nor _l/_r DOF`);
          }
        }
      }
    }

    assert.equal(issues.length, 0, `Preset/gesture issues:\n${issues.join('\n')}`);
  });
});

describe('BUILTIN_ARTICULATION_MOTIONS sampling, mirroring & JSON round-trip', () => {
  it('validates all 12 built-in + GEM-X + CyclicVAE motion clips and 5-language metadata', () => {
    assert.equal(BUILTIN_ARTICULATION_MOTIONS.length, 5, 'Expected 5 procedural built-in clips');
    assert.equal(COLAB_GPU_CAPTURED_MOTIONS.length, 7, 'Expected 7 Colab GPU clips (5 GEM-X + 2 CyclicVAE)');
    assert.equal(ALL_MOTIONS.length, 12, `Expected 12 total clips, got ${ALL_MOTIONS.length}`);
    const seen = new Set<string>();
    const issues: string[] = [];

    for (const clip of ALL_MOTIONS) {
      if (seen.has(clip.id)) issues.push(`Duplicate clip id: ${clip.id}`);
      seen.add(clip.id);
      if (clip.schema !== 'openanato-motion-v1') issues.push(`Clip "${clip.id}" invalid schema ${clip.schema}`);
      if (!Number.isFinite(clip.fps) || clip.fps <= 0) issues.push(`Clip "${clip.id}" invalid fps=${clip.fps}`);
      if (clip.dofIds.length === 0) issues.push(`Clip "${clip.id}" empty dofIds`);
      if (clip.frames.length < 2) issues.push(`Clip "${clip.id}" fewer than 2 frames`);

      for (const dofId of clip.dofIds) {
        if (!(dofId in DOF_BY_ID)) {
          issues.push(`Clip "${clip.id}" unknown dofId "${dofId}"`);
        }
      }

      for (let f = 0; f < clip.frames.length; f++) {
        const row = clip.frames[f];
        if (row.length !== clip.dofIds.length) {
          issues.push(`Clip "${clip.id}" frame ${f} length ${row.length} !== dofIds.length ${clip.dofIds.length}`);
          break;
        }
        for (let c = 0; c < row.length; c++) {
          if (!Number.isFinite(row[c])) {
            issues.push(`Clip "${clip.id}" frame ${f} col ${c} (${clip.dofIds[c]}) is non-finite: ${row[c]}`);
            break;
          }
        }
      }

      for (const lang of ALL_LANGS) {
        if (!getLocalizedMotionName(clip, lang).trim()) {
          issues.push(`Clip "${clip.id}"[${lang}] empty localized name`);
        }
        if (!getLocalizedMotionDesc(clip, lang).trim()) {
          issues.push(`Clip "${clip.id}"[${lang}] empty localized description`);
        }
      }

      const dur = getMotionDuration(clip);
      assert.ok(dur > 0 && Number.isFinite(dur), `Clip "${clip.id}" invalid duration=${dur}`);

      // Verify cyclic loop seam continuity (first vs last frame jump <= 1.5 deg)
      const firstRow = clip.frames[0];
      const lastRow = clip.frames[clip.frames.length - 1];
      for (let c = 0; c < clip.dofIds.length; c++) {
        const seamJump = Math.abs(lastRow[c] - firstRow[c]);
        if (seamJump > 1.5) {
          issues.push(`Clip "${clip.id}" loop seam jump on ${clip.dofIds[c]} = ${seamJump.toFixed(2)}° (> 1.5°)`);
        }
      }

      // Sample across edge times, loop/non-loop, and mirrored modes
      for (const t of [-0.25, 0, dur * 0.25, dur * 0.5, dur, dur + 0.35]) {
        for (const opts of [
          { loop: true, mirrored: false },
          { loop: false, mirrored: false },
          { loop: true, mirrored: true },
        ]) {
          const sample = sampleMotionClipDofs(clip, t, opts);
          assert.equal(Object.keys(sample).length, 74);
          for (const [k, v] of Object.entries(sample)) {
            if (!Number.isFinite(v)) {
              issues.push(`Clip "${clip.id}" sample(t=${t}, ${JSON.stringify(opts)}) non-finite ${k}=${v}`);
            }
          }
        }
      }
    }

    assert.equal(issues.length, 0, `Motion clip issues (${issues.length}):\n${issues.slice(0, 30).join('\n')}`);
  });

  it('verifies mirrored sampling swaps contralateral left/right DOFs accurately', () => {
    const clip = BUILTIN_ARTICULATION_MOTIONS[0];
    const dur = getMotionDuration(clip);
    const normal = sampleMotionClipDofs(clip, dur * 0.25, { loop: true, mirrored: false });
    const mirrored = sampleMotionClipDofs(clip, dur * 0.25, { loop: true, mirrored: true });

    for (const [id, def] of Object.entries(DOF_BY_ID)) {
      if (def.mirrorId) {
        const expected = normal[def.mirrorId] * (def.mirrorSign ?? 1);
        assert.ok(
          Math.abs(mirrored[id] - expected) < 1e-9,
          `Mirror mismatch on ${id}: got ${mirrored[id]}, expected ${expected}`
        );
      }
    }
  });

  it('round-trips serializeMotionClip -> parseOpenAnatoMotionJson across compact, array, wrapper, and verbose formats', () => {
    const clip = BUILTIN_ARTICULATION_MOTIONS[0];
    const jsonStr = serializeMotionClip(clip);
    const parsedObj = JSON.parse(jsonStr);

    // 1. Single compact clip
    const single = parseOpenAnatoMotionJson(parsedObj);
    assert.equal(single.length, 1);
    assert.equal(single[0].id, clip.id);
    assert.equal(single[0].fps, clip.fps);
    assert.deepEqual(single[0].dofIds, clip.dofIds);
    assert.equal(single[0].frames.length, clip.frames.length);

    for (let f = 0; f < clip.frames.length; f++) {
      for (let c = 0; c < clip.dofIds.length; c++) {
        const diff = Math.abs(single[0].frames[f][c] - clip.frames[f][c]);
        assert.ok(diff <= 0.050001, `Round-trip rounding diff too large at [${f}][${c}]: ${diff}`);
      }
    }

    // 2. Wrapper { clips: [...] }
    const wrapped = parseOpenAnatoMotionJson({ clips: [parsedObj, parsedObj] });
    assert.equal(wrapped.length, 2);

    // 3. Verbose Format B (array of frame objects)
    const verbosePayload = {
      name: 'Verbose Test Clip',
      fps: 24,
      frames: [
        { elbow_flex_l: 15, knee_flex_r: 30, bogus_dof: 123 },
        { elbow_flex_l: 45, knee_flex_r: 60 },
      ],
    };
    const verboseParsed = parseOpenAnatoMotionJson(verbosePayload);
    assert.equal(verboseParsed.length, 1);
    assert.deepEqual(verboseParsed[0].dofIds, ['elbow_flex_l', 'knee_flex_r']);
    assert.deepEqual(verboseParsed[0].frames, [
      [15, 30],
      [45, 60],
    ]);
  });
});
