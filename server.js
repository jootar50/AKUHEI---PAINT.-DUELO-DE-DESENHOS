const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });
app.use(express.static("public"));
const rooms = new Map();
const WORDS = ["Um dragão", "Uma cidade futurista", "Um animal usando roupa", "Uma casa na árvore", "Um robô cozinheiro", "Uma ilha misteriosa", "Um castelo flutuante", "Um veículo do futuro"];
// Pares próximos: a palavra do impostor faz sentido, mas não é igual à do grupo.
const IMPOSTOR_PAIRS = [
  ["Carro", "Caminhonete"], ["Gato", "Tigre"], ["Cachorro", "Lobo"],
  ["Bolo", "Torta"], ["Praia", "Piscina"], ["Foguete", "Avião"],
  ["Castelo", "Palácio"], ["Bicicleta", "Motocicleta"], ["Maçã", "Pera"],
  ["Cadeira", "Poltrona"], ["Navio", "Barco"], ["Leão", "Leopardo"],
  ["Café", "Chá"], [" violão", "Guitarra"], ["Floresta", "Selva"],
  ["Ônibus", "Van"], ["Sorvete", "Milk-shake"], ["Computador", "Notebook"],
  ["Abelha", "Vespa"], ["Tênis", "Chuteira"]
];
function code() { return crypto.randomBytes(3).toString("hex").toUpperCase(); }
function publicRoom(room) {
  return { code:room.code, phase:room.phase, hostId:room.hostId, mode:room.mode,
    secondsLeft:room.secondsLeft,
    players:[...room.players.values()].map(p=>({id:p.id,name:p.name,submitted:p.submitted,score:p.score})),
    submittedCount:[...room.players.values()].filter(p=>p.submitted).length };
}
function emitRoom(room) { io.to(room.code).emit("room:update", publicRoom(room)); }
function stopTimer(room) { if(room.timer) clearInterval(room.timer); room.timer=null; }
function finishDrawing(room) {
  stopTimer(room);
  const entries=[...room.players.values()].filter(p=>p.submitted);
  const shuffled=[...entries].sort(()=>Math.random()-.5);
  room.gallery=shuffled.map((p,i)=>({id:`art-${i+1}`,ownerId:p.id,authorLabel:`Artista ${i+1}`,strokes:p.strokes}));
  if(room.mode==="impostor") {
    room.phase="impostor-voting";
    io.to(room.code).emit("impostor:gallery",room.gallery.map(a=>({id:a.id,ownerId:a.ownerId,authorName:room.players.get(a.ownerId)?.name||"Artista",strokes:a.strokes})));
  } else {
    room.phase="voting";
    io.to(room.code).emit("gallery:show",room.gallery.map(a=>({id:a.id,strokes:a.strokes})));
  }
  emitRoom(room);
}
function finishNormalVoting(room) {
  room.phase="results"; const counts={};
  for(const vote of room.votes.values()) counts[vote]=(counts[vote]||0)+1;
  const ranked=room.gallery.map(a=>({id:a.id,votes:counts[a.id]||0,ownerId:a.ownerId})).sort((a,b)=>b.votes-a.votes);
  ranked.forEach((r,i)=>{const p=room.players.get(r.ownerId);if(p)p.score+=i===0?3:(i===1?2:1);});
  io.to(room.code).emit("results:show",ranked.map((r,i)=>({place:i+1,votes:r.votes,name:room.players.get(r.ownerId)?.name||"Jogador",score:room.players.get(r.ownerId)?.score||0})));
  emitRoom(room);
}
function finishImpostorVoting(room) {
  room.phase="impostor-guess";
  const counts={}; for(const suspectId of room.votes.values()) counts[suspectId]=(counts[suspectId]||0)+1;
  const impostor=room.players.get(room.impostorId);
  const highestVoteCount=Math.max(0,...Object.values(counts));
  const caught=highestVoteCount>0&&(counts[room.impostorId]||0)===highestVoteCount;
  for(const [voterId,suspectId] of room.votes) {
    const voter=room.players.get(voterId); if(voter && suspectId===room.impostorId) voter.score+=2;
  }
  if(impostor && !caught) impostor.score+=3;
  room.impostorCaught=caught;
  room.impostorVoteCounts=counts;
  io.to(room.code).emit("impostor:guess-wait");
  if(impostor) io.to(impostor.id).emit("impostor:guess-request");
  else finishImpostorResults(room, "", false);
}
function finishImpostorResults(room, guess, correct) {
  room.phase="results";
  const impostor=room.players.get(room.impostorId);
  if(correct && impostor) impostor.score+=5;
  const votes=[...room.players.values()].map(p=>({name:p.name,votes:room.impostorVoteCounts?.[p.id]||0,isImpostor:p.id===room.impostorId,score:p.score})).sort((a,b)=>b.votes-a.votes);
  io.to(room.code).emit("impostor:results",{impostorName:impostor?.name||"Impostor",realTopic:room.topic,impostorTopic:room.impostorTopic,caught:room.impostorCaught,guess,correct,votes});
  emitRoom(room);
}

