/* Eetdeeën leden-app. Start pas nadat poort.js de recepten van een actief lid heeft opgehaald (window.ER). */
const ER=window.ER,byId=Object.fromEntries(ER.map(r=>[r.id,r]));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl=(n,d=0)=>Number(n).toLocaleString('nl-BE',{maximumFractionDigits:d,minimumFractionDigits:0});
const SLOTS=[['o','Ontbijt','Ontbijt'],['l','Lunch','Lunch'],['d','Avondeten','Diner'],['s','Tussendoor','Snack']];
const slotOf=m=>(SLOTS.find(s=>s[2]===m)||SLOTS[2])[0];
const slotName=k=>SLOTS.find(s=>s[0]===k)[1];
const DAYN=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
const MON=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const img=id=>'../images/'+id+'.jpg';
const ICON={swap:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4 3 8l4 4M3 8h13M17 20l4-4-4-4M21 16H8"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
 heart:f=>`<svg viewBox="0 0 24 24" fill="${f?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/></svg>`,
 x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'};

/* opslag: alleen je eigen planning op dit toestel; geeft nooit toegang */
const KEY='eetdeeen-app-v1';
const def=()=>({goal:{on:true,type:1,eiw:100,kh:200,vet:60,kcal:1740},persons:2,weeks:{},done:{},favs:[],got:{},excl:[],planDay:6,seen:{}});
let S;try{S=Object.assign(def(),JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){S=def()}
const kcalOf=(e,c,v)=>4*e+4*c+9*v;
const fillMac=G=>{if(G.vet==null)G.vet=Math.round(.3*G.kcal/9/5)*5;if(G.kh==null)G.kh=Math.max(50,Math.round((G.kcal-G.eiw*4-G.vet*9)/4/5)*5);if(G.type==null)G.type=1;G.kcal=kcalOf(G.eiw,G.kh,G.vet)};fillMac(S.goal);
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};

/* datums */
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const monday=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return addD(x,-((x.getDay()+6)%7))};
const TODAY=new Date();const T0=monday(TODAY);const tIdx=(TODAY.getDay()+6)%7;
const wkMon=off=>addD(T0,off*7);
const wkKey=off=>ymd(wkMon(off));
const isoWeek=d=>{const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));return Math.ceil(((t-Date.UTC(t.getUTCFullYear(),0,1))/864e5+1)/7)};

/* planning */
const EXCL=[['vlees','Geen vlees',/\bkip|kippen|kalkoen|gehakt|rund|biefstuk|(?<!boter)ham\b|\bhamrol|spek|worst|varken|stoofvlees|chorizo|salami|lams|gyros/i],['vis','Geen vis of zeevruchten',/zalm|tonijn|kabeljauw|garna|koolvis|makreel|\bvis|vissticks|mossel|scampi|ansjovis|forel|sardien/i],['varken','Geen varkensvlees',/(?<!boter)ham\b|\bhamrol|spek|varken|chorizo|salami|(?<!kippen)(?<!kalkoen)worst/i],['noten','Zonder noten',/noot|noten|pesto|pistach|walnot|amandel|hazelno|cashew|pinda|pecan/i]];
const hayR=r=>r.t+' '+r.ing.map(i=>i[1]).join(' ');
const bad=r=>(S.excl||[]).some(k=>{const e=EXCL.find(x=>x[0]===k);return e&&e[2].test(hayR(r))});
const pool=m=>{const a=ER.filter(r=>r.m===m),b=a.filter(r=>!bad(r));return b.length>=4?b:a};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const q4=x=>Math.round(x*4)/4;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function dayTot(day){let k=0,e=0,c=0,v=0;SLOTS.forEach(([s])=>{const x=day[s];if(x&&byId[x.id]){const r=byId[x.id];k+=r.kcal*x.f;e+=r.eiw*x.f;c+=r.kh*x.f;v+=r.vet*x.f}});return{k:Math.round(k),e:Math.round(e),c:Math.round(c),v:Math.round(v)}}
const mac=(e,c,v)=>`<span class="mac" title="eiwit, koolhydraten, vet"><b class="E">E</b> ${Math.round(e)} · <b class="K">KH</b> ${Math.round(c)} · <b class="V">V</b> ${Math.round(v)} g</span>`;
/* porties: ontbijt, lunch en tussendoor schalen samen mee, het avondeten vangt de rest op */
function portions(rest,dk,T){const g=clamp(q4(T/(rest+dk)),.75,1.5),f=clamp(q4((T-rest*g)/dk),.75,1.75);return{g,f}}
function fitDinner(day){
  if(!day.d)return;if(!S.goal.on){SLOTS.forEach(([s])=>{if(day[s])day[s].f=1});return}
  let rest=0;['o','l','s'].forEach(s=>{if(day[s])rest+=byId[day[s].id].kcal});
  const{g,f}=portions(rest,byId[day.d.id].kcal,S.goal.kcal);['o','l','s'].forEach(s=>{if(day[s])day[s].f=g});day.d.f=f}
function planDay(week,i,only,avoid){
  const day=week[i]||(week[i]={});const prev=week[i-1]||{};
  const used=new Set(week.map(d=>d&&d.d&&d.d.id).filter(Boolean));
  if(!(only&&day.d)){const c=shuffle(pool('Diner')).filter(r=>!used.has(r.id)&&!avoid.has(r.id));day.d={id:(c[0]||rnd(pool('Diner'))).id,f:1}}
  const G=S.goal,T=G.on?G.kcal:1800,E=G.on?G.eiw:100,KH=G.on?G.kh:190,VT=G.on?G.vet:60,d=byId[day.d.id];
  const O=shuffle(pool('Ontbijt')),L=shuffle(pool('Lunch')),N=shuffle(pool('Snack'));
  let best=null;
  for(let n=0;n<60;n++){
    const o=only&&day.o?byId[day.o.id]:O[n%O.length],l=only&&day.l?byId[day.l.id]:L[n%L.length],s=only&&day.s?byId[day.s.id]:N[n%N.length];
    if(prev.o&&prev.o.id===o.id&&!(only&&day.o))continue;
    if(prev.l&&prev.l.id===l.id&&!(only&&day.l))continue;
    const rest=o.kcal+l.kcal+s.kcal,{g,f}=S.goal.on?portions(rest,d.kcal,T):{g:1,f:1};
    const sum=x=>(o[x]+l[x]+s[x])*g+d[x]*f,k=sum('kcal'),e=sum('eiw'),ch=sum('kh'),vt=sum('vet');
    const sc=Math.abs(k-T)+Math.max(0,E-e)*6+Math.abs(ch-KH)*1.5+Math.abs(vt-VT)*3+Math.abs(f-1)*90+Math.abs(g-1)*90+Math.random()*25;
    if(!best||sc<best.sc)best={sc,o,l,s,f,g};
  }
  ['o','l','s'].forEach(x=>{if(!(only&&day[x]))day[x]={id:best[x].id,f:1}});
  day.d.f=best.f;fitDinner(day);return day}
function planWeek(off,only){
  const k=wkKey(off),w=S.weeks[k]||(S.weeks[k]=[]),prevW=S.weeks[wkKey(off-1)]||[];
  const avoid=new Set(prevW.map(d=>d&&d.d&&d.d.id).filter(Boolean));
  if(!only)w.length=0;
  for(let i=0;i<7;i++)planDay(w,i,only,avoid);
  save();return w}
const week=off=>S.weeks[wkKey(off)]||planWeek(off,false);

/* toast met ongedaan maken */
let tT=0,undoFn=null;
function toast(t,undo){$('#toastT').textContent=t;$('#toastU').textContent=undo?'Ongedaan maken':'';undoFn=undo||null;$('#toast').classList.add('on');clearTimeout(tT);tT=setTimeout(()=>$('#toast').classList.remove('on'),undo?6000:2600)}
$('#toastU').onclick=()=>{if(undoFn){undoFn();undoFn=null;$('#toast').classList.remove('on');renderAll()}};
const snap=()=>JSON.stringify(S.weeks);
const restore=s=>()=>{S.weeks=JSON.parse(s);save()};

/* --------- weergave --------- */
let tab='vandaag',wOff=0,dSel=tIdx;
function goTab(t){tab=t;document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===t));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+t));window.scrollTo({top:0,behavior:RM?'auto':'smooth'});renderAll()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)goTab(b.dataset.tab)});

function mealCard(c,slot,ctx){
  if(!c||!byId[c.id])return `<div class="meal"><button class="empty" type="button" data-swap="${ctx.off},${ctx.i},${slot}" aria-label="${slotName(slot)} kiezen">+</button><div class="txt"><span class="slot">${slotName(slot)}</span><span class="meta">Nog niets gekozen</span></div></div>`;
  const r=byId[c.id],ate=ctx.check&&isDone(ctx.date,slot);
  const por=c.f!==1?`${nl(c.f,2)} portie · `:'';
  return `<div class="meal${ate?' ate':''}">
    <button class="pic" type="button" data-open="${ctx.off},${ctx.i},${slot}" aria-label="Open ${esc(r.t)}"><img src="${img(r.id)}" alt="" loading="lazy"></button>
    <div class="txt"><span class="slot">${slotName(slot)}</span><button class="nm" type="button" data-open="${ctx.off},${ctx.i},${slot}">${esc(r.t)}</button>
    <span class="meta">${por}${nl(r.kcal*c.f)} kcal · ${r.min} min</span><span class="meta">${mac(r.eiw*c.f,r.kh*c.f,r.vet*c.f)}</span></div>
    <div class="acts">${ctx.check?`<button class="chk" type="button" aria-pressed="${ate}" data-done="${ctx.date},${slot}" aria-label="${esc(r.t)} gegeten">${ICON.check}</button>`:''}
    <button class="mini" type="button" data-swap="${ctx.off},${ctx.i},${slot}" aria-label="Ander recept voor ${slotName(slot).toLowerCase()}">${ICON.swap}${ctx.check?'':'Wissel'}</button></div></div>`}
const isDone=(date,slot)=>!!(S.done[date]&&S.done[date][slot]);
function eaten(date,day){let k=0,e=0,c=0,v=0,n=0;SLOTS.forEach(([s])=>{if(isDone(date,s)&&day[s]){const r=byId[day[s].id],f=day[s].f;k+=r.kcal*f;e+=r.eiw*f;c+=r.kh*f;v+=r.vet*f;n++}});return{k:Math.round(k),e:Math.round(e),c:Math.round(c),v:Math.round(v),n}}
const onTrack=(date,day)=>eaten(date,day).n>=3;

