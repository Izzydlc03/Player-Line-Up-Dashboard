# Player-Line-Up-Dashboard

## ESPN scraper

`espn_scraper.py` pulls completed Big West women's basketball games from ESPN's
public JSON (no API key) and writes four linked CSVs per season:
`csv1_game_index.csv`, `csv2_boxscore_players.csv`, `csv3_playbyplay.csv` (with
shot x/y) and `csv4_play_analysis.csv`.

    pip install requests
    python3 espn_scraper.py 2026-27                    # all 12 Big West teams
    python3 espn_scraper.py 2026-27 --teams ucsd,ucsb  # a subset

Output goes to `./<season>/`; raw ESPN responses are cached in `cache/espn/`
(git-ignored). Add a team by putting its ESPN id in the `TEAMS` table.

## Shot Charts

The **Shot Charts** view shows where every field goal attempt came from:

- **Team**: a team's own shots or its opponents' shots, filtered to one player or one game,
  with zone FG% against the Big West average and a shot profile for every player.
- **Compare players** and **Compare teams**: two charts side by side with a head-to-head table.
- The **Matchup / Scout** view and each player's detail pop-up include shot charts too.

Shot locations come from ESPN's public play-by-play, charted by the stat crew at each game,
and are accurate to about a foot. Refresh after new games:

```sh
python3 build_shot_data.py            # 2025-26 and 2026-27
python3 build_shot_data.py 2026-27    # just this season
```

This writes `data/shots_<season>.json`. Finished games are cached in `cache/espn_shots/`
(not committed), so a refresh only downloads new games. ESPN's feed is unofficial and
could change. Games ESPN has no play-by-play for are listed under
"Where does this shot data come from?" on the Shot Charts page.
