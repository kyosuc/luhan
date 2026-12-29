'use strict';
const $=s=>document.querySelector(s), canvas=$('#scene'), gl=canvas.getContext('webgl',{antialias:true,alpha:false});
let ctx2=null, softImages={}, softRects=[];
const scale=13, X=x=>(x-270)/scale,Z=z=>(z-160)/scale;

const rooms=[
 [14,120,168,204],[138,70,169,121],[167,94,352,204],
 [351,15,486,206],[348,203,486,304],[312,295,507,375]
];
const walls=[
 [14,120,14,205],[14,120,138,120],[138,70,138,120],[138,70,163,70],[163,70,163,94],[163,94,351,94],
 [351,15,351,94],[351,15,485,15],[486,15,486,303],[312,375,507,375],[312,303,312,375],
 [312,303,352.55,303],[349,205,349,295],[14,205,349,205],
 [118,147,118,204],[167,120,167,149],[168,149,168,205],[139,94,163,94],
 [271,147,271,204],[351,139,351,167],[418,139,418,167],
 [417,36,417,95],[420.59,204,460.41,204],
 [350,295,352.55,295],[426.1,295,486,295],[486,303,507,303]
];
const extra=[];
const isPlazaEdge=([a,b,c,d])=>d===375;
const isStaffDoor=([a,b,c,d])=>a===139&&b===94&&c===163&&d===94;
// Plan coordinates in thirteenths of a metre. The as-built drawing separates
// the line of glazing from the outer metal returns by a deep recessed sill.
const leafWidth=13.85,meetingX=388.65;
const entryDoor={a:meetingX-leafWidth,m:meetingX,c:meetingX+leafWidth,
  z:295.4,w:leafWidth,maxAngle:88*Math.PI/180};
const entrancePanes=[[353.9,entryDoor.a],[entryDoor.c,424.9]];
const poster={x:340.4,z:304.28,w:1.56,h:2.327};
const normalLens=ar=>(ar<1?79:62)*Math.PI/180;
function entrancePose(ar=innerWidth/Math.max(1,innerHeight)){
 const x=390.85,z=ar<1?360:368.1;
 // Keep the exhibition poster and both operable-width leaves in a narrow
 // phone view. On a wide screen allow the illuminated right return as well.
 const left=Math.atan2(poster.x-poster.w*scale/2-x,z-poster.z-.5);
 const swing=Math.atan2(entryDoor.c+.24-x,z-entryDoor.z-.38);
 const wall=Math.atan2(475-x,z-305);
 const base=normalLens(ar),room=2*Math.atan(Math.max(.34,ar)*Math.tan(base/2)*.91);
 const right=Math.max(swing,Math.min(wall,left+room));
 const head=(left+right)*.5;
 const half=Math.tan(.5*(right-left))/.91;
 return {x,z,yaw:head,fov:Math.max(base,2*Math.atan(half/Math.max(.34,ar)))};
}
let startPose=entrancePose(),arrival=true,arrivalYaw=startPose.yaw;
function reveal(z){
 const t=Math.min(1,Math.max(0,(z-311)/(startPose.z-311)));
 return t*t*(3-2*t);
}
function lensFov(ar){
 const base=normalLens(ar);
 const k=Math.max(0,Math.min(1,(Math.cos(yaw-startPose.yaw)-.18)/.70));
 return base+(entrancePose(ar).fov-base)*reveal(z)*k*k*(3-2*k);
}
function resetEntrance(){
 clearInput();
 startPose=entrancePose();Object.assign(marks[0],startPose);
 moveTo(startPose.x,startPose.z,startPose.yaw);arrival=true;arrivalYaw=startPose.yaw;welcome='armed';
}

 const marks=[
 {n:'入口',...startPose},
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
 {n:'西侧过道',x:184,z:107,yaw:-1.82}
];
const refs=[
 [384,343,0,'入口'],[378,263,0,'前厅'],[364,234,Math.PI/2,'前台侧面'],[398,133,2.52,'中厅回望'],[383,184,0,'中厅'],
 [381,123,0,'北侧展区'],[452,124,0,'东侧展区'],[453,63,Math.PI,'东侧回望'],[453,131,-2.14,'中央隔墙'],
 [437,156,-Math.PI/2,'横向长廊'],[435,185,-Math.PI/2,'中厅西望'],[307,188,.84,'灰蓝展墙'],[305,114,Math.PI,'花束展墙'],
 [295,116,Math.PI/2,'长廊东望'],[216,170,.8,'桌区东望'],[223,130,-2.38,'桌区西望']
];
let x=marks[0].x,z=marks[0].z,yaw=startPose.yaw,pitch=0,lookYaw=startPose.yaw,lookPitch=0,started=true;
let artItems=[], groups=new Map(), ready=false, drag=null, joy={x:0,z:0},keys=new Set(),focus=null;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const MAX_PITCH=1.14; // same free-view range as Beijing official

const phoneControls=matchMedia('(pointer:coarse),(max-width:799px)');
let levelView=true;
const atDesk=()=>$('#chronicle')?.open||$('#registry')?.open;
const viewerOpen=()=>atDesk()||$('#detail').open||$('#fieldViewer').open||!$('#map').hidden||!$('#refs').hidden;
function setLevel(b){levelView=b;lookPitch=0;pitch=0;$('#lock').setAttribute('aria-pressed',String(b));$('#lock').textContent=b?'平视已锁':'自由视角';}
$('#lock').onclick=()=>setLevel(!levelView);setLevel(true);
// Actual opening photographs: white painted walls, black recessed skirting, grey polished aggregate and light stone bands.
const wallColor=[.94,.941,.939], wood=[.47,.36,.25],floor=[.586,.58,.576], ceiling=[.605,.599,.579], dark=[.155,.155,.153], strip=[.925,.929,.92];
const floorBands=[];const ceilingDetails=[];const softOverhead=[];const floorY=.008;
function floorBand(a,b,c,d){if(c-a<.08||d-b<.08)return;floorBands.push([a,b,c,d]);box(a,floorY-.002,b,c,floorY,d,[.826,.810,.782],5);}

const put=(key,vs)=>{if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...vs)};
// Allocate independent patches for the two faces of every wall. Pixel centres
// are inset from the edge to prevent adjacent atlas rows from bleeding.
const atlasWidth=2048, atlasHeight=1024, washFaces=[];
let atlasX=3,atlasY=3;
walls.forEach((rect,id)=>{
 if(isPlazaEdge(rect)||isStaffDoor(rect))return;
 const [a,b,c,d]=rect, alongX=b===d;
 const lo=Math.min(alongX?a:b,alongX?c:d)-1.15,hi=Math.max(alongX?a:b,alongX?c:d)+1.15;
 const w=Math.ceil((hi-lo)*2.1)+1,h=98;
 for(const sign of [-1,1]){
  if(atlasX+w+5>atlasWidth){atlasX=3;atlasY+=104;}
  washFaces.push({id,alongX,sign,plane:(alongX?b:a)+sign*1.15,lo,hi,w,h,ox:atlasX,oy:atlasY});
  atlasX+=w+6;
 }
});
function wallFace(a,b,c,d,n){
 if(Math.abs(n[1])>.1)return;
 const alongX=Math.abs(n[2])>.8;
 const px=(a[0]+c[0])*.5*scale+270,pz=(a[2]+c[2])*.5*scale+160;
 const mid=alongX?px:pz,p=alongX?pz:px;
 return washFaces.find(r=>r.alongX===alongX&&Math.abs(p-r.plane)<.3&&mid>=r.lo&&mid<=r.hi);
}
const stride=14;
function quad(a,b,c,d,co,key='flat',lit=0){
 const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]);
 let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
 const norm=Math.hypot(...n)||1;n=n.map(v=>v/norm);
 const tile=(lit===1||lit===17)&&wallFace(a,b,c,d,n);
 let out=[];
 for(let [p,u,v] of [[a,0,1],[b,1,1],[c,1,0],[a,0,1],[c,1,0],[d,0,0]]){
  let s=0,t=0;
  if(tile){
   const coord=tile.alongX?p[0]*scale+270:p[2]*scale+160;
   s=(tile.ox+.5+(tile.w-1)*clamp((coord-tile.lo)/(tile.hi-tile.lo),0,1))/atlasWidth;
   t=(tile.oy+.5+(tile.h-1)*clamp(p[1]/4,0,1))/atlasHeight;
  }
  out.push(...p,u,v,...co,lit,...n,s,t);
 }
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
 const a=w/2,y=bottom,mounted=count===1&&!opts.flat&&!opts.sign;
 // The photographic coordinates refer to the outside of the wall. Align the
 // back of the actual board with the paint layer instead of leaving an air gap.
 const inset=key==='entry-poster'?0:-.17/scale;
 const back=inset+.0039;
 const depth=mounted?back+(opts.back!=null?opts.depth-opts.back:opts.depth??.033)
                       :inset+(opts.sign ? .004 : .0017);
 if(mounted&&key!=='east-arch-v3'){
  const sz=inset+.0036;
  quad(p(-a-.12,y-.17,sz),p(a+.12,y-.17,sz),p(a+.12,y+H+.06,sz),p(-a-.12,y+H+.06,sz),[w,H,depth-back],'cast',key.startsWith('p4-')?22:21);
  const c=opts.edge||[.27,.26,.25],side=opts.sideColors||[c,c,c,c];
  quad(p(-a,y,back),p(a,y,back),p(a,y,depth),p(-a,y,depth),side[0].map(v=>v*.72));
  quad(p(a,y,back),p(a,y+H,back),p(a,y+H,depth),p(a,y,depth),side[1].map(v=>v*.83));
  quad(p(-a,y+H,back),p(-a,y,back),p(-a,y,depth),p(-a,y+H,depth),side[2].map(v=>Math.min(.96,v*1.04)));
  quad(p(-a,y+H,back),p(a,y+H,back),p(a,y+H,depth),p(-a,y+H,depth),side[3]);
 }
 quad(p(-a,y,depth),p(a,y,depth),p(a,y+H,depth),p(-a,y+H,depth),[1,1,1],key,count>1?17:0);
 const item={key,point:center,n,right,w,H,y,caption,src,count,depth,sourceType:opts.sourceType,noninteractive:opts.sign||false};artItems.push(item);
 return item;
}
// Plan remains the measured base layout. Opening photographs verify the existing main passages;
// height changes are visual estimates, not newly measured construction dimensions.
rooms.forEach(([a,b,c,d],j)=>{
 if(j===5)return;
 box(a,-.08,b,c,0,d,floor,2);
 const low=j===1, top=low?3.43:3.88;
 box(a,top,b,c,top+.08,d,low?[.90,.906,.90]:ceiling,3);
 if(j>=2){const bw=5.1;floorBand(a,b,c,b+bw);floorBand(a,d-bw,c,d);floorBand(a,b+bw,a+bw,d-bw);floorBand(c-bw,b+bw,c,d-bw)}
});
// Light strips visibly cross the grey terrazzo along the freestanding partitions and junctions.
for(const f of [[345,94,356,205],[413.5,35,422.5,205],[166,143,352,152],[166,198.5,349,205],[265.5,147,276.5,204],[351,199,486,208],[351,136,486,142]])floorBand(...f);



walls.forEach((wall,j)=>{if(!isPlazaEdge(wall)&&!isStaffDoor(wall))slabWall(wall,j);});
// The open court is a backdrop beyond the existing walkable covered arcade.
// Approximate scale came from the artist (700–800 m²); risers and the
// opposite gallery bays are interpretive. The sunken level is y=0.
const court={cx:404,front:375,w:27.5,depth:27.5,rise:4.65};
const westCourt=court.cx-court.w*scale/2,eastCourt=court.cx+court.w*scale/2;
const farCourt=court.front+court.depth*scale;
const plazaFloor=[[westCourt,304.2,eastCourt,farCourt]];
const stone=[.713,.694,.656],coping=[.805,.791,.753],arcade=[.529,.535,.533];
const surroundWall=(a,y,b,c,h,d,color=stone)=>box(a,y,b,c,h,d,color,26);
const curtain=(a,y,b,c,h,d,color=arcade)=>box(a,y,b,c,h,d,color,27);
const paving=(a,b,c,d)=>quad([X(a),.001,Z(b)],[X(c),.001,Z(b)],[X(c),.001,Z(d)],[X(a),.001,Z(d)],[.64,.638,.623],'flat',7);
paving(westCourt,304.05,eastCourt,farCourt);
const skyPatch=(a,b,c,d)=>quad(a,b,c,d,[.93,.917,.88],'flat',13);
skyPatch([-12,-1,48],[34,-1,48],[34,30,48],[-12,30,48]);
for(const xx of [-12,34])skyPatch([xx,-1,10],[xx,-1,48],[xx,30,48],[xx,30,10]);
skyPatch([-12,30,10],[34,30,10],[34,30,48],[-12,30,48]);
// Deep gallery canopy. Exposed conduits are above the portal in the photo.
surroundWall(westCourt,3.976,299.8,eastCourt,court.rise,375.4,[.47,.462,.442]);
for(const z1 of [316.3,337,356.3]){
 surroundWall(westCourt,3.69,z1,eastCourt,3.99,z1+2.35,[.363,.359,.346]);
}
for(const [zz,ht,r] of [[310,3.71,.11],[313,3.74,.06],[321.6,3.63,.118],[331,3.76,.065],[332.72,3.79,.037],[349,3.73,.083],[351,3.72,.078]]){
 tube(westCourt,ht,zz,eastCourt,ht,zz,r,[.439,.439,.428],26,10);
 for(let xx=288;xx<532;xx+=36.5){
  tube(xx,ht,zz,xx+.66,ht,zz,r+.012,[.298,.293,.277],26,10);
  surroundWall(xx+.18,ht+r,zz-.102,xx+.44,3.986,zz+.143,[.316,.304,.291]);
 }
}
// Recessed ground floor bays facing the entrance; upper edge and a
// translucent parapet establish street level without drawing a skyline.
// Plan +X is screen left looking out. Descend along -X, then turn right (-Z).
const stair={foot:meetingX+14,near:510,far:570,run:3.98,rise:court.rise/30,landing:19.5};
function makeArcade(x0,z0,dx,dz,span,count){
 const skin=(a,y,b,c,h,d,color,glass=false)=>{
  const u=x0+dx*a-dz*b,v=z0+dz*a+dx*b,U=x0+dx*c-dz*d,V=z0+dz*c+dx*d;
  (glass?curtain:surroundWall)(Math.min(u,U),y,Math.min(v,V),Math.max(u,U),h,Math.max(v,V),color);
 };
 const H=court.rise, bay=span/count;
 skin(-3,-.03,-1,span+3,H+.42,1.3,[.607,.593,.555]);
 skin(-1,.03,.35,span+1,3.45,1.88,[.365,.371,.36],true);
 skin(-2,3.47,1.2,span+2,H,25.2,[.586,.569,.538]);
 skin(-2,3.44,22.94,span+2,3.54,25.37,[.403,.398,.374]);
 skin(-2,H-.04,2,span+2,H+.117,25.66,coping);
 const edges=dz===1?[[0,stair.near-z0],[stair.far-z0,span]]:[[0,span]];
 for(const [a,b] of edges){
  skin(a,H+.14,23,b,H+1.12,23.32,[.75,.763,.76],true);
  skin(a,H+1.108,22.98,b,H+1.156,23.48,[.546,.548,.526]);
 }
 for(let i=0;i<=count;i++){
  const u=i*bay;
  skin(u-3.58,.001,2,u+3.58,3.5,23.83,stone);
  skin(u-3.65,0,2,u+3.65,.115,23.91,[.471,.456,.433]);
  skin(u-1.6,.012,23.88,u+1.6,3.418,24.09,[.645,.635,.606]);
  if(i===count)continue;
  for(let j=0;j<4;j++){
   const k=u+bay*j/4;
   if(j)skin(k-.24,.03,1.88,k+.24,3.43,2.1,[.263,.283,.277]);
   if(dz!==1||z0+k<=stair.near||z0+k>=stair.far)skin(k-.18,H+.08,23.34,k+.18,H+1.135,23.52,[.593,.595,.567]);
  }
  skin(u+4,2.57,1.9,u+bay-4,2.616,2.21,[.249,.243,.233]);
  skin(u+4,.025,1.93,u+bay-4,.125,2.09,[.571,.568,.541]);
 }
}
makeArcade(eastCourt,farCourt,-1,0,eastCourt-westCourt,5);
makeArcade(westCourt,farCourt,0,-1,farCourt-304.1,6);
makeArcade(eastCourt,304.1,0,1,farCourt-304.1,6);
// Shared profile for WebGL and the software view. Two flights with a level rest.
const stairProfile=[];
{
 const {foot,near,far,run,rise,landing}=stair;
 const hand=[.397,.408,.405],pale=[.755,.736,.699],end=eastCourt-25.21;
 function block(a,b,h,step){
  stairProfile.push([a,b,h]);
  surroundWall(a,0,near,b,h-.053,far,pale);
  surroundWall(a-.02,h-.053,near-.025,b,h,far+.025,coping);
  if(step)surroundWall(a-.03,h-.067,near-.01,a+.03,h-.053,far+.01,[.42,.406,.38]);
 }
 function rail(a,b,y,h,count){
  for(const z of [near+.88,far-.88]){
   tube(a,y+.96,z,b,h+.96,z,.029,hand,26,10);
   for(let j=0;j<count;j++){
    const u=a+(b-a)*j/count,v=y+(h-y)*j/count;
    tube(u,v-.02,z,u,v+.96,z,.018,hand,26,8);
   }
  }
 }
 for(let i=0;i<2;i++){
  const a=foot+i*(15*run+landing),b=a+15*run,c=i?end:b+landing,h=(i+1)*15*rise;
  for(let j=0;j<15;j++)block(a+j*run,a+(j+1)*run,(i*15+j+1)*rise,true);
  block(b,c,h,false);
  rail(a,b,i*15*rise,h,5);rail(b,c,h,h,2);
 }
 for(const z of [near+.88,far-.88]){
  tube(end,court.rise,z,end,court.rise+.96,z,.018,hand,26,8);
  tube(foot-3,.96,z,foot,.96,z,.029,hand,26,10);
 }
}
// Low rectangular stone seats across the forecourt.
for(const [a,b,c,d] of [[309,397,369,407],[296,411,306,465],[308,529,365,539],[410,633,460,643]]){
 const h=0;
 surroundWall(a+1.05,h,b+.95,c-1.05,h+.075,d-.95,[.369,.354,.322]);
 surroundWall(a,h+.075,b,c,h+.439,d,[.701,.675,.625]);
 surroundWall(a-.02,h+.44,b-.01,c+.02,h+.452,d+.02,coping);
}

