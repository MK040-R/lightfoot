"""Line illustrations for the equipment catalogue (machines, racks, benches, bars).

Each drawing is a side view on a 64x64 grid built from a few shared parts, so all of them
share one style. Run `python3 scripts/equipment-art.py` to rewrite public/equipment/*.svg.
Colours come from `currentColor`, so the page decides them.
"""
import math, os, sys

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "equipment")

def L(x1, y1, x2, y2, w=2.2): return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke-width="{w}"/>'
def PL(*pts, w=2.2): return f'<polyline points="{" ".join(f"{x},{y}" for x, y in pts)}" stroke-width="{w}"/>'
def P(x1, y1, x2, y2, w=5.5): return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke-width="{w}" opacity=".45"/>'
def C(x, y, r, w=2.2, fill=False): return f'<circle cx="{x}" cy="{y}" r="{r}" stroke-width="{w}"' + (' fill="currentColor"' if fill else '') + '/>'
def R(x, y, w, h, rx=1.5, sw=2.2, op=None): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" stroke-width="{sw}"' + (f' fill="currentColor" fill-opacity="{op}"' if op else '') + '/>'
def CAB(*pts): return f'<polyline points="{" ".join(f"{x},{y}" for x, y in pts)}" stroke-width="1.2" stroke-dasharray="2 2"/>'
def H(x, y): return C(x, y, 1.6, fill=True)
FLOOR = '<line x1="3" y1="58" x2="61" y2="58" stroke-width="1.4" opacity=".35"/>'

def stack(x, top=18, w=8):
    s = [R(x, top, w, 58 - top, 1, 2, op=.12)]
    s += [L(x, y, x + w, y, 1) for y in range(top + 5, 58, 5)]
    return s

def plate(x, y, r=6): return [C(x, y, r), C(x, y, 1.4, fill=True)]
def wheel(x, y, r=3): return [C(x, y, r)]

def sel_frame(top=10, sx=48):
    """Pin-loaded machine: weight stack on the right with a guide tower."""
    return stack(sx, top + 8) + [L(sx - 2, top, sx - 2, 58), L(sx + 10, top, sx + 10, 58), L(sx - 2, top, sx + 10, top), C(sx + 4, top + 3, 2)]

def seat(x1, x2, y=40, legs=True):
    s = [P(x1, y, x2, y)]
    if legs: s += [L((x1 + x2) / 2, y + 3, (x1 + x2) / 2, 58), L((x1 + x2) / 2 - 6, 58, (x1 + x2) / 2 + 6, 58)]
    return s

def back(x, y1, y2, lean=0): return [P(x, y1, x - lean, y2)]

def bench(x1, x2, y=42):
    return [P(x1, y, x2, y), L(x1 + 3, y + 3, x1 + 3, 58), L(x2 - 3, y + 3, x2 - 3, 58), L(x1, 58, x1 + 6, 58), L(x2 - 6, 58, x2, 58)]

def barbell(x1, x2, y, r=6, loaded=True):
    s = [L(x1, y, x2, y, 2.4)]
    if loaded: s += plate(x1 + 4, y, r) + plate(x2 - 4, y, r)
    return s

D = {}
def art(*keys):
    def deco(fn):
        for k in keys: D[k] = fn
        return fn
    return deco

