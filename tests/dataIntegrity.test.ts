import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { LANG_OPTIONS, type Lang } from '../src/i18n/types';
import { UI_STRINGS } from '../src/i18n/uiStrings';
import { MUSCLES_DB } from '../src/data/musclesDb';
import { BONES_DB } from '../src/data/bonesDb';
import { MUSCLES_I18N_UPPER } from '../src/i18n/musclesI18nUpper';
import { MUSCLES_I18N_LOWER_AND_DEEP } from '../src/i18n/musclesI18nLower';
import { getLocalizedStructure, getStructureSearchHaystack } from '../src/i18n/bonesI18n';
import { JOINT_METADATA, KINESIOLOGY_PRESETS } from '../src/data/kinesiologyDb';
import { getLocalizedKinesiology } from '../src/i18n/kinesiologyI18n';
import { POSE_CATEGORIES, POSES_DB, EXTERNAL_POSE_SITES } from '../src/data/posesDb';
import { EXTERNAL_POSE_SITES_I18N, getLocalizedPoseName, getPoseSearchHaystack } from '../src/i18n/posesI18n';

const ALL_LANGS: Lang[] = LANG_OPTIONS.map((o) => o.code);

function collectLeafPaths(obj: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  if (obj === null || obj === undefined) {
    out.set(prefix, String(obj));
    return out;
  }
  if (Array.isArray(obj)) {
    out.set(prefix, `array(${obj.length})`);
    return out;
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const next = prefix ? `${prefix}.${k}` : k;
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        for (const [subK, subV] of collectLeafPaths(v, next)) {
          out.set(subK, subV);
        }
      } else {
        out.set(next, typeof v);
      }
    }
    return out;
  }
  out.set(prefix, typeof obj);
  return out;
}

describe('5-language UI_STRINGS integrity', () => {
  it('contains all 5 supported languages with identical key structure and non-empty strings', () => {
    assert.deepEqual(ALL_LANGS, ['ko', 'en', 'ja', 'zh', 'es']);
    const koPaths = collectLeafPaths(UI_STRINGS.ko);
    assert.ok(koPaths.size > 100, `Expected >100 UI_STRINGS keys, got ${koPaths.size}`);

    const issues: string[] = [];
    for (const lang of ALL_LANGS) {
      const langObj = UI_STRINGS[lang];
      assert.ok(langObj, `Missing UI_STRINGS.${lang}`);
      const paths = collectLeafPaths(langObj);

      for (const [key, kind] of koPaths) {
        if (!paths.has(key)) {
          issues.push(`[${lang}] missing key: ${key}`);
        } else if (paths.get(key) !== kind) {
          issues.push(`[${lang}] type mismatch on ${key}: expected ${kind}, got ${paths.get(key)}`);
        }
      }
      for (const key of paths.keys()) {
        if (!koPaths.has(key)) {
          issues.push(`[${lang}] extra key not in ko: ${key}`);
        }
      }

      // Check every string value is non-empty
      const checkStrings = (node: unknown, path: string) => {
        if (typeof node === 'string') {
          if (node.trim().length === 0) issues.push(`[${lang}] empty string at ${path}`);
        } else if (node && typeof node === 'object' && !Array.isArray(node)) {
          for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
            checkStrings(v, path ? `${path}.${k}` : k);
          }
        }
      };
      checkStrings(langObj, '');
    }

    assert.equal(issues.length, 0, `UI_STRINGS issues:\n${issues.slice(0, 30).join('\n')}`);
  });
});