// Full-height mirror next to the three flower paintings; the two original works hang on its right.
const mirror={x:272.22,z0:182.0,z1:203.7,h:3.40};
quad([X(mirror.x),.017,Z(mirror.z1)],[X(mirror.x),.017,Z(mirror.z0)],[X(mirror.x),mirror.h,Z(mirror.z0)],[X(mirror.x),mirror.h,Z(mirror.z1)],[.79,.84,.84],'mirror',10);
for(const z0 of [mirror.z0,mirror.z1-.13])box(mirror.x-.03,.017,z0,mirror.x+.035,mirror.h,z0+.13,[.57,.62,.62]);
// Plan area 1, antechamber, and area 2, the L-shaped reception desk.
// Heights are estimated from photographs. Glazing is set behind the returns.
const graphite=[.232,.220,.211],bronze=[.52,.438,.339],darkBronze=[.284,.234,.179];
const surround=[.836,.829,.805],ink=[.122,.111,.103];
const entryGlassZ=entryDoor.z;
const foyerStart=259;
const reception={a:418.45,b:259.55,c:480.85,d:295.10};
const coat=(a,y,b,c,h,d,color=bronze)=>box(a,y,b,c,h,d,color,25);
const tile=(a,y,b,c,h,d,color=graphite)=>box(a,y,b,c,h,d,color,24);
// Main shadow gap, return on left and the higher notch on the other side.
box(214,0,300,330,3.98,304.17,surround,16);
box(329.9,0,303.99,353.78,3.42,304.23,surround,16);
box(353.70,1.016,296.1,360.5,3.34,304.23,surround,16);
box(353.70,3.208,295.11,477,3.99,304.23,surround,16);
box(477,0,295.3,585,3.99,304.23,surround,16);
box(467,0,299,477.07,1.016,304.23,surround,16);
box(330,3.409,296,354.1,4,304.2,surround,16);
coat(353.7,0,295.2,354.02,1.027,304.45);
coat(353.62,1.005,295.2,360.80,1.036,304.4,darkBronze);
coat(360.45,1.02,295.2,360.77,3.206,304.45);
coat(360.55,3.15,295.16,477.12,3.208,304.45);
coat(476.76,1.003,295.18,477.08,3.21,304.46);
coat(467.1,.003,296,467.37,1.025,304.4,darkBronze);
coat(360.67,1.04,295.11,361.47,3.151,295.59,darkBronze);
coat(354,.015,295.2,424.9,.034,295.9,darkBronze);
// Warm reveal to the right of the doors, shared with the counter inside.
coat(424.7,1.015,295.8,476.94,3.167,296.23,[.344,.298,.246]);
coat(424.6,1.02,295.9,430.36,3.169,300.55);
coat(430.38,1.025,295.9,438.46,3.16,300.60,[.38,.331,.274]);
coat(438.7,1.025,295.9,476.81,3.16,300.55,[.335,.296,.26]);
box(438.46,1.038,300.27,438.71,3.15,300.58,ink);
coat(424.62,1.016,295.37,476.96,1.05,304.34,darkBronze);
box(430.37,1.051,300.68,476.6,1.062,300.98,[.999,.859,.60]);
coat(430.42,1.056,300.58,438.46,1.685,300.71,[.545,.446,.317]);
// Re-use only the gallery seal printed on this show's existing poster.
quad([X(431.18),1.115,Z(300.75)],[X(437.8),1.115,Z(300.75)],[X(437.8),1.63,Z(300.75)],[X(431.18),1.63,Z(300.75)],bronze,'flat',29);
// Quieter, tiled threshold. A single narrow joint at the material transition.
tile(349.93,.009,foyerStart,485,.017,295.47);
tile(353.83,.009,295.42,424.92,.017,304.24);
coat(350.05,.011,258.84,484.94,.017,259.02,darkBronze);
tile(349.8,.01,259,350.75,3.114,295.74);
tile(484.12,0,259,485.11,3.135,295.21);
tile(349,3.123,259,485.7,3.8,296,[.257,.242,.226]);
box(350,3.145,255.7,485,3.89,259.06,[.845,.841,.823],1);
box(350,3.116,258.48,485,3.14,259.08,[.119,.116,.107]);
for(const xx of [362,388,413,462])for(const zz of [266,286]){
 box(xx-.73,3.118,zz-1.11,xx+.73,3.13,zz+1.11,[.059,.057,.055]);
 for(const dz of [-.47,.47]){
  tube(xx,3.12,zz+dz,xx,3.108,zz+dz,.032,[.264,.238,.209],14,10);
  tube(xx,3.11,zz+dz,xx,3.103,zz+dz,.018,[.99,.943,.854],20,10);
 }
}
// Long timber seat, housed in the return beneath the introduction wall.
box(350.08,.96,255.05,351.51,3.24,259.1,wallColor,1);
box(350.08,.012,254.91,351.53,1.025,255.13,wallColor,1);
box(350.07,.04,255.1,350.32,.96,259,[.64,.627,.605],1);
box(350.84,.393,252.95,357.26,.487,292.78,[.71,.523,.337],15);
box(351.17,.368,254,356.95,.392,291.8,[.322,.229,.138],15);
for(const zz of [259.9,285.2])box(351.27,.018,zz,356.76,.39,zz+1.47,[.517,.343,.215],15);
extra.push([349.86,252.92,357.27,292.8]);
// The desk is a return, with a knee recess and a backlit display behind.
for(const [a,b,c,d] of [[418.45,259.55,469,269],[418.45,268.99,427.62,295.1],[420,295.1,467.12,302.08]]){
 coat(a+1.36,.017,b+1.1,c-.38,.14,d-.52,[.345,.291,.229]);
 tile(a,.136,b,c,.981,d,[.193,.189,.186]);
 coat(a-.15,.978,b-.1,c+.11,1.014,d+.09,[.454,.39,.313]);
 box(a+.1,1.015,b+.16,c-.05,1.027,d-.04,[.19,.186,.173],4);
}
extra.push([418.28,259.35,469.05,295.5],[420,295.1,467.24,303.4]);
tile(428,1.98,287,484.93,3.133,294.32);
tile(468.5,.018,287.33,484.93,2.13,294.55);
coat(427.3,.018,291.2,469.3,2.035,294.1,[.528,.432,.309]);
box(430.35,1.966,289.13,467.38,1.977,289.39,[.989,.866,.62]);
coat(427,.78,286.1,469.55,.82,294.92);
for(const [a,c] of entrancePanes){
 quad([X(a),.037,Z(entryGlassZ)],[X(c),.037,Z(entryGlassZ)],[X(c),3.12,Z(entryGlassZ)],[X(a),3.12,Z(entryGlassZ)],[.74,.79,.79],'entry-glass',9);
 for(const m of [a,c-.39])coat(m,.025,295.02,m+.39,3.143,295.79,darkBronze);
 for(const [lo,hi] of [[.021,.067],[1.015,1.034],[3.073,3.139]])coat(a,lo,295.06,c,hi,295.79,darkBronze);
 extra.push([a,294.98,c,295.84]);
}

// One sheet of A4 paper. Its physical corners are also the touch plane.
const sheetPoint=(a,b)=>{
 const t=-.036;
 return [421.60+a*Math.cos(t)-b*Math.sin(t),1.02748,277.55+b*Math.cos(t)+a*Math.sin(t)];
};
const deskCorners=[[sheetPoint(-1.9305,-1.365),sheetPoint(-1.9305,1.365),sheetPoint(1.9305,1.365),sheetPoint(1.9305,-1.365)]];
// A shallow lift at the free corner with continuous paper coordinates.
function paperVertex(u,v){
 const [a,y,b]=sheetPoint((.5-v)*3.861,(u-.5)*2.73);
 const lift=Math.pow(Math.max(0,(u+v-1.67)/.33),2);
 return [X(a),y+.004*lift,Z(b),u,v,1,1,1,0,0,1,0,0,0];
}
for(let i=0;i<14;i++)for(let j=0;j<14;j++){
 const p=(a,b)=>paperVertex((i+a)/14,(j+b)/14);
 put('desk-book',[...p(0,1),...p(1,1),...p(1,0),...p(0,1),...p(1,0),...p(0,0)]);
}

// Each leaf rotates about its own jamb. Keep the push direction until the
// leaves meet again, even if the visitor pauses or turns on the threshold.
let doorProgress=0,doorTarget=0,doorDirection=1,welcome='armed';
const doorEase=()=>doorProgress*doorProgress*(3-2*doorProgress);
const doorAngle=()=>doorDirection*entryDoor.maxAngle*doorEase();
function entrySegments(){
 const d=entryDoor,t=doorAngle(),span=d.w*Math.cos(t),tip=d.z-d.w*Math.sin(t);
 return [[d.a,d.z,d.a+span,tip],[d.c,d.z,d.c-span,tip]];
}
function welcomeTouch(e){
 if(welcome==='armed'&&started&&!viewerOpen()&&!(e.button>0))welcome='open';
}
function updateEntryDoor(dt){
 const dx=x-entryDoor.m,dz=z-entryDoor.z,range=Math.hypot(dx,dz);
 const facing=(dz*Math.cos(yaw)-dx*Math.sin(yaw))/Math.max(.01,range);
 if(welcome==='armed'&&(keys.has('ArrowRight')||keys.has('w')||keys.has('ArrowUp')||
    joy.z>.04||lookYaw>startPose.yaw+.025))welcome='open';
 // The poster view starts farther out than the normal approach sensor.
 if(range<45||Math.abs(dx)>27||z>startPose.z+3||facing<.05)welcome='';
 const near=Math.abs(dx)<27&&(range<33||(range<42&&facing>.68));
 const want=welcome==='open'||near||(doorTarget&&range<46);
 const side=dz>=0?1:-1;
 if(!doorProgress)doorDirection=side;
 // On a U-turn from a distance, let the old swing finish first. If anyone
 // is already close to the leaves, immediately restore the clear opening.
 const returning=!doorTarget&&doorProgress>0&&side!==doorDirection&&range>22;
 doorTarget=want&&!returning?1:0;
 doorProgress=clamp(doorProgress+dt*(doorTarget?1/.85:-1/1.2),0,1);
}

function segmentDistance(px,pz,seg){
 const [a,b,c,d]=seg,dx=c-a,dz=d-b,u=clamp(((px-a)*dx+(pz-b)*dz)/(dx*dx+dz*dz),0,1);
 return Math.hypot(px-(a+u*dx),pz-(b+u*dz));
}
function entryDoorBlocks(xx,zz){return entrySegments().some(seg=>segmentDistance(xx,zz,seg)<2.50);}
for(const [tag,a,c] of [['L',entryDoor.a,entryDoor.m],['R',entryDoor.m,entryDoor.c]]){
 const start=groups.get('flat').length,d=entryDoor.z;
 const rail=(x1,y1,x2,y2,finish=darkBronze)=>coat(x1,y1,d-.31,x2,y2,d+.31,finish);
 for(const m of [a,c-.345]){
  rail(m,.025,m+.345,3.105);
  box(m+.068,.032,d+.30,m+.124,3.086,d+.335,[.49,.429,.335],14);
 }
 rail(a,.025,c,.076);rail(a,3.062,c,3.123);
 rail(a,1.016,c,1.034);
 const hand=tag==='L'?c-1.84:a+1.84;
 rail(hand-.111,.076,hand+.111,3.064);
 const minH=tag==='L'?hand:a+.19,maxH=tag==='L'?c-.19:hand;
 for(const side of [-1,1]){
  const zp=d+side*.92;
  coat(minH,.867,Math.min(zp,d),maxH,1.08,Math.max(zp,d),[.294,.245,.18]);
  tube(hand,.068,zp,hand,3.065,zp,.0125,[.371,.296,.218],14,10);
  for(const yy of [.085,3.05])tube(hand,yy,d,hand,yy,zp,.011,darkBronze,14,8);
 }
 for(const yy of [.17,1.53,2.91]){
  const xp=tag==='L'?a+.11:c-.11;
  tube(xp,yy,d+.22,xp,yy+.1,d+.22,.014,[.365,.298,.211],14,10);
 }
 const own=groups.get('flat').splice(start);groups.set('door'+tag+'-metal',own);
 quad([X(a+.34),.075,Z(d)],[X(c-.34),.075,Z(d)],[X(c-.34),3.068,Z(d)],[X(a+.34),3.068,Z(d)],[.74,.79,.79],'door'+tag+'-glass',9);
}