# ---------------- cardio ----------------
@art("treadmill")
def _(): return [R(6, 46, 50, 7, 3.5), L(48, 46, 52, 18), L(52, 18, 58, 18), R(46, 12, 14, 7, 1.5), L(52, 26, 40, 26)]
@art("curved_treadmill")
def _(): return ['<path d="M6 44 Q30 58 54 44" stroke-width="2.4"/>', L(6, 44, 6, 58), L(54, 44, 54, 58), L(6, 58, 54, 58), L(50, 44, 50, 20), L(50, 20, 40, 22)]
@art("incline_trainer")
def _(): return [L(6, 52, 54, 40, 6), L(6, 55, 6, 58), L(50, 42, 54, 16), R(48, 10, 12, 7), L(52, 24, 42, 26)]
@art("spin_bike")
def _(): return wheel(50, 46, 7) + [L(12, 58, 28, 58), L(40, 58, 56, 58), L(20, 58, 24, 28), P(18, 26, 28, 26), L(24, 40, 46, 30), L(46, 30, 46, 18), L(42, 18, 52, 16), L(24, 44, 50, 46)]
@art("upright_bike")
def _(): return [L(12, 58, 52, 58), L(20, 58, 22, 30), P(16, 28, 28, 28), L(22, 44, 40, 40), R(34, 34, 14, 22, 6), L(44, 34, 48, 16), R(42, 10, 12, 6), C(30, 46, 3)]
@art("recumbent_bike")
def _(): return [L(8, 58, 56, 58), P(12, 44, 30, 44), P(12, 44, 8, 24), L(20, 46, 20, 58), L(30, 46, 46, 46), R(42, 36, 12, 20, 6), L(50, 36, 52, 18), R(46, 12, 12, 6), C(46, 46, 3)]
@art("air_bike")
def _(): return [C(46, 42, 11), C(46, 42, 3), L(10, 58, 56, 58), L(18, 58, 22, 30), P(16, 28, 28, 28), L(22, 44, 46, 42), L(30, 38, 38, 14), L(38, 14, 42, 12)]
@art("elliptical")
def _(): return [L(6, 58, 58, 58), R(44, 40, 14, 18, 7), L(14, 50, 46, 46), P(14, 50, 26, 50), L(30, 48, 32, 14), L(32, 14, 30, 10), L(46, 40, 50, 20), R(44, 14, 12, 6)]
@art("rower")
def _(): return [L(6, 52, 50, 52), L(8, 52, 8, 58), L(46, 52, 46, 58), C(52, 44, 8), P(16, 48, 26, 48), L(42, 46, 48, 50), L(52, 36, 56, 24), R(50, 18, 10, 6)]
@art("ski_erg")
def _(): return [L(20, 58, 44, 58), L(32, 58, 32, 8), R(26, 6, 12, 18, 2, op=.12), C(32, 30, 5), CAB((30, 24), (24, 36)), CAB((34, 24), (40, 36)), H(24, 36), H(40, 36)]
@art("stair_climber")
def _(): return [L(8, 58, 8, 26), L(8, 26, 20, 26), L(20, 26, 20, 34), L(20, 34, 32, 34), L(32, 34, 32, 42), L(32, 42, 44, 42), L(44, 42, 44, 50), L(44, 50, 56, 50), L(56, 50, 56, 58), L(8, 58, 56, 58), L(12, 26, 12, 10), L(12, 10, 24, 10)]
@art("stepper")
def _(): return [R(12, 50, 40, 8, 2), P(16, 44, 28, 48), P(36, 48, 48, 44), C(32, 48, 3), L(32, 50, 32, 20), L(26, 20, 38, 20)]
@art("vertical_climber")
def _(): return [L(14, 58, 50, 58), L(32, 58, 32, 6), L(26, 6, 38, 6), P(24, 46, 30, 46), P(34, 38, 40, 38), H(26, 18), H(38, 12), L(26, 18, 32, 18), L(32, 12, 38, 12)]
@art("arm_ergometer")
def _(): return [L(20, 58, 44, 58), L(32, 58, 32, 26), C(32, 22, 6), L(32, 22, 40, 16), L(32, 22, 24, 28), H(40, 16), H(24, 28), R(26, 8, 12, 6)]
@art("cross_cycle")
def _(): return [L(8, 58, 58, 58), C(46, 44, 8), L(16, 52, 46, 44), P(14, 52, 24, 52), L(22, 46, 24, 28), P(18, 26, 28, 26), L(32, 44, 36, 14), L(36, 14, 32, 10)]