describe('MUSCLES_DB & BONES_DB structural + 5-language localization integrity', () => {
  it('validates all MUSCLES_DB entries, pullAxis vectors, groupLabels, and 5-language lookup', () => {
    const entries = Object.entries(MUSCLES_DB);
    assert.ok(entries.length >= 90, `Expected >=90 curated muscles, got ${entries.length}`);

    const issues: string[] = [];
    for (const [key, info] of entries) {
      if (key !== info.id) issues.push(`MUSCLES_DB key "${key}" !== info.id "${info.id}"`);
      if (!info.koNew?.trim()) issues.push(`MUSCLES_DB[${key}] empty koNew`);
      if (!info.en?.trim()) issues.push(`MUSCLES_DB[${key}] empty en`);
      if (!info.origin?.trim()) issues.push(`MUSCLES_DB[${key}] empty origin`);
      if (!info.insertion?.trim()) issues.push(`MUSCLES_DB[${key}] empty insertion`);
      if (!Array.isArray(info.actions) || info.actions.length === 0) {
        issues.push(`MUSCLES_DB[${key}] empty actions`);
      }
      if (info.pullAxis) {
        const [x, y, z] = info.pullAxis;
        const len = Math.hypot(x, y, z);
        if (!Number.isFinite(len) || len < 0.01) {
          issues.push(`MUSCLES_DB[${key}] invalid pullAxis: [${info.pullAxis.join(', ')}]`);
        }
      }

      for (const lang of ALL_LANGS) {
        if (!UI_STRINGS[lang].groupLabels[info.group]) {
          issues.push(`MUSCLES_DB[${key}] group "${info.group}" missing in UI_STRINGS.${lang}.groupLabels`);
        }
        const loc = getLocalizedStructure(info, lang);
        if (!loc.name?.trim()) issues.push(`MUSCLES_DB[${key}][${lang}] empty localized name`);
        if (!loc.origin?.trim()) issues.push(`MUSCLES_DB[${key}][${lang}] empty localized origin`);
        if (lang !== 'ko' && loc.origin.includes('Z-Anatomy')) {
          issues.push(`MUSCLES_DB[${key}][${lang}] fell back to generic Z-Anatomy description`);
        }
        if (!loc.insertion?.trim()) issues.push(`MUSCLES_DB[${key}][${lang}] empty localized insertion`);
        if (!loc.actions || loc.actions.length === 0) issues.push(`MUSCLES_DB[${key}][${lang}] empty localized actions`);
      }

      const haystack = getStructureSearchHaystack(info);
      assert.ok(haystack.includes(info.en.toLowerCase()), `Haystack missing en name for ${key}`);
    }

    // Zero duplicate or orphan keys across MUSCLES_I18N_UPPER and MUSCLES_I18N_LOWER_AND_DEEP
    for (const k of Object.keys(MUSCLES_I18N_UPPER)) {
      if (k in MUSCLES_I18N_LOWER_AND_DEEP) issues.push(`Duplicate i18n key in both upper & lower: ${k}`);
      if (!(k in MUSCLES_DB) && !(k in BONES_DB)) issues.push(`Orphan key in MUSCLES_I18N_UPPER: ${k}`);
    }
    for (const k of Object.keys(MUSCLES_I18N_LOWER_AND_DEEP)) {
      if (!(k in MUSCLES_DB) && !(k in BONES_DB)) issues.push(`Orphan key in MUSCLES_I18N_LOWER_AND_DEEP: ${k}`);
    }

    assert.equal(issues.length, 0, `MUSCLES_DB issues (${issues.length}):\n${issues.slice(0, 30).join('\n')}`);
  });

  it('validates all BONES_DB entries, groupLabels, and 5-language lookup', () => {
    const entries = Object.entries(BONES_DB);
    assert.ok(entries.length >= 25, `Expected >=25 curated bones, got ${entries.length}`);

    const issues: string[] = [];
    for (const [key, info] of entries) {
      if (key !== info.id) issues.push(`BONES_DB key "${key}" !== info.id "${info.id}"`);
      if (!info.koNew?.trim()) issues.push(`BONES_DB[${key}] empty koNew`);
      if (!info.en?.trim()) issues.push(`BONES_DB[${key}] empty en`);
      if (!info.origin?.trim()) issues.push(`BONES_DB[${key}] empty origin`);
      if (!info.insertion?.trim()) issues.push(`BONES_DB[${key}] empty insertion`);
      if (!Array.isArray(info.actions) || info.actions.length === 0) {
        issues.push(`BONES_DB[${key}] empty actions`);
      }

      for (const lang of ALL_LANGS) {
        if (!UI_STRINGS[lang].groupLabels[info.group]) {
          issues.push(`BONES_DB[${key}] group "${info.group}" missing in UI_STRINGS.${lang}.groupLabels`);
        }
        const loc = getLocalizedStructure(info, lang);
        if (!loc.name?.trim()) issues.push(`BONES_DB[${key}][${lang}] empty localized name`);
        if (!loc.origin?.trim()) issues.push(`BONES_DB[${key}][${lang}] empty localized origin`);
        if (!loc.insertion?.trim()) issues.push(`BONES_DB[${key}][${lang}] empty localized insertion`);
      }
    }

    assert.equal(issues.length, 0, `BONES_DB issues (${issues.length}):\n${issues.slice(0, 30).join('\n')}`);
  });
});