const untexturedGroup=key=>key==='flat'||key==='cast'||key==='office-glass'||key==='entry-glass'||key==='mirror'||key.startsWith('doorL-')||key.startsWith('doorR-');
// Transverse luminous membrane between the exhibition bays.
// Leave the concrete ceiling fully visible along the artist's long blue wall.
for(const [a,b,c,d,y] of [[272.2,166.96,485,198.8,3.34],[273,138.9,485,167,3.294]]){
 box(a,y,b,c,3.535,d,[.922,.919,.903],1);
 ceilingDetails.push([a,b,c,d,y]);
}
box(273.1,3.301,167.2,484.85,3.336,198.53,[.986,.978,.959],30);
for(const zz of [166.46,198.45]){
 box(273.1,3.265,zz,484.89,3.347,zz+.36,[.54,.525,.487],14);
 box(273.1,3.269,zz+.32,484.89,3.34,zz+.84,[.938,.933,.919],1);
}
for(const xx of [351,418]){
 box(xx-1.17,.03,137.56,xx+1.17,3.265,137.85,[.78,.78,.765],1);
 box(xx-1.1,.03,137.28,xx+1.10,3.28,137.53,[.924,.921,.897],1);
}
box(350.01,2.983,203,420.52,3.31,206.5,wallColor,1);
box(350.02,3.30,203,420.53,3.48,206.5,[.984,.975,.957],30);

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
function tube(ax,ay,az,bx,by,bz,rad,col,lit=19,sides=8){
 let a=[X(ax),ay,Z(az)],b=[X(bx),by,Z(bz)],d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d);if(!len)return;let n=d.map(v=>v/len),v=Math.abs(n[1])<.9?[0,1,0]:[1,0,0];let u=[n[1]*v[2]-n[2]*v[1],n[2]*v[0]-n[0]*v[2],n[0]*v[1]-n[1]*v[0]],l=Math.hypot(...u);u=u.map(x=>x/l);let vv=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
 const cp=(q,t)=>q.map((x,i)=>x+rad*(u[i]*Math.cos(t)+vv[i]*Math.sin(t)));for(let i=0;i<sides;i++){
  const t=i*Math.PI*2/sides,t2=(i+1)*Math.PI*2/sides;
  quad(cp(a,t),cp(a,t2),cp(b,t2),cp(b,t),col.map(x=>x*(.96+.037*Math.sin(t))),'flat',lit);
  quad(b,cp(b,t),cp(b,t2),b,col,'flat',lit);
 }
}
// Dimmable white cylinder heads, with recessed optics and a short yoke.
// The lamp schedule is also used to bake the wall light and floor spill.
const fixtures=[];
const tracks=[[354,25,480,25,0,-1],[177,106,342,106,0,-1],[177,194,342,194,0,1],[474,26,474,247,1,0],[362,32,362,87,-1,0],[405,39,405,91,1,0],[430,37,430,92,-1,0],[430,139,430,190,-1,0],[355,193,478,193,0,1],[24,128,112,128,0,-1],[24,196,112,196,0,1],[360,208,360,245,-1,0],[425,216,460,216,0,-1],[283,149,283,181,-1,0],[258,154,258,188,1,0],[180,153,180,193,-1,0],[405,140,405,166,1,0],[363,142,363,165,-1,0]];
for(const [a,b,c,d,dx,dz] of tracks){
 let xe=Math.min(a,c),ze=Math.min(b,d),xx=Math.max(a,c),zz=Math.max(b,d);
 box(xe-.24,3.239,ze-.24,xx+.24,3.274,zz+.24,[.901,.903,.886],19);
 box(xe-.085,3.235,ze-.085,xx+.085,3.24,zz+.085,[.31,.30,.29]);
 softOverhead.push([a,3.24,b,c,3.24,d,.035,'#e6e9e7']);
 let len=Math.hypot(c-a,d-b);
 for(let t=1.5;t<len;t+=24){
  let x=a+(c-a)*t/len,z=b+(d-b)*t/len;
  box(x-.066,3.268,z-.066,x+.066,3.879,z+.066,[.51,.515,.51]);
 }
 const spacing=len/Math.max(1,Math.round(len/16));
 let points=Array.from({length:Math.max(1,Math.round(len/16))},(_,j)=>(j+.5)*spacing);
 if(a===177&&b===106) points=[14,37,61,81,111.7,119.7,130.3,142.8,153];
 if(a===177&&b===194) points=[30,61,117,136.5,157];
 if(a===354&&b===25) points=[21,43,76.7,97.7,118.5];
 if(a===430&&b===37)points=[8.5,28,48.2];
 for(let t of points){
  let x=a+(c-a)*t/len,z=b+(d-b)*t/len;
  let sx=x+dx*1.25,sz=z+dz*1.25;
  fixtures.push({x,z,dx,dz,sx,sz});
  box(x-.32,3.186,z-.32,x+.32,3.24,z+.32,[.87,.865,.845],19);
  tube(x,3.19,z,sx,3.031,sz,.052,[.94,.941,.92],19,12);
  tube(x+dx*1.07,3.054,z+dz*1.07,sx+dx*.008,3.030,sz+dz*.008,.053,[.73,.737,.727],19,12);
  tube(sx,3.03,sz,sx+dx*.02,3.027,sz+dz*.02,.046,[.31,.32,.31],19,12);
  tube(sx,3.029,sz,sx+dx*.034,3.025,sz+dz*.034,.04,[1,.985,.93],20,12);
  softOverhead.push([x,3.20,z,sx,3.04,sz,.1,'#fafbf8']);
 }
}
// Narrow exposed service runs beside the principal ducts.
for(const [a,b,c] of [[177,114,339],[356,32,480],[357,123,478],[185,187,337]]){
 for(let j=0;j<2;j++){
  const z=b+j*1.55,y=3.54-j*.027;
  tube(a,y,z,c,y,z,j?.025:.044,[.692,.69,.66],19);
  for(let x=a+10;x<c-1;x+=28){
   tube(x,y,z,x+.39,y,z,j?.033:.053,[.458,.45,.426],19);
   box(x,y,z-.065,x+.11,3.878,z+.065,[.518,.51,.49]);
  }
 }
}

// Opening photograph DSC00516 shows the end of the display wall without an L-return or projecting curtain stack.
// Opening photograph DSC00019: a shallower oak dining table with broad slab legs.
// The same joinery is used in the public gallery and the VIP room.
// Split the perimeter at every joint. Only faces exposed to air are emitted,
// so the front of a leg and the darker rail can never share a depth value.
function oakTable(cx,cz,hx,hz){
 const xs=[-hx,-hx+.55,-hx+.85,-hx+3,hx-3,hx-.85,hx-.55,hx].map(x=>X(cx+x));
 const zs=[-hz,-hz+.35,hz-.35,hz].map(z=>Z(cz+z));
 const ys=[0,.647,.70,.76];
 const stain=[[.68,.54,.35],[.537,.399,.239],[.71,.56,.365]];
 function solid(i,j,k){
  if(i<0||i>6||k<0||k>2)return false;
  if(j===2)return true;
  if(j===1)return k===1&&i>=1&&i<=5;
  return j===0&&k===1&&(i===2||i===4);
 }
 for(let j=0;j<3;j++)for(let i=0;i<7;i++)for(let k=0;k<3;k++){
  if(!solid(i,j,k))continue;
  const x=xs[i],X1=xs[i+1],z=zs[k],Z1=zs[k+1],y=ys[j],Y1=ys[j+1];
  const a=[x,y,z],b=[X1,y,z],c=[X1,y,Z1],d=[x,y,Z1];
  const e=[x,Y1,z],f=[X1,Y1,z],g=[X1,Y1,Z1],h=[x,Y1,Z1];
  const side=(p,q,r,s,shade)=>quad(p,q,r,s,stain[j].map(v=>v*shade),'flat',j===0?14.75:15.25);
  if(!solid(i,j,k-1))side(a,b,f,e,.99);
  if(!solid(i+1,j,k))side(b,c,g,f,.96);
  if(!solid(i,j,k+1))side(c,d,h,g,.98);
  if(!solid(i-1,j,k))side(d,a,e,h,.945);
  if(!solid(i,j+1,k))side(e,f,g,h,1.015);
  if(j>0&&!solid(i,j-1,k))side(d,c,b,a,.90);
 }
}

const tables=[{cx:226,cz:171,hx:16.25,hz:6.4,chairZ:10.8},{cx:67,cz:164,hx:18,hz:10,chairZ:15}];
for(const {cx,cz,hx,hz,chairZ} of tables){
 oakTable(cx,cz,hx,hz);extra.push([cx-hx,cz-hz,cx+hx,cz+hz]);
 for(const shift of [-10.5,0,10.5])for(const side of [-1,1]){
  let xx=cx+shift,zz=cz+side*chairZ;box(xx-3,.42,zz-3,xx+3,.47,zz+3,[.105,.105,.111],18);
  extra.push([xx-2.6,zz-2.6,xx+2.6,zz+2.6]);
  const c=[.108,.109,.118],p=(dx,y,dz)=>[X(xx+dx),y,Z(zz+side*dz)];
  for(const e of [2.4,2.83])quad(p(-3,.45,e),p(3,.45,e),p(2.77,.91,e+.72),p(-2.77,.91,e+.72),c,'flat',18);
  for(const d of [-1,1])quad(p(3*d,.45,2.4),p(3*d,.45,2.83),p(2.77*d,.91,3.55),p(2.77*d,.91,3.12),[.14,.14,.15],'flat',18);
  quad(p(-2.77,.91,3.12),p(2.77,.91,3.12),p(2.77,.91,3.55),p(-2.77,.91,3.55),[.17,.17,.172],'flat',18);
  for(let dx of [-2.7,2.7])for(let dz of [-2.6,2.6])box(xx+dx-.24,0,zz+dz-.24,xx+dx+.24,.43,zz+dz+.24,[.108,.105,.112],18);
 }
}
// The published plan distinguishes the narrow corridor (4), VIP room (5)
// and multifunction room (6). Keep the last two beyond the visitor route.
// The glass is set into a side return, not across the entire gallery axis.
const officeDoor={x:118,z0:120.97,z1:147.05,h:2.79,doorH:2.69};
const ox=officeDoor.x,oz0=officeDoor.z0,oz1=officeDoor.z1,oh=officeDoor.h,dh=officeDoor.doorH;
// Travelling west, the framed wall ends before the passage. The glass line
// sits around the corner, past the dark return.
box(139,2.754,94,199,3.036,120.1,[.918,.915,.901],1);
box(139,2.755,119.7,167.9,3.33,121.23,[.931,.93,.915],1);
box(138.7,2.732,94.7,166.2,2.768,119.4,[.768,.752,.72],1);
box(138.4,2.73,94.8,198.85,2.759,95.03,[.319,.308,.287],14);
tile(139.06,0,94.15,139.76,2.766,120.4,[.206,.207,.206]);
tile(138.76,.009,94.56,168.12,.017,120.93);
tile(118.14,.009,120.41,166.01,.017,150.5);
tile(118.13,0,120.1,140.03,2.78,121.29,[.196,.195,.19]);
tile(139.04,0,119.3,140.52,2.78,121.41,[.199,.191,.187]);
box(118.05,2.732,120,166.47,3.88,151.36,[.301,.287,.269],1);
// Flush service door off the passage into the multipurpose area.
box(138.9,0,93.94,163.33,2.82,94.3,[.209,.208,.201]);
for(const [a,c] of [[139.24,149.11],[149.31,162.92]])box(a,.016,94.28,c,2.715,94.53,[.786,.788,.778],1);
box(150.1,.867,94.54,150.25,1.173,94.75,[.3,.282,.242],14);
// An alcove with the white shelves visible through the glazing.
box(160.9,0,121,165.97,2.736,150.6,[.918,.914,.896],1);
for(const y of [.785,1.167,1.56,1.952,2.351,2.719]){
 box(158.33,y,121,161.63,y+.023,150.55,[.946,.937,.901],1);
 box(158.61,y-.014,122,158.81,y,150.31,[.984,.945,.87],30);
}
box(158.25,.01,121,161,.78,150.7,[.926,.913,.883],1);
box(118.04,.012,150.29,166.62,3.66,151.41,[.92,.914,.894],1);
extra.push([158.08,122,166.85,151.48],[118.12,150.22,167,151.43]);
for(const xx of [141.15,152.41,163.67]){
 tube(xx,2.764,107,xx,2.719,107,.052,[.41,.4,.363],14,10);
 tube(xx,2.73,107,xx,2.712,107,.028,[.99,.951,.857],20,10);
}
// Narrow bronze glazing at the VIP threshold. Pale oak can be seen beyond it.
for(const zz of [oz0,oz1-.41,138.66])coat(ox-.28,.012,zz,ox+.28,oh,zz+.41,darkBronze);
for(const yy of [.026,1.017,dh,oh-.04])coat(ox-.27,yy,oz0,ox+.27,yy+.023,oz1,darkBronze);
quad([X(ox),.047,Z(oz0+.26)],[X(ox),.047,Z(oz1-.29)],[X(ox),oh,Z(oz1-.29)],[X(ox),oh,Z(oz0+.26)],[.756,.764,.746],'office-glass',8);
coat(118.27,.867,137.46,118.84,1.18,137.85,darkBronze);
box(15,.001,120.67,117.98,.016,203.92,[.807,.735,.636],28);
box(14.86,2.758,120.68,118.14,3.63,204.18,[.958,.953,.925],1);
box(15.06,0,121.19,21.43,2.759,204.04,[.966,.957,.932],1);
for(const y of [.734,1.104,1.477,1.85,2.22,2.593]){
 box(21.33,y,138,26.36,y+.029,185,[.962,.952,.93],1);
 box(25.57,y-.012,138.19,25.81,y,184.84,[.995,.973,.89],30);
}
box(21.31,0,138,26.37,.738,185,[.945,.94,.924],1);
for(const zz of [120.91,146.83])box(115.84,0,zz,119.49,2.79,zz+.32,[.261,.242,.226],25);

// Exclude photographed returns, wall and cast shadows BEFORE resampling.
// Native image margins [left, top, right, bottom] in pixels and the
// separately observed left return (sRGB) in the oblique installation view.
const paintingFaces = {
 'p4-1': {inset:[16,8,18,5],  edge:[63,66,71]},
 'p4-2': {inset:[8,7,14,13],  edge:[106,88,71]},
 'p4-3': {inset:[8,9,18,15],  edge:[178,161,135]},
 'p4-4': {inset:[4,10,13,9],  edge:[180,157,130]},
 'p4-5': {inset:[9,5,4,8],    edge:[206,200,195]},
 'p4-6': {inset:[8,4,13,8],   edge:[208,206,200]},
 'p4-7': {inset:[20,3,7,8],   edge:[166,140,117]},
 'p4-8': {inset:[18,10,9,6],  edge:[204,205,208]}
};
function artURL(key){return key==="entry-title"?"art/entry-lettering.webp":"art/"+key+".webp"}
function artSourceRect(key,img){
 const w=img.naturalWidth,h=img.naturalHeight,face=paintingFaces[key];
 if(!face)return [0,0,w,h];
 const [l,t,r,b]=face.inset;
 return [l,t,w-l-r,h-t-b];
}
// Keep the same board material around all four edges. panel() applies
// directional shading, with extra occlusion underneath the board.
function boardColors(key){
 const base=paintingFaces[key].edge.map(v=>v/255);
 return [base.map(v=>v*.60),base,base,base.map(v=>v*1.08)];
}
function drawArtColumn(img,key,u,i,y,height){
 const [sx,sy,w,h]=img.faceRect??=artSourceRect(key,img);
 ctx2.drawImage(img,sx+Math.min(w-1,Math.floor(u*w)),sy,1,h,i,y,1,height);
}

const wallTitles=['前厅 · 暖粉展墙','东侧 · 暖粉展墙','北侧 · 灰蓝展墙','长廊 · 灰蓝展墙','桌区 · 暖粉展墙'];
for(const [i,p] of window.PANELS.entries()){
 const base=panel(p.k==='p4'?'p4-wall':p.k,p.x,p.z,p.dir,p.w,p.h,p.b,wallTitles[i],p.v,p.parts.length,{flat:true,depth:.010,sourceType:p.k==='p4'?'field':'field-calibrated'});
 for(const [j,a] of p.parts.entries()){
  const dx=(a.u-.5)*p.w,tx=p.x+base.right[0]*dx*scale,tz=p.z+base.right[1]*dx*scale,caption=wallTitles[i]+' · 作品 '+(j+1);
  if(p.k==='p4'){
   const depth=(j===4||j===5)?.062:(a.h>.65?.052:.043);
   panel(a.k,tx,tz,p.dir,a.w,a.h,a.b,caption,p.v,1,{depth,back:.013,shadowPlane:.012,shadow:[.075,.12,.18],shadowSoft:[.23,.32,.43],sideColors:boardColors(a.k),sourceType:'field'});
  }
  else panel(a.k,tx,tz,p.dir,a.w,a.h,a.b,caption,a.photo,1,{depth:.052,edge:a.edge,shadow:p.paintColor?.map(v=>v/255*.68),noLabel:true,sourceType:'field-calibrated'});
 }
}
for(const a of window.WORKS){
 const title=a.k==='east-arch-v3'?'东区 · 拱形作品':a.k.startsWith('entry-facing')?'前厅隔墙背面 · 作品图像':a.k.startsWith('back-')?'隔墙及侧墙 · 作品图像':'作品图像';
 panel(a.k,a.x,a.z,a.dir,a.w,a.h,a.b,title,a.photo||a.v,1,{edge:a.edge,sourceType:a.source==='opening-photo'?'field-calibrated':undefined});
}

