import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

/* =========================================================
   NICOLE'S WORLD: CITY LIFE
   A modular, procedural city scene.
   ========================================================= */

const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const rand = (a=0,b=1)=>a+Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const lerp = (a,b,t)=>a+(b-a)*t;

const COLORS = {
  grass:[0x3e9f55,0x52b85e,0x2d8848,0x6bc66b],
  building:[0xf3a6a6,0xf4c36a,0x79b7e6,0x8fcfba,0xb28ee0,0xe77d59,0xe7df9a,0xf3f3ef],
  roof:[0x5d526c,0x6c6472,0x3e5861,0x805c50],
  car:[0xe94b4b,0x3e78d4,0xf2b33d,0x44a66c,0x8e5bc2,0xf0f0f0,0x303945],
  clothes:[0xe75d67,0x4b8bd8,0xf2a33a,0x45ad79,0xa56ad8,0xf1d15a,0xef8c5a,0x5b6672],
  hair:[0x211b22,0x54372a,0x8b5a35,0x342c55,0xb85b3d]
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x82d3d6);
scene.fog = new THREE.Fog(0x82d3d6, 110, 360);

const camera = new THREE.PerspectiveCamera(64,innerWidth/innerHeight,.05,700);
camera.position.set(0,4,7);

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
$("game").appendChild(renderer.domElement);

window.addEventListener("resize",()=>{
 camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight);
});

const hemi = new THREE.HemisphereLight(0xd8ffff,0x42624b,2.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d4,3.0);
sun.position.set(70,120,40); sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-140;sun.shadow.camera.right=140;sun.shadow.camera.top=140;sun.shadow.camera.bottom=-140;
sun.shadow.camera.far=350; scene.add(sun);

/* Sky: big dome + clouds */
const sky = new THREE.Mesh(
 new THREE.SphereGeometry(450,32,20),
 new THREE.MeshBasicMaterial({color:0x82d3d6,side:THREE.BackSide})
); scene.add(sky);

function cloud(x,y,z,s=1){
 const g=new THREE.Group();
 const m=new THREE.MeshLambertMaterial({color:0xffffff,transparent:true,opacity:.78});
 for(let i=0;i<5;i++){
   const p=new THREE.Mesh(new THREE.SphereGeometry(rand(1.5,2.8)*s,12,8),m);
   p.position.set((i-2)*1.8*s,Math.sin(i)*.4*s,rand(-.5,.5)*s);
   g.add(p);
 }
 g.position.set(x,y,z); scene.add(g); return g;
}
for(let i=0;i<14;i++) cloud(rand(-180,180),rand(55,90),rand(-180,180),rand(.7,1.5));

/* Materials */
const mats = new Map();
function mat(color,opts={}){
 const key=String(color)+JSON.stringify(opts);
 if(mats.has(key)) return mats.get(key);
 const m=new THREE.MeshStandardMaterial({color,...opts});
 mats.set(key,m); return m;
}
function box(w,h,d,color,opts={}){
 const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color,opts));
 o.castShadow=true;o.receiveShadow=true;return o;
}

/* ---------- WORLD / CHUNKED CITY ---------- */
const CHUNK=70;
const ROAD=12;
const activeChunks=new Map();
const staticColliders=[];
const movingCars=[];
const walkers=[];
const animals=[];
const hearts=[];
const trafficLights=[];
let currentChunkKey="";
const player = {
 pos:new THREE.Vector3(0,0,6),
 yaw:0, pitch:.18,
 velY:0, grounded:true,
 speed:7.5,
 group:null,
 nearNPC:null
};

function chunkKey(cx,cz){return `${cx},${cz}`}
function gridCenter(n){return n*CHUNK}

