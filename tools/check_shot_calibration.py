"""Check that ESPN shot coordinates line up with the court drawn on the Shot Charts page.

The chart assumes (see CT in script.js and build_shot_data.py):
  * x runs 0-50 feet across the court, centred on the rim at x = 25
  * the rim is at ESPN y = 1, i.e. 5.25 ft from the baseline (so feet-from-baseline = y + 4.25)
  * the NCAA 3-point line is 22.146 ft (22 ft 1.75 in) from the rim centre, with straight corner
    lines 21.667 ft from the centre (3 ft 4 in in from each sideline) up to where the arc meets them

This script tests those assumptions against the real shots:
  1. shots of every type are centred on x = 25
  2. tip-ins and dunks (taken at the rim) sit at y = 1
  3. classifying each shot as a 2 or a 3 from its location alone, using the NCAA 3-point shape,
     agrees with the point value ESPN recorded for ~99.8% of shots

Usage: python3 tools/check_shot_calibration.py [season ...]      (default: 2025-26 2026-27)
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RIM_FROM_BASELINE, ARC, CORNER, BASE_OFFSET = 5.25, 22.146, 21.667, 4.25


def is_three(x, feet_from_baseline):
    dist = np.hypot(x - 25, feet_from_baseline - RIM_FROM_BASELINE)
    brk = RIM_FROM_BASELINE + np.sqrt(ARC ** 2 - CORNER ** 2)      # where the arc meets the corner lines
    return np.where(feet_from_baseline <= brk, np.abs(x - 25) >= CORNER, dist >= ARC)


def main(seasons):
    ok = True
    for season in seasons:
        path = os.path.join(HERE, "data", f"shots_{season}.json")
        d = json.load(open(path))
        types = d["types"]
        a = np.array([[s[3], s[4], s[6], s[9]] for s in d["shots"]], dtype=float)
        a = a[a[:, 1] < 35]                                    # drop the few far-court shots
        x, y, pts, typ = a.T
        agree = np.mean(is_three(x, y + BASE_OFFSET) == (pts == 3))
        tips = np.zeros(len(x), bool)
        for t in ("TipShot", "DunkShot"):          # either type may be absent early in a season
            if t in types:
                tips |= typ == types.index(t)
        med_x = np.median(x)
        med_tip_y = np.median(y[tips]) if tips.any() else float("nan")
        checks = [
            ("median x of all shots is 25 (+/-0.5)", abs(med_x - 25) <= 0.5, f"{med_x:.2f}"),
            ("median y of tip-ins/dunks is 1 (+/-0.75)", tips.any() and abs(med_tip_y - 1) <= 0.75, f"{med_tip_y:.2f} (n={int(tips.sum())})"),
            ("location alone gives the recorded 2-vs-3 for >=99.5%", agree >= 0.995, f"{agree * 100:.2f}% of {len(x)} shots"),
        ]
        print(f"\n{season}")
        for name, passed, detail in checks:
            print(f"  {'PASS' if passed else 'FAIL'}  {name}: {detail}")
            ok &= bool(passed)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main(sys.argv[1:] or ["2025-26", "2026-27"])