function renderToday(){
  const w=week(0),day=w[tIdx],date=ymd(TODAY);
  $('#hDate').textContent=DAYN[tIdx]+' '+TODAY.getDate()+' '+MON[TODAY.getMonth()];
  const h=TODAY.getHours();$('#hTitle').innerHTML=(h<12?'Goeiemorgen':h<18?'Goeiemiddag':'Goeienavond')+', <em>lekker</em> bezig.';
  const ea=eaten(date,day),G=S.goal,pk=G.on?clamp(ea.k/G.kcal,0,1):ea.n/4,pe=G.on?clamp(ea.e/G.eiw,0,1):0;
  const C1=2*Math.PI*50,C2=2*Math.PI*38;
  const dots=DAYN.map((n,i)=>{const dt=ymd(addD(T0,i));return `<span class="${i<=tIdx&&onTrack(dt,w[i])?'ok':''}${i===tIdx?' now':''}"><i></i>${n.slice(0,2)}</span>`}).join('');
  const nOk=DAYN.filter((n,i)=>i<=tIdx&&onTrack(ymd(addD(T0,i)),w[i])).length;
  $('#prog').innerHTML=`<div class="ring" role="img" aria-label="${G.on?`${ea.k} van ${G.kcal} kcal gegeten`:`${ea.n} van 4 maaltijden`}"><svg viewBox="0 0 120 120"><circle class="bgc" cx="60" cy="60" r="50"/><circle class="k" cx="60" cy="60" r="50" stroke-dasharray="${C1}" stroke-dashoffset="${C1}" data-off="${C1*(1-pk)}"/>${G.on?`<circle class="bgc" cx="60" cy="60" r="38"/><circle class="e" cx="60" cy="60" r="38" stroke-dasharray="${C2}" stroke-dashoffset="${C2}" data-off="${C2*(1-pe)}"/>`:''}</svg>
    <div class="lbl">${G.on?`<b>${nl(Math.max(0,G.kcal-ea.k))}</b><span>kcal over</span>`:`<b>${ea.n}/4</b><span>gegeten</span>`}</div></div>
    <div class="bars${G.on?' four':''}">${G.on?[['','Energie',ea.k,G.kcal,' kcal'],['e','Eiwit',ea.e,G.eiw,' g'],['c','Koolhydraten',ea.c,G.kh,' g'],['v','Vet',ea.v,G.vet,' g']].map(([c,n,a,b,u])=>`<div class="bar ${c}"><div class="row"><span>${n}</span><b>${nl(a)} / ${nl(b)}${u}</b></div><div class="track"><i style="width:${clamp(a/b,0,1)*100}%"></i></div></div>`).join(''):`<div class="small">Vink aan wat je gegeten hebt. Een dagdoel zet je via het rondje rechtsboven.</div>`}
    <div><div class="small" style="margin-bottom:4px">${nOk?`${nOk} ${nOk===1?'dag':'dagen'} op koers deze week`:'Dagen op koers deze week'}</div><div class="streak">${dots}</div></div></div>`;
  requestAnimationFrame(()=>requestAnimationFrame(()=>$('#prog').querySelectorAll('circle[data-off]').forEach(c=>c.style.strokeDashoffset=c.dataset.off)));
  $('#calcCard').innerHTML=S.goal.set?'':`<button class="setgoal" type="button" data-calc><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 16a8 8 0 0 1 16 0"/><path d="M12 16l3.5-5"/><circle cx="12" cy="16" r="1.3" fill="currentColor"/></svg><span><b>Maak je weekmenu op maat</b><span>Bereken je dagdoel in 2 minuten. Je porties passen zich vanzelf aan.</span></span></button>`;
  $('#todayMeals').innerHTML=SLOTS.map(([s])=>mealCard(day[s],s,{off:0,i:tIdx,check:true,date})).join('');
  const d=day.d&&byId[day.d.id];
  $('#todayTip').innerHTML=d?`<b>Tip bij je avondeten</b><p>${esc(d.tip)}</p><div class="cta" style="margin-top:8px"><button class="btn ghost" type="button" data-swap="0,${tIdx},d">${ICON.swap}Geen zin in? Kies iets anders</button></div>`:'';
  const tOff=tIdx===6?1:0,ti=(tIdx+1)%7,tw=week(tOff),tt=dayTot(tw[ti]);
  $('#tmrSum').innerHTML=`${nl(tt.k)} kcal · ${mac(tt.e,tt.c,tt.v)}`;
  $('#tmrMeals').innerHTML=SLOTS.map(([s])=>mealCard(tw[ti][s],s,{off:tOff,i:ti})).join('');
}

function renderWeek(){
  const w=week(wOff),m=wkMon(wOff),e=addD(m,6);
  $('#wTitle').textContent=wOff===0?'Deze week':wOff===1?'Volgende week':wOff===-1?'Vorige week':'Week '+isoWeek(m);
  $('#wRange').textContent=`Week ${isoWeek(m)} · ${m.getDate()} ${MON[m.getMonth()].slice(0,3)} – ${e.getDate()} ${MON[e.getMonth()].slice(0,3)}`;
  $('#days').innerHTML=DAYN.map((n,i)=>{const dt=addD(m,i),ok=onTrack(ymd(dt),w[i]);return `<button class="day${ok?' ok':''}${wOff===0&&i===tIdx?' today':''}" type="button" role="tab" aria-selected="${i===dSel}" data-day="${i}"><b>${n.slice(0,2)}</b><span>${dt.getDate()}</span><i></i></button>`}).join('');
  const t=dayTot(w[dSel]);
  $('#daySum').innerHTML=S.goal.on?`<span>${nl(t.k)} kcal</span><div class="track"><i style="width:${clamp(t.k/S.goal.kcal,0,1)*100}%"></i></div><span class="dm">${mac(t.e,t.c,t.v)}</span>`:`<span>${nl(t.k)} kcal · ${mac(t.e,t.c,t.v)}</span>`;
  $('#dayMeals').innerHTML=SLOTS.map(([s])=>mealCard(w[dSel][s],s,{off:wOff,i:dSel})).join('');
  $('#wOver').innerHTML=`<div class="wrow"><span></span>${SLOTS.map(s=>`<b style="text-align:center">${s[1].slice(0,6)}</b>`).join('')}</div>`+w.map((d,i)=>`<div class="wrow"><b>${DAYN[i].slice(0,2)}</b>${SLOTS.map(([s])=>d[s]?`<button type="button" data-open="${wOff},${i},${s}" aria-label="${DAYN[i]}, ${slotName(s)}: ${esc(byId[d[s].id].t)}"><img src="${img(d[s].id)}" alt="" loading="lazy"></button>`:`<button type="button" data-swap="${wOff},${i},${s}" aria-label="${DAYN[i]}, ${slotName(s)} kiezen">+</button>`).join('')}</div>`).join('');
}
$('#wPrev').onclick=()=>{wOff--;renderWeek()};
$('#wNext').onclick=()=>{wOff++;renderWeek()};
$('#days').onclick=e=>{const b=e.target.closest('[data-day]');if(b){dSel=+b.dataset.day;renderWeek()}};

/* ideeën */
const CRAVE=[
 ['zoet','Iets zoets',r=>/kwark|skyr|yoghurt|banaan|chia|pannenkoek|granola|appel|cacao|bananenbrood|energie|smoothie/i.test(r.t)||r.id==='pap','Zin in zoet? Deze voelen als een traktatie, met veel eiwit.'],
 ['comfort','Comfortfood',r=>['klassiek','oven'].includes(r.th)||/lasagne|stoemp|stamppot|stoverij|macaroni|moussaka/i.test(r.t),'Warm en vullend, zoals thuis, maar lichter gemaakt.'],
 ['snel','Snel klaar',r=>r.min<=15,'Maximaal een kwartier. Voor de drukke avonden.'],
 ['eiwit','Extra eiwit',r=>r.eiw>=30||(r.m==='Snack'&&r.eiw>=20),'Houdt je lang verzadigd, handig als je honger hebt.'],
 ['veggie','Veggie',r=>r.tags.includes('veggie'),'Zonder vlees en toch vullend.'],
 ['vooruit','Kook één keer, eet twee keer',r=>r.tags.includes('vooruit'),'Maak meer en eet morgen restjes. Minder koken, makkelijker volhouden.'],
 ['wereld','Iets anders',r=>r.th==='wereld','Wereldkeuken voor als je je standaardmenu beu bent.'],
 ['nieuw','Nog niet geprobeerd',r=>!usedIds().has(r.id),'Recepten die nog niet in je planning stonden.'],
 ['fav','Mijn favorieten',r=>S.favs.includes(r.id),'Je hartjes. Tik op het hartje bij een recept om het te bewaren.']];
let crave='zoet';
const usedIds=()=>{const s=new Set();Object.values(S.weeks).forEach(w=>w.forEach(d=>d&&SLOTS.forEach(([k])=>d[k]&&s.add(d[k].id))));return s};
function renderIdeas(){
  $('#crave').innerHTML=CRAVE.map(([k,n])=>`<button class="chip" type="button" aria-pressed="${k===crave}" data-crave="${k}">${n}</button>`).join('');
  const c=CRAVE.find(x=>x[0]===crave),list=ER.filter(r=>c[2](r)&&!bad(r));
  $('#craveNote').textContent=c[3]+` ${list.length} ${list.length===1?'recept':'recepten'}.`;
  $('#ideaGrid').innerHTML=list.slice(0,24).map((r,i)=>`<button class="rc" type="button" style="--i:${i}" data-rec="${r.id}"><span class="ph"><img src="${img(r.id)}" alt="" loading="lazy"><span class="heart" aria-hidden="true">${ICON.heart(S.favs.includes(r.id))}</span></span><b>${esc(r.t)}</b><span class="small">${r.m==='Diner'?'Avondeten':r.m==='Snack'?'Tussendoor':r.m} · ${r.kcal} kcal<br>${mac(r.eiw,r.kh,r.vet)}</span></button>`).join('')||'<p class="small">Nog niets hier.</p>';
}
$('#crave').onclick=e=>{const b=e.target.closest('[data-crave]');if(b){crave=b.dataset.crave;renderIdeas()}};
const SWAPS=[['Mayonaise bij je frietjes','Yoghurt met mosterd en bieslook','Romig en pittig, met veel minder vet.'],['Frietjes uit de friteuse','Ovenfrietjes met een lepel olie','Krokant uit de oven, zonder frituurvet.'],['Rookworst in de stamppot','Kippenworst of kipgehaktballetjes','Dezelfde gezelligheid, minder verzadigd vet en zout.'],['Room in je saus','Halfvolle melk met maïzena','Bindt even mooi en is veel lichter.'],['Chocopasta op je boterham','Pindakaas van 100% pinda met banaan','Meer eiwit en geen toegevoegde suiker.'],['Wit brood','Volkoren of spelt','Meer vezels, dus langer een vol gevoel.'],['Frisdrank bij het eten','Bruiswater met citroen of munt','Het bruisgevoel, zonder suiker.']];
$('#swaps').innerHTML=SWAPS.map(([a,b,c])=>`<div class="sw"><span class="from">${a}</span><span class="to">${b}</span><span class="why">${c}</span></div>`).join('');