function makeGround(cx,cz){
 const g=new THREE.Group();
 const grass=box(CHUNK,.18,CHUNK,pick(COLORS.grass));
 grass.position.y=-.09;g.add(grass);

 // streets every chunk
 const roadMat=mat(0x454c52,{roughness:1});
 const road1=box(CHUNK,.08,ROAD,roadMat);road1.position.y=.01;g.add(road1);
 const road2=box(ROAD,.08,CHUNK,roadMat);road2.position.y=.012;g.add(road2);

 // sidewalks
 const side=mat(0xd5cdbd,{roughness:1});
 for(const x of [-ROAD/2-2.2,ROAD/2+2.2]){
   const s=box(CHUNK,.13,3.2,side);s.position.set(0,.08,x);g.add(s);
 }
 for(const z of [-ROAD/2-2.2,ROAD/2+2.2]){
   const s=box(3.2,.13,CHUNK,side);s.position.set(z,.08,0);s.rotation.y=Math.PI/2;g.add(s);
 }

 // lane dashes
 const lane=mat(0xf5d26a,{roughness:.8});
 for(let x=-30;x<=30;x+=9){
   const d=box(3,.025,.12,lane);d.position.set(x,.07,0);g.add(d);
 }
 for(let z=-30;z<=30;z+=9){
   const d=box(.12,.025,3,lane);d.position.set(0,.071,z);g.add(d);
 }

 // crosswalks
 const white=mat(0xf6f3e9);
 for(let i=-5;i<=5;i+=2){
   const a=box(.7,.03,5,white);a.position.set(i,.09,ROAD/2+1);g.add(a);
   const b=box(5,.03,.7,white);b.position.set(ROAD/2+1,i);g.add(b);
 }

 g.position.set(cx*CHUNK,0,cz*CHUNK);
 scene.add(g);
 return g;
}

function makeBuilding(x,z,w,d,h,color){
 const g=new THREE.Group();
 const body=box(w,h,d,color,{roughness:.78});
 body.position.y=h/2;g.add(body);

 const roof=box(w+.5,.35,d+.5,pick(COLORS.roof));
 roof.position.y=h+.18;g.add(roof);

 // facade windows, varied warm/cool
 const windowMat=mat(Math.random()<.5?0x6cc7dc:0xffdf7c,{emissive:0x223344,emissiveIntensity:.18,metalness:.15});
 const rows=Math.max(2,Math.floor(h/3.1)), cols=Math.max(2,Math.floor(w/2.5));
 for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
   const ww=.62,hh=.9;
   const win=box(ww,hh,.08,windowMat);
   win.position.set(-w/2+1.25+c*(w-2.5)/Math.max(1,cols-1),1.7+r*2.7,d/2+.045);
   g.add(win);
 }
 // awning / shop at ground level sometimes
 if(Math.random()<.45){
   const aw=box(Math.min(w*.7,5),.22,.8,pick([0xff6b5c,0x36a7a2,0xffcf4e,0x6f7bd9]));
   aw.position.set(0,2.2,d/2+.5);g.add(aw);
 }
 g.position.set(x,0,z);scene.add(g);

 staticColliders.push({minX:x-w/2-0.35,maxX:x+w/2+.35,minZ:z-d/2-.35,maxZ:z+d/2+.35});
}

function addTree(x,z,scale=1){
 const g=new THREE.Group();
 const trunk=box(.45*scale,2.0*scale,.45*scale,0x7a4e2c);
 trunk.position.y=scale;g.add(trunk);
 const leafMat=mat(pick(COLORS.grass),{roughness:.95});
 for(let i=0;i<4;i++){
   const leaf=new THREE.Mesh(new THREE.SphereGeometry((1.15+Math.random()*.45)*scale,10,8),leafMat);
   leaf.position.set(rand(-.7,.7)*scale,(2.1+Math.random()*.7)*scale+ i*.12,rand(-.7,.7)*scale);
   leaf.castShadow=true;g.add(leaf);
 }
 g.position.set(x,0,z);scene.add(g);
}
function addBush(x,z,s=1){
 const m=mat(pick(COLORS.grass));
 const g=new THREE.Group();
 for(let i=0;i<4;i++){
   const b=new THREE.Mesh(new THREE.SphereGeometry(rand(.35,.7)*s,9,7),m);
   b.position.set(rand(-.5,.5)*s,rand(.25,.6)*s,rand(-.5,.5)*s);g.add(b);
 }
 g.position.set(x,0,z);scene.add(g);
}
function addLamp(x,z){
 const g=new THREE.Group();
 const pole=box(.12,3.7,.12,0x36434b);pole.position.y=1.85;g.add(pole);
 const head=box(.65,.18,.35,0xffe7a0,{emissive:0xffc84d,emissiveIntensity:.5});
 head.position.set(0,3.7,0);g.add(head);
 g.position.set(x,0,z);scene.add(g);
}
function addSign(x,z,rot=0){
 const pole=box(.08,2.0,.08,0x68737a);pole.position.y=1;pole.position.set(x,1,z);
 scene.add(pole);
 const sign=box(.65,.65,.07,pick([0x3b75d4,0xe94d4d,0xffc83d]));
 sign.position.set(x,2.05,z);sign.rotation.y=rot;scene.add(sign);
}
function addRoundabout(x,z){
 const island=new THREE.Mesh(new THREE.CylinderGeometry(7,7,.28,48),mat(0x3e9f55));
 island.position.set(x,.14,z);island.receiveShadow=true;scene.add(island);
 const curb=new THREE.Mesh(new THREE.TorusGeometry(7,.15,8,48),mat(0xe8e0d0));
 curb.rotation.x=Math.PI/2;curb.position.set(x,.32,z);scene.add(curb);
 for(let i=0;i<9;i++) addBush(x+Math.cos(i*.7)*4.2,z+Math.sin(i*.7)*4.2,.8);
}

