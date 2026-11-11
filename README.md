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