/* boodschappen */
const UNITS=['g','kg','ml','l','el','tl','blik','blikje','blikjes','handje','handjes','snuf','teentje','teentjes','krop','kropje','pak','pakje','zak','zakje','bakje','stukje','stuk','plakje','plakjes','sneetje','sneetjes','stronkjes','stronk','bos','bosje','takje','takjes'];
const SING={'appels':'appel','uien':'ui','wortels':'wortel','preien':'prei','tomaten':'tomaat','eieren':'ei','kipfilets':'kipfilet','zalmfilets':'zalmfilet','paprika’s':'paprika','paprikas':'paprika','limoenen':'limoen','citroenen':'citroen','courgettes':'courgette','aubergines':'aubergine','teentjes':'teentje','sneetjes':'sneetje','plakjes':'plakje','handjes':'handje','blikjes':'blik','blikje':'blik','koolvisfilets':'koolvisfilet','kabeljauwfilets':'kabeljauwfilet','kippenworstjes':'kippenworstje','avocado’s':'avocado','bananen':'banaan','peren':'peer','komkommers':'komkommer','radijsjes':'radijs'};
const sing=w=>SING[w]||w;
const PL={};Object.entries(SING).forEach(([p,o])=>{if(!PL[o]&&!/[’']/.test(p))PL[o]=p});PL.paprika='paprika’s';PL.avocado='avocado’s';
const shown=x=>{if(x.u||x.q<=1.01)return x.n;const w=x.n.split(' ');w[w.length-1]=PL[w[w.length-1]]||w[w.length-1];return w.join(' ')};
function splitIng(n){let t=n.replace(/\s*\([^)]*\)/g,'').trim().toLowerCase().replace(/^(rijpe|grote|kleine) /,'').replace('parmezaanse kaas','parmezaan'),u='';const w=t.split(' ');if(UNITS.includes(w[0])){u=sing(w.shift())}w[0]=sing(w[0]);if(w.length>1)w[w.length-1]=sing(w[w.length-1]);return{u,n:w.join(' ')}}
const GRP=[['Voorraadkast',/olie|azijn|saus|sojasaus|bouillon|poeder|kruiden|peper|zout|honing|siroop|mosterd|pasta\b|spaghetti|penne|macaroni|noedels|rijst|quinoa|couscous|bulgur|havermout|bloem|maïzena|linzen|kikkererwten|bonen|mais in|passata|tomatenblokjes|tomatenpuree|kokosmelk|pindakaas|noten|walnoten|amandelen|zaad|sesam|chia|rozijnen|cacao|tortilla|wrap|brood|bagel|pita|cracker|rijstwafel|orzo|fusilli|lasagne|bladen|hummus|pesto|kappertjes|olijven|currypasta|gyros|paneermeel|gist|pistolet|pitten|chocolade|koffie|vanille|oregano|hanout|miso|augurk|abrikozen/],
 ['Vlees, vis en vega',/kip|kalkoen|gehakt|rund|biefstuk|varken|worst|(?<!c)(?<!boter)ham|spek|zalm|tonijn|kabeljauw|koolvis|vis\b|garnalen|mossel|makreel|tofu|tempeh|seitan|rosbief|sardien|forel|schol|vegaburger/],
 ['Zuivel en eieren',/kwark|platte kaas|yoghurt|skyr|melk|kaas|feta|mozzarella|ricotta|parmezaan|^ei\b|eidooier|room|boter|cottage|zuivelspread|vloeibaar eiwit/],
 ['Groenten en fruit',/./]];
const grpOf=x=>{if(/bouillon|pindakaas|pesto|hummus|boterham/.test(x.n))return 'Voorraadkast';for(const g of [1,2])if(GRP[g][1].test(x.n))return GRP[g][0];if(['el','tl','snuf'].includes(x.u)||GRP[0][1].test(x.n))return 'Voorraadkast';return 'Groenten en fruit'};
function shopList(){
  const w=week(0),m=new Map();
  w.forEach(d=>d&&SLOTS.forEach(([s])=>{const c=d[s];if(!c)return;byId[c.id].ing.forEach(([q,n])=>{const p=splitIng(n),k=p.u+'|'+p.n,x=m.get(k)||{u:p.u,n:p.n,q:0};x.q+=q/(byId[c.id].serv||2)*S.persons*(c.f||1);m.set(k,x)})}));
  return [...m.values()]};
const MV={teentje:'teentjes',handje:'handjes',blik:'blikken',blikje:'blikjes',zak:'zakken',stukje:'stukjes',pak:'pakken',krop:'kroppen',snuf:'snufjes',stronkje:'stronkjes',sneetje:'sneetjes'};
const fmtQ=x=>{const q=x.q;if(['g','ml'].includes(x.u)){const r=q>=100?Math.round(q/10)*10:Math.max(5,Math.round(q/5)*5);return nl(r)+' '+x.u}
  if(['blik','pak','zak','bakje','krop','bos'].includes(x.u)){const r=Math.ceil(q-.1);return nl(r)+' '+(r>1?MV[x.u]||x.u:x.u)}
  const r=Math.max(.5,Math.ceil(q*2-.2)/2);return nl(r,1)+(x.u?' '+(r>1?MV[x.u]||x.u:x.u):'')};
function renderShop(){
  const m=wkMon(0);$('#lWeek').textContent=`Week ${isoWeek(m)}, voor de hele week`;
  $('#persons').innerHTML=[1,2,3,4,5,6].map(n=>`<button type="button" aria-pressed="${S.persons===n}" data-p="${n}">${n}</button>`).join('');
  const L=shopList(),g={};L.forEach(x=>(g[grpOf(x)]=g[grpOf(x)]||[]).push(x));
  const order=['Groenten en fruit','Vlees, vis en vega','Zuivel en eieren','Voorraadkast'];
  const gk=wkKey(0),got=S.got[gk]||{};
  $('#shop').innerHTML=order.filter(k=>g[k]).map(k=>`<div class="shopgrp"><h3>${k}</h3>${g[k].sort((a,b)=>a.n.localeCompare(b.n,'nl')).map(x=>{const id=x.u+'|'+x.n;return `<label class="item${got[id]?' got':''}"><input type="checkbox" data-got="${esc(id)}"${got[id]?' checked':''}><span class="q">${fmtQ(x)}</span><span class="n">${esc(shown(x))}</span></label>`}).join('')}</div>`).join('');
}
$('#persons').onclick=e=>{const b=e.target.closest('[data-p]');if(b){S.persons=+b.dataset.p;save();renderShop()}};
$('#shop').onchange=e=>{const i=e.target.closest('[data-got]');if(!i)return;const k=wkKey(0);(S.got[k]=S.got[k]||{})[i.dataset.got]=i.checked;if(!i.checked)delete S.got[k][i.dataset.got];save();i.closest('.item').classList.toggle('got',i.checked)};
$('#clearGot').onclick=()=>{delete S.got[wkKey(0)];save();renderShop()};
$('#copyBtn').onclick=async()=>{const t='Boodschappen Eetdeeën, week '+isoWeek(wkMon(0))+'\n'+shopList().map(x=>`- ${fmtQ(x)} ${shown(x)}`).join('\n');try{await navigator.clipboard.writeText(t);toast('Lijst gekopieerd. Plak hem in je notities of WhatsApp.')}catch(e){toast('Kopiëren lukt hier niet. Probeer het in je browser.')}};

/* --------- sheets --------- */
const dlg=$('#sheet');
function sheet(html){$('#shBody').innerHTML=html;if(!dlg.open)dlg.showModal();$('#shBody').scrollTop=0}
dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('[data-close]'))dlg.close()});
const head=(t)=>`<div class="grab" style="margin:0 -20px"><h2 id="shTitle">${t}</h2><button class="ico" type="button" data-close aria-label="Sluiten">${ICON.x}</button></div>`;
const parse=s=>{const[a,b,c]=s.split(',');return{off:+a,i:+b,s:c}};
const cell=ctx=>week(ctx.off)[ctx.i][ctx.s];

