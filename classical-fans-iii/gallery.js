'use strict';
const $=s=>document.querySelector(s), canvas=$('#scene'), gl=canvas.getContext('webgl',{antialias:true,alpha:false});
let ctx2=null, softImages={}, softRects=[];
const scale=13, X=x=>(x-270)/scale,Z=z=>(z-160)/scale;
const plazaTheme=3; // Approved C: warm gray, softly diffused horizon.
const rooms=[
 [14,120,168,204],[139,70,168,120],[167,94,352,204],
 [351,15,486,206],[348,203,486,304],[338,300,486,375]
];
const walls=[
 [14,120,14,205],[14,120,138,120],[138,70,138,120],[138,70,163,70],[163,70,163,94],[163,94,351,94],
 [351,15,351,94],[351,15,485,15],[486,15,486,375],[338,375,486,375],[338,303,338,375],
 [338,303,349,303],[349,205,349,303],[14,205,349,205],
 [118,147,118,204],[167,100,167,139],[168,149,168,205],[118,149,168,149],
 [271,147,271,204],[351,139,351,167],[418,139,418,167],
 [417,36,417,95],[420.59,204,460.41,204],
 [340,303,368,303],[409,303,486,303]
];
const extra=[];
const isPlazaEdge=([a,b,c,d])=>b===375&&d===375;
const isRemovedOfficeScreen=([a,b,c,d])=>a===167&&b===100&&c===167&&d===139;
const marks=[
 {n:'入口',x:394,z:343,yaw:0},
 {n:'前厅',x:377,z:257,yaw:0},
 {n:'前厅隔墙背面',x:443,z:174,yaw:Math.PI},
 {n:'东区隔墙正面',x:456,z:61,yaw:-Math.PI/2},
 {n:'东区拱形作品',x:449,z:43,yaw:-Math.PI/2},
 {n:'中厅',x:385,z:184,yaw:0},
 {n:'北侧展区',x:385,z:123,yaw:0},
 {n:'东侧展区',x:454,z:111,yaw:0},
 {n:'长廊',x:330,z:172,yaw:-Math.PI/2},
 {n:'西侧展区',x:203,z:153,yaw:-Math.PI/2},
 {n:'桌区',x:246,z:149,yaw:-0.8},
 {n:'办公室门外',x:148,z:134,yaw:-Math.PI/2}
];
const refs=[
 [384,343,0,'入口'],[378,263,0,'前厅'],[364,234,Math.PI/2,'前台侧面'],[398,133,2.52,'中厅回望'],[383,184,0,'中厅'],
 [381,123,0,'北侧展区'],[452,124,0,'东侧展区'],[453,63,Math.PI,'东侧回望'],[453,131,-2.14,'中央隔墙'],
 [437,156,-Math.PI/2,'横向长廊'],[435,185,-Math.PI/2,'中厅西望'],[307,188,.84,'灰蓝展墙'],[305,114,Math.PI,'花束展墙'],
 [295,116,Math.PI/2,'长廊东望'],[216,170,.8,'桌区东望'],[223,130,-2.38,'桌区西望']
];
let x=marks[0].x,z=marks[0].z,yaw=0,pitch=0,lookYaw=0,lookPitch=0,started=true;
let artItems=[], groups=new Map(), ready=false, drag=null, joy={x:0,z:0},keys=new Set(),focus=null;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const MAX_PITCH=1.14; // same free-view range as Beijing official
const lensFov=ar=>(ar<1?79:62)*Math.PI/180;
const phoneControls=matchMedia('(pointer:coarse),(max-width:799px)');
let levelView=true;
const viewerOpen=()=>$('#detail').open||$('#fieldViewer').open||!$('#map').hidden||!$('#refs').hidden;
function setLevel(b){levelView=b;lookPitch=0;pitch=0;$('#lock').setAttribute('aria-pressed',String(b));$('#lock').textContent=b?'平视已锁':'自由视角';}
$('#lock').onclick=()=>setLevel(!levelView);setLevel(true);
// Actual opening photographs: white painted walls, black recessed skirting, grey polished aggregate and light stone bands.
const wallColor=[.941,.943,.938], wood=[.47,.36,.25],floor=[.635,.642,.647], ceiling=[.69,.688,.67], dark=[.155,.155,.153], strip=[.925,.929,.92];
const floorBands=[];const ceilingDetails=[];const softOverhead=[];const floorY=.008;
function floorBand(a,b,c,d){if(c-a<.08||d-b<.08)return;floorBands.push([a,b,c,d]);box(a,floorY-.002,b,c,floorY,d,[.827,.827,.812],5);}

const put=(key,vs)=>{if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...vs)};
function quad(a,b,c,d,co,key='flat',lit=0){
 let out=[];for(let [p,u,v] of [[a,0,1],[b,1,1],[c,1,0],[a,0,1],[c,1,0],[d,0,0]])out.push(...p,u,v,...co,lit);
 put(key,out);
}
function face(a,b,c,d,co,key='flat',lit=0){quad(a,b,c,d,co,key,lit)}
function box(x1,y1,z1,x2,y2,z2,c,lit=0){
 const a=[X(x1),y1,Z(z1)],b=[X(x2),y1,Z(z1)],cc=[X(x2),y1,Z(z2)],d=[X(x1),y1,Z(z2)];
 const e=[X(x1),y2,Z(z1)],f=[X(x2),y2,Z(z1)],g=[X(x2),y2,Z(z2)],h=[X(x1),y2,Z(z2)];
 const shade=(k)=>c.map(v=>v*k);
 face(a,b,f,e,shade(.99),'flat',lit);face(b,cc,g,f,shade(.96),'flat',lit);face(cc,d,h,g,shade(.98),'flat',lit);face(d,a,e,h,shade(.945),'flat',lit);face(e,f,g,h,shade(1.015),'flat',lit);face(d,cc,b,a,shade(.9),'flat',lit);
}
function slabWall([a,b,c,d],j){
 const lon=Math.min(a,c),lat=Math.min(b,d),h=Math.max(a,c),v=Math.max(b,d),t=(a===c||b===d)?1.15:2;
 const height=j<14?3.88:3.43;
 box(lon-t,0,lat-t,h+t,height,v+t,wallColor,1);
 // No timber skirting in the actual gallery; a dark narrow recessed floor joint.
 box(lon-t-.13,0,lat-t-.13,h+t+.13,.018,v+t+.13,[.14,.146,.145],11);
}
function panel(key,cx,cz,faceDir,w,H,bottom,caption,src,count=1,opts={}){
 const n={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]}[faceDir];
 const right=[n[1],-n[0]],center=[X(cx),Z(cz)]; const p=(u,v,k=0)=>[center[0]+right[0]*u+n[0]*k,v,center[1]+right[1]*u+n[1]*k];
 const a=w/2,y=bottom,depth=opts.depth??(count===1?.034:.012),mounted=count===1&&!opts.flat&&!opts.sign;
 if(mounted&&key!=='east-arch-v3'){
  const sc=opts.shadow||[.697,.701,.697],sc2=opts.shadowSoft||sc.map(v=>Math.min(.94,v+.09)),shadowPlane=opts.shadowPlane??(depth-.025),back=opts.back??(depth-.025);
  // Short offset cast shadow from real overhead track fixtures, and a distinct board/frame side.
  quad(p(-a-.012,y-.044,shadowPlane),p(a+.028,y-.044,shadowPlane),p(a+.028,y+H+.002,shadowPlane),p(-a-.012,y+H+.002,shadowPlane),sc2);
  quad(p(-a+.002,y-.025,shadowPlane+.006),p(a+.017,y-.025,shadowPlane+.006),p(a+.017,y+H+.001,shadowPlane+.006),p(-a+.002,y+H+.001,shadowPlane+.006),sc);
  const c=opts.edge||[.27,.26,.25],side=opts.sideColors||[c,c,c,c];
  quad(p(-a,y,back),p(a,y,back),p(a,y,depth),p(-a,y,depth),side[0].map(v=>v*.72));
  quad(p(a,y,back),p(a,y+H,back),p(a,y+H,depth),p(a,y,depth),side[1].map(v=>v*.83));
  quad(p(-a,y+H,back),p(-a,y,back),p(-a,y,depth),p(-a,y+H,depth),side[2].map(v=>Math.min(.96,v*1.04)));
  quad(p(-a,y+H,back),p(a,y+H,back),p(a,y+H,depth),p(-a,y+H,depth),side[3]);
 }
 quad(p(-a,y,depth),p(a,y,depth),p(a,y+H,depth),p(-a,y+H,depth),[1,1,1],key,0);
 const item={key,point:center,n,right,w,H,y,caption,src,count,depth,sourceType:opts.sourceType,noninteractive:opts.sign||false};artItems.push(item);
 return item;
}
// Plan remains the measured base layout. Opening photographs verify the existing main passages;
// height changes are visual estimates, not newly measured construction dimensions.
rooms.forEach(([a,b,c,d],j)=>{
 box(a,-.08,b,c,0,d,floor,2);
 const low=j===1||j===5, top=low?3.43:3.88;
 box(a,top,b,c,top+.08,d,low?[.90,.906,.90]:ceiling,3);
 if(j<5){const bw=5.1;floorBand(a,b,c,b+bw);floorBand(a,d-bw,c,d);floorBand(a,b+bw,a+bw,d-bw);floorBand(c-bw,b+bw,c,d-bw)}
});
// Light strips visibly cross the grey terrazzo along the freestanding partitions and junctions.
for(const f of [[345,94,356,205],[413.5,35,422.5,205],[166,143,352,152],[166,198.5,349,205],[265.5,147,276.5,204],[351,199,486,208],[351,297,486,304],[351,136,486,142]])floorBand(...f);
box(340,-.066,253,484,.001,303,[.37,.375,.377],2);
box(338,-.066,304,486,.001,375,[.65,.655,.655],7);
box(348,.005,252,486,.014,254,[.69,.70,.70]);
walls.forEach((wall,j)=>{if(!isPlazaEdge(wall)&&!isRemovedOfficeScreen(wall))slabWall(wall,j);});
// The outside is deliberately unlit; only the interior gallery retains its exhibition lighting.
const exteriorWall=[.725,.731,.731];
function exteriorFaceX(xx,a,b,h){quad([X(xx),0,Z(a)],[X(xx),0,Z(b)],[X(xx),h,Z(b)],[X(xx),h,Z(a)],exteriorWall);}
function exteriorFaceZ(zz,a,b,h){quad([X(a),0,Z(zz)],[X(b),0,Z(zz)],[X(b),h,Z(zz)],[X(a),h,Z(zz)],exteriorWall);}
exteriorFaceZ(304.18,339.1,369.14,3.43);exteriorFaceZ(304.19,339.1,350.14,3.88);exteriorFaceZ(304.18,407.86,486.95,3.43);
exteriorFaceX(339.18,304.1,375,3.88);exteriorFaceX(484.82,304.1,375,3.88);
// Full-height mirror next to the three flower paintings; the two original works hang on its right.
const mirror={x:272.22,z0:182.0,z1:203.7,h:3.40};
quad([X(mirror.x),.017,Z(mirror.z1)],[X(mirror.x),.017,Z(mirror.z0)],[X(mirror.x),mirror.h,Z(mirror.z0)],[X(mirror.x),mirror.h,Z(mirror.z1)],[.79,.84,.84],'mirror',10);
for(const z0 of [mirror.z0,mirror.z1-.13])box(mirror.x-.03,.017,z0,mirror.x+.035,mirror.h,z0+.13,[.57,.62,.62]);
// VIEW 1–4 and plan: the dark reception sits in the front-right recess, not in front of the still-life wall.
// Low counter with a thin top; the tall dark finish lies flush against the perimeter, never a freestanding obstruction.
const reception={a:427,b:272,c:481,d:296};
box(reception.a,0,reception.b,reception.c,1.025,reception.d,[.19,.195,.196],4);
box(425.8,1.025,270.8,482.2,1.105,297.2,[.265,.271,.272]);
extra.push([425.8,270.8,482.2,297.2]);
box(484.45,0,256,485.0,2.83,300,[.19,.194,.19],4);
box(476.8,.92,279,484.35,.99,299,[.265,.271,.272]);
box(351,.32,268,361,.43,289,wood);box(353,0,271,357,.35,285,wood);extra.push([351,268,361,289]);
// Entry glazing frame; leave the central opening walkable.
for(const p of [343,368,409,448,481])box(p,.015,300,p+1.25,2.81,304,[.39,.33,.23]);
box(342,2.80,300,483,2.94,304,[.39,.33,.23]);
// Actual bronze-toned glazing, with the central pair of doors left open for walking.
const entrancePanes=[[369.4,377.3],[400.0,408.5]];
const entryGlassZ=302.5;
for(const [a,c] of entrancePanes){
 quad([X(a),.075,Z(entryGlassZ)],[X(c),.075,Z(entryGlassZ)],[X(c),2.79,Z(entryGlassZ)],[X(a),2.79,Z(entryGlassZ)],[.74,.79,.79],'entry-glass',9);
 box(a,.045,302.16,c,.075,302.84,[.53,.48,.38]);
 const m=a<385?c:a;box(m-.25,.045,302.12,m+.25,2.8,302.88,[.54,.49,.39]);
 extra.push([a,301.9,c,303.1]);
}