io.on("connection",socket=>{
  socket.on("room:create",({name},cb)=>{
    const roomCode=code(), player={id:socket.id,name:String(name||"Artista").slice(0,20),submitted:false,strokes:[],score:0};
    const room={code:roomCode,hostId:socket.id,players:new Map([[socket.id,player]]),phase:"lobby",mode:"classic",topic:null,impostorTopic:null,impostorId:null,secondsLeft:0,timer:null,gallery:[],votes:new Map()};
    rooms.set(roomCode,room);socket.join(roomCode);socket.data.room=roomCode;cb?.({ok:true,room:publicRoom(room)});emitRoom(room);
  });
  socket.on("room:join",({code:raw,name},cb)=>{
    const room=rooms.get(String(raw||"").toUpperCase());
    if(!room)return cb?.({ok:false,error:"Sala não encontrada."});
    if(room.phase!=="lobby")return cb?.({ok:false,error:"A partida já começou."});
    if(room.players.size>=8)return cb?.({ok:false,error:"A sala está cheia (máximo 8)."});
    const player={id:socket.id,name:String(name||"Artista").slice(0,20),submitted:false,strokes:[],score:0};
    room.players.set(socket.id,player);socket.join(room.code);socket.data.room=room.code;cb?.({ok:true,room:publicRoom(room)});emitRoom(room);
  });
  socket.on("room:set-mode",({mode},cb)=>{
    const room=rooms.get(socket.data.room);
    if(!room||room.hostId!==socket.id||room.phase!=="lobby")return cb?.({ok:false,error:"Somente o anfitrião pode alterar o modo."});
    if(!["classic","impostor"].includes(mode))return cb?.({ok:false,error:"Modo inválido."});
    room.mode=mode;emitRoom(room);cb?.({ok:true});
  });
  socket.on("game:start",cb=>{
    const room=rooms.get(socket.data.room);
    if(!room||room.hostId!==socket.id)return cb?.({ok:false,error:"Somente o anfitrião pode iniciar."});
    if(room.phase!=="lobby"||room.players.size<2)return cb?.({ok:false,error:"São necessários pelo menos 2 jogadores."});
    if(room.mode==="impostor"&&room.players.size<3)return cb?.({ok:false,error:"O modo Impostor precisa de pelo menos 3 jogadores."});
    room.phase="drawing";room.secondsLeft=90;room.players.forEach(p=>{p.submitted=false;p.strokes=[];});room.votes.clear();room.gallery=[];
    if(room.mode==="impostor") {
      const pair=IMPOSTOR_PAIRS[Math.floor(Math.random()*IMPOSTOR_PAIRS.length)];
      const impostor=[...room.players.values()][Math.floor(Math.random()*room.players.size)];
      room.topic=pair[0].trim();room.impostorTopic=pair[1].trim();room.impostorId=impostor.id;
      for(const p of room.players.values()) io.to(p.id).emit("game:started",{mode:"impostor",secondsLeft:room.secondsLeft});
      for(const p of room.players.values()) io.to(p.id).emit("game:secret-topic",{topic:p.id===room.impostorId?room.impostorTopic:room.topic,isImpostor:p.id===room.impostorId});
    } else {
      room.topic=WORDS[Math.floor(Math.random()*WORDS.length)];room.impostorTopic=null;room.impostorId=null;
      io.to(room.code).emit("game:started",{mode:"classic",topic:room.topic,secondsLeft:room.secondsLeft});
    }
    emitRoom(room);
    room.timer=setInterval(()=>{room.secondsLeft--;io.to(room.code).emit("timer:update",room.secondsLeft);if(room.secondsLeft<=0)finishDrawing(room);},1000);
    cb?.({ok:true});
  });
  socket.on("drawing:stroke",stroke=>{
    const room=rooms.get(socket.data.room),player=room?.players.get(socket.id);
    if(!room||room.phase!=="drawing"||!player||player.submitted)return;
    if(!stroke||!Array.isArray(stroke.points)||stroke.points.length>300)return;
    player.strokes.push({color:String(stroke.color||"#222222").slice(0,20),size:Math.max(1,Math.min(30,Number(stroke.size)||4)),points:stroke.points.slice(0,300).map(p=>({x:Math.max(0,Math.min(1,Number(p.x)||0)),y:Math.max(0,Math.min(1,Number(p.y)||0))}))});
  });
  socket.on("drawing:submit",cb=>{
    const room=rooms.get(socket.data.room),player=room?.players.get(socket.id);
    if(!room||room.phase!=="drawing"||!player)return cb?.({ok:false});
    player.submitted=true;emitRoom(room);if([...room.players.values()].every(p=>p.submitted))finishDrawing(room);cb?.({ok:true});
  });
  socket.on("vote:cast",({artId},cb)=>{
    const room=rooms.get(socket.data.room);if(!room||room.phase!=="voting"||room.votes.has(socket.id))return cb?.({ok:false,error:"Voto não disponível."});
    const art=room.gallery.find(a=>a.id===artId);if(!art||art.ownerId===socket.id)return cb?.({ok:false,error:"Você não pode votar no próprio desenho."});
    room.votes.set(socket.id,artId);cb?.({ok:true});if(room.votes.size>=room.players.size)finishNormalVoting(room);
  });
  socket.on("impostor:vote",({suspectId},cb)=>{
    const room=rooms.get(socket.data.room);if(!room||room.phase!=="impostor-voting"||room.votes.has(socket.id))return cb?.({ok:false,error:"Voto não disponível."});
    if(!room.players.has(suspectId)||suspectId===socket.id)return cb?.({ok:false,error:"Escolha outro participante."});
    room.votes.set(socket.id,suspectId);cb?.({ok:true});if(room.votes.size>=room.players.size)finishImpostorVoting(room);
  });
  socket.on("impostor:guess",({guess},cb)=>{
    const room=rooms.get(socket.data.room);
    if(!room||room.phase!=="impostor-guess"||room.impostorId!==socket.id)return cb?.({ok:false,error:"Palpite indisponível."});
    const clean=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
    const correct=clean(guess)===clean(room.topic);
    cb?.({ok:true,correct});finishImpostorResults(room,String(guess||"").slice(0,50),correct);
  });
  socket.on("game:next",cb=>{
    const room=rooms.get(socket.data.room);if(!room||room.hostId!==socket.id||room.phase!=="results")return cb?.({ok:false});
    room.phase="lobby";room.topic=null;room.impostorTopic=null;room.impostorId=null;room.impostorCaught=false;room.impostorVoteCounts={};room.gallery=[];room.votes.clear();room.players.forEach(p=>{p.submitted=false;p.strokes=[];});emitRoom(room);io.to(room.code).emit("game:back-to-lobby");cb?.({ok:true});
  });
  socket.on("disconnect",()=>{
    const room=rooms.get(socket.data.room);if(!room)return;room.players.delete(socket.id);room.votes.delete(socket.id);
    if(room.hostId===socket.id)room.hostId=room.players.keys().next().value;
    if(room.players.size===0){stopTimer(room);rooms.delete(room.code);}else{if(room.phase==="drawing"&&[...room.players.values()].every(p=>p.submitted))finishDrawing(room);emitRoom(room);}
  });
});
const PORT=process.env.PORT||3000;server.listen(PORT,()=>console.log(`Duelo de Desenho em http://localhost:${PORT}`));