function openRecipe(id,ctx){
  const r=byId[id],c=ctx&&cell(ctx),f=c?c.f:1,fav=S.favs.includes(id);
  sheet(`<div class="rd"><div class="hero"><img src="${img(id)}" alt=""><button class="ico x" type="button" data-close aria-label="Sluiten">${ICON.x}</button></div>
  <h2 id="shTitle">${esc(r.t)}</h2>
  <div class="facts"><span>${r.m==='Diner'?'Avondeten':r.m==='Snack'?'Tussendoor':r.m}</span><span>${r.min} min</span><span id="rk">${nl(r.kcal*f)} kcal</span><span id="re">${nl(r.eiw*f)} g eiwit</span><span id="rc">${nl(r.kh*f)} g koolhydraten</span><span id="rv">${nl(r.vet*f)} g vet</span>${r.tags.includes('veggie')?'<span>veggie</span>':''}${r.tags.includes('vooruit')?'<span>kan vooraf</span>':''}</div>
  ${c?`<div class="por"><div><b style="font-weight:500">Jouw portie</b><div class="small">${ctx.s==='d'&&S.goal.on?'Afgestemd op je dagdoel':'1 = een gewone portie'}</div></div><div class="step"><button type="button" data-por="-1" aria-label="Kleinere portie">−</button><b id="pf">${nl(f,2)}</b><button type="button" data-por="1" aria-label="Grotere portie">+</button></div></div>`:''}
  <div class="por"><div><b style="font-weight:500">Ingrediënten</b><div class="small">Voor <span id="npt">${S.persons}</span> ${S.persons===1?'persoon':'personen'}</div></div><div class="step"><button type="button" data-np="-1" aria-label="Minder personen">−</button><b id="npv">${S.persons}</b><button type="button" data-np="1" aria-label="Meer personen">+</button></div></div><ul id="ingL">${ingHTML(r,S.persons)}</ul>
  <h3>Zo maak je het</h3><ol>${r.st.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
  <div class="tip"><b>Tip.</b> ${esc(r.tip)}</div>
  <div class="stick"><button class="btn" type="button" data-cook>Start met koken</button>${c?`<button class="btn ghost" type="button" data-swapnow>${ICON.swap}Wissel</button>`:`<button class="btn ghost" type="button" data-addto="${id}">In mijn week</button>`}<button class="btn ghost" type="button" data-fav="${id}" aria-pressed="${fav}" aria-label="Favoriet">${ICON.heart(fav)}</button></div></div>`);
  const sh=$('#shBody');
  sh.onclick=e=>{
    const p=e.target.closest('[data-por]');if(p&&c){c.f=clamp(q4(c.f+(+p.dataset.por)*.25),.5,2);save();$('#pf').textContent=nl(c.f,2);$('#rk').textContent=nl(r.kcal*c.f)+' kcal';$('#re').textContent=nl(r.eiw*c.f)+' g eiwit';$('#rc').textContent=nl(r.kh*c.f)+' g koolhydraten';$('#rv').textContent=nl(r.vet*c.f)+' g vet';renderAll()}
    const np=e.target.closest('[data-np]');if(np){S.persons=clamp(S.persons+(+np.dataset.np),1,8);save();$('#npv').textContent=S.persons;$('#npt').textContent=S.persons;$('#npt').nextSibling.textContent=S.persons===1?' persoon':' personen';$('#ingL').innerHTML=ingHTML(r,S.persons);return}
    if(e.target.closest('[data-cook]')){openCook(id,ctx,0);return}
    if(e.target.closest('[data-swapnow]'))openSwap(ctx);
    const a=e.target.closest('[data-addto]');if(a)openAddTo(a.dataset.addto);
    const fv=e.target.closest('[data-fav]');if(fv){const on=!S.favs.includes(id);S.favs=on?[...S.favs,id]:S.favs.filter(x=>x!==id);save();fv.setAttribute('aria-pressed',on);fv.innerHTML=ICON.heart(on);toast(on?'Bewaard bij je favorieten.':'Uit je favorieten gehaald.');if(tab==='ideeen')renderIdeas()}
  }}

let swF='alles';
function openSwap(ctx){
  const w=week(ctx.off),c=w[ctx.i][ctx.s],cur=c&&byId[c.id],m=SLOTS.find(x=>x[0]===ctx.s)[2];
  const day=w[ctx.i],tot=dayTot(day),T=S.goal.kcal;
  const F=[['alles','Alles'],['dichtbij','Past in je dag'],['snel','Snel'],['veggie','Veggie'],['eiwit','Extra eiwit'],['fav','Favorieten']];
  const draw=(qs='')=>{
    let L=pool(m).filter(r=>!cur||r.id!==cur.id);
    const base=cur?tot.k-cur.kcal*c.f:tot.k;
    const fitF=r=>ctx.s==='d'&&S.goal.on?clamp(q4((T-base)/r.kcal),.75,1.5):1;
    const after=r=>base+r.kcal*fitF(r);
    if(swF==='snel')L=L.filter(r=>r.min<=15);if(swF==='veggie')L=L.filter(r=>r.tags.includes('veggie'));if(swF==='eiwit')L=L.filter(r=>r.eiw>=(m==='Snack'?18:28));if(swF==='fav')L=L.filter(r=>S.favs.includes(r.id));
    if(qs)L=L.filter(r=>(r.t+' '+r.ing.map(i=>i[1]).join(' ')).toLowerCase().includes(qs.toLowerCase()));
    L.sort((a,b)=>S.goal.on?Math.abs(after(a)-T)-Math.abs(after(b)-T):(cur?Math.abs(a.kcal-cur.kcal)-Math.abs(b.kcal-cur.kcal):0));
    if(swF==='dichtbij'&&S.goal.on)L=L.filter(r=>Math.abs(after(r)-T)<=120);
    $('#swList').innerHTML=L.map(r=>{const d=Math.round(after(r)-(S.goal.on?T:tot.k)),fit=S.goal.on&&Math.abs(d)<=120;return `<button class="opt" type="button" data-pick="${r.id}"><img src="${img(r.id)}" alt="" loading="lazy"><span><b>${esc(r.t)}</b><span class="small">${r.min} min · ${r.kcal} kcal · ${mac(r.eiw,r.kh,r.vet)}${ctx.s==='d'&&S.goal.on&&fitF(r)!==1?` · ${nl(fitF(r),2)} portie`:''}</span></span><span class="d${fit?' fit':''}">${S.goal.on?(fit?'past':(d>0?'+':'')+nl(d)+' kcal'):(d>0?'+':'')+nl(r.kcal-(cur?cur.kcal:0))}</span></button>`}).join('')||'<p class="small">Geen recepten met deze keuze. Probeer een ander filter.</p>';
  };
  sheet(head(`${slotName(ctx.s)}, ${DAYN[ctx.i].toLowerCase()}`)+`<p class="small" style="margin:0 0 10px">${cur?`Nu: ${esc(cur.t)}. `:''}${S.goal.on?'Bovenaan staat wat je dag het best rond je doel houdt.':'Kies een ander recept.'}</p>
  <input class="search" type="search" id="swQ" placeholder="Zoek op gerecht of wat je in huis hebt" aria-label="Zoeken">
  <div class="crave" style="padding-top:0" id="swF">${F.filter(f=>f[0]!=='dichtbij'||S.goal.on).map(([k,n])=>`<button class="chip" type="button" data-f="${k}" aria-pressed="${k===swF}">${n}</button>`).join('')}</div>
  <div id="swList"></div>`);
  draw();
  $('#swQ').oninput=e=>draw(e.target.value);
  $('#swF').onclick=e=>{const b=e.target.closest('[data-f]');if(!b)return;swF=b.dataset.f;$('#swF').querySelectorAll('.chip').forEach(x=>x.setAttribute('aria-pressed',x===b));draw($('#swQ').value)};
  $('#shBody').onclick=e=>{const p=e.target.closest('[data-pick]');if(!p)return;const before=snap();
    w[ctx.i][ctx.s]={id:p.dataset.pick,f:1};fitDinner(w[ctx.i]);save();dlg.close();renderAll();toast(`${byId[p.dataset.pick].t} staat erin.`,restore(before))}}

function openAddTo(id){
  const r=byId[id],s=slotOf(r.m);
  sheet(head('Zet in mijn week')+`<p class="small" style="margin:0 0 6px">${esc(r.t)} komt bij ${slotName(s).toLowerCase()}. Welke dag?</p>
  <div class="seg" style="margin:6px 0 10px" id="addW"><button type="button" aria-pressed="true" data-w="0">Deze week</button><button type="button" aria-pressed="false" data-w="1">Volgende week</button></div>
  <div class="choice" id="addD"></div>`);
  let off=0;
  const draw=()=>{const w=week(off);$('#addD').innerHTML=DAYN.map((n,i)=>{const c=w[i][s];return `<button type="button" data-i="${i}"${off===0&&i<tIdx?' disabled style="opacity:.45"':''}><b>${n}</b><span>${c?'Vervangt: '+esc(byId[c.id].t):'Nog leeg'}</span></button>`}).join('')};draw();
  $('#addW').onclick=e=>{const b=e.target.closest('[data-w]');if(!b)return;off=+b.dataset.w;$('#addW').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()};
  $('#shBody').onclick=e=>{const b=e.target.closest('#addD [data-i]');if(!b||b.disabled)return;const before=snap(),w=week(off),i=+b.dataset.i;
    w[i][s]={id,f:1};fitDinner(w[i]);save();dlg.close();renderAll();toast(`Staat op ${DAYN[i].toLowerCase()}${off?' volgende week':''}.`,restore(before))}}

function openRepeat(){
  const nxt=wOff+1;
  sheet(head('Plan '+(nxt===1?'volgende week':'week '+isoWeek(wkMon(nxt))))+`<p class="small" style="margin:0 0 6px">Kies hoe je verder wil. Je kan daarna altijd nog losse recepten wisselen.</p>
  <div class="choice" id="rep">
   <button type="button" data-r="same"><b>Herhaal deze week</b><span>Precies hetzelfde menu. Handig als het goed werkte: dezelfde boodschappen, geen nadenken.</span></button>
   <button type="button" data-r="mix"><b>Zelfde ritme, nieuw avondeten</b><span>Ontbijt, lunch en tussendoor blijven. Elke avond iets nieuws, zodat het niet saai wordt.</span></button>
   <button type="button" data-r="new"><b>Helemaal nieuwe week</b><span>Een vers voorstel dat past bij je dagdoel.</span></button>
  </div><p class="note">${S.weeks[wkKey(nxt)]?'Let op: je planning voor die week wordt vervangen. Je kan het ongedaan maken.':''}</p>`);
  $('#shBody').onclick=e=>{const b=e.target.closest('[data-r]');if(!b)return;const before=snap(),src=week(wOff),k=wkKey(nxt);
    if(b.dataset.r==='same')S.weeks[k]=JSON.parse(JSON.stringify(src));
    else if(b.dataset.r==='mix'){const w=JSON.parse(JSON.stringify(src)).map(d=>({o:d.o,l:d.l,s:d.s}));S.weeks[k]=w;const avoid=new Set(src.map(d=>d.d&&d.d.id));const used=new Set();w.forEach(d=>{const c=shuffle(pool('Diner')).find(r=>!avoid.has(r.id)&&!used.has(r.id));used.add(c.id);d.d={id:c.id,f:1};fitDinner(d)})}
    else{delete S.weeks[k];planWeek(nxt,false)}
    save();wOff=nxt;dSel=0;dlg.close();renderAll();toast(b.dataset.r==='same'?'Volgende week is een kopie van deze week.':b.dataset.r==='mix'?'Zelfde ritme, zeven nieuwe avondmalen.':'Nieuwe week klaar.',restore(before))}}
