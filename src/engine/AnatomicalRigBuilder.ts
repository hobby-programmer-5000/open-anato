import * as THREE from 'three';
import { createAnatomicalSkeleton } from './rig/rigBoneSpecs';
import { buildRiggedAnatomyMeshes, createApplyDisplayStyle } from './rig/rigSkinning';
import { createRigKinematics } from './rig/rigKinematics';
import { createSharedHyperrealUniforms, type SharedHyperrealUniforms } from './AnatomicalTissueShader';
import type { AnatomicalRigInstance, RiggedAnatomyMesh } from './rig/rigTypes';

export type { AnatomicalRigInstance, RiggedAnatomyMesh };

/**
 * Builds the 64-bone anatomical articulation rig, GPU Dual-Quaternion + OpenSim bone-wrapping
 * SkinnedMeshes, histological tissue optics, live biomechanical strain kinematics, and display style controller from `body.glb`.
 */
export function buildAnatomicalRigFromBodyGltf(
  rawScene: THREE.Group,
  sharedHyperreal: SharedHyperrealUniforms = createSharedHyperrealUniforms(true)
): AnatomicalRigInstance {
  const rigRoot = new THREE.Group();
  rigRoot.name = 'AnatomicalArticulationRig';

  const skeletonBundle = createAnatomicalSkeleton(rigRoot);
  const { meshes, sharedWrapUniforms } = buildRiggedAnatomyMeshes(rawScene, rigRoot, skeletonBundle, sharedHyperreal);
  const { applyDofs, extractDofsFromBone, syncBoneBoundingSpheres } = createRigKinematics(
    rigRoot,
    skeletonBundle,
    meshes,
    sharedWrapUniforms
  );
  const applyDisplayStyle = createApplyDisplayStyle(skeletonBundle.pivotMarkers, meshes);

  return {
    rigRoot,
    rootBone: skeletonBundle.rootBone,
    skeleton: skeletonBundle.skeleton,
    bones: skeletonBundle.bones,
    boneRestPositions: skeletonBundle.boneRestPositions,
    boneWorldRest: skeletonBundle.boneWorldRest,
    meshes,
    pivotMarkersGroup: skeletonBundle.pivotMarkersGroup,
    pivotMarkers: skeletonBundle.pivotMarkers,
    applyDofs,
    extractDofsFromBone,
    syncBoneBoundingSpheres,
    applyDisplayStyle,
  };
}
