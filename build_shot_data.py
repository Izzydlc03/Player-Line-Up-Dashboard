"""Build data/shots_<season>.json: every field goal attempt, with its court
location, from every game played by the dashboard's tracked teams.

Source: ESPN's public play-by-play feed (no key needed). Each shooting play has
a "coordinate" {x, y} charted by the in-arena stat crew, in whole feet:
x runs 0-50 across the court, y is distance up the floor, with the rim near
(25, 1). Free throws are left out. The shooter comes from the play's
participant list, so every shot is tied to a named player.

    python3 build_shot_data.py                 # 2025-26 and 2026-27
    python3 build_shot_data.py 2026-27         # one season (re-run after new games)

Finished games are cached under cache/espn_shots/ so re-runs only download new games.
The feed is unofficial: if ESPN changes it, the cached games still rebuild.

Safeguards (reported in each file's "coverage" block):
  * games with no shot locations (some small-school games) are listed, not
    silently dropped
  * shots with out-of-range coordinates are counted and left out
  * each game's located field goal attempts are compared with the play count
"""
import datetime
import json
import os
import sys
import time
import urllib.request
import zoneinfo

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache", "espn_shots")
BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/womens-college-basketball"
PACIFIC = zoneinfo.ZoneInfo("America/Los_Angeles")

# dashboard team key -> ESPN team id (Whittier and Cal State San Marcos are
# not D1 and have no ESPN feed)
ESPN_IDS = {
    "ucsd": "28", "calbaptist": "2856", "csulb": "299", "csun": "2463",
    "ucirvine": "300", "utahvalley": "3084", "ucr": "27", "ucsb": "2540",
    "calpoly": "13", "sacstate": "16", "csuf": "2239", "csub": "2934",
    "lmu": "2351", "nau": "2464", "portlandst": "2502", "usd": "301",
    "usf": "2539", "washington": "264", "pacific": "279", "lasalle": "2325",
}
# ESPN names a season by the year it ends
SEASONS = {"2025-26": 2026, "2026-27": 2027}
TEAM_FILES = {"2025-26": "dashboard_data.json", "2026-27": "season_2026-27.json"}