$('#repeatBtn').onclick=openRepeat;
$('#fillBtn').onclick=()=>{
  sheet(head('Nieuwe ideeën')+`<div class="choice" id="fl">
   <button type="button" data-fl="day"><b>Alleen ${DAYN[dSel].toLowerCase()}</b><span>Een nieuw voorstel voor deze ene dag.</span></button>
   <button type="button" data-fl="dinners"><b>Alle avondmalen van deze week</b><span>Ontbijt, lunch en tussendoor blijven staan.</span></button>
   <button type="button" data-fl="week"><b>De hele week opnieuw</b><span>Alles vers, afgestemd op je dagdoel.</span></button></div>`);
  $('#shBody').onclick=e=>{const b=e.target.closest('[data-fl]');if(!b)return;const before=snap(),w=week(wOff),avoid=new Set((S.weeks[wkKey(wOff-1)]||[]).map(d=>d&&d.d&&d.d.id));
    if(b.dataset.fl==='day'){const keep=w[dSel].d;w[dSel]={};planDay(w,dSel,false,new Set([...avoid,keep&&keep.id]))}
    else if(b.dataset.fl==='dinners'){const old=new Set(w.map(d=>d.d&&d.d.id));const used=new Set();w.forEach(d=>{const c=shuffle(pool('Diner')).find(r=>!old.has(r.id)&&!used.has(r.id)&&!avoid.has(r.id))||rnd(pool('Diner'));used.add(c.id);d.d={id:c.id,f:1};fitDinner(d)})}
    else planWeek(wOff,false);
    save();dlg.close();renderAll();toast('Nieuwe ideeën staan klaar.',restore(before))}};

function openGoal(){
  const G=S.goal;
  sheet(head('Mijn doel')+`<div class="sw2"><div><b style="font-weight:500">Werk met een dagdoel</b><div class="small">De app stemt je porties en voorstellen erop af.</div></div><input class="tog" type="checkbox" id="gOn"${G.on?' checked':''} aria-label="Dagdoel aan"></div>
  <div id="gF"${G.on?'':' hidden'}>
  <div class="field"><label>Mijn doel</label><div class="seg wide" id="gT">${GOALS.map((g,i)=>`<button type="button" data-t="${i}" aria-pressed="${i===G.type}">${g.k}</button>`).join('')}</div><span class="small" id="gTd">${G.opts?GOALS[G.type].d:'Bereken je doel om tussen afname, balans en opbouw te wisselen.'}</span></div>
  <div class="three"><div class="field"><label for="gE">Eiwit (g)</label><input type="number" id="gE" min="40" max="300" step="5" value="${G.eiw}" inputmode="numeric"></div>
  <div class="field"><label for="gC">Koolhydraten (g)</label><input type="number" id="gC" min="50" max="600" step="5" value="${G.kh}" inputmode="numeric"></div>
  <div class="field"><label for="gV">Vet (g)</label><input type="number" id="gV" min="20" max="200" step="5" value="${G.vet}" inputmode="numeric"></div></div>
  <div id="gEq">${eqHTML(G.eiw,G.kh,G.vet)}</div>
  </div><button class="setgoal" type="button" id="gCalc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 16a8 8 0 0 1 16 0"/><path d="M12 16l3.5-5"/><circle cx="12" cy="16" r="1.3" fill="currentColor"/></svg><span><b>${G.opts?'Opnieuw berekenen':'Bereken mijn doel'}</b><span>Je eigen schema in vijf korte stappen</span></span></button>
  <div class="stick"><button class="btn" type="button" id="gSave">Bewaar en pas mijn weken aan</button></div>
  <p class="note">Eetdeeën geeft receptideeën, geen medisch of persoonlijk voedingsadvies. Ben je zwanger, geef je borstvoeding, ben je jonger dan 18 of heb je (gehad) een eetstoornis, overleg dan met je huisarts of een diëtist.</p>
  <p class="note"><button class="link" type="button" id="gWipe">Wis alles op dit toestel</button></p>`);
  let type=G.type;
  const vals=()=>[clamp(Math.round(+$('#gE').value||0),40,300),clamp(Math.round(+$('#gC').value||0),50,600),clamp(Math.round(+$('#gV').value||0),20,200)];
  const upd=()=>{const[e,c,v]=vals();$('#gEq').innerHTML=eqHTML(e,c,v)};
  ['#gE','#gC','#gV'].forEach(x=>$(x).oninput=upd);
  $('#gT').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;type=+b.dataset.t;$('#gT').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));$('#gTd').textContent=GOALS[type].d;
    if(G.opts){const o=G.opts[type];$('#gE').value=o.eiw;$('#gC').value=o.kh;$('#gV').value=o.vet;upd()}};
  $('#gOn').onchange=e=>$('#gF').hidden=!e.target.checked;
  $('#gCalc').onclick=openCalc;
  $('#gSave').onclick=()=>{const[e,c,v]=vals();G.on=$('#gOn').checked;G.set=true;G.type=type;G.eiw=e;G.kh=c;G.vet=v;G.kcal=kcalOf(e,c,v);
    [0,1].forEach(o=>{const w=S.weeks[wkKey(o)];if(w)w.forEach(d=>G.on?fitDinner(d):d.d&&(d.d.f=1))});save();mailSync();dlg.close();renderAll();toast(G.on?`Dagdoel bewaard: ${nl(G.kcal)} kcal.`:'Je werkt nu zonder dagdoel.')};
  $('#gWipe').onclick=()=>{if(confirm('Je planning, vinkjes en favorieten op dit toestel worden gewist. Doorgaan?')){localStorage.removeItem(KEY);S=def();dlg.close();renderAll();toast('Alles gewist.')}}}
$('#goalBtn').onclick=openGoal;
/* ---------- Je eigen schema (Katch-McArdle) ---------- */
const FIGS=[17,22,27,32,37,43],FIGL=['15–19%','20–24%','25–29%','30–34%','35–39%','40%+'];
const ACT=[{k:'Weinig',d:'Zittend werk, weinig beweging',f:1.2},{k:'Licht',d:'Veel wandelen of 1 à 2 keer sporten',f:1.375},{k:'Gemiddeld',d:'3 à 4 keer per week sporten',f:1.55},{k:'Veel',d:'5 keer of meer sporten, of fysiek werk',f:1.725}];
const GOALS=[{k:'Afname',d:'Rustig afbouwen: ongeveer 15% minder dan je verbruik, met extra eiwit om je spieren te sparen',adj:-.15,prot:2.2},{k:'Balans',d:'Evenveel als je verbruik: je gewicht stabiel houden',adj:0,prot:1.8},{k:'Opbouw',d:'Ongeveer 10% meer dan je verbruik, voor spieropbouw',adj:.10,prot:2.0}];
const FLOOR=1200;
function compute(kg,bf,act,goal){
  /* 1. energieverbruik (Katch-McArdle) 2. richtwaarde voor je doel 3. macro's 4. kcal = som van de macro's */
  const lbm=kg*(1-bf/100),bmr=370+21.6*lbm,tdee=bmr*ACT[act].f,r5=x=>Math.round(x/5)*5;
  let target=tdee*(1+GOALS[goal].adj);const floored=target<FLOOR;if(floored)target=FLOOR;
  const p=r5(GOALS[goal].prot*lbm),f=r5(Math.max(.3*target/9,.7*kg)),c=Math.max(50,r5((target-p*4-f*9)/4));
  return{lbm,bmr,tdee,target,p,c,f,kcal:kcalOf(p,c,f),floored}}
function figSVG(L){const s=15+1.6*L,wa=8.5+4.4*L,h=14+4.6*L,legW=h-2.5,arm=5.5+1.3*L,ax=s+3+1.8*L;
  return `<svg viewBox="0 0 100 136" aria-hidden="true"><line class="a" x1="${50-s+2}" y1="42" x2="${50-ax}" y2="84" stroke-width="${arm}" stroke-linecap="round"/><line class="a" x1="${50+s-2}" y1="42" x2="${50+ax}" y2="84" stroke-width="${arm}" stroke-linecap="round"/><rect class="b" x="${50-legW-1}" y="84" width="${legW}" height="46" rx="${Math.min(legW/2,9)}"/><rect class="b" x="51" y="84" width="${legW}" height="46" rx="${Math.min(legW/2,9)}"/><path class="b" d="M${50-s} 40 Q50 33 ${50+s} 40 Q${50+wa+2} 52 ${50+wa} 62 Q${50+h+3} 74 ${50+h} 92 L${50-h} 92 Q${50-h-3} 74 ${50-wa} 62 Q${50-wa-2} 52 ${50-s} 40Z"/><circle class="b" cx="50" cy="19" r="13"/><circle class="e" cx="45.5" cy="17.5" r="1.6"/><circle class="e" cx="54.5" cy="17.5" r="1.6"/><path class="s" d="M45 23 Q50 27 55 23" stroke-width="1.6" stroke-linecap="round"/></svg>`}
const GMIN=12,GMAX=50,ang=bf=>-90+(clamp(bf,GMIN,GMAX)-GMIN)/(GMAX-GMIN)*180;
const ticks=()=>[15,20,25,30,35,40,45].map(v=>{const a=(ang(v)-90)*Math.PI/180,c=n=>(160+n).toFixed(1);return `<line x1="${c(112*Math.cos(a))}" y1="${c(112*Math.sin(a))}" x2="${c(100*Math.cos(a))}" y2="${c(100*Math.sin(a))}" stroke="var(--mute)" stroke-width="1.5"/><text class="lbl" x="${c(86*Math.cos(a))}" y="${(160+86*Math.sin(a)+4).toFixed(1)}" text-anchor="middle">${v}</text>`}).join('');

