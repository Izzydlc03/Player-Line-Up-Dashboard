"""Cross-check two scrapes of the same season (e.g. ESPN vs school websites).

Games are matched by date + final score. For matched games it compares every
player's points and minutes (names matched with name_match, unique matches only).

Usage: python3 tools/compare_sources.py <dir-A> <dir-B>
"""
import os
import sys

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import name_match as nm  # noqa: E402


def load(folder):
    return (pd.read_csv(f"{folder}/csv1_game_index.csv"), pd.read_csv(f"{folder}/csv2_boxscore_players.csv"))


def main(a_dir, b_dir):
    a1, a2 = load(a_dir)
    b1, b2 = load(b_dir)
    bkey = {(r.date, frozenset((int(r.home_score), int(r.away_score)))): r.game_id for r in b1.itertuples()}
    matched, only_a, pts_diff, min_diff, unmatched_players = 0, [], [], [], []
    for r in a1.itertuples():
        gid_b = bkey.get((r.date, frozenset((int(r.home_score), int(r.away_score)))))
        if gid_b is None:
            only_a.append(f"{r.date} {r.home_team} {r.home_score}-{r.away_score} {r.away_team}")
            continue
        matched += 1
        for team in (r.home_team, r.away_team):
            pa = a2[(a2.game_id == r.game_id) & (a2.team == team) & (a2.player != "TEAM")]
            # the same team may be spelled differently in the other source: use the side with matching total points
            for tb in b2[b2.game_id == gid_b].team.unique():
                pb = b2[(b2.game_id == gid_b) & (b2.team == tb) & (b2.player != "TEAM")]
                if pb.pts.sum() == pa.pts.sum() and len(pb):
                    cands = [(x.player, nm.parse(x.player)) for x in pb.itertuples()]
                    for x in pa.itertuples():
                        got = nm.resolve(x.player, cands)
                        if got is None:
                            if x.min > 0 or x.pts > 0:
                                unmatched_players.append(f"{r.date} {team}: {x.player}")
                            continue
                        y = pb[pb.player == got].iloc[0]
                        if x.pts != y.pts:
                            pts_diff.append((r.date, team, x.player, x.pts, y.pts))
                        if pd.notna(x.min) and pd.notna(y["min"]) and abs(x.min - y["min"]) > 1:
                            min_diff.append((r.date, team, x.player, x.min, y["min"]))
                    break
    print(f"A games={len(a1)} B games={len(b1)} matched(date+score)={matched}")
    print("games only in A:", only_a)
    print(f"player points differing: {len(pts_diff)} {pts_diff[:6]}")
    print(f"player minutes differing by >1: {len(min_diff)} {min_diff[:8]}")
    print(f"players in A with minutes/points but no unique match in B: {len(unmatched_players)} {unmatched_players[:6]}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
