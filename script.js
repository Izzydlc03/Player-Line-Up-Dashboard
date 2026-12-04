(function(){
  "use strict";
  var $ = function(s,el){ return (el||document).querySelector(s); };
  var $$ = function(s,el){ return Array.prototype.slice.call((el||document).querySelectorAll(s)); };
  var tip = $('#tooltip');
  function showTip(x,y,html){ tip.innerHTML = html; tip.style.left = x+'px'; tip.style.top = (y-8)+'px'; tip.classList.add('show'); }
  function hideTip(){ tip.classList.remove('show'); }
  function esc(v){ return String(v==null?'':v).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  var DATA = null;
  var DATA27 = null;
  var state = {
    team: 'ucsd',
    view: 'overview',
    season: '2025-26',
    plView: 'scoring',
    plSort: { key:'ppg', dir:-1 },
    lineupMode: 'browse',
    lc: { A:{ team:'', id:null }, B:{ team:'', id:null } },
    mmA: 'ucsd',
    mmB: 'ucr',
    gameSample: 'season',
    minLineupMinutes: 15,
    selectedPlayer: null,
    lineupSort: { key:'min', dir:-1 },
    metric: 'ppg',
    sh: { mode:'team', side:'off', style:'zones', scope:'all', game:'', player:'',
          pA:{ team:'', pid:'' }, pB:{ team:'', pid:'' }, tA:'', tB:'', tSide:'off' }
  };

  fetch('data/draft_games.json').then(function(r){ return r.json(); }).catch(function(){ return {}; })
    .then(function(g){ DRAFT_GAMES = g; return fetch('data/dashboard_data.json'); })
    .then(function(r){ return r.json(); })
    .then(function(d){ DATA = d; state.team = DATA.meta.default_team || 'ucsd'; return fetch('data/season_2026-27.json').then(function(r){ return r.json(); }).catch(function(){ return null; }); })
    .then(function(d27){ DATA27 = d27; init(); })
    .catch(function(err){
      $('#view-overview').innerHTML = '<div class="card"><b>Could not load dashboard_data.json.</b><br>'+err+'</div>';
    });

  function seasonTeams(){ return (state.season === '2026-27' && DATA27) ? DATA27.teams : DATA.teams; }
  function confList(){ return (state.season === '2026-27' && DATA27) ? DATA27.conference : DATA.conference; }
  function teamData(key){ return seasonTeams()[key]; }
  function teamLabel(key){ var t = teamData(key); return t.name + (t.mascot ? ' ' + t.mascot : ''); }

  function init(){
    populateTeamSelector();
    populateGameSelector();
    renderAll();
    wireNav();
    wireControls();
    wireModal();
  }

  function renderAll(){
    updateBrand();
    renderKpis();
    renderQuarterChart();
    renderPlayers();
    renderLineupTables();
    renderCompareCards();
    renderRoster();
    renderQuality();
    renderRankChart();
    renderConfTable();
    renderFourFactors();
    renderProgression();
    renderMatchup();
    renderLineupCompare();
    renderShots();
  }

  var VIEW_TITLES = {
    overview:   ['Team Overview', 'Season averages and scoring by quarter'],
    players:    ['Player Scoring', 'Points per quarter and advanced stats by player'],
    lineups:    ['Lineups', 'Five-player units ranked by minutes played together'],
    shots:      ['Shot Charts', 'Where every field goal attempt came from, for a team, its opponents or a player'],
    matchup:    ['Matchup / Scout', 'Compare two teams on the Four Factors and see what to prepare for'],
    roster:     ['2026–27 Roster', 'Who returns, who is new, and what it means for last season\'s lineups'],
    conference: ['Conference', '2025–26 results for the 12 teams in the 2026–27 Big West']
  };
  function updateBrand(){
    var t = teamData(state.team);
    var tag = t.kind === 'opponent' ? 'Non-conference opponent' : 'Big West 2026–27 member';
    var v = VIEW_TITLES[state.view];
    $('#topTitle').textContent = v[0];
    var sub = v[1];
    if (state.view === 'conference' && state.season === '2026-27') sub = seasonHasGames('2026-27') ? '2026\u201327 results so far for the 12 Big West teams (through ' + prettyDate(DATA27.meta.games_through) + ')' : 'No 2026\u201327 games have been played yet';
    $('#topbarSub').textContent = sub + ' · ' + t.name + ' (' + tag + ')';
    applySeason();
  }
  /* Season is its own setting, independent of the active tab. Tabs that show
     game data have nothing to show for a season with no games yet (2026-27),
     so they get an empty-state card instead of switching the user elsewhere. */
  var SEASON_LABEL = { '2025-26':'2025\u201326', '2026-27':'2026\u201327' };
  var DATA_VIEWS = ['overview','players','lineups','matchup','conference'];
  function seasonHasGames(season){
    if (season === '2025-26') return true;
    return !!(DATA27 && DATA27.meta && !DATA27.meta.no_games_yet);
  }
  function teamHasGames(key){
    var t = seasonTeams()[key];
    return !!t && !t.no_games && (state.season === '2025-26' || seasonHasGames(state.season));
  }
  function prettyDate(iso){
    if (!iso) return '';
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2]-1]+' '+(+m[3]) : iso;
  }
  function applySeason(){
    var has = teamHasGames(state.team), live = state.season === '2026-27' && seasonHasGames('2026-27');
    $('#seasonSel').value = state.season;
    var mo = $('#minSel option[value="0"]');
    if (mo) mo.textContent = 'All lineups (' + (live ? 3 : 6) + '+ min)';
    DATA_VIEWS.forEach(function(id){
      var sec = $('#view-'+id);
      if (!sec) return;
      var note = $('.season-empty-note', sec);
      if (!note){
        note = document.createElement('div');
        note.className = 'card season-empty-note';
        sec.insertBefore(note, sec.firstChild);
      }
      if (live){
        note.innerHTML = '<b>No ' + SEASON_LABEL[state.season] + ' game data is loaded for ' + esc(teamData(state.team).name) + ' yet.</b> ' +
          'Games are loaded for the 12 Big West teams (through ' + prettyDate(DATA27.meta.games_through) + '); this team\u2019s stats show 0. The roster is real.';
      } else {
        note.innerHTML = '<b>No ' + SEASON_LABEL[state.season] + ' games have been played yet.</b> ' +
          'Every stat on this page shows 0 until the season starts. Rosters are real. Switch the season to ' +
          SEASON_LABEL['2025-26'] + ' for last season\u2019s numbers.';
      }
      note.classList.toggle('show', !has);
      var prog = $('.season-progress-note', sec);
      if (!prog){
        prog = document.createElement('div');
        prog.className = 'season-progress-note';
        sec.insertBefore(prog, note.nextSibling);
      }
      var n = has && live ? (teamData(state.team).games || []).length : 0;
      prog.innerHTML = n ? '<b>2026\u201327 season in progress.</b> ' + n + ' game' + (n===1?'':'s') + ' played through ' + prettyDate(DATA27.meta.games_through) +
        '. Averages, ranks and lineup ratings come from very few games and will swing a lot. Exhibitions are not counted.' : '';
      prog.style.display = n ? 'block' : 'none';
    });
  }
  function changeSeason(v){
    state.season = v;
    _fCache = {}; _plCache = {};
    var st = seasonTeams();
    if (!st[state.team]) state.team = DATA.meta.default_team || 'ucsd';
    if (!st[state.mmA]) state.mmA = 'ucsd';
    if (!st[state.mmB] || state.mmB === state.mmA) state.mmB = st.ucr ? 'ucr' : Object.keys(st)[1];
    state.lc = { A:{ team:state.team, id:null }, B:{ team:'', id:null } };
    state.gameSample = 'season'; state.selectedPlayer = null;
    state.sh.game = ''; state.sh.player = '';
    state.minLineupMinutes = (v === '2026-27' && seasonHasGames(v)) ? 0 : 15;
    $('#minSel').value = String(state.minLineupMinutes);
    populateTeamSelector(); populateGameSelector();
    renderAll(); applySeason();
  }
  function setView(v){
    state.view = v;
    document.body.setAttribute('data-view', v);
    $$('.nav-btn').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-view')===v); });
    $$('.view').forEach(function(sec){ sec.classList.toggle('active', sec.id==='view-'+v); });
    updateBrand();
  }

  /* ---------------- Selectors ---------------- */
  function teamGroups(){
    var conf = [], opp = [];
    var st = seasonTeams();
    Object.keys(st).forEach(function(k){
      (st[k].kind === 'opponent' ? opp : conf).push(k);
    });
    return { conf: conf, opp: opp };
  }
  function populateTeamSelector(){
    var sel = $('#teamSel');
    var g = teamGroups();
    function opt(k){ return '<option value="'+k+'"'+(k===state.team?' selected':'')+'>'+teamLabel(k)+'</option>'; }
    sel.innerHTML =
      '<optgroup label="Big West 2026–27 (12 teams)">'+g.conf.map(opt).join('')+'</optgroup>' +
      (g.opp.length ? '<optgroup label="Non-Conference Opponents (D1)">'+g.opp.map(opt).join('')+'</optgroup>' : '');
  }
  function populateGameSelector(){
    var sel = $('#gameSel');
    var tq = teamData(state.team).team_quarters;
    var keys = Object.keys(tq);
    if (keys.indexOf(state.gameSample)===-1) state.gameSample = 'season';
    sel.innerHTML = keys.map(function(k){
      return '<option value="'+k+'"'+(k===state.gameSample?' selected':'')+'>'+tq[k].label+'</option>';
    }).join('');
  }

  /* ---------------- Overview: KPIs ---------------- */
  function eligibleLineups(teamKey, minMin){
    return teamData(teamKey).lineups.filter(function(l){ return l.min >= minMin; });
  }
  function bestMin(){ return (state.season === '2026-27' && seasonHasGames('2026-27')) ? 10 : 20; }
  function bestWorstLineups(teamKey){
    var eligible = eligibleLineups(teamKey, bestMin());
    if (!eligible.length) return { best:null, worst:null };
    var sorted = eligible.slice().sort(function(a,b){ return b.net_per40-a.net_per40; });
    return { best: sorted[0], worst: sorted[sorted.length-1] };
  }

  function renderKpis(){
    var t = teamData(state.team);
    var k = t.kpis;
    var bw = bestWorstLineups(state.team);
    var net = k.ppg-k.oppg;
    var tiles = [
      { lbl:'Record', val:k.record, delta:SEASON_LABEL[state.season]+' season', tone:'flat' },
      { lbl:'PPG', val:k.ppg.toFixed(1), delta:(net>=0?'+':'')+net.toFixed(1)+' net', tone:(net>=0?'up':'down'), rank:kRank(state.team,function(x){return x.ppg;},'high') },
      { lbl:'Opp PPG', val:k.oppg.toFixed(1), delta:'season avg allowed', tone:'flat', rank:kRank(state.team,function(x){return x.oppg;},'low') },
      { lbl:'Net Rating', val:(net>=0?'+':'')+net.toFixed(1), delta:'points per game', tone:(net>=0?'up':'down'), rank:kRank(state.team,function(x){return x.ppg-x.oppg;},'high') },
      { lbl:'Best Lineup', val:(bw.best?((bw.best.net_per40>=0?'+':'')+bw.best.net_per40.toFixed(1)):'—'), delta:'net pts / 40 min', tone:'up' },
      { lbl:'Lineups Tracked', val:t.lineups.length, delta:t.lineup_total_minutes_considered.toFixed(0)+' min reconstructed', tone:'flat' }
    ];
    $('#kpiStrip').innerHTML = tiles.map(function(tl){
      var arrow = tl.tone==='up' ? '▲' : (tl.tone==='down' ? '▼' : '·');
      return '<div class="tile"><div class="eyebrow">'+tl.lbl+'</div><div class="val">'+tl.val+'</div>'+
        '<div class="delta '+tl.tone+'">'+arrow+' '+tl.delta+'</div>'+(tl.rank?'<div class="tile-rank">'+rankChip(tl.rank)+' in Big West</div>':'')+'</div>';
    }).join('');
  }

  /* ---------------- Overview: quarter chart ---------------- */
  function renderQuarterChart(){
    var s = teamData(state.team).team_quarters[state.gameSample];
    var labels = ['Q1','Q2','Q3','Q4'];
    var all = s.us.concat(s.opp);
    var max = Math.max.apply(null, all) * 1.25 || 1;
    var html = '';
    for (var g=0; g<4; g++){
      var usH = Math.round(s.us[g]/max*170);
      var oppH = Math.round(s.opp[g]/max*170);
      html += '<div class="qgroup">' +
        '<div class="qbars">' +
          '<div class="bar" data-v="'+s.us[g].toFixed(1)+'" data-t="'+teamLabel(state.team)+'" style="height:'+usH+'px;background:var(--series-a)"><span class="barlabel">'+s.us[g].toFixed(1)+'</span></div>' +
          '<div class="bar" data-v="'+s.opp[g].toFixed(1)+'" data-t="Opponent" style="height:'+oppH+'px;background:var(--series-b)"><span class="barlabel">'+s.opp[g].toFixed(1)+'</span></div>' +
        '</div>' +
        '<div class="qlabel">'+labels[g]+'</div>' +
      '</div>';
    }
    $('#qChart').innerHTML = html;
    $('#qLegend').innerHTML =
      '<div class="legend-item"><span class="swatch" style="background:var(--series-a)"></span>'+teamData(state.team).name+'</div>' +
      '<div class="legend-item"><span class="swatch" style="background:var(--series-b)"></span>Opponent</div>';

    $$('.bar', $('#qChart')).forEach(function(b){
      b.addEventListener('mousemove', function(e){
        showTip(e.clientX, e.clientY, '<b>'+b.getAttribute('data-t')+'</b> · '+b.getAttribute('data-v')+' pts');
      });
      b.addEventListener('mouseleave', hideTip);
    });

    var margin = s.us.map(function(v,i){ return v - s.opp[i]; });
    var noGames = !(sumArr(s.us) || sumArr(s.opp));
    var bestQ = margin.indexOf(Math.max.apply(null,margin));
    var worstQ = margin.indexOf(Math.min.apply(null,margin));
    $('#qInsight').innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
      (noGames ? '<div><b>Read:</b> no games yet, so there is no quarter pattern to read.</div>' : '<div><b>Read:</b> biggest scoring edge is '+labels[bestQ]+' ('+(margin[bestQ]>=0?'+':'')+margin[bestQ].toFixed(1)+' margin); '+
      labels[worstQ]+' is the softest quarter relative to the opponent ('+(margin[worstQ]>=0?'+':'')+margin[worstQ].toFixed(1)+'). — '+s.label+'</div>');
  }

  /* ---------------- Players ---------------- */
  var ADV_TIPS = {
    bpm: 'Box Plus/Minus — estimated point contribution per 100 possessions vs. an average D1 player',
    ortg: 'Offensive Rating — points produced per 100 individual possessions (adjusted)',
    usg: 'Usage% — share of the team\'s possessions this player uses while on court',
    ts: 'True Shooting% — scoring efficiency accounting for 2s, 3s, and free throws'
  };
  function advChips(adv){
    if (!adv) return '';
    var chips = [];
    if (adv.bpm !== null && adv.bpm !== undefined){
      chips.push({ tip:ADV_TIPS.bpm, label:'BPM', val:(adv.bpm>=0?'+':'')+adv.bpm.toFixed(1), tone: adv.bpm>=2?'good':(adv.bpm<=-2?'bad':'') });
    }
    if (adv.adjoe !== null && adv.adjoe !== undefined){
      chips.push({ tip:ADV_TIPS.ortg, label:'ORtg', val:adv.adjoe.toFixed(0), tone:'' });
    }
    if (adv.usg !== null && adv.usg !== undefined){
      chips.push({ tip:ADV_TIPS.usg, label:'USG%', val:(adv.usg*100).toFixed(1), tone:'' });
    }
    if (adv.ts !== null && adv.ts !== undefined){
      chips.push({ tip:ADV_TIPS.ts, label:'TS%', val:(adv.ts*100).toFixed(1), tone:'' });
    }
    if (!chips.length) return '';
    return '<div class="adv-row">' + chips.map(function(c){
      return '<span class="adv-chip'+(c.tone?' tone-'+c.tone:'')+'" data-tip="'+c.tip+'">'+c.label+' <b>'+c.val+'</b></span>';
    }).join('') + '</div>';
  }

  /* ---------------- Lineups ---------------- */
  function filteredLineups(teamKey){
    var q = $('#lineupSearch').value.trim().toLowerCase();
    return teamData(teamKey).lineups.filter(function(l){
      if (l.min < state.minLineupMinutes) return false;
      if (q && l.players.join(' ').toLowerCase().indexOf(q)===-1) return false;
      return true;
    });
  }
  function sortLineups(rows){
    var sort = state.lineupSort;
    rows.sort(function(a,b){
      var av=a[sort.key]||0, bv=b[sort.key]||0;
      if (sort.key==='players'){ av=a.players.join(' '); bv=b.players.join(' '); return av.localeCompare(bv)*sort.dir; }
      return (av-bv)*sort.dir;
    });
    return rows;
  }

  function liveSeason(){ return state.season === '2026-27' && seasonHasGames('2026-27'); }
  function retPill(l){
    if (l.returning == null) return '<span class="muted">—</span>';
    var cls = l.returning>=4 ? 'ret-high' : (l.returning>=3 ? 'ret-mid' : 'ret-low');
    var tip = liveSeason() ? (l.returning_names.join(', ') || 'none') + ' also played for this team in 2025\u201326' : (l.returning_names.join(', ') || 'none') + ' return';
    return '<span class="pill '+cls+'" title="'+esc(tip)+'">'+l.returning+' of 5</span>';
  }

  function lineupTableHtml(teamKey, idPrefix){
    var rows = sortLineups(filteredLineups(teamKey));
    var allMax = Math.max.apply(null, teamData(teamKey).lineups.map(function(l){ return Math.abs(l.net_per40); })) || 1;
    var body = rows.map(function(l){
      var pct = Math.round(Math.abs(l.net_per40)/allMax*100);
      var pos = l.net_per40>=0;
      return '<tr class="lineup-row" data-team="'+teamKey+'" data-id="'+l.id+'">' +
        '<td><div class="lineup-players">'+esc(l.players.join(' · '))+'</div>'+(l.min<20?'<span class="pill tag small-sample" title="Under 20 minutes together: the net rating can swing a lot on a few possessions">small sample</span>':'')+'</td>' +
        '<td class="num">'+l.min.toFixed(1)+'</td>' +
        '<td class="num">'+l.for_pts+'</td>' +
        '<td class="num">'+l.against_pts+'</td>' +
        '<td class="num" style="color:'+(l.net>=0?'var(--good)':'var(--critical)')+'">'+(l.net>=0?'+':'')+l.net+'</td>' +
        '<td class="num"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end">' +
          '<div class="netbar"><i style="'+(pos?'left:50%':'right:50%')+';width:'+(pct/2)+'%;background:'+(pos?'var(--good)':'var(--critical)')+'"></i></div>' +
          '<span class="num" style="color:'+(pos?'var(--good)':'var(--critical)')+'">'+(pos?'+':'')+l.net_per40.toFixed(1)+'</span>' +
        '</div></td>' +
        '<td class="num">'+retPill(l)+'</td>' +
      '</tr>';
    }).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--ink-faint);padding:22px">'+(teamData(teamKey).lineups.length ? 'No lineups match this filter.' : 'No lineups yet. They appear once the team has played games.')+'</td></tr>';

    return '<div class="lineup-table-col">' +
      '<div class="col-head">'+teamLabel(teamKey)+' <span class="pill">'+rows.length+' lineups</span></div>' +
      '<div class="table-wrap"><table id="'+idPrefix+'"><thead><tr>' +
        '<th><button class="th-sort" data-key="players">Lineup</button></th>' +
        '<th class="num"><button class="th-sort" data-key="min">Min</button></th>' +
        '<th class="num"><button class="th-sort" data-key="for_pts">For</button></th>' +
        '<th class="num"><button class="th-sort" data-key="against_pts">Against</button></th>' +
        '<th class="num"><button class="th-sort" data-key="net">Net</button></th>' +
        '<th class="num"><button class="th-sort" data-key="net_per40">Net/40</button></th>' +
        '<th class="num"><button class="th-sort" data-key="returning" title="'+(liveSeason() ? 'How many of these five also played for the team in 2025-26' : 'How many of these five players are on the 2026-27 roster')+'">'+(liveSeason() ? 'Returners' : 'Back \u201926-27')+'</button></th>' +
      '</tr></thead><tbody>'+body+'</tbody></table></div>' +
    '</div>';
  }

  function renderLineupTables(){
    var container = $('#lineupTables');
    container.className = 'lineup-tables';
    $('#lineupCardTitle').textContent = 'Five-player lineup usage';
    container.innerHTML = lineupTableHtml(state.team, 'lineupTableA');

    $$('.th-sort', container).forEach(function(btn){
      btn.addEventListener('click', function(){
        var key = btn.getAttribute('data-key');
        if (state.lineupSort.key===key){ state.lineupSort.dir *= -1; } else { state.lineupSort = { key:key, dir:-1 }; }
        renderLineupTables();
      });
    });
    $$('.lineup-row', container).forEach(function(row){
      row.addEventListener('click', function(){
        openLineupModal(row.getAttribute('data-team'), row.getAttribute('data-id'));
      });
    });

    var t0 = teamData(state.team), q0 = t0.data_quality;
    $('#lineupNote').textContent = 'Built from ' + q0.games_lineup_used + ' of ' + q0.games_total + ' games (' + t0.lineup_total_minutes_considered.toFixed(0) +
      ' on-court minutes). ' + (q0.games_lineup_used < q0.games_total ? 'Games that could not be verified against the box score are left out. ' : '') +
      (liveSeason() ? '"Returners" counts how many of the five also played for the team in 2025\u201326. Lineups under 20 minutes are small samples. ' : '"Back \u201926-27" counts how many of the five are on the 2026\u201327 roster. ') + 'Click a lineup for its full breakdown.';
  }

  function renderCompareCards(){
    var bw = bestWorstLineups(state.team);
    if (!bw.best){ $('#bestTitle').textContent = 'Not enough data'; $('#worstTitle').textContent=''; return; }
    function fill(prefix, l){
      $('#'+prefix+'Title').textContent = l.players.join(' · ');
      $('#'+prefix+'Sub').textContent = 'Net '+(l.net>=0?'+':'')+l.net+' pts over '+l.min.toFixed(1)+' minutes on court';
      var maxVal = Math.max(l.for_pts/l.min*40, l.against_pts/l.min*40) * 1.15;
      var forPct = Math.round((l.for_pts/l.min*40)/maxVal*100);
      var againstPct = Math.round((l.against_pts/l.min*40)/maxVal*100);
      $('#'+prefix+'Metrics').innerHTML =
        '<div class="barchart-row"><div class="barchart-label">Pts for / 40</div><div class="barchart-track"><div class="barchart-bar" style="width:'+forPct+'%;background:var(--good)"></div></div><div class="barchart-val">'+(l.for_pts/l.min*40).toFixed(1)+'</div></div>' +
        '<div class="barchart-row"><div class="barchart-label">Pts against / 40</div><div class="barchart-track"><div class="barchart-bar" style="width:'+againstPct+'%;background:var(--critical)"></div></div><div class="barchart-val">'+(l.against_pts/l.min*40).toFixed(1)+'</div></div>';
    }
    fill('best', bw.best);
    fill('worst', bw.worst);
  }

  /* ---------------- Lineup detail modal ---------------- */
  function efg(per40, prefix){
    prefix = prefix || '';
    var fga = per40[prefix+'fga'];
    return fga ? (per40[prefix+'fgm'] + 0.5*per40[prefix+'tpm']) / fga * 100 : 0;
  }

  var METRICS = [
    { key:'efg_for',  label:'eFG% (offense)',   higher:true,  pct:true,  get:function(p){ return efg(p); } },
    { key:'efg_ag',   label:'eFG% allowed',     higher:false, pct:true,  get:function(p){ return efg(p,'opp_'); } },
    { key:'ast',      label:'Assists / 40',     higher:true,  pct:false, get:function(p){ return p.ast; } },
    { key:'tov',      label:'Turnovers / 40',   higher:false, pct:false, get:function(p){ return p.tov; } },
    { key:'oreb',     label:'Off. reb / 40',    higher:true,  pct:false, get:function(p){ return p.oreb; } },
    { key:'dreb',     label:'Def. reb / 40',    higher:true,  pct:false, get:function(p){ return p.dreb; } },
    { key:'stl',      label:'Steals / 40',      higher:true,  pct:false, get:function(p){ return p.stl; } },
    { key:'opp_tov',  label:'Opp. TOV forced/40', higher:true, pct:false, get:function(p){ return p.opp_tov; } }
  ];

  function classify(m, lineupVal, teamVal){
    var diff = lineupVal - teamVal;
    var better = m.higher ? diff > 0 : diff < 0;
    var big = m.pct ? Math.abs(diff) >= 2.5 : Math.abs(diff) >= Math.max(0.6, teamVal*0.12);
    if (!big) return 'flat';
    return better ? 'good' : 'bad';
  }

  function outlookHtml(l){
    if (l.returning == null) return '';
    if (liveSeason()){
      var rb = l.returning_names.map(function(n){ return '<span class="pill ret-high">'+esc(n)+'</span>'; }).join('');
      var nw = (l.new_names || []).map(function(n){ return '<span class="pill new">'+esc(n)+'</span>'; }).join('');
      return '<div class="modal-section-title">Experience \u2014 '+l.returning+' of 5 also played for the team in 2025\u201326 (green); the rest are new</div><div class="outlook">'+rb+nw+'</div>';
    }
    var back = l.returning_names.map(function(n){ return '<span class="pill ret-high">'+esc(n)+'</span>'; }).join('');
    var gone = l.departed_names.map(function(n){ return '<span class="pill gone">'+esc(n)+'</span>'; }).join('');
    return '<div class="modal-section-title">2026–27 outlook — '+l.returning+' of 5 on the current roster</div>' +
      '<div class="outlook">'+back+gone+'</div>';
  }

  function openLineupModal(teamKey, lineupId){
    var team = teamData(teamKey);
    var l = team.lineups.filter(function(x){ return x.id===lineupId; })[0];
    if (!l) return;
    var teamAvg = team.team_avg_per40;

    var metricRows = METRICS.map(function(m){
      var lv = m.get(l.per40), tv = m.get(teamAvg);
      var tag = classify(m, lv, tv);
      var pct = Math.min(100, Math.max(4, (lv/(tv*1.6||1))*100));
      var color = tag==='good' ? 'var(--good)' : (tag==='bad' ? 'var(--critical)' : 'var(--ink-faint)');
      return '<div class="metric-row">' +
        '<div class="mname">'+m.label+'</div>' +
        '<div class="mtrack"><i style="width:'+pct+'%;background:'+color+'"></i></div>' +
        '<div class="mval '+tag+'">'+lv.toFixed(1)+(m.pct?'%':'')+'</div>' +
      '</div>';
    }).join('');

    var vsOppHtml = vsOppListHtml(l);

    $('#modalContent').innerHTML =
      '<div class="modal-head">' +
        '<div class="eyebrow">'+teamLabel(teamKey)+'</div>' +
        '<h3>'+esc(l.players.join(' · '))+'</h3>' +
        '<div class="sub">'+l.min.toFixed(1)+' minutes on court together this season</div>' +
      '</div>' +
      '<div class="modal-kpis">' +
        '<div class="tile"><div class="eyebrow">Minutes</div><div class="val">'+l.min.toFixed(1)+'</div></div>' +
        '<div class="tile"><div class="eyebrow">Pts For</div><div class="val">'+l.for_pts+'</div></div>' +
        '<div class="tile"><div class="eyebrow">Pts Against</div><div class="val">'+l.against_pts+'</div></div>' +
        '<div class="tile"><div class="eyebrow">Net / 40</div><div class="val" style="color:'+(l.net_per40>=0?'var(--good)':'var(--critical)')+'">'+(l.net_per40>=0?'+':'')+l.net_per40.toFixed(1)+'</div></div>' +
      '</div>' +
      outlookHtml(l) +
      '<div class="modal-section-title">Strengths &amp; weaknesses — vs. '+team.name+'\'s overall per-40 rate</div>' +
      '<div class="metric-grid">'+metricRows+'</div>' +
      '<div class="modal-section-title">Performance vs. opponents faced (min. 3 minutes on court)</div>' +
      '<div class="vsopp-list">'+vsOppHtml+'</div>' +
      '<div class="modal-actions"><button class="btn primary" id="lcFromModal">Compare this lineup with another</button></div>';
    $('#lcFromModal').addEventListener('click', function(){
      state.lc.A = { team:teamKey, id:lineupId };
      closeModal(); setLineupMode('compare');
    });

    $('#modalBackdrop').classList.add('open');
  }

  function wireModal(){
    $('#modalClose').addEventListener('click', closeModal);
    $('#modalBackdrop').addEventListener('click', function(e){ if (e.target===$('#modalBackdrop')) closeModal(); });
    document.addEventListener('keydown', function(e){ if (e.key==='Escape') closeModal(); });
  }
  function closeModal(){ $('#modalBackdrop').classList.remove('open'); }

  /* ---------------- 2026-27 roster ---------------- */
  /* this season's line for a roster player, from the 2026-27 file (shown in both seasons) */
  function curFor(teamKey, name){
    var t = DATA27 && DATA27.teams[teamKey];
    var pl = t && t.roster_2026_27 && t.roster_2026_27.players.filter(function(x){ return x.name === name; })[0];
    return pl && pl.cur ? pl.cur : null;
  }
  function renderRoster(){
    var t = teamData(state.team), r = t.roster_2026_27;
    var tiles = $('#rosterTiles');
    if (!r){
      tiles.innerHTML = '';
      $('#rosterBody').innerHTML = '<tr><td colspan="12" style="text-align:center;color:var(--ink-faint);padding:22px">No 2026–27 roster loaded for this team.</td></tr>';
      $('#departedBody').innerHTML = ''; $('#returningDist').innerHTML = ''; $('#rosterNote').textContent = '';
      return;
    }
    var sm = r.summary, unk = !!sm.unknown;
    $('#rosterTitle').textContent = teamLabel(state.team) + ' — 2026–27 roster';
    tiles.className = 'tiles five';
    tiles.innerHTML = [
      { lbl:'Roster size', val:sm.roster_size, delta:'players listed', tone:'flat' },
      { lbl:'Returning', val:unk ? '—' : sm.returning, delta:unk ? 'no 2025–26 data loaded' : 'also played in 2025–26', tone: !unk && sm.returning>=sm.new ? 'up' : 'flat' },
      { lbl:'New', val:unk ? '—' : sm.new, delta:unk ? 'can\u2019t tell without last season' : 'freshmen, transfers, newcomers', tone:'flat' },
      { lbl:'Minutes back', val:unk ? '—' : sm.returning_min_pct.toFixed(0)+'%', delta:'of 2025–26 player minutes', tone: unk ? 'flat' : (sm.returning_min_pct>=50 ? 'up' : 'down') },
      { lbl:'Points back', val:unk ? '—' : sm.returning_pts_pct.toFixed(0)+'%', delta:'of 2025–26 points', tone: unk ? 'flat' : (sm.returning_pts_pct>=50 ? 'up' : 'down') }
    ].map(function(x){
      var arrow = x.tone==='up' ? '▲' : (x.tone==='down' ? '▼' : '·');
      return '<div class="tile"><div class="eyebrow">'+x.lbl+'</div><div class="val">'+x.val+'</div><div class="delta '+x.tone+'">'+arrow+' '+x.delta+'</div></div>';
    }).join('');

    $('#rosterBody').innerHTML = r.players.map(function(p){
      var ret = p.status==='returning', pu = p.status==='unknown';
      return '<tr>' +
        '<td class="num">'+esc(p.jersey)+'</td>' +
        '<td><div class="lineup-players">'+esc(p.name)+'</div></td>' +
        '<td>'+esc(p.pos)+'</td><td>'+esc(p.height)+'</td><td>'+esc(p.cls)+'</td>' +
        '<td>'+esc(p.from)+'</td>' +
        '<td>'+(pu ? '<span class="pill tag">No 2025–26 data</span>' : '<span class="pill '+(ret?'ret-high':'new')+'">'+(ret?'Returning':'New')+'</span>')+'</td>' +
        '<td class="num">'+(ret ? p.prev.mpg.toFixed(1) : '—')+'</td>' +
        '<td class="num">'+(ret ? p.prev.ppg.toFixed(1) : '—')+'</td>' +
        (function(){ var c = curFor(state.team, p.name);
          return c && c.gp ? '<td class="num">'+c.gp+'</td><td class="num">'+c.mpg.toFixed(1)+'</td><td class="num"><b>'+c.ppg.toFixed(1)+'</b></td>'
                           : '<td class="num muted">'+(c ? '0' : '—')+'</td><td class="num muted">—</td><td class="num muted">—</td>'; })() +
      '</tr>';
    }).join('');

    $('#departedBody').innerHTML = r.departed.length ? r.departed.map(function(d){
      return '<tr><td><div class="lineup-players">'+esc(d.name)+'</div></td><td class="num">'+d.gp+'</td><td class="num">'+d.mpg.toFixed(1)+'</td>' +
        '<td class="num">'+d.ppg.toFixed(1)+'</td><td class="num">'+d.min_share_pct.toFixed(1)+'%</td><td class="num">'+d.pts_share_pct.toFixed(1)+'%</td></tr>';
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--ink-faint);padding:18px">'+(unk ? 'No 2025–26 data is loaded for this team.' : 'Every 2025–26 player is on the current roster.')+'</td></tr>';

    var labels = { '5':'All 5 return', '4':'4 of 5 return', '3':'3 of 5 return', '2':'2 of 5 return', '1':'1 of 5 returns', '0':'None return' };
    $('#returningDist').innerHTML = unk ? '<div class="muted">No 2025–26 lineup data is loaded for this team, so last season\u2019s lineups can\u2019t be matched to this roster.</div>' : ['5','4','3','2','1','0'].map(function(n){
      var v = sm.lineup_min_by_returning[n] || 0;
      return '<div class="dist-row"><div class="dlabel">'+labels[n]+'</div><div class="dtrack"><div class="dfill" style="width:'+v+'%"></div></div><div class="dval">'+v.toFixed(1)+'%</div></div>';
    }).join('');

    $('#rosterNote').textContent = 'Source: ' + r.source_url + ' (fetched ' + (DATA.meta.roster_fetched || 'n/a') + '). Rosters can change before the season; verify before relying on them.' +
      (r.match_notes && r.match_notes.length ? ' Matching notes: ' + r.match_notes.join('; ') : '');
  }

  /* ---------------- data quality ---------------- */
  function renderQuality(){
    var t = teamData(state.team), q = t.data_quality;
    var items = [];
    items.push('Lineup stats use <b>'+q.games_lineup_used+' of '+q.games_total+'</b> games.');
    var mc = q.minutes_check;
    items.push('Player minutes rebuilt from substitutions match the box score within <b class="'+(mc.total_abs_diff_pct<=1?'dq-ok':'dq-warn')+'">'+mc.total_abs_diff_pct+'%</b> (checked over '+mc.games_checked+' games).');
    var pc = q.points_check;
    items.push(pc.mismatches===0 ? 'Points credited from play-by-play equal the box score for <b class="dq-ok">all '+pc.players_checked+' players</b>.'
      : '<b class="dq-warn">'+pc.mismatches+' player(s)</b> differ from the box score by a basket: '+pc.examples.map(function(e){ return esc(e.player)+' ('+e.pbp+' vs '+e.box+')'; }).join(', ')+'. The sources disagree on who scored.');
    if (q.orientation_flipped) items.push('<b>'+q.orientation_flipped+'</b> game(s) had home/away scores flipped in the play-by-play; corrected using the final score.');
    if (q.inferred_missing_subs) items.push(q.inferred_missing_subs+' missing substitution(s) inferred from a player recording a play while fewer than five were tracked.');
    if (q.quarters_excluded && q.quarters_excluded.length) items.push('Quarter-by-quarter scoring leaves out '+q.quarters_excluded.length+' game(s) whose play-by-play totals do not add up to the final score: '+q.quarters_excluded.map(esc).join(', ')+'.');
    if (q.unattributed_pct) items.push(q.unattributed_pct+'% of game time could not be assigned to a five-player lineup and is left out.');
    if (q.bart_rated) items.push('ORtg, DRtg and BPM (Bart Torvik, D1 games only) are available for <b>'+q.bart_rated.players+' of '+q.bart_rated.of+'</b> players'+
      (q.bart_rated.players < q.bart_rated.of ? '; players who have only faced non-D1 opponents have no rating' : '')+'.' +
      (q.bart_jersey_matches && q.bart_jersey_matches.length ? ' Matched by jersey number where the names differ: '+q.bart_jersey_matches.map(esc).join(', ')+'.' : ''));
    var html = '<ul><li>'+items.join('</li><li>')+'</li></ul>';
    if (q.excluded.length){
      html += '<b>Left out of lineup stats:</b><ul>' + q.excluded.map(function(e){ return '<li>'+esc(e.game_id)+' — '+esc(e.reason)+(e.scope ? ' (player scoring still counted)' : '')+'</li>'; }).join('') + '</ul>';
    }
    if (q.box_minutes_unreliable_games.length){
      html += '<b>Box score minutes unusable (source error):</b><ul>' + q.box_minutes_unreliable_games.map(function(e){ return '<li>'+esc(e.game_id)+' — box minutes total '+e.box_minutes_total+', expected '+e.expected+'</li>'; }).join('') + '</ul>';
    }
    if (q.advanced_ambiguous && q.advanced_ambiguous.length){
      html += 'Advanced stats withheld where the national file splits one player across rows: ' + q.advanced_ambiguous.map(esc).join(', ') + '.';
    }
    $('#dqBody').innerHTML = html;
  }

  /* ---------------- Conference ---------------- */
  var metricMeta = {
    ppg:{ fmt:function(v){return v.toFixed(1);} },
    oppg:{ fmt:function(v){return v.toFixed(1);} },
    net:{ fmt:function(v){return (v>=0?'+':'')+v.toFixed(1);} },
    pace:{ fmt:function(v){return v.toFixed(1);} }
  };
  function renderRankChart(){
    var m = state.metric;
    var sorted = confList().slice().sort(function(a,b){ return b[m]-a[m]; });
    var vals = confList().map(function(t){ return t[m]; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var base = Math.min(0, min);
    $('#rankChart').innerHTML = sorted.map(function(t){
      var isSelf = t.key===state.team;
      var pct = Math.max(4, Math.round((t[m]-base)/((max-base)||1)*100));
      return '<div class="rankbar-row'+(isSelf?' self':'')+'">' +
        '<div class="rname">'+esc(t.name)+'</div>' +
        '<div class="rankbar-track"><div class="rankbar-fill" style="width:'+pct+'%"></div></div>' +
        '<div class="rankbar-val">'+metricMeta[m].fmt(t[m])+'</div>' +
      '</div>';
    }).join('');
  }

  function renderConfTable(){
    var sorted = confList().slice().sort(function(a,b){ return b.net-a.net; });
    $('#confBody').innerHTML = sorted.map(function(t){
      var isSelf = t.key===state.team;
      return '<tr class="'+(isSelf?'self':'')+'">' +
        '<td>'+esc(t.name)+'</td>' +
        '<td>'+esc(t.record)+'</td>' +
        '<td>'+t.ppg.toFixed(1)+'</td>' +
        '<td>'+t.oppg.toFixed(1)+'</td>' +
        '<td style="color:'+(t.net>=0?'var(--good)':'var(--critical)')+'">'+(t.net>=0?'+':'')+t.net.toFixed(1)+'</td>' +
        '<td>'+t.pace.toFixed(1)+'</td>' +
      '</tr>';
    }).join('');
  }

  /* ================= PLAYER TABLE + DETAIL (lineup-dashboard stats) ================= */
  var _plCache = {};
  function initialsOf(n){ var p = n.split(/\s+/); return ((p[0]||'?')[0] + (p.length>1 ? p[p.length-1][0] : '')).toUpperCase(); }
  function sumArr(a){ return a.reduce(function(x,y){ return x+y; }, 0); }

  /* what this dashboard knows about a player beyond the box score: the five-player units they were part of */
  function lineupStatsFor(teamKey, name){
    var ck = teamKey+'|'+name;
    if (_plCache[ck]) return _plCache[ck];
    var ls = teamData(teamKey).lineups.filter(function(l){ return l.players.indexOf(name) !== -1; });
    var min = 0, net = 0, mates = {};
    ls.forEach(function(l){
      min += l.min; net += l.net;
      l.players.forEach(function(m){
        if (m === name) return;
        var o = mates[m] || (mates[m] = { name:m, min:0, net:0 });
        o.min += l.min; o.net += l.net;
      });
    });
    var best = ls.filter(function(l){ return l.min >= bestMin(); }).sort(function(a,b){ return b.net_per40 - a.net_per40; })[0] || null;
    var res = {
      lineups: ls, count: ls.length, min: min, net40: min ? net/min*40 : null, best: best,
      mates: Object.keys(mates).map(function(k){ var o = mates[k]; o.net40 = o.min ? o.net/o.min*40 : 0; return o; })
        .sort(function(a,b){ return b.min - a.min; })
    };
    return (_plCache[ck] = res);
  }

  function dash(v, f){ return (v === null || v === undefined || isNaN(v)) ? '<span class="muted">—</span>' : f(v); }
  function advGet(k){ return function(p){ return p.adv && p.adv[k] != null ? p.adv[k] : null; }; }
  var PL_VIEWS = {
    scoring: {
      hint: 'Points per game and how they split across the four quarters. Click a player for detail.',
      sort: { key:'ppg', dir:-1 },
      cols: [
        { k:'gp',  l:'GP',  get:function(p){ return p.gp; },   f:function(v){ return v; } },
        { k:'ppg', l:'PPG', get:function(p){ return p.ppg; },  f:function(v){ return '<b>'+v.toFixed(1)+'</b>'; } },
        { k:'q1',  l:'Q1',  get:function(p){ return p.q[0]; }, f:function(v){ return v.toFixed(1); } },
        { k:'q2',  l:'Q2',  get:function(p){ return p.q[1]; }, f:function(v){ return v.toFixed(1); } },
        { k:'q3',  l:'Q3',  get:function(p){ return p.q[2]; }, f:function(v){ return v.toFixed(1); } },
        { k:'q4',  l:'Q4',  get:function(p){ return p.q[3]; }, f:function(v){ return v.toFixed(1); } },
        { k:'bq',  l:'Best qtr', get:function(p){ return p.q.indexOf(Math.max.apply(null,p.q))+1; }, f:function(v){ return 'Q'+v; } }
      ]
    },
    efficiency: {
      hint: 'How efficiently each player scores and how much of the offense they use. Hover a column header for what it means.',
      sort: { key:'bpm', dir:-1 },
      cols: [
        { k:'gp',   l:'GP',   get:function(p){ return p.gp; }, f:function(v){ return v; } },
        { k:'usg',  l:'USG%', tip:ADV_TIPS.usg, get:advGet('usg'),   f:function(v){ return (v*100).toFixed(1); } },
        { k:'ts',   l:'TS%',  tip:ADV_TIPS.ts,  get:advGet('ts'),    f:function(v){ return (v*100).toFixed(1); } },
        { k:'efg',  l:'eFG%', tip:'Effective field goal % — 3-pointers count as 1.5 shots', get:advGet('efg'), f:function(v){ return (v*100).toFixed(1); } },
        { k:'ortg', l:'ORtg', tip:ADV_TIPS.ortg, get:advGet('adjoe'), f:function(v){ return v.toFixed(0); } },
        { k:'drtg', l:'DRtg', tip:'Defensive Rating — points allowed per 100 possessions while the player is on court (lower is better)', get:advGet('drtg'), f:function(v){ return v.toFixed(0); } },
        { k:'bpm',  l:'BPM',  tip:ADV_TIPS.bpm, get:advGet('bpm'),   f:function(v){ return '<b style="color:'+(v>=0?'var(--good)':'var(--critical)')+'">'+(v>=0?'+':'')+v.toFixed(1)+'</b>'; } }
      ]
    },
    lineup: {
      hint: 'How the team performs with this player on the floor, from every five-player unit (6+ minutes) they were part of.',
      sort: { key:'min', dir:-1 },
      cols: [
        { k:'gp',    l:'GP',          get:function(p){ return p.gp; }, f:function(v){ return v; } },
        { k:'count', l:'Lineups',     tip:'Number of different five-player units (6+ minutes) the player appeared in', get:function(p,t){ return lineupStatsFor(t,p.name).count; }, f:function(v){ return v; } },
        { k:'min',   l:'Lineup min',  tip:'Minutes played in those lineups', get:function(p,t){ var s = lineupStatsFor(t,p.name); return s.count ? s.min : null; }, f:function(v){ return v.toFixed(0); } },
        { k:'net40', l:'On-court net / 40', tip:'Points scored minus allowed per 40 minutes across all of the player’s lineups', get:function(p,t){ return lineupStatsFor(t,p.name).net40; }, f:function(v){ return '<b style="color:'+netColor(v)+'">'+netFmt(v)+'</b>'; } },
        { k:'best',  l:'Best lineup net / 40', tip:'Best net rating among their lineups with 20+ minutes', get:function(p,t){ var s = lineupStatsFor(t,p.name); return s.best ? s.best.net_per40 : null; }, f:function(v){ return netFmt(v); } }
      ]
    }
  };

  function renderPlayers(){
    var key = state.team, t = teamData(key), v = PL_VIEWS[state.plView];
    $('#plTitle').textContent = t.name + ' — player stats';
    $('#plHint').textContent = v.hint + ((state.plView === 'efficiency' && liveSeason()) ? ' For 2026\u201327, TS%, eFG% and USG% are computed from box scores; ORtg, DRtg and BPM are Bart Torvik\u2019s ratings, which count D1 games only and are noisy this early in the season.' : '');
    $$('#plSeg button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-pl') === state.plView); });

    var sc = v.cols.filter(function(c){ return c.k === state.plSort.key; })[0];
    var rows = t.roster_players.map(function(p){ return p; });
    rows.sort(function(a,b){
      if (state.plSort.key === 'name') return a.name.localeCompare(b.name) * state.plSort.dir;
      if (!sc) return 0;
      var av = sc.get(a,key), bv = sc.get(b,key);
      av = av == null ? -Infinity : av; bv = bv == null ? -Infinity : bv;
      return (av - bv) * state.plSort.dir;
    });

    function arrow(k){ return state.plSort.key === k ? (state.plSort.dir < 0 ? ' ↓' : ' ↑') : ''; }
    $('#plHead').innerHTML = '<tr><th><button class="th-sort" data-k="name">Player'+arrow('name')+'</button></th>' +
      v.cols.map(function(c){ return '<th class="num"'+(c.tip?' title="'+esc(c.tip)+'"':'')+'><button class="th-sort" data-k="'+c.k+'">'+c.l+arrow(c.k)+'</button></th>'; }).join('') + '</tr>';
    $('#plBody').innerHTML = rows.map(function(p){
      var a = p.adv || {};
      var sub = [a.cls, a.pos].filter(Boolean).join(' · ');
      return '<tr class="pl-row" tabindex="0" data-name="'+esc(p.name)+'">' +
        '<td><div class="pl-name"><span class="pl-av">'+esc(initialsOf(p.name))+'</span><div><b>'+esc(p.name)+'</b> <span class="jersey">#'+esc(p.jersey)+'</span>' +
        (sub ? '<div class="pl-sub">'+esc(sub)+'</div>' : '') + '</div></div></td>' +
        v.cols.map(function(c){ return '<td class="num">'+dash(c.get(p,key), c.f)+'</td>'; }).join('') + '</tr>';
    }).join('');
    $('#plNote').textContent = t.roster_players.length + ' players · click a row for lineups, teammates and efficiency detail. ' +
      (state.plView === 'lineup' ? 'Lineup numbers only count five-player units with 6+ minutes together.' : '');

    $$('#plHead .th-sort').forEach(function(btn){
      btn.addEventListener('click', function(){
        var k = btn.getAttribute('data-k');
        state.plSort = (state.plSort.key === k) ? { key:k, dir:-state.plSort.dir } : { key:k, dir:(k === 'name' ? 1 : -1) };
        renderPlayers();
      });
    });
    $$('#plBody .pl-row').forEach(function(row){
      function open(){ openPlayerModal(key, row.getAttribute('data-name')); }
      row.addEventListener('click', open);
      row.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open(); } });
    });
    renderPlayerInsight();
  }

  function renderPlayerInsight(){
    var box = $('#playerInsight');
    var roster = teamData(state.team).roster_players;
    var top = roster.slice().sort(function(a,b){ return b.q[2]-a.q[2]; })[0];
    if (!teamHasGames(state.team)){
      box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg><div><b>Read:</b> no games yet, so every player shows 0. The roster, class and position are real. Click a player to see their details.</div>';
      return;
    }
    box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
      '<div><b>Read:</b> '+esc(top.name)+' carries the largest 3rd-quarter scoring load ('+top.q[2].toFixed(2)+' pts/gm). Click any player for how they split points across quarters and which lineups they play best in.</div>';
  }

  function openPlayerModal(teamKey, name){
    var t = teamData(teamKey);
    var p = t.roster_players.filter(function(x){ return x.name === name; })[0];
    if (!p) return;
    var a = p.adv || {}, ls = lineupStatsFor(teamKey, name);
    var teamQ = t.team_quarters.season.us, teamTot = sumArr(teamQ) || 1, pTot = sumArr(p.q) || 1;
    var maxShare = Math.max.apply(null, p.q.map(function(v){ return v/pTot; }).concat(teamQ.map(function(v){ return v/teamTot; }))) || 1;
    var diffs = p.q.map(function(v,i){ return v/pTot - teamQ[i]/teamTot; });
    var hi = diffs.indexOf(Math.max.apply(null, diffs));

    var status = '';
    var r = t.roster_2026_27;
    if (r){
      var cur = r.players.filter(function(x){ return x.name === name; })[0];
      var gone = r.departed.filter(function(x){ return x.name === name; })[0];
      status = cur ? '<span class="pill ret-high">On the 2026–27 roster</span>' : (gone ? '<span class="pill gone">Not on the 2026–27 roster</span>' : '');
    }

    var qRows = p.q.map(function(v,i){
      var ps = v/pTot, ts = teamQ[i]/teamTot;
      return '<div class="pm-qrow"><span class="qn">Q'+(i+1)+'</span>' +
        '<div class="pm-bars"><i class="p" style="width:'+(ps/maxShare*100).toFixed(1)+'%"></i><i class="t" style="width:'+(ts/maxShare*100).toFixed(1)+'%"></i></div>' +
        '<span class="num pm-ppg">'+v.toFixed(1)+' <small>pts/gm</small></span>' +
        '<span class="pm-share"><b>'+Math.round(ps*100)+'%</b> of their points · team '+Math.round(ts*100)+'%</span></div>';
    }).join('');

    var lineupHtml;
    if (!ls.count){
      lineupHtml = '<div class="muted">Not part of any five-player unit with 6+ minutes together.</div>';
    } else {
      var topL = ls.lineups.slice().sort(function(x,y){ return y.min - x.min; }).slice(0,5);
      lineupHtml = '<div class="modal-kpis three">' +
        '<div class="tile"><div class="eyebrow">Lineups</div><div class="val">'+ls.count+'</div></div>' +
        '<div class="tile"><div class="eyebrow">Minutes in them</div><div class="val">'+ls.min.toFixed(0)+'</div></div>' +
        '<div class="tile"><div class="eyebrow">On-court net / 40</div><div class="val" style="color:'+netColor(ls.net40)+'">'+netFmt(ls.net40)+'</div></div></div>' +
        '<div class="modal-section-title">Most-used lineups with '+esc(name.split(' ')[0])+'</div>' +
        '<table class="pm-table"><thead><tr><th>Lineup</th><th class="num">Min</th><th class="num">Net / 40</th></tr></thead><tbody>' +
        topL.map(function(l){
          return '<tr><td>'+l.players.map(function(n){ return n===name ? '<b>'+esc(n)+'</b>' : esc(n); }).join(' · ')+'</td>' +
            '<td class="num">'+l.min.toFixed(0)+'</td><td class="num" style="color:'+netColor(l.net_per40)+'">'+netFmt(l.net_per40)+'</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="modal-section-title">Plays most with</div>' +
        '<table class="pm-table"><thead><tr><th>Teammate</th><th class="num">Min together</th><th class="num">Net / 40</th></tr></thead><tbody>' +
        ls.mates.slice(0,5).map(function(m){
          return '<tr><td>'+esc(m.name)+'</td><td class="num">'+m.min.toFixed(0)+'</td><td class="num" style="color:'+netColor(m.net40)+'">'+netFmt(m.net40)+'</td></tr>';
        }).join('') + '</tbody></table>';
    }

    function tile(label, val){ return '<div class="tile"><div class="eyebrow">'+label+'</div><div class="val">'+val+'</div></div>'; }
    $('#modalContent').innerHTML =
      '<div class="modal-head"><div class="pm-head"><span class="pm-avatar">'+esc(initialsOf(name))+'</span><div>' +
        '<div class="eyebrow">'+esc(teamLabel(teamKey))+'</div><h3>'+esc(name)+' <span class="muted">#'+esc(p.jersey)+'</span></h3>' +
        '<div class="sub">'+esc([a.cls, a.pos].filter(Boolean).join(' · '))+(a.cls||a.pos?' · ':'')+p.gp+' games '+status+'</div></div></div></div>' +
      '<div class="modal-kpis">' +
        tile('PPG', p.ppg.toFixed(1)) + tile('USG%', a.usg!=null ? (a.usg*100).toFixed(1) : '—') +
        tile('TS%', a.ts!=null ? (a.ts*100).toFixed(1) : '—') +
        tile('BPM', a.bpm!=null ? '<span style="color:'+netColor(a.bpm)+'">'+netFmt(a.bpm)+'</span>' : '—') + '</div>' +
      advChips(p.adv) +
      '<div class="modal-section-title">Points by quarter — their shape vs. the team’s</div>' +
      '<div class="legend pm-legend"><div class="legend-item"><span class="swatch" style="background:var(--series-a)"></span>Share of the player’s points</div>' +
        '<div class="legend-item"><span class="swatch" style="background:var(--series-b)"></span>Share of team points</div></div>' +
      qRows +
      '<div class="insight" style="margin-top:10px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
        '<div><b>Read:</b> '+(!sumArr(p.q) ? 'no games yet, so there is no scoring pattern to show.' : diffs[hi] > 0.02 ? 'scores a bigger share of their points in Q'+(hi+1)+' than the team does — worth featuring them early in that stretch.' : 'scores in about the same pattern as the team across the four quarters.')+'</div></div>' +
      '<div class="modal-section-title">Lineup impact</div>' + lineupHtml +
      '<div class="modal-section-title">Shot chart — '+SEASON_LABEL[state.season]+'</div><div id="pmShots"><div class="muted">Loading shot locations…</div></div>';
    loadShots(state.season, function(){
      var box = $('#pmShots');
      if (!box) return;
      box.innerHTML = playerShotsHtml(teamKey, name) || '<div class="muted">No shot data for this team.</div>';
      wireCourtTips(box);
      var btn = $('#pmShotsOpen');
      if (btn) btn.addEventListener('click', function(){
        state.team = teamKey; $('#teamSel').value = teamKey;
        state.sh.mode = 'team'; state.sh.side = 'off'; state.sh.game = ''; state.sh.player = btn.getAttribute('data-pid');
        closeModal(); setView('shots'); renderShots();
      });
    });
    $$('.adv-chip', $('#modalContent')).forEach(function(c){
      c.addEventListener('mousemove', function(e){ showTip(e.clientX, e.clientY, c.getAttribute('data-tip')); });
      c.addEventListener('mouseleave', hideTip);
    });
    $('#modalBackdrop').classList.add('open');
  }

  /* ================= COMPARE TWO LINEUPS ================= */
  function lineupAbbrev(l){
    return l.players.map(function(n){ var p = n.split(/\s+/); return p[0][0] + '. ' + p.slice(1).join(' '); }).join(' · ');
  }
  function topLineupId(teamKey){
    var ls = teamData(teamKey).lineups.slice().sort(function(a,b){ return b.min - a.min; });
    return ls[0] ? ls[0].id : null;
  }
  function lcEnsure(){
    var lc = state.lc;
    if (!lc.A.team || !seasonTeams()[lc.A.team]) lc.A = { team:state.team, id:null };
    if (!lc.A.id || !teamData(lc.A.team).lineups.some(function(l){ return l.id === lc.A.id; })) lc.A.id = topLineupId(lc.A.team);
    if (!lc.B.team || !seasonTeams()[lc.B.team]){
      var pick = confKeys().filter(function(k){ return k !== lc.A.team; });
      lc.B = { team:(pick.indexOf('ucr') !== -1 ? 'ucr' : pick[0]), id:null };
    }
    if (!lc.B.id || !teamData(lc.B.team).lineups.some(function(l){ return l.id === lc.B.id; })) lc.B.id = topLineupId(lc.B.team);
  }
  function lcPicker(side){
    var s = state.lc[side];
    var lineups = teamData(s.team).lineups.slice().sort(function(a,b){ return b.min - a.min; });
    return '<div class="lc-side lc-'+side.toLowerCase()+'"><div class="lc-sidehead"><span class="lc-dot"></span>Lineup '+side+'</div>' +
      '<select class="lc-team" data-side="'+side+'" aria-label="Team for lineup '+side+'">'+teamOptions(s.team)+'</select>' +
      '<select class="lc-lineup" data-side="'+side+'" aria-label="Lineup '+side+'">' +
      lineups.map(function(l){ return '<option value="'+l.id+'"'+(l.id===s.id?' selected':'')+'>'+esc(lineupAbbrev(l))+' ('+l.min.toFixed(0)+' min)</option>'; }).join('') +
      '</select></div>';
  }
  function vsOppListHtml(l){
    var vsOpp = l.vs_opponents || [];
    var maxAbs = Math.max.apply(null, vsOpp.map(function(v){ return Math.abs(v.net_per40); }).concat([1]));
    return vsOpp.length ? vsOpp.map(function(v){
      var pos = v.net_per40 >= 0, pct = Math.round(Math.abs(v.net_per40)/maxAbs*100);
      return '<div class="vsopp-row">' +
        '<div class="oname" title="'+esc(v.opponent)+'">'+esc(v.opponent)+'</div>' +
        '<div class="otrack"><div class="ofill" style="'+(pos?'left:50%':'right:50%')+';width:'+(pct/2)+'%;background:'+(pos?'var(--good)':'var(--critical)')+'"></div></div>' +
        '<div class="oval" style="color:'+(pos?'var(--good)':'var(--critical)')+'">'+(pos?'+':'')+v.net_per40.toFixed(1)+'</div>' +
        '<div class="omin">'+v.min.toFixed(1)+' min</div></div>';
    }).join('') : '<div style="font-size:12px;color:var(--ink-faint)">No opponent faced this lineup for at least 3 minutes.</div>';
  }
  function lcRow(label, av, bv, o){
    o = o || {};
    var max = Math.max(Math.abs(av), Math.abs(bv)) * 1.15 || 1;
    var win = null;
    if (!o.neutral && Math.abs(av - bv) > 0.05) win = (o.higher ? av > bv : av < bv) ? 'a' : 'b';
    function val(v){
      var txt = o.signed ? netFmt(v) : (o.fmt ? o.fmt(v) : v.toFixed(1));
      return o.signed ? '<span style="color:'+netColor(v)+'">'+txt+'</span>' : txt;
    }
    return { win:win, html:'<div class="lc-row'+(win ? ' win-'+win : '')+'">' +
      '<div class="lc-val a">'+val(av)+'</div><div class="lc-track a"><i style="width:'+(Math.abs(av)/max*100).toFixed(1)+'%"></i></div>' +
      '<div class="lc-label">'+label+'</div>' +
      '<div class="lc-track b"><i style="width:'+(Math.abs(bv)/max*100).toFixed(1)+'%"></i></div><div class="lc-val b">'+val(bv)+'</div></div>' };
  }
  function lcHead(side, team, l){
    return '<div class="card lc-headcard lc-'+side.toLowerCase()+'"><div class="eyebrow"><span class="lc-dot"></span>Lineup '+side+' · '+esc(teamLabel(team))+'</div>' +
      '<div class="lc-players">'+l.players.map(function(n){ return '<span class="lc-chip">'+esc(n)+'</span>'; }).join('')+'</div>' +
      '<div class="muted">'+l.min.toFixed(1)+' minutes together'+(l.min<20?' <span class="pill tag small-sample">small sample</span>':'')+'</div>' +
      outlookHtml(l) + '</div>';
  }
  function setLineupMode(mode){
    state.lineupMode = mode;
    $('#view-lineups').classList.toggle('mode-compare', mode === 'compare');
    $$('#lcModeSeg button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-mode') === mode); });
    if (mode === 'compare') renderLineupCompare();
  }
  function renderLineupCompare(){
    lcEnsure();
    var A = state.lc.A, B = state.lc.B;
    var la = teamData(A.team).lineups.filter(function(l){ return l.id === A.id; })[0];
    var lb = teamData(B.team).lineups.filter(function(l){ return l.id === B.id; })[0];
    if (!la || !lb){ $('#lcPanel').innerHTML = '<div class="card">' + (seasonHasGames(state.season) ? 'Pick a lineup on each side to compare.' : 'No lineups yet. They appear once teams have played games.') + '</div>'; return; }

    var rows = [], wins = { a:0, b:0, even:0 };
    function add(r){ rows.push(r.html); if (r.win) wins[r.win]++; else if (!/neutral/.test(r.html)) wins.even++; }
    var headline = [
      lcRow('Minutes together', la.min, lb.min, { neutral:true, fmt:function(v){ return v.toFixed(1); } }),
      lcRow('Points for / 40', la.for_pts/la.min*40, lb.for_pts/lb.min*40, { higher:true }),
      lcRow('Points against / 40', la.against_pts/la.min*40, lb.against_pts/lb.min*40, { higher:false }),
      lcRow('Net / 40', la.net_per40, lb.net_per40, { higher:true, signed:true })
    ];
    headline.forEach(function(r){ rows.push(r.html); if (r.win) wins[r.win]++; });
    var strength = METRICS.map(function(m){
      return lcRow(m.label, m.get(la.per40), m.get(lb.per40), { higher:m.higher, fmt:function(v){ return v.toFixed(1)+(m.pct?'%':''); } });
    });
    strength.forEach(function(r){ if (r.win) wins[r.win]++; });
    var total = headline.length - 1 + strength.length;
    var evenN = total - wins.a - wins.b;

    var nameA = esc(teamData(A.team).name), nameB = esc(teamData(B.team).name);
    var sameTeam = A.team === B.team;
    var tagA = sameTeam ? 'Lineup A' : nameA, tagB = sameTeam ? 'Lineup B' : nameB;

    $('#lcPanel').innerHTML =
      '<div class="card lc-pick">' + lcPicker('A') + '<div class="lc-mid"><span class="lc-vs">vs</span><button class="btn" id="lcSwap" title="Swap A and B">⇆ Swap</button></div>' + lcPicker('B') + '</div>' +
      '<div class="lc-heads">' + lcHead('A', A.team, la) + lcHead('B', B.team, lb) + '</div>' +
      '<div class="card"><div class="card-title"><div class="card-title-copy"><h3>Head to head</h3>' +
        '<div class="hint">Bars are scaled within each row. The better side of each stat is highlighted. Everything is per 40 minutes so lineups with different minutes compare fairly.</div></div>' +
        '<div class="lc-score"><span class="a">'+tagA+' <b>'+wins.a+'</b></span><span class="e">even <b>'+evenN+'</b></span><span class="b">'+tagB+' <b>'+wins.b+'</b></span></div></div>' +
        ((la.min<20 || lb.min<20) ? '<div class="insight warn" style="margin-bottom:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg><div><b>Small sample:</b> a lineup with under 20 minutes together can swing a lot on a few possessions. Treat the gaps below as a hint, not a verdict.</div></div>' : '') +
        '<div class="lc-grid">' + headline.map(function(r){ return r.html; }).join('') +
        '<div class="modal-section-title lc-sec">Strengths &amp; weaknesses (per 40 minutes)</div>' + strength.map(function(r){ return r.html; }).join('') + '</div></div>' +
      '<div class="grid-2">' +
        '<div class="card"><div class="card-title"><div class="card-title-copy"><h3>Lineup A vs. opponents faced</h3><div class="hint">Net points per 40 against each opponent (3+ minutes on court).</div></div></div><div class="vsopp-list">'+vsOppListHtml(la)+'</div></div>' +
        '<div class="card"><div class="card-title"><div class="card-title-copy"><h3>Lineup B vs. opponents faced</h3><div class="hint">Net points per 40 against each opponent (3+ minutes on court).</div></div></div><div class="vsopp-list">'+vsOppListHtml(lb)+'</div></div>' +
      '</div>';

    $$('#lcPanel .lc-team').forEach(function(sel){
      sel.addEventListener('change', function(){
        var side = sel.getAttribute('data-side');
        state.lc[side] = { team:sel.value, id:topLineupId(sel.value) };
        renderLineupCompare();
      });
    });
    $$('#lcPanel .lc-lineup').forEach(function(sel){
      sel.addEventListener('change', function(){ state.lc[sel.getAttribute('data-side')].id = sel.value; renderLineupCompare(); });
    });
    $('#lcSwap').addEventListener('click', function(){ var t = state.lc.A; state.lc.A = state.lc.B; state.lc.B = t; renderLineupCompare(); });
  }

  /* ================= DRAFT ADDITIONS ================= */
  var DRAFT_GAMES = {};
  var _fCache = {};
  function confKeys(){ return DATA.meta.conference_members.filter(function(k){ return seasonTeams()[k] && !seasonTeams()[k].no_games; }); }
  function isConf(k){ return confKeys().indexOf(k) !== -1; }
  function factors(key){
    if (_fCache[key]) return _fCache[key];
    var p = teamData(key).team_avg_per40;
    function dv(a,b){ return b ? a/b : 0; }
    return (_fCache[key] = {
      off_efg:dv(p.fgm+0.5*p.tpm, p.fga),           def_efg:dv(p.opp_fgm+0.5*p.opp_tpm, p.opp_fga),
      off_tov:dv(p.tov, p.fga+0.44*p.fta+p.tov),    def_tov:dv(p.opp_tov, p.opp_fga+0.44*p.opp_fta+p.opp_tov),
      off_orb:dv(p.oreb, p.oreb+p.opp_dreb),        def_orb:dv(p.opp_oreb, p.opp_oreb+p.dreb),
      off_ftr:dv(p.fta, p.fga),                     def_ftr:dv(p.opp_fta, p.opp_fga),
      tpa_rate:dv(p.tpa, p.fga), opp_tpa_rate:dv(p.opp_tpa, p.opp_fga), ast_rate:dv(p.ast, p.fgm),
      stl:p.stl, blk:p.blk, forced_tov:p.opp_tov, own_tov:p.tov
    });
  }
  var FF = [
    { id:'efg', name:'Shooting (eFG%)',        help:'Field goal % with 3s counted extra',   off:'off_efg', def:'def_efg', offGood:'high', defGood:'low'  },
    { id:'tov', name:'Turnovers (TOV%)',       help:'Share of possessions ending in a turnover', off:'off_tov', def:'def_tov', offGood:'low',  defGood:'high' },
    { id:'orb', name:'Offensive rebounding',   help:'Share of available offensive boards',  off:'off_orb', def:'def_orb', offGood:'high', defGood:'low'  },
    { id:'ftr', name:'Free-throw rate',        help:'Free throw attempts per shot attempt', off:'off_ftr', def:'def_ftr', offGood:'high', defGood:'low'  }
  ];
  function pct1(v){ return (v*100).toFixed(1)+'%'; }
  function ord(n){ var s=['th','st','nd','rd'], v=n%100; return n+(s[(v-20)%10]||s[v]||s[0]); }
  function rankOf(key, value, getter, good){
    if (!teamHasGames(key)) return null;
    var better = 0, n = 0;
    confKeys().forEach(function(k){
      if (k === key) return;
      n++;
      var o = getter(k);
      if (good === 'high' ? o > value : o < value) better++;
    });
    return { rank: better+1, n: n + (isConf(key) ? 1 : 0) };
  }
  function fRank(key, field, good){ return rankOf(key, factors(key)[field], function(k){ return factors(k)[field]; }, good); }
  function kRank(key, fn, good){ return rankOf(key, fn(teamData(key).kpis), function(k){ return fn(teamData(k).kpis); }, good); }
  function rankChip(r){
    if (!r) return '<span class="rk rk-mid" title="Ranks appear once games have been played">\u2014</span>';
    var third = Math.ceil(r.n/3);
    var cls = r.rank <= third ? 'rk-good' : (r.rank > r.n-third ? 'rk-bad' : 'rk-mid');
    return '<span class="rk '+cls+'" title="Rank among the '+r.n+' Big West teams (1st is best)">'+ord(r.rank)+' of '+r.n+'</span>';
  }
  function styleChip(key, field){
    var r = rankOf(key, factors(key)[field], function(k){ return factors(k)[field]; }, 'high');
    if (!r) return '<span class="rk rk-mid">\u2014</span>';
    return '<span class="rk rk-neutral" title="Rank among the Big West teams (1st = highest)">'+ord(r.rank)+' highest</span>';
  }
  function netFmt(v){ return (v>=0?'+':'')+v.toFixed(1); }
  function netColor(v){ return v>=0 ? 'var(--good)' : 'var(--critical)'; }

  /* ---- Four Factors (Overview) ---- */
  function renderFourFactors(){
    var key = state.team, f = factors(key);
    $('#ffBody').innerHTML = FF.map(function(x){
      return '<tr><td><b>'+x.name+'</b><div class="sub-help">'+x.help+'</div></td>' +
        '<td class="num">'+pct1(f[x.off])+'</td><td>'+rankChip(fRank(key,x.off,x.offGood))+'</td>' +
        '<td class="num">'+pct1(f[x.def])+'</td><td>'+rankChip(fRank(key,x.def,x.defGood))+'</td></tr>';
    }).join('');
  }

  /* ---- Progression + splits (Overview) ---- */
  function recordTotal(rec){ var m = /(\d+)-(\d+)/.exec(rec||''); return m ? (+m[1])+(+m[2]) : 0; }
  function splitRow(label, gs){
    if (!gs.length) return '<tr><td>'+label+'</td><td class="num muted" colspan="4">none</td></tr>';
    var w=0, pf=0, pa=0;
    gs.forEach(function(g){ if (g.pf>g.pa) w++; pf+=g.pf; pa+=g.pa; });
    var n = gs.length, net = (pf-pa)/n;
    return '<tr><td>'+label+' <span class="muted">('+n+')</span></td><td class="num">'+w+'-'+(n-w)+'</td><td class="num">'+(pf/n).toFixed(1)+'</td>' +
      '<td class="num">'+(pa/n).toFixed(1)+'</td><td class="num" style="color:'+netColor(net)+'">'+netFmt(net)+'</td></tr>';
  }
  function renderProgression(){
    var key = state.team, gs = !teamHasGames(key) ? [] : (state.season === '2026-27' ? (teamData(key).games || []) : (DRAFT_GAMES[key] || []));
    var total = recordTotal(teamData(key).kpis.record);
    if (!gs.length){
      $('#progChart').innerHTML = '<div class="muted" style="padding:30px 0;text-align:center">' + (teamHasGames(key) ? 'No game list is available for this team yet.' : 'No games played yet.') + '</div>';
      $('#progInsight').style.display = 'none'; $('#splitsBody').innerHTML = ''; $('#progNote').textContent = '';
      return;
    }
    $('#progInsight').style.display = '';
    var m = gs.map(function(g){ return g.pf-g.pa; });
    var roll = m.map(function(_,i){ var s = m.slice(Math.max(0,i-4), i+1); return s.reduce(function(a,b){ return a+b; },0)/s.length; });
    var exById = {};
    if (state.season === '2026-27') ((teamData(key).data_quality || {}).excluded || []).forEach(function(e){ exById[e.game_id] = e; });
    var exOf = function(g){ return g.id ? exById[g.id] : null; };
    var hasEx = gs.some(exOf);
    var W=720, H=250, pl=34, pr=8, pt=hasEx ? 30 : 12, pb=24;
    var maxAbs = Math.ceil((Math.max.apply(null, m.map(Math.abs).concat(roll.map(Math.abs))) + 1) / 10) * 10;
    var n = gs.length, bw = (W-pl-pr)/n, y0 = pt + (H-pt-pb)/2, scale = (H-pt-pb)/2/maxAbs;
    var bars = gs.map(function(g,i){
      var v = m[i], h = Math.abs(v)*scale, x = pl + i*bw + bw*0.18;
      var y = v>=0 ? y0-h : y0;
      var star = exOf(g) ? '<text x="'+(pl+i*bw+bw/2).toFixed(1)+'" y="26" text-anchor="middle" font-size="24" font-weight="700" fill="var(--chart-axis)">*</text>' : '';
      return star + '<rect class="gbar" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+(bw*0.64).toFixed(1)+'" height="'+Math.max(h,1).toFixed(1)+'" rx="2" '+
        'fill="'+(v>=0?'var(--good)':'var(--critical)')+'" opacity=".78" data-i="'+i+'"></rect>';
    }).join('');
    var line = roll.map(function(v,i){ return (i?'L':'M')+(pl+i*bw+bw/2).toFixed(1)+','+(y0-v*scale).toFixed(1); }).join(' ');
    var grid = [-1,-0.5,0,0.5,1].map(function(t){
      var y = y0 - t*maxAbs*scale;
      return '<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="var(--chart-grid)" '+(t===0?'stroke-width="1.5"':'stroke-dasharray="2 4"')+'/>' +
             '<text x="'+(pl-6)+'" y="'+(y+3).toFixed(1)+'" text-anchor="end" font-size="9.5" fill="var(--chart-axis)" font-family="var(--font-mono)">'+Math.round(t*maxAbs)+'</text>';
    }).join('');
    var ticks = '';
    gs.forEach(function(g,i){
      var mo = g.date.slice(5,7), prev = i? gs[i-1].date.slice(5,7) : '';
      if (mo !== prev) ticks += '<text x="'+(pl+i*bw).toFixed(1)+'" y="'+(H-6)+'" font-size="9.5" fill="var(--chart-axis)">'+['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+mo]+'</text>';
    });
    $('#progChart').innerHTML = '<svg viewBox="0 0 '+W+' '+H+'" class="progsvg" role="img" aria-label="Game-by-game margin">'+grid+bars+
      '<path d="'+line+'" fill="none" stroke="var(--series-a)" stroke-width="2.2" stroke-linejoin="round"/>'+
      '<circle cx="'+(pl+(n-1)*bw+bw/2).toFixed(1)+'" cy="'+(y0-roll[n-1]*scale).toFixed(1)+'" r="4" fill="var(--series-a)" stroke="white" stroke-width="2"/>'+ticks+'</svg>';
    $$('.gbar', $('#progChart')).forEach(function(b){
      b.addEventListener('mousemove', function(e){
        var g = gs[+b.getAttribute('data-i')];
        showTip(e.clientX, e.clientY, '<b>'+(g.pf>g.pa?'W':'L')+' '+g.pf+'–'+g.pa+'</b> '+(g.loc==='H'?'vs':g.loc==='A'?'at':'vs (neutral)')+' '+esc(g.opp)+' · '+g.date+
          (exOf(g) ? '<br>* Left out of lineup stats: '+esc(plainExclusion(exOf(g)))+'.' : ''));
      });
      b.addEventListener('mouseleave', hideTip);
    });

    var seasonAvg = m.reduce(function(a,b){ return a+b; },0)/n;
    var last5 = m.slice(-5), l5 = last5.reduce(function(a,b){ return a+b; },0)/last5.length;
    var diff = l5-seasonAvg;
    if (n < 6){
      $('#progInsight').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
        '<div><b>Read:</b> only '+n+' game'+(n===1?'':'s')+' so far, which is too few to say whether the team is trending up or down.</div>';
    } else
    $('#progInsight').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
      '<div><b>Read:</b> last 5 games average a '+netFmt(l5)+' margin versus '+netFmt(seasonAvg)+' for the season, so the team is '+
      (Math.abs(diff)<1.5?'holding steady':(diff>0?'trending up':'trending down'))+' ('+netFmt(diff)+' vs. season).</div>';

    var pick = function(fn){ return gs.filter(fn); };
    $('#splitsBody').innerHTML =
      splitRow('Overall', gs) + splitRow('Home', pick(function(g){ return g.loc==='H'; })) +
      splitRow('Away', pick(function(g){ return g.loc==='A'; })) + splitRow('Neutral', pick(function(g){ return g.loc==='N'; })) +
      splitRow('Conference', pick(function(g){ return g.conf; })) + splitRow('Non-conference', pick(function(g){ return !g.conf; })) +
      splitRow('Last 5', gs.slice(-5)) + splitRow('Last 10', gs.slice(-10)) +
      splitRow('Decided by 5 or less', pick(function(g){ return Math.abs(g.pf-g.pa)<=5; }));
    var notes = gs.filter(exOf).map(function(g){
      return '* '+(g.loc==='H'?'vs':g.loc==='A'?'at':'vs')+' '+esc(g.opp)+' ('+fmtShortDate(g.date)+'): left out of lineup stats because '+esc(plainExclusion(exOf(g)))+
        '. The result still counts in the record and the splits above.';
    });
    if (gs.length < total) notes.unshift('This team’s schedule is only partly in the scraped data ('+gs.length+' of '+total+' games), so these numbers cover those games only.');
    $('#progNote').innerHTML = notes.join('<br>');
  }
  function fmtShortDate(d){
    return ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+d.slice(5,7)]+' '+(+d.slice(8,10));
  }
  // Plain-English version of a data_quality.excluded reason from the build scripts.
  function plainExclusion(e){
    var r = String(e.reason || '');
    if (/differ from the box score/.test(r)) return 'its play-by-play shot counts don’t match the box score';
    if (/^no play-by-play/.test(r)) return 'ESPN has no play-by-play for it';
    if (/no scores in play-by-play/.test(r)) return 'its play-by-play has no scores';
    if (/final score does not match/.test(r)) return 'its play-by-play final score doesn’t match the official score';
    if (/unmatched names/.test(r)) return 'some play-by-play names couldn’t be matched to the box score';
    if (/starters/.test(r)) return 'the starting five couldn’t be identified';
    return r || 'its play-by-play didn’t check out against the box score';
  }

  /* ---- Matchup / scouting view ---- */
  function teamOptions(selected){
    var g = teamGroups();
    function opt(k){ return '<option value="'+k+'"'+(k===selected?' selected':'')+'>'+teamLabel(k)+'</option>'; }
    return '<optgroup label="Big West 2026–27">'+g.conf.map(opt).join('')+'</optgroup>' +
      (g.opp.length ? '<optgroup label="Non-conference opponents">'+g.opp.map(opt).join('')+'</optgroup>' : '');
  }
  function headBlock(key, cls){
    var t = teamData(key), k = t.kpis, net = k.ppg-k.oppg;
    return '<div class="mm-team '+cls+'"><div class="mm-name">'+esc(teamLabel(key))+'</div>' +
      '<div class="mm-rec num">'+esc(k.record)+'</div>' +
      '<div class="mm-stats">' +
        '<div><span class="eyebrow">PPG</span><b class="num">'+k.ppg.toFixed(1)+'</b>'+rankChip(kRank(key,function(x){return x.ppg;},'high'))+'</div>' +
        '<div><span class="eyebrow">Opp PPG</span><b class="num">'+k.oppg.toFixed(1)+'</b>'+rankChip(kRank(key,function(x){return x.oppg;},'low'))+'</div>' +
        '<div><span class="eyebrow">Net</span><b class="num" style="color:'+netColor(net)+'">'+netFmt(net)+'</b>'+rankChip(kRank(key,function(x){return x.ppg-x.oppg;},'high'))+'</div>' +
      '</div></div>';
  }
  function renderMatchup(){
    var A = state.mmA, B = state.mmB;
    $('#mmA').innerHTML = teamOptions(A); $('#mmB').innerHTML = teamOptions(B);
    $('#mmA').value = A; $('#mmB').value = B;
    $('#mmHead').innerHTML = headBlock(A,'us') + '<div class="mm-vs">vs</div>' + headBlock(B,'them');
    var nameA = teamData(A).name, nameB = teamData(B).name;

    var rows = [], edges = [];
    function addRow(att, def, x){
      var ra = fRank(att, x.off, x.offGood), rd = fRank(def, x.def, x.defGood);
      var gap = (ra && rd) ? rd.rank - ra.rank : 0;   // positive: attack beats defense
      var edge = gap > 0 ? att : (gap < 0 ? def : null);
      var rec = { att:att, def:def, x:x, ra:ra, rd:rd, gap:Math.abs(gap), edge:edge };
      rows.push(rec); if (edge) edges.push(rec);
    }
    FF.forEach(function(x){ addRow(A,B,x); });
    FF.forEach(function(x){ addRow(B,A,x); });
    $('#mmEdges').innerHTML = rows.map(function(r){
      var ea = r.edge===A, eb = r.edge===B;
      var pill = r.edge ? '<span class="edge-pill '+(ea?'edge-us':'edge-them')+'">'+esc(teamData(r.edge).name)+' <b>+'+r.gap+'</b></span>' : '<span class="edge-pill">Even</span>';
      return '<tr><td><b>'+esc(teamData(r.att).name)+' offense</b> vs '+esc(teamData(r.def).name)+' defense<div class="sub-help">'+r.x.name+'</div></td>' +
        '<td class="num">'+pct1(factors(r.att)[r.x.off])+'</td><td>'+rankChip(r.ra)+'</td>' +
        '<td class="num">'+pct1(factors(r.def)[r.x.def])+'</td><td>'+rankChip(r.rd)+'</td><td>'+pill+'</td></tr>';
    }).join('');
    function best(side){
      var c = edges.filter(function(e){ return e.edge===side; }).sort(function(a,b){ return b.gap-a.gap; })[0];
      if (!c) return 'none';
      var what = c.att===side ? (teamData(side).name+' offense ('+ord(c.ra.rank)+') vs. '+teamData(c.def).name+' defense ('+ord(c.rd.rank)+')')
                              : (teamData(side).name+' defense ('+ord(c.rd.rank)+') vs. '+teamData(c.att).name+' offense ('+ord(c.ra.rank)+')');
      return '<b>'+c.x.name+'</b> — '+what;
    }
    $('#mmSummary').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>' +
      '<div><b>'+esc(nameA)+'’s biggest edge:</b> '+best(A)+'.<br><b>'+esc(nameB)+'’s biggest edge:</b> '+best(B)+'.</div>';

    /* who they run through */
    var tB = teamData(B);
    var ps = tB.roster_players.slice().sort(function(a,b){
      var ua = a.adv && a.adv.usg!=null ? a.adv.usg : -1, ub = b.adv && b.adv.usg!=null ? b.adv.usg : -1;
      return (ub-ua) || (b.ppg-a.ppg);
    }).slice(0,4);
    $('#mmKeyTitle').textContent = 'Who ' + tB.name + ' runs through';
    $('#mmKeyBody').innerHTML = ps.map(function(p){
      var a = p.adv || {};
      return '<tr><td><b>'+esc(p.name)+'</b> <span class="muted">#'+esc(p.jersey)+(a.pos?' · '+esc(a.pos):'')+'</span></td>' +
        '<td class="num">'+p.ppg.toFixed(1)+'</td><td class="num">'+(a.usg!=null?(a.usg*100).toFixed(1):'—')+'</td>' +
        '<td class="num">'+(a.ts!=null?(a.ts*100).toFixed(1):'—')+'</td>' +
        '<td class="num">'+(a.bpm!=null?(a.bpm>=0?'+':'')+a.bpm.toFixed(1):'—')+'</td></tr>';
    }).join('');
    var top2 = ps.slice().sort(function(a,b){ return b.ppg-a.ppg; }).slice(0,2).reduce(function(s,p){ return s+p.ppg; },0);
    $('#mmKeyNote').textContent = tB.kpis.ppg ? 'Their top two scorers account for ' + Math.round(top2/tB.kpis.ppg*100) + '% of the team’s points per game.' : 'No scoring data yet.';

    /* best / worst lineups */
    var bw = bestWorstLineups(B);
    function lu(l, tone, title){
      if (!l) return '<div class="muted">Not enough lineup minutes.</div>';
      return '<div class="lu-callout '+tone+'"><div class="eyebrow">'+title+'</div><div class="lu-players">'+esc(l.players.join(' · '))+'</div>' +
        '<div class="num lu-net" style="color:'+netColor(l.net_per40)+'">'+netFmt(l.net_per40)+' <small>net / 40 min</small></div>' +
        '<div class="muted">'+l.min.toFixed(0)+' minutes together</div></div>';
    }
    $('#mmLineups').innerHTML = lu(bw.best,'good','Best unit') + lu(bw.worst,'bad','Weakest unit');
    renderMatchupShots();

    /* style */
    var STYLE = [
      { n:'3-point attempt rate', f:'tpa_rate', fmt:pct1, h:'Share of shots that are threes' },
      { n:'Free-throw rate', f:'off_ftr', fmt:pct1, h:'Gets to the line' },
      { n:'Assists per made shot', f:'ast_rate', fmt:pct1, h:'Ball movement' },
      { n:'Turnovers forced / 40', f:'forced_tov', fmt:function(v){ return v.toFixed(1); }, h:'Pressure defense' },
      { n:'Steals / 40', f:'stl', fmt:function(v){ return v.toFixed(1); }, h:'' },
      { n:'Blocks / 40', f:'blk', fmt:function(v){ return v.toFixed(1); }, h:'' }
    ];
    var fb = factors(B);
    $('#mmStyle').innerHTML = '<table class="style"><tbody>' + STYLE.map(function(s){
      return '<tr><td>'+s.n+(s.h?'<div class="sub-help">'+s.h+'</div>':'')+'</td><td class="num"><b>'+s.fmt(fb[s.f])+'</b></td><td>'+styleChip(B,s.f)+'</td></tr>';
    }).join('') + '</tbody></table>';

    /* quarters */
    var q = tB.team_quarters.season, mg = q.us.map(function(v,i){ return v-q.opp[i]; });
    var mx = Math.max.apply(null, mg.map(Math.abs)) || 1;
    var bestQ = mg.indexOf(Math.max.apply(null,mg)), worstQ = mg.indexOf(Math.min.apply(null,mg));
    $('#mmQuarters').innerHTML = mg.map(function(v,i){
      var w = Math.round(Math.abs(v)/mx*50);
      return '<div class="qrow"><span class="qn">Q'+(i+1)+'</span><div class="qtrack"><i style="'+(v>=0?'left:50%':'right:50%')+';width:'+w+'%;background:'+(v>=0?'var(--good)':'var(--critical)')+'"></i></div>' +
        '<span class="num" style="color:'+netColor(v)+'">'+netFmt(v)+'</span></div>';
    }).join('') + '<div class="insight" style="margin-top:12px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg><div><b>Read:</b> '+
      esc(tB.name)+' is strongest in Q'+(bestQ+1)+' ('+netFmt(mg[bestQ])+') and weakest in Q'+(worstQ+1)+' ('+netFmt(mg[worstQ])+').</div></div>';
  }

  /* ================= SHOT CHARTS ================= */
  /* Shot locations come from ESPN's play-by-play (built by build_shot_data.py).
     Coordinates are whole feet: x 0-50 across the court, y up the floor with the
     rim near (25, 1). On the chart the basket is at the top and x=0 is on the left. */
  var SHOTS = {};            // season -> prepared data, 'loading' or 'missing'
  var SH_RIM_Y = 1, SH_BASE = 4.25;   // ESPN y of the rim; ESPN y + SH_BASE = feet from the baseline
  var SH_BREAK = 9.83;       // feet from the baseline where the 3-point arc meets the corner lines
  var SH_MIN_ZONE = 5;       // zones with fewer attempts are drawn gray
  var SH_LOW_FILL = 'color-mix(in srgb, var(--ink-faint) 16%, var(--surface))';
  var ZONES = [
    { k:'rim', l:'At the rim',        g:'rim'   },
    { k:'pnt', l:'Paint (non-rim)',   g:'paint' },
    { k:'mdl', l:'Mid-range left',    g:'mid'   },
    { k:'mdc', l:'Mid-range middle',  g:'mid'   },
    { k:'mdr', l:'Mid-range right',   g:'mid'   },
    { k:'c3l', l:'Corner 3 left',     g:'three' },
    { k:'w3l', l:'Wing 3 left',       g:'three' },
    { k:'t3',  l:'Top of the key 3',  g:'three' },
    { k:'w3r', l:'Wing 3 right',      g:'three' },
    { k:'c3r', l:'Corner 3 right',    g:'three' }
  ];
  var ZONE_BY_KEY = {}; ZONES.forEach(function(z){ ZONE_BY_KEY[z.k] = z; });
  var SH_GROUPS = [
    { g:'rim', l:'At the rim' }, { g:'paint', l:'Paint' }, { g:'mid', l:'Mid-range' }, { g:'three', l:'3PT' }
  ];

  function shotZone(x, y, pts){
    var yb = y + SH_BASE, d = Math.sqrt((x-25)*(x-25) + (yb-5.25)*(yb-5.25));
    if (pts === 3){
      if (yb < SH_BREAK) return x < 25 ? 'c3l' : 'c3r';
      return x < 19 ? 'w3l' : (x > 31 ? 'w3r' : 't3');
    }
    if (d <= 4) return 'rim';
    if (x >= 19 && x <= 31 && yb <= 19) return 'pnt';
    return x < 19 ? 'mdl' : (x > 31 ? 'mdr' : 'mdc');
  }

  function normName(n){
    return String(n||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase()
      .replace(/-/g,' ').replace(/[^a-z ]/g,'').split(/\s+/).filter(function(w){ return w && ['jr','sr','ii','iii'].indexOf(w) === -1; }).join(' ');
  }

  function prepareShots(d){
    d.gamesByTeam = {};
    d.games.forEach(function(g, i){
      (d.gamesByTeam[g.home] = d.gamesByTeam[g.home] || []).push(i);
      (d.gamesByTeam[g.away] = d.gamesByTeam[g.away] || []).push(i);
    });
    Object.keys(d.gamesByTeam).forEach(function(t){
      d.gamesByTeam[t].sort(function(a,b){ return d.games[a].date < d.games[b].date ? -1 : 1; });
    });
    d.shots.forEach(function(s){ s[11] = shotZone(s[3], s[4], s[6]); });
    var confIds = {};
    DATA.meta.conference_members.forEach(function(k){ if (d.espn_ids[k]) confIds[d.espn_ids[k]] = true; });
    d.bw = zoneStats(d.shots.filter(function(s){ return confIds[s[1]]; }));
    return d;
  }

  var _shWaiting = {};       // season -> callbacks to run once its file has loaded
  function loadShots(season, done){
    if (SHOTS[season] && SHOTS[season] !== 'loading'){ done(); return; }
    (_shWaiting[season] = _shWaiting[season] || []).push(done);
    if (SHOTS[season] === 'loading') return;
    SHOTS[season] = 'loading';
    fetch('data/shots_'+season+'.json').then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(d){ SHOTS[season] = prepareShots(d); })
      .catch(function(err){ console.error('shot data', err); SHOTS[season] = 'missing'; })
      .then(function(){
        var cbs = _shWaiting[season] || []; _shWaiting[season] = [];
        if (state.season === season) cbs.forEach(function(cb){ cb(); });
      });
  }
  function shotData(){ var d = SHOTS[state.season]; return (d && typeof d === 'object') ? d : null; }
  function espnId(key){ var d = shotData(); return d ? d.espn_ids[key] || null : null; }

  /* ---- stats ---- */
  function zoneStats(list){
    var st = { a:0, m:0, tpa:0, tpm:0, pts:0, astd:0, z:{}, g:{}, games:{} };
    ZONES.forEach(function(z){ st.z[z.k] = { a:0, m:0 }; });
    SH_GROUPS.forEach(function(g){ st.g[g.g] = { a:0, m:0 }; });
    list.forEach(function(s){
      var made = s[5] === 1, zk = s[11];
      st.a++; st.games[s[0]] = true;
      st.z[zk].a++; st.g[ZONE_BY_KEY[zk].g].a++;
      if (s[6] === 3) st.tpa++;
      if (made){
        st.m++; st.pts += s[6]; st.z[zk].m++; st.g[ZONE_BY_KEY[zk].g].m++;
        if (s[6] === 3) st.tpm++;
        if (s[10]) st.astd++;
      }
    });
    st.nGames = Object.keys(st.games).length;
    return st;
  }
  function ratio(m, a){ return a ? m/a : null; }
  function efgOf(st){ return st.a ? (st.m + 0.5*st.tpm)/st.a : null; }
  function fmtPctOrDash(v){ return v == null ? '—' : (v*100).toFixed(1)+'%'; }

  /* ---- which games and shots ---- */
  function scopedGames(teamId, single){
    var d = shotData(), all = (d.gamesByTeam[teamId] || []).slice();
    if (single) return all.filter(function(gi){ return d.games[gi].id === single; });
    var sc = state.sh.scope;
    if (sc === 'conf') return all.filter(function(gi){ return d.games[gi].conf; });
    if (sc === 'nonconf') return all.filter(function(gi){ return !d.games[gi].conf; });
    if (sc === 'last10') return all.slice(-10);
    if (sc === 'last5') return all.slice(-5);
    return all;
  }
  function setOf(arr){ var o = {}; arr.forEach(function(v){ o[v] = true; }); return o; }
  function teamShots(teamId, games, side, pid){
    var d = shotData(), gs = setOf(games);
    return d.shots.filter(function(s){
      if (!gs[s[0]]) return false;
      if (side === 'def') return s[1] !== teamId;
      return s[1] === teamId && (!pid || s[2] === pid);
    });
  }
  function teamPlayers(teamId, games){
    var d = shotData(), gs = games ? setOf(games) : null, by = {};
    d.shots.forEach(function(s){
      if (s[1] !== teamId || !s[2] || (gs && !gs[s[0]])) return;
      (by[s[2]] = by[s[2]] || []).push(s);
    });
    return Object.keys(by).map(function(pid){
      var p = d.players[pid] || ['Unknown player', '', teamId];
      return { pid:pid, name:p[0], jersey:p[1], shots:by[pid], st:zoneStats(by[pid]) };
    }).sort(function(a,b){ return b.st.a - a.st.a; });
  }
  function oppName(teamId){ var d = shotData(), t = d.teams[teamId]; return t ? t.name : 'Opponent'; }
  function gameLabel(gi, teamId){
    var d = shotData(), g = d.games[gi], home = g.home === teamId;
    var us = home ? g.hs : g.as, them = home ? g.as : g.hs;
    var where = g.neutral ? 'vs' : (home ? 'vs' : '@');
    var dt = new Date(g.date + 'T12:00:00');
    return dt.toLocaleDateString('en-US', { month:'short', day:'numeric' }) + ' · ' + where + ' ' + oppName(home ? g.away : g.home) +
      ' (' + (us > them ? 'W' : 'L') + ' ' + us + '-' + them + ')';
  }

  /* ---- the court ---- */
  var _shUid = 0;
  /* The half court, drawn to scale from NCAA measurements (10 px per foot, basket end at the top).
     Every line and zone below is generated from these numbers so they cannot disagree:
       court 50 ft wide x 47 ft (half of 94); basket centre 5.25 ft from the baseline;
       lane 12 ft wide; free-throw line 19 ft from the baseline (15 ft from the backboard face,
       which is 4 ft in); free-throw circle and centre circle 6 ft radius; backboard 6 ft wide;
       rim 18 in across; 3-point arc 22 ft 1.75 in from the basket centre, with straight corner
       lines 3 ft 4 in (21 ft 8 in from the centre) in from each sideline.
     The arc meets the corner lines 9.83 ft from the baseline: 5.25 + sqrt(22.146^2 - 21.667^2). */
  var CT = { px:10, w:50, h:47, rimY:5.25, lane:12, ft:19, circle:6, bbY:4, bbW:6, rimR:0.75,
             arc:22.146, corner:21.667, rimZone:4 };
  CT.W = CT.w*CT.px; CT.H = CT.h*CT.px;
  CT.cx = CT.W/2; CT.rimPy = CT.rimY*CT.px;
  CT.laneL = CT.cx - CT.lane/2*CT.px; CT.laneR = CT.cx + CT.lane/2*CT.px; CT.ftPy = CT.ft*CT.px;
  CT.arcPr = CT.arc*CT.px;
  CT.cornerL = CT.cx - CT.corner*CT.px; CT.cornerR = CT.cx + CT.corner*CT.px;
  CT.breakPy = (CT.rimY + Math.sqrt(CT.arc*CT.arc - CT.corner*CT.corner))*CT.px;
  function f1(v){ return +v.toFixed(2); }
  // the 3-point line, left corner line down, around the arc through its top, up the right corner line
  var SH_ARC = 'M'+f1(CT.cornerL)+',0 L'+f1(CT.cornerL)+','+f1(CT.breakPy)+' A'+f1(CT.arcPr)+','+f1(CT.arcPr)+' 0 0 0 '+f1(CT.cornerR)+','+f1(CT.breakPy)+' L'+f1(CT.cornerR)+',0';
  var SH_INSIDE = SH_ARC + ' Z';     // the area inside the 3-point line, for clipping zones
  function zoneColor(st, base){
    if (st.a < SH_MIN_ZONE || !base || !base.a) return SH_LOW_FILL;
    var diff = (st.m/st.a - base.m/base.a) * 100;
    var t = Math.max(-1, Math.min(1, diff/12));
    var mix = Math.round(12 + Math.abs(t)*58);
    return 'color-mix(in srgb, var(' + (t >= 0 ? '--good' : '--critical') + ') ' + mix + '%, var(--surface))';
  }
  function courtLines(){
    var ln = 'fill="none" stroke="var(--chart-axis)" stroke-width="2"';
    var c = CT, r6 = c.circle*c.px, bb = c.bbY*c.px, hw = c.bbW/2*c.px;
    return '<g class="sh-lines">' +
      '<rect x="1" y="1" width="'+(c.W-2)+'" height="'+(c.H-2)+'" '+ln+'/>' +                                  // baseline, sidelines, half-court line
      '<rect x="'+c.laneL+'" y="0" width="'+(c.laneR-c.laneL)+'" height="'+c.ftPy+'" '+ln+'/>' +              // lane
      '<path d="M'+c.laneL+','+c.ftPy+' A'+r6+','+r6+' 0 0 0 '+c.laneR+','+c.ftPy+'" '+ln+'/>' +              // free-throw circle, outer half
      '<path d="M'+c.laneL+','+c.ftPy+' A'+r6+','+r6+' 0 0 1 '+c.laneR+','+c.ftPy+'" '+ln+' stroke-dasharray="6 6"/>' + // inner half (dashed)
      '<path d="'+SH_ARC+'" '+ln+'/>' +                                                                      // 3-point line
      '<path d="M'+f1(c.cx-c.rimZone*c.px)+','+c.rimPy+' A'+c.rimZone*c.px+','+c.rimZone*c.px+' 0 0 0 '+f1(c.cx+c.rimZone*c.px)+','+c.rimPy+'" fill="none" stroke="var(--chart-axis)" stroke-width="1.4" stroke-dasharray="3 4" opacity=".75"/>' + // 4 ft rim zone
      '<line x1="'+(c.cx-hw)+'" y1="'+bb+'" x2="'+(c.cx+hw)+'" y2="'+bb+'" stroke="var(--chart-axis)" stroke-width="3"/>' + // backboard
      '<line x1="'+c.cx+'" y1="'+bb+'" x2="'+c.cx+'" y2="'+(c.rimPy-c.rimR*c.px)+'" stroke="var(--chart-axis)" stroke-width="2"/>' +
      '<circle cx="'+c.cx+'" cy="'+c.rimPy+'" r="'+c.rimR*c.px+'" '+ln+'/>' +                                  // rim
      '<path d="M'+(c.cx-r6)+','+c.H+' A'+r6+','+r6+' 0 0 1 '+(c.cx+r6)+','+c.H+'" '+ln+'/>' +                // centre circle (half)
    '</g>';
  }
  var ZONE_SHAPES = {
    mdl: '<rect x="0" y="0" width="'+CT.laneL+'" height="'+CT.H+'" clip-path="url(#UID-in)"/>',
    mdr: '<rect x="'+CT.laneR+'" y="0" width="'+(CT.W-CT.laneR)+'" height="'+CT.H+'" clip-path="url(#UID-in)"/>',
    mdc: '<rect x="'+CT.laneL+'" y="'+CT.ftPy+'" width="'+(CT.laneR-CT.laneL)+'" height="'+(CT.H-CT.ftPy)+'" clip-path="url(#UID-in)"/>',
    pnt: '<rect x="'+CT.laneL+'" y="0" width="'+(CT.laneR-CT.laneL)+'" height="'+CT.ftPy+'"/>',
    rim: '<circle cx="'+CT.cx+'" cy="'+CT.rimPy+'" r="'+CT.rimZone*CT.px+'"/>',
    c3l: '<rect x="0" y="0" width="'+f1(CT.cornerL)+'" height="'+f1(CT.breakPy)+'"/>',
    c3r: '<rect x="'+f1(CT.cornerR)+'" y="0" width="'+f1(CT.W-CT.cornerR)+'" height="'+f1(CT.breakPy)+'"/>',
    w3l: '<rect x="0" y="'+f1(CT.breakPy)+'" width="'+CT.laneL+'" height="'+f1(CT.H-CT.breakPy)+'" clip-path="url(#UID-out)"/>',
    w3r: '<rect x="'+CT.laneR+'" y="'+f1(CT.breakPy)+'" width="'+(CT.W-CT.laneR)+'" height="'+f1(CT.H-CT.breakPy)+'" clip-path="url(#UID-out)"/>',
    t3:  '<rect x="'+CT.laneL+'" y="0" width="'+(CT.laneR-CT.laneL)+'" height="'+CT.H+'" clip-path="url(#UID-out)"/>'
  };
  // the rim zone sits inside the lane, so it is drawn last or the lane would paint over it
  var ZONE_DRAW_ORDER = ['pnt','mdl','mdc','mdr','c3l','c3r','w3l','t3','w3r','rim'];
  var ZONE_LABEL_AT = { rim:[250,72], pnt:[250,162], mdl:[110,150], mdr:[390,150], mdc:[250,232],
    c3l:[16.6,52], c3r:[483.4,52], w3l:[82,330], t3:[250,350], w3r:[418,330] };

  function courtSvg(list, opts){
    opts = opts || {};
    var uid = 'sh' + (++_shUid), st = zoneStats(list), base = shotData().bw;
    var defs = '<defs><clipPath id="'+uid+'-in"><path d="'+SH_INSIDE+'"/></clipPath>' +
      '<clipPath id="'+uid+'-out"><path clip-rule="evenodd" d="M0,0H'+CT.W+'V'+CT.H+'H0Z '+SH_INSIDE+'"/></clipPath></defs>';
    var body = '';
    if (opts.style === 'dots'){
      body += '<g opacity=".55">' + ZONE_DRAW_ORDER.map(function(k){ return ZONE_BY_KEY[k]; }).map(function(z){
        return ZONE_SHAPES[z.k].replace(/UID/g, uid).replace(/\/>$/, ' fill="var(--surface-2)" stroke="var(--chart-grid)" stroke-width="1"/>');
      }).join('') + '</g>';
      var d = shotData(), dots = '', offCourt = 0;
      list.forEach(function(s, i){
        var yb = s[4] + SH_BASE;
        if (yb > 46.5){ offCourt++; return; }
        var h = ((i * 2654435761) >>> 0);
        var jx = ((h % 61) / 61 - 0.5) * 6, jy = (((h >>> 8) % 61) / 61 - 0.5) * 6;
        var cx = (s[3]*10 + jx).toFixed(1), cy = (yb*10 + jy).toFixed(1);
        var p = d.players[s[2]], g = d.games[s[0]];
        var tipTxt = esc(p ? p[0] : 'Unknown') + ' · ' + (s[5] ? 'made' : 'missed') + ' ' + (s[6] === 3 ? '3' : '2') + ' · ' +
          Math.round(Math.sqrt((s[3]-25)*(s[3]-25) + (s[4]-SH_RIM_Y)*(s[4]-SH_RIM_Y))) + ' ft · ' + g.date;
        dots += s[5]
          ? '<circle class="sh-dot" cx="'+cx+'" cy="'+cy+'" r="5.2" fill="var(--good)" fill-opacity=".75" stroke="var(--surface)" stroke-width=".8" data-tip="'+tipTxt+'"/>'
          : '<path class="sh-dot" d="M'+(cx-4)+','+(cy-4)+'l8,8m0,-8l-8,8" stroke="var(--critical)" stroke-width="2" stroke-opacity=".7" data-tip="'+tipTxt+'"/>';
      });
      body += courtLines() + dots;
      if (offCourt) body += '<text x="490" y="460" text-anchor="end" font-size="13" fill="var(--ink-faint)">+'+offCourt+' from beyond half court</text>';
    } else {
      body += ZONE_DRAW_ORDER.map(function(k){ return ZONE_BY_KEY[k]; }).map(function(z){
        var zs = st.z[z.k], b = base.z[z.k];
        var tipTxt = '<b>'+z.l+'</b><br>'+zs.m+'/'+zs.a+' ('+fmtPctOrDash(ratio(zs.m, zs.a))+')' +
          ' · Big West '+fmtPctOrDash(ratio(b.m, b.a))+'<br>'+(st.a ? Math.round(zs.a/st.a*100) : 0)+'% of shots';
        return ZONE_SHAPES[z.k].replace(/UID/g, uid).replace(/\/>$/, ' class="sh-zone" fill="'+zoneColor(zs, b)+'" stroke="var(--surface)" stroke-width="2" data-tip="'+tipTxt+'"/>');
      }).join('') + courtLines();
      body += ZONES.map(function(z){
        var zs = st.z[z.k], at = ZONE_LABEL_AT[z.k], corner = z.k.charAt(0) === 'c';
        if (!zs.a) return '';
        var big = corner ? 13 : 19, small = corner ? 10.5 : 12.5;
        return '<g class="sh-zlabel" pointer-events="none">' +
          '<text x="'+at[0]+'" y="'+at[1]+'" text-anchor="middle" font-size="'+big+'" font-weight="800" fill="var(--ink)">'+Math.round(zs.m/zs.a*100)+'%</text>' +
          '<text x="'+at[0]+'" y="'+(at[1]+small+3)+'" text-anchor="middle" font-size="'+small+'" font-weight="600" fill="var(--ink-muted)">'+zs.m+'/'+zs.a+'</text></g>';
      }).join('');
    }
    return '<svg class="sh-court" viewBox="0 0 '+CT.W+' '+CT.H+'" role="img" aria-label="'+esc(opts.label || 'Shot chart')+'">' +
      '<rect width="'+CT.W+'" height="'+CT.H+'" fill="var(--surface-2)"/>' + defs + body + '</svg>';
  }
  function courtLegend(style){
    if (style === 'dots') return '<div class="legend sh-legend"><div class="legend-item"><svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="var(--good)"/></svg>Made</div>' +
      '<div class="legend-item"><svg width="12" height="12"><path d="M2,2l8,8m0,-8l-8,8" stroke="var(--critical)" stroke-width="2"/></svg>Missed</div>' +
      '<div class="legend-item muted">Hover a shot for details</div></div>';
    return '<div class="legend sh-legend"><div class="legend-item"><span class="sh-ramp"></span>Colder · Big West average · Hotter</div>' +
      '<div class="legend-item"><span class="swatch" style="background:'+SH_LOW_FILL+'"></span>Under '+SH_MIN_ZONE+' attempts</div></div>';
  }
  function wireCourtTips(root){
    $$('.sh-court', root).forEach(function(svg){
      svg.addEventListener('mousemove', function(e){
        var t = e.target.closest('[data-tip]');
        if (t) showTip(e.clientX, e.clientY, t.getAttribute('data-tip')); else hideTip();
      });
      svg.addEventListener('mouseleave', hideTip);
    });
  }

  /* ---- shared pieces ---- */
  function shTiles(st, def){
    var b = shotData().bw;
    function cmp(v, bv, higher){
      if (v == null || bv == null) return { tone:'flat', txt:'' };
      if (def) higher = !higher;    // opponents shooting worse is the good outcome
      var diff = (v - bv) * 100, better = higher ? diff > 0 : diff < 0;
      return { tone: Math.abs(diff) < 1 ? 'flat' : (better ? 'up' : 'down'), txt:(diff >= 0 ? '+' : '') + diff.toFixed(1) + ' vs Big West' };
    }
    var rimShare = st.a ? st.g.rim.a/st.a : null, tpRate = st.a ? st.tpa/st.a : null;
    var tiles = [
      { lbl:'FGA', val:st.a, delta:st.nGames ? (st.a/st.nGames).toFixed(1)+' per game' : 'no shots', tone:'flat' },
      { lbl:'FG%', val:fmtPctOrDash(ratio(st.m, st.a)), c:cmp(ratio(st.m, st.a), ratio(b.m, b.a), true) },
      { lbl:'eFG%', val:fmtPctOrDash(efgOf(st)), c:cmp(efgOf(st), efgOf(b), true) },
      { lbl:'Points / shot', val:st.a ? (st.pts/st.a).toFixed(2) : '—', delta:'Big West '+(b.a ? (b.pts/b.a).toFixed(2) : '—'), tone:'flat' },
      { lbl:'Shots at the rim', val:fmtPctOrDash(rimShare), delta:'Big West '+fmtPctOrDash(b.a ? b.g.rim.a/b.a : null), tone:'flat' },
      { lbl:'3PA rate', val:fmtPctOrDash(tpRate), delta:'Big West '+fmtPctOrDash(b.a ? b.tpa/b.a : null), tone:'flat' }
    ];
    return '<div class="tiles">' + tiles.map(function(t){
      var tone = t.c ? t.c.tone : t.tone, delta = t.c ? t.c.txt : t.delta;
      var arrow = tone === 'up' ? '▲' : (tone === 'down' ? '▼' : '·');
      return '<div class="tile"><div class="eyebrow">'+t.lbl+'</div><div class="val">'+t.val+'</div><div class="delta '+tone+'">'+(delta ? arrow+' '+delta : '&nbsp;')+'</div></div>';
    }).join('') + '</div>';
  }
  function zoneTable(st){
    var b = shotData().bw;
    return '<div class="table-wrap"><table class="sh-ztable"><thead><tr><th>Zone</th><th class="num">FGM-FGA</th><th class="num">FG%</th>' +
      '<th class="num" title="Big West average FG% from this zone">Big West</th><th class="num">Share of shots</th></tr></thead><tbody>' +
      ZONES.map(function(z){
        var zs = st.z[z.k], bz = b.z[z.k], fg = ratio(zs.m, zs.a), bfg = ratio(bz.m, bz.a);
        var diff = (fg != null && bfg != null && zs.a >= SH_MIN_ZONE) ? (fg - bfg) * 100 : null;
        return '<tr><td><span class="sh-zdot" style="background:'+zoneColor(zs, bz)+'"></span>'+z.l+'</td>' +
          '<td class="num">'+zs.m+'-'+zs.a+'</td>' +
          '<td class="num"><b>'+fmtPctOrDash(fg)+'</b>'+(diff != null ? ' <small style="color:'+netColor(diff)+'">'+netFmt(diff)+'</small>' : '')+'</td>' +
          '<td class="num muted">'+fmtPctOrDash(bfg)+'</td>' +
          '<td class="num">'+(st.a ? (zs.a/st.a*100).toFixed(0)+'%' : '—')+' <small class="muted">('+(b.a ? (bz.a/b.a*100).toFixed(0) : '—')+'%)</small></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="source-note">Share of shots in parentheses is the Big West average. Green and red FG% gaps are vs. the Big West from that zone; zones with under '+SH_MIN_ZONE+' attempts aren’t colored.</div>';
  }
  function groupCell(st, g){
    var s = st.g[g];
    return s.a ? s.m+'-'+s.a+' <small class="muted">'+Math.round(s.m/s.a*100)+'%</small>' : '<span class="muted">—</span>';
  }
  function shEmpty(msg){ return '<div class="card sh-empty">'+msg+'</div>'; }

  /* ---- the view ---- */
  function renderShots(){
    var panel = $('#shPanel');
    if (!panel) return;
    $$('#shModeSeg button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-mode') === state.sh.mode); });
    $$('#shStyleSeg button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-style') === state.sh.style); });
    $('#shScope').value = state.sh.scope;
    var raw = SHOTS[state.season];
    if (!raw || raw === 'loading'){
      panel.innerHTML = shEmpty('Loading shot locations…');
      loadShots(state.season, renderShots);
      return;
    }
    if (raw === 'missing'){
      panel.innerHTML = shEmpty('<b>No shot data file for '+SEASON_LABEL[state.season]+'.</b> Run <code>python3 build_shot_data.py '+state.season+'</code> to download it.');
      $('#shAboutBody').innerHTML = '';
      return;
    }
    renderShotsAbout();
    if (state.sh.mode === 'players') renderShotsPlayers(panel);
    else if (state.sh.mode === 'teams') renderShotsTeams(panel);
    else renderShotsTeam(panel);
    wireCourtTips(panel);
  }

  function noEspnMsg(key){
    return '<b>'+esc(teamLabel(key))+' has no shot locations.</b> ESPN only charts Division I games, so there is nothing to show for this team.';
  }

  function renderShotsTeam(panel){
    var key = state.team, tid = espnId(key), sh = state.sh;
    if (!tid){ panel.innerHTML = shEmpty(noEspnMsg(key)); return; }
    var d = shotData();
    var allGames = d.gamesByTeam[tid] || [];
    if (sh.game && !allGames.some(function(gi){ return d.games[gi].id === sh.game; })) sh.game = '';
    var games = scopedGames(tid, sh.game);
    var players = teamPlayers(tid, games);
    if (sh.player && !players.some(function(p){ return p.pid === sh.player; })) sh.player = '';
    var def = sh.side === 'def';
    var list = teamShots(tid, games, sh.side, def ? '' : sh.player);
    var st = zoneStats(list);
    var name = teamData(key).name;
    var pl = !def && sh.player ? players.filter(function(p){ return p.pid === sh.player; })[0] : null;
    var subject = def ? 'Opponents vs. ' + name : (pl ? pl.name : name);

    var gameOpts = '<option value="">'+(state.sh.scope === 'all' ? 'Every game' : 'Every game in the filter')+' ('+scopedGames(tid, '').length+')</option>' +
      allGames.slice().reverse().map(function(gi){
        var g = d.games[gi];
        return '<option value="'+g.id+'"'+(g.id === sh.game ? ' selected' : '')+'>'+esc(gameLabel(gi, tid))+'</option>';
      }).join('');
    var playerOpts = '<option value="">Whole team</option>' + players.map(function(p){
      return '<option value="'+p.pid+'"'+(p.pid === sh.player ? ' selected' : '')+'>'+esc(p.name)+' ('+p.st.a+' FGA)</option>';
    }).join('');

    var html =
      '<div class="card sh-head">' +
        '<div class="seg" id="shSideSeg"><button data-side="off"'+(def?'':' class="active"')+'>'+esc(name)+' shots</button>' +
        '<button data-side="def"'+(def?' class="active"':'')+'>Opponents’ shots</button></div>' +
        '<div class="sh-pickers">' +
          (def ? '' : '<label class="vslabel" for="shPlayer">Player</label><select id="shPlayer">'+playerOpts+'</select>') +
          '<label class="vslabel" for="shGame">Game</label><select id="shGame">'+gameOpts+'</select>' +
        '</div>' +
      '</div>';
    if (!list.length){
      panel.innerHTML = html + shEmpty('No located shots for this selection.' + (games.length ? '' : ' This team has no games in this filter yet.'));
      wireShotsTeam(); return;
    }
    html += shTiles(st, def) +
      '<div class="sh-grid">' +
        '<div class="card sh-courtcard"><div class="card-title"><div class="card-title-copy"><h3>'+esc(subject)+'</h3>' +
          '<div class="hint">'+st.a+' field goal attempts in '+st.nGames+' game'+(st.nGames === 1 ? '' : 's')+'. Basket at the top; left and right are as drawn.</div></div>'+courtLegend(sh.style)+'</div>' +
          courtSvg(list, { style:sh.style, label:subject+' shot chart' }) + '</div>' +
        '<div class="card sh-zonecard"><div class="card-title"><div class="card-title-copy"><h3>By zone</h3><div class="hint">Makes and attempts from each zone, compared with the Big West average.</div></div></div>' +
          zoneTable(st) + '</div>' +
      '</div>';
    html += def ? oppBreakdownCard(tid, games) : playerProfileCard(players, name);
    panel.innerHTML = html;
    wireShotsTeam();
  }

  function playerProfileCard(players, teamName){
    return '<div class="card"><div class="card-title"><div class="card-title-copy"><h3>'+esc(teamName)+' player shot profiles</h3>' +
      '<div class="hint">Where each player shoots from (makes-attempts and FG%). Click a player to see their own chart.</div></div></div>' +
      '<div class="table-wrap"><table class="pl-table sh-ptable"><thead><tr><th>Player</th><th class="num">FGA</th><th class="num">FG%</th><th class="num">eFG%</th>' +
      SH_GROUPS.map(function(g){ return '<th class="num">'+g.l+'</th>'; }).join('') + '<th class="num">3PA rate</th></tr></thead><tbody>' +
      players.map(function(p){
        var on = p.pid === state.sh.player;
        return '<tr class="pl-row sh-prow'+(on?' sel':'')+'" tabindex="0" data-pid="'+p.pid+'"><td><b>'+esc(p.name)+'</b> <span class="jersey">#'+esc(p.jersey)+'</span></td>' +
          '<td class="num">'+p.st.a+'</td><td class="num">'+fmtPctOrDash(ratio(p.st.m, p.st.a))+'</td><td class="num">'+fmtPctOrDash(efgOf(p.st))+'</td>' +
          SH_GROUPS.map(function(g){ return '<td class="num">'+groupCell(p.st, g.g)+'</td>'; }).join('') +
          '<td class="num">'+fmtPctOrDash(ratio(p.st.tpa, p.st.a))+'</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="source-note">Players with very few attempts swing a lot; check FGA before reading a percentage.</div></div>';
  }

  function oppBreakdownCard(tid, games){
    var d = shotData(), rows = games.map(function(gi){
      var g = d.games[gi], st = zoneStats(teamShots(tid, [gi], 'def'));
      return { gi:gi, st:st };
    });
    return '<div class="card"><div class="card-title"><div class="card-title-copy"><h3>Game by game: what opponents got</h3>' +
      '<div class="hint">Opponent shooting in each game. Click a game to chart just that game.</div></div></div>' +
      '<div class="table-wrap"><table class="pl-table sh-ptable"><thead><tr><th>Game</th><th class="num">FGA</th><th class="num">FG%</th><th class="num">eFG%</th>' +
      SH_GROUPS.map(function(g){ return '<th class="num">'+g.l+'</th>'; }).join('') + '<th class="num">3PA rate</th></tr></thead><tbody>' +
      rows.slice().reverse().map(function(r){
        var g = d.games[r.gi];
        return '<tr class="pl-row sh-grow" tabindex="0" data-game="'+g.id+'"><td>'+esc(gameLabel(r.gi, tid))+(g.located ? '' : ' <span class="pill tag">no locations</span>')+'</td>' +
          '<td class="num">'+r.st.a+'</td><td class="num">'+fmtPctOrDash(ratio(r.st.m, r.st.a))+'</td><td class="num">'+fmtPctOrDash(efgOf(r.st))+'</td>' +
          SH_GROUPS.map(function(x){ return '<td class="num">'+groupCell(r.st, x.g)+'</td>'; }).join('') +
          '<td class="num">'+fmtPctOrDash(ratio(r.st.tpa, r.st.a))+'</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function wireShotsTeam(){
    $$('#shSideSeg button').forEach(function(b){
      b.addEventListener('click', function(){ state.sh.side = b.getAttribute('data-side'); renderShots(); });
    });
    var ps = $('#shPlayer'); if (ps) ps.addEventListener('change', function(){ state.sh.player = this.value; renderShots(); });
    var gs = $('#shGame'); if (gs) gs.addEventListener('change', function(){ state.sh.game = this.value; renderShots(); });
    $$('.sh-prow').forEach(function(row){
      function pick(){ state.sh.player = state.sh.player === row.getAttribute('data-pid') ? '' : row.getAttribute('data-pid'); renderShots(); window.scrollTo({ top:0, behavior:'smooth' }); }
      row.addEventListener('click', pick);
      row.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); pick(); } });
    });
    $$('.sh-grow').forEach(function(row){
      function pick(){ state.sh.game = row.getAttribute('data-game'); renderShots(); window.scrollTo({ top:0, behavior:'smooth' }); }
      row.addEventListener('click', pick);
      row.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); pick(); } });
    });
  }

  /* ---- side-by-side comparisons ---- */
  var SH_COMPARE = [
    { sec:'Overall' },
    { l:'Field goal attempts', v:function(s){ return s.a; }, fmt:function(v){ return String(v); }, neutral:true },
    { l:'FGA per game', v:function(s){ return s.nGames ? s.a/s.nGames : null; }, fmt:function(v){ return v.toFixed(1); }, neutral:true },
    { l:'FG%', v:function(s){ return ratio(s.m, s.a); }, pct:true, higher:true },
    { l:'eFG%', v:efgOf, pct:true, higher:true },
    { l:'Points per shot', v:function(s){ return s.a ? s.pts/s.a : null; }, fmt:function(v){ return v.toFixed(2); }, higher:true },
    { sec:'Where the shots come from (share of attempts)' },
    { l:'At the rim', v:function(s){ return ratio(s.g.rim.a, s.a); }, pct:true, neutral:true },
    { l:'Paint (non-rim)', v:function(s){ return ratio(s.g.paint.a, s.a); }, pct:true, neutral:true },
    { l:'Mid-range', v:function(s){ return ratio(s.g.mid.a, s.a); }, pct:true, neutral:true },
    { l:'Threes', v:function(s){ return ratio(s.tpa, s.a); }, pct:true, neutral:true },
    { l:'Corner threes', v:function(s){ return ratio(s.z.c3l.a + s.z.c3r.a, s.a); }, pct:true, neutral:true },
    { sec:'How well they finish (FG% by area)' },
    { l:'At the rim', v:function(s){ return ratio(s.g.rim.m, s.g.rim.a); }, pct:true, higher:true, n:function(s){ return s.g.rim.a; } },
    { l:'Paint (non-rim)', v:function(s){ return ratio(s.g.paint.m, s.g.paint.a); }, pct:true, higher:true, n:function(s){ return s.g.paint.a; } },
    { l:'Mid-range', v:function(s){ return ratio(s.g.mid.m, s.g.mid.a); }, pct:true, higher:true, n:function(s){ return s.g.mid.a; } },
    { l:'3PT', v:function(s){ return ratio(s.tpm, s.tpa); }, pct:true, higher:true, n:function(s){ return s.tpa; } },
    { l:'Corner 3', v:function(s){ return ratio(s.z.c3l.m + s.z.c3r.m, s.z.c3l.a + s.z.c3r.a); }, pct:true, higher:true, n:function(s){ return s.z.c3l.a + s.z.c3r.a; } },
    { l:'Made shots assisted', v:function(s){ return ratio(s.astd, s.m); }, pct:true, neutral:true }
  ];
  function shCompareRows(sa, sb, flipBetter){
    var wins = { a:0, b:0 };
    var rows = SH_COMPARE.map(function(r){
      if (r.sec) return '<div class="modal-section-title lc-sec">'+r.sec+'</div>';
      var av = r.v(sa), bv = r.v(sb);
      var fmt = r.fmt || function(v){ return (v*100).toFixed(1)+'%'; };
      var max = Math.max(Math.abs(av||0), Math.abs(bv||0)) * 1.15 || 1;
      var win = null, higher = flipBetter ? !r.higher : r.higher;
      if (!r.neutral && av != null && bv != null && Math.abs(av - bv) > (r.pct ? 0.005 : 0.01)) win = (higher ? av > bv : av < bv) ? 'a' : 'b';
      if (win) wins[win]++;
      function val(v, s){ return v == null ? '<span class="muted">—</span>' : fmt(v) + (r.n ? ' <small class="muted">('+r.n(s)+')</small>' : ''); }
      return '<div class="lc-row'+(win ? ' win-'+win : '')+'">' +
        '<div class="lc-val a">'+val(av, sa)+'</div><div class="lc-track a"><i style="width:'+(Math.abs(av||0)/max*100).toFixed(1)+'%"></i></div>' +
        '<div class="lc-label">'+r.l+'</div>' +
        '<div class="lc-track b"><i style="width:'+(Math.abs(bv||0)/max*100).toFixed(1)+'%"></i></div><div class="lc-val b">'+val(bv, sb)+'</div></div>';
    }).join('');
    return { html:rows, wins:wins };
  }
  function shCompareLayout(o){
    var cmp = shCompareRows(o.sa, o.sb, o.flip);
    return '<div class="card lc-pick">' + o.pickA + '<div class="lc-mid"><span class="lc-vs">vs</span><button class="btn" id="shSwap" title="Swap A and B">⇆ Swap</button></div>' + o.pickB + '</div>' +
      (o.extra || '') +
      '<div class="lc-heads sh-heads">' +
        '<div class="card lc-headcard lc-a"><div class="eyebrow"><span class="lc-dot"></span>'+esc(o.titleA)+'</div><div class="muted sh-headsub">'+o.subA+'</div>'+
          (o.sa.a ? courtSvg(o.listA, { style:state.sh.style, label:o.titleA }) : '<div class="muted sh-none">No located shots.</div>')+'</div>' +
        '<div class="card lc-headcard lc-b"><div class="eyebrow"><span class="lc-dot"></span>'+esc(o.titleB)+'</div><div class="muted sh-headsub">'+o.subB+'</div>'+
          (o.sb.a ? courtSvg(o.listB, { style:state.sh.style, label:o.titleB }) : '<div class="muted sh-none">No located shots.</div>')+'</div>' +
      '</div>' +
      '<div class="sh-legend-row">'+courtLegend(state.sh.style)+'</div>' +
      '<div class="card"><div class="card-title"><div class="card-title-copy"><h3>Head to head</h3>' +
        '<div class="hint">The better side of each efficiency stat is highlighted. Shot-mix rows describe style, so neither side "wins" them. Numbers in parentheses are attempts.'+(o.flip ? ' On defense, lower opponent shooting is better.' : '')+'</div></div>' +
        '<div class="lc-score"><span class="a">'+esc(o.tagA)+' <b>'+cmp.wins.a+'</b></span><span class="b">'+esc(o.tagB)+' <b>'+cmp.wins.b+'</b></span></div></div>' +
        '<div class="lc-grid">'+cmp.html+'</div></div>';
  }
  function shTeamSelect(cls, side, selected){
    return '<select class="'+cls+'" data-side="'+side+'" aria-label="Team '+side+'">'+teamOptions(selected)+'</select>';
  }
  function playerFirstTwo(teamId){ var ps = teamPlayers(teamId, scopedGames(teamId, '')); return ps; }

  function renderShotsPlayers(panel){
    var sh = state.sh;
    ['A','B'].forEach(function(side){
      var s = sh['p'+side];
      if (!s.team || !seasonTeams()[s.team]) s.team = state.team;
    });
    var picks = {};
    ['A','B'].forEach(function(side){
      var s = sh['p'+side], tid = espnId(s.team);
      var ps = tid ? playerFirstTwo(tid) : [];
      if (!ps.some(function(p){ return p.pid === s.pid; })){
        var taken = side === 'B' && sh.pA.team === s.team ? sh.pA.pid : null;
        var first = ps.filter(function(p){ return p.pid !== taken; })[0];
        s.pid = first ? first.pid : '';
      }
      picks[side] = { tid:tid, ps:ps, p:ps.filter(function(p){ return p.pid === s.pid; })[0] || null };
    });
    function picker(side){
      var s = sh['p'+side], pk = picks[side];
      return '<div class="lc-side lc-'+side.toLowerCase()+'"><div class="lc-sidehead"><span class="lc-dot"></span>Player '+side+'</div>' +
        shTeamSelect('sh-pteam', side, s.team) +
        '<select class="sh-pplayer" data-side="'+side+'" aria-label="Player '+side+'">' +
        (pk.ps.length ? pk.ps.map(function(p){ return '<option value="'+p.pid+'"'+(p.pid === s.pid ? ' selected' : '')+'>'+esc(p.name)+' ('+p.st.a+' FGA)</option>'; }).join('')
          : '<option value="">'+(pk.tid ? 'No players with shots' : 'No ESPN data (not D1)')+'</option>') +
        '</select></div>';
    }
    function side(sd){
      var pk = picks[sd], s = sh['p'+sd];
      var list = pk.p ? teamShots(pk.tid, scopedGames(pk.tid, ''), 'off', pk.p.pid) : [];
      return { list:list, st:zoneStats(list), title:pk.p ? pk.p.name : 'No player', sub:esc(teamData(s.team).name) + (pk.p ? ' · #'+esc(pk.p.jersey) : '') };
    }
    var A = side('A'), B = side('B');
    panel.innerHTML = shCompareLayout({
      pickA:picker('A'), pickB:picker('B'), listA:A.list, listB:B.list, sa:A.st, sb:B.st,
      titleA:A.title, titleB:B.title, subA:A.sub + ' · ' + A.st.a + ' FGA', subB:B.sub + ' · ' + B.st.a + ' FGA',
      tagA:A.title.split(' ').slice(-1)[0], tagB:B.title.split(' ').slice(-1)[0]
    });
    $$('.sh-pteam', panel).forEach(function(sel){
      sel.addEventListener('change', function(){ sh['p'+sel.getAttribute('data-side')] = { team:sel.value, pid:'' }; renderShots(); });
    });
    $$('.sh-pplayer', panel).forEach(function(sel){
      sel.addEventListener('change', function(){ sh['p'+sel.getAttribute('data-side')].pid = sel.value; renderShots(); });
    });
    $('#shSwap').addEventListener('click', function(){ var t = sh.pA; sh.pA = sh.pB; sh.pB = t; renderShots(); });
  }

  function renderShotsTeams(panel){
    var sh = state.sh, st = seasonTeams();
    if (!sh.tA || !st[sh.tA]) sh.tA = state.team;
    if (!sh.tB || !st[sh.tB] || sh.tB === sh.tA){
      var pick = confKeys().filter(function(k){ return k !== sh.tA; });
      sh.tB = pick.indexOf('ucr') !== -1 ? 'ucr' : pick[0];
    }
    var def = sh.tSide === 'def';
    function side(key){
      var tid = espnId(key);
      var list = tid ? teamShots(tid, scopedGames(tid, ''), sh.tSide) : [];
      return { list:list, st:zoneStats(list), title:teamData(key).name + (def ? ' defense' : ''),
        sub: tid ? (def ? 'Shots opponents took against them' : 'Their own shots') : 'No ESPN shot data (not Division I)' };
    }
    var A = side(sh.tA), B = side(sh.tB);
    function picker(sd, key){
      return '<div class="lc-side lc-'+sd.toLowerCase()+'"><div class="lc-sidehead"><span class="lc-dot"></span>Team '+sd+'</div>'+shTeamSelect('sh-tteam', sd, key)+'</div>';
    }
    panel.innerHTML = shCompareLayout({
      pickA:picker('A', sh.tA), pickB:picker('B', sh.tB), listA:A.list, listB:B.list, sa:A.st, sb:B.st, flip:def,
      extra:'<div class="sh-sidebar"><div class="seg" id="shTSideSeg"><button data-side="off"'+(def?'':' class="active"')+'>Offense: their shots</button>' +
        '<button data-side="def"'+(def?' class="active"':'')+'>Defense: what opponents shot</button></div></div>',
      titleA:A.title, titleB:B.title, subA:A.sub + ' · ' + A.st.a + ' FGA', subB:B.sub + ' · ' + B.st.a + ' FGA',
      tagA:teamData(sh.tA).name, tagB:teamData(sh.tB).name
    });
    $$('.sh-tteam', panel).forEach(function(sel){
      sel.addEventListener('change', function(){ sh['t'+sel.getAttribute('data-side')] = sel.value; renderShots(); });
    });
    $$('#shTSideSeg button').forEach(function(b){
      b.addEventListener('click', function(){ sh.tSide = b.getAttribute('data-side'); renderShots(); });
    });
    $('#shSwap').addEventListener('click', function(){ var t = sh.tA; sh.tA = sh.tB; sh.tB = t; renderShots(); });
  }

  function renderShotsAbout(){
    var d = shotData(), c = d.coverage;
    var missing = c.games_without_locations.map(function(id){
      var gi = d.games.map(function(g){ return g.id; }).indexOf(id), g = d.games[gi];
      return '<li>'+esc(g.date)+' — '+esc(oppName(g.away))+' at '+esc(oppName(g.home))+'</li>';
    }).join('');
    $('#shAboutBody').innerHTML = '<ul>' +
      '<li>Shot locations come from <b>ESPN’s play-by-play</b>, where the stat crew at each game charts every field goal attempt. Shooter, make or miss and 2 or 3 come from the same official play-by-play.</li>' +
      '<li>Locations are rounded to the nearest foot and placed by hand during the game, so a shot can be a foot or two off. Each spot agrees with its 2-or-3 call for 99.9% of last season’s shots.</li>' +
      '<li>Free throws are not included. Left and right are as drawn, with the basket at the top.</li>' +
      '<li>The Big West average uses every shot taken by the 12 conference teams this season.</li>' +
      '<li>'+c.games+' games and <b>'+c.shots_located.toLocaleString()+'</b> located shots for '+SEASON_LABEL[state.season]+'. Updated '+esc(d.meta.generated)+'. Refresh with <code>python3 build_shot_data.py '+state.season+'</code>.</li>' +
      '</ul>' + (missing ? '<b>Games ESPN has no play-by-play for (left out):</b><ul>'+missing+'</ul>' : '');
  }

  /* ---- shot chart blocks used by other views ---- */
  function renderMatchupShots(){
    var box = $('#mmShots');
    if (!box) return;
    var raw = SHOTS[state.season];
    if (!raw || raw === 'loading'){ box.innerHTML = '<div class="muted">Loading shot locations…</div>'; loadShots(state.season, renderMatchupShots); return; }
    if (raw === 'missing'){ box.innerHTML = '<div class="muted">No shot data for this season.</div>'; return; }
    var B = state.mmB, tid = espnId(B), name = teamData(B).name;
    $('#mmShotsTitle').textContent = 'Where ' + name + ' shoots, and what it allows';
    if (!tid){ box.innerHTML = '<div class="muted">'+noEspnMsg(B)+'</div>'; return; }
    var games = scopedGames(tid, '');
    var off = teamShots(tid, games, 'off'), def = teamShots(tid, games, 'def');
    if (!off.length){ box.innerHTML = '<div class="muted">No located shots for '+esc(name)+' yet.</div>'; return; }
    box.innerHTML = '<div class="sh-mini">' +
      '<div><div class="eyebrow">'+esc(name)+' offense · '+off.length+' FGA</div>'+courtSvg(off, { style:'zones', label:name+' offense' })+'</div>' +
      '<div><div class="eyebrow">Opponents vs. '+esc(name)+' · '+def.length+' FGA</div>'+courtSvg(def, { style:'zones', label:name+' defense' })+'</div>' +
      '</div>' + courtLegend('zones');
    wireCourtTips(box);
  }

  function playerShotsHtml(teamKey, name){
    var d = shotData(), tid = espnId(teamKey);
    if (!d || !tid) return '';
    var target = normName(name);
    var p = teamPlayers(tid, null).filter(function(x){ return normName(x.name) === target; })[0];
    if (!p) return '<div class="muted">No located shots found for this player.</div>';
    return '<div class="sh-modal"><div>'+courtSvg(p.shots, { style:'zones', label:name+' shot chart' })+'</div>' +
      '<div><div class="modal-kpis three">' +
        '<div class="tile"><div class="eyebrow">FGA</div><div class="val">'+p.st.a+'</div></div>' +
        '<div class="tile"><div class="eyebrow">FG%</div><div class="val">'+fmtPctOrDash(ratio(p.st.m, p.st.a))+'</div></div>' +
        '<div class="tile"><div class="eyebrow">eFG%</div><div class="val">'+fmtPctOrDash(efgOf(p.st))+'</div></div></div>' +
        '<table class="pm-table"><tbody>' + SH_GROUPS.map(function(g){
          return '<tr><td>'+g.l+'</td><td class="num">'+groupCell(p.st, g.g)+'</td><td class="num muted">'+(p.st.a ? Math.round(p.st.g[g.g].a/p.st.a*100) : 0)+'% of shots</td></tr>';
        }).join('') + '</tbody></table>' +
        '<button class="btn" id="pmShotsOpen" data-pid="'+p.pid+'">Open in Shot Charts</button></div></div>';
  }

  /* ---------------- Wiring ---------------- */
  function wireNav(){
    $$('.nav-btn').forEach(function(btn){
      btn.addEventListener('click', function(){ setView(btn.getAttribute('data-view')); });
    });
    var app = $('.app'), tog = $('#sidebar-toggle');
    tog.addEventListener('click', function(){
      var c = app.classList.toggle('collapsed');
      var label = c ? 'Expand sidebar' : 'Collapse sidebar';
      tog.setAttribute('title', label); tog.setAttribute('aria-label', label);
    });
  }

  function wireControls(){
    $('#seasonSel').addEventListener('change', function(){ changeSeason(this.value); });
    $$('#plSeg button').forEach(function(btn){
      btn.addEventListener('click', function(){
        state.plView = btn.getAttribute('data-pl');
        state.plSort = { key:PL_VIEWS[state.plView].sort.key, dir:PL_VIEWS[state.plView].sort.dir };
        renderPlayers();
      });
    });
    $$('#lcModeSeg button').forEach(function(btn){
      btn.addEventListener('click', function(){ setLineupMode(btn.getAttribute('data-mode')); });
    });
    $('#mmA').addEventListener('change', function(){ state.mmA = this.value; renderMatchup(); });
    $('#mmB').addEventListener('change', function(){ state.mmB = this.value; renderMatchup(); });
    $('#mmSwap').addEventListener('click', function(){ var t = state.mmA; state.mmA = state.mmB; state.mmB = t; renderMatchup(); });
    $('#mmPrint').addEventListener('click', function(){ window.print(); });
    $('#teamSel').addEventListener('change', function(){
      state.team = this.value;
      state.lc.A = { team:state.team, id:null };
      state.gameSample = 'season';
      state.sh.game = ''; state.sh.player = '';
      state.sh.pA = { team:state.team, pid:'' }; state.sh.tA = state.team;
      populateGameSelector();
      renderAll();
    });
    $('#gameSel').addEventListener('change', function(){ state.gameSample = this.value; renderQuarterChart(); });
    $('#minSel').addEventListener('change', function(){ state.minLineupMinutes = +this.value; renderLineupTables(); });
    $$('#shModeSeg button').forEach(function(btn){
      btn.addEventListener('click', function(){ state.sh.mode = btn.getAttribute('data-mode'); renderShots(); });
    });
    $$('#shStyleSeg button').forEach(function(btn){
      btn.addEventListener('click', function(){ state.sh.style = btn.getAttribute('data-style'); renderShots(); });
    });
    $('#shScope').addEventListener('change', function(){ state.sh.scope = this.value; state.sh.game = ''; renderShots(); });
    $('#lineupSearch').addEventListener('input', renderLineupTables);

    $$('#metricSeg button').forEach(function(btn){
      btn.addEventListener('click', function(){
        $$('#metricSeg button').forEach(function(b){ b.classList.remove('active'); });
        btn.classList.add('active');
        state.metric = btn.getAttribute('data-metric');
        renderRankChart();
      });
    });
  }
})();