/* gewicht en vet% worden niet bewaard: alleen het dagdoel */
const cs={kg:'',age:'',bf:27,fig:2,act:1,goal:0,step:0};
const eqHTML=(e,c,v)=>`<div class="eq" aria-label="Berekening van je kcal"><span>${e} g eiwit × 4</span><b>${nl(e*4)}</b><span>${c} g koolhydraten × 4</span><b>${nl(c*4)}</b><span>${v} g vet × 9</span><b>${nl(v*9)}</b><span class="tot">Samen per dag</span><b class="tot">${nl(kcalOf(e,c,v))} kcal</b></div>`;
function openCalc(){cs.step=0;drawCalc()}
function drawCalc(){
  const n=cs.step,okA=+cs.kg>=35&&+cs.kg<=200&&+cs.age>=18&&+cs.age<=99;
  const bar=`<div class="steps" aria-hidden="true">${[0,1,2,3,4].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</div>`;
  let body='';
  if(n===0)body=`<h3>Over jou</h3><p class="lead">Je gewicht en vetpercentage gebruiken we alleen voor deze berekening. We bewaren ze niet, alleen je dagdoel.</p>
    <div class="two"><div class="field"><label for="cKg">Gewicht (kg)</label><input type="number" id="cKg" min="35" max="200" step="0.1" inputmode="decimal" value="${cs.kg}"></div>
    <div class="field"><label for="cAge">Leeftijd</label><input type="number" id="cAge" min="18" max="99" inputmode="numeric" value="${cs.age}"></div></div>
    <p class="small" id="cHint">${+cs.age&&+cs.age<18?'Deze berekening is voor volwassenen vanaf 18 jaar.':''}</p>`;
  if(n===1)body=`<h3>Welk figuurtje lijkt het meest op jou?</h3><p class="lead">Een schatting is genoeg. De meter toont je geschatte vetpercentage.</p>
    <svg class="gauge" viewBox="0 0 320 200" role="img" aria-label="Graadmeter vetpercentage"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#8a9a7b"/><stop offset=".5" stop-color="#d9b48f"/><stop offset="1" stop-color="#b45a6c"/></linearGradient></defs>
    <path d="M30 160 A130 130 0 0 1 290 160" fill="none" stroke="url(#gg)" stroke-width="22" stroke-linecap="round"/>${ticks()}
    <g id="needle" style="transform:rotate(${ang(cs.bf)}deg)"><path d="M160 160 L160 52" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><circle cx="160" cy="160" r="11" fill="var(--ink)"/></g>
    <text class="val" x="160" y="196" text-anchor="middle" id="gval">±${cs.bf}%</text></svg>
    <div class="figs" id="figs" role="group" aria-label="Kies een figuur">${FIGS.map((v,i)=>`<button class="fig" type="button" data-fig="${i}" aria-pressed="${i===cs.fig}" aria-label="Figuur ${i+1}, ongeveer ${FIGL[i]}">${figSVG(i)}<span>${FIGL[i]}</span></button>`).join('')}</div>
    <details><summary>Ik ken mijn vetpercentage al (bv. van een slimme weegschaal)</summary><div class="fine"><input id="cBf" type="range" min="12" max="50" step="1" value="${cs.bf}" aria-label="Vetpercentage"><output id="cBfo">${cs.bf}%</output></div></details>`;
  if(n===2)body=`<h3>Hoe actief ben je?</h3><p class="lead">Denk aan een gewone week.</p><div class="choice" id="cCh">${ACT.map((o,i)=>`<button type="button" data-c="${i}" aria-pressed="${i===cs.act}"><b>${o.k}</b><span>${o.d}</span></button>`).join('')}</div>`;
  if(n===3)body=`<h3>Wat is je doel?</h3><p class="lead">Je kan later altijd wisselen, zonder opnieuw te rekenen.</p><div class="choice" id="cCh">${GOALS.map((o,i)=>`<button type="button" data-c="${i}" aria-pressed="${i===cs.goal}"><b>${o.k}</b><span>${o.d}</span></button>`).join('')}</div>`;
  if(n===4){const r=compute(+cs.kg,cs.bf,cs.act,cs.goal),rk=x=>Math.round(x/10)*10,pk=r.p*4,ck=r.c*4,fk=r.f*9;
    cs.res={type:cs.goal,eiw:r.p,kh:r.c,vet:r.f,kcal:r.kcal,opts:GOALS.map((g,i)=>{const x=compute(+cs.kg,cs.bf,cs.act,i);return{eiw:x.p,kh:x.c,vet:x.f}})};
    body=`<h3>Jouw dagdoel: ${GOALS[cs.goal].k.toLowerCase()}</h3><p class="lead">${nl(+cs.kg,1)} kg · ongeveer ${cs.bf}% vet · ${ACT[cs.act].k.toLowerCase()} actief</p>
    <div class="tiles3 lg"><div><b style="color:var(--cE)">${r.p} g</b><span>eiwit</span></div><div><b style="color:var(--cK)">${r.c} g</b><span>koolhydraten</span></div><div><b style="color:var(--cV)">${r.f} g</b><span>vet</span></div></div>
    ${eqHTML(r.p,r.c,r.f)}
    <div class="mbar" aria-hidden="true"><div style="flex-grow:${pk};background:var(--cE)"></div><div style="flex-grow:${ck};background:var(--cK)"></div><div style="flex-grow:${fk};background:var(--cV)"></div></div>
    <div class="mleg"><span><i style="background:var(--cE)"></i>Eiwit ${Math.round(pk/r.kcal*100)}%</span><span><i style="background:var(--cK)"></i>Koolhydraten ${Math.round(ck/r.kcal*100)}%</span><span><i style="background:var(--cV)"></i>Vet ${Math.round(fk/r.kcal*100)}%</span></div>
    ${r.floored?`<div class="warn">Je richtwaarde is opgetrokken naar ${FLOOR} kcal: lager raden we zonder begeleiding niet aan. Liever wat meer bewegen dan nog minder eten.</div>`:''}
    <details><summary>Hoe rekenen we dit uit?</summary><ol class="small how">
      <li>Je vetvrije massa is ${nl(r.lbm,1)} kg. Je rustverbruik volgens Katch-McArdle (370 + 21,6 × vetvrije massa) is ${nl(rk(r.bmr))} kcal. Met je activiteit verbruik je ongeveer ${nl(rk(r.tdee))} kcal per dag.</li>
      <li>${GOALS[cs.goal].adj<0?'Voor afname mikken we 15% lager':GOALS[cs.goal].adj>0?'Voor opbouw mikken we 10% hoger':'Voor balans mikken we op je verbruik'}: ${nl(rk(r.target))} kcal.</li>
      <li>Eiwit: ${GOALS[cs.goal].prot.toString().replace('.',',')} g per kg vetvrije massa. Vet: 30% van je energie, minstens 0,7 g per kg. Koolhydraten vullen de rest aan.</li>
      <li>Je dagdoel in kcal is de som van die drie: eiwit en koolhydraten geven 4 kcal per gram, vet 9 kcal per gram.</li></ol>
      <p class="small">Het blijft een schatting: je echte verbruik kan een paar honderd kcal anders zijn.</p></details>
    <p class="note">Geen medisch advies. Ben je zwanger, geef je borstvoeding of heb je (gehad) een eetstoornis, overleg dan eerst met je huisarts of een diëtist.</p>`}
  const nextOk=n===0?okA:true;
  sheet(head('Je eigen schema')+`<div class="cs">${bar}${body}</div><div class="stick">${n>0?`<button class="btn ghost" type="button" id="cBack">Terug</button>`:''}${n<4?`<button class="btn" type="button" id="cNext"${nextOk?'':' disabled style="opacity:.45"'}>Volgende</button>`:`<button class="btn" type="button" id="cUse">Gebruik als dagdoel</button>`}</div>`);
  const sh=$('#shBody');
  sh.onclick=e=>{
    if(e.target.closest('#cBack')){cs.step--;drawCalc();return}
    const nx=e.target.closest('#cNext');if(nx&&!nx.disabled){cs.step++;drawCalc();return}
    if(e.target.closest('#cUse')){useGoal();return}
    const f=e.target.closest('[data-fig]');if(f){cs.fig=+f.dataset.fig;cs.bf=FIGS[cs.fig];syncFig();return}
    const c=e.target.closest('[data-c]');if(c){cs[n===2?'act':'goal']=+c.dataset.c;$('#cCh').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===c))}};
  if(n===0){const upd=()=>{cs.kg=$('#cKg').value;cs.age=$('#cAge').value;const ok=+cs.kg>=35&&+cs.kg<=200&&+cs.age>=18&&+cs.age<=99,b=$('#cNext');b.disabled=!ok;b.style.opacity=ok?'':'.45';
      $('#cHint').textContent=cs.age&&+cs.age<18?'Deze berekening is voor volwassenen vanaf 18 jaar.':cs.kg&&(+cs.kg<35||+cs.kg>200)?'Vul een gewicht tussen 35 en 200 kg in.':''};
    $('#cKg').oninput=upd;$('#cAge').oninput=upd;if(!cs.kg)setTimeout(()=>$('#cKg').focus(),350)}
  if(n===1)$('#cBf').oninput=e=>{cs.bf=+e.target.value;let b=0;FIGS.forEach((v,i)=>{if(Math.abs(v-cs.bf)<Math.abs(FIGS[b]-cs.bf))b=i});cs.fig=b;syncFig()};
}
function syncFig(){$('#needle').style.transform=`rotate(${ang(cs.bf)}deg)`;$('#gval').textContent=`±${cs.bf}%`;$('#cBf').value=cs.bf;$('#cBfo').textContent=cs.bf+'%';$('#figs').querySelectorAll('.fig').forEach((x,i)=>x.setAttribute('aria-pressed',i===cs.fig))}
function useGoal(){
  const before=JSON.stringify({g:S.goal,w:S.weeks});
  S.goal={on:true,set:true,type:cs.res.type,eiw:cs.res.eiw,kh:cs.res.kh,vet:cs.res.vet,kcal:cs.res.kcal,opts:cs.res.opts};
  [0,1].forEach(o=>{const w=S.weeks[wkKey(o)];if(!w)return;w.forEach((d,i)=>{fitDinner(d);if(Math.abs(dayTot(d).k-S.goal.kcal)>150&&!(o===0&&i<tIdx)){const keep=d.d;w[i]={d:keep};planDay(w,i,true,new Set())}})});
  save();mailSync();cs.kg='';cs.age='';dlg.close();renderAll();
  toast(`Je dagdoel staat erin. Je weken zijn aangepast.`,()=>{const b=JSON.parse(before);S.goal=b.g;S.weeks=b.w;save()})}


/* klikken op kaarten */
document.addEventListener('click',e=>{
  if(dlg.contains(e.target))return;
  const o=e.target.closest('[data-open]');if(o){const c=parse(o.dataset.open),x=cell(c);if(x)openRecipe(x.id,c);return}
  const s=e.target.closest('[data-swap]');if(s){swF='alles';openSwap(parse(s.dataset.swap));return}
  if(e.target.closest('[data-calc]')){openCalc();return}
  const r=e.target.closest('[data-rec]');if(r){openRecipe(r.dataset.rec);return}
  const d=e.target.closest('[data-done]');if(d){const[date,slot]=d.dataset.done.split(',');const m=S.done[date]=S.done[date]||{};m[slot]=!m[slot];if(!m[slot])delete m[slot];save();renderToday();
    const ea=eaten(date,week(0)[tIdx]);if(m[slot]&&ea.n===4)toast('Alle vier gegeten. Mooie dag!');}
});


/* --------- ingrediënten voor het gekozen aantal personen --------- */
function scaleQ(q){if(q>=100)return Math.round(q/10)*10;if(q>=20)return Math.round(q/5)*5;if(q>=3)return Math.round(q);return Math.round(q*4)/4}
function ingHTML(r,p){const k=p/(r.serv||2);return r.ing.map(([q,n])=>{const v=scaleQ(q*k);const t=v===.5?'½':v===.25?'¼':v===.75?'¾':nl(v,2);return `<li>${t} ${esc(n)}</li>`}).join('')}

