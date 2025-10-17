<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>Batman: Arkham Grammar - MVP</title>
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    html,body{height:100%;margin:0;font-family:Inter,system-ui,Arial;background:#0b1020;color:#e6eef8}
    #gameWrap{display:flex;flex-direction:column;align-items:center;padding:12px}
    canvas{background:#071027;border:4px solid #081426;border-radius:8px}
    #hud{width:800px;max-width:95%;display:flex;justify-content:space-between;margin-top:8px}
    .box{background:rgba(255,255,255,0.04);padding:8px 12px;border-radius:8px}
    #overlay{position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(2,6,12,0.7)}
    #panel{background:#071027;border:2px solid #13334a;padding:18px;border-radius:10px;min-width:320px;color:#dbeefc}
    #panel h2{margin:0 0 8px;font-size:1.1rem}
    input[type=text]{width:100%;padding:8px;margin:6px 0;border-radius:6px;border:1px solid #224; background:#eefafa11;color:#e8fbff}
    button{padding:8px 12px;border-radius:6px;border:none;background:#0b8bd6;color:white;cursor:pointer}
    button[disabled]{opacity:0.4}
    .enemy-tag{font-weight:700}
    #clues{max-width:800px;margin-top:12px}
    .clue{background:#071827;padding:8px;border-radius:6px;margin:6px 0;border:1px dashed #134}
    footer{margin-top:12px;font-size:0.85rem;color:#9fb}
  </style>
</head>
<body>
  <div id="gameWrap">
    <h1>Batman: Arkham Grammar — MVP</h1>
    <canvas id="game" width="800" height="480"></canvas>
    <div id="hud">
      <div class="box">Nemici interrogati: <span id="progress">0/6</span></div>
      <div class="box">Clues raccolte: <span id="clueCount">0</span></div>
      <div class="box">Controlli: Frecce / WASD per muovere, Space per interagire</div>
    </div>

    <div id="clues"></div>
    <footer>Scopo: completa i paradigmi dei verbi irregolari per ogni detenuto per ottenere gli indizi e affrontare il Joker.</footer>
  </div>

  <div id="overlay">
    <div id="panel">
      <!-- Content popolato da JS -->
    </div>
  </div>

  <script>
  // ----- GAME DATA -----
  const ENEMIES = [
    {id:'killer_croc',name:'Killer Croc',x:120,y:80,verb:['bite','?','?'],answers:['bit','bitten'],clue:'A map fragment: NORTH WING'},
    {id:'two_face',name:'Due Facce',x:640,y:90,verb:['steal','?','?'],answers:['stole','stolen'],clue:'Journal: LOOK FOR LIGHTS'},
    {id:'bane',name:'Bane',x:120,y:360,verb:['break','?','?'],answers:['broke','broken'],clue:'Note: JESTER LAIR'},
    {id:'hush',name:'Hush',x:400,y:240,verb:['hide','?','?'],answers:['hid','hidden'],clue:'Graffiti: CHECK UNDER STAIRS'},
    {id:'poison_ivy',name:'Poison Ivy',x:640,y:360,verb:['grow','?','?'],answers:['grew','grown'],clue:'Keycard code starts with 7'},
    {id:'killer_moth',name:'Killer Moth',x:360,y:60,verb:['fly','?','?'],answers:['flew','flown'],clue:'Security log: Joker moves at midnight'}
  ];

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const panel = document.getElementById('panel');
  const progressEl = document.getElementById('progress');
  const clueCountEl = document.getElementById('clueCount');
  const cluesWrap = document.getElementById('clues');

  let state = {
    player:{x:400,y:420,w:20,h:28, speed:2.4},
    collected:{},
    keys:{},
    inDialog:false,
    gameOver:false
  };

  // Create simple rooms/cells layout
  const CELLS = ENEMIES.map(e=>({id:e.id,x:e.x,y:e.y,w:64,h:48,name:e.name}));

  // Input
  window.addEventListener('keydown',e=>{state.keys[e.key]=true});
  window.addEventListener('keyup',e=>{state.keys[e.key]=false});

  function rectsOverlap(a,b){return !(a.x+a.w < b.x || a.x > b.x+b.w || a.y+a.h < b.y || a.y > b.y+b.h)}

  function update(){
    if(state.inDialog || state.gameOver) return;
    const p=state.player; let moved=false;
    if(state.keys['ArrowUp']||state.keys['w']){p.y-=p.speed;moved=true}
    if(state.keys['ArrowDown']||state.keys['s']){p.y+=p.speed;moved=true}
    if(state.keys['ArrowLeft']||state.keys['a']){p.x-=p.speed;moved=true}
    if(state.keys['ArrowRight']||state.keys['d']){p.x+=p.speed;moved=true}
    // bounds
    p.x = Math.max(8, Math.min(canvas.width - p.w - 8, p.x));
    p.y = Math.max(8, Math.min(canvas.height - p.h - 8, p.y));

    // interaction
    if(state.keys[' ']){
      // check nearby enemies
      for(const e of ENEMIES){
        const box = {x:e.x-16,y:e.y-12,w:96,h:72};
        if(rectsOverlap(p,box)){
          if(!state.collected[e.id]) openDialog(e);
        }
      }
      state.keys[' ']=false; // consume
    }
  }

  function draw(){
    // background
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // walls / corridors (simple)
    ctx.fillStyle='#0b1320'; ctx.fillRect(0,0,canvas.width,canvas.height);

    // draw cells
    for(const c of CELLS){
      ctx.fillStyle = state.collected[c.id] ? '#163a2f' : '#172b34';
      ctx.fillRect(c.x-8,c.y-8,80,64);
      ctx.fillStyle = '#dfeff6';
      ctx.font = '12px sans-serif';
      ctx.fillText(c.name, c.x, c.y-12);
    }

    // Joker room (locked until all collected)
    const jokerRoom = {x:360,y:180,w:80,h:64};
    ctx.fillStyle = allCollected() ? '#5a2a3a' : '#222';
    ctx.fillRect(jokerRoom.x,jokerRoom.y,jokerRoom.w,jokerRoom.h);
    ctx.fillStyle='#ffdcdc'; ctx.fillText('JOKER', jokerRoom.x+6, jokerRoom.y+36);

    // player
    ctx.fillStyle='#e6f7ff'; ctx.fillRect(state.player.x, state.player.y, state.player.w, state.player.h);
    // cape
    ctx.fillStyle='#001e2f'; ctx.fillRect(state.player.x-6, state.player.y+6, 6, 18);
  }

  function loop(){ update(); draw(); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);

  function openDialog(enemy){
    state.inDialog = true;
    overlay.style.display='flex';
    panel.innerHTML = '';
    const title = document.createElement('h2'); title.textContent = enemy.name + ' — Interrogatorio';
    panel.appendChild(title);

    const p = document.createElement('p'); p.innerHTML = 'Per far parlare <span class="enemy-tag">'+enemy.name+'</span>, completa il paradigma del verbo irregolare:';
    panel.appendChild(p);

    const vRow = document.createElement('div'); vRow.innerHTML = '<strong>Forma base:</strong> '+enemy.verb[0]+' &nbsp; <strong>Passato:</strong> <input id="ans1" type="text" placeholder="passato"> &nbsp; <strong>Participio:</strong> <input id="ans2" type="text" placeholder="participio">';
    panel.appendChild(vRow);

    const btn = document.createElement('button'); btn.textContent='Conferma';
    btn.onclick = ()=>{
      const a1 = document.getElementById('ans1').value.trim().toLowerCase();
      const a2 = document.getElementById('ans2').value.trim().toLowerCase();
      if(a1===enemy.answers[0] && a2===enemy.answers[1]){
        state.collected[enemy.id]=true; updateProgress();
        showClue(enemy.clue);
        closeOverlay();
      } else {
        // feedback
        const err = document.createElement('div'); err.style.marginTop='8px'; err.style.color='#ffb3b3'; err.textContent='Risposta errata. Riprova.';
        panel.appendChild(err);
      }
    };
    panel.appendChild(document.createElement('br'));
    panel.appendChild(document.createElement('br'));
    panel.appendChild(btn);

    const hint = document.createElement('p'); hint.style.marginTop='8px'; hint.style.opacity='0.9'; hint.textContent='Suggerimento: pensa come si dice il passato del verbo in inglese.';
    panel.appendChild(hint);

    const exit = document.createElement('button'); exit.style.marginLeft='8px'; exit.textContent='Esci';
    exit.onclick = ()=>{ closeOverlay(); };
    panel.appendChild(exit);
  }

  function closeOverlay(){ state.inDialog=false; overlay.style.display='none'; panel.innerHTML=''; }

  function updateProgress(){
    const n = Object.keys(state.collected).length;
    progressEl.textContent = n+'/'+ENEMIES.length;
    clueCountEl.textContent = n;
  }

  function showClue(text){
    const div = document.createElement('div'); div.className='clue'; div.textContent = text;
    cluesWrap.appendChild(div);
  }

  function allCollected(){ return Object.keys(state.collected).length >= ENEMIES.length; }

  // Interaction with Joker
  // Press Space in Joker room to start final
  setInterval(()=>{
    if(allCollected() && !state.gameOver){
      const p=state.player; const jr={x:360,y:180,w:80,h:64};
      if(rectsOverlap(p,jr)){
        // open final
        openFinal();
      }
    }
  },300);

  function openFinal(){
    state.inDialog=true; overlay.style.display='flex'; panel.innerHTML='';
    const title = document.createElement('h2'); title.textContent='Joker — Scontro Finale'; panel.appendChild(title);
    const p = document.createElement('p'); p.textContent='Hai raccolto tutti gli indizi. Per sconfiggere il Joker devi premere SPACE rapidamente per 6 volte in 6 secondi! Premi Inizia per partire.';
    panel.appendChild(p);
    const start = document.createElement('button'); start.textContent='Inizia'; start.onclick = ()=>{
      panel.innerHTML=''; startFight();
    };
    panel.appendChild(start);
  }

  function startFight(){
    let count=0; let timeLeft=6; const info = document.createElement('div'); info.textContent = 'Pressioni: 0 / 6 — Tempo: 6s'; panel.appendChild(info);
    const timer = setInterval(()=>{ timeLeft--; info.textContent = `Pressioni: ${count} / 6 — Tempo: ${timeLeft}s`; if(timeLeft<=0){ clearInterval(timer); endFight(count>=6); } },1000);
    // listen for space
    function onKey(e){ if(e.key===' '){ count++; info.textContent = `Pressioni: ${count} / 6 — Tempo: ${timeLeft}s`; } }
    window.addEventListener('keydown', onKey);
    // cleanup after end
    function endFight(win){ window.removeEventListener('keydown', onKey); panel.innerHTML=''; if(win){ panel.innerHTML='<h2>Hai vinto!</h2><p>Il Joker è stato fermato. Arkham è salvo (per ora).</p>'; state.gameOver=true;} else { panel.innerHTML='<h2>Hai perso...</h2><p>Il Joker ride ancora. Riprova.</p>'; state.inDialog=false; overlay.style.display='none'; }
      const ok = document.createElement('button'); ok.textContent='Chiudi'; ok.onclick=()=>{ overlay.style.display='none'; panel.innerHTML=''; };
      panel.appendChild(ok);
    }
    // ensure fight ends after time runs out too (in case timer cleared)
    setTimeout(()=>{ /* safety */ },7000);
  }

  // small welcome
  setTimeout(()=>{
    overlay.style.display='flex'; panel.innerHTML='<h2>Benvenuto, Bat-Studente</h2><p>Muoviti con le frecce o WASD. Avvicinati a un detenuto e premi <strong>Space</strong> per interrogarlo. Completa il paradigma del verbo irregolare per ottenere l'indizio.</p><button onclick="closeOverlay()">Inizia</button>';
  },600);

  // prevent losing focus with buttons
  document.addEventListener('click',e=>{ if(e.target.tagName==='BUTTON') e.target.blur(); });
  </script>
</body>
</html>