// Actual entrance introduction vinyl and exterior framed exhibition poster, photographed at opening.
panel('entry-title',350.32,242.0,'E',1.87,1.17,.89,'展览前言',88,1,{sign:true,flat:true,depth:.015});
panel('entry-poster',poster.x,poster.z,'S',poster.w,poster.h,.38,'展览海报',353,1,{edge:[.56,.55,.51],noLabel:true,sourceType:'field-calibrated'});
const vs="attribute vec3 aPos,aCol,aNormal;\nattribute vec2 aUV,aWash;\nattribute float aLit;\nuniform vec3 uEye,uRight,uUp,uFwd,uHinge;\nuniform vec2 uLens,uDepth,uTurn;\n#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec3 pos,col,normal;\nvarying vec2 uv,washUV;\nvarying float lit;\nvec3 swing(vec3 v){return vec3(v.x*uTurn.x-v.z*uTurn.y,v.y,v.x*uTurn.y+v.z*uTurn.x);}\nvoid main(){\n vec3 pp=swing(aPos-uHinge)+uHinge;\n vec3 v=pp-uEye;float z=dot(v,uFwd);\n gl_Position=vec4(dot(v,uRight)*uLens.x,dot(v,uUp)*uLens.y,uDepth.x*z+uDepth.y,z);\n uv=aUV;pos=pp;normal=swing(aNormal);col=aCol;lit=aLit;washUV=aWash;\n}\n";
const fs="#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform sampler2D uTex,uMirror,uGrain,uLightMap,uStamp;\nuniform float textured,uReflection,uMirrorX,uMirrorReady;\nuniform vec2 uViewport;\nuniform vec3 uPlazaEye;\nvarying vec2 uv;\nvarying vec3 pos,col,normal;\nvarying float lit;\n\n// Soft overcast skylight above the sunken square, no scenic backdrop.\nvec3 nearGround(){return vec3(.596,.583,.55);}\n// local east / up / south. Sun elevation controls both the sky and its bounce.\nuniform vec4 uClimate,uSun,uWind,uWeather;\nfloat hashSky(vec2 p){\n vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));\n p3+=dot(p3,p3.yzx+33.33);\n return fract((p3.x+p3.y)*p3.z);\n}\nfloat vapour(vec2 p){\n vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);\n return mix(mix(hashSky(a),hashSky(a+vec2(1.,0.)),b.x),mix(hashSky(a+vec2(0.,1.)),hashSky(a+1.),b.x),b.y);\n}\nvec3 skyTone(vec3 ray){\n float h=smoothstep(.015,.94,ray.y),cloud=uClimate.y;\n vec3 zenith=mix(vec3(.44,.62,.777),vec3(.578,.697,.784),uWind.w);\n vec3 noon=mix(vec3(.962,.924,.86),zenith,pow(h,.47));\n float shine=max(dot(ray,uSun.xyz),0.);\n noon+=vec3(.15,.128,.097)*pow(shine,15.);\n noon=mix(noon,mix(vec3(.875,.871,.854),vec3(.634,.669,.717),h),cloud);\n vec3 dusk=mix(vec3(.95,.621,.44),vec3(.32,.391,.533),sqrt(h));\n vec3 night=mix(vec3(.192,.201,.254),vec3(.035,.058,.103),sqrt(h));\n return mix(mix(night,noon,uClimate.x),dusk,uSun.w*(.47+.5*shine)*(1.-.6*cloud));\n}\nvec3 daylight(vec3 ray){\n vec2 p=ray.xz/max(.16,.18+ray.y)*vec2(1.48,2.77)+vec2(uWind.y,uWeather.x);\n float v=.58*vapour(p)+.28*vapour(p*2.7+7.)+.14*vapour(p*6.6);\n float cover=smoothstep(.63,1.06,v+uClimate.y*.65)*smoothstep(.015,.38,uClimate.y);\n vec3 light=mix(vec3(.242,.249,.294),vec3(.973,.961,.93),uClimate.x);\n light+=vec3(.16,.015,-.09)*uSun.w;\n return mix(skyTone(ray),light*(.77+.24*v),cover*.72*smoothstep(.03,.24,ray.y));\n}\nvec3 ambientCourt(vec3 c){\n vec3 cool=c*vec3(.197,.232,.321)+vec3(.016,.017,.024);\n vec3 day=(1.-.085*uClimate.z-.045*uClimate.y)*c*mix(vec3(1.,.992,.978),vec3(.88,.9,.933),uClimate.y);\n vec3 litCourt=mix(cool,day,uClimate.x)+vec3(.149,.067,.017)*uSun.w;\n float porch=1.-smoothstep(10.5,17.4,pos.z);\n return litCourt+vec3(.21,.158,.095)*porch*(1.-uClimate.x)*(.55+.45*c);\n}\n// Clip each sheet to visible geometry, keeping precipitation past the canopy.\nvec3 air(vec3 c){\n if(pos.z<16.55)return c;\n vec3 ray=pos-uPlazaEye;\n if(ray.z<=.01)return c;\n float flakes=uClimate.w,amount=max(uClimate.z,flakes);\n float distanceOut=min(length(ray),pos.z-16.55);\n vec3 mist=mix(vec3(.155,.178,.225),vec3(.817,.833,.85),uClimate.x);\n c=mix(c,mist,1.-exp(-.058*uWeather.z*distanceOut));\n if(amount<.01)return c;\n float snow=step(.01,flakes);\n for(int i=0;i<3;i++){\n  float n=float(i),t=(16.85+n*2.37-uPlazaEye.z)/ray.z;\n  if(t>0.&&t<1.){\n   vec2 q=uPlazaEye.xy+ray.xy*t;\n   float gust=.86+.14*sin(.85*uWind.z+1.23*n);\n   float slant=(uWind.x-uWeather.w*clamp(ray.x/ray.z,-1.,1.))*gust;\n   vec2 p=vec2(q.x+q.y*slant,q.y)*mix(vec2(8.,3.7),vec2(4.2),snow);\n   p.y+=uWind.z*(1.+.118*n)*mix(9.+11.*amount,2.38,snow);\n   p.x+=n*53.+.21*snow*sin(p.y*.54+uWind.z);\n   vec2 k=floor(p);float r=hashSky(k);\n   vec2 a=fract(p)-.5-vec2(.78*(hashSky(k+4.)-.5),.47*(hashSky(k+1.)-.5));\n   float m=length(a/mix(vec2(.038+.03*amount,.14+.26*amount),vec2(.083),snow));\n   float drop=(1.-smoothstep(.04,1.,m))*step(r,amount*.79);\n   c=mix(c,mix(vec3(.54,.59,.65),vec3(.968,.979,.99),uClimate.x),drop*mix(.24+.23*amount,.74,snow));\n  }\n }\n return c;\n}\n\nvec3 irradianceAt(vec2 xz){\n return texture2D(uLightMap,(xz*13.+vec2(270.,160.))/vec2(512.,400.)).rgb;\n}\nfloat fifth(float x){float q=x*x;return q*q*x;}\n// Hemispherical approximation for rough reflections. A downward ray\n// sees the floor, an upward one sees the lower ceiling or the open sky.\nvec3 lobbyEnv(vec3 ray){\n float h=pos.y+ray.y*3.6;\n vec3 interior=mix(vec3(.58,.58,.57),vec3(.847,.84,.819),smoothstep(-.45,.65,h));\n interior=mix(interior,vec3(.615,.61,.596),smoothstep(2.35,3.8,h));\n vec3 outside=mix(nearGround(),skyTone(ray),smoothstep(-.38,0.,ray.y));\n return mix(interior,outside,smoothstep(-.14,.28,ray.z));\n}\nuniform sampler2D uWall,uGloss;\nuniform float uUnder,uGlossReady;\nvarying vec2 washUV;\nvec3 wash(vec3 c){\n vec3 wm=vec3(.46,.485,.0);\n if(washUV.x>.0)wm=texture2D(uWall,washUV).rgb;\n // Calibrated to the blue wall photographed at opening. Its source already\n // contains the scallops, so don't apply a second layer of directional light.\n float light=2.*wm.r;\n if(lit>16.5){\n  if(abs(pos.z+4.975)<.08 && pos.x>0.6 && pos.x<5.55)\n   return c*vec3(.907,.94,.955)*(.965+.050*smoothstep(.55,2.6,pos.y));\n  light=.921+.46*(light-.954);\n }\n vec2 q=abs(normal.x)>.6?pos.zy:pos.xy;\n vec4 grain=texture2D(uGrain,q*.482)-.5;\n float tint=2.*wm.g-1.;\n if(abs(pos.z+4.975)<.064) tint+=.61*smoothstep(-.86,1.,pos.x)*(1.-smoothstep(5.5,6.58,pos.x));\n vec3 k=vec3(1.+.037*tint,1.-.002*tint,1.-.05*tint);\n return min(vec3(.995),c*k*light+.009*grain.r+.007*grain.g);\n}\n\nvoid main(){\n vec3 c=col;\n if(uReflection>.5&&pos.x<=uMirrorX+.008)discard;\n  if(uUnder>.5 && (pos.y<=.018 || lit>6.5&&lit<7.5))discard;\n if(lit>20.5 && lit<22.5){\n  // UV in wall metres. The lower cast edge has greater penumbra than\n  // the top contact shadow, and the light comes from above the panel.\n  vec2 size=col.xy;\n  vec2 p=vec2(uv.x,1.-uv.y)*(size+vec2(.24,.23))-vec2(.12,.17);\n  float thick=col.z;\n  float drop=thick*(lit>21.5?1.52:1.75);\n  float down=1.-clamp((p.y+drop)/(size.y+drop),0.,1.);\n  float offset=thick*(.05+.19*down)*sin(pos.x*1.72+pos.z*2.9);\n  float q=abs(p.x-size.x*.5-offset)-size.x*.5-(.002+thick*.10)*down;\n  float sdf=max(q,max(-drop-p.y,p.y-size.y+.0005));\n  float penumbra=.0025+thick*(.05+down*.117);\n  float body=1.-smoothstep(-penumbra,penumbra,sdf);\n  float fall=length(max(abs(p-.5*size)-.5*size,vec2(0.)));\n  float contact=.22*exp(-fall*90.)+.067*exp(-fall*25.);\n  float alpha=contact+(lit>21.5?.625:.336)*body*(.75+.25*down);\n  gl_FragColor=vec4(.023,.026,.037,min(.82,alpha));return;\n }\n if(lit>22.5 && lit<23.5){\n  vec3 ray=normalize(uPlazaEye-pos);\n  vec2 gUV=gl_FragCoord.xy/max(uViewport,vec2(1.));\n  float q=pow(1.-clamp(abs(dot(ray,normal)),0.,1.),3.);\n  vec3 l=vec3(.89,.895,.883)*(.55+.35*smoothstep(.0,2.4,pos.y));\n  gl_FragColor=vec4(l,.012+.11*q);return;\n }\n\n if(textured>.5){\n  vec4 t=texture2D(uTex,uv);\n  if(textured>1.5){gl_FragColor=t;return;}if(t.a<.45)discard;\n  c=t.rgb;\n  if(lit<.5){gl_FragColor=vec4(c,1.);return;}\n }\n vec3 V=normalize(uPlazaEye-pos);\n if(lit>12.5&&lit<13.5){gl_FragColor=vec4(air(daylight(-V)),1.);return;}\n if(lit>6.5&&lit<7.5){\n  // A finite stone court, recessed below grade with an open centre.\n // The three retaining walls have actual depth. The haze is strongest at\n // their parapets so the upper storey dissolves into overcast light.\n vec2 q=pos.xz*13.+vec2(270.,160.);\n vec2 ground=(q-vec2(404.,375.))/13.;\n float d=length(pos.xz-uPlazaEye.xz);\n float openAir=smoothstep(-5.3,1.8,ground.y+.05*ground.x);\n float edge=min(13.75-abs(ground.x),27.5-ground.y);\n vec2 grid=ground/vec2(1.05,.785)+vec2(.55,.14);\n vec2 seam=abs(fract(grid+.5)-.5);\n float dif=min(seam.x,seam.y*.75);\n float join=(1.-smoothstep(.0008,.003+.00071*d,dif))*(1.-smoothstep(3.,17.,d));\n float lip=(1.-smoothstep(.0004,.006+.00051*d,abs(dif-.008)))*(1.-smoothstep(1.,10.,d));\n vec3 small=texture2D(uGrain,ground*.479).rgb-.5;\n vec3 cloud=texture2D(uGrain,mat2(.046,.018,-.018,.046)*ground).rgb-.5;\n float value=texture2D(uGrain,(floor(grid)+.5)/512.).r-.5;\n float grain=.042*small.b+.028*small.g+.019*small.r+.029*cloud.g+.037*value;\n float shade=.74+.26*openAir-.245*(1.-smoothstep(.6,4.2,edge));\n float contact=exp(-abs(q.y-304.)*.48)*(.13-.105*smoothstep(351.,355.,q.x)*(1.-smoothstep(421.,425.,q.x)));\n vec2 seat=max(abs(q-vec2(339.,402.))-vec2(30.,5.),0.);\n float sd=length(seat);\n contact+=.096*exp(-sd*.10)+.24*exp(-sd*.81);\n seat=max(abs(q-vec2(301.,438.))-vec2(5.,27.),0.);\n contact+=.28*exp(-length(seat)*.29);\n seat=max(abs(q-vec2(336.5,534.))-vec2(28.5,5.),0.);\n contact+=.19*exp(-length(seat)*.105)+.25*exp(-length(seat)*.75);\n seat=max(abs(q-vec2(435.,638.))-vec2(25.,5.),0.);\n contact+=.15*exp(-length(seat)*.115)+.26*exp(-length(seat)*.75);\n seat=max(abs(q-vec2(480.1,540.))-vec2(77.45,30.),0.);\n contact+=.19*exp(-length(seat)*.18);\n vec3 stone=vec3(.755,.746,.724)+grain-.101*join+.014*lip;\n vec3 light=vec3(.923,.903,.858)*.15*openAir*(1.-smoothstep(1.2,10.,abs(ground.x+2.95)));\n float shaft=.062*exp(-pow(abs(ground.x+.48*ground.y+1.85+cloud.g*.3),2.)*.43);\n vec3 ambient=stone*(shade-contact)+light+shaft*(1.-uClimate.y)*vec3(1.,.945,.84);\n ambient-=.035*smoothstep(-.4,.15,ground.y)*(1.-smoothstep(.12,1.5,ground.y));\n float veil=smoothstep(3.,31.,d)*.58;\n c=mix(ambient,vec3(.884,.872,.841),veil);\n float exposed=smoothstep(-.3,1.45,ground.y)*smoothstep(1.4,2.65,edge);\n float damp=exposed*uWeather.y*clamp(.89+.36*cloud.r+.22*value,0.,1.);\n c=mix(c,vec3(.938,.938,.923),exposed*uClimate.w*.39);\n c=ambientCourt(c)*(1.-.235*damp);\n c=mix(c,skyTone(reflect(-V,vec3(0.,1.,0.))),(.12+.25*pow(1.-clamp(V.y,0.,1.),4.))*damp);\n gl_FragColor=vec4(air(c),1.);return;\n\n }\n if(lit>9.5&&lit<10.5){\n  vec3 reflected=texture2D(uMirror,gl_FragCoord.xy/max(uViewport,vec2(1.))).rgb;\n  gl_FragColor=vec4(mix(vec3(.73,.79,.79),reflected*vec3(.973,.982,.979)+.009,uMirrorReady),1.);\n  return;\n }\n vec3 N=normal*inversesqrt(max(.0001,dot(normal,normal)));\n if(dot(N,V)<0.)N=-N;\n float cosine=clamp(dot(N,V),0.,1.);\n float grazing=fifth(1.-cosine);\n vec3 R=reflect(-V,N);\n vec3 axis=abs(N);\n vec2 plane=axis.y>.707?pos.xz:(axis.x>axis.z?pos.zy:pos.xy);\n float foot=smoothstep(.0,.32,pos.y);\n  if(lit>23.5){\n  vec2 q=pos.xz*13.+vec2(270.,160.);\n  float d=length(uPlazaEye-pos);\n  vec4 grain=texture2D(uGrain,plane*.533)-.5;\n  float n=.028*grain.r+.048*grain.b+.055*grain.g;\n  if(lit<24.5){\n   // Narrow stone tiles wrap from the floor up the wall and over the desk.\n   vec2 st=(axis.y>.7?plane:plane.yx)/vec2(.061,.255);\n   vec2 seam=abs(fract(st+.5)-.5)*vec2(.061,.255);\n   float gr=(1.-smoothstep(.00045,.0011+d*.00038,min(seam.x,seam.y)))*(1.-smoothstep(1.9,8.,d));\n   vec4 block=texture2D(uGrain,(floor(st)+.5)/512.)-.5;\n   vec3 tint=vec3(.072,.059,.046)*block.r+vec3(.039,.025,.011)*block.b;\n   float ao=clamp(2.*irradianceAt(pos.xz).r,.0,1.17);\n   float tileLight=.926+.10*axis.y+.06*(1.-cosine);\n   tileLight*=.73+.27*smoothstep(.0,.46,pos.y)+axis.y*.24;\n   vec3 finish=c*tileLight+(tint*(1.-smoothstep(2.,11.,d))+n+.066*gr);\n   if(axis.y>.8&&pos.y<.03){\n    float transmission=exp(-pow(abs((q.x-389.+.33*(q.y-271.))/37.),2.));\n    float patchLight=smoothstep(261.,295.,q.y)*transmission;\n    finish*=.34+.65*ao;\n    finish+=vec3(.129,.123,.114)*patchLight*(.22+.78*uClimate.x);\n    if(uGlossReady>.5&&uUnder<.5&&uReflection<.5){\n     vec2 st0=gl_FragCoord.xy/uViewport;\n     vec3 reflectance=texture2D(uGloss,st0).rgb;\n     finish=mix(finish,reflectance,(.074+.083*grazing)*ao);\n    }\n   }else{\n    finish*=.84+.16*foot;\n    finish+=.067*max(0.,R.y)*vec3(.956,.87,.745);\n   }\n   if(q.x<170.)finish*=.832;\n   c=finish;\n  }else if(lit<25.5){\n   // Fine horizontal brushed bronze. Light is recessed in the fascia.\n   float brush=texture2D(uGrain,vec2(plane.x*.135,plane.y*1.1)).a-.5;\n   float inlay=exp(-max(.0,pos.y-1.046)*7.9)*step(1.02,pos.y)*smoothstep(423.,431.,q.x)*smoothstep(294.,298.,q.y);\n   float glow=exp(-abs(pos.y-1.94)*2.65)*smoothstep(424.,436.,q.x)*(1.-smoothstep(292.,294.,q.y));\n   float shadow=.90+.11*max(.0,N.x)+.05*axis.y-.077*exp(-7.*abs(pos.y-3.15));\n   vec3 sky=lobbyEnv(R);\n   vec3 bronze=c*(.846*shadow+.081*brush+n)+vec3(1.,.806,.551)*(.36*inlay+.14*glow);\n   float line=exp(-abs(R.y-.19+.13*R.x)*13.);\n   c=mix(bronze,sky*vec3(.862,.781,.66),.091+.18*grazing)+line*vec3(.067,.057,.044);\n   c*=.81+.19*foot;\n  }else if(lit<27.5){\n   vec3 haze=vec3(.906,.892,.857);\n   float height=smoothstep(.15,5.75,pos.y);\n   float fade=.10+.47*smoothstep(3.,29.,d)+.115*height;\n   float uplight=smoothstep(2.95,5.97,pos.y);\n   float shelter=smoothstep(0.,.55,pos.y);\n   float toWall=min(178.75-abs(q.x-404.),732.5-q.y);\n   float recess=(1.-smoothstep(2.,27.,toWall))*(1.-smoothstep(3.43,3.54,pos.y));\n   float ceilingShade=exp(-abs(pos.y-3.44)*2.1)*recess;\n   vec3 base=c*(.84+.16*max(N.y,0.)+.06*abs(N.x))+.035*uplight+n*.55;\n   if(lit>26.5){\n    float glazing=.08*grain.g+.02*grain.r+.08*smoothstep(0.,1.4,R.y+.44);\n    base=base*.85+vec3(.933,.967,1.)*glazing;\n    if(pos.y>4.5)base+=vec3(.047,.054,.072);\n   }\n   base*=.864+.136*shelter-.152*recess-.14*ceilingShade;\n   // Small contact shadows on the raised landing and around the nosings.\n   if(q.y>=389.&&q.y<=606.&&q.x>=419.6&&q.x<=559.3){\n    vec2 gap=max(abs(q-vec2(444.5,452.))-vec2(24.5,6.),0.);\n    float saddle=1.-smoothstep(.0,.009,abs(pos.y-.62));\n    float bed=saddle*(.23*exp(-length(gap)*.41)+.082*exp(-abs(q.y-462.)*.31));\n    float run=clamp((q.y-462.)/4.62,.0,26.);\n    float face=1.-smoothstep(.0,.05,abs(pos.y-(.62+.155*ceil(run))));\n    float treadShade=.18*face*exp((fract(run)-1.)*7.)*axis.y;\n    base*=1.-bed-treadShade;\n   }\n   if(q.y<376.&&pos.y>3.32){\n    fade=.025+.07*smoothstep(6.,25.,d);\n    base*=.76+.18*smoothstep(302.,375.,q.y);\n   }\n   c=ambientCourt(mix(base,haze,fade));\n   // Neutral matte doors borrow light from the same stone surround. No emission.\n   if(lit>26.5&&pos.y<3.45){\n    vec3 neutral=vec3(.62,.619,.605)+n*.45+.035*smoothstep(.0,3.4,pos.y);\n    vec3 pane=ambientCourt(mix(neutral,haze,fade*.68));\n    pane*=.84+.115*uClimate.x+.035*smoothstep(.0,1.1,pos.y);\n    c=mix(c,pane,recess);\n   }\n   c=air(c);\n  }else if(lit<28.5){\n   vec2 board=pos.xz/vec2(1.48,.174);\n   vec2 s=abs(fract(vec2(board.x+.5*mod(floor(board.y),2.),board.y))-.5);\n   float joint=smoothstep(.485,.499,max(s.x,s.y))*(1.-smoothstep(.3,8.,d));\n   float fibre=texture2D(uGrain,vec2(plane.x*.3,plane.y*1.72)).a-.5;\n   float daylight=.942+.08*smoothstep(46.,121.,q.x);\n   float contact=clamp(2.*irradianceAt(pos.xz).r,.32,1.05);\n   c=c*(daylight+.093*fibre-.044*joint)+.023*grain.r;\n   c*=.107+.893*contact;\n  }else if(lit<29.5){\n   float mask=texture2D(uStamp,vec2(.3201,.9187)+uv*vec2(.0698,.0459)).r;\n   float metal=smoothstep(.18,.443,mask);\n   c=mix(vec3(.124,.107,.079),vec3(.503,.423,.326)+.19*pow(uv.y,3.),metal);\n  }else{\n   float rim=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));\n   c=c*(.982+.016*smoothstep(0.,.087,rim));\n  }\n  gl_FragColor=vec4(c,1.);return;\n }\n\n if(lit>8.5&&lit<9.5){\n  // Air / glass / air, both interfaces with incoherent internal bounces.\n  float f=.042+.958*grazing;\n  float pane=2.*f/(1.+f);\n  vec3 env=lobbyEnv(R);\n  // A soft reflection of the opposing parapet interrupted by the soffit.\n  float zf=max(.001,R.z);\n  vec3 hit=pos+max(0.,((375.-160.)/13.-pos.z)/zf)*R;\n  float canopy=smoothstep(3.80,4.,hit.y)*smoothstep(.0,.1,R.z);\n  float lip=(1.-smoothstep(.03,.13,abs(hit.y-3.94)))*smoothstep(.05,.4,R.z);\n  vec3 farHit=pos+max(0.,(42.08-pos.z)/zf)*R;\n  float brace=abs(fract((farHit.x-10.31)/1.375+.5)-.5);\n  vec3 court=mix(vec3(.55,.574,.588),vec3(.795,.809,.821),smoothstep(2.9,4.75,farHit.y));\n  court-=.141*(1.-smoothstep(.0,.048,brace))+.135*(1.-smoothstep(.04,.23,abs(farHit.y-4.9)));\n  float band=smoothstep(.46,2.,farHit.y)*(1.-smoothstep(5.71,6.03,farHit.y));\n  env=mix(env,ambientCourt(court),band*smoothstep(.01,.17,R.z));\n  env=mix(env,ambientCourt(vec3(.27,.265,.25)),canopy*.92);\n  env-=.211*lip;\n  float rim=1.-smoothstep(0.,.022,min(uv.x,1.-uv.x));\n  float alpha=mix(.051+.942*pane,.34,rim*.44);\n  env=mix(env,vec3(.566,.68,.682),rim*.45);\n  gl_FragColor=vec4(env*vec3(.912,.981,.991),alpha+.048*canopy+band*.105);return;\n }\n if(lit>7.5&&lit<8.5){\n  vec4 frost=texture2D(uGrain,plane*.76)-.5;\n  c=c*(.904+.084*smoothstep(0.,2.8,pos.y))+.037*frost.r+.009*frost.g;\n  gl_FragColor=vec4(mix(c,lobbyEnv(R),.09+.44*grazing),.17+.41*grazing);return;\n }\n if((lit>.5&&lit<1.5)||(lit>16.5&&lit<17.5)){\n  c=wash(c);\n }else if((lit>1.5&&lit<2.5)||(lit>4.5&&lit<5.5)){\n  vec3 lm=irradianceAt(pos.xz);\n  vec4 fine=texture2D(uGrain,pos.xz*.554)-.5;\n  vec4 broad=texture2D(uGrain,mat2(.113,.079,-.079,.113)*pos.xz)-.5;\n  float relief=1.-.72*smoothstep(1.6,7.7,length(pos.xz-uPlazaEye.xz));\n  float grit=(.052*fine.b+.012*fine.r+.019*broad.b)*relief+.023*broad.g;\n  c=(c+grit*(lit<3.?.99:.48))*(2.*lm.r);\n  // Integrate reflected wall light along the flattened reflection ray.\n  vec2 reach=R.xz*(2.85/(.65+abs(R.y)));\n  vec3 closeLight=irradianceAt(pos.xz+.32*reach);\n  vec3 farLight=irradianceAt(pos.xz+.86*reach);\n  vec3 bounce=.56*closeLight+.44*farLight;\n  float warmth=.28*lm.b+.72*bounce.b;\n  vec3 env=vec3(.735,.733,.72)*(2.*bounce.g)+vec3(.20,.17,.13)*warmth;\n  float sheen=(.039+.134*grazing+.036*warmth)*axis.y;\n  c=mix(c,env*min(1.,2.*lm.r),sheen)+vec3(.012,.006,-.003)*lm.b;\n  // Stone texture belongs to the base material, not the reflected rays.\n  if(uGlossReady>.5 && uReflection<.5 && uUnder<.5 && axis.y>.9){\n   vec3 tint=texture2D(uGloss,gl_FragCoord.xy/uViewport).rgb;\n   float falloff=1.-.67*smoothstep(4.4,15.,length(pos.xz-uPlazaEye.xz));\n   float intensity=(.060+.173*(1.-cosine)*(1.-cosine))*(lit<3.?1.:.63);\n   if(pos.z>7.23)intensity*=.66;\n   c=mix(c,tint*(.94+.06*lm.b)*min(1.,lm.r*2.),intensity*falloff);\n  }\n }else if(lit>2.5&&lit<3.5){\n  vec3 lm=irradianceAt(pos.xz);\n  vec4 plaster=texture2D(uGrain,plane*.32)-.5;\n  vec2 seam=abs(fract(plane*vec2(.435,.71)+vec2(.12,.22))-.5);\n  float form=(1.-smoothstep(.0007,.0038,min(seam.x,seam.y)))*(1.-smoothstep(4.,9.,length(pos-uPlazaEye)));\n  float band=1.-.025*smoothstep(.35,.52,abs(plaster.g))-.033*form;\n  c=c*(2.*lm.g)*(.861+.115*axis.y)*band+.028*plaster.r+.052*plaster.g+.018*plaster.b;\n }else if(lit>3.5&&lit<4.5){\n  vec4 stone=texture2D(uGrain,plane*.43)-.5;\n  c=c*(.855+.145*foot)+.027*stone.r+.032*stone.b+.018*stone.g;\n  c=mix(c,vec3(.755,.746,.726),.017+.039*axis.y+.11*grazing);\n  if(abs(pos.y-1.027)<.0002&&axis.y>.9){\n   vec2 top=pos.xz*13.+vec2(270.,160.);\n   vec2 edge=abs(mat2(.99935,.036,-.036,.99935)*(top-vec2(421.61,277.558)))-vec2(1.931,1.365);\n   float curl=smoothstep(.0,.32,(top.y-277.55)/2.73-(top.x-421.6)/3.861-.66);float shadow=(.36+.19*curl)*(1.-smoothstep(0.,.047+.145*curl,max(edge.x,edge.y)));\n   c*=1.-shadow;\n  }\n }else if(lit>10.5&&lit<12.5){\n  c*=.84+.16*foot;\n }else if(lit>13.5&&lit<14.5){\n  vec3 env=lobbyEnv(R);\n  float glint=max(0.,dot(R,normalize(vec3(-.26,.34,.92))));\n  glint*=glint;glint*=glint;glint*=glint;glint*=glint;\n  float sheen=1.-smoothstep(.012,.097,abs(R.y-.19+.13*R.x));\n  vec2 grainPlane=axis.y>.7?plane:plane.yx;\n  float brushed=texture2D(uGrain,grainPlane*vec2(.53,1.1)).a-.5;\n  c=c*(.529+.57*env+.046*brushed)+vec3(1.,.925,.821)*(.115*glint+.11*grazing+.059*sheen);\n  c*=.77+.23*smoothstep(.0,.23,pos.y);\n }else if(lit>14.5&&lit<15.5){\n  // Orient grain per piece, never by interpolating across a height cutoff.\n  // The untagged entrance bench retains its original sampling.\n  vec2 board=(axis.y>.707||lit>15.125)?plane:plane.yx;\n  float oakBias=abs(lit-15.)>.125?.35:0.;\n  vec4 oak=texture2D(uGrain,board*vec2(.31,.77),oakBias)-.5;\n  c=c*(.891+.104*foot+.172*oak.a+.055*oak.g)+.022*oak.r;\n  c=mix(c,vec3(.925,.903,.858),.023+.117*grazing);\n }else if(lit>15.5&&lit<16.5){\n  float exposure=.90+.076*axis.z+.024*N.y;\n  vec2 court=pos.xz*13.+vec2(270.,160.);\n  // Shortest distance to either section of the stepped metal surround.\n  float lower=max(max(353.73-court.x,court.x-467.16),0.)/13.;\n  float upper=max(max(360.57-court.x,court.x-477.),0.)/13.;\n  float baseDist=length(vec2(lower,max(0.,pos.y-1.024)));\n  float headDist=length(vec2(upper,max(0.,abs(pos.y-2.116)-1.092)));\n  float edgeDistance=min(baseDist,headDist);\n  float surround=axis.z>.8?1.-.066*exp(-edgeDistance*5.2)-.088*exp(-edgeDistance*33.):.97;\n  float opening=(1.-smoothstep(.03,1.42,pos.y))*.046+.048*smoothstep(1.7,3.43,pos.y);\n  exposure*=surround*(1.-opening);\n  c=c*exposure*(.92+.08*smoothstep(.0,.64,pos.y))+.012*(texture2D(uGrain,plane*.29).g-.5);\n  if(court.y>303.){\n   float glow=exp(-abs(court.x-389.)*.034);\n   c=mix(c,ambientCourt(c),.83)+vec3(.12,.094,.069)*glow*(1.-uClimate.x);\n  }\n }else if(lit>17.5&&lit<18.5){\n  c=c*(.81+.19*foot)+.018*axis.y+.064*grazing+.018*(texture2D(uGrain,plane*.7).r-.5);\n }else if(lit>18.5&&lit<19.5){\n  c=c*(.90+.06*N.y+.04*N.x)+.048*grazing;\n }else if(lit>19.5&&lit<20.5){\n  c=mix(c,vec3(1.,.985,.942),smoothstep(.05,.73,cosine));\n }else{\n  c*=.974+.026*foot+.012*N.y;\n }\n gl_FragColor=vec4(c,1.);\n}\n";
function loadSurface(unit,name,url,initial,tiled=false){
 const t=gl.createTexture();
 gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.uniform1i(unifs[name],unit);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(initial));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,tiled?gl.REPEAT:gl.CLAMP_TO_EDGE);
 const img=new Image();
 img.onload=()=>{
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  if(tiled){
   gl.generateMipmap(gl.TEXTURE_2D);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.BROWSER_DEFAULT_WEBGL);
  gl.activeTexture(gl.TEXTURE0);textureEpoch++;
 };
 img.fetchPriority='high';img.onerror=()=>{textureEpoch++;};img.src=url;
 gl.activeTexture(gl.TEXTURE0);
}