// Entrance leaf geometry (film reference). Left leaf is fixed; right leaf is hinged at 400/302.9.
const entryDoor={a:377.3,m:388.65,c:400,z:302.9,w:11.35,maxAngle:88*Math.PI/180};
let doorProgress=0,doorTarget=0;
const doorEase=()=>doorProgress*doorProgress*(3-2*doorProgress);
const doorAngle=()=>entryDoor.maxAngle*doorEase();
function entrySegments(){
 const d=entryDoor,t=doorAngle();
 return [[d.a,d.z,d.m,d.z],[d.c,d.z,d.c-d.w*Math.cos(t),d.z-d.w*Math.sin(t)]];
}
function updateEntryDoor(dt){
 const near=Math.abs(x-entryDoor.m)<27&&Math.abs(z-entryDoor.z)<32;
 const hold=Math.abs(x-entryDoor.m)<34&&Math.abs(z-entryDoor.z)<40;
 if(near)doorTarget=1;else if(!hold)doorTarget=0;
 const rate=doorTarget?1/.85:1/1.25;
 doorProgress=clamp(doorProgress+(doorTarget?1:-1)*dt*rate,0,1);
}
function segmentDistance(px,pz,seg){
 const [a,b,c,d]=seg,dx=c-a,dz=d-b,u=clamp(((px-a)*dx+(pz-b)*dz)/(dx*dx+dz*dz),0,1);
 return Math.hypot(px-(a+u*dx),pz-(b+u*dz));
}
function entryDoorBlocks(xx,zz){return entrySegments().some(seg=>segmentDistance(xx,zz,seg)<2.50);}
for(const [tag,a,c] of [['L',entryDoor.a,entryDoor.m],['R',entryDoor.m,entryDoor.c]]){
 const start=groups.get('flat').length, bronze=[.52,.47,.36];
 for(const m of [a,c-.52])box(m,.035,302.7,m+.52,2.8,303.25,bronze);
 box(a,.035,302.7,c,.085,303.25,bronze);box(a,2.73,302.7,c,2.8,303.25,bronze);
 const h=(a+c)/2;box(h-.2,1.0,303.2,h+.2,1.38,303.55,bronze);
 const own=groups.get('flat').splice(start);groups.set('door'+tag+'-metal',own);
 quad([X(a+.52),.085,Z(302.9)],[X(c-.52),.085,Z(302.9)],[X(c-.52),2.73,Z(302.9)],[X(a+.52),2.73,Z(302.9)],[.74,.79,.79],'door'+tag+'-glass',9);
}
const untexturedGroup=key=>key==='flat'||key==='office-glass'||key==='entry-glass'||key==='mirror'||key.startsWith('doorL-')||key.startsWith('doorR-');
box(353,2.85,246,482,3.40,250,wallColor,1);
// White soffits over transitions and free-standing partitions, with the exposed concrete/plenum above.
for(const [a,b,c,d] of [[349,93,486,97],[351,201,486,205],[167,137,351,143],[416,35,420,95],[117,146,122,205]]){
 box(a,3.16,b,c,3.47,d,[.935,.939,.934],1);ceilingDetails.push([a,b,c,d,3.16]);
}
// Exposed overhead services: broad concrete beams, pale silver HVAC runs, conduit and hanging linear tracks.
for(const [a,b,c,d] of [[351,15,486,206],[167,94,352,204],[14,120,168,204],[348,203,486,253]]){
 for(let px=a+17;px<c-12;px+=29){box(px,3.57,b+1,px+3.1,3.88,d-1,[.65,.651,.638],3);softOverhead.push([px+1.55,3.63,b+1,px+1.55,3.63,d-1,.17,'#acafad']);}
 for(let pz=b+16;pz<d-8;pz+=41){box(a+1,3.62,pz,c-1,3.79,pz+3.9,[.70,.706,.696],3);softOverhead.push([a+1,3.64,pz+1.95,c-1,3.64,pz+1.95,.215,'#b6b9b7']);}
 box(a+4,3.43,b+8,c-4,3.59,b+13,[.71,.721,.72],3);softOverhead.push([a+4,3.48,b+10.5,c-4,3.48,b+10.5,.29,'#babebc']);
 for(let off=0;off<2;off++)box(a+7,3.48+off*.09,b+16+off*1.45,c-5,3.545+off*.09,b+16.9+off*1.45,[.78,.79,.78],3);
}
function tube(ax,ay,az,bx,by,bz,rad,col){
 let a=[X(ax),ay,Z(az)],b=[X(bx),by,Z(bz)],d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d);if(!len)return;let n=d.map(v=>v/len),v=Math.abs(n[1])<.9?[0,1,0]:[1,0,0];let u=[n[1]*v[2]-n[2]*v[1],n[2]*v[0]-n[0]*v[2],n[0]*v[1]-n[1]*v[0]],l=Math.hypot(...u);u=u.map(x=>x/l);let vv=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
 const cp=(q,t)=>q.map((x,i)=>x+rad*(u[i]*Math.cos(t)+vv[i]*Math.sin(t)));for(let i=0;i<8;i++){let t=i*Math.PI/4,t2=(i+1)*Math.PI/4;quad(cp(a,t),cp(a,t2),cp(b,t2),cp(b,t),col.map(x=>x*(.91+.07*Math.sin(t))));quad(b,cp(b,t),cp(b,t2),b,[.98,.978,.96]);}
}
const tracks=[[354,23,480,23,0,-1],[177,104,342,104,0,-1],[177,197,342,197,0,1],[475,26,475,193,1,0],[360,32,360,87,-1,0],[407,44,407,88,1,0],[430,139,430,197,-1,0],[355,197,480,197,0,1],[24,128,112,128,0,-1],[24,196,112,196,0,1]];
for(const [a,b,c,d,dx,dz] of tracks){let xe=Math.min(a,c),ze=Math.min(b,d),xx=Math.max(a,c),zz=Math.max(b,d);box(xe-.30,3.229,ze-.30,xx+.30,3.27,zz+.30,strip);softOverhead.push([a,3.24,b,c,3.24,d,.035,'#e6e9e7']);let len=Math.hypot(c-a,d-b);for(let t=6;t<len-3;t+=13){let x=a+(c-a)*t/len,z=b+(d-b)*t/len;box(x-.26,3.27,z-.26,x+.26,3.49,z+.26,[.83,.84,.83]);tube(x,3.20,z,x+dx*1.25,3.04,z+dz*1.25,.056,[.938,.942,.934]);softOverhead.push([x,3.20,z,x+dx*1.25,3.04,z+dz*1.25,.10,'#fafbf8']);}}
// Opening photograph DSC00516 shows the end of the display wall without an L-return or projecting curtain stack.
// Opening photograph DSC00019: a shallower oak dining table with broad slab legs.
const tables=[{cx:226,cz:171,hx:16.25,hz:6.4,chairZ:10.8},{cx:67,cz:164,hx:18,hz:10,chairZ:15}];
for(const {cx,cz,hx,hz,chairZ} of tables){
 box(cx-hx,.70,cz-hz,cx+hx,.76,cz+hz,[.72,.57,.38]);extra.push([cx-hx,cz-hz,cx+hx,cz+hz]);
 for(const a of [-hx+.85,hx-3.0])box(cx+a,0,cz-hz+.35,cx+a+2.15,.71,cz+hz-.35,[.69,.55,.36]);
 for(const shift of [-10.5,0,10.5])for(const side of [-1,1]){
  let xx=cx+shift,zz=cz+side*chairZ;box(xx-3,.42,zz-3,xx+3,.47,zz+3,[.115,.115,.111]);box(xx-3,.45,zz+side*2.7,xx+3,.91,zz+side*3.35,[.115,.115,.112]);
  for(let dx of [-2.7,2.7])for(let dz of [-2.6,2.6])box(xx+dx-.24,0,zz+dz-.24,xx+dx+.24,.43,zz+dz+.24,dark);
 }
}
// Office approach: continuous white gallery partitions and the original grey floor, with no dark tiled insert.
box(139.1,2.69,94,166.5,3.06,120,[.927,.926,.905],1);
// Closed office: a slim metal-framed frosted glass door and matching transom.
const officeDoor={x:118,z0:120.9,z1:147.1,h:3.43,doorH:2.58};
const ox=officeDoor.x,oz0=officeDoor.z0,oz1=officeDoor.z1,oh=officeDoor.h,dh=officeDoor.doorH;
const officeMetal=[.43,.45,.45], officeGlass=[.84,.855,.85];
for(const zz of [oz0,oz1-.44])box(ox-.37,0,zz,ox+.37,oh,zz+.44,officeMetal);
for(const yy of [.025,dh,oh-.034])box(ox-.37,yy,oz0,ox+.37,yy+.034,oz1,officeMetal);
for(const [y0,y1] of [[.059,dh],[dh+.034,oh-.034]]){
 quad([X(ox),y0,Z(oz0+.44)],[X(ox),y0,Z(oz1-.44)],[X(ox),y1,Z(oz1-.44)],[X(ox),y1,Z(oz0+.44)],officeGlass,'office-glass',8);
}
// Modest vertical pull handle on the gallery side.
box(ox+.38,1.02,oz1-2.1,ox+.64,1.42,oz1-1.82,[.38,.40,.40]);
box(ox+.18,1.02,oz1-2.1,ox+.64,1.07,oz1-1.82,[.38,.40,.40]);
box(ox+.18,1.37,oz1-2.1,ox+.64,1.42,oz1-1.82,[.38,.40,.40]);
const ownSideColors=[[[0.176,0.106,0.09],[0.412,0.447,0.482],[0.004,0.004,0.008],[0.027,0.02,0.024]],[[0.718,0.616,0.447],[0.686,0.533,0.361],[0.243,0.137,0.067],[0.294,0.137,0.035]],[[0.059,0.063,0.086],[0.635,0.576,0.525],[0.541,0.533,0.392],[0.631,0.553,0.561]],[[0.161,0.075,0.078],[0.773,0.604,0.506],[0.204,0.063,0.067],[0.498,0.294,0.333]],[[0.427,0.322,0.212],[0.235,0.208,0.192],[0.224,0.176,0.161],[0.122,0.114,0.11]],[[0.471,0.255,0.008],[0.18,0.125,0.078],[0.051,0.039,0.02],[0.082,0.055,0.016]],[[0.145,0.212,0.314],[0.09,0.255,0.404],[0.471,0.404,0.353],[0.09,0.157,0.275]],[[0.196,0.369,0.529],[0.239,0.365,0.565],[0.671,0.678,0.686],[0.627,0.749,0.878]]];
const wallTitles=['前厅 · 暖粉展墙','东侧 · 暖粉展墙','北侧 · 灰蓝展墙','长廊 · 灰蓝展墙','桌区 · 暖粉展墙'];
for(const [i,p] of window.PANELS.entries()){
 const base=panel(p.k==='p4'?'p4-wall':p.k,p.x,p.z,p.dir,p.w,p.h,p.b,wallTitles[i],p.v,p.parts.length,{flat:true,depth:.010,sourceType:p.k==='p4'?'field':'field-calibrated'});
 for(const [j,a] of p.parts.entries()){
  const dx=(a.u-.5)*p.w,tx=p.x+base.right[0]*dx*scale,tz=p.z+base.right[1]*dx*scale,caption=wallTitles[i]+' · 作品 '+(j+1);
  if(p.k==='p4'){
   const depth=(j===4||j===5)?.062:(a.h>.65?.052:.043);
   panel(a.k,tx,tz,p.dir,a.w,a.h,a.b,caption,p.v,1,{depth,back:.013,shadowPlane:.012,shadow:[.075,.12,.18],shadowSoft:[.23,.32,.43],sideColors:ownSideColors[j],sourceType:'field'});
  }
  else panel(a.k,tx,tz,p.dir,a.w,a.h,a.b,caption,a.photo,1,{depth:.052,edge:a.edge,shadow:p.paintColor?.map(v=>v/255*.68),noLabel:true,sourceType:'field-calibrated'});
 }
}
for(const a of window.WORKS){
 const title=a.k==='east-arch-v3'?'东区 · 拱形作品':a.k.startsWith('entry-facing')?'前厅隔墙背面 · 作品图像':a.k.startsWith('back-')?'隔墙及侧墙 · 作品图像':'作品图像';
 panel(a.k,a.x,a.z,a.dir,a.w,a.h,a.b,title,a.photo||a.v,1,{edge:a.edge,sourceType:a.source==='opening-photo'?'field-calibrated':undefined});
}
// Rear opening only: the original side walls, canopy and walking boundary stay intact.
// Beyond the visual opening the unwalkable gray plaza fades into the sky.
const plazaFloor=[[-1400,375,2200,2200]];
const [pa,pb,pc,pd]=plazaFloor[0];
quad([X(pa),-.003,Z(pb)],[X(pc),-.003,Z(pb)],[X(pc),-.003,Z(pd)],[X(pa),-.003,Z(pd)],[.66,.665,.665],'flat',7);
// Sky background beyond collision boundary: the gradient has no visible end or geometry seams.
quad([X(-1200),-.01,Z(1300)],[X(1900),-.01,Z(1300)],[X(1900),120,Z(1300)],[X(-1200),120,Z(1300)],[.72,.73,.73],'flat',13);
// Actual entrance introduction vinyl and exterior framed exhibition poster, photographed at opening.
panel('entry-title',350.32,242.0,'E',1.87,1.17,.89,'展览前言',88,1,{sign:true,flat:true,depth:.015});
panel('entry-poster',352.7,304.2,'S',1.56,2.327,.38,'展览海报',353,1,{edge:[.56,.55,.51],noLabel:true,sourceType:'field-calibrated'});
const vs=`attribute vec3 aPos;attribute vec2 aUV;attribute vec3 aCol;attribute float aLit;uniform vec3 uEye,uRight,uUp,uFwd;uniform vec2 uLens,uDepth;uniform vec3 uHinge;uniform vec2 uTurn; varying vec2 uv; varying vec3 pos,col;varying float lit;
void main(){vec3 r=aPos-uHinge;vec3 pp=vec3(r.x*uTurn.x-r.z*uTurn.y,r.y,r.x*uTurn.y+r.z*uTurn.x)+uHinge;vec3 v=pp-uEye;float z=dot(v,uFwd);gl_Position=vec4(dot(v,uRight)*uLens.x,dot(v,uUp)*uLens.y,uDepth.x*z+uDepth.y,z);uv=aUV;pos=pp;col=aCol;lit=aLit;}`;
const fs=`precision mediump float;
uniform sampler2D uTex,uMirror;uniform float textured,uReflection,uMirrorX,uMirrorReady,uTheme;
#ifdef GL_FRAGMENT_PRECISION_HIGH
uniform highp vec2 uViewport;
#else
uniform vec2 uViewport;
#endif
uniform vec3 uPlazaEye;varying vec2 uv;varying vec3 pos,col;varying float lit;
float rnd(vec2 p){return fract(sin(dot(mod(p,vec2(71.11,79.97)),vec2(12.9898,78.233)))*43758.5453);}
vec3 nearGround(){if(uTheme<.5)return vec3(.66,.665,.665);if(uTheme<1.5)return vec3(.62,.64,.65);if(uTheme<2.5)return vec3(.49,.55,.60);if(uTheme<3.5)return vec3(.66,.64,.60);return vec3(.53,.55,.56);}
vec3 horizonColor(){if(uTheme<.5)return vec3(.72,.73,.73);if(uTheme<1.5)return vec3(.86,.88,.88);if(uTheme<2.5)return vec3(.65,.71,.77);if(uTheme<3.5)return vec3(.89,.85,.78);return vec3(.74,.75,.76);}
vec3 highSky(){if(uTheme<.5)return vec3(.72,.73,.73);if(uTheme<1.5)return vec3(.77,.80,.82);if(uTheme<2.5)return vec3(.42,.51,.63);if(uTheme<3.5)return vec3(.77,.72,.68);return vec3(.46,.48,.51);}
void main(){vec3 c=col;
 if(uReflection>.5&&pos.x<=uMirrorX+.008)discard;
 if(lit>12.5){vec3 dir=normalize(pos-uPlazaEye);float lift=smoothstep(0.0,.48,max(dir.y,0.0));vec3 sky=mix(horizonColor(),highSky(),lift);
  float glow=exp(-pow((dir.x+.26)*2.4,2.0)-pow((dir.y-.12)*5.0,2.0));
  if(uTheme>.5)sky+=glow*vec3(.055,.05,.043)*smoothstep(0.0,.12,dir.y);
  gl_FragColor=vec4(sky,1.0);return;}
 if(lit>10.5){gl_FragColor=vec4(mix(col,vec3(.70,.71,.71),uReflection*.68),1.0);return;}
 if(lit>9.5){vec3 reflected=texture2D(uMirror,gl_FragCoord.xy/uViewport).rgb;gl_FragColor=vec4(mix(vec3(.73,.79,.79),reflected,uMirrorReady*.92),1.0);return;}
 // Fine diffuse frosting, with very low-contrast furniture visible through the glass.
 if(lit>8.5){float stripe=exp(-pow((pos.y-2.28-0.045*cos(pos.x*1.7))*4.2,2.0));
  float bars=(1.0-smoothstep(.014,.037,abs(fract(pos.y*3.7)-.5)))*smoothstep(1.7,2.55,pos.y);
  float glint=exp(-pow((pos.y-.30-pos.x*.025)*11.0,2.0));
  gl_FragColor=vec4(vec3(.73,.79,.80)+stripe*.14+glint*.11,.095+.15*stripe+.09*bars+.12*glint);return;}
 if(lit>7.5){float grain=rnd(floor(vec2(pos.y,pos.z)*230.0))-.5;
  gl_FragColor=vec4(col+grain*.022,.86);return;}
 if(lit>6.5){float d=length(pos.xz-uPlazaEye.xz);
  vec3 haze=mix(nearGround(),horizonColor(),smoothstep(4.0,36.0,d));
  if(uTheme>.5){float glow=exp(-pow((pos.x-uPlazaEye.x+3.5)*.065,2.0)-pow((d-14.0)*.062,2.0));haze+=glow*.065*(1.0-smoothstep(23.0,36.0,d));
  if(uTheme>1.5&&uTheme<2.5)haze+=exp(-pow((pos.x+pos.z*.5-13.0)*.35,2.0))*.035*(1.0-smoothstep(15.0,36.0,d));
  if(uTheme>2.5&&uTheme<3.5)haze+=exp(-pow((pos.x+pos.z*.65-16.0)*.18,2.0))*.08*(1.0-smoothstep(10.0,36.0,d));
  if(uTheme>3.5)haze-=exp(-pow((pos.x-uPlazaEye.x-2.0)*.22,2.0))*.035*(1.0-smoothstep(9.0,36.0,d));}
  gl_FragColor=vec4(haze,1.0);return;}
 if(textured>0.5){vec4 texel=texture2D(uTex,uv);if(texel.a<.45)discard;c=texel.rgb;}else{
float n=rnd(floor(pos.xz*106.0+pos.y*87.0))-.5;
if(lit>.5&&lit<1.5){float up=smoothstep(.04,1.55,pos.y);float light=.925+.045*up;float repeat=cos(pos.x*2.05+pos.z*1.27);float beam=exp(-pow((pos.y-2.03)*1.12,2.0))*(.030+.070*repeat*repeat);c=c*(light+beam)+n*.004;}
if(lit>1.5&&lit<2.5||lit>4.5&&lit<5.5){float n2=rnd(floor(pos.xz*146.0+13.0));float grit=(n+n2-.5)*mix(.066,.020,uReflection);float reflection=.023*pow(.5+.5*cos(pos.x*1.38+pos.z*.72),3.0);c=c+grit+reflection;}
if(lit>2.5&&lit<3.5){float seam=min(abs(fract(pos.x*.48)-.5),abs(fract(pos.z*.72)-.5));c=c+n*mix(.035,.010,uReflection)-(1.0-smoothstep(0.0,.003,seam))*.035;}
if(lit>3.5&&lit<4.5){float seam=min(abs(fract((pos.x+pos.z)*3.1)-.5),abs(fract(pos.y*5.7)-.5));c=c+n*mix(.02,.007,uReflection)-(1.0-smoothstep(0.0,.017,seam))*.036;}
if(lit>5.5){float seam=min(abs(fract(pos.x*.75)-.5),abs(fract(pos.z*.75)-.5));c=c+n*mix(.028,.009,uReflection)-(1.0-smoothstep(0.0,.007,seam))*.035;}

}gl_FragColor=vec4(c,1.0);}`;
function shader(type,src){let o=gl.createShader(type);gl.shaderSource(o,src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;}
let prog,attrs={},unifs={},draws=[],textureEpoch=0;
function init(){
 if(!gl){
  ctx2=canvas.getContext('2d',{alpha:false});
  if(!ctx2)throw Error('No canvas renderer');
  softRects=walls.flatMap(([a,b,c,d],j)=>(isPlazaEdge([a,b,c,d])||isRemovedOfficeScreen([a,b,c,d]))?[]:[{a:Math.min(a,c)-1.15,b:Math.min(b,d)-1.15,c:Math.max(a,c)+1.15,d:Math.max(b,d)+1.15,z0:0,z1:j<14?3.88:3.43,kind:'wall'}]);
  softRects.push({a:425.8,b:270.8,c:482.2,d:297.2,z0:0,z1:1.105,kind:'desk'}, {a:484.45,b:256,c:485,d:300,z0:0,z1:2.83,kind:'darkwall'}, {a:351,b:268,c:361,d:289,z0:.32,z1:.43,kind:'wood'});
  softRects.push({a:ox-.14,b:oz0,c:ox+.14,d:oz1,z0:.06,z1:oh,kind:'glass'}, {a:ox+.38,b:oz1-2.1,c:ox+.64,d:oz1-1.82,z0:1.02,z1:1.42,kind:'metal'});
  for(const zz of [oz0,oz1-.44])softRects.push({a:ox-.37,b:zz,c:ox+.37,d:zz+.44,z0:0,z1:oh,kind:'metal'});
  for(const yy of [.025,dh,oh-.034])softRects.push({a:ox-.37,b:oz0,c:ox+.37,d:oz1,z0:yy,z1:yy+.034,kind:'metal'});
  for(const [a,c] of entrancePanes)softRects.push({a,b:302.35,c,d:302.65,z0:.075,z1:2.79,kind:'entryGlass'});
  const ownArt=artItems.filter(a=>/^p4-[1-8]$/.test(a.key));
  for(const a of ownArt){const cx=a.point[0]*scale+270,cz=a.point[1]*scale+160,c=ownSideColors[Number(a.key.slice(3))-1][2];
   softRects.push({a:cx-a.w*scale/2,b:cz+.013*scale,c:cx+a.w*scale/2,d:cz+(a.depth-.0005)*scale,z0:a.y,z1:a.y+a.H,kind:'artBoard',color:'rgb('+c.map(v=>Math.round(v*245)).join(',')+')'});
  }

  for(const {cx,cz,hx,hz,chairZ} of tables){
   softRects.push({a:cx-hx,b:cz-hz,c:cx+hx,d:cz+hz,z0:.70,z1:.76,kind:'wood'});
   for(const a of [-hx+.85,hx-3.0])softRects.push({a:cx+a,b:cz-hz+.35,c:cx+a+2.15,d:cz+hz-.35,z0:0,z1:.71,kind:'wood'});
   for(const shift of [-10.5,0,10.5])for(const side of [-1,1]){
    const xx=cx+shift,zz=cz+side*chairZ;
    softRects.push({a:xx-3,b:zz-3,c:xx+3,d:zz+3,z0:.42,z1:.47,kind:'chair'},{a:xx-3,b:zz+side*3-.35,c:xx+3,d:zz+side*3+.35,z0:.45,z1:.91,kind:'chair'});
    for(const dx of [-2.7,2.7])for(const dz of [-2.6,2.6])softRects.push({a:xx+dx-.24,b:zz+dz-.24,c:xx+dx+.24,d:zz+dz+.24,z0:0,z1:.43,kind:'chair'});
   }
  }
  for(const [k,v] of groups)if(!untexturedGroup(k)){let a=new Image();a.src='art/'+k+'.webp';softImages[k]=a;}
  groups.clear();ready=true;requestAnimationFrame(step);return;
 }
 prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);
 for(const a of ['aPos','aUV','aCol','aLit'])attrs[a]=gl.getAttribLocation(prog,a);
 for(const u of ['uEye','uRight','uUp','uFwd','uLens','uDepth','uTex','textured','uPlazaEye','uMirror','uReflection','uMirrorX','uMirrorReady','uViewport','uHinge','uTurn','uTheme'])unifs[u]=gl.getUniformLocation(prog,u);
 gl.uniform1i(unifs.uTex,0);gl.uniform1i(unifs.uMirror,1);gl.uniform1f(unifs.uTheme,plazaTheme);gl.uniform1f(unifs.uMirrorX,X(mirror.x));gl.enable(gl.DEPTH_TEST);gl.clearColor(.72,.73,.73,1);
 for(const [key,data] of groups){
  let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  let tex=null;
  if(!untexturedGroup(key)){
   tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([223,214,199,255]));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   const img=new Image();
   img.onload=()=>{textureEpoch++;
    const k=2**Math.ceil(Math.log2(img.width)),h=2**Math.ceil(Math.log2(img.height));
    const a=document.createElement('canvas');a.width=k;a.height=h;a.getContext('2d').drawImage(img,0,0,k,h);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,a);
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    let ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,4);
   };img.src='art/'+key+'.webp';
  }
  draws.push({b,tex,num:data.length/9,glass:key.endsWith('glass'),mirror:key==='mirror',swing:key.startsWith('doorR-')});
 }
 draws.sort((a,b)=>Number(a.glass)-Number(b.glass));
 groups.clear();ready=true;requestAnimationFrame(step);
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function camera(){const a=Math.cos(pitch);const forward=[Math.sin(yaw)*a,Math.sin(pitch),-Math.cos(yaw)*a],right=[Math.cos(yaw),0,Math.sin(yaw)];return{eye:[X(x),1.58,Z(z)],forward,right,up:cross(right,forward)};}
function software(){
 const w=softMoving?Math.min(560,Math.max(300,Math.round(canvas.clientWidth))):Math.min(1200,Math.max(560,Math.round(canvas.clientWidth*1.5)));
 const h=Math.round(w*canvas.clientHeight/canvas.clientWidth);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const cf=lensFov(w/h), f=h/2/Math.tan(cf/2), horizon=h/2+Math.tan(pitch)*f;
 const pal=[null,['#c4ccd1','#dbe0e0','#9fa3a6'],['#6b829d','#a6b5c4','#7d8c99'],['#c4b8ad','#e3dac7','#aaa59c'],['#777c84','#bcbfc2','#878c8e']][plazaTheme],lookingOutside=z>240&&Math.cos(yaw)<-.25;
 const a=ctx2.createLinearGradient(0,0,0,h);a.addColorStop(0,lookingOutside?pal[0]:z>304?'#b8baba':'#bfc1bf');a.addColorStop(clamp(horizon/h,.18,.79),lookingOutside?pal[1]:z>304?'#b8baba':'#e5e6e3');a.addColorStop(1,lookingOutside?pal[2]:z>304?'#b8baba':'#a0a2a3');
 ctx2.fillStyle=a;ctx2.fillRect(0,0,w,h);
 const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw),half=w*.5, eye=1.58,wallDepth=new Float32Array(w),doorLines=entrySegments(),frontDoorFrames=[];
 function planePoly(arr,height,color){let ps=arr.map(([xx,zz])=>[(xx-x)*rx+(zz-z)*rz,(xx-x)*fx+(zz-z)*fz]);let clipped=[];for(let i=0;i<ps.length;i++){let a=ps[i],b=ps[(i+1)%ps.length],ia=a[1]>.8,ib=b[1]>.8;if(ia)clipped.push(a);if(ia!==ib){let t=(.8-a[1])/(b[1]-a[1]);clipped.push([a[0]+t*(b[0]-a[0]),.8]);}}if(clipped.length<3)return;ctx2.fillStyle=color;ctx2.beginPath();clipped.forEach(([xx,zz],i)=>{let px=half+xx*f/zz,py=horizon+(eye-height)*scale*f/zz;if(i)ctx2.lineTo(px,py);else ctx2.moveTo(px,py)});ctx2.closePath();ctx2.fill();}
 // A seamless neutral grey field beyond the facade, with no paving/grid pattern.
 if(z>240){const hy=clamp(horizon,0,h-1),pg=ctx2.createLinearGradient(0,hy,0,h);pg.addColorStop(0,pal[1]);pg.addColorStop(.30,pal[2]);pg.addColorStop(1,pal[2]);for(const [a,b,c,d] of [...plazaFloor,[338,304,486,375]])planePoly([[a,b],[c,b],[c,d],[a,d]],0,pg);}
 for(const [a,b,c,d] of floorBands)planePoly([[a,b],[c,b],[c,d],[a,d]],0,'#d0d0c8');
 for(const [a,b,c,d,y] of ceilingDetails)planePoly([[a,b],[c,b],[c,d],[a,d]],y,'#e1e2de');
 for(let i=0;i<w;i++){
  const t=(i+.5-half)/f,dx=fx+t*rx,dz=fz+t*rz,ix=1/(Math.abs(dx)<1e-8?1e-8:dx),iz=1/(Math.abs(dz)<1e-8?1e-8:dz);
  let nearest=650,axis=0,wallH=3.43,layers=[];
  for(const o of softRects){
   const tx1=(o.a-x)*ix,tx2=(o.c-x)*ix,tz1=(o.b-z)*iz,tz2=(o.d-z)*iz;
   const ex=Math.min(tx1,tx2),ez=Math.min(tz1,tz2),d=Math.max(ex,ez);
   if(d<.2||d>Math.min(Math.max(tx1,tx2),Math.max(tz1,tz2)))continue;
   if(o.kind==='wall'&&d<nearest){nearest=d;axis=ex>ez?0:1;wallH=o.z1;}
   else if(o.kind!=='wall')layers.push({d,o});
  }
  for(const seg of doorLines){
   const [ax,az,bx,bz]=seg,ex=bx-ax,ez=bz-az,den=dx*ez-dz*ex;
   if(Math.abs(den)<1e-8)continue;
   const qx=ax-x,qz=az-z,dd=(qx*ez-qz*ex)/den,u=(qx*dz-qz*dx)/den;
   if(dd>.2&&u>=0&&u<=1&&dd<nearest)layers.push({d:dd,o:{kind:'swingDoor',u,z0:.035,z1:2.8}});
  }
  wallDepth[i]=Math.min(nearest,...layers.filter(item=>item.o.kind==='glass').map(item=>item.d));
  const extFace=z>304&&z+nearest*dz>=303.65,rel=nearest/scale,top=horizon+(eye-wallH)*f/rel,bottom=horizon+eye*f/rel,p=extFace?181:clamp(Math.round(242-axis*4-rel*.44),215,244);
  const spot=Math.pow(.5+.5*Math.cos((x+nearest*dx)*.19+(z+nearest*dz)*.12),3);
  if(nearest<649){if(!softMoving&&!extFace){const g=ctx2.createLinearGradient(0,top,0,bottom);const gray=q=>'rgb('+q+','+q+','+Math.max(0,q-1)+')';g.addColorStop(0,gray(p-13));g.addColorStop(.36,gray(Math.min(251,p+Math.round(9*spot)+4)));g.addColorStop(.67,gray(p));g.addColorStop(1,gray(p-6));ctx2.fillStyle=g;}else ctx2.fillStyle='rgb('+p+','+p+','+(p-1)+')';ctx2.fillRect(i,top,1,bottom-top);
  ctx2.fillStyle='#404342';ctx2.fillRect(i,bottom-Math.max(.35,f*.014/rel),1,Math.max(.35,f*.014/rel));}
  for(const a of artItems){
   if(a.hitOnly)continue;
   const dd=dx*a.n[0]+dz*a.n[1];if(dd>-.001)continue;
   const zz=((a.point[0]*scale+270-x)*a.n[0]+(a.point[1]*scale+160-z)*a.n[1]+(a.depth||.012)*scale)/dd;
   if(zz<.45||zz>nearest+1.35)continue;
   const uu=((x+zz*dx-(a.point[0]*scale+270))*a.right[0]+(z+zz*dz-(a.point[1]*scale+160))*a.right[1])/scale/a.w+.5;
   if(uu>=0&&uu<1)layers.push({d:zz,a,uu});
  }
  // Software fallback: trace the reflected ray for the mirror, including mirrored original artworks.
  const md=(mirror.x-x)/dx,mz=z+md*dz;
  if(x>mirror.x&&dx<-.001&&md>.5&&md<nearest+.8&&mz>=mirror.z0&&mz<=mirror.z1){
   const mt=horizon+(eye-mirror.h)*scale*f/md,mb=horizon+(eye-.017)*scale*f/md;
   ctx2.save();ctx2.beginPath();ctx2.rect(i,mt,1,mb-mt);ctx2.clip();
   ctx2.fillStyle='#c8d2d2';ctx2.fillRect(i,mt,1,mb-mt);
   const vx=2*mirror.x-x,rdx=-dx;let rn=650,rh=3.43;
   for(const o of softRects){if(o.kind!=='wall'||o.c<=mirror.x+.1)continue;
    const tx1=(o.a-vx)/rdx,tx2=(o.c-vx)/rdx,tz1=(o.b-z)/(Math.abs(dz)<1e-8?1e-8:dz),tz2=(o.d-z)/(Math.abs(dz)<1e-8?1e-8:dz);
    const d=Math.max(Math.min(tx1,tx2),Math.min(tz1,tz2));if(d>md+.1&&d<rn&&d<=Math.min(Math.max(tx1,tx2),Math.max(tz1,tz2))){rn=d;rh=o.z1;}
   }
   const rt=horizon+(eye-rh)*scale*f/rn,rb=horizon+eye*scale*f/rn;
   ctx2.fillStyle='#bec8c8';ctx2.fillRect(i,mt,1,Math.max(0,rt-mt));ctx2.fillStyle='#e0e5e3';ctx2.fillRect(i,rt,1,rb-rt);ctx2.fillStyle='#a4b0b0';ctx2.fillRect(i,rb,1,Math.max(0,mb-rb));
   for(const a of artItems){if(a.hitOnly||a.point[0]*scale+270<mirror.x)continue;
    const dd=rdx*a.n[0]+dz*a.n[1];if(dd>-.001)continue;
    const rr=((a.point[0]*scale+270-vx)*a.n[0]+(a.point[1]*scale+160-z)*a.n[1]+(a.depth||.012)*scale)/dd;
    if(rr<md+.1||rr>rn+1.35)continue;
    const uu=((vx+rr*rdx-(a.point[0]*scale+270))*a.right[0]+(z+rr*dz-(a.point[1]*scale+160))*a.right[1])/scale/a.w+.5;
    const img=softImages[a.key];if(uu>=0&&uu<1&&img?.complete&&img.naturalWidth){const y=horizon+(eye-a.y-a.H)*scale*f/rr;ctx2.drawImage(img,Math.min(img.naturalWidth-1,Math.floor(uu*img.naturalWidth)),0,1,img.naturalHeight,i,y,1,a.H*scale*f/rr);}
   }
   ctx2.fillStyle='rgba(163,192,193,.12)';ctx2.fillRect(i,mt,1,mb-mt);ctx2.restore();
  }
  layers.sort((v,b)=>b.d-v.d);
  for(const item of layers){
   let dist=item.d/scale;
   if(item.a){const a=item.a,img=softImages[a.key],top=horizon+(eye-a.y-a.H)*f/dist,ht=a.H*f/dist;
    if(a.count===1&&a.key!=='east-arch-v3'&&!a.noninteractive){ctx2.fillStyle=a.key.startsWith('p4-')?'#243749':'#b4b6b3';ctx2.fillRect(i,top,1,ht+Math.min(7,ht*.035));ctx2.fillStyle=a.key.startsWith('p4-')?'#172633':'#848783';ctx2.fillRect(i,top,1,ht+Math.min(3,ht*.015));}
    if(img&&img.complete&&img.naturalWidth)ctx2.drawImage(img,Math.min(img.naturalWidth-1,Math.floor(item.uu*img.naturalWidth)),0,1,img.naturalHeight,i,top,1,ht);
   }else if(item.d<nearest){const o=item.o,y=horizon+(eye-o.z1)*f/dist,ht=(o.z1-o.z0)*f/dist;
    if(o.kind==='swingDoor'){
     const frame='#8b7d5f',edge=.52/entryDoor.w;
     if(o.u<edge||o.u>1-edge){ctx2.fillStyle=frame;ctx2.fillRect(i,y,1,ht);frontDoorFrames.push([i,y,ht]);}
     else{
      ctx2.fillStyle='rgba(188,204,205,.15)';ctx2.fillRect(i,y,1,ht);
      ctx2.fillStyle=frame;const top=Math.max(1,.07*f/dist),bottom=Math.max(1,.05*f/dist);ctx2.fillRect(i,y,1,top);ctx2.fillRect(i,y+ht-.05*f/dist,1,bottom);frontDoorFrames.push([i,y,top],[i,y+ht-.05*f/dist,bottom]);
      if(Math.abs(o.u-.5)<.2/entryDoor.w){const hy=horizon+(eye-1.38)*f/dist,hh=.38*f/dist;ctx2.fillRect(i,hy,1,hh);frontDoorFrames.push([i,hy,hh]);}
     }continue;
    }
    ctx2.fillStyle=o.kind==='artBoard'?o.color:o.kind==='entryGlass'?'rgba(188,204,205,.15)':o.kind==='glass'?'rgba(214,218,217,.86)':o.kind==='metal'?'#707574':o.kind==='chair'?'#272929':o.kind==='desk'?'#383b3b':o.kind==='darkwall'?'#3f4241':'#a18363';ctx2.fillRect(i,y,1,ht);
   }
  }
 }
 // Software renderer fallback still shows the suspended ceiling infrastructure. Depth checks prevent
 // tracks and ducts from crossing a foreground wall. Simplified while moving to preserve responsiveness.
 if(!softMoving){
  const project=(xx,yy,zz)=>{const a=(xx-x)*rx+(zz-z)*rz,d=(xx-x)*fx+(zz-z)*fz;if(d<.8)return null;return [half+a*f/d,horizon+(eye-yy)*scale*f/d,d]};
  for(const [a,ay,b,c,cy,d,thick,color] of softOverhead){let l=Math.hypot(c-a,d-b),n=Math.max(2,Math.ceil(l/3)),prev=null;ctx2.strokeStyle=color;ctx2.lineCap='round';for(let j=0;j<=n;j++){let t=j/n,q=project(a+(c-a)*t,ay+(cy-ay)*t,b+(d-b)*t);let visible=q&&q[0]>-4&&q[0]<w+4&&q[1]>-20&&q[1]<h&&q[2]<(wallDepth[clamp(Math.round(q[0]),0,w-1)]||150)-1.2;
   if(visible&&prev){ctx2.lineWidth=clamp(thick*scale*f/Math.max(1,(q[2]+prev[2])/2),.7,30);ctx2.beginPath();ctx2.moveTo(prev[0],prev[1]);ctx2.lineTo(q[0],q[1]);ctx2.stroke();}prev=visible?q:null;}
  }
 }
 // Bronze foreground leaf frames must occlude the more distant overhead lighting.
 ctx2.fillStyle='#8b7d5f';for(const [i,y,h] of frontDoorFrames)ctx2.fillRect(i,y,1,h);
}
let mirrorTarget=null,mirrorDepthExt;
function ensureMirrorTarget(w,h){
 const tw=Math.max(64,Math.round(w*.72)),th=Math.max(64,Math.round(h*.72));
 if(mirrorTarget?.w===tw&&mirrorTarget.h===th)return mirrorTarget;
 if(mirrorTarget){gl.deleteFramebuffer(mirrorTarget.f);if(mirrorTarget.d)gl.deleteRenderbuffer(mirrorTarget.d);if(mirrorTarget.dt)gl.deleteTexture(mirrorTarget.dt);gl.deleteTexture(mirrorTarget.t);}
 const f=gl.createFramebuffer(),t=gl.createTexture();let d=null,dt=null;
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tw,th,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
 if(mirrorDepthExt===undefined)mirrorDepthExt=gl.getExtension('WEBGL_depth_texture')||null;
 if(mirrorDepthExt){
  dt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,dt);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT,tw,th,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,dt,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,null,0);gl.deleteTexture(dt);dt=null;}
 }
 if(!dt){d=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,tw,th);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);}
 const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
 mirrorTarget={f,t,d,dt,w:tw,h:th,ok};return mirrorTarget;
}
function setCamera(c,s,w,h,near=.09,far=95){gl.uniform3fv(unifs.uEye,c.eye);gl.uniform3fv(unifs.uPlazaEye,c.eye);gl.uniform3fv(unifs.uFwd,c.forward);gl.uniform3fv(unifs.uUp,c.up);gl.uniform3fv(unifs.uRight,c.right);gl.uniform2f(unifs.uLens,s*h/w,s);gl.uniform2f(unifs.uDepth,(far+near)/(far-near),-2*far*near/(far-near));}
function drawScene(reflection=false){
 for(const {b,tex,num,glass,mirror:isMirror,swing} of draws){
  if(reflection&&(isMirror||glass))continue;
  const ang=swing?doorAngle():0;gl.uniform3f(unifs.uHinge,swing?X(entryDoor.c):0,0,swing?Z(entryDoor.z):0);gl.uniform2f(unifs.uTurn,Math.cos(ang),Math.sin(ang));
  if(glass){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
  gl.bindBuffer(gl.ARRAY_BUFFER,b);
  for(const [key,sz,off] of [['aPos',3,0],['aUV',2,3],['aCol',3,5],['aLit',1,8]]){gl.enableVertexAttribArray(attrs[key]);gl.vertexAttribPointer(attrs[key],sz,gl.FLOAT,false,36,off*4);}
  gl.uniform1f(unifs.textured,tex?1:0);if(tex)gl.bindTexture(gl.TEXTURE_2D,tex);gl.drawArrays(gl.TRIANGLES,0,num);
  if(glass){gl.depthMask(true);gl.disable(gl.BLEND);}
 }
}
function render(){
 if(ctx2){software();return;}
 const dpr=Math.min(devicePixelRatio||1,1.8),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const c=camera(),fov=lensFov(w/h),s=1/Math.tan(fov/2),mx=X(mirror.x);
 // Reflected camera uses the same projection; only draw a second pass when the mirror can be seen.
 const points=[mirror.z0,mirror.z1,(mirror.z0+mirror.z1)/2].map(zz=>[mx-c.eye[0],0,Z(zz)-c.eye[2]]);
 const projections=points.map(v=>[v[0]*c.forward[0]+v[2]*c.forward[2],v[0]*c.right[0]+v[2]*c.right[2]]);
 const tanHalf=w/h/s+.16;
 const visible=x>mirror.x&&x<mirror.x+220&&z>mirror.z0-150&&z<mirror.z1+70&&
 !projections.every(([d,r])=>d<-.2)&&!projections.every(([d,r])=>r>Math.max(0,d)*tanHalf+.12)&&!projections.every(([d,r])=>r< -Math.max(0,d)*tanHalf-.12);
 let target=null;if(visible){target=ensureMirrorTarget(w,h);const sig=[x,z,yaw,pitch,textureEpoch,doorProgress].join('|');if(target.ok&&target.signature!==sig){target.signature=sig;
   const flip=v=>[-v[0],v[1],v[2]],rc={eye:[2*mx-c.eye[0],c.eye[1],c.eye[2]],forward:flip(c.forward),right:flip(c.right),up:flip(c.up)};
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,draws.find(d=>d.tex)?.tex);gl.activeTexture(gl.TEXTURE0);
   gl.bindFramebuffer(gl.FRAMEBUFFER,target.f);gl.viewport(0,0,target.w,target.h);gl.uniform1f(unifs.uReflection,1);gl.uniform1f(unifs.uMirrorReady,0);setCamera(rc,s,w,h,clamp((c.eye[0]-mx)*.35,.12,1.65),65);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);drawScene(true);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }}
 gl.viewport(0,0,w,h);gl.uniform1f(unifs.uReflection,0);gl.uniform1f(unifs.uMirrorReady,target?.ok?1:0);gl.uniform2f(unifs.uViewport,w,h);
 // Bind a complete non-framebuffer texture even when not rendering reflection.
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,target?.ok?target.t:(mirrorTarget?.ok?mirrorTarget.t:draws.find(d=>d.tex)?.tex));gl.activeTexture(gl.TEXTURE0);
 setCamera(c,s,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);drawScene();
}
function walkable(xx,zz){
 // The former office is private, including map jumps and keyboard/touch movement.
 if(xx<officeDoor.x+3.4||entryDoorBlocks(xx,zz))return false;
 if(!rooms.some(([a,b,c,d])=>xx>a&&xx<c&&zz>b&&zz<d))return false;
 if(walls.some(([a,b,c,d])=>!isRemovedOfficeScreen([a,b,c,d])&&xx>=Math.min(a,c)-3.4&&xx<=Math.max(a,c)+3.4&&zz>=Math.min(b,d)-3.4&&zz<=Math.max(b,d)+3.4))return false;
 return !extra.some(([a,b,c,d])=>xx>a-2.6&&xx<c+2.6&&zz>b-2.6&&zz<d+2.6);
}
function getZone(){if(z>304)return'入口';if(z>206&&x>347)return'前厅';if(x<117)return'VIP 室';if(x<170)return'西侧展区';if(x<269)return'桌区';if(x>421&&z<171)return'东侧展区';if(x>352&&z<137)return'北侧展区';if(x<350)return'长廊';return'中厅';}
function drawMap(){
 if($('#map').hidden)return;
 const ctx=$('#loc').getContext('2d');ctx.clearRect(0,0,505,393);
 ctx.save();ctx.translate(x,z);ctx.rotate(yaw);
 ctx.fillStyle='#774651';ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(5,2);ctx.lineTo(-5,2);ctx.fill();
 ctx.beginPath();ctx.arc(0,0,4.7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.stroke();ctx.restore();
}
let time=0,softQuietAt=0,softMoving=false,softSignature='';
function step(t){
 let dt=Math.min(.045,(t-time)/1000);time=t;updateEntryDoor(dt);
 if(started && !viewerOpen()){
  let f=joy.z+(keys.has('w')||keys.has('ArrowUp')?1:0)-(keys.has('s')||keys.has('ArrowDown')?1:0);
  let k=joy.x+(keys.has('d')?1:0)-(keys.has('a')?1:0);
  if(keys.has('ArrowLeft'))lookYaw-=dt*1.34;if(keys.has('ArrowRight'))lookYaw+=dt*1.34;
  yaw=lookYaw;pitch=lookPitch;
  const l=Math.max(1,Math.hypot(f,k));const v=1.59*scale*dt/l;
  const dx=v*(f*Math.sin(yaw)+k*Math.cos(yaw)),dz=v*(-f*Math.cos(yaw)+k*Math.sin(yaw));
  if(walkable(x+dx,z))x+=dx;if(walkable(x,z+dz))z+=dz;
 }
 syncField(t);window.galleryPosition={x,z,yaw,pitch,levelView,entryDoorOpen:doorEase()};
 if(!ctx2){render();}else{
  if(joy.x||joy.z||keys.size||drag?.active)softQuietAt=t+230;
  softMoving=t<softQuietAt;
  const sig=[x,z,yaw,pitch,canvas.clientWidth,canvas.clientHeight,softMoving,Math.round(doorProgress*100),Object.values(softImages).filter(i=>i.complete).length].join('|');
  if(sig!==softSignature&&t-(window.softLast||0)>28){render();softSignature=sig;window.softLast=t;}
 }
 drawMap();requestAnimationFrame(step);
}
function enter(){started=true;document.body.classList.add('entered');}
function moveTo(xx,zz,a=0){
 if(!walkable(xx,zz)){
  let ok=false;
  for(let d=3;d<=19&&!ok;d+=3)for(let k=0;k<8&&!ok;k++){
   let x1=xx+Math.cos(k*Math.PI/4)*d,z1=zz+Math.sin(k*Math.PI/4)*d;
   if(walkable(x1,z1)){xx=x1;zz=z1;ok=true;}
  }
  if(!ok)return;
 }
 if(!started&&ready)enter();x=xx;z=zz;lookYaw=yaw=a;lookPitch=pitch=0;drawMap();
}
function openPanel(n){
 clearInput();
 for(const i of ['map','refs'])$('#'+i).hidden=i!==n?true:!$('#'+i).hidden;
 drawMap();
}
$('#home').onclick=()=>{clearInput();doorTarget=0;doorProgress=0;moveTo(marks[0].x,marks[0].z,0);};
for(const b of document.querySelectorAll('aside .close'))b.onclick=()=>b.closest('aside').hidden=true;
for(const m of marks){let b=document.createElement('button');b.textContent=m.n;b.onclick=()=>{moveTo(m.x,m.z,m.yaw);$('#map').hidden=true;};$('.jumps').append(b);}
$('#loc').onclick=e=>{let b=e.currentTarget.getBoundingClientRect();const xx=(e.clientX-b.left)/b.width*505,zz=(e.clientY-b.top)/b.height*393;if(walkable(xx,zz)){moveTo(xx,zz,yaw);$('#map').hidden=true;}};
function details(o){
 $('#detailName').textContent=o.caption;const im=$('#detailImage');im.src=o.url;im.alt=o.caption;
 $('#detailNote').textContent=o.note;const cmp=$('#detailCompare');cmp.hidden=!o.compare;cmp.onclick=()=>{const show=im.getAttribute('src')!==o.compare;im.src=show?o.compare:o.url;im.alt=show?'布展方案 VIEW 7':o.caption;cmp.textContent=show?'返回作品裁图':'对照原方案 VIEW 7';};cmp.textContent='对照原方案 VIEW 7';const b=$('#detailGo');b.hidden=!o.jump;b.onclick=()=>{if(o.jump){moveTo(...o.jump);$('#refs').hidden=true;$('#detail').close();}};
 clearInput();$('#detail').showModal();
}
$('#detailClose').onclick=()=>$('#detail').close();$('#detail').onclick=()=>$('#detail').close();
for(let i=0;i<16;i++){
 let b=document.createElement('button');let pic=document.createElement('img');pic.loading='lazy';pic.src='ref/'+(i+1)+'.jpg';pic.alt='方案图 '+(i+1);
 let label=document.createElement('span');label.textContent='VIEW '+(i+1)+' · '+refs[i][3];b.append(pic,label);b.onclick=()=>details({caption:label.textContent,url:pic.src,note:'来自布展 PDF 原方案效果图。',jump:refs[i].slice(0,3)});$('#grid').append(b);
}
window.addEventListener('keydown',e=>{let k=e.key.length===1?e.key.toLowerCase():e.key;if(k==='m'&&!$('#fieldViewer').open&&!$('#detail').open){openPanel('map');return;}if(k==='r'&&!$('#fieldViewer').open&&!$('#detail').open){openPanel('refs');return;}if(started&&['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Shift'].includes(k)&&!viewerOpen()&&!/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName||'')){e.preventDefault();keys.add(k);}});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));

