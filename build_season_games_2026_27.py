"""Overlay real 2026-27 played-game stats onto data/season_2026-27.json.

build_season_2026_27.py writes every team with zero-filled stats. This script then
replaces the entry for each Big West team that has played games with stats rebuilt from
the ESPN scrape (espn_scraper.py output in ./2026-27/): scoring by quarter, player
lines, five-player lineups, game list and the conference table. Teams without games in
the scrape stay zero-filled and flagged no_games.

    python3 espn_scraper.py 2026-27            # refresh the ESPN CSVs
    python3 build_season_2026_27.py            # zero-filled base + rosters
    python3 build_season_games_2026_27.py      # overlay played games

What is and is not available for 2026-27:
  * TS%, eFG% and USG% are computed from box scores (verified against the national
    2025-26 values: median difference < 1 point). ORtg, DRtg, BPM and PORPAG come from
    Bart Torvik's 2026-27 player ratings (data/bart_2027_player_stats.csv, written by the
    Player-Overview-Dashboard's scripts/fetch_bart_wbb_player_stats.py). Bart rates D1
    games only; players are matched strictly by name, else by same jersey + compatible
    name when unique. Unmatched players keep empty ratings.
  * Exhibitions are not in the ESPN game list, so they are not counted.
"""
import collections
import json
import os
from datetime import date

import pandas as pd

import build_lineup_data as B
import name_match as nm

HERE = os.path.dirname(os.path.abspath(__file__))
ESPN_DIR = os.environ.get("ESPN_DIR", os.path.join(HERE, "2026-27"))
SEASON_PATH = os.path.join(HERE, "data", "season_2026-27.json")

D = json.load(open(os.path.join(HERE, "data", "dashboard_data.json"), encoding="utf-8"))
season = json.load(open(SEASON_PATH, encoding="utf-8"))
ds = B.Dataset(ESPN_DIR, source="espn")
BART_PATH = os.path.join(HERE, "data", "bart_2027_player_stats.csv")
BART = pd.read_csv(BART_PATH, dtype={"num": str}) if os.path.exists(BART_PATH) else None


def full_name_words(name):
    """'Tallon, Lucia Moreno' -> ['LUCIA', 'MORENO', 'TALLON']; 'Lucia Moreno' -> ['LUCIA', 'MORENO']."""
    if "," in name:
        last, first = name.split(",", 1)
        name = first + " " + last
    return [nm.letters(w) for w in name.split() if nm.letters(w)]


def leading_words_match(a, b):
    """Compound surnames split differently: one full name's words (2+) are the other's leading words."""
    wa, wb = full_name_words(a), full_name_words(b)
    short, long_ = (wa, wb) if len(wa) <= len(wb) else (wb, wa)
    return len(short) >= 2 and long_[:len(short)] == short


def bart_ratings(cfg, box_t, jerseys, quality):
    """pid -> Bart row for this team. Same rule as build_lineup_data.match_national: a box
    player maps to a row only if exactly one row fits (nm.same_person over every split of
    the Bart name) and no other player claims that row. Players still unmatched may then
    match on the same jersey with a compatible name (nm.relaxed_same_person), again only
    when exactly one unclaimed row fits."""
    if BART is None:
        return {}
    rows = list(BART[BART.team == cfg["national"]].itertuples())
    if not rows:
        return {}
    pids = sorted(set(box_t.pid))
    hits = {pid: [r for r in rows if any(nm.same_person(nm.parse(pid), sp) for sp in B.name_splits(r.name))]
            for pid in pids}
    claims = collections.Counter(str(h[0].id) for h in hits.values() if len(h) == 1)
    out = {pid: h[0] for pid, h in hits.items() if len(h) == 1 and claims[str(h[0].id)] == 1}
    for pid, h in hits.items():
        if len(h) > 1 or (len(h) == 1 and claims[str(h[0].id)] > 1):
            quality.setdefault("bart_ambiguous", []).append(B.display_name(pid))
    used = {str(r.id) for r in out.values()}
    for pid in pids:
        if pid in out or pid in quality.get("bart_ambiguous", []):
            continue
        js = jerseys.get(pid, set())
        cand = [r for r in rows if str(r.id) not in used and str(r.num) in js
                and (any(nm.relaxed_same_person(nm.parse(pid), sp) for sp in B.name_splits(r.name))
                     or leading_words_match(pid, r.name))]
        if len(cand) == 1:
            out[pid] = cand[0]
            used.add(str(cand[0].id))
            quality.setdefault("bart_jersey_matches", []).append(f"{B.display_name(pid)} = {cand[0].name} (#{cand[0].num})")
    return out