# ---------------- pin-loaded ----------------
@art("chest_press_machine")
def _(): return sel_frame() + seat(10, 26) + back(12, 38, 18, 2) + [L(44, 14, 30, 22), L(30, 22, 28, 30), H(28, 30)]
@art("incline_chest_press_machine")
def _(): return sel_frame() + seat(12, 26) + back(14, 38, 18, 8) + [L(44, 14, 28, 14), L(28, 14, 26, 22), H(26, 22)]
@art("pec_deck")
def _(): return sel_frame() + seat(12, 26) + back(14, 38, 16, 2) + [L(20, 12, 44, 12), P(26, 16, 30, 30), L(20, 12, 26, 16)]
@art("pec_fly_rear_delt")
def _(): return sel_frame() + seat(12, 26) + back(14, 38, 16, 2) + [L(20, 12, 44, 12), P(26, 16, 30, 30), L(20, 12, 26, 16), H(32, 18), L(26, 16, 32, 18)]
@art("shoulder_press_machine")
def _(): return sel_frame() + seat(12, 26) + back(14, 38, 14, 2) + [L(44, 22, 28, 22), L(28, 22, 24, 12), H(24, 12)]
@art("lateral_raise_machine")
def _(): return sel_frame() + seat(14, 28, 42) + [P(18, 36, 18, 26), L(21, 20, 34, 20), P(26, 22, 34, 28), L(34, 20, 44, 18)]
@art("lat_pulldown")
def _(): return sel_frame(6) + seat(14, 28, 42) + [P(18, 46, 28, 46), L(20, 6, 46, 6), C(22, 8, 2), CAB((22, 10), (22, 22)), L(12, 22, 32, 22, 2.4)]
@art("seated_row_machine")
def _(): return sel_frame() + seat(10, 28, 44) + [P(30, 30, 30, 40), C(44, 40, 2), CAB((42, 40), (34, 36)), L(34, 32, 34, 40), H(34, 36)]
@art("lat_row_combo")
def _(): return sel_frame(6) + seat(14, 28, 44) + [L(20, 6, 46, 6), C(22, 8, 2), CAB((22, 10), (22, 22)), L(12, 22, 32, 22, 2.4), C(44, 52, 2), CAB((42, 52), (36, 48)), H(36, 48)]
@art("vertical_row")
def _(): return sel_frame() + seat(12, 24, 44) + [P(30, 22, 30, 36), L(30, 18, 44, 14), L(34, 24, 38, 24), H(38, 24)]
@art("assisted_pullup")
def _(): return sel_frame(6) + [L(14, 6, 46, 6), L(16, 6, 16, 58), L(10, 12, 22, 12), P(18, 40, 32, 40), L(32, 40, 46, 30), P(20, 30, 30, 30)]
@art("leg_press_selectorised")
def _(): return sel_frame() + [P(8, 44, 22, 44), P(8, 44, 6, 28), L(14, 47, 14, 58), P(34, 26, 34, 46), L(34, 36, 46, 30)]
@art("leg_extension")
def _(): return sel_frame() + seat(10, 26, 38) + back(12, 36, 18, 2) + [L(26, 38, 28, 48), P(26, 50, 32, 50), L(28, 38, 46, 26)]
@art("seated_leg_curl")
def _(): return sel_frame() + seat(10, 26, 40) + back(12, 38, 20, 2) + [P(22, 30, 34, 30), P(28, 46, 34, 46), L(28, 40, 32, 46), L(34, 30, 46, 22)]
@art("lying_leg_curl")
def _(): return sel_frame() + [P(6, 38, 34, 34), L(12, 40, 12, 58), L(30, 38, 30, 58), L(34, 34, 40, 26), P(38, 24, 42, 24), L(40, 28, 46, 22)]
@art("leg_ext_curl_combo")
def _(): return sel_frame() + seat(10, 26, 38) + back(12, 36, 18, 2) + [L(26, 38, 28, 48), P(26, 50, 32, 50), P(24, 32, 34, 32), L(28, 38, 46, 26)]
@art("standing_leg_curl")
def _(): return sel_frame() + [L(20, 58, 20, 20), P(16, 24, 30, 22), P(22, 40, 30, 40), L(26, 40, 34, 46), P(32, 48, 38, 48), L(34, 46, 46, 30)]
@art("hip_abductor", "hip_adductor", "hip_abd_add_combo")
def _(): return sel_frame() + seat(10, 28, 42) + back(12, 40, 22, 6) + [P(26, 36, 36, 32), L(28, 46, 36, 38), L(36, 32, 46, 26)]
@art("glute_kickback_machine")
def _(): return sel_frame() + [P(12, 30, 26, 34), L(18, 34, 18, 58), P(14, 48, 24, 48), L(26, 40, 36, 48), P(34, 50, 40, 46), L(36, 46, 46, 32)]
@art("standing_calf_machine")
def _(): return sel_frame() + [P(22, 22, 32, 22), L(28, 22, 28, 18), L(28, 18, 46, 18), R(20, 52, 14, 5), L(36, 22, 36, 58)]
@art("seated_calf_machine")
def _(): return sel_frame() + seat(8, 22, 40) + [P(22, 34, 32, 34), L(32, 34, 44, 28), R(22, 52, 10, 4)]
@art("biceps_curl_machine")
def _(): return sel_frame() + seat(10, 22, 44) + [P(20, 34, 32, 28), L(32, 28, 34, 18), H(34, 18), L(34, 18, 46, 18), L(24, 36, 24, 58)]
@art("triceps_machine")
def _(): return sel_frame() + seat(10, 24, 44) + back(12, 42, 22, 2) + [P(24, 28, 34, 28), L(34, 28, 34, 38), H(34, 38), L(34, 28, 46, 20)]
@art("ab_crunch_machine")
def _(): return sel_frame() + seat(10, 26, 44) + back(12, 42, 20, 4) + [P(16, 18, 30, 22), L(30, 22, 46, 16)]
@art("rotary_torso")
def _(): return sel_frame() + seat(12, 28, 46) + [C(20, 30, 8), P(14, 24, 26, 24), L(20, 38, 20, 46), L(28, 30, 46, 22)]
@art("back_extension_machine")
def _(): return sel_frame() + seat(10, 26, 44) + back(12, 42, 26, -2) + [P(14, 22, 26, 22), L(26, 22, 46, 18), P(24, 50, 30, 50)]
@art("glute_bridge_machine")
def _(): return sel_frame() + [P(6, 40, 24, 38), L(12, 42, 12, 58), P(22, 30, 34, 30), L(34, 30, 46, 24), R(28, 50, 12, 4)]
@art("squat_machine_selectorised")
def _(): return sel_frame(6) + [P(20, 18, 30, 18), L(30, 18, 30, 12), L(30, 12, 46, 12), R(18, 52, 16, 4), L(36, 14, 36, 52)]