/* --------- kookmodus: stap voor stap, scherm blijft aan --------- */
let wake=null,tmr=null,tLeft=0;
const keepOn=async on=>{try{if(on&&!wake&&navigator.wakeLock){wake=await navigator.wakeLock.request('screen')}if(!on&&wake){await wake.release();wake=null}}catch(e){}};
const beep=()=>{try{const a=new (window.AudioContext||window.webkitAudioContext)();[0,.35,.7].forEach(t=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=880;o.connect(g);g.connect(a.destination);g.gain.setValueAtTime(.18,a.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+t+.3);o.start(a.currentTime+t);o.stop(a.currentTime+t+.3)})}catch(e){}if(navigator.vibrate)navigator.vibrate([300,150,300])};
const mmss=x=>`${Math.floor(x/60)}:${String(x%60).padStart(2,'0')}`;
function openCook(id,ctx,i){
  const r=byId[id],n=r.st.length;i=clamp(i,0,n-1);keepOn(true);
  const st=r.st[i],m=st.match(/(\d+)\s*(?:à|tot|-)?\s*(\d+)?\s*minuten?/i),mins=m?+(m[2]||m[1]):0;
  sheet(head(esc(r.t))+`<div class="ckm"><div class="bar2"><i style="width:${(i+1)/n*100}%"></i></div>
  <span class="n">Stap ${i+1} van ${n}</span><p class="st">${esc(st)}</p>
  ${mins?`<div class="tm" id="tm"><button type="button" id="tGo">Timer ${mins} min</button><b id="tLeft">${tLeft>0?mmss(tLeft):''}</b></div>`:''}
  ${i===0?`<div class="ingm"><b style="font-weight:500;color:var(--ink)">Je hebt nodig, voor ${S.persons} ${S.persons===1?'persoon':'personen'}:</b><ul style="margin:6px 0 0;padding-left:18px">${ingHTML(r,S.persons)}</ul></div>`:''}
  <p class="small">Je scherm blijft aan zolang de kookmodus open is.</p>
  <div class="stick">${i>0?`<button class="btn ghost" type="button" data-ck="${i-1}">Vorige</button>`:`<button class="btn ghost" type="button" data-ckback>Recept</button>`}${i<n-1?`<button class="btn" type="button" data-ck="${i+1}">Volgende stap</button>`:`<button class="btn" type="button" data-ckdone>Klaar, smakelijk!</button>`}</div></div>`);
  $('#shBody').onclick=e=>{
    const g=e.target.closest('[data-ck]');if(g){openCook(id,ctx,+g.dataset.ck);return}
    if(e.target.closest('[data-ckback]')){openRecipe(id,ctx);return}
    if(e.target.closest('#tGo')){clearInterval(tmr);tLeft=mins*60;const tick=()=>{const el=$('#tLeft');if(el)el.textContent=mmss(tLeft);if(tLeft<=0){clearInterval(tmr);beep();toast('De timer is klaar.');return}tLeft--};tick();tmr=setInterval(tick,1000);return}
    if(e.target.closest('[data-ckdone]')){dlg.close();if(ctx&&ctx.off===0&&ctx.i===tIdx){const d=ymd(TODAY);(S.done[d]=S.done[d]||{})[ctx.s]=1;save()}toast('Smakelijk! Afgevinkt in je dag.');renderAll()}
  }}
dlg.addEventListener('close',()=>{keepOn(false)});