function shader(type,src){let o=gl.createShader(type);gl.shaderSource(o,src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;}
const deskMaps={};
let prog,attrs={},unifs={},draws=[],textureEpoch=0,textureTotal=4;
const initialView=location.hash.slice(1)||new URLSearchParams(location.search).get('view')||'door';
function init(){
 if(!gl){
  ctx2=canvas.getContext('2d',{alpha:false});
  if(!ctx2)throw Error('No canvas renderer');
  softRects=walls.flatMap(([a,b,c,d],j)=>(isPlazaEdge([a,b,c,d])||isStaffDoor([a,b,c,d]))?[]:[{a:Math.min(a,c)-1.15,b:Math.min(b,d)-1.15,c:Math.max(a,c)+1.15,d:Math.max(b,d)+1.15,z0:0,z1:j<14?3.88:3.43,kind:'wall'}]);
  softRects.push({a:418.45,b:259.55,c:469,d:295.1,z0:0,z1:1.105,kind:'desk'}, {a:484.45,b:256,c:485,d:300,z0:0,z1:2.83,kind:'darkwall'}, {a:351,b:253,c:357,d:292,z0:.393,z1:.487,kind:'wood'});
  softRects.push({a:ox-.14,b:oz0,c:ox+.14,d:oz1,z0:.06,z1:oh,kind:'glass'}, {a:ox+.38,b:oz1-2.1,c:ox+.64,d:oz1-1.82,z0:1.02,z1:1.42,kind:'metal'});
  for(const zz of [oz0,oz1-.44])softRects.push({a:ox-.37,b:zz,c:ox+.37,d:zz+.44,z0:0,z1:oh,kind:'metal'});
  for(const yy of [.025,dh,oh-.034])softRects.push({a:ox-.37,b:oz0,c:ox+.37,d:oz1,z0:yy,z1:yy+.034,kind:'metal'});
  for(const [a,c] of entrancePanes)softRects.push({a,b:entryDoor.z-.18,c,d:entryDoor.z+.18,z0:.065,z1:3.1,kind:'entryGlass'});
  const ownArt=artItems.filter(a=>/^p4-[1-8]$/.test(a.key));
  for(const a of ownArt){const cx=a.point[0]*scale+270,cz=a.point[1]*scale+160,c=boardColors(a.key)[2];
   softRects.push({a:cx-a.w*scale/2,b:cz-.009*scale,c:cx+a.w*scale/2,d:cz+(a.depth-.0005)*scale,z0:a.y,z1:a.y+a.H,kind:'artBoard',color:'rgb('+c.map(v=>Math.round(v*245)).join(',')+')'});
  }

  for(const {cx,cz,hx,hz,chairZ} of tables){
   softRects.push({a:cx-hx,b:cz-hz,c:cx+hx,d:cz+hz,z0:.70,z1:.76,kind:'wood'});
   softRects.push({a:cx-hx+.55,b:cz-hz+.35,c:cx+hx-.55,d:cz+hz-.35,z0:.647,z1:.70,kind:'wood'});
   for(const a of [-hx+.85,hx-3.0])softRects.push({a:cx+a,b:cz-hz+.35,c:cx+a+2.15,d:cz+hz-.35,z0:0,z1:.647,kind:'wood'});
   for(const shift of [-10.5,0,10.5])for(const side of [-1,1]){
    const xx=cx+shift,zz=cz+side*chairZ;
    softRects.push({a:xx-3,b:zz-3,c:xx+3,d:zz+3,z0:.42,z1:.47,kind:'chair'},{a:xx-3,b:zz+side*3-.35,c:xx+3,d:zz+side*3+.35,z0:.45,z1:.91,kind:'chair'});
    for(const dx of [-2.7,2.7])for(const dz of [-2.6,2.6])softRects.push({a:xx+dx-.24,b:zz+dz-.24,c:xx+dx+.24,d:zz+dz+.24,z0:0,z1:.43,kind:'chair'});
   }
  }

  for(const [k,v] of groups)if(!untexturedGroup(k)&&!k.startsWith('desk-')){let a=new Image();a.src=artURL(k);softImages[k]=a;}
  groups.clear();ready=true;requestAnimationFrame(step);return;
 }
 prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);
 for(const a of ['aPos','aUV','aCol','aLit','aNormal','aWash'])attrs[a]=gl.getAttribLocation(prog,a);
 for(const u of ['uClimate','uSun','uWind','uWeather','uEye','uRight','uUp','uFwd','uLens','uDepth','uTex','textured','uPlazaEye','uMirror','uReflection','uMirrorX','uMirrorReady','uViewport','uHinge','uTurn','uWall','uGrain','uLightMap','uUnder','uGloss','uGlossReady','uStamp'])unifs[u]=gl.getUniformLocation(prog,u);
 gl.uniform1i(unifs.uTex,0);gl.uniform1i(unifs.uMirror,1);gl.uniform1f(unifs.uMirrorX,X(mirror.x));gl.enable(gl.DEPTH_TEST);gl.clearColor(.89,.85,.78,1);
 gl.uniform1i(unifs.uGloss,5);
 loadSurface(2,'uGrain','finish.png',[128,128,128,128],true);
 loadSurface(3,'uLightMap','ambient.png?v=12',[125,124,80,255]);
 loadSurface(4,'uWall','wash.png?v=12.3',[121,128,0,255]);
 loadSurface(6,'uStamp','art/entry-poster.webp',[225,217,202,255]);
 for(const [key,data] of groups){
  let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  let tex=null;
  if(!untexturedGroup(key)){
   tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([223,214,199,255]));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   if(key.startsWith('desk-'))deskMaps[key]=tex;else{
   textureTotal++;const img=new Image();
   img.decoding='async';img.onerror=()=>{textureEpoch++;};
   img.onload=()=>{textureEpoch++;
    const own=key.startsWith('p4-'),cap=key==='entry-title'?Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE)):own?2048:1024;
    const power=v=>2**Math.round(Math.log2(v)+(own?.12:0));
    const k=Math.min(cap,power(img.width)),h=Math.min(cap,power(img.height));
    const a=document.createElement('canvas');a.width=k;a.height=h;const ctx=a.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,...artSourceRect(key,img),0,0,k,h);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    if(key==='entry-title')gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,a);
    if(key==='entry-title')gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    a.width=a.height=1;
    gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    let ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(key==='entry-title'?8:4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
   };
   const nearWall=initialView==='wall';
   const first=nearWall?/^(p4-|vip-white|west-ink)/.test(key):
              /^(entry-|north-central|p4-|p1|gold-|back-seated)/.test(key);
   img.fetchPriority=first?'high':'low';
   const fetchArtwork=()=>{img.src=artURL(key);};
   if(first||document.readyState==='complete')fetchArtwork();
   else window.addEventListener('load',fetchArtwork,{once:true});
  }
  }
  draws.push({b,tex,paper:key==='desk-book',item:tex?artItems.find(i=>i.key===key):null,num:data.length/stride,cast:key==='cast',glass:key.endsWith('glass'),mirror:key==='mirror',swing:key.startsWith('doorR-')?1:key.startsWith('doorL-')?-1:0});
 }
 draws.sort((a,b)=>(a.cast+2*a.glass)-(b.cast+2*b.glass));
 groups.clear();ready=true;requestAnimationFrame(step);
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function camera(){const a=Math.cos(pitch);const forward=[Math.sin(yaw)*a,Math.sin(pitch),-Math.cos(yaw)*a],right=[Math.cos(yaw),0,Math.sin(yaw)];return{eye:[X(x),1.58+eyeRise,Z(z)],forward,right,up:cross(right,forward)};}
// Planar, depth-sorted court fallback on devices without WebGL.
function softCourt(ctx,w,h,hy,f,fx,fz,rx,rz){
 const hull=(a,b,c,height,base,d,color)=>{
  let p=[[a,height,b],[c,height,d],[c,base,d],[a,base,b]].map(([u,y,v])=>[(u-x)*rx+(v-z)*rz,(1.58-y)*scale,(u-x)*fx+(v-z)*fz]);
  let q=[];
  for(let i=0;i<4;i++){
   const a=p[i],b=p[(i+1)%4];
   if(a[2]>1)q.push(a);
   if((a[2]>1)!==(b[2]>1)){
    const k=(1-a[2])/(b[2]-a[2]);q.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,1]);
   }
  }
  ctx.fillStyle=color;ctx.beginPath();
  q.forEach(([u,y,v],j)=>{if(j)ctx.lineTo(w/2+u*f/v,hy+y*f/v);else ctx.moveTo(w/2+u*f/v,hy+y*f/v)});
  ctx.closePath();ctx.fill();
 };
 const gray=Math.round(148+36*(window.salon?.climate[0]??1)),doorTone='rgb('+gray+','+gray+','+(gray-3)+')';
 const a=westCourt,b=eastCourt,d=farCourt;
 hull(a,d,b,5.84,0,d,'#d7d4cb');hull(a,d,b,3.54,.06,d,doorTone);
 for(let i=0;i<=5;i++){
  const p=a+i*(b-a)/5;hull(p-4,d-22,p+4,3.53,0,d-22,'#cbc7bd');
 }
 hull(a,d-22,b,4.7,3.49,d-22,'#c7c4bb');
 for(const u of [a+18,b-18]){
  hull(u,d,u,5.76,.02,304,'#d4d0c6');
  for(let i=0;i<6;i++)hull(u,d-i*70-4,u,3.49,.05,d-i*70-64,doorTone);
 }
 for(let i=stairProfile.length-1;i>=0;i--){
  const [u,v,h]=stairProfile[i];
  hull(u,stair.near,u,h,0,stair.far,'#b3afa7');
  hull(u,stair.near,v,h,0,stair.near,'#cdc9bf');
  hull(u,stair.near,v,h,h-.052,stair.near,'#e1ded6');
 }
 hull(309,397,369,.456,.03,397,'#aca599');
}