/* A river follows chunk rows around the center. Bridges are placed over it. */
function addRiver(){
 const river=new THREE.Mesh(
  new THREE.PlaneGeometry(900,32),
  new THREE.MeshStandardMaterial({color:0x38a9c7,roughness:.18,metalness:.1})
 );
 river.rotation.x=-Math.PI/2;river.position.set(0,.02,95);scene.add(river);
 const bank=mat(0x5bb55c);
 for(const s of [-1,1]){
   const b=box(900,.2,5,bank);b.position.set(0,.1,95+s*18);scene.add(b);
 }
}
function addBridge(z){
 const deck=box(34,.7,42,0x555d64);deck.position.set(0,.65,z);scene.add(deck);
 for(let i=-15;i<=15;i+=5){
   const stripe=box(2,.05,34,0xf2e6b8);stripe.position.set(i,.99,z);scene.add(stripe);
 }
 for(const side of [-1,1]){
   for(let i=-14;i<=14;i+=4){
     const post=box(.2,1.4,.2,0x38424a);post.position.set(i,1.5,z+side*19);scene.add(post);
   }
 }
}

/* Roundabout, river and bridges are permanent landmarks. */
addRiver();
addRoundabout(0,0);
addBridge(95);

/* ---------- CHUNK CONTENT ---------- */
function buildChunk(cx,cz){
 const key=chunkKey(cx,cz);
 if(activeChunks.has(key)) return;
 const group=makeGround(cx,cz);
 activeChunks.set(key,group);

 const ox=cx*CHUNK,oz=cz*CHUNK;
 // Dense blocks: buildings packed around streets.
 for(const sx of [-1,1]){
   for(const sz of [-1,1]){
     const count=5+Math.floor(Math.random()*3);
     for(let i=0;i<count;i++){
       const w=rand(8,15),d=rand(8,15),h=rand(7,25);
       const x=ox+sx*rand(13,28),z=oz+sz*rand(13,28);
       makeBuilding(x,z,w,d,h,pick(COLORS.building));
     }
   }
 }
 for(let i=0;i<10;i++){
   addTree(ox+rand(-30,30),oz+rand(-30,30),rand(.7,1.15));
 }
 for(let i=0;i<8;i++) addBush(ox+rand(-30,30),oz+rand(-30,30),rand(.7,1.25));
 for(let i=0;i<4;i++) addLamp(ox+pick([-8,8]),oz+rand(-28,28));
 addSign(ox+pick([-8,8]),oz+pick([-26,26]),Math.random()*Math.PI);
}

/* Keep a 5x5 city grid alive around the player. */
function updateChunks(){
 const cx=Math.floor(player.pos.x/CHUNK),cz=Math.floor(player.pos.z/CHUNK);
 const keep=new Set();
 for(let dx=-2;dx<=2;dx++) for(let dz=-2;dz<=2;dz++){
   const k=chunkKey(cx+dx,cz+dz);keep.add(k);buildChunk(cx+dx,cz+dz);
 }
 for(const [k,g] of activeChunks){
   if(!keep.has(k)){
     scene.remove(g);activeChunks.delete(k);
   }
 }
}