describe('KINESIOLOGY_PRESETS cross-reference & 5-language integrity', () => {
  it('verifies joint anchors, agonist/synergist/antagonist IDs, and non-fallback 5-language translations', () => {
    assert.ok(KINESIOLOGY_PRESETS.length >= 16, `Expected >=16 presets, got ${KINESIOLOGY_PRESETS.length}`);
    const seenIds = new Set<string>();
    const issues: string[] = [];

    for (const preset of KINESIOLOGY_PRESETS) {
      if (seenIds.has(preset.id)) issues.push(`Duplicate kinesiology preset id: ${preset.id}`);
      seenIds.add(preset.id);

      for (const anchorId of preset.jointAnchorIds) {
        if (!(anchorId in JOINT_METADATA)) {
          issues.push(`Preset "${preset.id}" references unknown jointAnchorId "${anchorId}"`);
        }
      }

      const checkMuscleList = (role: string, ids: string[]) => {
        for (const id of ids) {
          if (!(id in MUSCLES_DB)) {
            issues.push(`Preset "${preset.id}" ${role} "${id}" not found in MUSCLES_DB`);
          }
        }
      };
      checkMuscleList('agonist', preset.agonists);
      checkMuscleList('synergist', preset.synergists);
      checkMuscleList('antagonist', preset.antagonists);

      const hasHangul = (s: string) => /[\uac00-\ud7a3]/.test(s);
      for (const lang of ALL_LANGS) {
        const loc = getLocalizedKinesiology(preset, lang);
        if (!loc.title?.trim() || !loc.mechanism?.trim() || !loc.surfaceChangeNote?.trim()) {
          issues.push(`Preset "${preset.id}"[${lang}] has empty localized field`);
        }
        if (lang !== 'ko' && (hasHangul(loc.joint) || hasHangul(loc.mechanism))) {
          issues.push(`Preset "${preset.id}"[${lang}] fell back to Korean text`);
        }
      }
    }

    assert.equal(issues.length, 0, `KINESIOLOGY_PRESETS issues (${issues.length}):\n${issues.slice(0, 30).join('\n')}`);
  });
});

describe('POSES_DB 241-clip asset & 5-language integrity', () => {
  it('validates all 241 poses, categories, bestFrame bounds, GLB file existence, and 5-language names', () => {
    assert.equal(POSES_DB.length, 241, `Expected 241 poses, got ${POSES_DB.length}`);
    const validCategories = new Set<string>(POSE_CATEGORIES);
    const seenIds = new Set<string>();
    const issues: string[] = [];

    for (const pose of POSES_DB) {
      if (seenIds.has(pose.id)) issues.push(`Duplicate pose id: ${pose.id}`);
      seenIds.add(pose.id);

      if (!validCategories.has(pose.category)) {
        issues.push(`Pose "${pose.id}" has unknown category "${pose.category}"`);
      }
      if (!Number.isFinite(pose.bestFrame) || pose.bestFrame < 0 || pose.bestFrame > 1) {
        issues.push(`Pose "${pose.id}" has invalid bestFrame=${pose.bestFrame}`);
      }

      const glbPath = resolve(process.cwd(), 'public', 'poses', 'animations', `${pose.id}.glb`);
      if (!existsSync(glbPath)) {
        issues.push(`Pose "${pose.id}" missing GLB asset: ${glbPath}`);
      }

      for (const lang of ALL_LANGS) {
        const name = getLocalizedPoseName(pose, lang);
        if (!name?.trim()) {
          issues.push(`Pose "${pose.id}"[${lang}] empty localized name`);
        }
      }

      const hay = getPoseSearchHaystack(pose);
      if (!hay.includes(pose.id.toLowerCase())) {
        issues.push(`Pose "${pose.id}" missing id in search haystack`);
      }
    }

    for (const site of EXTERNAL_POSE_SITES) {
      const tr = EXTERNAL_POSE_SITES_I18N[site.name];
      if (!tr) {
        issues.push(`EXTERNAL_POSE_SITES "${site.name}" missing from EXTERNAL_POSE_SITES_I18N`);
      } else {
        for (const lang of ALL_LANGS) {
          if (!tr[lang]?.trim()) issues.push(`EXTERNAL_POSE_SITES_I18N["${site.name}"][${lang}] empty`);
        }
      }
    }

    assert.equal(issues.length, 0, `POSES_DB issues (${issues.length}):\n${issues.slice(0, 30).join('\n')}`);
  });
});