def match_roster_to_box(roster_players, pids, jerseys=None):
    """roster index -> box pid. Strict name match first, then a looser (nickname /
    compound surname) match only when both sides are still unclaimed and the match is
    unique. Returns (matches, kinds)."""
    parts = {pid: nm.parse(pid) for pid in pids}
    strict = {}
    for i, p in enumerate(roster_players):
        hits = {pid for pid, pp in parts.items() if any(nm.same_person(sp, pp) for sp in B.name_splits(p["name"]))}
        if len(hits) == 1:
            strict[i] = next(iter(hits))
    claims = collections.Counter(strict.values())
    matches = {i: pid for i, pid in strict.items() if claims[pid] == 1}
    kinds = {i: "name" for i in matches}
    used = set(matches.values())
    for i, p in enumerate(roster_players):
        if i in matches:
            continue
        hits = {pid for pid, pp in parts.items() if pid not in used
                and any(nm.relaxed_same_person(sp, pp) for sp in B.name_splits(p["name"]))}
        if len(hits) == 1:
            pid = next(iter(hits))
            matches[i], kinds[i] = pid, "name variant"
            used.add(pid)
    # Compound surnames split differently by roster and ESPN ("Lucia Moreno" vs
    # "Tallon, Lucia Moreno" = Lucia Moreno Tallon): one full name's words are the
    # leading words of the other. Needs the same jersey and a unique unclaimed hit.
    def words(name):
        if "," in name:
            last, first = name.split(",", 1)
            name = first + " " + last
        return [nm.letters(w) for w in name.split() if nm.letters(w)]
    for i, p in enumerate(roster_players):
        if i in matches:
            continue
        rw, rj = words(p["name"]), str(p.get("jersey", "")).strip()
        if len(rw) < 2 or not rj:
            continue
        hits = set()
        for pid in pids - used:
            bw = words(pid)
            short, long_ = (rw, bw) if len(rw) <= len(bw) else (bw, rw)
            if len(short) >= 2 and long_[:len(short)] == short and rj in (jerseys or {}).get(pid, set()):
                hits.add(pid)
        if len(hits) == 1:
            pid = next(iter(hits))
            matches[i], kinds[i] = pid, "name variant"
            used.add(pid)
    return matches, kinds


def game_list(T):
    out = []
    for g in ds.idx.itertuples():
        if T not in (g.home_team, g.away_team):
            continue
        home = g.home_team == T
        out.append({"id": g.game_id, "date": g.date, "opp": g.away_team if home else g.home_team,
                    "loc": "N" if g.home_away_neutral == "neutral" else ("H" if home else "A"),
                    "pf": int(g.home_score if home else g.away_score), "pa": int(g.away_score if home else g.home_score),
                    "conf": bool(g.is_conference_game)})
    return sorted(out, key=lambda x: x["date"])