/* ---------- HUMANOIDS ---------- */
function createHuman(opts={}){
 const g=new THREE.Group();
 const skin=opts.skin||pick([0xf1c7aa,0xb87550,0x7c4634,0xe0a17e]);
 const shirt=opts.shirt||pick(COLORS.clothes);
 const pants=opts.pants||pick([0x25354a,0x4e5662,0x2e3141,0x8e4c54]);
 const hairC=opts.hair||pick(COLORS.hair);
 const scale=opts.scale||1;

 const torso=box(.62,.82,.38,shirt);torso.position.y=1.05;g.add(torso);
 const neck=box(.18,.16,.18,skin);neck.position.y=1.52;g.add(neck);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.33,14,12),mat(skin));
 head.position.y=1.83;head.castShadow=true;g.add(head);

 const hair=new THREE.Mesh(new THREE.SphereGeometry(.36,14,10),mat(hairC));
 hair.position.set(0,2.01,0);hair.scale.set(1,.72,1);hair.castShadow=true;g.add(hair);

 const armMat=mat(skin), legMat=mat(pants);
 const arms=[],legs=[];
 for(const side of [-1,1]){
   const arm=box(.16,.72,.17,armMat);arm.position.set(side*.43,1.08,0);arm.userData.baseRot=.08*side;g.add(arm);arms.push(arm);
   const leg=box(.2,.78,.2,legMat);leg.position.set(side*.17,.39,0);g.add(leg);legs.push(leg);
   const shoe=box(.26,.14,.48,0x2a2830);shoe.position.set(side*.17,.07,-.09);g.add(shoe);
 }
 g.scale.setScalar(scale);
 g.userData.parts={arms,legs};
 g.userData.walkT=Math.random()*10;
 g.userData.height=2.0*scale;
 return g;
}
function animateHuman(g,dt,moving){
 const p=g.userData.parts;if(!p)return;
 if(moving){
   g.userData.walkT+=dt*9;
   const s=Math.sin(g.userData.walkT)*.55;
   p.legs[0].rotation.x=s;p.legs[1].rotation.x=-s;
   p.arms[0].rotation.x=-s*.65;p.arms[1].rotation.x=s*.65;
 }else{
   p.legs[0].rotation.x=0;p.legs[1].rotation.x=0;
   p.arms[0].rotation.x=0;p.arms[1].rotation.x=0;
 }
}

function createNPC(){
 const female=Math.random()<.5;
 const g=createHuman({
   shirt:pick(COLORS.clothes),
   pants:female?pick([0x3c3b50,0x5a3e57,0x7a4b4f]):pick([0x273b4f,0x3d4551,0x565c68]),
   hair:pick(COLORS.hair),
   scale:rand(.92,1.04)
 });
 const npc={
   mesh:g,pos:new THREE.Vector3(),target:new THREE.Vector3(),
   speed:rand(1.0,2.0),name:pick(female?["Aisha","Mia","Nia","Zuri","Lena"]:["Jay","Noah","Eli","Sam","Leo"]),
   lines:female?["I love this part of town.","Have you seen the river?","The city feels nice today.","Those flowers are cute."]:
         ["Traffic is crazy today.","I was heading to the bridge.","This neighborhood is my favorite.","Nice weather, huh?"]
 };
 return npc;
}
function spawnNPC(){
 const n=createNPC();
 const a=rand(0,Math.PI*2),r=rand(18,110);
 n.pos.set(player.pos.x+Math.cos(a)*r,0,player.pos.z+Math.sin(a)*r);
 n.target.copy(n.pos);
 scene.add(n.mesh);n.mesh.position.copy(n.pos);
 walkers.push(n);
}
function updateNPCs(dt){
 while(walkers.length<34) spawnNPC();
 for(const n of walkers){
   const dx=n.target.x-n.pos.x,dz=n.target.z-n.pos.z;
   if(Math.hypot(dx,dz)<2){
     const a=Math.random()*Math.PI*2,r=rand(7,24);
     n.target.set(n.pos.x+Math.cos(a)*r,0,n.pos.z+Math.sin(a)*r);
   }
   const v=new THREE.Vector3(dx,0,dz);
   if(v.length()>0.1){
     v.normalize();n.pos.addScaledVector(v,n.speed*dt);
     n.mesh.rotation.y=Math.atan2(v.x,-v.z);
     animateHuman(n.mesh,dt,true);
   }else animateHuman(n.mesh,dt,false);
   n.mesh.position.copy(n.pos);
 }
}