function software(){
 const w=softMoving?Math.min(560,Math.max(300,Math.round(canvas.clientWidth))):Math.min(1200,Math.max(560,Math.round(canvas.clientWidth*1.5)));
 const h=Math.round(w*canvas.clientHeight/canvas.clientWidth);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const cf=lensFov(w/h), f=h/2/Math.tan(cf/2), horizon=h/2+Math.tan(pitch)*f;
 const pal=window.salon?.pal||['#e2e3df','#f0ece1','#aaa69d'],lookingOutside=z>240&&Math.cos(yaw)<-.25;
 const a=ctx2.createLinearGradient(0,0,0,h);a.addColorStop(0,lookingOutside?pal[0]:z>304?'#b8baba':'#bfc1bf');a.addColorStop(clamp(horizon/h,.18,.79),lookingOutside?pal[1]:z>304?'#b8baba':'#e5e6e3');a.addColorStop(1,lookingOutside?pal[2]:z>304?'#b8baba':'#a0a2a3');
 ctx2.fillStyle=a;ctx2.fillRect(0,0,w,h);
 if(lookingOutside){
  const shift=(window.salon?.wind[1]||0)*f*.28;
  for(let i=0;i<5;i++){
   const u=((i*w*.48+shift)%(w*2.4)+w*2.4)%(w*2.4)-w*.7,v=horizon-f*(.36+.14*Math.sin(i*3));
   const mist=ctx2.createRadialGradient(u,v,0,u,v,w*.34);
   mist.addColorStop(0,'rgba(255,255,255,.085)');mist.addColorStop(1,'rgba(255,255,255,0)');
   ctx2.fillStyle=mist;ctx2.fillRect(0,0,w,Math.max(0,horizon));
  }
 }
 const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw),half=w*.5, eye=1.58,wallDepth=new Float32Array(w),doorLines=entrySegments(),frontDoorFrames=[];
 function planePoly(arr,height,color){let ps=arr.map(([xx,zz])=>[(xx-x)*rx+(zz-z)*rz,(xx-x)*fx+(zz-z)*fz]);let clipped=[];for(let i=0;i<ps.length;i++){let a=ps[i],b=ps[(i+1)%ps.length],ia=a[1]>.8,ib=b[1]>.8;if(ia)clipped.push(a);if(ia!==ib){let t=(.8-a[1])/(b[1]-a[1]);clipped.push([a[0]+t*(b[0]-a[0]),.8]);}}if(clipped.length<3)return;ctx2.fillStyle=color;ctx2.beginPath();clipped.forEach(([xx,zz],i)=>{let px=half+xx*f/zz,py=horizon+(eye-height)*scale*f/zz;if(i)ctx2.lineTo(px,py);else ctx2.moveTo(px,py)});ctx2.closePath();ctx2.fill();}
 // A seamless neutral grey field beyond the facade, with no paving/grid pattern.
 if(z>240){const hy=clamp(horizon,0,h-1),pg=ctx2.createLinearGradient(0,hy,0,h);pg.addColorStop(0,pal[1]);pg.addColorStop(.30,pal[2]);pg.addColorStop(1,pal[2]);for(const [a,b,c,d] of [...plazaFloor,[338,304,486,375]])planePoly([[a,b],[c,b],[c,d],[a,d]],0,pg);}
 if(lookingOutside){
  const env=window.salon;
  if(env?.weather[1])planePoly([[westCourt,380],[eastCourt,380],[eastCourt,farCourt],[westCourt,farCourt]],.002,'rgba(63,79,98,'+.21*env.weather[1]+')');
  softCourt(ctx2,w,h,horizon,f,fx,fz,rx,rz);
  if(env){
   const amount=Math.max(env.climate[2],env.climate[3]),snow=env.climate[3]>0;
   ctx2.fillStyle='rgba(215,220,224,'+.55*env.weather[2]+')';ctx2.fillRect(0,0,w,h);
   if(amount>0){
    ctx2.strokeStyle='rgba(255,255,255,'+(snow?.72:.24+amount*.21)+')';
    ctx2.lineWidth=snow?2:1;ctx2.beginPath();
    for(let i=0;i<amount*780;i++){
     const depth=380+i%100-z,reach=f/depth;
     const y=(i*.618+env.wind[2]*(snow?.09:.52)*(1+i%5*.055))%1;
     const u=(i*.347%1-.5)*360+env.wind[0]*y*100;
     const d=u*fx+depth*fz;if(d<1)continue;
     const x0=w/2+(u*rx+depth*rz)*f/d,y0=horizon+(y*100-79)*f/d;
     const len=snow?1:Math.min(16,(.52+amount)*reach);
     ctx2.moveTo(x0,y0);ctx2.lineTo(x0+env.wind[0]*rx*len,y0+len);
    }
    ctx2.stroke();
   }
  }
  ctx2.fillStyle='rgba(8,15,34,'+((1-(window.salon?.climate[0]??1))*.72)+')';ctx2.fillRect(0,0,w,h);}
 planePoly([[350,259],[485,259],[485,295.5],[350,295.5]],.017,'#494744');
 planePoly([[118,120],[166,120],[166,150],[118,150]],.017,'#454341');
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
   if(dd>.2&&u>=0&&u<=1&&dd<nearest)layers.push({d:dd,o:{kind:'swingDoor',u,z0:.035,z1:3.12}});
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
    const img=softImages[a.key];if(uu>=0&&uu<1&&img?.complete&&img.naturalWidth){const y=horizon+(eye-a.y-a.H)*scale*f/rr;drawArtColumn(img,a.key,uu,i,y,a.H*scale*f/rr);}
   }
   ctx2.fillStyle='rgba(163,192,193,.12)';ctx2.fillRect(i,mt,1,mb-mt);ctx2.restore();
  }
  layers.sort((v,b)=>b.d-v.d);
  for(const item of layers){
   let dist=item.d/scale;
   if(item.a){const a=item.a,img=softImages[a.key],top=horizon+(eye-a.y-a.H)*f/dist,ht=a.H*f/dist;
    if(a.count===1&&a.key!=='east-arch-v3'&&!a.noninteractive){ctx2.fillStyle=a.key.startsWith('p4-')?'#243749':'#b4b6b3';ctx2.fillRect(i,top,1,ht+Math.min(7,ht*.035));ctx2.fillStyle=a.key.startsWith('p4-')?'#172633':'#848783';ctx2.fillRect(i,top,1,ht+Math.min(3,ht*.015));}
    if(img&&img.complete&&img.naturalWidth)drawArtColumn(img,a.key,item.uu,i,top,ht);
   }else if(item.d<nearest){const o=item.o,y=horizon+(eye-o.z1)*f/dist,ht=(o.z1-o.z0)*f/dist;
    if(o.kind==='swingDoor'){
     const frame='#493d32',edge=.52/entryDoor.w;
     if(o.u<edge||o.u>1-edge){ctx2.fillStyle=frame;ctx2.fillRect(i,y,1,ht);frontDoorFrames.push([i,y,ht]);}
     else{
      ctx2.fillStyle='rgba(188,204,205,.15)';ctx2.fillRect(i,y,1,ht);
      ctx2.fillStyle=frame;const top=Math.max(1,.07*f/dist),bottom=Math.max(1,.05*f/dist);ctx2.fillRect(i,y,1,top);ctx2.fillRect(i,y+ht-.05*f/dist,1,bottom);frontDoorFrames.push([i,y,top],[i,y+ht-.05*f/dist,bottom]);
      ctx2.fillRect(i,horizon+(eye-1.03)*f/dist,1,Math.max(1,.018*f/dist));if(Math.abs(o.u-(1-1.84/entryDoor.w))<.145/entryDoor.w){const hy=y,hh=ht;ctx2.fillRect(i,hy,1,hh);frontDoorFrames.push([i,hy,hh]);}
     }continue;
    }
    ctx2.fillStyle=o.kind==='artBoard'?o.color:o.kind==='entryGlass'?'rgba(188,204,205,.15)':o.kind==='glass'?'rgba(196,202,198,.34)':o.kind==='metal'?'#707574':o.kind==='chair'?'#272929':o.kind==='desk'?'#383b3b':o.kind==='darkwall'?'#3f4241':'#a18363';ctx2.fillRect(i,y,1,ht);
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
 ctx2.fillStyle='#493d32';for(const [i,y,h] of frontDoorFrames)ctx2.fillRect(i,y,1,h);
}
// Reflection projection is tied to the CSS viewport, independent of dynamic resolution.
let glossTarget=null,glossFilter=null;
function glossSize(w,h){
 const aspect=w/Math.max(1,h),height=Math.min(400,512/aspect);
 return [Math.max(128,Math.round(height*aspect)),Math.max(144,Math.round(height))];
}
function initGlossFilter(){
 const p=gl.createProgram();
 gl.attachShader(p,shader(gl.VERTEX_SHADER,`
  attribute vec2 corner;
  varying mediump vec2 st;
  void main(){st=corner*.5+.5;gl_Position=vec4(corner,0.,1.);}`));
 // Paired linear taps implement a separable Gaussian without mip derivatives.
 gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`
  precision mediump float;
  varying mediump vec2 st;
  uniform sampler2D src;
  uniform vec2 delta;
  uniform vec4 offsets,weights;
  uniform float middle;
  vec3 pairAt(float radius){
   vec2 r=delta*radius;
   return texture2D(src,st+r).rgb+texture2D(src,st-r).rgb;
  }
  void main(){
   vec3 result=middle*texture2D(src,st).rgb;
   result+=weights.x*pairAt(offsets.x)+weights.y*pairAt(offsets.y);
   result+=weights.z*pairAt(offsets.z)+weights.w*pairAt(offsets.w);
   gl_FragColor=vec4(result,1.);
  }`));
 gl.bindAttribLocation(p,0,'corner');gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const u={};
 for(const k of ['src','delta','middle','offsets','weights'])u[k]=gl.getUniformLocation(p,k);
 return {p,b,u};
}
function allocateGloss(w,h){
 const [tw,th]=glossSize(w,h);
 if(glossTarget?.w===tw&&glossTarget?.h===th)return glossTarget;
 if(!glossFilter)glossFilter=initGlossFilter();
 if(glossTarget){
  for(const {f,t} of [glossTarget,glossTarget.temp]){
   gl.deleteFramebuffer(f);gl.deleteTexture(t);
  }
  gl.deleteRenderbuffer(glossTarget.d);
 }
 gl.activeTexture(gl.TEXTURE5);
 const d=gl.createRenderbuffer();
 gl.bindRenderbuffer(gl.RENDERBUFFER,d);
 gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,tw,th);
 function surface(depth){
  const t=gl.createTexture(),f=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tw,th,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  if(depth)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);
  return {t,f,ok:gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE};
 }
 const dst=surface(true),temp=surface(false);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
 return glossTarget={...dst,w:tw,h:th,d,temp,ok:dst.ok&&temp.ok,signature:''};
}
function filterGloss(g){
 const {p,b,u}=glossFilter;
 gl.useProgram(p);gl.disable(gl.DEPTH_TEST);
 gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 gl.activeTexture(gl.TEXTURE5);gl.uniform1i(u.src,5);
 gl.bindFramebuffer(gl.FRAMEBUFFER,g.temp.f);gl.bindTexture(gl.TEXTURE_2D,g.t);
 gl.uniform2f(u.delta,1/g.w,0);
 gl.uniform1f(u.middle,.2241252);
 gl.uniform4f(u.weights,.310626,.07210356,.00510041,.00010744);
 gl.uniform4f(u.offsets,1.383806,3.248868,5.149836,7.085714);
 gl.drawArrays(gl.TRIANGLES,0,3);
 gl.bindFramebuffer(gl.FRAMEBUFFER,g.f);gl.bindTexture(gl.TEXTURE_2D,g.temp.t);
 gl.uniform2f(u.delta,0,1.16/g.h);
 gl.uniform1f(u.middle,.1220782);
 gl.uniform4f(u.weights,.21819612,.13931597,.06211533,.01933350);
 gl.uniform4f(u.offsets,1.465619,3.420336,5.376355,7.334321);
 gl.drawArrays(gl.TRIANGLES,0,3);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
 gl.enable(gl.DEPTH_TEST);gl.useProgram(prog);
}
function drawGloss(c,s,w,h){
 const g=allocateGloss(w,h),fallback=draws.find(d=>d.tex).tex;
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,fallback);
 gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,fallback);gl.activeTexture(gl.TEXTURE0);
 gl.uniform1f(unifs.uGlossReady,0);gl.uniform1f(unifs.uMirrorReady,0);gl.uniform1f(unifs.uReflection,0);
 if((z>305&&Math.cos(yaw)<-.43)||!g.ok||pitch>lensFov(w/h)/2+.02)return;
 const signature=[...c.eye,yaw,pitch,s,w/h,window.salon?.climate[0],textureEpoch,doorAngle()].join('|');
 if(g.signature!==signature){
 const flip=v=>[v[0],-v[1],v[2]];
 const below={eye:flip(c.eye),forward:flip(c.forward),up:flip(c.up),right:flip(c.right)};
 gl.uniform1f(unifs.uUnder,1);gl.bindFramebuffer(gl.FRAMEBUFFER,g.f);
 gl.viewport(0,0,g.w,g.h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 setCamera(below,s,w,h,.72,95);drawScene(false,true);
 gl.uniform1f(unifs.uUnder,0);filterGloss(g);g.signature=signature;
 }
 gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,g.t);gl.activeTexture(gl.TEXTURE0);
 gl.uniform1f(unifs.uGlossReady,1);
}