/* --------- herinneringen: in de app en in je agenda --------- */
const DAYS3=[[4,'Vrijdag'],[5,'Zaterdag'],[6,'Zondag'],[0,'Maandag']];
let DL=null;if(window.claude&&window.claude.use)window.claude.use('downloads').then(d=>{DL=d}).catch(()=>{});
function saveFile(name,text){const b=new Blob([text],{type:'text/calendar'});if(DL){DL.save({filename:name,data:b}).then(()=>toast('Open het bestand om het in je agenda te zetten.')).catch(()=>toast('Opslaan lukte niet.'));return}const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
const icsT=d=>`${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}${String(d.getMinutes()).padStart(2,'0')}00`;
function ics(title,desc,start,rule){const now=new Date(),z=now.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Eetdeeen//Herinnering//NL','BEGIN:VEVENT','UID:'+now.getTime()+'-'+Math.random().toString(36).slice(2)+'@eetdeeen','DTSTAMP:'+z,'DTSTART:'+icsT(start),'DURATION:PT15M','RRULE:'+rule,'SUMMARY:'+title,'DESCRIPTION:'+desc,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+title,'TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n')}
const nextDay=(dow,h,m)=>{const d=new Date();d.setHours(h,m,0,0);const js=(dow+1)%7;let add=(js-d.getDay()+7)%7;if(add===0&&d<new Date())add=7;d.setDate(d.getDate()+add);return d};
const BYDAY=['MO','TU','WE','TH','FR','SA','SU'];
function calPlan(){saveFile('eetdeeen-plan-je-week.ics',ics('Plan je week in Eetdeeën','Je weekmenu voor volgende week staat klaar. Kijk het na en wissel wat je niet ziet zitten.',nextDay(S.planDay,19,0),'FREQ=WEEKLY;BYDAY='+BYDAY[S.planDay]))}
function calDinner(){const d=new Date();d.setHours(16,30,0,0);if(d<new Date())d.setDate(d.getDate()+1);saveFile('eetdeeen-wat-eet-je-vanavond.ics',ics('Wat eet je vanavond?','Open Eetdeeën: je avondeten staat al gepland.',d,'FREQ=DAILY'))}
const calHTML=()=>`<div class="cal"><button type="button" id="calP"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg><span><b style="font-weight:500">Elke ${DAYN[S.planDay].toLowerCase()} om 19 uur</b><small>"Plan je week": een herinnering in je agenda</small></span></button><button type="button" id="calD"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg><span><b style="font-weight:500">Elke dag om 16.30 uur</b><small>"Wat eet je vanavond?" in je agenda</small></span></button></div><p class="small">Je agenda stuurt de melding, ook als de app dicht is. Uitzetten doe je in je agenda.</p>`;
const bindCal=()=>{const p=$('#calP'),d=$('#calD');if(p)p.onclick=calPlan;if(d)d.onclick=calDinner};
function renderBanner(){
  const el=$('#planBanner');if(!el)return;const k=wkKey(1);
  const show=S.onb&&tIdx===S.planDay&&!(S.seen&&S.seen[k]);
  el.innerHTML=show?`<div class="banner"><img src="../images/noor-avatar.jpg" alt=""><div><b>Het is ${DAYN[tIdx].toLowerCase()}: plan je week</b><span>Je menu voor volgende week staat klaar. Kijk het even na.</span></div><div class="bt"><button type="button" id="bnGo">Bekijk</button><button type="button" class="x" id="bnX" aria-label="Verbergen">${ICON.x}</button></div></div>`:'';
  if(show){$('#bnGo').onclick=()=>{S.seen[k]=1;save();wOff=1;goTab('week')};$('#bnX').onclick=()=>{S.seen[k]=1;save();renderBanner()};return}
  if(MAIL&&!MAIL.aan&&!S.mailX){el.innerHTML=`<div class="banner"><img src="../images/noor-avatar.jpg" alt=""><div><b>Je weekmenu in je mailbox</b><span>Elke week je menu en boodschappenlijst, op jouw basis.</span></div><div class="bt"><button type="button" id="bnM">Zet aan</button><button type="button" class="x" id="bnMX" aria-label="Verbergen">${ICON.x}</button></div></div>`;$('#bnM').onclick=openMail;$('#bnMX').onclick=()=>{S.mailX=1;save();renderBanner()}}}

/* --------- huishouden en voorkeuren --------- */
const pGrid=()=>`<div class="pgrid" id="obP">${[1,2,3,4,5,6].map(n=>`<button type="button" data-pp="${n}" aria-pressed="${S.persons===n}"><b>${n}</b><span>${n===1?'alleen ik':n===2?'met z’n tweeën':'personen'}</span></button>`).join('')}</div>`;
const xChips=()=>`<div class="chips2" id="obX"><button type="button" data-xnone aria-pressed="${!(S.excl||[]).length}">Geen beperkingen</button>${EXCL.map(([k,n])=>`<button type="button" data-x="${k}" aria-pressed="${(S.excl||[]).includes(k)}">${n}</button>`).join('')}</div>`;
const dChips=()=>`<div class="chips2" id="obD">${DAYS3.map(([i,n])=>`<button type="button" data-dd="${i}" aria-pressed="${S.planDay===i}">${n}</button>`).join('')}</div>`;
function bindPrefs(after){
  const sh=$('#shBody');sh.onclick=e=>{
    const p=e.target.closest('[data-pp]');if(p){S.persons=+p.dataset.pp;save();sh.querySelectorAll('[data-pp]').forEach(b=>b.setAttribute('aria-pressed',b===p));return}
    const xn=e.target.closest('[data-xnone]');if(xn){S.excl=[];save();sh.querySelectorAll('[data-x]').forEach(b=>b.setAttribute('aria-pressed',false));xn.setAttribute('aria-pressed',true);return}
    const x=e.target.closest('[data-x]');if(x){const k=x.dataset.x,on=!S.excl.includes(k);S.excl=on?[...S.excl,k]:S.excl.filter(v=>v!==k);save();x.setAttribute('aria-pressed',on);const nb=sh.querySelector('[data-xnone]');if(nb)nb.setAttribute('aria-pressed',!S.excl.length);return}
    const d=e.target.closest('[data-dd]');if(d){S.planDay=+d.dataset.dd;save();sh.querySelectorAll('[data-dd]').forEach(b=>b.setAttribute('aria-pressed',b===d));const c=$('#calP b');if(c)c.textContent=`Elke ${DAYN[S.planDay].toLowerCase()} om 19 uur`;return}
    if(after)after(e)}}
/* vervang wat je niet eet in deze en volgende week, de rest blijft staan */
function cleanWeeks(){let n=0;[0,1].forEach(off=>{const w=S.weeks[wkKey(off)];if(!w)return;const avoid=new Set();w.forEach((d,i)=>{if(!d)return;let hit=false;SLOTS.forEach(([s])=>{if(d[s]&&byId[d[s].id]&&bad(byId[d[s].id])){delete d[s];hit=true;n++}});if(hit)planDay(w,i,true,avoid)})});save();return n}
function openPrefs(){
  sheet(head('Huishouden en herinneringen')+`<h3 style="font-size:21px;margin:6px 0 2px">Voor hoeveel personen kook je?</h3><p class="small" style="margin:0">Je ingrediënten en boodschappenlijst rekenen mee.</p>${pGrid()}
  <h3 style="font-size:21px;margin:14px 0 2px">Wat eet je liever niet?</h3><p class="small" style="margin:0">Die recepten komen niet meer in je planning en ideeën.</p>${xChips()}
  <h3 style="font-size:21px;margin:14px 0 2px">Wanneer plan je je week?</h3><p class="small" style="margin:0">Op die dag zie je bovenaan een seintje.</p>${dChips()}
  ${SB?`<h3 style="font-size:21px;margin:14px 0 2px">Weekmail</h3><p class="small" style="margin:0 0 6px">Je menu en boodschappenlijst elke week in je mailbox.</p><button class="btn ghost" type="button" id="prMail">Weekmail instellen</button>`:''}
  <h3 style="font-size:21px;margin:14px 0 2px">Herinneringen in je agenda</h3>${calHTML()}
  <p class="note" style="margin-top:10px"><button class="link" type="button" id="obAgain">Welkomstrondleiding opnieuw</button></p>
  <div class="stick"><button class="btn" type="button" id="prSave">Bewaar</button></div>`);
  bindCal();
  bindPrefs(e=>{if(e.target.closest('#prMail')){openMail();return}if(e.target.closest('#prSave')){const n=cleanWeeks();mailSync();dlg.close();toast(n?`Bewaard. ${n} ${n===1?'recept':'recepten'} vervangen.`:'Bewaard.');renderAll()}if(e.target.closest('#obAgain'))openOnb(0)})}
$('#prefBtn').onclick=openPrefs;

/* --------- welkom: binnen een minuut je eerste week --------- */
function openOnb(n){
  const dots=`<div class="dots">${[0,1,2,3,4].map(i=>`<i class="${i===n?'on':''}"></i>`).join('')}</div>`;
  let body='';
  if(n===0)body=`<img class="av" src="../images/noor-avatar.jpg" alt="Noor"><h2>Hoi, ik ben Noor</h2><p>Ik stel drie korte vragen. Daarna staat je eerste week klaar, met boodschappenlijst.</p><p class="ai">Noor is de virtuele gids van Eetdeeën, gemaakt met AI.</p>`;
  if(n===1)body=`<h2>Voor hoeveel personen kook je?</h2><p>Je ingrediënten en je boodschappenlijst rekenen mee.</p>${pGrid()}`;
  if(n===2)body=`<h2>Wat eet je liever niet?</h2><p>Kies wat past, of tik op Geen beperkingen.</p>${xChips()}`;
  if(n===3)body=`<h2>Wanneer plan je je week?</h2><p>Op die dag zie je bovenaan een seintje: je volgende week staat dan al klaar.</p>${dChips()}`;
  if(n===4){planWeek(0,false);planWeek(1,false);S.onb=1;save();renderAll();const d=byId[week(0)[tIdx].d.id];
    body=`<h2>Je eerste week <em>staat klaar</em></h2><p>Vanavond op het menu:</p><button class="first" type="button" id="obTonight"><img src="${img(d.id)}" alt=""><span><b>${esc(d.t)}</b><span class="small">${d.min} min · ${d.kcal} kcal per portie</span></span></button><p class="small" style="margin:0 0 6px">Wil je ook een herinnering in je agenda?</p>${calHTML()}`}
  sheet(`<div class="onb">${dots}${body}</div><div class="stick">${n>0&&n<4?`<button class="btn ghost" type="button" id="obB">Terug</button>`:''}<button class="btn" type="button" id="obN">${n===0?'Aan de slag':n<3?'Verder':n===3?'Maak mijn week':'Naar vandaag'}</button></div>`);
  if(n===4)bindCal();
  bindPrefs(e=>{if(e.target.closest('#obN')){if(n<4)openOnb(n+1);else{dlg.close();goTab('vandaag');toast('Tik op een recept om te beginnen met koken.')}}
    if(e.target.closest('#obB'))openOnb(n-1);
    if(e.target.closest('#obTonight')){const c=week(0)[tIdx].d;openRecipe(c.id,{off:0,i:tIdx,s:'d'})}})}

function renderAll(){if(tab==='vandaag'){renderToday();renderBanner()}if(tab==='week')renderWeek();if(tab==='ideeen')renderIdeas();if(tab==='lijst')renderShop()}
/* --------- weekmail: elke week je menu en boodschappenlijst in je mailbox (alleen op de ledenpagina) --------- */
var SB=window.EETDEEEN_SB||null,LC=window.EETDEEEN_LEDEN||{},MAIL=null,MAILEMAIL='';
const iN=(x,a,b)=>clamp(Math.round(+x||0),a,b);
const mailDoel=()=>S.goal.on?{type:iN(S.goal.type,0,2),kcal:iN(S.goal.kcal,1000,4500),eiw:iN(S.goal.eiw,40,300),kh:iN(S.goal.kh,50,600),vet:iN(S.goal.vet,20,200)}:null;
const mailVelden=()=>({naam:(MAIL.naam||'').trim().slice(0,40)||null,doel:mailDoel(),personen:iN(S.persons,1,6),excl:(S.excl||[]).filter(k=>['vlees','vis','varken','noten'].includes(k)),dag:iN(S.planDay,0,6)});
async function mailLoad(){
  if(!SB)return;
  try{const{data:u}=await SB.auth.getUser();MAILEMAIL=(u&&u.user&&u.user.email||'').toLowerCase();if(!MAILEMAIL)return;
    const{data}=await SB.from('weekmail').select('aan,naam').eq('email',MAILEMAIL).maybeSingle();MAIL=data?{...data,nieuw:false}:{aan:false,naam:'',nieuw:true};
    /* het menu uit de mail wordt je menu op de site (tot je zelf iets wijzigt) */
    const{data:m}=await SB.from('weekmenus').select('week,plan,verstuurd').in('week',[wkKey(0),wkKey(1)]);S.mailSeen=S.mailSeen||{};let ch=false;
    (m||[]).forEach(x=>{if(S.mailSeen[x.week]===x.verstuurd||!Array.isArray(x.plan)||x.plan.length!==7||!x.plan.every(d=>d&&d.d&&byId[d.d.id]))return;S.weeks[x.week]=JSON.parse(JSON.stringify(x.plan));S.mailSeen[x.week]=x.verstuurd;ch=true});
    if(ch)save();renderAll()}catch(e){}}
async function mailSync(){if(!SB||!MAIL||MAIL.nieuw)return;try{await SB.from('weekmail').update(mailVelden()).eq('email',MAILEMAIL)}catch(e){}}
async function mailNu(){
  try{const{data:{session}}=await SB.auth.getSession();const r=await fetch(LC.url+'/functions/v1/weekmail?actie=nu',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:LC.key}});
    const j=await r.json().catch(()=>({}));toast(r.ok?'Je menu voor deze week is onderweg. Kijk ook even in je spam.':(j.fout||'Versturen lukte niet. Probeer het later opnieuw.'));if(r.ok)setTimeout(mailLoad,4000)}catch(e){toast('Versturen lukte niet. Probeer het later opnieuw.')}}
function openMail(){
  if(!MAIL){toast('Even geduld, we laden je gegevens.');mailLoad();return}
  const G=S.goal,doel=G.on?`${GOALS[G.type]?GOALS[G.type].k:'Dagdoel'} · ± ${nl(G.kcal)} kcal en ${nl(G.eiw)} g eiwit per dag`:'Zonder dagdoel, gewone porties';
  const ex=(S.excl||[]).map(k=>(EXCL.find(e=>e[0]===k)||[0,k])[1].toLowerCase()).join(', ');
  sheet(head('Je weekmenu in je mailbox')+`<p class="small" style="margin:0 0 6px">Elke week je menu en je boodschappenlijst in je mailbox, gemaakt op jouw basis. Wat je in de mail ziet, staat ook meteen hier op de site.</p>
  <div class="sw2"><div><b style="font-weight:500">Weekmail</b><div class="small">Elke ${DAYN[S.planDay].toLowerCase()} om 8 uur</div></div><input class="tog" type="checkbox" id="mAan"${MAIL.aan?' checked':''} aria-label="Weekmail aan"></div>
  <div class="field"><label for="mNaam">Hoe mogen we je noemen? (mag leeg)</label><input type="text" id="mNaam" maxlength="40" autocomplete="given-name" value="${esc(MAIL.naam||'')}"></div>
  <div class="mailsum"><b>Jouw basis</b><br>${doel}<br>${S.persons} ${S.persons===1?'persoon':'personen'}${ex?' · '+esc(ex):''}<br><button class="link" type="button" id="mGoal">Doel wijzigen</button> · <button class="link" type="button" id="mPref">Personen, uitsluitingen en dag</button></div>
  <div class="stick"><button class="btn" type="button" id="mSave">Bewaar</button>${MAIL.aan&&!MAIL.nieuw?'<button class="btn ghost" type="button" id="mNu">Stuur me nu deze week</button>':''}</div>
  <p class="note">We bewaren alleen wat nodig is voor je mail: je dagdoel, aantal personen, wat je niet eet en je maildag. Geen gewicht of vetpercentage. Uitschrijven kan altijd, hier of met één klik in de mail. Eetdeeën geeft receptideeën, geen medisch of persoonlijk voedingsadvies.</p>`);
  $('#mGoal').onclick=openGoal;$('#mPref').onclick=openPrefs;
  if($('#mNu'))$('#mNu').onclick=()=>{dlg.close();mailNu()};
  $('#mSave').onclick=async()=>{const aan=$('#mAan').checked,eerst=aan&&(!MAIL.aan||MAIL.nieuw);MAIL.naam=$('#mNaam').value;const b=$('#mSave');b.disabled=true;
    try{const v={...mailVelden(),aan};const{error}=MAIL.nieuw?await SB.from('weekmail').insert({email:MAILEMAIL,...v}):await SB.from('weekmail').update(v).eq('email',MAILEMAIL);
      if(error)throw error;MAIL.aan=aan;MAIL.nieuw=false;dlg.close();renderAll();
      if(eerst)mailNu();else toast(aan?'Bewaard.':'Je krijgt geen weekmail meer.')}catch(e){b.disabled=false;toast('Bewaren lukte niet. Probeer het opnieuw.')}}}

renderAll();
mailLoad();
if(!S.onb)setTimeout(()=>openOnb(0),400);