/* ---------- PLAYER ---------- */
player.group=createHuman({shirt:0x3db7bd,pants:0xb94f69,hair:0x342c55,scale:1.05});
scene.add(player.group);

function collides(x,z){
 for(const c of staticColliders){
   if(x>c.minX && x<c.maxX && z>c.minZ && z<c.maxZ) return true;
 }
 return false;
}
function movePlayer(dx,dz){
 const nx=player.pos.x+dx,nz=player.pos.z+dz;
 if(!collides(nx,player.pos.z)) player.pos.x=nx;
 if(!collides(player.pos.x,nz)) player.pos.z=nz;
}

/* ---------- CARS / TRAFFIC ---------- */
function createCar(){
 const g=new THREE.Group();
 const color=pick(COLORS.car);
 const body=box(2.0,.65,4.0,color,{roughness:.6});body.position.y=.62;g.add(body);
 const roof=box(1.55,.6,1.85,color);roof.position.set(0,1.05,.05);g.add(roof);
 const glass=mat(0x233e4a,{roughness:.2,metalness:.2});
 const windshield=box(1.35,.42,.06,glass);windshield.position.set(0,1.18,-.9);g.add(windshield);
 const rear=box(1.35,.42,.06,glass);rear.position.set(0,1.18,.92);g.add(rear);
 for(const x of [-.82,.82]) for(const z of [-1.25,1.25]){
   const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,.22,16),mat(0x20252a));
   wheel.rotation.z=Math.PI/2;wheel.position.set(x,.38,z);g.add(wheel);
 }
 const light=mat(0xfff2c0,{emissive:0xffd24d,emissiveIntensity:.5});
 for(const x of [-.55,.55]){const l=box(.25,.18,.08,light);l.position.set(x,.72,-2.02);g.add(l)}
 return g;
}
function spawnCar(){
 const g=createCar();
 const axis=Math.random()<.5?"x":"z";
 const sign=Math.random()<.5?-1:1;
 const car={mesh:g,axis,sign,speed:rand(5,10)};
 if(axis==="x"){car.mesh.position.set(player.pos.x+sign*rand(60,130),.0,Math.round(player.pos.z/CHUNK)*CHUNK+pick([-4,4]));car.mesh.rotation.y=sign>0?Math.PI/2:-Math.PI/2}
 else {car.mesh.position.set(Math.round(player.pos.x/CHUNK)*CHUNK+pick([-4,4]),.0,player.pos.z+sign*rand(60,130));car.mesh.rotation.y=sign>0?0:Math.PI}
 scene.add(g);movingCars.push(car);
}
function updateCars(dt){
 while(movingCars.length<14)spawnCar();
 for(const c of movingCars){
   if(c.axis==="x") c.mesh.position.x+=c.sign*c.speed*dt;
   else c.mesh.position.z+=c.sign*c.speed*dt;
   if(Math.abs(c.mesh.position.x-player.pos.x)>190 || Math.abs(c.mesh.position.z-player.pos.z)>190){
     c.mesh.position.x=player.pos.x+(c.axis==="x"?c.sign*130:pick([-6,6]));
     c.mesh.position.z=player.pos.z+(c.axis==="z"?c.sign*130:pick([-6,6]));
   }
 }
}

/* ---------- TRAFFIC LIGHTS ---------- */
function addTrafficLight(x,z,rot=0){
 const g=new THREE.Group();
 const pole=box(.12,4,.12,0x30363b);pole.position.y=2;g.add(pole);
 const housing=box(.5,1.3,.3,0x25292c);housing.position.set(0,3.4,0);g.add(housing);
 const colors=[0xff3f4f,0xffd447,0x45dc68];
 colors.forEach((c,i)=>{
   const l=new THREE.Mesh(new THREE.SphereGeometry(.12,12,8),mat(c,{emissive:c,emissiveIntensity:.8}));
   l.position.set(0,3.8-i*.38,.18);g.add(l);
 });
 g.position.set(x,0,z);g.rotation.y=rot;scene.add(g);trafficLights.push(g);
}
for(const p of [[-7,-7,0],[7,7,Math.PI],[7,-7,Math.PI/2],[-7,7,-Math.PI/2]]) addTrafficLight(...p);

