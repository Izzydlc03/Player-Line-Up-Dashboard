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

## 2026-27 played-game stats

Real 2026-27 stats for the Big West teams come from the ESPN scrape above (play-by-play,
box scores, substitutions), not from per-school sites.

    python3 espn_scraper.py 2026-27 --refresh      # completed games -> ./2026-27/
    python3 build_season_2026_27.py                # zero-filled base + rosters
    python3 build_season_games_2026_27.py          # overlay real stats for teams with games

- Exhibitions are not in ESPN's completed-game list, so they are never counted.
- ESPN's play-by-play wording is translated into the event types the lineup builder uses
  (`espn_normalize` in `build_lineup_data.py`).
- A game is used for a team's lineups and player scoring only if its play-by-play rebuilds
  both final scores and reproduces the team's own box score shots. Quarter splits also
  require the splits to add up to the final score. Skipped games and the reason are listed
  in each team's `data_quality` (shown in the app under "How reliable is this team's data?").
- TS%, eFG% and USG% for 2026-27 are computed from box scores. ORtg, DRtg, BPM and PORPAG are
  Bart Torvik's 2026-27 ratings (D1 games only), read from `data/bart_2027_player_stats.csv`.
  Refresh that file in the Player-Overview-Dashboard repo and copy it here before rebuilding:

      python3 ../pod/scripts/fetch_bart_wbb_player_stats.py 2026-27
      cp ../pod/data/bart_2027_player_stats.csv data/
      python3 build_season_2026_27.py && python3 build_season_games_2026_27.py

  Players match Bart by name, else by same jersey with a compatible name (listed in the
  app's data-quality notes). Players who have only faced non-D1 teams have no rating.
- `python3 tools/compare_sources.py <dirA> <dirB>` cross-checks two scrapes of the same season.