# ---------------- plate-loaded ----------------
def lp45(): return [L(6, 56, 50, 22, 2.4), L(6, 58, 58, 58), L(50, 22, 56, 22), L(56, 22, 56, 58), P(8, 46, 20, 46), P(8, 46, 6, 30), L(14, 48, 14, 58)] + plate(40, 24, 6) + [P(34, 28, 34, 38)]
@art("leg_press_45")
def _(): return lp45()
@art("hack_squat")
def _(): return [L(10, 58, 34, 14, 2.4), L(34, 14, 40, 14), L(6, 58, 56, 58), P(28, 22, 18, 44), P(28, 22, 34, 18)] + plate(40, 22, 6) + [R(10, 52, 12, 4)]
@art("hack_leg_press_combo")
def _(): return lp45() + [P(26, 28, 30, 22)]
@art("pendulum_squat")
def _(): return [L(8, 58, 56, 58), L(46, 58, 46, 10), L(46, 10, 22, 30, 2.4), P(28, 24, 36, 18), R(16, 52, 14, 4)] + plate(50, 12, 5)
@art("belt_squat")
def _(): return [L(6, 58, 58, 58), R(12, 48, 40, 10, 2), L(14, 48, 50, 30, 2.4), L(32, 39, 32, 34), CAB((32, 34), (32, 26)), P(26, 26, 38, 26)] + plate(50, 30, 6)
@art("smith_machine")
def _(): return [L(14, 58, 14, 6), L(48, 58, 48, 6), L(14, 6, 48, 6), L(8, 58, 54, 58), L(6, 28, 56, 28, 2.4), L(14, 30, 14, 26, 4), L(48, 30, 48, 26, 4)] + plate(10, 28, 6) + plate(52, 28, 6)
@art("tbar_row")
def _(): return [L(6, 58, 58, 58), L(8, 56, 50, 34, 2.4), R(18, 50, 12, 4), L(44, 34, 44, 40), L(40, 40, 48, 40)] + plate(52, 32, 6) + [L(8, 52, 8, 58)]
@art("plate_chest_press")
def _(): return seat(10, 26) + back(12, 38, 16, 2) + [L(8, 58, 56, 58), L(48, 58, 48, 10), L(48, 10, 30, 24, 2.4), L(30, 24, 28, 30), H(28, 30)] + plate(52, 18, 6)
@art("plate_incline_press")
def _(): return seat(12, 26) + back(14, 38, 16, 8) + [L(8, 58, 56, 58), L(48, 58, 48, 10), L(48, 10, 28, 14, 2.4), L(28, 14, 26, 22), H(26, 22)] + plate(52, 18, 6)
@art("plate_decline_press")
def _(): return [P(10, 30, 28, 44), L(20, 40, 20, 58), P(10, 50, 16, 50), L(8, 58, 56, 58), L(48, 58, 48, 10), L(48, 10, 32, 34, 2.4), H(32, 34)] + plate(52, 18, 6)
@art("plate_shoulder_press")
def _(): return seat(12, 26) + back(14, 38, 14, 2) + [L(8, 58, 56, 58), L(48, 58, 48, 24), L(48, 24, 26, 10, 2.4), H(26, 10)] + plate(52, 26, 6)
@art("plate_lat_pulldown")
def _(): return seat(14, 28, 42) + [P(18, 46, 28, 46), L(8, 58, 56, 58), L(48, 58, 48, 6), L(48, 6, 22, 20, 2.4), H(22, 20)] + plate(52, 10, 6)
@art("plate_low_row")
def _(): return seat(10, 26, 44) + [P(28, 28, 28, 40), L(8, 58, 56, 58), L(48, 58, 48, 30), L(48, 50, 34, 38, 2.4), H(34, 38)] + plate(52, 50, 6)
@art("plate_high_row")
def _(): return seat(10, 26, 44) + [P(28, 28, 28, 40), L(8, 58, 56, 58), L(48, 58, 48, 10), L(48, 12, 32, 20, 2.4), H(32, 20)] + plate(52, 12, 6)
@art("plate_hip_thrust")
def _(): return [P(6, 38, 20, 38), L(12, 40, 12, 58), L(6, 58, 58, 58), R(22, 52, 18, 4), L(24, 30, 52, 40, 2.4), P(26, 30, 36, 30)] + plate(48, 38, 6)
@art("plate_leg_extension")
def _(): return seat(10, 26, 38) + back(12, 36, 18, 2) + [L(8, 58, 56, 58), L(26, 38, 28, 48), P(26, 50, 32, 50), L(28, 40, 50, 32, 2.4)] + plate(50, 30, 6)
@art("plate_leg_curl")
def _(): return [P(6, 38, 34, 34), L(12, 40, 12, 58), L(30, 38, 30, 58), L(6, 58, 58, 58), L(34, 34, 40, 26), P(38, 24, 42, 24), L(40, 26, 52, 34, 2.4)] + plate(52, 36, 6)
@art("plate_calf_raise")
def _(): return [L(6, 58, 58, 58), R(18, 52, 14, 5), L(40, 58, 40, 14), L(40, 18, 18, 22, 2.4), P(18, 24, 28, 24)] + plate(46, 16, 6)
@art("plate_seated_calf")
def _(): return seat(8, 22, 40) + [L(6, 58, 58, 58), R(22, 52, 10, 4), P(20, 34, 30, 34), L(26, 34, 50, 34, 2.4), L(40, 34, 40, 58)] + plate(50, 30, 5)
@art("donkey_calf")
def _(): return [L(6, 58, 58, 58), R(10, 52, 12, 5), L(46, 58, 46, 26), L(46, 30, 22, 30, 2.4), P(22, 34, 34, 34), P(34, 20, 34, 30)] + plate(50, 28, 5)
@art("plate_dip")
def _(): return seat(10, 24, 40) + back(12, 38, 18, 2) + [L(6, 58, 58, 58), L(46, 58, 46, 26), L(46, 40, 26, 48, 2.4), H(26, 48)] + plate(50, 40, 6)
@art("plate_biceps")
def _(): return seat(10, 22, 44) + [L(6, 58, 58, 58), P(20, 34, 32, 28), L(32, 28, 36, 18), H(36, 18), L(36, 18, 48, 26, 2.4), L(44, 58, 44, 26)] + plate(50, 26, 5)
@art("reverse_hyper")
def _(): return [L(6, 58, 58, 58), P(12, 30, 36, 30), L(18, 32, 18, 58), L(32, 32, 32, 58), H(12, 26), L(36, 30, 44, 48, 2.4), P(42, 50, 48, 50)] + plate(44, 54, 3)
@art("tibia_bar")
def _(): return [L(14, 30, 48, 30, 2.4), P(14, 26, 14, 34), P(22, 26, 22, 34)] + plate(44, 30, 7)
@art("viking_press")
def _(): return [L(6, 58, 58, 58), R(6, 52, 10, 6), L(10, 52, 40, 16, 2.4), L(34, 22, 46, 22), H(34, 22), H(46, 22)] + plate(30, 28, 6)