/* ---------- ANIMALS ---------- */
function createDog(){
 const g=new THREE.Group();
 const fur=mat(pick([0x8b5a3c,0xe0b37d,0x47464a,0xf1e5d0]));
 const body=new THREE.Mesh(new THREE.SphereGeometry(.5,12,9),fur);body.scale.set(1.35,.75,.75);body.position.y=.55;g.add(body);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.35,12,9),fur);head.position.set(0,.75,-.62);g.add(head);
 for(const x of [-.28,.28]) for(const z of [-.32,.32]){
   const leg=box(.13,.55,.13,fur);leg.position.set(x,.28,z);g.add(leg);
 }
 const ear=box(.14,.28,.12,fur);ear.position.set(-.22,.98,-.63);ear.rotation.z=-.5;g.add(ear);
 const ear2=ear.clone();ear2.position.x=.22;ear2.rotation.z=.5;g.add(ear2);
 return g;
}
function createCat(){
 const g=createDog();g.scale.set(.65,.65,.65);
 g.children.forEach(c=>{if(c.material)c.material=mat(pick([0xd47b55,0x626873,0xf1c7a5,0x26262a]))});
 return g;
}
function spawnAnimal(){
 const dog=Math.random()<.58;
 const mesh=dog?createDog():createCat();
 const a={mesh,pos:new THREE.Vector3(),target:new THREE.Vector3(),speed:rand(.7,1.6)};
 const ang=rand(0,Math.PI*2),r=rand(10,90);
 a.pos.set(player.pos.x+Math.cos(ang)*r,0,player.pos.z+Math.sin(ang)*r);
 a.target.copy(a.pos);scene.add(mesh);animals.push(a);
}
function updateAnimals(dt){
 while(animals.length<16)spawnAnimal();
 for(const a of animals){
   if(a.pos.distanceTo(a.target)<1.4){
     const t=Math.random()*Math.PI*2;
     a.target.set(a.pos.x+Math.cos(t)*rand(5,18),0,a.pos.z+Math.sin(t)*rand(5,18));
   }
   const v=new THREE.Vector3().subVectors(a.target,a.pos);v.y=0;
   if(v.length()>.1){
     v.normalize();a.pos.addScaledVector(v,a.speed*dt);a.mesh.rotation.y=Math.atan2(v.x,-v.z);
     a.mesh.position.y=Math.abs(Math.sin(performance.now()*.01))*0.04;
   }
   a.mesh.position.x=a.pos.x;a.mesh.position.z=a.pos.z;
 }
}

/* ---------- BIRDS ---------- */
const birds=[];
function createBird(){
 const g=new THREE.Group();
 const body=new THREE.Mesh(new THREE.SphereGeometry(.18,8,6),mat(0x343a45));g.add(body);
 for(const s of [-1,1]){
   const wing=new THREE.Mesh(new THREE.PlaneGeometry(.5,.22),mat(0x56606a,{side:THREE.DoubleSide}));
   wing.position.x=s*.27;wing.rotation.z=s*.18;g.add(wing);
 }
 return g;
}
for(let i=0;i<20;i++){
 const b={mesh:createBird(),angle:rand(0,6.28),r:rand(30,130),y:rand(18,35),speed:rand(.5,1.2),phase:rand(0,6.28)};
 scene.add(b.mesh);birds.push(b);
}
function updateBirds(dt){
 for(const b of birds){
   b.angle+=b.speed*dt*.08;
   b.mesh.position.set(player.pos.x+Math.cos(b.angle)*b.r,b.y+Math.sin(b.phase+performance.now()*.001)*1.3,player.pos.z+Math.sin(b.angle)*b.r);
   b.mesh.rotation.y=-b.angle;
   const flap=Math.sin(performance.now()*.015+b.phase)*.7;
   b.mesh.children[1].rotation.z=-.18-flap;
   b.mesh.children[2].rotation.z=.18+flap;
 }
}

