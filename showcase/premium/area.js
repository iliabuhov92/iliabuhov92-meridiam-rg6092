(()=>{
const $=id=>document.getElementById(id), modal=$('routes'), box=$('atlas'), layer=$('terrain');
const home=[45.051487,41.978264];
const views={
 overview:{address:'Ясеновская, 23',pins:[[.692,.782,'Наш дом'],[.31,.292,'Гимназия № 12','school'],[.50,.535,'По улице →','street']]},
 street:{address:'Ясеновская улица',pins:[[.52,.4,'К гимназии →','school']]},
 school:{address:'ул. Фрунзе, 2',point:[45.052432,41.976296],pins:[[.58,.546,'Гимназия № 12']]},
 mall:{address:'пр-т Карла Маркса, 53',point:[45.0501525,41.9852145],pins:[[.5,.5,'ТЦ «Европейский»']]},
 mfc:{address:'ул. Голенева, 21',point:[45.0521306,41.9812194],pins:[[.5,.5,'МФЦ']]}
};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),touch=new Map();
const routes={
 school:{color:'#ffd582',name:'Гимназия № 12',via:'Ясеновская → Фрунзе',path:[[2.4,-10],[4.8,-18.5],[-117,-56],[-147,-68],[-162,-75],[-168,-81],[-162,-83],[-166,-91],[-155,-96]]},
 mfc:{color:'#78efff',name:'МФЦ',via:'Школьный пер. → Фрунзе',path:[[2.4,-10],[4.8,-18.5],[23,-12.5],[14,-30],[1,-51],[-9,-74],[-5,-86],[14,-81],[39,-78],[67,-75],[80,-73],[87,-75],[96,-71],[135,-51],[167,-37],[195,-30],[197,-41],[212,-47],[230,-53]]},
 mall:{color:'#ff9c99',name:'ТЦ «Европейский»',via:'Ясеновская → Шаумяна',path:[[2.4,-10],[4.8,-18.5],[23,-12.5],[147,67],[232,125],[310,189],[382,142],[412,127],[438,116],[462,106],[499,94],[549,77],[560,109],[579,150],[585,154],[550,169]]}
};
// Local metre coordinates. East is +x, south is +y. All images are orthographic.
const tiles=[
 ['extended',110,0,1360,2080],['wide',110,-20,1360,1040],
 ['block',-2,0,360,360],['roof',-2,0,72,72]
].map(([key,cx,cy,w,h])=>{
 const img=new Image();img.alt='';img.draggable=false;img.className=key;
 img.style.width=w+'px';img.style.height=h+'px';
 layer.append(img);return {img,key,cx,cy,w,h};
});
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
let pending=false,seq=0,frame=0,id='overview',ready=false,detail=false,x,y,z,min;
const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
svg.setAttribute('aria-hidden','true');layer.append(svg);
const lines=[['#15221fc9',6],['#ffe7b3',3.5]].map(([stroke,width])=>{
 const l=document.createElementNS(svg.namespaceURI,'polyline');
 l.setAttribute('stroke',stroke);l.setAttribute('stroke-width',width);
 l.setAttribute('pathLength','1');svg.append(l);return l;
});
const pins=['Дом','Место'].map((name,i)=>{
 const p=document.createElement('button');p.className='pin';p.textContent=name;
 p.onclick=()=>i?toggleDetail():select('overview');layer.append(p);return p;
});
function draw(){
 const w=box.clientWidth,h=box.clientHeight;
 x=clamp(x,w-790*z,570*z);y=clamp(y,h-1040*z,1040*z);
 for(const {img,cx,cy,w:tw,h:th} of tiles){
  const a=x+(cx-tw/2)*z,b=y+(cy-th/2)*z;
  img.style.transform='translate('+a+'px,'+b+'px) scale('+z+')';
 }
 const r=routes[id];
 if(!r)return;
 const pts=r.path.map(([a,b])=>[x+a*z,y+b*z]);
 for(const line of lines)line.setAttribute('points',pts.join(' '));
 for(const [i,pin] of pins.entries()){
  const [a,b]=i?pts.at(-1):pts[0];
  pin.style.left=a+'px';pin.style.top=b+'px';
  const edge=pin.offsetWidth/2+9;
  const end=i&&(id==='mall'||id==='mfc');
  const below=end&&b+64<$('routePanel').offsetTop;
  pin.classList.toggle('below',!!below);
  const prefer=end&&!below?a-edge-8:a;
  pin.style.setProperty('--shift',clamp(prefer,edge,w-edge)-a+'px');
  pin.style.visibility=a<0||b<0||a>w||b>h?'hidden':'visible';
 }
}
function target(mode){
 const w=box.clientWidth,h=box.clientHeight,bot=$('routePanel').offsetTop;
 min=Math.max((w+1)/1360,(h+1)/2080);
 if(mode==='home'){
  const k=Math.max(min,Math.min(w/41,h/51));
  return [w/2+2*k,h*.48,k];
 }
 const r=routes[id];
 if(mode==='detail'){
  const [u,v]=views[id].point;
  const k=Math.max(min,Math.min(w/105,h/143));
  return [w/2-(v-home[1])*78776*k,(bot+70)/2+(u-home[0])*111133*k,k];
 }
 const X=r.path.map(p=>p[0]),Y=r.path.map(p=>p[1]);
 const l=Math.min(...X),t=Math.min(...Y),right=Math.max(...X),bottom=Math.max(...Y);
 const top=h<540?102:w<651?155:165,pad=w<651?28:116;
 const k=Math.max(min,Math.min(5,(w-2*pad)/(right-l),(bot-top-30)/(bottom-t)));
 return [w/2-(l+right)*k/2,(top+bot-30-(t+bottom)*k)/2,k];
}
function fly(mode,ms,done){
 const [tx,ty,tz]=target(mode),sx=x,sy=y,sz=z;
 const start=performance.now();
 function step(now){
  const t=reduce.matches||!ms?1:clamp((now-start)/ms,0,1);
  const f=t*t*(3-2*t);
  z=sz*Math.pow(tz/sz,f);
  const k=Math.abs(tz-sz)<.0001?f:(z-sz)/(tz-sz);
  x=sx+(tx-sx)*k;y=sy+(ty-sy)*k;draw();
  if(t<1)frame=requestAnimationFrame(step);
  else{frame=0;done?.()}
 }
 step(start);
}
function stop(){cancelAnimationFrame(frame);frame=0;touch.clear()}
function trace(){
 if(!routes[id])return;
 svg.hidden=false;svg.style.display='block';
 for(const pin of pins)pin.hidden=false;
 pins[1].textContent=routes[id].name;draw();
}
function reset(){
 if(!ready||!modal.open||pending)return;
 stop();detail=false;$('detail').textContent='Здание';
 [x,y,z]=target(routes[id]?'route':'home');draw();trace();
}
function info(){
 modal.classList.toggle('start',id==='overview');
 for(const btn of modal.querySelectorAll('[data-id]'))btn.setAttribute('aria-pressed',btn.dataset.id===id);
 const r=routes[id];if(!r)return;
 const m=r.path.reduce((sum,[u,v],i,p)=>i?sum+Math.hypot(u-p[i-1][0],v-p[i-1][1]):0,0);
 $('address').textContent='≈ '+Math.round(m/10)*10+' м · '+Math.round(m/75)+' мин пешком';
 $('scope').textContent=r.via;
 const a=$('directions');a.href='https://yandex.ru/maps/36/stavropol/?rtext='+home.join(',')+'~'+views[id].point.join(',')+'&rtt=pd';
 a.textContent='Карты ↗';a.title='Открыть в Яндекс Картах';
 $('detail').textContent='Здание';
}
async function select(key){
 const ticket=++seq,previous=id;
 stop();detail=false;id=key;info();
 pending=true;
 $('areaStatus').textContent='';
 $('detail').disabled=true;
 $('mapTools').hidden=true;
 svg.style.display='none';for(const pin of pins)pin.hidden=true;
 const load=async({img,key})=>{
  if(!img.getAttribute('src')||img.complete&&!img.naturalWidth)img.src='district-'+key+'.webp';
  await img.decode();
 };
 try{
  if(!ready){
   $('areaStatus').textContent='Загружаем вид дома…';
   await Promise.all([load(tiles[3]),load(tiles[2])]);
   if(ticket!==seq)return;
   ready=true;[x,y,z]=target('home');draw();
  }
  $('areaStatus').textContent='';
  const returning=previous!=='overview'||Math.abs(z-target('home')[2])>.1||Math.abs(x-target('home')[0])>1||Math.abs(y-target('home')[1])>1;
  const assets=routes[key]?Promise.all(tiles.slice(0,2).map(load)):Promise.resolve();
  let landed=false,loaded=false;
  function launch(){
   if(ticket!==seq||!landed||!loaded)return;
   pending=false;
   if(!routes[key])return;
   $('detail').disabled=false;
   $('mapTools').hidden=false;
   $('areaStatus').textContent='';
   fly('route',1300,trace);
  }
  fly('home',returning?950:0,()=>{landed=true;if(!loaded&&routes[key])$('areaStatus').textContent='Загружаем район…';launch()});
  await assets;loaded=true;launch();
 }catch{
  if(ticket!==seq)return;
  stop();
  const msg=$('areaStatus');
  msg.textContent='Не удалось загрузить карту. ';
  const retry=document.createElement('button');
  retry.textContent='Повторить';retry.onclick=()=>select(key);msg.append(retry);
 }
}
function toggleDetail(){
 if(!ready||!routes[id])return;
 stop();detail=!detail;$('detail').textContent=detail?'К пути':'Здание';
 fly(detail?'detail':'route',850,trace);
}
function ensureMap(){
 if(tiles[0].img.naturalWidth&&tiles[1].img.naturalWidth)return true;
 for(const {img,key} of tiles.slice(0,2))if(!img.getAttribute('src'))img.src='district-'+key+'.webp';
 return false;
}
function zoom(f,a=box.clientWidth/2,b=box.clientHeight/2){
 if(!ready||pending||frame||!ensureMap())return;
 const next=clamp(z*f,min,Math.max(40,min*4));
 x=a-(a-x)*next/z;y=b-(b-y)*next/z;z=next;draw();
}
const span=()=>{const [a,b]=touch.values();return Math.hypot(a.x-b.x,a.y-b.y)};
box.onpointerdown=e=>{
 if(!ready||pending||frame||!ensureMap()||e.target.closest('button')||touch.size>=2)return;
 box.setPointerCapture(e.pointerId);touch.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
box.onpointermove=e=>{
 const old=touch.get(e.pointerId);if(!old)return;
 const before=touch.size===2?span():0;
 touch.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(before){const [a,b]=touch.values();zoom(span()/before,(a.x+b.x)/2,(a.y+b.y)/2)}
 else{x+=e.clientX-old.x;y+=e.clientY-old.y;draw()}
};
box.onlostpointercapture=box.onpointerup=box.onpointercancel=e=>touch.delete(e.pointerId);
box.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.clientX,e.clientY)};
$('closer').onclick=()=>zoom(1.3);$('farther').onclick=()=>zoom(1/1.3);
$('overview').onclick=reset;
$('detail').onclick=toggleDetail;
$('backHome').onclick=()=>select('overview');
for(const btn of modal.querySelectorAll('[data-id]'))btn.onclick=()=>select(btn.dataset.id);
document.querySelector('[data-open="routes"]').onclick=()=>{modal.showModal();select('overview')};
modal.onclose=()=>{seq++;stop();ready=false;id='overview'};
window.addEventListener('resize',reset);
if(location.hash==='#nearby')document.querySelector('[data-open=routes]').click();
})();