# ---------------- cable stations ----------------
def tower(x, top=6): return stack(x - 4, top + 10) + [L(x - 6, top, x - 6, 58), L(x + 6, top, x + 6, 58), L(x - 6, top, x + 6, top)]
@art("cable")
def _(): return tower(10) + tower(54) + [L(4, 6, 60, 6), C(18, 10, 2), C(46, 10, 2), CAB((18, 12), (28, 30)), CAB((46, 12), (36, 30)), H(28, 30), H(36, 30)]
@art("functional_trainer")
def _(): return tower(14) + tower(50) + [L(8, 6, 56, 6), L(20, 4, 20, 54, 1.6), L(44, 4, 44, 54, 1.6), C(20, 30, 2), C(44, 22, 2), CAB((22, 30), (30, 34)), CAB((42, 22), (34, 30)), H(30, 34), H(34, 30)]
@art("single_pulley")
def _(): return tower(36) + [L(28, 6, 28, 56, 1.6), C(28, 26, 2), CAB((26, 26), (16, 30)), H(16, 30), L(26, 58, 46, 58)]
@art("multi_station")
def _(): return stack(28, 20) + [L(26, 8, 26, 58), L(38, 8, 38, 58), L(6, 8, 58, 8), L(8, 8, 8, 58), L(56, 8, 56, 58), P(10, 44, 22, 44), P(42, 44, 54, 44), L(50, 26, 54, 26), CAB((14, 10), (14, 22)), L(10, 22, 18, 22, 2.4)]
@art("cable_rig")
def _(): return tower(10) + tower(54) + [L(4, 6, 60, 6), L(16, 14, 48, 14, 2.4), C(18, 18, 2), C(46, 18, 2), CAB((18, 20), (26, 34)), CAB((46, 20), (38, 34)), H(26, 34), H(38, 34)]