/* ---------- HEART COLLECTIBLES ---------- */
function heartShape(){
 const s=new THREE.Shape();
 s.moveTo(0,.25);s.bezierCurveTo(-.6,.8,-1.1,.1,0,-.6);s.bezierCurveTo(1.1,.1,.6,.8,0,.25);
 const geo=new THREE.ExtrudeGeometry(s,{depth:.18,bevelEnabled:true,bevelSize:.04,bevelThickness:.04});
 const m=new THREE.MeshStandardMaterial({color:0xff4e72,emissive:0x6e0d28,emissiveIntensity:.35});
 const h=new THREE.Mesh(geo,m);h.scale.set(.55,.55,.55);return h;
}
for(let i=0;i<20;i++){
 const h=heartShape();const a=rand(0,6.28),r=rand(15,125);
 h.position.set(Math.cos(a)*r,.9,Math.sin(a)*r);scene.add(h);
 hearts.push({mesh:h,phase:rand(0,6.28),got:false});
}
$("heartTotal").textContent=hearts.length;
let heartCount=0;

/* ---------- CAMERA + CONTROLS ---------- */
const keys={};
window.addEventListener("keydown",e=>{
 keys[e.key.toLowerCase()]=true;
 if(e.key===" "){e.preventDefault();jump();}
 if(e.key.toLowerCase()==="e")talk();
});
window.addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);

let joy={x:0,y:0},joyOn=false,joyCenter={x:0,y:0};
const joyBase=$("joyBase"),joyKnob=$("joyKnob");
function setJoy(x,y){
 const max=48,len=Math.hypot(x,y);if(len>max){x=x/len*max;y=y/len*max}
 joy.x=x/max;joy.y=y/max;
 joyKnob.style.transform=`translate(calc(-50% + ${x}px),calc(-50% + ${y}px))`;
}
$("joystick").addEventListener("touchstart",e=>{
 e.preventDefault();joyOn=true;const r=$("joystick").getBoundingClientRect();
 joyCenter={x:r.left+r.width/2,y:r.top+r.height/2};setJoy(0,0);
},{passive:false});
window.addEventListener("touchmove",e=>{
 if(!joyOn)return;
 const t=[...e.touches].find(t=>Math.hypot(t.clientX-joyCenter.x,t.clientY-joyCenter.y)<100)||e.touches[0];
 setJoy(t.clientX-joyCenter.x,t.clientY-joyCenter.y);
},{passive:false});
window.addEventListener("touchend",()=>{joyOn=false;setJoy(0,0)});

let lookOn=false,lastX=0,lastY=0;
renderer.domElement.addEventListener("pointerdown",e=>{
 if(e.pointerType==="mouse" && e.button!==0)return;
 lookOn=true;lastX=e.clientX;lastY=e.clientY;
});
window.addEventListener("pointermove",e=>{
 if(!lookOn)return;
 const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;
 player.yaw-=dx*.005;
 player.pitch=clamp(player.pitch-dy*.003,-.2,.65);
});
window.addEventListener("pointerup",()=>lookOn=false);

function jump(){if(player.grounded){player.velY=6.5;player.grounded=false}}
$("jump").addEventListener("click",jump);

function nearestNPC(){
 let best=null,bd=3.0;
 for(const n of walkers){const d=n.pos.distanceTo(player.pos);if(d<bd){bd=d;best=n}}
 return best;
}
$("talk").addEventListener("click",talk);
$("closeDialogue").addEventListener("click",()=>$("dialogue").classList.add("hidden"));
function talk(){
 const n=nearestNPC();if(!n)return;
 $("speaker").textContent=n.name;
 $("dialogueText").textContent=pick(n.lines);
 $("dialogue").classList.remove("hidden");
}

