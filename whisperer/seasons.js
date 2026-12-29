const clamp=x=>Math.min(1,Math.max(0,x)), mix=(a,b,t)=>a+(b-a)*t
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const U='https://whisperer-visit-counter.kyosuc.chatgpt.site/beijing/weather'
const backup='https://api.open-meteo.com/v1/forecast?latitude=39.979&longitude=116.490&timezone=Asia%2FShanghai&timeformat=unixtime&wind_speed_unit=ms&past_hours=72&forecast_hours=1&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation,snowfall&hourly=temperature_2m,precipitation,snowfall,snow_depth,shortwave_radiation,wind_speed_10m'
const valid=d=>d?.hourly?.time?.length&&Number.isFinite(d.current?.weather_code)&&Number.isFinite(d.current?.temperature_2m)&&Math.abs(Date.now()-1000*d.current.time)<3600000&&Math.abs(Date.now()-d.at)<2700000
// Local solar time for Jiuxianqiao. Seasons blend through bud break and leaf fall.
export function climate(now,data,mode=''){
 const dt=new Date(now+28800000),year=dt.getUTCFullYear()
 let day=(dt-Date.UTC(year,0,1))/86400000+1,h=dt.getUTCHours()+dt.getUTCMinutes()/60
 const preset={spring:[110,8],summer:[188,13],autumn:[296,16],winter:[355,14],snow:[355,11],rain:[180,15],night:[266,21]}[mode]
 if(preset)[day,h]=preset
 const rad=Math.PI/180,b=2*Math.PI*(day-81)/365,dec=23.44*rad*Math.sin(b),lat=39.979*rad
 const eq=9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b),a=(15*(h-12)-3.51+eq/4)*rad
 const alt=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(a)
 const daylight=ramp(-.13,.19,alt),warm=ramp(-.12,.01,alt)*(1-ramp(.01,.34,alt))
 const green=ramp(67,132,day)*(1-ramp(244,321,day)),leaves=ramp(78,128,day)*(1-ramp(282,330,day))
 const gold=ramp(235,297,day)*(1-ramp(300,338,day))
 const c=data?.current||{},code=c.weather_code,wind=Math.min(16,c.wind_speed_10m??1),deg=rad*(c.wind_direction_10m??320)
 const snowing=(code>=71&&code<=77)||code===85||code===86||c.snowfall>0
 const rate=(c.precipitation||0)*3600/(c.interval||900)
 const rainCode=code>=51&&code<=67||code>=80&&code<=82||code>=95
 let amount=rate>0?clamp(.065+.32*Math.log1p(1.6*rate)):({51:.1,53:.17,55:.24,61:.26,63:.51,65:.83,71:.22,73:.46,75:.82,82:.91,95:.7})[code]||.32
 let rain=!snowing&&(rate>0||rainCode)?amount:0,snow=snowing?amount:0
 let cover=Math.max((c.cloud_cover??45)/100,rain||snow?.66:0),fog=code===45||code===48?.87:.36*rain+.26*snow
 let depth=0,water=0,model=0
 const hist=data?.hourly
 if(hist)for(let i=0;i<hist.time.length;i++){
  if(hist.time[i]>c.time)continue
  const get=k=>hist[k]?.[i]||0,temp=get('temperature_2m'),sun=get('shortwave_radiation'),fresh=get('snowfall')
  const thaw=Math.min(depth,Math.max(0,temp)*.043+sun*.00026)
  depth=Math.max(0,depth+fresh-thaw-.003)
  water=Math.max(0,water-(.18+Math.max(0,temp)*.039+sun*.003+get('wind_speed_10m')*.066))
  water=Math.min(6,water+thaw*1.43+Math.max(0,get('precipitation')-fresh*1.43))
  model=get('snow_depth')*100
 }
 depth=Math.max(depth,model,snow?Math.max(.04,c.snowfall||0):0)
 let pack=1-Math.exp(-depth*.59),wet=Math.max(1-Math.exp(-water*.68),Math.sqrt(rain))
 if(preset){
  rain=mode==='rain'?.77:0;snow=mode==='snow'?.65:0;wet=rain?.94:0;pack=snow?.89:0;cover=rain||snow?.91:.22;fog=rain*.32+snow*.2
 }
 return {green,leaves,gold,daylight,warm,cover,fog,wet,pack,snow,rain,wind,dx:-Math.sin(deg),dz:-Math.cos(deg),sun:[-Math.cos(dec)*Math.sin(a),alt,Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*Math.cos(dec)*Math.cos(a)]}
}
const common=`
varying vec3 bjP;
uniform vec4 bjLight,bjLand,bjSeason;
uniform vec3 bjSun;
uniform vec2 bjCloud;
float bjHash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float bjNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(bjHash(i),bjHash(i+vec2(1,0)),f.x),mix(bjHash(i+vec2(0,1)),bjHash(i+1.),f.x),f.y);
}
vec3 bjSky(vec3 ray){
 float h=smoothstep(.0,.82,ray.y),cloud=bjLight.z;
 vec3 horizon=mix(vec3(.79,.815,.8),vec3(.59,.62,.65),cloud);
 vec3 noon=mix(horizon,mix(vec3(.16,.39,.69),vec3(.34,.4,.46),cloud),sqrt(h));
 float shine=max(0.,dot(ray,bjSun));
 vec3 sky=mix(mix(vec3(.026,.036,.066),vec3(.004,.009,.022),h),noon,bjLight.x);
 sky+=bjLight.y*vec3(.39,.126,.024)*(1.-h)*(.25+.75*shine)*(1.-.75*cloud);
 vec2 p=ray.xz/max(.17,.18+ray.y)*vec2(1.4,2.1)-bjCloud;
 float v=.56*bjNoise(p)+.31*bjNoise(p*2.7)+.13*bjNoise(p*6.4);
 float k=smoothstep(.81,1.08,v+.69*cloud)*smoothstep(.0,.20,ray.y)*smoothstep(.01,.28,cloud);
 sky=mix(sky,mix(vec3(.023,.03,.044),vec3(.93-.36*cloud)*(.79+.28*v),bjLight.x),k);
 return sky+vec3(1.,.84,.63)*pow(shine,36.)*.37*bjLight.x*(1.-cloud);
}
`
function surface(kind){
 if(kind==='sky')return 'outgoingLight=bjSky(normalize(bjP-cameraPosition));'
 const grass=kind==='grass'||kind==='blade',road=kind==='path'
 return `
 vec2 q=bjP.xz;
 vec3 bc=outgoingLight;
 float dist=length(bjP-cameraPosition);
 float patches=bjNoise(q*.67)+.37*bjNoise(q*3.1);
 float snow=bjLand.x;
 float wet=bjLand.y;
 float spring=bjSeason.x,autumn=bjSeason.y;
 ${grass?`
 float meadow=smoothstep(.014,.089,bc.r-bc.b);
 float l=dot(bc,vec3(.34,.55,.11));
 vec3 turf=mix(vec3(1.28,1.10,.71),vec3(.55,1.18,.34),spring);
 turf=mix(turf,vec3(1.34,.94,.33),autumn);
 bc=mix(bc,turf*l*(.92+.11*patches),meadow);
 bc*=1.-.23*wet;
 float settled=smoothstep(.0,.46,snow*1.31-.38*patches);
 bc=mix(bc,vec3(.765,.814,.87)*(.78+.18*patches),settled*mix(.45,.99,meadow));
 `:kind==='leaf'?`
 float value=dot(bc,vec3(.38,.51,.11));
 bc=value*mix(vec3(.42,.91,.165),mix(vec3(1.48,.61,.09),vec3(1.12,.25,.057),smoothstep(.44,.91,patches)),autumn);
 bc*=1.-.21*wet;
 `:road?`
 float outside=smoothstep(.12,1.15,max(-9.04-bjP.x,bjP.z-5.78));
 float low=1.-smoothstep(.48,.62,patches+.095*bjNoise(q*7.)+.23*(1.-wet));
 float pool=low*smoothstep(.15,.83,wet)*outside;
 bc*=1.-outside*wet*.38;
 vec3 eyeRay=normalize(bjP-cameraPosition);
 vec3 sky=bjSky(reflect(eyeRay,vec3(0,1,0)));
 bc=mix(bc,sky,(.055*wet*outside+.58*pool)*(.48+.52*pow(1.-abs(eyeRay.y),3.)));
 float slush=smoothstep(.09,.74,snow-.46*patches+.065);
 bc=mix(bc,vec3(.69,.75,.81)*(.85+.13*patches),outside*slush);
 `:''}
 float sun=bjLight.x*(1.-bjLight.z);
 float shade=.86+.14*smoothstep(.18,.65,patches);
 if(bjP.y<.22){
  vec2 root=q+vec2(15.59,2.29);
  vec2 delta=root+bjSun.xz*min(11.,3.8/max(.18,bjSun.y));
  shade*=1.-.55*exp(-dot(root,root)*1.55)-(.16+.27*spring)*exp(-dot(delta,delta)*.18)*smoothstep(.25,.89,patches);
 }
 vec3 lit=bc*mix(vec3(.046,.068,.13),vec3(1.03,1.,.95)*(.97-.31*bjLight.z),bjLight.x);
 lit*=mix(1.,shade,sun);
 lit+=bc*vec3(.48,.13,.025)*bjLight.y*(1.-.62*bjLight.z);
 lit+=bc*vec3(.39,.235,.093)*(1.-bjLight.x)*exp(-.27*dot(q-vec2(-9.,.06),q-vec2(-9.,.06)));
 float haze=1.-exp(-dist*(.006+.064*bjLight.w));
 outgoingLight=mix(lit,mix(vec3(.025,.034,.054),vec3(.694,.735,.764),bjLight.x),haze);
 `
}
export function garden(T,scene,web,redraw){
 const light=new T.Vector4(),land=new T.Vector4(),season=new T.Vector4(),sun=new T.Vector3(),cloud=new T.Vector2()
 const uniforms={bjLight:{value:light},bjLand:{value:land},bjSeason:{value:season},bjSun:{value:sun},bjCloud:{value:cloud}}
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),key='bj.park.wx.1'
 const plants=[],fallback=[],credit=document.querySelector('#parkCredit')
 for(const o of scene.children){
  const k=o.userData.garden
  if(!k)continue
  const g=o.geometry,m=o.material=o.material.clone()
  if(k==='leaf'||k==='blade')plants.push([g,k])
  if(k==='leaf'||k==='blade'){
   // Randomize whole triangles once so thinning affects the whole canopy.
   const stride=k==='leaf'?6:3;let order=Array.from({length:g.attributes.position.count/stride},(_,i)=>i)
   for(let i=order.length-1;i>0;i--){const j=((i*12347+61)%7919)%(i+1);[order[i],order[j]]=[order[j],order[i]]}
   g.setIndex(order.flatMap(i=>Array.from({length:stride},(_,j)=>i*stride+j)))
  }
  if(!web){
   if(m.map)fallback.push([k,m.map,m.map.image.data.slice()])
   else if(g.attributes.color)fallback.push([k,g.attributes.color,g.attributes.color.array.slice()])
   else fallback.push([k,m,m.color.clone()])
   continue
  }
  m.customProgramCacheKey=()=> 'bj-park-'+k
  m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms)
   const sway=k==='leaf'||k==='blade'
   shader.vertexShader='varying vec3 bjP; uniform vec4 bjSeason,bjLand;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    bjP=(modelMatrix*vec4(transformed,1.)).xyz;
    ${sway?`float wave=sin(bjSeason.z+position.x*1.6+position.z*.78)+.43*sin(bjSeason.z*1.85+position.z*2.);
    transformed.xz+=bjLand.zw*wave*${k==='leaf'?'.054':'(.09*max(0.,position.y+.07))'};`:''}
   `)
   shader.fragmentShader=common+shader.fragmentShader.replace('#include <opaque_fragment>',surface(k)+'\n#include <opaque_fragment>')
  }
 }
 const count=web?1900:380,arr=new Float32Array(count*9),geo=new T.BufferGeometry()
 const attr=new T.BufferAttribute(arr,3).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',attr)
 const uv=new Float32Array(count*6)
 for(let i=0;i<count;i++)uv.set([-1,-1,1,-1,0,1],i*6)
 geo.setAttribute('uv',new T.BufferAttribute(uv,2))
 const drops=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.48,depthWrite:false}))
 drops.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 particleUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nparticleUV=uv;')
  shader.fragmentShader='varying vec2 particleUV;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=1.-smoothstep(.21,1.,length((particleUV+vec2(0.,.28))*vec2(1.87,1.46)));\n#include <opaque_fragment>')
 }
 drops.frustumCulled=false;drops.renderOrder=1;drops.userData.bounds=new T.Box3(new T.Vector3(-28,-1,-12),new T.Vector3(10,11,26));scene.add(drops)
 const seeds=Array.from({length:count},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
 let cached,state,mode='',last=0,phase=0,minute=-1,busy=false
 try{const a=JSON.parse(localStorage.getItem(key));if(valid(a))cached=a}catch{}
 function apply(){
  if(!valid(cached))cached=null
  const v=state=climate(Date.now(),cached,mode)
  light.set(v.daylight,v.warm,v.cover,v.fog);sun.set(...v.sun)
  if(credit){
   const c=cached?.current
   const label=v.snow?'雪':v.rain?'雨':v.fog>.7?'雾':v.cover>.87?'阴':v.cover>.25?'多云':'晴'
   credit.textContent=c?'北京　'+label+' '+Math.round(c.temperature_2m)+'°　·　Open-Meteo':'北京　天气暂不可用'
   credit.title=c?'酒仙桥附近 · '+new Date(c.time*1000+28800000).toISOString().slice(11,16)+' · '+v.wind+' m/s':'天气暂不可用'
  }
  const breeze=Math.min(1,v.wind*.14)*(reduce.matches?0:1)
  land.set(v.pack,v.wet,v.dx*breeze,v.dz*breeze);season.set(v.green,v.gold,phase,0)
  for(const [g,k] of plants){
   const ratio=k==='leaf'?v.leaves:(1-.64*v.pack)
   const stride=k==='leaf'?6:3;g.setDrawRange(0,stride*Math.floor(g.attributes.position.count/stride*ratio))
  }
  for(const [k,a,orig] of fallback){
   const f=.07+.93*v.daylight
   if(a.isMaterial){a.color.copy(orig).multiplyScalar(f);continue}
   const map=a.isTexture,d=map?a.image.data:a.array
   for(let i=0;i<d.length;i+=map?4:3){
    const grass=k==='grass'||k==='blade'||k==='leaf'
    const p=grass?v.green:0,snow=grass?v.pack:k==='path'?.56*v.pack:0
    for(let j=0;j<3;j++)d[i+j]=mix(orig[i+j]*(j===0?1-p*.45:j===1?1+p*.14:1-p*.3)*(1-.18*v.wet),map?223:.76,snow)*(map?Math.sqrt(f):f)
   }
   a.needsUpdate=true
  }
  drops.visible=!!(v.rain||v.snow)
  drops.material.opacity=(v.snow?.72:.26+.24*v.rain)*(.48+.52*v.daylight)
  drops.material.color.set(v.snow?0xf4f8ff:0xc9d8e6)
  drops.geometry.setDrawRange(0,3*Math.round(count*Math.max(v.rain,v.snow)))
  weatherGeometry();redraw()
 }
 function weatherGeometry(){
  if(!drops.visible)return
  const {snow,rain,wind,dx,dz}=state
  for(let i=0;i<geo.drawRange.count/3;i++){
   const [a,b,c,j]=seeds[i],office=i%2===0
   const speed=(snow?.64:3.1+3.6*rain)*(.83+.36*j)
   const fall=(phase*speed+c*8)%8,y=8-fall
   const lateral=(.12+.33*wind)*(snow?.65:1),travel=fall/speed*lateral
   const x=(office?-3.72+(a-.5)*16:-10-b*14)+dx*travel+(snow?.17*Math.sin(phase*1.4+j*53):0)
   const z=(office?6.6+b*14:(a-.5)*19)+dz*travel
   const size=(snow?.017:.004+.003*rain)*(.68+j*.8)
   const len=snow?size*1.52:.054+.102*rain
   const ix=office?size:0,iz=office?0:size
   const y0=(office?z<5.96:x> -9.43)?-4:y
   arr.set([x-ix,y0,z-iz,x+ix,y0,z+iz,x-dx*len*lateral/speed,y0+len,z-dz*len*lateral/speed],9*i)
  }
  attr.needsUpdate=true
 }
 async function load(){
  if(busy||document.hidden)return
  busy=true
  for(const url of [U,backup])try{
   const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7200)})
   if(!r.ok)continue
   const d=await r.json();if(url===backup)d.at=Date.now()
   if(!valid(d))continue
   cached=d;try{localStorage.setItem(key,JSON.stringify(d))}catch{}
   break
  }catch{}
  busy=false;apply()
 }
 const update=()=>{if(!valid(cached)||Date.now()-cached.at>=900000)load()}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){apply();update()}})
 setInterval(update,60000)
 apply();load()
 return {preview(m){mode=m;apply()},tick(t,x,z,yaw){
  const now=Math.floor(Date.now()/60000);if(now!==minute){minute=now;apply()}
  if(credit)credit.hidden=!!document.querySelector('#seasonStudy:not([hidden])')||!(x< -4.1&&(Math.sin(yaw)>.74||Math.cos(yaw)<-.77))
  if(document.hidden||reduce.matches||!web&&!drops.visible||x>-.5||!(Math.sin(yaw)>.12||Math.cos(yaw)<-.15)){last=t;return}
  if(t-last<(web?(drops.visible?50:135):190))return
  const dt=Math.min(.22,(t-last)/1000);last=t;phase+=dt
  season.z=phase*(.68+state.wind*.083)
  const dist=dt*(.001+.0012*state.wind)
  cloud.x+=dist*state.dx;cloud.y+=dist*state.dz
  weatherGeometry();redraw()
 }}
}