let mirrorTarget=null,mirrorDepthExt;
function ensureMirrorTarget(w,h){
 const tw=Math.max(64,Math.round(w*.82)),th=Math.max(64,Math.round(h*.82));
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
function setCamera(c,s,w,h,near=.09,far=95){
 currentCamera=c;halfWidth=w/h/s;halfHeight=1/s;
 gl.uniform3fv(unifs.uEye,c.eye);gl.uniform3fv(unifs.uPlazaEye,c.eye);gl.uniform3fv(unifs.uFwd,c.forward);gl.uniform3fv(unifs.uUp,c.up);gl.uniform3fv(unifs.uRight,c.right);gl.uniform2f(unifs.uLens,s*h/w,s);gl.uniform2f(unifs.uDepth,(far+near)/(far-near),-2*far*near/(far-near));}
function drawScene(reflection=false,under=false){
 for(const {b,tex,paper,item,num,glass,cast,mirror:isMirror,swing} of draws){
  if(offscreen(item))continue;
  if((reflection||under)&&(isMirror||glass))continue;
  if(under&&cast)continue;
  const ang=swing*doorAngle();gl.uniform3f(unifs.uHinge,swing?X(swing>0?entryDoor.c:entryDoor.a):0,0,swing?Z(entryDoor.z):0);gl.uniform2f(unifs.uTurn,Math.cos(ang),Math.sin(ang));
  const letters=item?.key==='entry-title';
  const bias=paper||(under&&item&&item.count>1);
  if(bias){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(0,-1);}
  if(glass||cast||letters){gl.enable(gl.BLEND);gl.blendFunc(letters?gl.ONE:gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
  gl.bindBuffer(gl.ARRAY_BUFFER,b);
  for(const [key,sz,off] of [['aPos',3,0],['aUV',2,3],['aCol',3,5],['aLit',1,8],['aNormal',3,9],['aWash',2,12]]){gl.enableVertexAttribArray(attrs[key]);gl.vertexAttribPointer(attrs[key],sz,gl.FLOAT,false,stride*4,off*4);}
  gl.uniform1f(unifs.textured,letters?2:tex?1:0);if(tex)gl.bindTexture(gl.TEXTURE_2D,tex);gl.drawArrays(gl.TRIANGLES,0,num);
  if(bias)gl.disable(gl.POLYGON_OFFSET_FILL);
  if(glass||cast||letters){gl.depthMask(true);gl.disable(gl.BLEND);}
 }
}
function render(){
 if(ctx2){software();window.salon?.soft(ctx2);return;}
 const baseDpr=Math.min(devicePixelRatio||1,2.2,Math.sqrt(1760000/Math.max(1,canvas.clientWidth*canvas.clientHeight)));
 const dpr=(renderActive||window.salon?.precipitating)?baseDpr*movingScale:baseDpr,w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const viewW=canvas.clientWidth,viewH=canvas.clientHeight;
 const c=camera(),fov=lensFov(viewW/viewH),s=1/Math.tan(fov/2),mx=X(mirror.x);
 gl.uniform4fv(unifs.uClimate,window.salon?.climate||[1,.45,0,0]);
 gl.uniform4fv(unifs.uSun,window.salon?.sun||[0,1,0,0]);
 gl.uniform4fv(unifs.uWeather,window.salon?.weather||[0,0,0,0]);
 gl.uniform4fv(unifs.uWind,window.salon?.wind||[0,0,0,.4]);
 drawGloss(c,s,viewW,viewH);
 // Reflected camera uses the same projection; only draw a second pass when the mirror can be seen.
 const points=[mirror.z0,mirror.z1,(mirror.z0+mirror.z1)/2].map(zz=>[mx-c.eye[0],0,Z(zz)-c.eye[2]]);
 const projections=points.map(v=>[v[0]*c.forward[0]+v[2]*c.forward[2],v[0]*c.right[0]+v[2]*c.right[2]]);
 const tanHalf=w/h/s+.16;
 const visible=x>mirror.x&&x<mirror.x+220&&z>mirror.z0-150&&z<mirror.z1+70&&
 !projections.every(([d,r])=>d<-.2)&&!projections.every(([d,r])=>r>Math.max(0,d)*tanHalf+.12)&&!projections.every(([d,r])=>r< -Math.max(0,d)*tanHalf-.12);
 let target=null;if(visible){target=ensureMirrorTarget(w,h);const sig=[x,z,yaw,pitch,c.eye[1],textureEpoch,doorAngle()].join('|');if(target.ok&&target.signature!==sig){target.signature=sig;
   const flip=v=>[-v[0],v[1],v[2]],rc={eye:[2*mx-c.eye[0],c.eye[1],c.eye[2]],forward:flip(c.forward),right:flip(c.right),up:flip(c.up)};
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,draws.find(d=>d.tex)?.tex);gl.activeTexture(gl.TEXTURE0);
   gl.bindFramebuffer(gl.FRAMEBUFFER,target.f);gl.viewport(0,0,target.w,target.h);gl.uniform1f(unifs.uReflection,1);gl.uniform1f(unifs.uMirrorReady,0);setCamera(rc,s,viewW,viewH,clamp((c.eye[0]-mx)*.35,.12,1.65),65);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);drawScene(true);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }}
 gl.viewport(0,0,w,h);gl.uniform1f(unifs.uReflection,0);gl.uniform1f(unifs.uMirrorReady,target?.ok?1:0);gl.uniform2f(unifs.uViewport,w,h);
 // Bind a complete non-framebuffer texture even when not rendering reflection.
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,target?.ok?target.t:(mirrorTarget?.ok?mirrorTarget.t:draws.find(d=>d.tex)?.tex));gl.activeTexture(gl.TEXTURE0);
 setCamera(c,s,viewW,viewH);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);drawScene();
}
function walkable(xx,zz){
 // The VIP suite stays beyond the visitor route for map jumps, keyboard and touch.
 if(xx<officeDoor.x+3.4||entryDoorBlocks(xx,zz))return false;
 if(zz>=371.6||zz>300&&(xx<=315.4||xx>=503.6))return false;
 if(xx<166.2&&zz<97.3)return false;
 if(zz>295&&zz<307.2&&(xx<356.7||xx>421.8))return false;
 if(zz>274&&zz<298&&xx>418)return false;
 if(!rooms.some(([a,b,c,d])=>xx>a&&xx<c&&zz>b&&zz<d))return false;
 if(walls.some(([a,b,c,d])=>!isStaffDoor([a,b,c,d])&&xx>=Math.min(a,c)-3.4&&xx<=Math.max(a,c)+3.4&&zz>=Math.min(b,d)-3.4&&zz<=Math.max(b,d)+3.4))return false;
 return !extra.some(([a,b,c,d])=>xx>a-2.6&&xx<c+2.6&&zz>b-2.6&&zz<d+2.6);
}
function getZone(){if(z>entryDoor.z)return'入口';if(z>206&&x>347)return'前厅';if(x<117)return'VIP 室';if(x<170)return'西侧展区';if(x<269)return'桌区';if(x>421&&z<171)return'东侧展区';if(x>352&&z<137)return'北侧展区';if(x<350)return'长廊';return'中厅';}
function drawMap(){
 if($('#map').hidden)return;
 const ctx=$('#loc').getContext('2d');ctx.clearRect(0,0,505,393);
 ctx.save();ctx.translate(x,z);ctx.rotate(yaw);
 ctx.fillStyle='#774651';ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(5,2);ctx.lineTo(-5,2);ctx.fill();
 ctx.beginPath();ctx.arc(0,0,4.7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.stroke();ctx.restore();
}
// Adapt only during motion. Full detail is restored once at rest. Limit
// uploads per frame and avoid spending battery repainting an idle gallery.
let renderActive=false,lastActivity=-1e4,movingScale=1,slowSamples=0,budgetChanged=0;
let lastShown=0,renderBusy=false;
const photoFacing=(xx,zz,limit=.40)=>{
 const dx=xx-x,dz=zz-z;
 return dx*Math.sin(yaw)-dz*Math.cos(yaw)>Math.hypot(dx,dz)*limit;
};
function quality(t,delta){
 const input=!!(joy.x||joy.z||keys.size||drag?.active||speedF||speedR||eyeRise||
   Math.abs(lookYaw-yaw)>.0002||Math.abs(lookPitch-pitch)>.0002||(doorProgress>0&&doorProgress<1));
 if(input)lastActivity=t;
 const active=t-lastActivity<210;
 if(renderBusy&&delta>65&&delta<20000){
  slowSamples+=1;
  if((delta>175&&active)||slowSamples>=2){
   movingScale=Math.min(movingScale,delta>280?(innerWidth<700?.5:.31):delta>125?(innerWidth<700?.58:.43):Math.max(.55,movingScale*.77));
   budgetChanged=t;slowSamples=0;
  }
 }else if(renderBusy&&delta>34&&movingScale>.57){
  if(active&&++slowSamples>=5){movingScale=Math.max(.56,movingScale*.8);slowSamples=0;budgetChanged=t;}
 }else if(active&&renderBusy&&delta>0&&delta<23){
  slowSamples=Math.max(0,slowSamples-1);
  if(t-budgetChanged>4400&&movingScale<1){movingScale=Math.min(1,movingScale+.095);budgetChanged=t;}
 }
 renderBusy=false;
 renderActive=active;
}
// A textured picture has a single front. Reject it as a group when the
// viewer is behind that front or the whole bounding sphere misses the lens.
let currentCamera,halfWidth,halfHeight;
function offscreen(a){
 if(!a)return false;
 const {eye,forward,right,up}=currentCamera;
 const dx=a.point[0]-eye[0],dy=a.y+.5*a.H-eye[1],dz=a.point[1]-eye[2];
 if(dx*a.n[0]+dz*a.n[1]+a.depth>0)return true;
 const dot=v=>v[0]*dx+v[1]*dy+v[2]*dz;
 const z=dot(forward),r=.5*Math.hypot(a.w,a.H)+.16;
 return z< -r||Math.abs(dot(right))>Math.max(0,z)*halfWidth+r*(1+halfWidth)||
        Math.abs(dot(up))>Math.max(0,z)*halfHeight+r*(1+halfHeight);
}

let time=0,softQuietAt=0,softMoving=false,softSignature='',frameKey='';
let speedF=0,speedR=0,stepPhase=0,eyeRise=0;
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
function step(t){
 const delta=Math.max(0,t-time);let dt=Math.min(.14,delta/1000);time=t;
 quality(t,delta);updateEntryDoor(dt);
 if(started && !viewerOpen()){
  let f=joy.z+(keys.has('w')||keys.has('ArrowUp')?1:0)-(keys.has('s')||keys.has('ArrowDown')?1:0);
  let k=joy.x+(keys.has('d')?1:0)-(keys.has('a')?1:0);
  // Absorb a small thumb deviation only on the straight approach.
  if(arrival&&f>0&&Math.abs(k)<f*.18)k=0;
  if(keys.has('ArrowLeft')||keys.has('ArrowRight')||Math.abs(k)>.035||f<-.05)arrival=false;
  if(keys.has('ArrowLeft'))lookYaw-=dt*1.34;if(keys.has('ArrowRight'))lookYaw+=dt*1.34;
  const settle=reduceMotion.matches?1:1-Math.exp(-dt*29);
  yaw+=(lookYaw-yaw)*settle;pitch+=(lookPitch-pitch)*settle;
  if(Math.abs(yaw-lookYaw)<.00015)yaw=lookYaw;if(Math.abs(pitch-lookPitch)<.00015)pitch=lookPitch;
  const l=Math.max(1,Math.hypot(f,k));const v=1.49*scale*dt;
  const rate=reduceMotion.matches?1:1-Math.exp(-dt*(k||f?12:19));
  speedF+=(f/l-speedF)*rate;speedR+=(k/l-speedR)*rate;
  if(Math.abs(speedF)<.001)speedF=0;if(Math.abs(speedR)<.001)speedR=0;
  // A small rightward glance before the first step should still allow
  // a straight thumb push through the middle of the doorway.
  if(!arrival&&welcome==='open'&&f>0&&Math.abs(k)<f*.18&&!drag?.active&&
     !keys.has('ArrowRight')&&Math.abs(z-startPose.z)<.5&&Math.abs(x-startPose.x)<.5&&
     lookYaw>=startPose.yaw&&lookYaw-startPose.yaw<.23){
   arrival=true;arrivalYaw=lookYaw;
  }
  const heading=arrival?0:yaw;
  const dz=v*(-speedF*Math.cos(heading)+speedR*Math.sin(heading));
  const lane=entryDoor.m;
  const guide=arrival?(lane-startPose.x)*(reveal(z)-reveal(z+dz)):0;
  const dx=v*(speedF*Math.sin(heading)+speedR*Math.cos(heading))+guide;
  const oldX=x,oldZ=z;
  if(walkable(x+dx,z))x+=dx;if(walkable(x,z+dz))z+=dz;
  if(arrival){
   lookYaw=yaw=arrivalYaw*reveal(z);
   if(z<=entryDoor.z-entryDoor.w-2.6)arrival=false;
  }
  const dist=Math.hypot(x-oldX,z-oldZ)/scale;
  stepPhase+=dist*8.15;
  const drift=reduceMotion.matches?0:.007*Math.sin(stepPhase)*clamp(dist/Math.max(.0001,dt*1.1),0,1);
  eyeRise+=(drift-eyeRise)*(1-Math.exp(-dt*16));
  if(!dist&&Math.abs(eyeRise)<.00004)eyeRise=0;
 }
 window.salon?.tick(t);syncField(t);window.galleryPosition={x,z,yaw,pitch,levelView,entryDoorOpen:doorEase()};
 if(!ctx2){
  // Let the GPU sleep while the visitor stands still.
  const changing=textureEpoch<textureTotal;
  const key=[(renderActive||window.salon?.precipitating)?movingScale:1,x,z,yaw,pitch,eyeRise,doorAngle(),canvas.clientWidth,canvas.clientHeight,devicePixelRatio,textureEpoch].join('|');
  if(key!==frameKey && (!changing||renderActive||!frameKey||t-lastShown>660)){
   if(changing&&!renderActive&&textureEpoch<4&&t<700){requestAnimationFrame(step);return;}
   render();frameKey=key;renderBusy=true;lastShown=t;
  }
 }else{
  if(joy.x||joy.z||keys.size||drag?.active)softQuietAt=t+230;
  softMoving=t<softQuietAt;
  const sig=[x,z,yaw,pitch,canvas.clientWidth,canvas.clientHeight,softMoving,Math.round(doorAngle()*100),Object.values(softImages).filter(i=>i.complete).length].join('|');
  if(sig!==softSignature&&t-(window.softLast||0)>28){render();softSignature=sig;window.softLast=t;}
 }
 drawMap();requestAnimationFrame(step);
}
function enter(){started=true;document.body.classList.add('entered');}
function moveTo(xx,zz,a=0){
 arrival=false;welcome='';doorProgress=doorTarget=0;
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
$('#home').onclick=resetEntrance;
window.addEventListener('resize',()=>{
 if(arrival&&Math.abs(z-startPose.z)<.03){
  startPose=entrancePose();Object.assign(marks[0],startPose);
  x=startPose.x;z=startPose.z;yaw=lookYaw=arrivalYaw=startPose.yaw;
 }
});
for(const b of document.querySelectorAll('aside .close'))b.onclick=()=>b.closest('aside').hidden=true;
for(const m of marks){let b=document.createElement('button');b.textContent=m.n;b.onclick=()=>{if(m===marks[0])resetEntrance();else moveTo(m.x,m.z,m.yaw);$('#map').hidden=true;};$('.jumps').append(b);}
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
window.addEventListener('keydown',e=>{if(atDesk())return;let k=e.key.length===1?e.key.toLowerCase():e.key;if(k==='m'&&!$('#fieldViewer').open&&!$('#detail').open){openPanel('map');return;}if(k==='r'&&!$('#fieldViewer').open&&!$('#detail').open){openPanel('refs');return;}if(started&&['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Shift'].includes(k)&&!viewerOpen()&&!/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName||'')){e.preventDefault();keys.add(k);}});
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
    if(walls.some(([p,q,r,s])=>!isStaffDoor([p,q,r,s])&&xx>=Math.min(p,r)-1.12&&xx<=Math.max(p,r)+1.12&&zz>=Math.min(q,s)-1.12&&zz<=Math.max(q,s)+1.12)){occluded=true;break;}
   }
   if(!occluded)hits.push({a,d});
  }
 }
 hits.sort((p,q)=>Math.abs(p.d-q.d)<.00001?Number(!!q.a.hitOnly)-Number(!!p.a.hitOnly):p.d-q.d);
 if(hits.length){const a=hits[0].a;details({caption:a.caption,url:artURL(a.key),compare:a.key==='east-arch-v3'?'ref/7.jpg':null,note:a.sourceType==='field'||a.sourceType==='field-calibrated'?'开幕实拍图（2026年12月26日），按现场图校对。':a.key==='east-arch-v3'?'PDF 第 8 页（VIEW 7）：蓝白建筑图右边、蓝沙发画左边。原图未标作品名称及尺寸。':'图像裁自布展方案'+(a.sourceType==='dimension'?'尺寸图。':'效果图 VIEW '+a.src+'，不是作品原始高清图。')});}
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
function clearInput(){releaseStick();releaseLook();keys.clear();speedF=speedR=eyeRise=0;}
window.addEventListener('pointerdown',welcomeTouch,{capture:true,passive:true});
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
 drag.active=true;arrival=false;
 lookYaw+=dx*3.4/Math.max(520,innerWidth);
 if(!levelView)lookPitch=clamp(lookPitch-dy*.004,-MAX_PITCH,MAX_PITCH);
 drag.x=e.clientX;drag.y=e.clientY;
});
function endPointer(e){
 if(e.pointerId===stickId)releaseStick();
 if(e.pointerId===drag?.id){
  if(e.type==='pointerup'&&!drag.active)window.salon?.tap(e.clientX,e.clientY);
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
for(const id of ['map','refs','detail','fieldViewer','chronicle','registry'])viewerState.observe($('#'+id),{attributes:true,attributeFilter:['hidden','open']});
// Beijing's sliding field-photograph viewer; Shanghai's real opening-day wall.
const fieldCard=$('#fieldPhoto'),fieldViewer=$('#fieldViewer'),fieldImage=fieldViewer.querySelector('img');
const fieldScenes=[
 {name:'璐汗展墙实拍',url:'opening-wall.jpg',thumb:'opening-wall-thumb.jpg',when:()=>x>273&&x<351&&z>96&&z<203&&photoFacing(310,95,.47)},
 {name:'入口展览前言和长廊',id:177,when:()=>x>350&&x<423&&z>214&&z<292&&Math.cos(yaw)>.1},
 {name:'北侧展区：灰蓝展墙与独立隔墙',id:352,when:()=>x>353&&x<418&&z>44&&z<135},
 {name:'静物展墙实际挂法',id:343,when:()=>x>354&&x<406&&z<43},
 {name:'东侧三幅建筑作品',id:334,when:()=>x>420&&z>26&&z<97},
 {name:'长廊四件作品展墙',id:349,when:()=>x>180&&x<274&&z>97&&z<176&&photoFacing(231,95,.12)},
 {name:'桌区：实木桌与六把椅子',id:351,when:()=>x>170&&x<269&&z>110&&z<201&&(z>143||photoFacing(226,171,.32))},
 {name:'独立隔墙的两幅框装作品',id:170,when:()=>x>274&&x<351&&z>135&&z<202&&photoFacing(272,166,.48)},
 {name:'入口海报',id:353,when:()=>z>310&&z<333&&x>345&&x<439&&Math.cos(yaw)>.15}
].map(o=>o.id?{...o,url:'scene-photo/'+String(o.id).padStart(3,'0')+'.jpg',thumb:'scene-photo/'+String(o.id).padStart(3,'0')+'-thumb.jpg'}:o);
let fieldVisible=false,fieldDismissed=false,photoUntil=0,fieldActive=null,fieldLast=null;
function setFieldBaseline(){const b=$('#posterMark').getBoundingClientRect(),actions=$('#headActions').getBoundingClientRect(),height=fieldCard.getBoundingClientRect().height;fieldCard.style.setProperty('--field-baseline',Math.round(Math.max(b.bottom,actions.bottom+8+height))+'px');}
window.addEventListener('resize',setFieldBaseline);setFieldBaseline();document.fonts?.ready?.then(setFieldBaseline);
function syncField(t){const cur=fieldScenes.find(v=>v.when())||null;if(cur!==fieldLast){fieldLast=cur;fieldDismissed=false;}if(!cur&&t>=photoUntil)fieldDismissed=false;const show=!!cur&&!fieldDismissed&&!viewerOpen();if(cur&&cur!==fieldActive){fieldActive=cur;fieldCard.querySelector('img').src=cur.thumb;fieldCard.setAttribute('aria-label','查看'+cur.name);}if(show===fieldVisible)return;fieldVisible=show;fieldCard.toggleAttribute('data-active',show);fieldCard.setAttribute('aria-hidden',String(!show));fieldCard.tabIndex=show?0:-1;if(!show&&document.activeElement===fieldCard)fieldCard.blur();}
fieldCard.onclick=()=>{if(!fieldVisible||fieldViewer.open||!fieldActive)return;clearInput();fieldImage.src=fieldActive.url;fieldImage.alt='上海古典粉Ⅲ '+fieldActive.name;fieldViewer.showModal();};
$('#fieldClose').onclick=()=>fieldViewer.close();fieldViewer.onclick=e=>{if(e.target===fieldViewer)fieldViewer.close();};fieldViewer.onclose=()=>{clearInput();fieldImage.removeAttribute('src');fieldDismissed=true;photoUntil=performance.now()+4000;fieldCard.blur();};
// Optional entry points for comparing the reconstructed space on a phone.
function viewFromLink(){
 const ar=Math.max(.36,innerWidth/Math.max(1,innerHeight));
 const framing=13*2.30/(ar*Math.tan(normalLens(ar)*.5));
 const wallZ=95.32+clamp(framing/(ar<1?.90:.76),43,103);
 // #gold looks squarely at the freestanding wall. Fit its outer edges
 // on portrait phones and allow a little floor on landscape screens.
 const goldDistance=clamp(30.3/(2*.81*ar*Math.tan(normalLens(ar)*.5)),ar<1?29:38,61);
 const views={stairs:[meetingX,264,Math.PI],intro:[ar<1?396:381,242,-Math.PI/2],desk:[ar<1?407.2:411.3,277.55,Math.PI/2],sky:[390,368,Math.PI],gold:[416.4-goldDistance,152.4,Math.PI/2],wall:[310,wallZ,0],mirror:[320,149,-2.31],hall:[387,237,-.022],table:[261,135,-2.36],plaza:ar<1?[398,336,Math.PI-.285]:[391,353,Math.PI-.085],facade:[401,370,-.09],foyer:[370,232,2.28],office:[184,107,-1.82],vip:[146,128,-1.994],reverse:ar<1?[392,221,Math.PI-.114]:[388,230,Math.PI],passage:[384,184,-Math.PI/2],east:[458,65,-Math.PI/2]};
 const name=location.hash.slice(1)||new URLSearchParams(location.search).get('view')||'door';
 if(name==='door'){resetEntrance();return;}
 const outside=['night','sun','dusk','rain','snow','sky'].includes(name);
 const v=outside?views.sky:views[name];
 if(Array.isArray(v)){clearInput();moveTo(...v);if(name==='desk'||outside){setLevel(false);pitch=lookPitch=name==='desk'?(ar<1?-.465:-.61):.235;}}
}
window.addEventListener('hashchange',viewFromLink);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();clearInput();$('#note').textContent='正在恢复展厅';});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
window.addEventListener('pageshow',()=>{frameKey='';});
document.addEventListener('visibilitychange',()=>{frameKey='';});
enter();viewFromLink();try{init();$('#note').textContent='';}catch(e){console.error(e);$('#note').textContent='3D 暂时无法启动';openPanel('refs');}