/* ---------- MUSIC ---------- */
let audioCtx=null,musicTimer=null;
function startMusic(){
 if(audioCtx){if(audioCtx.state==="suspended")audioCtx.resume();return}
 audioCtx=new (window.AudioContext||window.webkitAudioContext)();
 const master=audioCtx.createGain();master.gain.value=.055;master.connect(audioCtx.destination);
 const notes=[261.63,329.63,392,493.88,392,329.63,293.66,349.23];
 let i=0;
 musicTimer=setInterval(()=>{
   if(!audioCtx)return;
   const o=audioCtx.createOscillator(),g=audioCtx.createGain();
   o.type="sine";o.frequency.value=notes[i++%notes.length];
   g.gain.setValueAtTime(0,audioCtx.currentTime);
   g.gain.linearRampToValueAtTime(.12,audioCtx.currentTime+.15);
   g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+1.5);
   o.connect(g);g.connect(master);o.start();o.stop(audioCtx.currentTime+1.6);
 },900);
}

/* ---------- MAIN LOOP ---------- */
let started=false;
const clock=new THREE.Clock();
function update(dt){
 const keyboardX=(keys["d"]||keys["arrowright"]?1:0)-(keys["a"]||keys["arrowleft"]?1:0);
 const keyboardY=(keys["s"]||keys["arrowdown"]?1:0)-(keys["w"]||keys["arrowup"]?1:0);
 let mx=keyboardX+joy.x,my=keyboardY+joy.y;
 const mag=Math.hypot(mx,my); if(mag>1){mx/=mag;my/=mag}
 const moving=mag>.08;
 if(moving){
   const forward=new THREE.Vector3(Math.sin(player.yaw),0,Math.cos(player.yaw));
   const right=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));
   const dir=forward.clone().multiplyScalar(my).add(right.multiplyScalar(mx)).normalize();
   movePlayer(dir.x*player.speed*dt,dir.z*player.speed*dt);
   player.group.rotation.y=Math.atan2(dir.x,-dir.z);
 }
 // jump physics
 player.velY-=16*dt;player.pos.y+=player.velY*dt;
 if(player.pos.y<=0){player.pos.y=0;player.velY=0;player.grounded=true}
 player.group.position.copy(player.pos);
 animateHuman(player.group,dt,moving);

 // camera orbit behind player
 const target=new THREE.Vector3(player.pos.x,player.pos.y+1.25,player.pos.z);
 const distance=6.3;
 const cp=Math.cos(player.pitch),sp=Math.sin(player.pitch);
 const desired=new THREE.Vector3(
   target.x-Math.sin(player.yaw)*distance*cp,
   target.y+distance*sp,
   target.z-Math.cos(player.yaw)*distance*cp
 );
 camera.position.lerp(desired,.12);
 camera.lookAt(target);

 updateChunks();
 updateNPCs(dt);updateCars(dt);updateAnimals(dt);updateBirds(dt);

 for(const h of hearts){
   if(h.got)continue;
   h.mesh.rotation.y+=dt*1.7;
   h.mesh.position.y=.9+Math.sin(performance.now()*.002+h.phase)*.18;
   if(h.mesh.position.distanceTo(player.pos)<1.5){
     h.got=true;h.mesh.visible=false;heartCount++;
     $("heartCount").textContent=heartCount;
     showMessage("❤️ found a little piece of Nicole's world");
   }
 }
 const n=nearestNPC();player.nearNPC=n;
 $("talk").classList.toggle("hidden",!n);
}
function showMessage(t){
 $("message").textContent=t;$("message").classList.add("show");
 clearTimeout(showMessage.t);showMessage.t=setTimeout(()=>$("message").classList.remove("show"),1800);
}
function loop(){
 requestAnimationFrame(loop);
 const dt=Math.min(clock.getDelta(),.05);
 if(started)update(dt);
 renderer.render(scene,camera);
}
loop();

/* Initial loading */
let load=0;
const steps=["creating streets","painting buildings","planting trees","adding traffic","bringing people to life","adding dogs and cats","putting birds in the sky","finishing the river"];
const timer=setInterval(()=>{
 load++;
 $("barFill").style.width=(load/steps.length*100)+"%";
 $("loadText").textContent=steps[Math.min(load-1,steps.length-1)];
 if(load>=steps.length){clearInterval(timer);$("loading").style.display="none"}
},160);

$("startButton").addEventListener("click",()=>{
 $("start").style.display="none";started=true;startMusic();
 if(audioCtx)audioCtx.resume();
 showMessage("Welcome to Nicole's city ❤️");
});