function pick(px,py){
 let b=canvas.getBoundingClientRect(),ar=b.width/b.height,q=Math.tan(lensFov(ar)/2),rx=(px/b.width*2-1)*ar*q,ry=(1-py/b.height*2)*q,c=camera();
 if(ctx2){c.forward=[Math.sin(yaw),0,-Math.cos(yaw)];c.up=[0,1,0];ry-=Math.tan(pitch);}
 let ray=c.forward.map((k,i)=>k+c.right[i]*rx+c.up[i]*ry);
 let hits=[];
 for(const a of artItems){
  if(a.noninteractive)continue;const normalDot=a.n[0]*ray[0]+a.n[1]*ray[2];if(normalDot>-.004)continue;
  const d=((a.point[0]-c.eye[0])*a.n[0]+(a.point[1]-c.eye[2])*a.n[1]+(a.depth||.012))/normalDot;
  if(d<.015||d>10)continue;
  const ay=c.eye[1]+d*ray[1],ax=c.eye[0]+d*ray[0],az=c.eye[2]+d*ray[2];
  const u=(ax-a.point[0])*a.right[0]+(az-a.point[1])*a.right[1];
  if(Math.abs(u)<=a.w/2&&ay>=a.y&&ay<=a.y+a.H){
   // Ray-to-picture line-of-sight test against the plan walls, before the final point.
   let occluded=false;for(let k=.05;k<d-.18;k+=.065){
    const xx=(c.eye[0]+k*ray[0])*scale+270,zz=(c.eye[2]+k*ray[2])*scale+160;
    if(walls.some(([p,q,r,s])=>!isRemovedOfficeScreen([p,q,r,s])&&xx>=Math.min(p,r)-1.12&&xx<=Math.max(p,r)+1.12&&zz>=Math.min(q,s)-1.12&&zz<=Math.max(q,s)+1.12)){occluded=true;break;}
   }
   if(!occluded)hits.push({a,d});
  }
 }
 hits.sort((p,q)=>Math.abs(p.d-q.d)<.00001?Number(!!q.a.hitOnly)-Number(!!p.a.hitOnly):p.d-q.d);
 if(hits.length){const a=hits[0].a;details({caption:a.caption,url:'art/'+a.key+'.webp',compare:a.key==='east-arch-v3'?'ref/7.jpg':null,note:a.sourceType==='field'||a.sourceType==='field-calibrated'?'开幕实拍图（2026年12月26日），按现场图校对。':a.key==='east-arch-v3'?'PDF 第 8 页（VIEW 7）：蓝白建筑图右边、蓝沙发画左边。原图未标作品名称及尺寸。':'图像裁自布展方案'+(a.sourceType==='dimension'?'尺寸图。':'效果图 VIEW '+a.src+'，不是作品原始高清图。')});}
}
const joyel=$('#stick'),lookpad=$('#lookpad'),knob=joyel.querySelector('i');let stickId=null;
function tilt(e){
 const b=joyel.getBoundingClientRect(),rx=e.clientX-b.left-b.width/2,ry=e.clientY-b.top-b.height/2;
 const d=Math.hypot(rx,ry),travel=b.width*.31,gain=clamp((d-5)/(travel-5),0,1);
 joy.x=d?rx/d*gain:0;joy.z=d?-ry/d*gain:0;
 knob.style.transform='translate('+joy.x*travel+'px,'+(-joy.z*travel)+'px)';
}
function releaseStick(){
 const id=stickId;stickId=null;joy.x=joy.z=0;knob.style.transform='';
 if(id!==null&&joyel.hasPointerCapture(id))joyel.releasePointerCapture(id);
}
function releaseLook(){
 const prev=drag;drag=null;lookpad.removeAttribute('data-active');
 if(prev?.target.hasPointerCapture(prev.id))prev.target.releasePointerCapture(prev.id);
}
function clearInput(){releaseStick();releaseLook();keys.clear();}
joyel.addEventListener('pointerdown',e=>{
 if(!started||viewerOpen()||stickId!==null||drag?.id===e.pointerId||e.button>0)return;
 e.preventDefault();stickId=e.pointerId;joyel.setPointerCapture(stickId);tilt(e);
});
function startLook(e,from){
 if(!started||viewerOpen()||drag||e.pointerId===stickId||e.button>0)return;
 if(e.pointerType==='touch'&&from==='scene'){
  const b=canvas.getBoundingClientRect(),px=e.clientX-b.left,py=e.clientY-b.top;
  if(px<25||px>b.width-25||py<28||py>b.height-48)return;
 }
 e.preventDefault();drag={id:e.pointerId,x:e.clientX,y:e.clientY,active:false,from,target:e.currentTarget};
 e.currentTarget.setPointerCapture(e.pointerId);
 if(from==='pad')lookpad.setAttribute('data-active','');
}
canvas.addEventListener('pointerdown',e=>startLook(e,'scene'));
lookpad.addEventListener('pointerdown',e=>startLook(e,'pad'));
window.addEventListener('pointermove',e=>{
 if(!started||viewerOpen())return;
 if(e.pointerId===stickId){tilt(e);return;}
 if(drag?.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.active&&Math.hypot(dx,dy)<8)return;
 drag.active=true;
 lookYaw+=dx*3.4/Math.max(520,innerWidth);
 if(!levelView)lookPitch=clamp(lookPitch-dy*.004,-MAX_PITCH,MAX_PITCH);
 drag.x=e.clientX;drag.y=e.clientY;
});
function endPointer(e){
 if(e.pointerId===stickId)releaseStick();
 if(e.pointerId===drag?.id){
  // The gallery is a walk-through: touching a painting no longer opens a separate image.
  releaseLook();
 }
}
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,endPointer);
for(const [el,isActive] of [[joyel,()=>stickId!==null],[lookpad,()=>drag?.from==='pad'],[canvas,()=>drag?.from==='scene']]){
 el.addEventListener('lostpointercapture',endPointer);
 el.addEventListener('touchmove',e=>{if(isActive()){if(e.cancelable)e.preventDefault();e.stopPropagation();}},{passive:false});
 el.addEventListener('contextmenu',e=>e.preventDefault());
}
for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>{if(started&&!viewerOpen()&&e.cancelable)e.preventDefault();},{passive:false});
window.addEventListener('blur',clearInput);
window.addEventListener('pagehide',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
const viewerState=new MutationObserver(()=>{
 const open=viewerOpen();document.body.classList.toggle('panel-open',open);if(open)clearInput();
});
for(const id of ['map','refs','detail','fieldViewer'])viewerState.observe($('#'+id),{attributes:true,attributeFilter:['hidden','open']});
// Beijing's sliding field-photograph viewer; Shanghai's real opening-day wall.
const fieldCard=$('#fieldPhoto'),fieldViewer=$('#fieldViewer'),fieldImage=fieldViewer.querySelector('img');
const fieldScenes=[
 {name:'璐汗展墙实拍',url:'opening-wall.jpg',thumb:'opening-wall-thumb.jpg',when:()=>x>274&&x<347&&z>98&&z<160},
 {name:'入口展览前言和长廊',id:177,when:()=>x>350&&x<423&&z>214&&z<292},
 {name:'北侧展区：灰蓝展墙与独立隔墙',id:352,when:()=>x>353&&x<418&&z>44&&z<135},
 {name:'静物展墙实际挂法',id:343,when:()=>x>354&&x<406&&z<43},
 {name:'东侧三幅建筑作品',id:334,when:()=>x>420&&z>26&&z<97},
 {name:'长廊四件作品展墙',id:349,when:()=>x>180&&x<274&&z>97&&z<143},
 {name:'桌区：实木桌与六把椅子',id:351,when:()=>x>170&&x<269&&z>143&&z<201},
 {name:'独立隔墙的两幅框装作品',id:170,when:()=>x>278&&x<351&&z>160&&z<202},
 {name:'入口海报',id:353,when:()=>z>310&&z<333&&x>345&&x<439}
].map(o=>o.id?{...o,url:'scene-photo/'+String(o.id).padStart(3,'0')+'.jpg',thumb:'scene-photo/'+String(o.id).padStart(3,'0')+'-thumb.jpg'}:o);
let fieldVisible=false,fieldDismissed=false,photoUntil=0,fieldActive=null,fieldLast=null;
function setFieldBaseline(){const b=$('#posterMark').getBoundingClientRect(),actions=$('#headActions').getBoundingClientRect(),height=fieldCard.getBoundingClientRect().height;fieldCard.style.setProperty('--field-baseline',Math.round(Math.max(b.bottom,actions.bottom+8+height))+'px');}
window.addEventListener('resize',setFieldBaseline);setFieldBaseline();document.fonts?.ready?.then(setFieldBaseline);
function syncField(t){const cur=fieldScenes.find(v=>v.when())||null;if(cur!==fieldLast){fieldLast=cur;fieldDismissed=false;}if(!cur&&t>=photoUntil)fieldDismissed=false;const show=!!cur&&!fieldDismissed&&!viewerOpen();if(cur&&cur!==fieldActive){fieldActive=cur;fieldCard.querySelector('img').src=cur.thumb;fieldCard.setAttribute('aria-label','查看'+cur.name);}if(show===fieldVisible)return;fieldVisible=show;fieldCard.toggleAttribute('data-active',show);fieldCard.setAttribute('aria-hidden',String(!show));fieldCard.tabIndex=show?0:-1;if(!show&&document.activeElement===fieldCard)fieldCard.blur();}
fieldCard.onclick=()=>{if(!fieldVisible||fieldViewer.open||!fieldActive)return;clearInput();fieldImage.src=fieldActive.url;fieldImage.alt='上海古典粉Ⅲ '+fieldActive.name;fieldViewer.showModal();};
$('#fieldClose').onclick=()=>fieldViewer.close();fieldViewer.onclick=e=>{if(e.target===fieldViewer)fieldViewer.close();};fieldViewer.onclose=()=>{clearInput();fieldImage.removeAttribute('src');fieldDismissed=true;photoUntil=performance.now()+4000;fieldCard.blur();};
enter();try{init();$('#note').textContent='';}catch(e){console.error(e);$('#note').textContent='3D 暂时无法启动';openPanel('refs');}
