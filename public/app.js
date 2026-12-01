const socket=io(window.DUELO_SERVER_URL || undefined);
const $=id=>document.getElementById(id);
let room=null,host=false,phase="home",drawing=false,eraser=false,last=null,strokes=[],gallery=[],voted=false,mode="classic";
const canvas=$("canvas"),ctx=canvas.getContext("2d");
function show(id){["home","lobby","game","voting","impostorVoting","guess","waitingGuess","results"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function name(){return $("playerName").value.trim()||"Artista";}
function enterRoom(r){room=r;host=r.hostId===socket.id;$("roomCodeLabel").textContent=r.code;show("lobby");renderRoom(r);}
function renderRoom(r){room=r;host=r.hostId===socket.id;$("players").innerHTML=r.players.map(p=>`<div class="player">${esc(p.name)} ${p.id===r.hostId?"★":""} ${p.submitted?"✓":""}</div>`).join("");$("startBtn").classList.toggle("hidden",!host);$("startBtn").disabled=r.players.length<(r.mode==="impostor"?3:2);$("lobbyStatus").textContent=`${r.players.length}/8 jogadores`;$("modePicker").classList.toggle("hidden",!host);$("modeSelect").value=r.mode||"classic";$("modeSelect").disabled=!host;$("modeHelp").textContent=r.mode==="impostor"?"Um jogador recebe uma palavra diferente, mas relacionada. Mínimo de 3 participantes.":"Todos desenham o mesmo tema e votam no melhor desenho.";}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("createBtn").onclick=()=>socket.emit("room:create",{name:name()},res=>{if(res.ok)enterRoom(res.room);else $("homeError").textContent="Não foi possível criar a sala.";});
$("joinBtn").onclick=()=>socket.emit("room:join",{name:name(),code:$("roomCode").value},res=>{if(res.ok)enterRoom(res.room);else $("homeError").textContent=res.error;});
$("copyBtn").onclick=()=>navigator.clipboard?.writeText(room.code);
$("modeSelect").onchange=()=>socket.emit("room:set-mode",{mode:$("modeSelect").value},res=>{if(!res.ok)$("lobbyStatus").textContent=res.error;});
$("startBtn").onclick=()=>socket.emit("game:start",res=>{if(!res.ok)$("lobbyStatus").textContent=res.error;});
socket.on("room:update",r=>{if(room&&r.code===room.code){room=r;if(phase==="lobby")renderRoom(r);}});
socket.on("game:started",data=>{phase="drawing";mode=data.mode||"classic";strokes=[];ctx.clearRect(0,0,canvas.width,canvas.height);$("topic").textContent=data.topic||"Carregando tema secreto...";$("submitStatus").textContent="";$("submitBtn").disabled=false;show("game");});
socket.on("game:secret-topic",data=>{$("topic").textContent=data.topic;$("topic").dataset.impostor=data.isImpostor?"yes":"no";});
socket.on("timer:update",s=>$("timer").textContent=`${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`);
function pos(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};}
function drawStroke(c,s){if(!s.points?.length)return;c.beginPath();c.strokeStyle=s.color;c.lineWidth=s.size;c.lineCap="round";c.lineJoin="round";c.moveTo(s.points[0].x*canvas.width,s.points[0].y*canvas.height);for(const p of s.points.slice(1))c.lineTo(p.x*canvas.width,p.y*canvas.height);if(s.points.length===1)c.lineTo(s.points[0].x*canvas.width+.1,s.points[0].y*canvas.height+.1);c.stroke();}
canvas.addEventListener("pointerdown",e=>{if(phase!=="drawing")return;drawing=true;last=pos(e);strokes.push({color:eraser?"#ffffff":$("color").value,size:eraser?30:Number($("size").value),points:[last]});canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener("pointermove",e=>{if(!drawing)return;const p=pos(e),s=strokes[strokes.length-1];s.points.push(p);drawStroke(ctx,{...s,points:[last,p]});last=p;});
canvas.addEventListener("pointerup",()=>{if(!drawing)return;drawing=false;last=null;socket.emit("drawing:stroke",strokes[strokes.length-1]);});
$("eraserBtn").onclick=()=>{eraser=!eraser;$("eraserBtn").textContent=eraser?"Usar pincel":"Borracha";};
$("clearBtn").onclick=()=>{if(phase==="drawing"){strokes=[];ctx.clearRect(0,0,canvas.width,canvas.height);}};
$("submitBtn").onclick=()=>socket.emit("drawing:submit",res=>{if(res.ok){$("submitBtn").disabled=true;$("submitStatus").textContent="Desenho entregue! Aguardando os demais...";}});
function renderArt(canvasEl,ss){const c=canvasEl.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,canvasEl.width,canvasEl.height);ss.forEach(s=>drawStroke(c,s));}
socket.on("gallery:show",arts=>{phase="voting";gallery=arts;voted=false;show("voting");$("gallery").innerHTML="";arts.forEach(a=>{const card=document.createElement("div");card.className="artcard";const cv=document.createElement("canvas");cv.width=600;cv.height=390;renderArt(cv,a.strokes);const btn=document.createElement("button");btn.textContent="Votar neste desenho";btn.onclick=()=>socket.emit("vote:cast",{artId:a.id},res=>{if(res.ok){voted=true;$("voteStatus").textContent="Voto registrado! Aguardando os demais.";document.querySelectorAll("#gallery button").forEach(b=>b.disabled=true);}else $("voteStatus").textContent=res.error;});card.append(cv,btn);$("gallery").append(card);});if(arts.length<2)$("voteStatus").textContent="Não há desenhos suficientes para uma votação.";});
socket.on("impostor:gallery",arts=>{phase="impostor-voting";gallery=arts;voted=false;show("impostorVoting");$("impostorGallery").innerHTML="";arts.forEach(a=>{const card=document.createElement("div");card.className="artcard";const cv=document.createElement("canvas");cv.width=600;cv.height=390;renderArt(cv,a.strokes);const label=document.createElement("strong");label.textContent=a.authorName;label.style.display="block";label.style.margin="8px 0";const btn=document.createElement("button");btn.textContent="Votar neste artista";btn.onclick=()=>socket.emit("impostor:vote",{suspectId:a.ownerId},res=>{if(res.ok){voted=true;$("impostorVoteStatus").textContent="Voto registrado! Aguardando os demais.";document.querySelectorAll("#impostorGallery button").forEach(b=>b.disabled=true);}else $("impostorVoteStatus").textContent=res.error||"Não foi possível registrar o voto.";});

card.append(cv,label,btn);$("impostorGallery").append(card);});});
socket.on("impostor:guess-wait",()=>{phase="waiting-guess";show("waitingGuess");});
socket.on("impostor:guess-request",()=>{phase="guess";$("guessInput").value="";$("guessStatus").textContent="Você tem uma tentativa.";show("guess");});
$("guessBtn").onclick=()=>{const guess=$("guessInput").value.trim();if(!guess){$("guessStatus").textContent="Digite um palpite primeiro.";return;}$("guessBtn").disabled=true;socket.emit("impostor:guess",{guess},res=>{if(!res.ok){$("guessStatus").textContent=res.error||"Não foi possível enviar.";$("guessBtn").disabled=false;}});};
socket.on("results:show",rows=>{phase="results";show("results");$("resultsList").innerHTML=rows.map(r=>`<div class="result"><span>${r.place===1?"🏆":r.place+"º"} ${esc(r.name)}</span><span>${r.votes} voto(s) · ${r.score} pontos</span></div>`).join("");});
socket.on("impostor:results",data=>{phase="results";show("results");$("resultsList").innerHTML=`<div class="result"><span>Impostor: <strong>${esc(data.impostorName)}</strong></span><span>${data.caught?"Foi descoberto!":"Escapou!"}</span></div><div class="result"><span>Tema do grupo: ${esc(data.realTopic)}</span><span>Tema do impostor: ${esc(data.impostorTopic)}</span></div><div class="result"><span>Palpite final: ${esc(data.guess||"Não realizado")}</span><span>${data.correct?"Acertou! +5 pontos":"Não acertou"}</span></div>`+data.votes.map(p=>`<div class="result"><span>${esc(p.name)} ${p.isImpostor?"🎭 IMPOSTOR":""} · ${p.votes} voto(s)</span><span>${p.score} pontos</span></div>`).join("");});
$("nextBtn").onclick=()=>socket.emit("game:next",()=>{phase="lobby";show("lobby");});
socket.on("game:back-to-lobby",()=>{phase="lobby";show("lobby");});

if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
