'use strict';
(()=>{
// The public build uses the gallery's existing anonymous daily counter.
const host=document.currentScript.dataset.api||'';
let dailyID='';
const clock=$('#chronicle'),book=$('#registry'),form=$('#inscribe'),note=$('#bookStatus');
const toShanghai=(t=Date.now())=>new Date(t+28800000).toISOString();
const put=(key,v)=>{$('#'+key).textContent=v};
const randomID=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
let id=randomID();
try{
 id=localStorage.getItem('cf3.sid')||id;
 localStorage.setItem('cf3.sid',id);
}catch{}
const api=async(path,data)=>{
 const readOnly=host&&path==='visit'&&!dailyID;
 const options={signal:AbortSignal.timeout(8500),credentials:'omit',referrerPolicy:'no-referrer'};
 if(!readOnly)Object.assign(options,{method:'POST',headers:{'Content-Type':host?'text/plain':'application/json'},body:JSON.stringify({id:host&&path==='visit'?dailyID:id,...data})});
 const r=await fetch(host+'/api/'+(readOnly?'counts':path),options);
 if(!r.ok)throw Error(String(r.status));
 return r.json();
};
// Explicit light studies are isolated from the live clock, forecast and attendance.
const studies={night:['22:30',.32,0,0,'夜间'],sun:['12:30',.14,0,0,'晴日'],dusk:['16:52',.31,0,0,'日落'],rain:['14:00',.91,.86,0,'雨天'],snow:['11:00',.97,0,.92,'落雪']};
const study=()=>Object.hasOwn(studies,location.hash.slice(1))?studies[location.hash.slice(1)]:null;
const live=document.createElement('a');live.className='studyExit';live.href=location.origin+location.pathname+location.search+'#sky';live.hidden=true;document.body.append(live);
const sh={precipitating:false,climate:[1,.5,0,0],sun:[0,1,0,0],wind:[0,0,0,0],weather:[0,0,0,0]};
let cloudSpeed=.005,cloudX=1,cloudZ=.27,lastSky=0,fetching=false;
let since,visits,wx,busy=false,noticeTimeout,offset=0;
function whisper(){
 if(viewerOpen()||document.hidden)return;
 const node=$('#visitWhisper'),r=$('#posterMark').getBoundingClientRect();
 node.style.left=r.left+'px';node.style.top=(r.bottom+13)+'px';
 node.textContent='另一位访客进入了展厅';node.classList.add('visible');
 clearTimeout(noticeTimeout);noticeTimeout=setTimeout(()=>node.classList.remove('visible'),3600);
}
async function pulse(){
 if(busy||document.hidden||study()||(host&&!dailyID&&!book.open&&!clock.open))return;
 busy=true;
 try{
  const a=await api('visit',{since});
  if(document.hidden)return;
  if(since&&toShanghai(since).slice(0,10)===toShanghai(a.now).slice(0,10)&&a.newcomer)whisper();
  since=a.now;offset=a.now-Date.now();
  if(visits?.today!==a.today||visits?.total!==a.total){visits=a;refresh()}
 }catch{since=undefined;if(visits){visits=null;refresh()}}
 finally{busy=false}
}
const season=m=>['冬','春','夏','秋'][Math.floor(m%12/3)];
const smooth=(a,b,x)=>{const k=clamp((x-a)/(b-a),0,1);return k*k*(3-2*k)};
function solar(date){
 const t=Date.parse(date),year=+date.slice(0,4),rad=Math.PI/180;
 const d=1+(t-Date.UTC(year,0,1))/86400000;
 const h=Number(date.slice(11,13))+Number(date.slice(14,16))/60;
 const b=2*Math.PI*(d-81)/365,eq=9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b);
 const a=rad*(15*(h-12)+1.475+eq/4),lat=31.244*rad;
 const dec=rad*23.44*Math.sin(b),v=Math.cos(dec)*Math.cos(a);
 const altitude=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*v;
 const elevation=Math.asin(altitude)/rad;
 const warm=smooth(-7,.5,elevation)*(1-smooth(1,13,elevation));
 sh.sun=[-Math.cos(dec)*Math.sin(a),altitude,Math.sin(lat)*v-Math.cos(lat)*Math.sin(dec),warm];
 sh.wind[3]=(.41-dec)/.82;sh.climate[0]=smooth(-7,10,elevation);
}
function kind(code){
 if(code===0)return '晴';
 if(code===1)return '晴间多云';
 if(code===2)return '多云';
 if(code===3)return '阴';
 if(code===45||code===48)return '雾';
 if([56,57,66,67].includes(code))return '冻雨';
 if(code>=51&&code<=55)return '毛毛雨';
 if(code>=61&&code<=65)return ['小雨','中雨','大雨'][(code-61)/2];
 if(code>=71&&code<=77)return '雪';
 if(code>=85&&code<=86)return '阵雪';
 if(code>=80&&code<=82)return '阵雨';
 if(code>=95)return '雷雨';
 return '—';
}
// Open-Meteo precipitation is an accumulation over current.interval seconds.
function conditions(c){
 const code=c?.weather_code,tag=kind(code),fog=code===45||code===48;
 const rate=Math.max(0,c?.precipitation||0)*3600/(c?.interval>0?c.interval:900);
 const snow=tag.includes('雪')||(!tag.includes('雨')&&rate>0&&c?.temperature_2m<=0);
 const wet=!snow&&(tag.includes('雨')||rate>0);
 const fallback=({51:.09,53:.15,55:.24,56:.13,57:.23,61:.26,63:.51,65:.82,71:.22,73:.45,75:.82,77:.21,80:.32,81:.59,82:.91,85:.38,86:.76,95:.68,96:.78,99:.94})[code]||.24;
 const amount=rate>0?clamp(.065+.32*Math.log1p(rate*1.6),.07,1):fallback;
 const cover=clamp((c?.cloud_cover??([4,28,63,97][code]??52))/100,fog?.94:wet||snow?.63:0,1);
 return {fog,rate,rain:wet?amount:0,flakes:snow?amount:0,cover,tag:wet&&!tag.includes('雨')?'有雨':snow&&!tag.includes('雪')?'雪':tag};
}
// Keep the previous wet surface during a dry spell, including on a return visit.
let film;
try{film=JSON.parse(localStorage.getItem('cf3.stone'))}catch{}
function surface(now,rain,cover,speed,temp){
 const drying=clamp(94-38*(1-cover)*sh.climate[0]-speed*3-.95*(temp-8),18,115);
 let wet=film&&now>=film.at&&now-film.at<7200000?film.value*Math.max(0,1-(now-film.at)/(60000*film.minutes)):0;
 if(rain>0){
  wet=Math.max(wet,.21+.79*Math.sqrt(rain));
  if(!film||now-film.at>55000||film.value!==wet){
   film={at:now,minutes:drying,value:wet};
   try{localStorage.setItem('cf3.stone',JSON.stringify(film))}catch{}
  }
 }
 return Number.isFinite(wet)?clamp(wet,0,1):0;
}
function refresh(){
 const date=toShanghai(Date.now()+offset),month=+date.slice(5,7);
 solar(date);
 const now=Date.now()+offset,c=wx?.current;
 const {fog,rate,rain,flakes,cover,tag}=conditions(c);
 sh.climate.splice(1,3,cover,rain,flakes);
 const view=study();
 live.hidden=!view;
 if(view){
  live.textContent=view[4]+'模拟　·　回到实时';
  solar('2026-12-29T'+view[0]+':00.000Z');
  sh.climate.splice(1,3,...view.slice(1,4));
 }
 const speed=view?3.5:Math.max(0,c?.wind_speed_10m||0);
 const az=(view?300:c?.wind_direction_10m??0)*Math.PI/180;
 // Wind bearings indicate the source. World +X is east and +Z south.
 cloudX=Math.sin(az);cloudZ=-Math.cos(az);
 sh.wind[0]=-cloudX*Math.min(.69,speed*.076);
 sh.weather[1]=view?Math.sqrt(sh.climate[2]):surface(now,rain,cover,speed,c?.temperature_2m??12);
 sh.weather[2]=view?0:fog?.84:rain*.34+flakes*.28;
 sh.weather[3]=cloudZ*Math.min(.45,speed*.045);
 cloudSpeed=.0015+Math.min(14,speed)*.0012;
 const daylight=sh.climate[0],haze=sh.climate[1];
 sh.pal=['rgb('+[134+35*haze,168+12*haze,194].map(v=>Math.round(22+daylight*(v-22))).join(',')+')','#efece5','#aaa69d'];
 put('almanac',date.slice(0,10).replaceAll('-',' . ')+'　'+season(month)+'季');
 put('localTime',date.slice(11,19));put('shTime',date.slice(11,16));
 const direction=['北','东北','东','东南','南','西南','西','西北'][Math.round((c?.wind_direction_10m||0)/45)%8];
 const wind=speed<.4?'静风':direction+'风 '+speed+' m/s';
 put('weatherNow',c?tag+'　'+Math.round(c.temperature_2m)+'°C　'+wind:'天气暂不可用');
 const list=$('#daysAhead');list.replaceChildren();
 function row(...parts){
  const line=document.createElement('div');line.className='forecast';
  for(const s of parts){const n=document.createElement('span');n.textContent=s;line.append(n)}
  list.append(line);
 }
 if(c){
  const daily=wx.daily;delete list.dataset.sun;
  daily.time.forEach((dateKey,i)=>{
   const isToday=dateKey===date.slice(0,10);
   if(dateKey<date.slice(0,10))return;
   row(isToday?'今日':'明日',kind(daily.weather_code[i])+(daily.wind_speed_10m_max[i]>=8?' · 有风':''),Math.round(daily.temperature_2m_min[i])+'° — '+Math.round(daily.temperature_2m_max[i])+'°');
   if(isToday&&daily.sunrise[i])list.dataset.sun='日出 '+daily.sunrise[i].slice(-5)+'　日落 '+daily.sunset[i].slice(-5);
  });
  if(rate>0)row('近时段降水',(+c.precipitation.toFixed(2))+' mm / '+Math.round((c.interval||900)/60)+' 分钟');
  row(list.dataset.sun||'',(now-wx.at>1200000?'缓存 ':'曲阜路附近 · ')+c.time.slice(11,16));
 }
 paint();frameKey=softSignature='';
}
function fresh(data){
 const age=Date.now()+offset-data?.at;
 const stamp=Date.parse(data?.current?.time+'+08:00');
 return Math.abs(age)<2700000&&Math.abs(Date.now()+offset-stamp)<3600000&&Number.isFinite(data?.current?.weather_code)&&Number.isFinite(data?.current?.temperature_2m)&&data?.daily?.time?.length;
}
async function forecast(){
 if(document.hidden||fetching)return;
 fetching=true;
 try{
  if(!wx){try{const old=JSON.parse(localStorage.getItem('cf3.forecast'));if(fresh(old)){wx=old;refresh()}}catch{}}
  let data=await fetch(host+'/api/weather',{signal:AbortSignal.timeout(8500),credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.json()).catch(()=>null);
  if(!fresh(data)){
   const url='https://api.open-meteo.com/v1/forecast?latitude=31.244&longitude=121.475&timezone=Asia%2FShanghai&forecast_days=2&wind_speed_unit=ms&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation&daily=weather_code,temperature_2m_min,temperature_2m_max,wind_speed_10m_max,sunrise,sunset';
   data=await fetch(url,{signal:AbortSignal.timeout(6500),referrerPolicy:'no-referrer'}).then(r=>r.json());
   data.at=Date.now()+offset;
  }
  if(!fresh(data))throw Error();
  wx=data;try{localStorage.setItem('cf3.forecast',JSON.stringify(data))}catch{}
 }catch{if(!fresh(wx))wx=null}finally{fetching=false}
 refresh();
}
const paper=document.createElement('canvas');
// The writing sheet and the in-room print share a fine paper grain.
const fibre=document.createElement('canvas');fibre.width=fibre.height=256;
{
 const f=fibre.getContext('2d');let seed=5189;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<18000;i++){
  f.fillStyle=rand()<.52?'rgba(75,49,32,.043)':'rgba(255,255,255,.32)';
  f.fillRect(rand()*256,rand()*256,.5+rand()*1.7,.5+rand());
 }
 for(let i=0;i<750;i++){
  const a=rand()*256,b=rand()*256;f.strokeStyle='rgba(84,58,43,.057)';f.lineWidth=.65;
  f.beginPath();f.moveTo(a,b);f.quadraticCurveTo(a+2,b-2,a+rand()*7,b+rand()*5-3);f.stroke();
 }
 book.style.setProperty('--fibres','url('+fibre.toDataURL()+')');
}
function paint(){
 if(paper.width===1024)return;
 paper.width=1024;paper.height=2048;
 const g=paper.getContext('2d'),wash=g.createLinearGradient(0,0,1024,2048);
 wash.addColorStop(0,'#dfdad0');wash.addColorStop(.31,'#ebe7dc');wash.addColorStop(.83,'#e6e1d7');wash.addColorStop(.95,'#eee8df');wash.addColorStop(1,'#d7cfc2');
 g.fillStyle=wash;g.fillRect(0,0,1024,2048);
 g.fillStyle=g.createPattern(fibre,'repeat');g.fillRect(0,0,1024,2048);
 g.scale(1,Math.SQRT2);
 g.fillStyle='#c588a1';g.fillRect(86,106,52,7);g.fillStyle='#35312e';g.font='86px "LetterSong", "Songti SC", serif';g.fillText('留 言',80,270);
 g.fillStyle='#b9b2a7';for(let j=0;j<7;j++)g.fillRect(86,502+j*95,852,2);
 g.fillRect(86,1250,350,2);
 g.fillStyle='#b78996';g.fillRect(86,1350,60,5);
 const tex=deskMaps['desk-book'];
 if(tex&&gl&&!gl.isContextLost()){
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paper);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const af=gl.getExtension('EXT_texture_filter_anisotropic');
  if(af)gl.texParameterf(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 }
}
function hitZones(){
 if(x<363||x>=418.45||z<252||z>295.45)return [];
 const c=camera(),f=innerHeight/2/Math.tan(lensFov(innerWidth/innerHeight)/2);
 function point([a,h,b]){
  const v=[X(a)-c.eye[0],h-c.eye[1],Z(b)-c.eye[2]];
  const dot=r=>v.reduce((sum,n,i)=>sum+n*r[i],0),d=dot(c.forward);
  if(d<.1||d>4.65)return null;
  return [innerWidth/2+dot(c.right)*f/d,innerHeight/2-dot(c.up)*f/d];
 }
 return deskCorners.map((v,i)=>{
  const p=v.map(point);if(p.includes(null))return null;
  const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);
  const l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l,h=Math.max(...ys)-t;
  return {l,t,w,h,cx:l+w/2,cy:t+h/2,i};
 }).filter(Boolean);
}
sh.tap=(px,py)=>{
 const hits=hitZones().filter(a=>Math.abs(px-a.cx)<=Math.max(24,a.w*.5+7)&&Math.abs(py-a.cy)<=Math.max(24,a.h*.5+9));
 if(hits.length)open(book);
};
sh.soft=ctx=>{
 ctx.save();ctx.scale(canvas.width/innerWidth,canvas.height/innerHeight);
 for(const a of hitZones())ctx.drawImage(paper,a.l,a.t,a.w,a.h);
 ctx.restore();
};
let cursor,seq=0;
async function loadBook(payload={action:'read'}){
 const n=++seq,container=$('#leaves'),older=$('#older');
 note.textContent='正在翻页…';
 try{
  const {entries}=await api('book',payload);
  if(n!==seq)return;
  note.textContent=payload.action==='sign'?'已发布':payload.action==='remove'?'已撤回':'';
  if(!payload.before)container.replaceChildren();
  cursor=entries.at(-1)?.id;older.hidden=entries.length<25;
  for(const e of entries){
   const article=document.createElement('article'),p=document.createElement('p'),by=document.createElement('div');
   p.textContent=e.body;by.className='byline';
   by.textContent=(e.name||'匿名')+'　'+toShanghai(e.stamp).slice(0,10).replaceAll('-','.')+(e.shared===2?'　仅给璐汗':e.shared===1?'':'　仅自己');
   if(e.mine){
    const remove=document.createElement('button');remove.textContent='撤回';
    remove.onclick=()=>{if(remove.textContent==='撤回'){remove.textContent='确认撤回';return}loadBook({action:'remove',entry:e.id})};
    by.append(remove);
   }
   article.append(p,by);container.append(article);
  }
  if(payload.action==='sign'){form.reset();fieldState()}
 }catch(e){if(n===seq)note.textContent=({'429':'请稍等半分钟，再写下一条。','422':'请写下不带链接的简短留言。'})[e.message]||'暂时无法连接，请稍后再试。'}
}
$('#older').onclick=()=>loadBook({action:'read',before:cursor});
form.onsubmit=async e=>{
 e.preventDefault();const f=new FormData(form),b=form.querySelector('button');b.disabled=true;
 try{await loadBook({action:'sign',body:f.get('body'),name:f.get('name'),shared:true,recipient:'public'})}finally{b.disabled=false}
};
function fieldState(){
 const left=180-form.elements.body.value.length;
 put('remaining',left<40?left+' / 180':'');
}
form.addEventListener('input',fieldState);fieldState();
function open(el){
 clearInput();el.showModal();el.scrollTop=0;
 if(el===book){loadBook();if(!visits)pulse()}else refresh();
}
for(const el of [clock,book]){
 el.querySelector('.mast button').onclick=()=>el.close();
 const other=el.querySelector('.crosslink');other.onclick=()=>{el.close();open($('#'+other.dataset.to))};
 el.onclick=e=>{const b=el.getBoundingClientRect();if(e.target===el&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))el.close()};
}
window.addEventListener('keydown',e=>{if(e.key==='Enter'&&!viewerOpen()&&e.target===document.body&&hitZones().some(a=>Math.abs(a.cx-innerWidth/2)<innerWidth*.45))open(book)});
let minute=-1,lastRain=0;
document.fonts.load('24px LetterSong','留言').then(()=>{paper.width=1;paint();frameKey=softSignature=''}).catch(()=>{});
sh.tick=t=>{
 const key=Math.floor((Date.now()+offset)/60000);
 if(minute!==key){minute=key;refresh()}
 
 // Move only the cloud sampling coordinates, at most eight redraws per second at rest.
 if(!document.hidden&&!reduceMotion.matches&&!viewerOpen()&&z>240&&Math.cos(yaw)<.25){
  const dt=t-lastSky;
  if(dt>=125){
   const drift=Math.min(dt,250)*.001*cloudSpeed;
   sh.wind[1]+=drift*cloudX;sh.weather[0]+=drift*cloudZ;
   lastSky=t;frameKey=softSignature='';
  }
 }else lastSky=t;
 sh.precipitating=!!(sh.climate[2]||sh.climate[3])&&!reduceMotion.matches&&!viewerOpen()&&z>240&&Math.cos(yaw)<.35;
 if(sh.precipitating&&t-lastRain>=60){
  sh.wind[2]+=Math.min(t-lastRain,120)*.001;lastRain=t;frameKey=softSignature='';
 }
};
if(host)window.addEventListener('cf3:counted',e=>{
 if(!/^[a-f0-9]{32}$/.test(e.detail))return;
 dailyID=e.detail;since=undefined;pulse();
});
window.salon=sh;refresh();pulse();forecast();
window.addEventListener('hashchange',()=>{since=undefined;refresh();pulse()});
$('#home').addEventListener('click',()=>{if(study())location.hash='door'});
setInterval(()=>{if(clock.open)put('localTime',toShanghai(Date.now()+offset).slice(11,19))},1000);
setInterval(pulse,15000);setInterval(()=>{if(!wx||Date.now()+offset-wx.at>=900000)forecast()},60000);
document.addEventListener('visibilitychange',()=>{
 since=undefined;if(!document.hidden){pulse();if(!wx||Date.now()+offset-wx.at>=900000)forecast()}
});
})();