loaded, conference, review = [], [], []
for key, cfg in B.TEAMS.items():
    if cfg["kind"] != "conference":
        continue
    T = cfg["csv_name"]
    games = game_list(T)
    if not games:
        continue
    res = B.process_team(key, cfg, ds, None, sample_all=True, player_rule=(0.0, 15), min_lineup_min=3)
    pids = {raw: ds.canon[(T, raw)] for raw in ds.box[(ds.box.team == T) & (ds.box.player != "TEAM")].player.unique()}
    bx_all = ds.box[ds.box.team == T]
    adv = B.box_advanced(bx_all, pids)

    # roster (from the zero-filled base) <-> box score players
    roster = json.loads(json.dumps(season["teams"][key]["roster_2026_27"]))
    jerseys = collections.defaultdict(set)
    for r in bx_all[bx_all.player != "TEAM"].itertuples():
        jerseys[pids[r.player]].add(str(r.jersey).strip().removesuffix(".0"))
    matches, kinds = match_roster_to_box(roster["players"], set(pids.values()), jerseys)
    sm = res["_season_minutes"]
    returning_pid = set()
    for i, p in enumerate(roster["players"]):
        pid = matches.get(i)
        v = sm.get(pid) if pid else None
        p["cur"] = {"gp": v["gp"], "mpg": round(v["min"] / v["gp"], 1) if v["gp"] else 0.0,
                    "ppg": round(v["pts"] / v["gp"], 1) if v["gp"] else 0.0} if v else {"gp": 0, "mpg": 0.0, "ppg": 0.0}
        if pid and p.get("status") == "returning":
            returning_pid.add(pid)
        if kinds.get(i) == "name variant":
            review.append(f"{key}: roster '{p['name']}' matched to box '{pid}' by name variant")
    for pid, v in sm.items():
        if v["gp"] and pid not in set(matches.values()):
            review.append(f"{key}: box player '{pid}' ({v['gp']} gp, {v['min']:.0f} min) has no roster match")

    # Bart Torvik 2026-27 ratings (D1 games only)
    box_t = bx_all[bx_all.player != "TEAM"].copy()
    box_t["pid"] = box_t.player.map(pids)
    dq = res["data_quality"]
    bart = bart_ratings(cfg, box_t, jerseys, dq)

    def fnum(v):
        return None if v is None or pd.isna(v) else round(float(v), 3)

    # player table: attach class/position, box-derived TS/eFG/USG and Bart ratings
    pid_by_name = {B.display_name(pid): pid for pid in sm}
    roster_by_pid = {matches[i]: roster["players"][i] for i in matches}
    for rp in res["roster_players"]:
        pid = pid_by_name.get(rp["name"])
        rr = roster_by_pid.get(pid, {})
        a = adv.get(pid, {})
        br = bart.get(pid)
        rp["adv"] = {"cls": rr.get("cls", ""), "pos": rr.get("pos", ""), "ts": a.get("ts"), "efg": a.get("efg"), "usg": a.get("usg"),
                     "bpm": fnum(br.bpm) if br is not None else None, "adjoe": fnum(br.adjoe) if br is not None else None,
                     "drtg": fnum(br.drtg) if br is not None else None, "porpag": fnum(br.porpag) if br is not None else None,
                     "bart_d1_gp": int(br.gp) if br is not None and not pd.isna(br.gp) else None, "box_derived": True}
        if br is not None and not pd.isna(br.ppg) and abs(float(br.ppg) - rp["ppg"]) > 0.15:
            dq.setdefault("bart_ppg_mismatches", []).append({"player": rp["name"], "ours": rp["ppg"], "bart": round(float(br.ppg), 2)})
        if rr.get("jersey"):
            rp["jersey"] = rr["jersey"]

    # lineups: how many of the five also played for this team in 2025-26
    for l in res["lineups"]:
        ret = [pid for pid in l["player_ids"] if pid in returning_pid]
        l["returning"] = len(ret)
        l["returning_names"] = sorted(B.display_name(p) for p in ret)
        l["new_names"] = sorted(B.display_name(p) for p in l["player_ids"] if p not in returning_pid)
        l.pop("departed_names", None)

    dq["bart_rated"] = {"players": sum(1 for rp in res["roster_players"] if rp["adv"]["bpm"] is not None),
                        "of": len(res["roster_players"])}
    team = season["teams"][key]
    team.update({k: res[k] for k in ("kpis", "team_quarters", "roster_players", "lineups", "lineup_total_minutes_considered",
                                     "team_avg_per40", "data_quality")})
    team["no_games"] = False
    team["games"] = games
    team["roster_2026_27"] = roster
    k = res["kpis"]
    w, l_ = (int(x) for x in k["record"].split("-"))
    conference.append({"key": key, "name": team["name"], "record": k["record"], "gp": w + l_, "ppg": k["ppg"], "oppg": k["oppg"],
                       "net": round(k["ppg"] - k["oppg"], 1), "pace": res["_pace"]})
    loaded.append(key)

# teams in the conference table that have no games yet keep their zero row
have = {c["key"] for c in conference}
for c in season["conference"]:
    if c["key"] not in have:
        conference.append(c)
conference.sort(key=lambda c: -c["net"])
season["conference"] = conference
all_dates = ds.idx.date.tolist()
season["meta"].update({
    "no_games_yet": not loaded, "built": date.today().isoformat(), "source": "ESPN (espn_scraper.py)",
    "games_loaded": int(len(ds.idx)), "games_through": max(all_dates) if all_dates else None,
    "teams_with_games": loaded,
    "notes": "Exhibitions are not counted. TS%, eFG% and USG% are computed from box scores; ORtg, DRtg, BPM and PORPAG are Bart Torvik's 2026-27 ratings, which count D1 games only.",
})
with open(SEASON_PATH, "w", encoding="utf-8") as f:
    json.dump(season, f, ensure_ascii=False, separators=(",", ":"))

print(f"overlaid {len(loaded)} teams with games ({len(ds.idx)} games through {season['meta']['games_through']})")
print("\nteam         record  games  lineups  players  excluded games")
for key in loaded:
    t = season["teams"][key]
    q = t["data_quality"]
    print(f"{key:11s} {t['kpis']['record']:>6} {len(t['games']):>5} {len(t['lineups']):>8} {len(t['roster_players']):>8}   {len(q['excluded'])} {[e['game_id'] + ': ' + e['reason'][:70] for e in q['excluded']]}")
print("\nroster/box matching review:")
for r in review:
    print("  ", r)