# ---------------- racks and benches ----------------
@art("rack")
def _(): return [L(16, 58, 16, 18), L(48, 58, 48, 18), L(10, 58, 22, 58), L(42, 58, 54, 58), L(16, 26, 20, 26), L(48, 26, 44, 26)] + barbell(6, 58, 26)
@art("power_rack")
def _(): return [L(12, 58, 12, 6), L(52, 58, 52, 6), L(22, 58, 22, 6), L(42, 58, 42, 6), L(12, 6, 52, 6), L(8, 58, 56, 58), L(12, 40, 52, 40, 1.4)] + barbell(4, 60, 28, 5)
@art("half_rack")
def _(): return [L(20, 58, 20, 6), L(44, 58, 44, 6), L(20, 6, 44, 6), L(44, 6, 56, 18), L(44, 58, 58, 58), L(10, 58, 24, 58)] + barbell(6, 58, 28, 5)
@art("multi_rack")
def _(): return [L(8, 58, 8, 6), L(56, 58, 56, 6), L(32, 58, 32, 6), L(8, 6, 56, 6), L(4, 58, 60, 58), L(14, 6, 14, 58, 1.4), L(26, 6, 26, 58, 1.4), L(8, 30, 32, 30, 2.4), L(32, 26, 56, 26, 2.4)] + plate(44, 46, 4)
@art("rig")
def _(): return [L(6, 58, 6, 10), L(24, 58, 24, 10), L(40, 58, 40, 10), L(58, 58, 58, 10), L(4, 10, 60, 10), L(4, 16, 60, 16, 1.4), L(4, 58, 60, 58)] + [L(x, 10, x, 16, 1.4) for x in (12, 18, 30, 34, 46, 52)]
@art("bench")
def _(): return bench(10, 54)
@art("adjustable_bench")
def _(): return [P(8, 42, 26, 42), P(28, 40, 46, 22), L(26, 42, 30, 58), L(12, 45, 12, 58), L(8, 58, 50, 58), L(36, 34, 44, 50), L(44, 50, 44, 58)]
@art("flat_press_bench")
def _(): return bench(10, 46) + [L(44, 58, 44, 22), L(54, 58, 54, 22), L(44, 26, 54, 26), L(42, 58, 56, 58)] + plate(49, 20, 5)
@art("incline_press_bench")
def _(): return [P(8, 44, 20, 44), P(22, 42, 40, 22), L(14, 47, 14, 58), L(30, 34, 30, 58), L(44, 58, 44, 12), L(54, 58, 54, 12), L(44, 16, 54, 16), L(8, 58, 56, 58)] + plate(49, 12, 5)
@art("decline_press_bench")
def _(): return [P(10, 30, 36, 44), L(22, 38, 22, 58), P(8, 22, 14, 22), L(14, 26, 14, 58), L(44, 58, 44, 24), L(54, 58, 54, 24), L(44, 28, 54, 28), L(8, 58, 56, 58)] + plate(49, 24, 5)
@art("shoulder_press_bench")
def _(): return [P(14, 42, 28, 42), P(16, 38, 18, 14), L(21, 45, 21, 58), L(14, 58, 36, 58), L(40, 58, 40, 8), L(36, 12, 44, 12)] + plate(48, 10, 5)
@art("preacher_bench")
def _(): return [P(8, 44, 22, 44), L(15, 47, 15, 58), L(15, 58, 50, 58), L(42, 58, 42, 30), P(30, 28, 46, 20)] + barbell(26, 56, 18, 3, False) + [H(30, 18), H(52, 18)]
@art("hyperextension_bench")
def _(): return [L(8, 58, 52, 58), L(10, 58, 46, 22, 2.4), P(36, 26, 46, 20), P(14, 46, 20, 46), L(44, 24, 52, 58)]
@art("ghd")
def _(): return [L(6, 58, 58, 58), L(10, 58, 10, 50), L(54, 58, 54, 50), L(10, 50, 54, 50, 2.4), L(40, 50, 40, 36), C(40, 32, 6), P(50, 30, 54, 30), L(52, 32, 52, 50)]
@art("ab_bench")
def _(): return [P(8, 46, 50, 26), L(14, 48, 14, 58), L(44, 32, 44, 58), L(8, 58, 52, 58), P(50, 20, 54, 20), L(52, 22, 50, 28)]
@art("captains_chair")
def _(): return [L(14, 58, 14, 8), L(44, 58, 44, 8), L(8, 8, 50, 8, 2.6), L(8, 58, 50, 58), P(18, 18, 18, 44), P(18, 24, 34, 24), P(18, 30, 34, 30), L(14, 44, 44, 44, 1.4)]
@art("dip_station")
def _(): return [L(14, 58, 14, 28), L(50, 58, 50, 28), L(8, 28, 26, 28, 2.6), L(38, 28, 56, 28, 2.6), L(26, 28, 26, 58), L(38, 28, 38, 58), L(6, 58, 58, 58)]
@art("pull_up_bar")
def _(): return [L(8, 6, 8, 58, 1.4), L(8, 16, 20, 16), L(8, 24, 20, 16), L(56, 6, 56, 58, 1.4), L(56, 16, 44, 16), L(56, 24, 44, 16), L(14, 16, 50, 16, 2.6)]
@art("dumbbell_rack")
def _(): return [L(8, 58, 8, 24), L(56, 58, 56, 24), L(6, 58, 58, 58), L(8, 24, 56, 24), L(8, 40, 56, 40)] + sum(([R(x, 18, 4, 6, 1), R(x, 34, 4, 6, 1)] for x in (12, 22, 32, 42, 50)), [])
@art("plate_tree")
def _(): return [L(32, 58, 32, 10), L(20, 58, 44, 58), L(32, 22, 22, 22), L(32, 34, 42, 34), L(32, 46, 22, 46)] + plate(20, 22, 6) + plate(44, 34, 7) + plate(20, 46, 8)
@art("barbell_rack")
def _(): return [L(14, 58, 50, 58), L(18, 58, 18, 46), L(46, 58, 46, 46), L(18, 46, 46, 46)] + [L(x, 46, x, 8 + (x % 3) * 4, 2.4) for x in (22, 28, 34, 40)]

