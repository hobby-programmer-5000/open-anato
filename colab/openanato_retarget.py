"""
OpenAnato 74-DOF Anatomical Motion Retargeter (Apache-2.0)

Converts 3D human motion sequences from:
  1. RTMW3D / COCO-WholeBody 133 keypoints (`rtmlib`, Apache-2.0)
  2. NVIDIA Kimodo (`nv-tlabs/kimodo`, Apache-2.0 + NVIDIA Open Model License) SOMA-77 `.npz`
  3. NVIDIA GEM-X (`NVlabs/GEM-X`, Apache-2.0 + NVIDIA Open Model License) SOMA-77 `.npz`
  4. Generic SMPL-free / MHR / Anny / BVH joint dictionaries

into OpenAnato's exact 64-bone / 74-DOF physiological coordinate schema (`openanato-motion-v1` JSON),
ready to drag-and-drop directly into OpenAnato's `관절·근육 조종` (Articulation Lab) to drive
real-time GPU Dual-Quaternion Skinning, 15 OpenSim bone-wrap surfaces, live `%ΔL` strain heatmaps,
and isovolumetric muscle belly bulging & thinning!
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

# Exact 74-DOF physiological bounds matching `src/data/articulationDb.ts` (AAOS / JOA ROM)
OPENANATO_DOF_BOUNDS: Dict[str, Tuple[float, float, float]] = {
    # id: (min, max, default)
    "body_pitch": (-180.0, 180.0, 0.0),
    "body_roll": (-180.0, 180.0, 0.0),
    "body_yaw": (-180.0, 180.0, 0.0),
    "body_height": (-50.0, 120.0, 0.0),
    "jaw_open": (0.0, 45.0, 0.0),
    "jaw_shift": (-12.0, 12.0, 0.0),
    "neck_flex": (-65.0, 70.0, 0.0),
    "neck_lat": (-50.0, 50.0, 0.0),
    "neck_rot": (-85.0, 85.0, 0.0),
    "thoracic_flex": (-35.0, 65.0, 0.0),
    "thoracic_lat": (-35.0, 35.0, 0.0),
    "thoracic_rot": (-55.0, 55.0, 0.0),
    "lumbar_flex": (-45.0, 70.0, 0.0),
    "lumbar_lat": (-35.0, 35.0, 0.0),
    "lumbar_rot": (-30.0, 30.0, 0.0),
    "pelvis_tilt": (-45.0, 65.0, 0.0),
    "pelvis_obliq": (-30.0, 30.0, 0.0),
    "pelvis_rot": (-60.0, 60.0, 0.0),
}

_SIDE_DOF_TEMPLATES: List[Tuple[str, float, float, float]] = [
    ("clav_elev_{s}", -10.0, 35.0, 0.0),
    ("clav_prot_{s}", -25.0, 25.0, 0.0),
    ("scap_rot_{s}", -15.0, 60.0, 0.0),
    ("sh_flex_{s}", -70.0, 185.0, 0.0),
    ("sh_abd_{s}", -45.0, 180.0, 0.0),
    ("sh_rot_{s}", -90.0, 105.0, 0.0),
    ("elbow_flex_{s}", 0.0, 150.0, 0.0),
    ("forearm_pron_{s}", -85.0, 85.0, -85.0),
    ("wrist_flex_{s}", -70.0, 80.0, 0.0),
    ("wrist_dev_{s}", -30.0, 20.0, 0.0),
    ("fingers_curl_{s}", -25.0, 95.0, 0.0),
    ("fingers_spread_{s}", -10.0, 30.0, 0.0),
    ("thumb_opp_{s}", -25.0, 80.0, 0.0),
    ("thumb_flex_{s}", -25.0, 90.0, 0.0),
    ("index_curl_{s}", -25.0, 105.0, 0.0),
    ("middle_curl_{s}", -25.0, 105.0, 0.0),
    ("ring_curl_{s}", -25.0, 105.0, 0.0),
    ("pinky_curl_{s}", -25.0, 105.0, 0.0),
    ("hip_flex_{s}", -40.0, 145.0, 0.0),
    ("hip_abd_{s}", -35.0, 85.0, 0.0),
    ("hip_rot_{s}", -55.0, 65.0, 0.0),
    ("knee_flex_{s}", 0.0, 155.0, 0.0),
    ("knee_rot_{s}", -30.0, 30.0, 0.0),
    ("ankle_flex_{s}", -65.0, 35.0, 0.0),
    ("foot_inv_{s}", -25.0, 40.0, 0.0),
    ("toes_ext_{s}", -55.0, 75.0, 0.0),
    ("toe_big_ext_{s}", -50.0, 80.0, 0.0),
    ("toes_spread_{s}", 0.0, 25.0, 0.0),
]

for _s in ("l", "r"):
    for _tpl, _mn, _mx, _dv in _SIDE_DOF_TEMPLATES:
        OPENANATO_DOF_BOUNDS[_tpl.format(s=_s)] = (_mn, _mx, _dv)

ALL_74_DOF_IDS: List[str] = list(OPENANATO_DOF_BOUNDS.keys())
assert len(ALL_74_DOF_IDS) == 74, f"Expected 74 DOFs, got {len(ALL_74_DOF_IDS)}"

# Standard COCO-WholeBody 133 keypoint indices (used by rtmlib Wholebody3d / RTMW3D)
COCO133 = {
    "nose": 0,
    "left_eye": 1,
    "right_eye": 2,
    "left_ear": 3,
    "right_ear": 4,
    "left_shoulder": 5,
    "right_shoulder": 6,
    "left_elbow": 7,
    "right_elbow": 8,
    "left_wrist": 9,
    "right_wrist": 10,
    "left_hip": 11,
    "right_hip": 12,
    "left_knee": 13,
    "right_knee": 14,
    "left_ankle": 15,
    "right_ankle": 16,
    "left_big_toe": 17,
    "left_small_toe": 18,
    "left_heel": 19,
    "right_big_toe": 20,
    "right_small_toe": 21,
    "right_heel": 22,
    # Hands: 21 keypoints each starting at 91 (left) and 112 (right)
    # Local offsets: 0=wrist, 1-4=thumb(cmc,mcp,ip,tip), 5-8=index, 9-12=middle, 13-16=ring, 17-20=pinky
    "left_hand_start": 91,
    "right_hand_start": 112,
}


def _norm(v: np.ndarray, fallback: Optional[np.ndarray] = None) -> np.ndarray:
    n = float(np.linalg.norm(v))
    if n < 1e-7:
        return np.array([0.0, 1.0, 0.0], dtype=np.float64) if fallback is None else fallback.copy()
    return v / n


def _clamp(val: float, lo: float, hi: float) -> float:
    return float(max(lo, min(hi, val)))


def _angle_deg(u: np.ndarray, v: np.ndarray) -> float:
    un = _norm(u)
    vn = _norm(v)
    return math.degrees(math.acos(_clamp(float(np.dot(un, vn)), -1.0, 1.0)))


def _build_basis_from_left_up(left_vec: np.ndarray, up_vec: np.ndarray) -> np.ndarray:
    """
    Constructs a right-handed OpenAnato basis matrix R = [eX | eY | eZ] where:
      +X = Anatomical Left
      +Y = Superior (Up)
      +Z = Anterior (Forward) = normalize(eX x eY)
    """
    y = _norm(up_vec, np.array([0.0, 1.0, 0.0]))
    x_raw = left_vec - float(np.dot(left_vec, y)) * y
    x = _norm(x_raw, np.array([1.0, 0.0, 0.0]))
    z = _norm(np.cross(x, y), np.array([0.0, 0.0, 1.0]))
    x = _norm(np.cross(y, z), np.array([1.0, 0.0, 0.0]))
    return np.column_stack([x, y, z])


def euler_from_mat_yxz_deg(R: np.ndarray) -> Tuple[float, float, float]:
    """
    Exact inverse of Three.js `Euler(rx, ry, rz, 'YXZ')` where R = Ry(ry) @ Rx(rx) @ Rz(rz).
    Returns (rx_deg, ry_deg, rz_deg).
    """
    sin_x = _clamp(-float(R[1, 2]), -1.0, 1.0)
    rx = math.asin(sin_x)
    if abs(math.cos(rx)) > 1e-4:
        ry = math.atan2(float(R[0, 2]), float(R[2, 2]))
        rz = math.atan2(float(R[1, 0]), float(R[1, 1]))
    else:
        ry = math.atan2(-float(R[2, 0]), float(R[0, 0]))
        rz = 0.0
    return math.degrees(rx), math.degrees(ry), math.degrees(rz)


def _solve_ball_socket_zxy(
    u_limb: np.ndarray,
    side_sign: float,
    v_bend_ref: Optional[np.ndarray],
    flex_bounds: Tuple[float, float],
    abd_bounds: Tuple[float, float],
    rot_bounds: Tuple[float, float],
    prev_flex: Optional[float] = None,
    prev_abd: Optional[float] = None,
    prev_rot: Optional[float] = None,
    bend_angle_deg: float = 45.0,
    bend_ref_is_posterior: bool = False,
) -> Tuple[float, float, float]:
    """
    Exact inverse of OpenAnato's shoulder ZXY Euler convention:
      `setEuler(bone, -flex, s * rot, s * abd, 'ZXY')`
    where rest limb points along (0, -1, 0):
      u = Rz(s*abd) @ Rx(-flex) @ (0, -1, 0)
        = (sin(s*abd) * cos(flex), -cos(abd) * cos(flex), sin(flex))

    Handles BOTH frontal overhead elevation (abd -> 180 deg) and sagittal overhead
    elevation (flex -> 180 deg) continuously without gimbal flips, and smoothly holds
    axial rotation (`rot`) near full elbow extension instead of snapping to 0 deg!
    """
    u = _norm(u_limb, np.array([0.0, -1.0, 0.0]))
    ux, uy, uz = float(u[0]), float(u[1]), float(u[2])
    s = side_sign  # +1 left, -1 right

    # Candidate A: primary branch (|flex| <= 90, abd in [-180, 180])
    flex_a = math.degrees(math.asin(_clamp(uz, -1.0, 1.0)))
    cos_fa = math.cos(math.radians(flex_a))
    if abs(cos_fa) > 1e-4:
        abd_a = math.degrees(math.atan2(s * ux / cos_fa, -uy / cos_fa))
    else:
        abd_a = prev_abd if prev_abd is not None else 0.0

    # Candidate B: sagittal overhead branch (flex in [90, 180] or [-180, -90])
    flex_b = (180.0 - flex_a) if uz >= 0.0 else (-180.0 - flex_a)
    cos_fb = math.cos(math.radians(flex_b))
    if abs(cos_fb) > 1e-4:
        abd_b = math.degrees(math.atan2(s * ux / cos_fb, -uy / cos_fb))
    else:
        abd_b = prev_abd if prev_abd is not None else 0.0

    def _score(fl: float, ab: float) -> float:
        pen = 0.0
        if fl < flex_bounds[0]:
            pen += (flex_bounds[0] - fl) * 4.0
        elif fl > flex_bounds[1]:
            pen += (fl - flex_bounds[1]) * 4.0
        if ab < abd_bounds[0]:
            pen += (abd_bounds[0] - ab) * 4.0
        elif ab > abd_bounds[1]:
            pen += (ab - abd_bounds[1]) * 4.0
        cont = 0.0
        if prev_flex is not None and prev_abd is not None:
            cont = 0.25 * (abs(fl - prev_flex) + abs(ab - prev_abd))
        nat = abs(ab) * 0.15 if (uz > abs(ux) and uy > 0.0) else abs(fl) * 0.05
        return pen + cont + nat

    if _score(flex_b, abd_b) < _score(flex_a, abd_a):
        flex_deg, abd_deg = flex_b, abd_b
    else:
        flex_deg, abd_deg = flex_a, abd_a

    flex_deg = _clamp(flex_deg, flex_bounds[0], flex_bounds[1])
    abd_deg = _clamp(abd_deg, abd_bounds[0], abd_bounds[1])

    # Solve axial internal/external rotation with smooth continuity near straight lockout!
    fallback_rot = prev_rot if prev_rot is not None else 0.0
    rot_deg = fallback_rot
    w_rot = _clamp((bend_angle_deg - 10.0) / 18.0, 0.0, 1.0)
    if v_bend_ref is not None and w_rot > 1e-4:
        v_perp = v_bend_ref - float(np.dot(v_bend_ref, u)) * u
        if float(np.linalg.norm(v_perp)) > 0.12:
            v_perp = _norm(v_perp)
            cz, sz = math.cos(math.radians(s * abd_deg)), math.sin(math.radians(s * abd_deg))
            cx, sx = math.cos(math.radians(-flex_deg)), math.sin(math.radians(-flex_deg))
            Rz = np.array([[cz, -sz, 0.0], [sz, cz, 0.0], [0.0, 0.0, 1.0]])
            Rx = np.array([[1.0, 0.0, 0.0], [0.0, cx, -sx], [0.0, sx, cx]])
            R_swing = Rz @ Rx
            v_local = R_swing.T @ v_perp
            if bend_ref_is_posterior:
                v_local = -v_local
            ry_rad = math.atan2(float(v_local[0]), float(v_local[2]))
            rot_measured = _clamp(math.degrees(ry_rad) * s, rot_bounds[0], rot_bounds[1])
            rot_deg = _clamp((1.0 - w_rot) * fallback_rot + w_rot * rot_measured, rot_bounds[0], rot_bounds[1])

    return flex_deg, abd_deg, rot_deg


def _solve_ball_socket_xzy(
    u_limb: np.ndarray,
    side_sign: float,
    v_bend_ref: Optional[np.ndarray],
    flex_bounds: Tuple[float, float],
    abd_bounds: Tuple[float, float],
    rot_bounds: Tuple[float, float],
    prev_flex: Optional[float] = None,
    prev_rot: Optional[float] = None,
    bend_angle_deg: float = 45.0,
    bend_ref_is_posterior: bool = True,
) -> Tuple[float, float, float]:
    """
    Exact ISB Grood-Suntay inverse of OpenAnato's hip XZY Euler convention:
      `setEuler(bone, -flex, s * rot, s * abd, 'XZY')`
    where R = Rx(-flex) @ Rz(s*abd) @ Ry(s*rot) and rest femur points along (0, -1, 0):
      u = (s * sin(abd), -cos(abd) * cos(flex), cos(abd) * sin(flex))

    Completely GIMBAL-LOCK FREE across the entire deep-squat / lunge flexion range (-40° .. +145°)!
    """
    u = _norm(u_limb, np.array([0.0, -1.0, 0.0]))
    ux, uy, uz = float(u[0]), float(u[1]), float(u[2])
    s = side_sign  # +1 left, -1 right

    abd_deg = math.degrees(math.asin(_clamp(s * ux, -1.0, 1.0)))
    cos_abd = math.cos(math.radians(abd_deg))
    if abs(cos_abd) > 1e-4 and (uy * uy + uz * uz) > 1e-8:
        flex_deg = math.degrees(math.atan2(uz, -uy))
    else:
        flex_deg = prev_flex if prev_flex is not None else 0.0

    flex_deg = _clamp(flex_deg, flex_bounds[0], flex_bounds[1])
    abd_deg = _clamp(abd_deg, abd_bounds[0], abd_bounds[1])

    fallback_rot = prev_rot if prev_rot is not None else 0.0
    rot_deg = fallback_rot
    w_rot = _clamp((bend_angle_deg - 10.0) / 18.0, 0.0, 1.0)
    if v_bend_ref is not None and w_rot > 1e-4:
        v_perp = v_bend_ref - float(np.dot(v_bend_ref, u)) * u
        if float(np.linalg.norm(v_perp)) > 0.12:
            v_perp = _norm(v_perp)
            cx, sx = math.cos(math.radians(-flex_deg)), math.sin(math.radians(-flex_deg))
            cz, sz = math.cos(math.radians(s * abd_deg)), math.sin(math.radians(s * abd_deg))
            Rx = np.array([[1.0, 0.0, 0.0], [0.0, cx, -sx], [0.0, sx, cx]])
            Rz = np.array([[cz, -sz, 0.0], [sz, cz, 0.0], [0.0, 0.0, 1.0]])
            R_swing = Rx @ Rz
            v_local = R_swing.T @ v_perp
            if bend_ref_is_posterior:
                v_local = -v_local
            ry_rad = math.atan2(float(v_local[0]), float(v_local[2]))
            rot_measured = _clamp(math.degrees(ry_rad) * s, rot_bounds[0], rot_bounds[1])
            rot_deg = _clamp((1.0 - w_rot) * fallback_rot + w_rot * rot_measured, rot_bounds[0], rot_bounds[1])

    return flex_deg, abd_deg, rot_deg


def smooth_dof_matrix(
    frames: np.ndarray,
    dof_ids: Sequence[str],
    window: int = 7,
    sigma: float = 1.6,
) -> np.ndarray:
    """
    Zero-phase Gaussian temporal smoothing (pure NumPy, no SciPy required).
    Handles circular angle wrap on `body_yaw` / `body_pitch` / `body_roll` cleanly.
    """
    T, D = frames.shape
    if T < 3 or window <= 1:
        return frames.copy()

    half = max(1, window // 2)
    x = np.arange(-half, half + 1, dtype=np.float64)
    kernel = np.exp(-0.5 * (x / max(sigma, 0.4)) ** 2)
    kernel /= kernel.sum()

    out = frames.copy()
    wrap_set = {"body_yaw", "body_pitch", "body_roll"}
    for j, dof_id in enumerate(dof_ids):
        col = frames[:, j].astype(np.float64)
        if dof_id in wrap_set:
            rad = np.deg2rad(col)
            s_pad = np.pad(np.sin(rad), half, mode="edge")
            c_pad = np.pad(np.cos(rad), half, mode="edge")
            s_sm = np.convolve(s_pad, kernel, mode="valid")
            c_sm = np.convolve(c_pad, kernel, mode="valid")
            out[:, j] = np.rad2deg(np.arctan2(s_sm, c_sm))
        else:
            pad = np.pad(col, half, mode="edge")
            out[:, j] = np.convolve(pad, kernel, mode="valid")
    return out


def clamp_dof_matrix(frames: np.ndarray, dof_ids: Sequence[str]) -> np.ndarray:
    out = frames.copy()
    for j, dof_id in enumerate(dof_ids):
        lo, hi, _ = OPENANATO_DOF_BOUNDS[dof_id]
        out[:, j] = np.clip(out[:, j], lo, hi)
    return out


def canonicalize_world_landmarks(
    joints_dict: Dict[str, np.ndarray],
    up_axis: str = "y",
) -> Dict[str, np.ndarray]:
    """
    Canonicalizes a dictionary of named 3D joint trajectories `[T, 3]` into
    OpenAnato's exact Right-Handed Y-Up coordinate system (+X=Left, +Y=Up, +Z=Forward).
    `up_axis`: 'y' (default for RTMW3D / NVIDIA Kimodo / GEM-X / SOMA), 'z' (Blender/Isaac Z-up), or '-y' (OpenCV camera).
    """
    keys = list(joints_dict.keys())
    stacked = np.stack([joints_dict[k].astype(np.float64) for k in keys], axis=1)  # [T, K, 3]
    idx = {k: i for i, k in enumerate(keys)}

    if up_axis == "z":
        # Blender / Isaac Z-up (X, Y, Z) -> OpenAnato Y-up (X, Z, -Y)
        stacked = np.stack([stacked[..., 0], stacked[..., 2], -stacked[..., 1]], axis=-1)
    elif up_axis == "-y":
        # OpenCV camera image-space (X right, Y down, Z forward) -> Y-up (X, -Y, -Z)
        stacked = np.stack([stacked[..., 0], -stacked[..., 1], -stacked[..., 2]], axis=-1)

    # Verify right-handedness (+X = Left, +Y = Up => +Z = cross(Left, Up) = Forward)
    if all(k in idx for k in ("left_hip", "right_hip", "left_shoulder", "right_shoulder")):
        mid_sh = 0.5 * (stacked[:, idx["left_shoulder"]] + stacked[:, idx["right_shoulder"]])
        mid_hip = 0.5 * (stacked[:, idx["left_hip"]] + stacked[:, idx["right_hip"]])
        left_v = np.median(stacked[:, idx["left_hip"]] - stacked[:, idx["right_hip"]], axis=0)
        up_v = np.median(mid_sh - mid_hip, axis=0)
        rh_fwd = _norm(np.cross(left_v, up_v))

        # Check anterior cues (feet toe-heel or nose-ear) — invariant to supine/prone/handstand!
        ant_cues = []
        if "left_big_toe" in idx and "left_heel" in idx:
            ant_cues.append(np.median(stacked[:, idx["left_big_toe"]] - stacked[:, idx["left_heel"]], axis=0))
        if "right_big_toe" in idx and "right_heel" in idx:
            ant_cues.append(np.median(stacked[:, idx["right_big_toe"]] - stacked[:, idx["right_heel"]], axis=0))
        if "nose" in idx and "left_ear" in idx and "right_ear" in idx:
            ear_mid = 0.5 * (stacked[:, idx["left_ear"]] + stacked[:, idx["right_ear"]])
            ant_cues.append(np.median(stacked[:, idx["nose"]] - ear_mid, axis=0))

        if ant_cues:
            mean_ant = np.mean(ant_cues, axis=0)
            if float(np.dot(rh_fwd, mean_ant)) < -1e-4:
                # Input was left-handed (e.g., flipped depth Z): mirror Z to restore right-handedness
                stacked[..., 2] = -stacked[..., 2]

    return {k: stacked[:, idx[k]] for k in keys}


def _extract_hand_dofs(
    hand_pts: np.ndarray,
    u_forearm: np.ndarray,
    side_sign: float,
    R_elbow_world: np.ndarray,
) -> Dict[str, float]:
    """
    Extracts wrist_flex, wrist_dev, forearm_pron, fingers_spread, thumb_opp, thumb_flex,
    and individual index/middle/ring/pinky curls from 21 hand 3D keypoints (MediaPipe/COCO order).
    """
    out: Dict[str, float] = {}
    if hand_pts.shape != (21, 3) or float(np.linalg.norm(hand_pts[9] - hand_pts[0])) < 1e-4:
        return out

    wrist = hand_pts[0]
    i_mcp, m_mcp, r_mcp, p_mcp = hand_pts[5], hand_pts[9], hand_pts[13], hand_pts[17]

    # Hand distal axis (wrist -> middle MCP) and radial-ulnar width axis (pinky -> index MCP)
    h_down = _norm(m_mcp - wrist)
    h_rad_raw = i_mcp - p_mcp  # points toward thumb (radial = +s*X in rest supinated frame)
    h_rad = _norm(h_rad_raw - float(np.dot(h_rad_raw, h_down)) * h_down)
    # Palm normal (+Z anterior in rest supinated frame): for left (s=+1), cross(+X, -Y) = -Z -> negate
    # Check: (+1, 0, 0) x (0, -1, 0) = (0, 0, -1). So palmar (+Z) = cross(h_down, s*h_rad) = (0,-1,0)x(+1,0,0) = (0,0,+1)!
    h_palm = _norm(np.cross(h_down, side_sign * h_rad))

    # Forearm pronation: compare radial vector `h_rad` against elbow-frame lateral axis (+s*X) & anterior (+Z)
    rad_in_elbow = R_elbow_world.T @ h_rad
    # Rest supinated (-85 deg): h_rad = (+s, 0, 0); neutral (0 deg): h_rad = (0, 0, +1); pronated (+85 deg): h_rad = (-s, 0, 0)
    # Wait: pronation rotates thumb from lateral (+s*X) -> anterior (+Z) -> medial (-s*X)!
    # Angle from anterior (+Z) toward medial (-s*X):
    pron_deg = math.degrees(math.atan2(-side_sign * float(rad_in_elbow[0]), float(rad_in_elbow[2])))
    out["forearm_pron"] = _clamp(pron_deg, -85.0, 85.0)

    # Wrist flexion/extension & radial/ulnar deviation relative to forearm axis
    # Build forearm frame rotated by pronation around its long axis
    f_down = _norm(u_forearm)
    # Project h_down onto forearm sagittal (h_palm) and radial (h_rad) planes
    w_flex = math.degrees(math.atan2(float(np.dot(h_down, h_palm)), float(np.dot(h_down, f_down))))
    w_dev = math.degrees(math.atan2(float(np.dot(h_down, h_rad)), float(np.dot(h_down, f_down))))
    out["wrist_flex"] = _clamp(w_flex, -70.0, 80.0)
    out["wrist_dev"] = _clamp(w_dev, -30.0, 20.0)

    # Individual finger curls (index=5..8, middle=9..12, ring=13..16, pinky=17..20)
    for name, base_i in (("index", 5), ("middle", 9), ("ring", 13), ("pinky", 17)):
        mcp, pip, dip, tip = hand_pts[base_i], hand_pts[base_i + 1], hand_pts[base_i + 2], hand_pts[base_i + 3]
        v_meta = _norm(mcp - wrist)
        v_prox = _norm(pip - mcp)
        v_mid = _norm(dip - pip)
        v_dist = _norm(tip - dip)
        ang_mcp = _angle_deg(v_meta, v_prox)
        ang_pip = _angle_deg(v_prox, v_mid)
        ang_dip = _angle_deg(v_mid, v_dist)
        # Signed check: if proximal curls backward (dorsal hyperextension), sign negative
        sign_mcp = 1.0 if float(np.dot(v_prox - v_meta, h_palm)) >= -0.05 else -1.0
        curl = 0.55 * (sign_mcp * ang_mcp) + 0.35 * ang_pip + 0.10 * ang_dip
        out[f"{name}_curl"] = _clamp(curl, -25.0, 105.0)

    # Finger spread (angle between index & pinky proximal rays in palm plane)
    v_i_p = hand_pts[6] - hand_pts[5]
    v_p_p = hand_pts[18] - hand_pts[17]
    v_i_p = _norm(v_i_p - float(np.dot(v_i_p, h_palm)) * h_palm)
    v_p_p = _norm(v_p_p - float(np.dot(v_p_p, h_palm)) * h_palm)
    spread = (_angle_deg(v_i_p, v_p_p) - 10.0) * 0.75
    out["fingers_spread"] = _clamp(spread, -10.0, 30.0)

    # Thumb opposition & flexion (1=cmc, 2=mcp, 3=ip, 4=tip)
    t_cmc, t_mcp, t_ip, t_tip = hand_pts[1], hand_pts[2], hand_pts[3], hand_pts[4]
    v_t1 = _norm(t_mcp - t_cmc)
    v_t2 = _norm(t_ip - t_mcp)
    v_t3 = _norm(t_tip - t_ip)
    # Opposition rises as thumb tip moves across palm (toward pinky/palm normal)
    t_dir = _norm(t_tip - t_cmc)
    opp_score = float(np.dot(t_dir, h_palm)) * 65.0 + float(np.dot(t_dir, -h_rad)) * 55.0
    out["thumb_opp"] = _clamp(opp_score, -25.0, 80.0)
    out["thumb_flex"] = _clamp(0.55 * _angle_deg(v_t1, v_t2) + 0.45 * _angle_deg(v_t2, v_t3), -25.0, 90.0)

    return out


def retarget_named_joints_to_openanato(
    joints_dict: Dict[str, np.ndarray],
    fps: float = 30.0,
    name: str = "Retargeted Motion",
    source: str = "custom",
    up_axis: str = "y",
    smooth_window: int = 7,
    rom_clamp: bool = True,
    keep_world_yaw: bool = True,
    hand_joints_left: Optional[np.ndarray] = None,
    hand_joints_right: Optional[np.ndarray] = None,
    foot_contacts: Optional[np.ndarray] = None,
    prompt: Optional[str] = None,
    video_ref: Optional[str] = None,
    license_str: Optional[str] = None,
) -> Dict[str, object]:
    """
    Core OpenAnato 74-DOF biomechanical retargeting engine.

    Required keys in `joints_dict` (each `[T, 3]`):
      left_hip, right_hip, left_shoulder, right_shoulder,
      left_elbow, right_elbow, left_wrist, right_wrist,
      left_knee, right_knee, left_ankle, right_ankle
    Optional enrichment keys:
      pelvis, spine, thorax, neck, head, nose, left_ear, right_ear,
      left_big_toe, left_small_toe, left_heel, right_big_toe, right_small_toe, right_heel
    """
    canon = canonicalize_world_landmarks(joints_dict, up_axis=up_axis)
    T = canon["left_hip"].shape[0]
    dof_ids = ALL_74_DOF_IDS
    dof_idx = {d: i for i, d in enumerate(dof_ids)}

    frames = np.zeros((T, len(dof_ids)), dtype=np.float64)
    for j, d in enumerate(dof_ids):
        frames[:, j] = OPENANATO_DOF_BOUNDS[d][2]  # defaultVal (e.g., forearm_pron = -85)

    # Estimate studio ground level from 5th percentile of lowest ankle/foot Y across clip
    foot_y_samples = []
    for k in ("left_heel", "right_heel", "left_big_toe", "right_big_toe", "left_ankle", "right_ankle"):
        if k in canon:
            foot_y_samples.append(canon[k][:, 1])
    if foot_y_samples:
        min_foot_y = np.min(np.stack(foot_y_samples, axis=0), axis=0)
        ground_y = float(np.percentile(min_foot_y, 5))
    else:
        min_foot_y = np.zeros(T, dtype=np.float64)
        ground_y = 0.0

    # Estimate approximate person height for scaling body_height into cm
    mid_sh_all = 0.5 * (canon["left_shoulder"] + canon["right_shoulder"])
    mid_hip_all = 0.5 * (canon["left_hip"] + canon["right_hip"])
    torso_len = float(np.median(np.linalg.norm(mid_sh_all - mid_hip_all, axis=1)))
    meter_scale = 0.52 / max(torso_len, 1e-4)  # average shoulder-to-hip distance ~0.52m on 2m OpenAnato rig

    # Keep track of previous frame shoulder/hip angles (flex, abd, rot) for continuous branch selection
    prev_sh = {"l": (None, None, None), "r": (None, None, None)}
    prev_hip = {"l": (None, None, None), "r": (None, None, None)}
    initial_yaw: Optional[float] = None

    for t in range(T):
        hip_l, hip_r = canon["left_hip"][t], canon["right_hip"][t]
        sh_l, sh_r = canon["left_shoulder"][t], canon["right_shoulder"][t]
        mid_hip = canon["pelvis"][t] if "pelvis" in canon else 0.5 * (hip_l + hip_r)
        mid_sh = canon["thorax"][t] if "thorax" in canon else 0.5 * (sh_l + sh_r)
        spine_mid = canon["spine"][t] if "spine" in canon else 0.5 * (mid_hip + mid_sh)

        # 1. Pelvis & Thorax anatomical orthonormal frames
        R_pelvis_world = _build_basis_from_left_up(hip_l - hip_r, spine_mid - mid_hip)
        R_thorax_world = _build_basis_from_left_up(sh_l - sh_r, mid_sh - spine_mid)

        p_pitch, p_yaw, p_roll = euler_from_mat_yxz_deg(R_pelvis_world)
        if initial_yaw is None:
            initial_yaw = p_yaw

        rel_yaw = ((p_yaw - initial_yaw + 180.0) % 360.0) - 180.0 if keep_world_yaw else 0.0

        # Separate extreme whole-body orientation (supine/prone/side-lying/handstand) from standing pelvic tilt
        if abs(p_pitch) > 55.0 or abs(p_roll) > 45.0:
            body_pitch, body_roll, body_yaw = p_pitch, p_roll, rel_yaw
            pelvis_tilt, pelvis_obliq, pelvis_rot = 0.0, 0.0, 0.0
        else:
            body_pitch, body_roll, body_yaw = 0.0, 0.0, rel_yaw
            pelvis_tilt = _clamp(p_pitch, -45.0, 65.0)
            pelvis_obliq = _clamp(p_roll, -30.0, 30.0)
            pelvis_rot = 0.0

        frames[t, dof_idx["body_pitch"]] = body_pitch
        frames[t, dof_idx["body_roll"]] = body_roll
        frames[t, dof_idx["body_yaw"]] = body_yaw
        frames[t, dof_idx["body_height"]] = _clamp((float(min_foot_y[t]) - ground_y) * meter_scale * 100.0, -50.0, 120.0)

        frames[t, dof_idx["pelvis_tilt"]] = pelvis_tilt
        frames[t, dof_idx["pelvis_obliq"]] = pelvis_obliq
        frames[t, dof_idx["pelvis_rot"]] = pelvis_rot

        # 2. Spine (Pelvis -> Thorax relative orientation, split into Lumbar & Thoracic)
        R_spine_rel = R_pelvis_world.T @ R_thorax_world
        sp_flex, sp_rot, sp_lat = euler_from_mat_yxz_deg(R_spine_rel)
        frames[t, dof_idx["lumbar_flex"]] = sp_flex * 0.52
        frames[t, dof_idx["thoracic_flex"]] = sp_flex * 0.48
        frames[t, dof_idx["lumbar_lat"]] = sp_lat * 0.48
        frames[t, dof_idx["thoracic_lat"]] = sp_lat * 0.52
        frames[t, dof_idx["lumbar_rot"]] = sp_rot * 0.35
        frames[t, dof_idx["thoracic_rot"]] = sp_rot * 0.65

        # 3. Cervical / Head relative to Thorax
        if "head" in canon and "head_end" in canon and "left_eye" in canon and "right_eye" in canon:
            # Exact NVIDIA SOMA-77 cranium frame: +Y = (HeadEnd - Head), +X = (LeftEye - RightEye)
            h_up = _norm(canon["head_end"][t] - canon["head"][t])
            h_left = _norm(canon["left_eye"][t] - canon["right_eye"][t])
            R_head_world = _build_basis_from_left_up(h_left, h_up)
            R_neck_rel = R_thorax_world.T @ R_head_world
            nk_flex, nk_rot, nk_lat = euler_from_mat_yxz_deg(R_neck_rel)
            frames[t, dof_idx["neck_flex"]] = nk_flex
            frames[t, dof_idx["neck_rot"]] = nk_rot
            frames[t, dof_idx["neck_lat"]] = nk_lat
        elif "left_ear" in canon and "right_ear" in canon and "nose" in canon:
            ear_l, ear_r, nose = canon["left_ear"][t], canon["right_ear"][t], canon["nose"][t]
            ear_mid = 0.5 * (ear_l + ear_r)
            h_left = _norm(ear_l - ear_r)
            h_fwd = _norm(nose - ear_mid)
            h_up = _norm(np.cross(h_fwd, h_left))
            R_head_world = _build_basis_from_left_up(h_left, h_up)
            R_neck_rel = R_thorax_world.T @ R_head_world
            nk_flex, nk_rot, nk_lat = euler_from_mat_yxz_deg(R_neck_rel)
            frames[t, dof_idx["neck_flex"]] = nk_flex
            frames[t, dof_idx["neck_rot"]] = nk_rot
            frames[t, dof_idx["neck_lat"]] = nk_lat
        elif "head" in canon:
            neck_base = canon["neck"][t] if "neck" in canon else mid_sh
            head_dir_local = R_thorax_world.T @ _norm(canon["head"][t] - neck_base)
            frames[t, dof_idx["neck_flex"]] = math.degrees(math.atan2(float(head_dir_local[2]), float(head_dir_local[1])))
            frames[t, dof_idx["neck_lat"]] = math.degrees(math.atan2(-float(head_dir_local[0]), float(head_dir_local[1])))

        # 4. Bilateral Upper & Lower Limbs
        for side_name, s_char, s_sign in (("left", "l", 1.0), ("right", "r", -1.0)):
            # --- Upper Limb ---
            sh = canon[f"{side_name}_shoulder"][t]
            el = canon[f"{side_name}_elbow"][t]
            wr = canon[f"{side_name}_wrist"][t]

            u_upper_w = _norm(el - sh)
            u_fore_w = _norm(wr - el)
            u_upper_th = R_thorax_world.T @ u_upper_w
            u_fore_th = R_thorax_world.T @ u_fore_w

            elbow_flex = _clamp(_angle_deg(u_upper_w, u_fore_w), 0.0, 150.0)
            sh_flex, sh_abd, sh_rot = _solve_ball_socket_zxy(
                u_limb=u_upper_th,
                side_sign=s_sign,
                v_bend_ref=u_fore_th,
                flex_bounds=(-70.0, 185.0),
                abd_bounds=(-45.0, 180.0),
                rot_bounds=(-90.0, 105.0),
                prev_flex=prev_sh[s_char][0],
                prev_abd=prev_sh[s_char][1],
                prev_rot=prev_sh[s_char][2],
                bend_angle_deg=elbow_flex,
                bend_ref_is_posterior=False,
            )
            prev_sh[s_char] = (sh_flex, sh_abd, sh_rot)

            frames[t, dof_idx[f"sh_flex_{s_char}"]] = sh_flex
            frames[t, dof_idx[f"sh_abd_{s_char}"]] = sh_abd
            frames[t, dof_idx[f"sh_rot_{s_char}"]] = sh_rot
            frames[t, dof_idx[f"elbow_flex_{s_char}"]] = elbow_flex

            # Reconstruct elbow world basis for hand/pronation extraction
            cz, sz = math.cos(math.radians(s_sign * sh_abd)), math.sin(math.radians(s_sign * sh_abd))
            cx, sx = math.cos(math.radians(-sh_flex)), math.sin(math.radians(-sh_flex))
            cy, sy = math.cos(math.radians(s_sign * sh_rot)), math.sin(math.radians(s_sign * sh_rot))
            Rz_s = np.array([[cz, -sz, 0.0], [sz, cz, 0.0], [0.0, 0.0, 1.0]])
            Rx_s = np.array([[1.0, 0.0, 0.0], [0.0, cx, -sx], [0.0, sx, cx]])
            Ry_s = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]])
            ce, se = math.cos(math.radians(-elbow_flex)), math.sin(math.radians(-elbow_flex))
            Rx_e = np.array([[1.0, 0.0, 0.0], [0.0, ce, -se], [0.0, se, ce]])
            R_elbow_w = R_thorax_world @ Rz_s @ Rx_s @ Ry_s @ Rx_e

            h_arr = hand_joints_left if s_char == "l" else hand_joints_right
            if h_arr is not None:
                h_dofs = _extract_hand_dofs(h_arr[t], u_fore_w, s_sign, R_elbow_w)
                for hk, hv in h_dofs.items():
                    full_k = f"{hk}_{s_char}"
                    if full_k in dof_idx:
                        frames[t, dof_idx[full_k]] = hv
            else:
                # Natural neutral hammer forearm when no hand keypoints are available
                frames[t, dof_idx[f"forearm_pron_{s_char}"]] = 0.0

            # --- Lower Limb (ISB Grood-Suntay XZY: gimbal-free across deep squats 0°..145°!) ---
            hp = canon[f"{side_name}_hip"][t]
            kn = canon[f"{side_name}_knee"][t]
            ak = canon[f"{side_name}_ankle"][t]

            u_thigh_w = _norm(kn - hp)
            u_shin_w = _norm(ak - kn)
            u_thigh_p = R_pelvis_world.T @ u_thigh_w
            u_shin_p = R_pelvis_world.T @ u_shin_w

            knee_flex = _clamp(_angle_deg(u_thigh_w, u_shin_w), 0.0, 155.0)
            hip_flex, hip_abd, hip_rot = _solve_ball_socket_xzy(
                u_limb=u_thigh_p,
                side_sign=s_sign,
                v_bend_ref=u_shin_p,
                flex_bounds=(-40.0, 145.0),
                abd_bounds=(-35.0, 85.0),
                rot_bounds=(-55.0, 65.0),
                prev_flex=prev_hip[s_char][0],
                prev_rot=prev_hip[s_char][2],
                bend_angle_deg=knee_flex,
                bend_ref_is_posterior=True,
            )
            prev_hip[s_char] = (hip_flex, hip_abd, hip_rot)

            frames[t, dof_idx[f"hip_flex_{s_char}"]] = hip_flex
            frames[t, dof_idx[f"hip_abd_{s_char}"]] = hip_abd
            frames[t, dof_idx[f"hip_rot_{s_char}"]] = hip_rot
            frames[t, dof_idx[f"knee_flex_{s_char}"]] = knee_flex

            # Ankle & Subtalar from foot landmarks (heel, big toe, small toe)
            toe_key = f"{side_name}_big_toe"
            small_toe_key = f"{side_name}_small_toe"
            heel_key = f"{side_name}_heel"
            if toe_key in canon:
                foot_origin = canon[heel_key][t] if heel_key in canon else ak
                u_foot_w = _norm(canon[toe_key][t] - foot_origin)
                # Build shin frame via exact XZY hip FK + knee FK so ankle dorsiflexion is exact
                cx_h, sx_h = math.cos(math.radians(-hip_flex)), math.sin(math.radians(-hip_flex))
                cz_h, sz_h = math.cos(math.radians(s_sign * hip_abd)), math.sin(math.radians(s_sign * hip_abd))
                cy_h, sy_h = math.cos(math.radians(s_sign * hip_rot)), math.sin(math.radians(s_sign * hip_rot))
                ck, sk = math.cos(math.radians(knee_flex)), math.sin(math.radians(knee_flex))
                R_shin_w = (
                    R_pelvis_world
                    @ np.array([[1.0, 0.0, 0.0], [0.0, cx_h, -sx_h], [0.0, sx_h, cx_h]])
                    @ np.array([[cz_h, -sz_h, 0.0], [sz_h, cz_h, 0.0], [0.0, 0.0, 1.0]])
                    @ np.array([[cy_h, 0.0, sy_h], [0.0, 1.0, 0.0], [-sy_h, 0.0, cy_h]])
                    @ np.array([[1.0, 0.0, 0.0], [0.0, ck, -sk], [0.0, sk, ck]])
                )
                u_foot_shin = R_shin_w.T @ u_foot_w
                # Rest foot points along +Z (0, 0, 1); dorsiflexion pitches toe toward +Y!
                ankle_flex = math.degrees(math.atan2(float(u_foot_shin[1]), float(u_foot_shin[2])))
                frames[t, dof_idx[f"ankle_flex_{s_char}"]] = _clamp(ankle_flex, -65.0, 35.0)

                if small_toe_key in canon:
                    lat_foot_w = _norm(canon[small_toe_key][t] - canon[toe_key][t])
                    lat_foot_shin = R_shin_w.T @ lat_foot_w
                    # For left (s=+1), lateral edge is +X; inversion drops lateral edge (-Y) -> -lat_y
                    inv_deg = math.degrees(math.atan2(-float(lat_foot_shin[1]), s_sign * float(lat_foot_shin[0])))
                    frames[t, dof_idx[f"foot_inv_{s_char}"]] = _clamp(inv_deg, -25.0, 40.0)

    if smooth_window > 1:
        frames = smooth_dof_matrix(frames, dof_ids, window=smooth_window)
    if rom_clamp:
        frames = clamp_dof_matrix(frames, dof_ids)

    # Keep only DOFs that deviate from defaultVal by > 0.25 deg to keep JSON super compact!
    active_cols = [
        j
        for j, d in enumerate(dof_ids)
        if float(np.max(np.abs(frames[:, j] - OPENANATO_DOF_BOUNDS[d][2]))) > 0.25
    ]
    if not active_cols:
        active_cols = [0]

    kept_ids = [dof_ids[j] for j in active_cols]
    kept_frames = np.round(frames[:, active_cols], 1).tolist()

    clip_id = f"{source}-{''.join(c if c.isalnum() else '-' for c in name.lower()).strip('-')[:36]}-{int(datetime.now(timezone.utc).timestamp())}"
    clip: Dict[str, object] = {
        "schema": "openanato-motion-v1",
        "id": clip_id,
        "name": name,
        "source": source,
        "fps": round(float(fps), 2),
        "dofIds": kept_ids,
        "frames": kept_frames,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    if foot_contacts is not None:
        clip["footContacts"] = np.round(np.asarray(foot_contacts, dtype=np.float64), 2).tolist()
    if prompt:
        clip["prompt"] = prompt
    if video_ref:
        clip["videoRef"] = video_ref
    if license_str:
        clip["license"] = license_str
    return clip


def normalize_rtmlib_wholebody3d(
    keypoints_3d: np.ndarray,
    keypoints_2d: Optional[np.ndarray] = None,
) -> np.ndarray:
    """
    Converts raw `rtmlib` `Wholebody3d` (`RTMPose3d.postprocess`) output into isotropic
    metric Right-Handed Y-Up 3D coordinates `[T, J, 3]` (+X=image right, +Y=up, +Z=toward camera).

    Why this is essential:
      `rtmlib`'s `RTMPose3d.postprocess()` returns `keypoints_3d[..., 0:2]` in crop PIXELS
      (0..288, 0..384, Y-DOWN!), while `keypoints_3d[..., 2]` is in METERS (`±2.1745 m`, Z away
      from camera). Passing raw `(x_px, y_px_down, z_m)` directly flattens depth by ~150x and
      flips the skeleton upside down (`body_roll ≈ ±180°`).

      If `keypoints_2d` (full-frame image pixels) is provided, we use it for `(x, y)` so
      vertical squat/jump motion is preserved instead of canceled by the moving bbox crop.
      If `keypoints_3d` is already isotropic metric Y-up (e.g. unit tests), this is a clean no-op!
    """
    arr = np.asarray(keypoints_3d, dtype=np.float64).copy()
    if arr.ndim != 3 or arr.shape[1] < 23 or arr.shape[2] < 3:
        raise ValueError(f"Expected keypoints_3d shape [T, >=23, 3], got {arr.shape}")

    xy_src = np.asarray(keypoints_2d, dtype=np.float64)[..., :2] if keypoints_2d is not None else arr[..., :2]
    z_src = arr[..., 2]

    # Auto-detect raw rtmlib pixel XY + metric Z vs already-metric Y-up 3D:
    # In rtmlib pixel space, torso height is ~50-350 px (>> 3.0), while z is in meters (std < 3.0).
    mid_sh_xy = 0.5 * (xy_src[:, COCO133["left_shoulder"]] + xy_src[:, COCO133["right_shoulder"]])
    mid_hip_xy = 0.5 * (xy_src[:, COCO133["left_hip"]] + xy_src[:, COCO133["right_hip"]])
    torso_px = float(np.median(np.linalg.norm(mid_sh_xy - mid_hip_xy, axis=1)))
    y_is_down = float(np.median(mid_hip_xy[:, 1] - mid_sh_xy[:, 1])) > 0.0

    if torso_px < 3.5 and not y_is_down:
        # Already metric Y-up coordinates!
        return arr[..., :3]

    # Estimate exact meters-per-pixel scale using 3D Pythagoras with metric Z:
    #   L_ref^2 = (m_per_px * d_xy)^2 + d_z^2  =>  m_per_px = sqrt(L_ref^2 - d_z^2) / d_xy
    # Invariant to 3D foreshortening at ANY camera angle (front, side, 45°)!
    mid_sh_z = 0.5 * (z_src[:, COCO133["left_shoulder"]] + z_src[:, COCO133["right_shoulder"]])
    mid_hip_z = 0.5 * (z_src[:, COCO133["left_hip"]] + z_src[:, COCO133["right_hip"]])
    bone_refs = [
        (mid_sh_xy, mid_hip_xy, mid_sh_z, mid_hip_z, 0.52),
        (xy_src[:, COCO133["left_hip"]], xy_src[:, COCO133["left_knee"]], z_src[:, COCO133["left_hip"]], z_src[:, COCO133["left_knee"]], 0.44),
        (xy_src[:, COCO133["right_hip"]], xy_src[:, COCO133["right_knee"]], z_src[:, COCO133["right_hip"]], z_src[:, COCO133["right_knee"]], 0.44),
        (xy_src[:, COCO133["left_knee"]], xy_src[:, COCO133["left_ankle"]], z_src[:, COCO133["left_knee"]], z_src[:, COCO133["left_ankle"]], 0.42),
        (xy_src[:, COCO133["right_knee"]], xy_src[:, COCO133["right_ankle"]], z_src[:, COCO133["right_knee"]], z_src[:, COCO133["right_ankle"]], 0.42),
        (xy_src[:, COCO133["left_shoulder"]], xy_src[:, COCO133["left_elbow"]], z_src[:, COCO133["left_shoulder"]], z_src[:, COCO133["left_elbow"]], 0.32),
        (xy_src[:, COCO133["right_shoulder"]], xy_src[:, COCO133["right_elbow"]], z_src[:, COCO133["right_shoulder"]], z_src[:, COCO133["right_elbow"]], 0.32),
    ]
    z_is_metric = float(np.std(z_src[:, :17])) <= 10.0
    scales = []
    for p1, p2, z1, z2, ref_m in bone_refs:
        d_xy = np.linalg.norm(p1 - p2, axis=1)
        if z_is_metric:
            d_z = np.abs(z1 - z2)
            valid = (d_xy > 12.0) & (d_z < 0.85 * ref_m)
            if np.any(valid):
                xy_true_m = np.sqrt(np.maximum(1e-6, ref_m * ref_m - d_z[valid] ** 2))
                scales.append(float(np.median(xy_true_m / d_xy[valid])))
        else:
            px_len = float(np.percentile(d_xy, 85))
            if px_len > 8.0:
                scales.append(ref_m / px_len)
    m_per_px = float(np.median(scales)) if scales else (0.52 / max(torso_px, 1.0))

    # Center horizontally at initial pelvis; preserve vertical trajectory!
    origin_x = float(np.median(mid_hip_xy[:, 0]))
    origin_y = float(np.median(mid_hip_xy[:, 1]))

    X_m = (xy_src[..., 0] - origin_x) * m_per_px
    Y_m = -(xy_src[..., 1] - origin_y) * m_per_px  # image Y-down -> OpenAnato Y-up!
    # rtmlib z_src is metric depth (positive away from camera) -> negate so +Z is toward camera (right-handed!)
    Z_m = -z_src
    # If z_src was somehow also in pixels (e.g. keypoints_simcc), scale it identically
    if float(np.std(z_src[:, :17])) > 10.0:
        Z_m = -(z_src - float(np.median(z_src[:, COCO133["left_hip"]]))) * m_per_px

    return np.stack([X_m, Y_m, Z_m], axis=-1)


def retarget_rtmw3d_133(
    keypoints_3d: np.ndarray,
    fps: float = 30.0,
    name: str = "RTMW3D Video Motion",
    smooth_window: int = 7,
    rom_clamp: bool = True,
    video_ref: Optional[str] = None,
    keypoints_2d: Optional[np.ndarray] = None,
) -> Dict[str, object]:
    """
    Converts `rtmlib` `Wholebody3d` (RTMW3D-x) 3D keypoints `[T, 133, 3]` (and optional
    full-frame `keypoints_2d` `[T, 133, 2]`) into an `openanato-motion-v1` JSON dictionary
    (including 42 finger keypoints & 6 foot keypoints!).
    """
    arr = normalize_rtmlib_wholebody3d(keypoints_3d, keypoints_2d=keypoints_2d)

    named_keys = [
        "nose", "left_eye", "right_eye", "left_ear", "right_ear",
        "left_shoulder", "right_shoulder", "left_elbow", "right_elbow",
        "left_wrist", "right_wrist", "left_hip", "right_hip",
        "left_knee", "right_knee", "left_ankle", "right_ankle",
        "left_big_toe", "left_small_toe", "left_heel",
        "right_big_toe", "right_small_toe", "right_heel",
    ]
    jdict = {k: arr[:, COCO133[k], :] for k in named_keys}
    left_hand = arr[:, 91:112, :] if arr.shape[1] >= 133 else None
    right_hand = arr[:, 112:133, :] if arr.shape[1] >= 133 else None

    return retarget_named_joints_to_openanato(
        jdict,
        fps=fps,
        name=name,
        source="rtmw3d",
        up_axis="y",
        smooth_window=smooth_window,
        rom_clamp=rom_clamp,
        hand_joints_left=left_hand,
        hand_joints_right=right_hand,
        video_ref=video_ref,
        license_str="Extracted via rtmlib/RTMW3D (Apache-2.0)",
    )


# Official NVIDIA SOMA-77 joint order (from NVlabs/GEM-X `gem/motion/frontend/joint_sets.py`)
SOMA77_JOINT_NAMES: Tuple[str, ...] = (
    "Hips", "Spine1", "Spine2", "Chest", "Neck1", "Neck2", "Head", "HeadEnd", "Jaw", "LeftEye", "RightEye",
    "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
    "LeftHandThumb1", "LeftHandThumb2", "LeftHandThumb3", "LeftHandThumbEnd",
    "LeftHandIndex1", "LeftHandIndex2", "LeftHandIndex3", "LeftHandIndex4", "LeftHandIndexEnd",
    "LeftHandMiddle1", "LeftHandMiddle2", "LeftHandMiddle3", "LeftHandMiddle4", "LeftHandMiddleEnd",
    "LeftHandRing1", "LeftHandRing2", "LeftHandRing3", "LeftHandRing4", "LeftHandRingEnd",
    "LeftHandPinky1", "LeftHandPinky2", "LeftHandPinky3", "LeftHandPinky4", "LeftHandPinkyEnd",
    "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    "RightHandThumb1", "RightHandThumb2", "RightHandThumb3", "RightHandThumbEnd",
    "RightHandIndex1", "RightHandIndex2", "RightHandIndex3", "RightHandIndex4", "RightHandIndexEnd",
    "RightHandMiddle1", "RightHandMiddle2", "RightHandMiddle3", "RightHandMiddle4", "RightHandMiddleEnd",
    "RightHandRing1", "RightHandRing2", "RightHandRing3", "RightHandRing4", "RightHandRingEnd",
    "RightHandPinky1", "RightHandPinky2", "RightHandPinky3", "RightHandPinky4", "RightHandPinkyEnd",
    "LeftLeg", "LeftShin", "LeftFoot", "LeftToeBase", "LeftToeEnd",
    "RightLeg", "RightShin", "RightFoot", "RightToeBase", "RightToeEnd",
)

# Canonical alias table matching NVIDIA SOMA-77, Mixamo, SMPL-X, and MHR joint names
_SOMA_JOINT_ALIASES: Dict[str, Tuple[str, ...]] = {
    "pelvis": ("hips", "pelvis", "root", "hip"),
    "spine": ("spine1", "spine2", "spine", "spine_01", "abdomen"),
    "thorax": ("chest", "spine3", "spine2", "upperchest", "thorax", "spine_03"),
    "neck": ("neck1", "neck2", "neck", "neck_01"),
    "head": ("head", "headend", "skull"),
    "left_shoulder": ("leftarm", "leftupperarm", "l_shoulder", "left_shoulder", "shoulder_l", "upperarm_l"),
    "right_shoulder": ("rightarm", "rightupperarm", "r_shoulder", "right_shoulder", "shoulder_r", "upperarm_r"),
    "left_elbow": ("leftforearm", "leftlowerarm", "l_elbow", "left_elbow", "elbow_l", "lowerarm_l"),
    "right_elbow": ("rightforearm", "rightlowerarm", "r_elbow", "right_elbow", "elbow_r", "lowerarm_r"),
    "left_wrist": ("lefthand", "l_wrist", "left_wrist", "wrist_l", "hand_l"),
    "right_wrist": ("righthand", "r_wrist", "right_wrist", "wrist_r", "hand_r"),
    "left_hip": ("leftupleg", "leftthigh", "l_hip", "left_hip", "hip_l", "thigh_l"),
    "right_hip": ("rightupleg", "rightthigh", "r_hip", "right_hip", "hip_r", "thigh_r"),
    "left_knee": ("leftshin", "leftleg", "leftcalf", "l_knee", "left_knee", "knee_l", "calf_l"),
    "right_knee": ("rightshin", "rightleg", "rightcalf", "r_knee", "right_knee", "knee_r", "calf_r"),
    "left_ankle": ("leftfoot", "l_ankle", "left_ankle", "ankle_l", "foot_l"),
    "right_ankle": ("rightfoot", "r_ankle", "right_ankle", "ankle_r", "foot_r"),
    "left_big_toe": ("lefttoebase", "lefttoe", "leftfootindex", "l_foot", "left_foot", "left_toe", "ball_l"),
    "right_big_toe": ("righttoebase", "righttoe", "rightfootindex", "r_foot", "right_foot", "right_toe", "ball_r"),
}


def _match_joint_names(bone_names: Sequence[str]) -> Dict[str, int]:
    norm_to_idx = {
        "".join(ch for ch in bn.lower() if ch.isalnum() or ch == "_"): i
        for i, bn in enumerate(bone_names)
    }
    compact_to_idx = {
        "".join(ch for ch in bn.lower() if ch.isalnum()): i
        for i, bn in enumerate(bone_names)
    }
    matched: Dict[str, int] = {}
    for canonical, aliases in _SOMA_JOINT_ALIASES.items():
        for al in aliases:
            al_c = "".join(ch for ch in al.lower() if ch.isalnum())
            if al.lower() in norm_to_idx:
                matched[canonical] = norm_to_idx[al.lower()]
                break
            if al_c in compact_to_idx:
                matched[canonical] = compact_to_idx[al_c]
                break
    # Official NVIDIA SOMA-77 convention: LeftLeg/RightLeg = Hip, LeftShin/RightShin = Knee!
    if "leftshin" in compact_to_idx and "leftleg" in compact_to_idx:
        matched["left_hip"] = compact_to_idx["leftleg"]
        matched["left_knee"] = compact_to_idx["leftshin"]
    if "rightshin" in compact_to_idx and "rightleg" in compact_to_idx:
        matched["right_hip"] = compact_to_idx["rightleg"]
        matched["right_knee"] = compact_to_idx["rightshin"]
    return matched


def _extract_soma77_hand_21(joints_77: np.ndarray, name_to_idx: Dict[str, int], side: str) -> Optional[np.ndarray]:
    """Extracts 21-keypoint hand array `[T, 21, 3]` from SOMA-77 joints (wrist + 4 thumb + 4x4 fingers)."""
    prefix = f"{side}Hand"
    order = [
        prefix,
        f"{prefix}Thumb1", f"{prefix}Thumb2", f"{prefix}Thumb3", f"{prefix}ThumbEnd",
        f"{prefix}Index2", f"{prefix}Index3", f"{prefix}Index4", f"{prefix}IndexEnd",
        f"{prefix}Middle2", f"{prefix}Middle3", f"{prefix}Middle4", f"{prefix}MiddleEnd",
        f"{prefix}Ring2", f"{prefix}Ring3", f"{prefix}Ring4", f"{prefix}RingEnd",
        f"{prefix}Pinky2", f"{prefix}Pinky3", f"{prefix}Pinky4", f"{prefix}PinkyEnd",
    ]
    if all(n.lower() in name_to_idx for n in order):
        return np.stack([joints_77[:, name_to_idx[n.lower()], :] for n in order], axis=1)
    return None


def retarget_soma_npz(
    npz_path: str,
    bone_names: Optional[Sequence[str]] = None,
    fps: float = 30.0,
    name: str = "NVIDIA SOMA Motion",
    source: str = "nvidia-kimodo",
    smooth_window: int = 5,
    rom_clamp: bool = True,
    prompt: Optional[str] = None,
    video_ref: Optional[str] = None,
) -> Dict[str, object]:
    """
    Converts an NVIDIA Kimodo / GEM-X `.npz` output (`posed_joints: [T, J, 3]`,
    optional `foot_contacts: [T, 4]`, optional `joint_names` / `bone_names`) directly
    into an `openanato-motion-v1` JSON dictionary!
    """
    # allow_pickle=False: a pickled object array in a file from someone else can run code on load.
    data = np.load(npz_path, allow_pickle=False)
    if "posed_joints" in data:
        joints = np.asarray(data["posed_joints"], dtype=np.float64)
    elif "joints" in data:
        joints = np.asarray(data["joints"], dtype=np.float64)
    elif "joints3d" in data:
        joints = np.asarray(data["joints3d"], dtype=np.float64)
    else:
        raise KeyError(f"No `posed_joints` / `joints` array found in {npz_path}. Keys: {list(data.keys())}")

    if joints.ndim == 4:
        joints = joints[0]  # strip batch dimension [1, T, J, 3] -> [T, J, 3]

    if bone_names is None:
        for k in ("bone_names", "joint_names", "names"):
            if k in data:
                try:
                    bone_names = [str(x) for x in data[k].tolist()]
                except ValueError:
                    # Names stored as a pickled object array are not loaded;
                    # fall through to the SOMA-77 default / `bone_names` argument below.
                    continue
                break

    if bone_names is None:
        if joints.shape[1] == 77:
            bone_names = list(SOMA77_JOINT_NAMES)
        else:
            raise ValueError(
                "Please pass `bone_names` (e.g. `SOMA77_JOINT_NAMES` from NVIDIA GEM-X / Kimodo) "
                "when the `.npz` file does not embed joint name strings."
            )

    matched = _match_joint_names(bone_names)
    required = [
        "left_hip", "right_hip", "left_shoulder", "right_shoulder",
        "left_elbow", "right_elbow", "left_wrist", "right_wrist",
        "left_knee", "right_knee", "left_ankle", "right_ankle",
    ]
    missing = [r for r in required if r not in matched]
    if missing:
        raise ValueError(
            f"Could not match required SOMA joints {missing}. Available bone_names sample: {list(bone_names)[:25]}"
        )

    jdict = {k: joints[:, idx, :] for k, idx in matched.items()}
    lower_map = {str(bn).lower(): i for i, bn in enumerate(bone_names)}
    # Enrich head orientation with exact SOMA-77 cranium up (Head -> HeadEnd) + eye line (LeftEye - RightEye)!
    if "headend" in lower_map and "lefteye" in lower_map and "righteye" in lower_map and "head" in matched:
        jdict["head_end"] = joints[:, lower_map["headend"], :]
        jdict["left_eye"] = joints[:, lower_map["lefteye"], :]
        jdict["right_eye"] = joints[:, lower_map["righteye"], :]
    left_hand = _extract_soma77_hand_21(joints, lower_map, "Left")
    right_hand = _extract_soma77_hand_21(joints, lower_map, "Right")
    fc = data["foot_contacts"] if "foot_contacts" in data else None
    if fc is not None and fc.ndim == 3:
        fc = fc[0]

    return retarget_named_joints_to_openanato(
        jdict,
        fps=fps,
        name=name,
        source=source,
        up_axis="y",
        smooth_window=smooth_window,
        rom_clamp=rom_clamp,
        hand_joints_left=left_hand,
        hand_joints_right=right_hand,
        foot_contacts=fc,
        prompt=prompt,
        video_ref=video_ref,
        license_str="Generated/Extracted via NVIDIA SOMA ecosystem (Apache-2.0 code / NVIDIA Open Model License weights)",
    )


def save_openanato_motion_json(clip: Dict[str, object], out_path: str) -> str:
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(clip, f, ensure_ascii=False, separators=(",", ":"))
    return out_path


def pack_motion_dataset_npz(json_paths: Iterable[str], out_npz_path: str, target_fps: float = 30.0) -> Dict[str, object]:
    """
    Packs multiple `.openanato-motion.json` files into a normalized `[N, T_max, 74]` PyTorch-ready
    dataset `.npz` for training OpenAnato-native 74-DOF motion generation models on Colab GPU!
    """
    clips_dense: List[np.ndarray] = []
    lengths: List[int] = []
    names: List[str] = []
    sources: List[str] = []

    dof_idx = {d: i for i, d in enumerate(ALL_74_DOF_IDS)}
    defaults = np.array([OPENANATO_DOF_BOUNDS[d][2] for d in ALL_74_DOF_IDS], dtype=np.float32)

    for p in json_paths:
        with open(p, "r", encoding="utf-8") as f:
            c = json.load(f)
        src_fps = float(c.get("fps", target_fps))
        src_ids = c["dofIds"]
        src_frames = np.asarray(c["frames"], dtype=np.float32)
        T_src = src_frames.shape[0]
        dense = np.repeat(defaults[None, :], T_src, axis=0)
        for col_i, did in enumerate(src_ids):
            if did in dof_idx:
                dense[:, dof_idx[did]] = src_frames[:, col_i]

        # Resample linearly to target_fps if needed
        if abs(src_fps - target_fps) > 0.5 and T_src > 1:
            dur = (T_src - 1) / src_fps
            T_new = max(2, int(round(dur * target_fps)) + 1)
            t_old = np.linspace(0.0, dur, T_src)
            t_new = np.linspace(0.0, dur, T_new)
            dense = np.column_stack([np.interp(t_new, t_old, dense[:, j]) for j in range(74)]).astype(np.float32)

        clips_dense.append(dense)
        lengths.append(dense.shape[0])
        names.append(str(c.get("name", p)))
        sources.append(str(c.get("source", "custom")))

    max_T = max(lengths) if lengths else 1
    padded = np.repeat(defaults[None, None, :], len(clips_dense), axis=0)
    padded = np.repeat(padded, max_T, axis=1)
    for i, arr in enumerate(clips_dense):
        padded[i, : arr.shape[0], :] = arr

    mins = np.array([OPENANATO_DOF_BOUNDS[d][0] for d in ALL_74_DOF_IDS], dtype=np.float32)
    maxs = np.array([OPENANATO_DOF_BOUNDS[d][1] for d in ALL_74_DOF_IDS], dtype=np.float32)
    np.savez_compressed(
        out_npz_path,
        motions=padded,
        lengths=np.asarray(lengths, dtype=np.int32),
        dof_ids=np.asarray(ALL_74_DOF_IDS),
        dof_min=mins,
        dof_max=maxs,
        dof_default=defaults,
        names=np.asarray(names),
        sources=np.asarray(sources),
        fps=np.float32(target_fps),
    )
    return {"num_clips": len(clips_dense), "max_frames": max_T, "shape": list(padded.shape), "out": out_npz_path}