def get_json(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # network hiccup: back off and retry
            if i == tries - 1:
                raise
            print(f"  retry {url}: {e}")
            time.sleep(2 * (i + 1))


def trimmed_summary(raw):
    """Keep only what the shot file needs, so the cache stays small."""
    comp = raw["header"]["competitions"][0]
    players = {}
    for team in raw.get("boxscore", {}).get("players", []):
        tid = team["team"]["id"]
        for block in team.get("statistics", []):
            for a in block.get("athletes", []):
                ath = a.get("athlete") or {}
                if not ath.get("id"):
                    continue
                players[ath["id"]] =[ath.get("displayName", ""), ath.get("jersey", ""), tid]
    plays = []
    for p in raw.get("plays", []):
        if not p.get("shootingPlay") or p.get("pointsAttempted") not in (2, 3):
            continue
        plays.append({
            "team": p.get("team", {}).get("id"),
            "pid": ((p.get("participants") or [{}])[0].get("athlete") or {}).get("id"),
            "xy": [p.get("coordinate", {}).get("x"), p.get("coordinate", {}).get("y")],
            "made": bool(p.get("scoringPlay")),
            "pts": p["pointsAttempted"],
            "period": p.get("period", {}).get("number"),
            "clock": p.get("clock", {}).get("displayValue", ""),
            "type": p.get("type", {}).get("text", ""),
            "ast": "assist" in p.get("text", "").lower(),
        })
    return {
        "id": raw["header"]["id"],
        "date": comp.get("date"),
        "conf": bool(comp.get("conferenceCompetition")),
        "neutral": bool(comp.get("neutralSite")),
        "teams": [{
            "id": c["team"]["id"], "home": c.get("homeAway") == "home",
            "name": c["team"].get("location") or c["team"].get("displayName"),
            "abbr": c["team"].get("abbreviation", ""), "score": int(c.get("score") or 0),
        } for c in comp["competitors"]],
        "players": players,
        "plays": plays,
    }


def game_summary(event_id):
    path = os.path.join(CACHE, f"{event_id}.json")
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    data = trimmed_summary(get_json(f"{BASE}/summary?event={event_id}"))
    with open(path, "w") as f:
        json.dump(data, f)
    time.sleep(0.15)
    return data


def completed_events(espn_season):
    events = {}
    for key, tid in ESPN_IDS.items():
        sched = get_json(f"{BASE}/teams/{tid}/schedule?season={espn_season}")
        for e in sched.get("events", []):
            if e["competitions"][0]["status"]["type"].get("completed"):
                events[e["id"]] = e["date"]
    return sorted(events, key=events.get)


def local_date(iso):
    dt = datetime.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return dt.astimezone(PACIFIC).strftime("%Y-%m-%d")


def build(season):
    espn_season = SEASONS[season]
    with open(os.path.join(HERE, "data", TEAM_FILES[season])) as f:
        tracked = set(json.load(f)["teams"])
    team_ids = {k: v for k, v in ESPN_IDS.items() if k in tracked}

    print(f"{season}: listing games for {len(team_ids)} teams…")
    event_ids = completed_events(espn_season)
    print(f"  {len(event_ids)} finished games; downloading new ones")

    games, shots, players, teams = [], [], {}, {}
    types = []
    bad_xy = 0
    no_xy_games = []
    for n, eid in enumerate(event_ids, 1):
        g = game_summary(eid)
        if n % 50 == 0:
            print(f"  {n}/{len(event_ids)}")
        for t in g["teams"]:
            teams[t["id"]] = {"name": t["name"], "abbr": t["abbr"]}
        players.update(g["players"])
        home = next(t for t in g["teams"] if t["home"])
        away = next(t for t in g["teams"] if not t["home"])
        gi = len(games)
        located = 0
        for p in g["plays"]:
            x, y = p["xy"]
            if x is None or y is None or not (-5 <= x <= 55 and -10 <= y <= 100):
                bad_xy += 1
                continue
            if p["type"] not in types:
                types.append(p["type"])
            clock = p["clock"].split(":")
            secs = int(clock[0]) * 60 + int(float(clock[1])) if len(clock) == 2 else None
            shots.append([gi, p["team"], p["pid"], x, y, int(p["made"]), p["pts"],
                          p["period"], secs, types.index(p["type"]), int(p["ast"])])
            located += 1
        if located == 0:
            no_xy_games.append(g["id"])
        games.append({
            "id": g["id"], "date": local_date(g["date"]), "conf": g["conf"], "neutral": g["neutral"],
            "home": home["id"], "away": away["id"], "hs": home["score"], "as": away["score"],
            "fga": len(g["plays"]), "located": located,
        })

    out = {
        "meta": {
            "season": season,
            "generated": datetime.datetime.now(PACIFIC).strftime("%Y-%m-%d %H:%M"),
            "source": "ESPN play-by-play shot coordinates (stat-crew charted)",
            "units": "feet; x 0-50 across the court, y up the floor, rim near (25, 1)",
            "shot_fields": ["game", "team", "player", "x", "y", "made", "pts",
                            "period", "clock_secs", "type", "assisted"],
        },
        "espn_ids": team_ids,
        "teams": teams,
        "players": players,
        "types": types,
        "games": games,
        "shots": shots,
        "coverage": {
            "games": len(games),
            "games_without_locations": no_xy_games,
            "shots_located": len(shots),
            "shots_without_valid_location": bad_xy,
        },
    }
    path = os.path.join(HERE, "data", f"shots_{season}.json")
    with open(path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"  wrote {path}: {len(games)} games, {len(shots)} shots "
          f"({bad_xy} without a valid location; {len(no_xy_games)} games with none)")


if __name__ == "__main__":
    os.makedirs(CACHE, exist_ok=True)
    for s in (sys.argv[1:] or list(SEASONS)):
        if s not in SEASONS:
            sys.exit(f"unknown season {s}; choose from {', '.join(SEASONS)}")
        build(s)