# ---------------- bars and plates people confuse ----------------
@art("barbell")
def _(): return [L(2, 32, 62, 32, 2.4)] + plate(12, 32, 9) + plate(52, 32, 9)
@art("womens_bar")
def _(): return barbell(8, 56, 32, 8)
@art("standard_rod")
def _(): return [L(8, 32, 56, 32, 1.6)] + plate(14, 32, 7) + plate(50, 32, 7)
@art("fixed_barbell")
def _(): return [L(10, 32, 54, 32, 2.4), R(8, 22, 8, 20, 3, op=.35), R(48, 22, 8, 20, 3, op=.35)]
@art("ez_bar")
def _(): return [PL((4, 32), (18, 32), (22, 28), (26, 36), (30, 28), (34, 36), (38, 28), (42, 36), (46, 32), (60, 32))]
@art("trap_bar")
def _(): return ['<polygon points="16,32 24,16 40,16 48,32 40,48 24,48" stroke-width="2.4"/>', L(4, 32, 16, 32), L(48, 32, 60, 32), L(24, 28, 24, 36, 3), L(40, 28, 40, 36, 3)]
@art("safety_squat_bar")
def _(): return [L(4, 36, 60, 36, 2.4), P(22, 34, 42, 34, 7), PL((26, 36), (22, 46), (22, 54)), PL((38, 36), (42, 46), (42, 54))] + plate(8, 36, 6) + plate(56, 36, 6)
@art("multi_grip_bar")
def _(): return [R(12, 22, 40, 20, 3), L(4, 32, 12, 32), L(52, 32, 60, 32)] + [L(x, 22, x, 42) for x in (24, 32, 40)]
@art("triceps_bar")
def _(): return [R(16, 24, 32, 16, 3), L(4, 32, 16, 32), L(48, 32, 60, 32), L(28, 24, 28, 40), L(36, 24, 36, 40)]
@art("plate")
def _(): return plate(32, 32, 22) + [C(32, 32, 6)]
@art("bumper_plate")
def _(): return [C(32, 32, 22, 4), C(32, 32, 14), C(32, 32, 6)]
@art("standard_plate")
def _(): return [C(32, 32, 20), C(32, 32, 2, fill=True), C(32, 32, 12, 1.2)]
@art("landmine")
def _(): return [R(6, 50, 14, 8, 2), C(13, 50, 3), L(13, 50, 54, 22, 2.4)] + plate(50, 25, 6)

# Seen from above: no floor line.
TOP_VIEW = {"barbell", "womens_bar", "standard_rod", "fixed_barbell", "ez_bar", "trap_bar", "safety_squat_bar", "multi_grip_bar", "triceps_bar", "plate", "bumper_plate", "standard_plate", "tibia_bar"}

def svg(parts, floor=True):
    body = "".join(parts)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{FLOOR if floor else ""}{body}</svg>\n')

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for k, fn in D.items():
        with open(os.path.join(OUT, f"{k}.svg"), "w") as f: f.write(svg(fn(), k not in TOP_VIEW))
    print(len(D), "drawings")
