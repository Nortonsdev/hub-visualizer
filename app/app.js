'use strict';
// Hub Visualizer - feito por Nort0n - https://github.com/Nortonsdev/hub-visualizer
const RAIZ='https://dados.local/';
let D=RAIZ,V='';   // D = dados do cliente aberto; V = marca que muda quando o cliente e reaberto
const S={meta:{},names:{},nl:{},info:{},summ:{},ids:{},vaz:{},poke:[],useO:new Map(),est:{clientes:[]},ok:false,
 ls:{},sel:{},mainScroll:{},origin:'#/',kb:null,flash:null,navK:''};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cap=s=>String(s||'').replace(/\b\w/g,c=>c.toUpperCase());
const fmtN=n=>Number(n).toLocaleString('pt-BR');
const inField=e=>{const t=e.target;return !!t&&/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName);};
const CATS=[{k:'outfits',t:'Outfits',u:'Outfit'},{k:'items',t:'Itens',u:'Item'},{k:'effects',t:'Efeitos',u:'Efeito'},{k:'missiles',t:'Mísseis',u:'Míssil'}];
const PCATS=[{k:'pokemon',t:'Pokémon',u:'Pokémon'}];
const ALL=[...PCATS,...CATS];
const catOf=k=>ALL.find(c=>c.k===k);
const isObj=k=>CATS.some(c=>c.k===k);
const lsOf=k=>S.ls[k]||(S.ls[k]={});
const selOf=k=>S.sel[k]||(S.sel[k]=new Set());
const VARS=['shiny','mega','alolan','galarian','hisuian','paldean','ancient','elite','boss','golden','crystal','dark','halloween','christmas','corrupted','horde','chamber','milenar'];
// ---------- dados ----------
// meta[cat][id] = [larg px, alt px, camadas, padrao x, padrao y, padrao z, quadros, ms, x0, y0, x1, y1 (area util dentro da celula)]
function mt(cat,id){return S.meta[cat]&&S.meta[cat][id]||null;}
function objName(k,id){const n=S.names[k];return n&&n[id]?String(n[id]):'';}
function hasNames(k){return !!S.nl[k]&&S.nl[k].size>0;}
const infoP={};
function loadInfo(k){return infoP[k]||(infoP[k]=fetch(D+'info/'+k+'.json').then(r=>r.json()).then(j=>(S.info[k]=j)).catch(()=>(S.info[k]={})));}
function defPat(cat,m){const px=m[3],py=m[4];if(cat==='outfits'&&px>=3)return {x:2,y:0};if(cat==='missiles'&&px===3&&py===3)return {x:2,y:1};return {x:0,y:0};}
// sprite que representa um Pokémon: [categoria, id]
function pokeVis(p){if(p.outfits.length)return ['outfits',p.outfits[0]];return null;}
function pokeOutfits(p){return p.outfits;}
// ---------- imagens / sprites ----------
const imgCache=new Map();
function img(src){let p=imgCache.get(src);if(!p){p=new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src;});imgCache.set(src,p);if(imgCache.size>3000){imgCache.delete(imgCache.keys().next().value);}}return p;}
function srcRect(cat,id,o){const m=mt(cat,id);const [cw,ch,L,px,py,pz,fr]=m;const d=defPat(cat,m);
 const x=(o.x??d.x)%px,y=(o.y??d.y)%py,z=(o.z||0)%pz,l=(o.l||0)%L,f=(o.f||0)%fr;const row=((z*py+y)*px+x)*L+l;
 let sx=f*cw,sy=row*ch,sw=cw,sh=ch;if(o.trim!==false){sx+=m[8];sy+=m[9];sw=m[10]-m[8];sh=m[11]-m[9];}return [sx,sy,sw,sh];}
function drawFrame(cv,im,cat,id,o){if(!mt(cat,id))return;const [sx,sy,sw,sh]=srcRect(cat,id,o);
 const ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,cv.width,cv.height);
 let s=Math.min(cv.width/sw,cv.height/sh);if(s>=1)s=Math.floor(s);const dw=sw*s,dh=sh*s;
 ctx.drawImage(im,sx,sy,sw,sh,Math.floor((cv.width-dw)/2),Math.floor((cv.height-dh)/2),dw,dh);}
const sheetUrl=(cat,id)=>D+'sheets/'+cat+'/'+id+'.png'+V;
async function thumb(cv,cat,id){if(!cv||!mt(cat,id)){if(cv)cv.title='Sem sprite';return;}const im=await img(sheetUrl(cat,id));if(!im||!cv.isConnected){if(!im)cv.title='PNG ausente';return;}drawFrame(cv,im,cat,id,{});}
const anims=[];function stopAnims(){anims.forEach(clearInterval);anims.length=0;}
async function animated(cv,cat,id,st){const im=await img(sheetUrl(cat,id));if(!im){cv.replaceWith(Object.assign(document.createElement('div'),{textContent:'PNG ausente',className:'sub'}));return;}
 const m=mt(cat,id);st.f=0;const draw=()=>drawFrame(cv,im,cat,id,st);draw();
 anims.push(setInterval(()=>{if(st.play&&m[6]>1){st.f=(st.f+1)%m[6];draw();}},Math.max(50,m[7]||150)));st.redraw=draw;}
// ---------- baixar sprite (PNG / JPEG / OBD) ----------
const HOST=!!(window.chrome&&window.chrome.webview);
const EXP=Object.assign({fmt:'png',modo:'sprite',escala:'1',fundo:'escuro'},(()=>{try{return JSON.parse(localStorage.hubExp||'{}');}catch(e){return {};}})());
if(EXP.fmt!=='png'&&EXP.fmt!=='jpeg'&&EXP.fmt!=='obd')EXP.fmt='png';
let toastT=null;
function toast(msg,tipo,fixo,pct){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.innerHTML='<div class="tm"></div><div class="tp"><i></i></div>';t.title='Clique para fechar';t.onclick=()=>{t.style.display='none';};document.body.appendChild(t);}
 t.className='toast '+(tipo||'info');t.querySelector('.tm').textContent=msg;const p=t.querySelector('.tp');p.style.display=pct!=null?'':'none';if(pct!=null)p.firstChild.style.width=pct+'%';
 t.style.display='block';clearTimeout(toastT);if(!fixo)toastT=setTimeout(()=>{t.style.display='none';},tipo==='erro'?9000:5000);}
if(HOST)window.chrome.webview.addEventListener('message',e=>{let r;try{r=JSON.parse(e.data);}catch(x){return;}
 if(r.tipo==='progresso')toast('Exportando… '+r.msg,'info',true,r.total?Math.round(r.feito/r.total*100):null);else if(r.tipo==='ok')toast('✔ '+r.msg,'ok');else if(r.tipo==='erro')toast('✖ '+r.msg,'erro');else if(r.tipo==='recarregar'){location.hash='#/';location.reload();}else if(r.tipo==='cancelado')toast('Cancelado.','info');});
function enviar(o){if(!HOST){toast('A exportação só funciona dentro do programa.','erro');return;}window.chrome.webview.postMessage(JSON.stringify(o));}
function expForm(onCh){const w=document.createElement('div');w.className='exp';
 const seg=(k,opts,title)=>`<div class="seg" data-k="${k}" title="${title}">${opts.map(([v,t])=>`<button type="button" data-v="${v}">${t}</button>`).join('')}</div>`;
 w.innerHTML=seg('fmt',[['png','PNG'],['obd','OBD'],['jpeg','JPEG']],'Formato')+
 `<select data-k="modo" title="Conteúdo"><option value="sprite">Sprite (célula inteira)</option><option value="recorte">Sprite recortado</option><option value="sheet">Sheet completa</option></select>`+
 seg('escala',[['1','1x'],['2','2x'],['4','4x'],['8','8x']],'Escala')+
 `<select data-k="fundo" title="JPEG não tem transparência: cor de fundo"><option value="escuro">Fundo escuro</option><option value="branco">Fundo branco</option><option value="magenta">Fundo magenta</option></select>`;
 const q=k=>w.querySelector(`[data-k="${k}"]`);
 const sync=()=>{w.querySelectorAll('.seg').forEach(s=>s.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===String(EXP[s.dataset.k]))));
  w.querySelectorAll('select').forEach(s=>{s.value=EXP[s.dataset.k];});const f=EXP.fmt;q('modo').style.display=q('escala').style.display=f==='obd'?'none':'';q('fundo').style.display=f==='jpeg'?'':'none';};
 const set=(k,v)=>{EXP[k]=v;try{localStorage.hubExp=JSON.stringify(EXP);}catch(x){}sync();onCh&&onCh();};
 w.onclick=e=>{const b=e.target.closest('.seg button');if(b)set(b.parentNode.dataset.k,b.dataset.v);};
 w.onchange=e=>{const k=e.target.dataset.k;if(k&&e.target.tagName==='SELECT')set(k,e.target.value);};sync();return w;}
function baixar(cat,id,fmt,modo,nome){enviar({acao:'baixar',cat,id,fmt:fmt||EXP.fmt,modo:modo||EXP.modo,escala:+EXP.escala,fundo:EXP.fundo,nome:nome||objName(cat,id)});}
function baixarLote(cat,ids,fmt,modo){fmt=fmt||EXP.fmt;if(!ids.length){toast('Nada para exportar.','erro');return;}
 if(ids.length===1){baixar(cat,ids[0],fmt,modo);return;}
 if(ids.length>500&&!confirm(`Exportar ${fmtN(ids.length)} arquivo(s) ${fmt.toUpperCase()}?`))return;
 enviar({acao:'lote',cat,ids,fmt,modo:modo||EXP.modo,escala:+EXP.escala,fundo:EXP.fundo});}
// Pokémon exporta os outfits correspondentes
function expTargets(k,keys){if(k==='pokemon')return {cat:'outfits',ids:[...new Set(keys.flatMap(i=>S.poke[i]?pokeOutfits(S.poke[i]):[]))].filter(i=>mt('outfits',i))};
 return {cat:k,ids:keys.filter(i=>mt(k,i))};}
function exportKeys(k,keys,fmt,modo){const t=expTargets(k,keys);if(!t.ids.length){toast('Nenhum sprite disponível para os marcados.','erro');return;}baixarLote(t.cat,t.ids,fmt,modo);}
function exportPanel(cat,id){const p=document.createElement('div');p.className='panel';p.style.marginTop='14px';
 p.innerHTML=`<h2 style="margin-top:0">Baixar sprite <span class="sub" style="margin:0;font-weight:400">${esc(catOf(cat).u)} #${id}</span></h2>`;p.appendChild(expForm());
 const c=document.createElement('div');c.className='ctrl';c.style.justifyContent='flex-start';
 const b=document.createElement('button');b.className='primary';b.textContent='⬇ Baixar';b.onclick=()=>baixar(cat,id);c.appendChild(b);p.appendChild(c);
 const n=document.createElement('div');n.className='sub';n.style.cssText='margin:8px 0 0;font-size:12px';
 n.textContent='PNG mantém a transparência · JPEG usa a cor de fundo escolhida · OBD (v3, cliente 10.98) leva todos os quadros, padrões e atributos para o Object Builder / Vortex Spriter · "célula inteira" sai do tamanho do dat (sprites de '+S.meta.tile+'px) · "recortado" corta só a área com pixels.';p.appendChild(n);return p;}
function copiar(t){(navigator.clipboard?navigator.clipboard.writeText(String(t)):Promise.reject()).then(()=>toast('Copiado: '+t,'ok'),()=>toast('Não foi possível copiar.','erro'));}
// ---------- menu de contexto ----------
let ctxEl=null;
function ctxShow(ev,title,items){ev.preventDefault();if(!ctxEl){ctxEl=document.createElement('div');ctxEl.className='ctx';document.body.appendChild(ctxEl);const h=()=>{ctxEl.style.display='none';};addEventListener('click',h);addEventListener('scroll',h,true);addEventListener('blur',h);}
 ctxEl.innerHTML=`<div class="t">${esc(title)}</div>`;
 items.forEach(it=>{if(it==='-'){ctxEl.appendChild(Object.assign(document.createElement('div'),{className:'sep'}));return;}
  const b=document.createElement('button');b.textContent=it[0];b.onclick=e=>{e.stopPropagation();ctxEl.style.display='none';it[1]();};ctxEl.appendChild(b);});
 ctxEl.style.display='block';const r=ctxEl.getBoundingClientRect();ctxEl.style.left=Math.min(ev.clientX,innerWidth-r.width-8)+'px';ctxEl.style.top=Math.min(ev.clientY,innerHeight-r.height-8)+'px';}
// ---------- caixa do sprite (detalhes) ----------
function spriteBox(cat,id,size){const m=mt(cat,id);const d=defPat(cat,m);const st={play:true,x:d.x,y:d.y,z:0,l:0,trim:true};
 const [cw,ch,L,px,py,pz,fr]=m;
 const wrap=document.createElement('div');const cv=document.createElement('canvas');
 const fit=()=>{const w=st.trim?m[10]-m[8]:cw,h=st.trim?m[11]-m[9]:ch;const sc=Math.max(1,Math.floor(size/Math.max(w,h)));cv.width=w*sc;cv.height=h*sc;};fit();
 const sb=document.createElement('div');sb.className='sprite';sb.appendChild(cv);wrap.appendChild(sb);
 const c=document.createElement('div');c.className='ctrl';
 const bt=(t,fn,tip)=>{const b=document.createElement('button');b.textContent=t;if(tip)b.title=tip;b.onclick=()=>{fn(b);st.redraw&&st.redraw();};c.appendChild(b);return b;};
 const isO=cat==='outfits';
 if(px>1)bt(isO?'⟲ Direção':'⟲ Padrão X',()=>{st.x=(st.x+1)%px;});
 if(py>1)bt(isO?'⟲ Addon (Y)':'⟲ Padrão Y',()=>{st.y=(st.y+1)%py;});
 if(pz>1)bt(isO?'⟲ Montaria (Z)':'⟲ Padrão Z',()=>{st.z=(st.z+1)%pz;});
 if(L>1)bt('⟲ Camada',()=>{st.l=(st.l+1)%L;},'Camada 2 dos outfits é a máscara de cores');
 if(fr>1){bt('⏯ Animação',()=>{st.play=!st.play;});bt('⏭ Quadro',()=>{st.play=false;st.f=((st.f||0)+1)%fr;});}
 bt('▣ Célula inteira',b=>{st.trim=!st.trim;b.textContent=st.trim?'▣ Célula inteira':'▣ Recortar';fit();},'Alterna entre a área com pixels e a célula completa do dat');
 bt('🖼 Sheet',()=>{location.hash='#/sheet/'+cat+'/'+id;});
 wrap.appendChild(c);
 const info=document.createElement('div');info.className='sub';info.style.cssText='text-align:center;margin:6px 0 0';
 info.textContent=`${catOf(cat).u} #${id} · ${cw}×${ch} px · ${fr} quadro(s) · ${px}×${py}×${pz} padrões · ${L} camada(s) · área útil ${m[10]-m[8]}×${m[11]-m[9]} px`;wrap.appendChild(info);
 animated(cv,cat,id,st);return wrap;}
// ---------- carga ----------
const getJ=(u,def)=>fetch(u).then(r=>r.ok?r.json():def).catch(()=>def);
async function loadAll(){
 const [m,n,DX]=await Promise.all([fetch(D+'meta.json'+V).then(r=>r.json()),getJ(D+'nomes.json'+V,{}),getJ('pokedex.json',{})]);
 S.meta=m;S.summ=m.resumo||{};S.nv=S.summ.antes||{};S.dex=DX;
 for(const c of CATS){const k=c.k;S.ids[k]=Object.keys(m[k]||{}).map(Number).sort((a,b)=>a-b);S.vaz[k]=new Set((m.vazios||{})[k]||[]);S.names[k]=n[k]||{};}
 indexar();
}
// monta a busca por nome e a aba Pokémon a partir dos nomes dos outfits
function indexar(){
 for(const c of CATS)S.nl[c.k]=new Map(Object.entries(S.names[c.k]).map(([i,v])=>[+i,String(v).toLowerCase()]));
 const g=new Map();S.poke=[];S.useO=new Map();
 for(const [id,nome] of S.nl.outfits){if(!mt('outfits',id))continue;const base=nome.replace(/\s*\(.*\)\s*$/,'');const esp=especie(base);if(!esp)continue;
  let p=g.get(base);if(!p){const d=S.dex[esp];p={i:S.poke.length,name:base,_n:base,_sp:esp,dex:String(d[0]).padStart(3,'0'),type:d[1],evolve:d[2]||[],outfits:[],_var:VARS.find(v=>base.startsWith(v+' '))||(base===esp?'normal':'outra forma')};g.set(base,p);S.poke.push(p);}
  p.outfits.push(id);S.useO.set(id,p.i);}
 for(const p of S.poke)p.outfits.sort((a,b)=>a-b);
 S.ids.pokemon=S.poke.slice().sort((a,b)=>a.dex-b.dex||(b._var==='normal')-(a._var==='normal')||a._n.localeCompare(b._n)).map(p=>p.i);
 S.types=[...new Set(S.poke.flatMap(p=>p.type))].sort();S.vars=[...new Set(S.poke.map(p=>p._var))].sort();
}
const espC=new Map();
function especie(n){if(espC.has(n))return espC.get(n);let r=null;const w=n.split(/\s+/);
 busca:for(let t=w.length;t>0;t--)for(let i=0;i+t<=w.length;i++){const c=w.slice(i,i+t).join(' ');if(Object.prototype.hasOwnProperty.call(S.dex,c)){r=c;break busca;}}espC.set(n,r);return r;}
function count(k){return (S.ids[k]||[]).length;}
// ---------- busca ----------
// número = ids que começam com ele · a-b = faixa · a,b,c = lista · spr:N = usa a sprite N · texto = nome
function parseQ(q){const s=String(q||'').trim().toLowerCase();if(!s)return {t:'vazio'};const c=s.replace(/\s+/g,'');let m;
 if(/^#?\d+$/.test(c))return {t:'num',v:c.replace('#','')};
 if(m=c.match(/^(\d+)-(\d+)$/)){const a=+m[1],b=+m[2];return {t:'faixa',a:Math.min(a,b),b:Math.max(a,b)};}
 if(/^\d+(,\d+)+,?$/.test(c))return {t:'lista',v:new Set(c.split(',').filter(Boolean).map(Number))};
 if(m=c.match(/^s(?:pr(?:ite)?)?:(\d+)$/))return {t:'spr',v:+m[1]};
 return {t:'nome',v:s};}
function filtrar(k,p,L){L=L||S.ids[k];
 if(k==='pokemon'){if(p.t==='vazio')return L;if(p.t==='nome')return L.filter(i=>S.poke[i]._n.includes(p.v)||(S.poke[i].type||[]).some(t=>t.toLowerCase()===p.v));
  if(p.t==='num')return L.filter(i=>String(S.poke[i].dex).replace(/^0+/,'').startsWith(p.v.replace(/^0+/,''))||pokeOutfits(S.poke[i]).includes(+p.v));return [];}
 if(p.t==='vazio')return L;if(p.t==='num')return L.filter(i=>String(i).startsWith(p.v));
 if(p.t==='faixa')return L.filter(i=>i>=p.a&&i<=p.b);if(p.t==='lista')return L.filter(i=>p.v.has(i));
 if(p.t==='spr'){const inf=S.info[k]||{};return L.filter(i=>{const o=inf[i];return o&&o.s.includes(p.v);});}
 const nl=S.nl[k];return nl&&nl.size?L.filter(i=>{const n=nl.get(i);return n&&n.includes(p.v);}):[];}
function idsVazios(k,p){if(!isObj(k))return [];const V=S.vaz[k];if(!V.size)return [];if(p.t==='num'){const i=+p.v;return V.has(i)?[i]:[];}if(p.t==='lista')return [...p.v].filter(i=>V.has(i));
 if(p.t==='faixa'){let n=0;for(const i of V)if(i>=p.a&&i<=p.b)n++;return n;}return [];}
// ---------- grade virtualizada ----------
function vgrid(el,list,cellW,cellH,render,o){o=o||{};if(el._ro)el._ro.disconnect();el.innerHTML='';el.scrollTop=0;const sp=document.createElement('div');sp.className='vsp';el.appendChild(sp);let cols=1,last='';
 const calc=()=>{cols=Math.max(1,Math.floor((el.clientWidth-10)/cellW));sp.style.height=(Math.ceil(list.length/cols)*cellH+10)+'px';};
 const upd=force=>{if(force)last='';calc();const rows=Math.ceil(list.length/cols);
  const r0=Math.max(0,Math.floor(el.scrollTop/cellH)-2),r1=Math.min(rows,Math.ceil((el.scrollTop+el.clientHeight)/cellH)+2);const key=cols+':'+r0+':'+r1;if(key===last)return;last=key;
  sp.innerHTML='';const fr=document.createDocumentFragment();
  for(let r=r0;r<r1;r++)for(let c=0;c<cols;c++){const i=r*cols+c;if(i>=list.length)break;const d=render(list[i],i);d.classList.add('cell');d.dataset.i=i;d.style.cssText=`left:${5+c*cellW}px;top:${5+r*cellH}px;width:${cellW-6}px;height:${cellH-6}px`;o.deco&&o.deco(d,list[i],i);fr.appendChild(d);}
  sp.appendChild(fr);};
 el.onscroll=()=>{o.onScroll&&o.onScroll(el.scrollTop);requestAnimationFrame(()=>upd());};
 el._ro=new ResizeObserver(()=>upd(true));el._ro.observe(el);upd();
 return {
  show(i,saved){calc();const top=5+Math.floor(i/cols)*cellH,vh=el.clientHeight;
   el.scrollTop=(saved!=null&&top>=saved&&top+cellH<=saved+vh)?saved:Math.max(0,top-(vh-cellH)/2);upd(true);},
  scrollTo(t){calc();el.scrollTop=t;upd(true);},
  each(fn){sp.querySelectorAll('.cell').forEach(c=>fn(c,list[+c.dataset.i],+c.dataset.i));}};}
function cellBase(href,vis,name,sub,badge){const a=document.createElement('a');a.className='cell';a.href=href;a.draggable=false;
 a.innerHTML='<span class="ck" title="Marcar"></span><span class="op" title="Abrir">↗</span>'+(badge||'');
 const cv=document.createElement('canvas');cv.width=64;cv.height=64;a.appendChild(cv);
 if(name){const n=document.createElement('div');n.className='nm';n.textContent=name;n.title=name;a.appendChild(n);}
 const i=document.createElement('div');i.className='id';i.textContent=sub;a.appendChild(i);if(vis)thumb(cv,vis[0],vis[1]);return a;}
function cellEl(k,id){const n=objName(k,id);return cellBase('#/'+k+'/'+id,[k,id],n?cap(n):'','#'+id);}
function pokeCell(i){const p=S.poke[i];return cellBase('#/pokemon/'+i,pokeVis(p),cap(p.name),'#'+p.dex+' · '+(p.type||[]).join('/'));}
function keyTitle(k,id){if(k==='pokemon')return cap(S.poke[id].name);const n=objName(k,id);return catOf(k).u+' #'+id+(n?' · '+cap(n):'');}
function miniObj(k,i,label){const n=label||objName(k,i);if(!mt(k,i))return `<a class="mini vz" href="#/${k}/${i}"><canvas width="56" height="56"></canvas>${n?esc(cap(n))+'<br>':''}#${i} · vazio</a>`;
 return `<a class="mini" href="#/${k}/${i}"><canvas width="56" height="56" data-c="${k}" data-i="${i}"></canvas>${n?esc(cap(n))+'<br>':''}#${i}</a>`;}
function miniPoke(i){const p=S.poke[i];const v=pokeVis(p);return `<a class="mini" href="#/pokemon/${i}"><canvas width="56" height="56"${v?` data-c="${v[0]}" data-i="${v[1]}"`:''}></canvas>${esc(cap(p.name))}<br>${'#'+esc(p.dex)}</a>`;}
function fillMinis(root){root.querySelectorAll('canvas[data-c]').forEach(c=>thumb(c,c.dataset.c,+c.dataset.i));}
const IC={hub:'<path d="M3 3h8v10H3zM13 3h8v6h-8zM13 11h8v10h-8zM3 15h8v6H3z"/>',pokemon:'<circle cx="12" cy="12" r="9"/><path d="M3 12h6M15 12h6"/><circle cx="12" cy="12" r="3"/>',outfits:'<circle cx="12" cy="7" r="4"/><path d="M4 21c0-5 3.5-8 8-8s8 3 8 8"/>',items:'<path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',effects:'<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/>',missiles:'<path d="M21 3l-8 18-3-7-7-3zM10 14l5-5"/>'};
const svgI=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${IC[k]}</svg>`;
function renderNav(k){if(k===undefined)k=S.navK;S.navK=k;
 const a=c=>{const n=S.sel[c.k]?S.sel[c.k].size:0;return `<a href="#/${c.k}" class="${k===c.k?'on':''}" title="${c.t}">${svgI(c.k)}<span>${c.t}</span>${n?`<span class="badge" title="${fmtN(n)} marcado(s)">${n>999?'999+':n}</span>`:''}<span class="c">${fmtN(count(c.k))}</span></a>`;};
 if(!S.ok){$('#nav').innerHTML='';return;}
 $('#nav').innerHTML=`<a href="#/" class="${!k&&/^#?\/?$/.test(location.hash)?'on':''}" title="Painel">${svgI('hub')}<span>Painel</span></a>${count('pokemon')?`<div class="ngrp">Por nome</div>${PCATS.map(a).join('')}`:''}<div class="ngrp">Sprites</div>${CATS.map(a).join('')}`;
 const h=decodeURIComponent(location.hash.slice(2));$('#crumb').textContent=k?catOf(k).t:h.startsWith('busca')?'Busca':h.startsWith('sheet')?'Sheet':h.startsWith('clientes')?'Clientes':'Painel';}
// ---------- telas ----------
const HELP=`<div class="help"><code>dragonite</code><span>tudo que tem esse nome</span><code>2160</code><span>ids que começam com 2160</span><code>100-200</code><span>faixa de ids</span><code>1,5,9</code><span>lista de ids</span><code>spr:1234</code><span>objetos que usam a sprite 1234 do Tibia.spr</span><code>/</code><span>foca a busca global · <b>Ctrl+clique</b> marca · <b>Shift+clique</b> marca intervalo · <b>botão direito</b> baixa</span></div>`;
const isNovo=(k,id)=>S.nv[k]!=null&&id>S.nv[k];
const novos=k=>S.nv[k]==null?[]:S.ids[k].filter(i=>i>S.nv[k]);
// sprite animada pequena (painel). ampliar: multiplica só por inteiro
async function mini(cv,k,id,size){const m=mt(k,id);if(!m)return;const im=await img(sheetUrl(k,id));if(!im||!cv.isConnected)return;cv.width=cv.height=size;const d=defPat(k,m),o={x:d.x,y:d.y,f:0};drawFrame(cv,im,k,id,o);
 if(m[6]>1&&!matchMedia('(prefers-reduced-motion:reduce)').matches)anims.push(setInterval(()=>{if(!cv.isConnected||document.hidden)return;o.f=(o.f+1)%m[6];drawFrame(cv,im,k,id,o);},Math.max(60,m[7]||150)));}
const fillWall=root=>root.querySelectorAll('canvas[data-c]').forEach(c=>mini(c,c.dataset.c,+c.dataset.i,+c.dataset.s||56));
const wall=(k,L)=>L.map(i=>`<a href="#/${k}/${i}" title="${esc(keyTitle(k,i))}"><canvas width="60" height="60" data-c="${k}" data-i="${i}" data-s="60"></canvas>#${i}</a>`).join('');
const NVN=()=>Math.max(1,Math.floor(((($('#nv')||{}).clientWidth||760)+8)/94))*3;
const temPoke=()=>S.ids.pokemon.length>0;
let destL=null,destN=0;
// sprites grandes e animadas para o destaque do painel (Pokémon com nome, se houver)
function listaDestaque(){if(destL)return destL;const bom=i=>{const m=mt('outfits',i),w=m[10]-m[8],h=m[11]-m[9];return m[3]>=3&&w>=26&&h>=30&&w<=150&&h<=150;};
 let L=temPoke()?S.poke.filter(p=>p._var==='normal').map(p=>p.outfits[0]).filter(bom):[];if(L.length<5)L=S.ids.outfits.filter(bom);if(!L.length)L=S.ids.outfits.slice();
 for(let i=L.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[L[i],L[j]]=[L[j],L[i]];}return destL=L.slice(0,60);}
function destaque(passo){const L=listaDestaque(),cv=$('#dst');if(!cv||!L.length)return;destN=(destN+(passo||0)+L.length)%L.length;const id=L[destN],m=mt('outfits',id);
 const w=m[10]-m[8],h=m[11]-m[9],sc=Math.max(1,Math.min(5,Math.floor(230/Math.max(w,h))));const st={x:defPat('outfits',m).x,y:0,z:0,l:0,trim:true};
 if(cv._t)clearInterval(cv._t);const my=cv._k=(cv._k||0)+1;
 img(sheetUrl('outfits',id)).then(im=>{if(!im||cv._k!==my)return;cv.width=w*sc;cv.height=h*sc;let f=0;const d=()=>drawFrame(cv,im,'outfits',id,Object.assign(st,{f}));d();
  if(m[6]>1){cv._t=setInterval(()=>{f=(f+1)%m[6];d();},Math.max(60,m[7]||150));anims.push(cv._t);}});
 const n=objName('outfits',id);$('#dn').textContent=n?cap(n):'Outfit #'+id;$('#ds').textContent=n?'outfit #'+id:`${m[6]} quadro(s)`;$('#da').href='#/outfits/'+id;}
function home(){const m=$('#main');const s=S.summ;const total=CATS.reduce((a,c)=>a+count(c.k),0);const P=temPoke();
 if(!total){m.innerHTML='<div class="panel empty">Este cliente não tem nenhuma sprite visível.</div>';return;}
 const fx=S.ids.effects.filter(i=>{const q=mt('effects',i);return q[6]>=4&&q[10]-q[8]>=24&&q[10]-q[8]<=160&&q[11]-q[9]>=24;});
 const rnd=(L,n)=>{const c=L.slice(),o=[];while(o.length<n&&c.length)o.push(c.splice(Math.floor(Math.random()*c.length),1)[0]);return o;};
 const um=(k,f)=>{const L=S.ids[k].filter(i=>{const q=mt(k,i);return q[10]-q[8]>=20&&q[11]-q[9]>=20&&f(q);});return rnd(L.length?L:S.ids[k],1)[0];};
 const rep={pokemon:P?['outfits',rnd(listaDestaque(),1)[0]]:null,outfits:['outfits',um('outfits',q=>q[3]>=3)],items:['items',um('items',q=>q[6]>1)],effects:['effects',rnd(fx.length?fx:S.ids.effects,1)[0]],missiles:['missiles',um('missiles',()=>true)]};
 const st=k=>{const c=catOf(k),n=isObj(k)?novos(k).length:0;return `<a class="stt" href="#/${k}"><span class="t">${c.t}</span><span class="n">${fmtN(count(k))}</span><span class="d ${n?'':'z'}">${n?'+'+fmtN(n)+' novos':k==='pokemon'?'com nome':'com sprite'}</span>${rep[k][1]!=null?`<canvas width="64" height="64" data-c="${rep[k][0]}" data-i="${rep[k][1]}"></canvas>`:''}</a>`;};
 const COR={items:'#ff7a1a',outfits:'#ffc35a',effects:'#e0452b',missiles:'#8d6b52'};let ac=0;const R=62,C=2*Math.PI*R;
 const arc=CATS.map(c=>{const g=count(c.k)/total*C;const o=`<circle cx="80" cy="80" r="${R}" fill="none" stroke="${COR[c.k]}" stroke-width="20" stroke-dasharray="${Math.max(1,g-2)} ${C}" stroke-dashoffset="${-ac}" transform="rotate(-90 80 80)"><title>${c.t}: ${fmtN(count(c.k))}</title></circle>`;ac+=g;return o;}).join('');
 const tp={};S.poke.forEach(p=>p.type.forEach(t=>tp[t]=(tp[t]||0)+1));const T=Object.entries(tp).sort((a,b)=>b[1]-a[1]),mx=T.length?T[0][1]:1;
 const dicas=P?[...rnd(S.poke,3).map(p=>p._sp),'100-200']:[String(S.ids.outfits[0]||1),'100-200','spr:1'];
 m.innerHTML=`<div class="dash"><section class="hero"><div class="tx"><h1>Todas as sprites de <em>${esc(s.nome)}</em></h1>
 <p>${fmtN(total)} outfits, itens, efeitos e mísseis para ver animados, pesquisar e baixar em PNG, JPEG ou OBD.</p>
 <form class="hs" id="hs"><input id="hq" placeholder="${P?'Digite um Pokémon ou um id':'Digite um nome ou um id'}" autocomplete="off"><button class="primary">Buscar</button></form>
 <div class="tips">Tente ${[...new Set(dicas)].map(t=>`<a class="chip" href="#/busca/${encodeURIComponent(t)}">${esc(t)}</a>`).join('')}</div></div>
 <div class="stage"><canvas id="dst" width="10" height="10"></canvas><div class="plate"><div><b id="dn"></b><br><span id="ds"></span></div><span class="g"></span><button id="dx" type="button">Próximo</button><a id="da" href="#/">Abrir</a></div></div></section>
 <section class="stats6">${[...(P?['pokemon']:[]),...CATS.map(c=>c.k)].filter(count).map(st).join('')}</section>
 <section class="two"><div class="box"><div class="hd"><h2>Adicionados por último</h2><span class="g"></span><div class="seg" id="nvs">${CATS.filter(c=>count(c.k)).map((c,i)=>`<button data-k="${c.k}" class="${i?'':'on'}">${c.t}</button>`).join('')}</div><a class="more" id="nvm" href="#/">Ver todos</a></div><div class="wall" id="nv"></div></div>
 <div class="box"><div class="hd"><h2>O que tem no cliente</h2></div><div class="donut"><svg viewBox="0 0 160 160">${arc}<text x="80" y="79" text-anchor="middle" fill="#f8f2ec" style="font:700 23px var(--disp)">${fmtN(total)}</text><text x="80" y="97" text-anchor="middle" fill="#94867a" style="font-size:12px">objetos</text></svg><div class="lg">${CATS.map(c=>`<a href="#/${c.k}"><i style="background:${COR[c.k]}"></i>${c.t}<b>${fmtN(count(c.k))}</b></a>`).join('')}</div></div>
 <div class="kv" style="margin-top:20px;grid-template-columns:auto 1fr"><span>Sprites no .spr</span><span>${fmtN(s.sprites)}, ${S.meta.tile}×${S.meta.tile} px${s.alfa?', com transparência':''}</span><span>Formato do .dat</span><span>${esc(s.formato)}</span><span>Assinaturas</span><span>dat ${esc(s.dat)}, spr ${esc(s.spr)}</span><span>Data do .dat</span><span>${esc(s.data)}</span></div></div></section>
 <section class="two"><div class="box"><div class="hd"><h2>Efeitos em movimento</h2><span class="g"></span><button class="btn" id="fxr">Sortear outros</button><a class="more" href="#/effects">Ver todos</a></div><div class="wall" id="fx" style="grid-template-columns:repeat(6,minmax(0,1fr))"></div></div>
 ${P?`<div class="box"><div class="hd"><h2>Pokémon por tipo</h2></div><div class="types">${T.map(([t,n])=>`<button data-t="${esc(t)}"><span>${esc(t)}</span><span class="b"><i style="width:${Math.max(4,n/mx*100)}%"></i></span><span>${n}</span></button>`).join('')}</div></div>`
 :`<div class="box"><div class="hd"><h2>Busca por nome</h2></div><p style="margin:0 0 12px;color:var(--muted)">O .dat não guarda nomes. Abra um objeto e dê um nome a ele, ou importe uma lista pronta. Se o nome do outfit for de um Pokémon, ele também ganha a aba Pokémon, com tipo e número da Pokédex.</p><a class="btn" href="#/clientes">Importar nomes</a></div>`}</section>
 <section class="box"><div class="hd"><h2>Como buscar</h2></div>${HELP}</section></div>`;
 destaque(0);$('#dx').onclick=()=>destaque(1);anims.push(setInterval(()=>{if(!document.hidden)destaque(1);},7000));
 $('#hs').onsubmit=e=>{e.preventDefault();const v=$('#hq').value.trim();if(v)location.hash='#/busca/'+encodeURIComponent(v);};
 document.querySelectorAll('.stt canvas').forEach(c=>mini(c,c.dataset.c,+c.dataset.i,64));
 const nv=k=>{$('#nvs').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.k===k));$('#nv').innerHTML=wall(k,S.ids[k].slice(-NVN()).reverse());$('#nvm').href='#/'+k;$('#nvm').onclick=()=>{const l=lsOf(k);l.q='';l.fn=novos(k).length?'v':'';l.scroll=0;l.last=null;};fillWall($('#nv'));};
 $('#nvs').onclick=e=>{const b=e.target.closest('button');if(b)nv(b.dataset.k);};nv($('#nvs button').dataset.k);
 const sorteia=()=>{const L=rnd(fx.length?fx:S.ids.effects,12);$('#fx').innerHTML=L.length?L.map(i=>`<a href="#/effects/${i}"><canvas width="100" height="100" data-c="effects" data-i="${i}" data-s="100"></canvas>#${i}</a>`).join(''):'<span class="sub">Este cliente não tem efeitos.</span>';fillWall($('#fx'));};sorteia();$('#fxr').onclick=sorteia;
 document.querySelectorAll('.types button').forEach(b=>b.onclick=()=>{const l=lsOf('pokemon');l.q='';l.ft=b.dataset.t;l.fv='';l.scroll=0;l.last=null;location.hash='#/pokemon';});}
function listPage(k){const m=$('#main');m.classList.add('fill');const c=catOf(k);const ls=lsOf(k),sel=selOf(k);const isP=k==='pokemon';
 const ph=isP?'Buscar Pokémon por nome, tipo ou nº da pokédex…':`Buscar ${c.t.toLowerCase()} por nome ou id (2160, 100-200, 1,5,9, spr:1234)…`;
 let f=`<div class="search"><span class="si">⌕</span><input id="q" placeholder="${ph}" autocomplete="off"><button class="x" id="qx" title="Limpar busca">×</button></div>`;
 if(isP)f+=`<select id="ft"><option value="">Todos os tipos</option>${S.types.map(t=>`<option>${esc(t)}</option>`).join('')}</select><select id="fv"><option value="">Todas as variantes</option>${S.vars.map(t=>`<option value="${t}">${cap(t)}</option>`).join('')}</select><select id="fs"><option value="dex">Ordem: Pokédex</option><option value="name">Nome</option></select>`;
 if(isObj(k))f+=`<select id="fn"><option value="">Todos</option>${S.nv[k]!=null?'<option value="v">Só os novos</option>':''}${hasNames(k)?'<option value="n">Só com nome</option><option value="s">Só sem nome</option>':''}</select>`;
 m.innerHTML=`<div class="lhead"><h1>${c.t}</h1><span class="cnt" id="cnt"></span></div><div class="bar tools">${f}</div><div class="hint" id="hint"></div><div class="vgrid" id="vg"></div><div class="dock" id="dock"></div>`;
 $('#q').value=ls.q||'';if(isP){$('#ft').value=ls.ft||'';$('#fv').value=ls.fv||'';$('#fs').value=ls.fs||'dex';}if($('#fn'))$('#fn').value=ls.fn||'';
 const vg=$('#vg');let L=[],G=null,anchor=-1;
 const W=isP?124:(hasNames(k)?112:96),H=isP?128:(hasNames(k)?118:100);
 const render=isP?pokeCell:(i=>cellEl(k,i));
 const deco=(d,x)=>{if(sel.has(x))d.classList.add('sel');const fl=S.flash;if(fl&&fl.k===k&&fl.key===x&&Date.now()<fl.until)d.classList.add('flash');};
 const dock=$('#dock');
 dock.innerHTML=`<div class="dl"><span class="dn" id="dn"></span><span class="dh" id="dh"></span></div><div class="dsel"><button class="btn" id="dAll">Marcar todos</button><button class="btn" id="dInv">Inverter</button><button class="btn" id="dClr">Limpar</button></div><div class="dr" id="dr"></div>`;
 const go=Object.assign(document.createElement('button'),{className:'primary',id:'dGo'});const res=Object.assign(document.createElement('button'),{className:'btn',id:'dRes',title:'Exporta todos os resultados da busca atual'});
 const dockUpd=()=>{const n=sel.size;let inRes=0;if(n)for(const x of ls.list||[])if(sel.has(x))inRes++;
  $('#dn').textContent=n?fmtN(n)+' marcado(s)':'Nenhum marcado';
  $('#dh').textContent=n?(inRes<n?`${fmtN(n-inRes)} fora da busca atual`:'Esc limpa · clique marca/desmarca · ↗ abre'):'Ctrl+clique ou ☐ marca · Shift+clique marca intervalo · Ctrl+A marca todos';
  $('#dClr').disabled=!n;go.disabled=!n;go.textContent=`⬇ Baixar ${n?fmtN(n)+' ':''}${EXP.fmt.toUpperCase()}`;go.title=isP?'Pokémon exporta os outfits de cada um':'';
  res.textContent=`Exportar resultados (${fmtN(L.length)})`;res.disabled=!L.length;};
 $('#dr').appendChild(expForm(dockUpd));$('#dr').appendChild(res);$('#dr').appendChild(go);
 const refresh=()=>{vg.classList.toggle('selecting',sel.size>0);dock.classList.toggle('has',sel.size>0);G&&G.each((d,x)=>d.classList.toggle('sel',sel.has(x)));dockUpd();renderNav();};
 go.onclick=()=>exportKeys(k,[...sel]);res.onclick=()=>exportKeys(k,ls.list.slice());
 $('#dAll').onclick=()=>{L.forEach(x=>sel.add(x));refresh();};
 $('#dInv').onclick=()=>{L.forEach(x=>{sel.has(x)?sel.delete(x):sel.add(x);});refresh();};
 $('#dClr').onclick=()=>{sel.clear();anchor=-1;refresh();};
 let token=0;
 const run=async restore=>{const q=$('#q').value;const p=parseQ(q);$('#qx').style.visibility=q.trim()?'visible':'hidden';const my=++token;
  const hint=$('#hint');hint.innerHTML='';
  if(p.t==='spr'&&isObj(k)&&!S.info[k]){hint.textContent='Carregando sprites do dat…';await loadInfo(k);if(my!==token||!$('#vg'))return;}
  L=filtrar(k,p);
  if(isP){const t=$('#ft').value,v=$('#fv').value,o=$('#fs').value;L=L.filter(i=>(!t||(S.poke[i].type||[]).includes(t))&&(!v||S.poke[i]._var===v));if(o==='name')L=[...L].sort((a,b)=>S.poke[a]._n.localeCompare(S.poke[b]._n));}
  const fn=$('#fn')&&$('#fn').value;if(fn==='v')L=L.filter(i=>isNovo(k,i)).reverse();else if(fn==='n')L=L.filter(i=>S.nl[k].has(i));else if(fn==='s')L=L.filter(i=>!S.nl[k].has(i));
  const vz=idsVazios(k,p);
  if(p.t==='nome'&&isObj(k)&&!L.length)hint.innerHTML=`Nenhum resultado em ${c.t} com esse nome (${fmtN(S.nl[k].size)} têm nome). Busque por <b>id</b> ou dê nome aos objetos na tela de cada um.`;
  else if(Array.isArray(vz)&&vz.length)hint.innerHTML=`<b>${vz.map(i=>'#'+i).join(', ')}</b> ${vz.length>1?'existem':'existe'} no dat, mas sem sprite (vazio).`;
  else if(typeof vz==='number'&&vz)hint.innerHTML=`${fmtN(vz)} id(s) desta faixa estão vazios (sem sprite) e não aparecem.`;
  
  ls.list=L.slice();anchor=-1;
  const idx=restore&&ls.last!=null?ls.list.indexOf(ls.last):-1;
  if(idx>=0)S.flash={k,key:ls.last,until:Date.now()+1800};
  G=vgrid(vg,L,W,H,render,{deco,onScroll:t=>{ls.scroll=t;}});
  if(restore){if(idx>=0)G.show(idx,ls.scroll);else if(ls.scroll)G.scrollTo(ls.scroll);}else ls.scroll=0;
  $('#cnt').textContent=fmtN(L.length)+' resultado(s)';if(L.length&&(!PV.fixa||PV.fixa[0]!==k))pvFixar(k,idx>=0?ls.last:L[0]);refresh();};
 const save=()=>{ls.q=$('#q').value;if(isP){ls.ft=$('#ft').value;ls.fv=$('#fv').value;ls.fs=$('#fs').value;}if($('#fn'))ls.fn=$('#fn').value;run(false);};
 m.querySelectorAll('.tools input,.tools select').forEach(e=>e.oninput=save);
 $('#qx').onclick=()=>{$('#q').value='';save();$('#q').focus();};
 vg.onclick=e=>{const d=e.target.closest('.cell');if(!d)return;const i=+d.dataset.i,x=L[i];if(x==null)return;
  if(e.target.closest('.op')){ls.last=x;return;}
  if(e.shiftKey&&anchor>=0){e.preventDefault();const a=Math.min(anchor,i),b=Math.max(anchor,i);for(let j=a;j<=b;j++)sel.add(L[j]);pvFixar(k,x);refresh();return;}
  if(e.target.closest('.ck')||e.ctrlKey||e.metaKey||e.shiftKey||sel.size>0){e.preventDefault();sel.has(x)?sel.delete(x):sel.add(x);anchor=i;pvFixar(k,x);refresh();return;}
  ls.last=x;};
 vg.oncontextmenu=e=>{const d=e.target.closest('.cell');if(!d)return;const i=+d.dataset.i,x=L[i];if(x==null)return;const on=sel.has(x);
  const one=(f,mo)=>()=>exportKeys(k,[x],f,mo);
  const it=[['↗ Abrir',()=>{ls.last=x;location.hash=d.getAttribute('href');}],[on?'☐ Desmarcar':'☑ Marcar',()=>{on?sel.delete(x):sel.add(x);anchor=i;refresh();}],
   isP?['⧉ Copiar nome',()=>copiar(S.poke[x].name)]:['⧉ Copiar id',()=>copiar(x)],'-',
   ['⬇ Baixar PNG',one('png','sprite')],['⬇ Baixar PNG recortado',one('png','recorte')],['⬇ Baixar OBD',one('obd','sprite')],['⬇ Baixar JPEG',one('jpeg','sprite')],['⬇ Baixar sheet PNG',one('png','sheet')]];
  if(sel.size)it.push('-',[`⬇ Marcados (${fmtN(sel.size)}) em PNG`,()=>exportKeys(k,[...sel],'png')],[`⬇ Marcados (${fmtN(sel.size)}) em OBD`,()=>exportKeys(k,[...sel],'obd')],[`⬇ Marcados (${fmtN(sel.size)}) em JPEG`,()=>exportKeys(k,[...sel],'jpeg')]);
  ctxShow(e,keyTitle(k,x),it);};
 S.kb=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'&&!inField(e)){e.preventDefault();L.forEach(x=>sel.add(x));refresh();}
  else if(e.key==='Escape'){if(ctxEl&&ctxEl.style.display==='block')ctxEl.style.display='none';else if(sel.size){sel.clear();anchor=-1;refresh();}else if(inField(e))e.target.blur();}};
 run(true);if(!ls.scroll&&ls.last==null)$('#q').focus();}
// ---------- cabeçalho dos detalhes ----------
function backInfo(k){const o=S.origin||'#/';const ok=decodeURIComponent(o.slice(2)).split('/')[0];
 if(ok==='busca')return {href:o,t:'Busca'};const c=ok&&catOf(ok);if(c)return {href:'#/'+ok,t:c.t};return {href:'#/'+k,t:catOf(k).t};}
function neigh(k,key){const L=S.ls[k]&&S.ls[k].list;let i=L?L.indexOf(key):-1;if(i>=0)return {p:L[i-1],n:L[i+1],i,t:L.length};
 const A=S.ids[k];i=A.indexOf(key);if(i>=0)return {p:A[i-1],n:A[i+1]};if(!isObj(k))return {};let j=A.findIndex(x=>x>key);if(j<0)j=A.length;return {p:A[j-1],n:A[j]};}
function labelOf(k,v){if(k==='pokemon')return S.poke[v]?cap(S.poke[v].name):'#'+v;return '#'+v+(objName(k,v)?' '+cap(objName(k,v)):'');}
function topNav(k,key,nb,copy){const b=backInfo(k),on=selOf(k).has(key);const lk=v=>v==null?null:{href:'#/'+k+'/'+v,t:labelOf(k,v)};const prev=lk(nb.p),next=lk(nb.n);
 const canSel=isObj(k)?!!mt(k,key):true;
 const html=`<div class="navrow"><a class="back" href="${b.href}" title="Voltar (Esc)">‹ ${esc(b.t)}</a>${nb.i!=null?`<span class="pos">${fmtN(nb.i+1)} / ${fmtN(nb.t)}</span>`:''}<span class="grow"></span>
 <button class="btn" id="cpy" title="Copiar">⧉ Copiar ${isObj(k)?'id':'nome'}</button>${canSel?`<button class="btn selt${on?' on':''}" id="selt" title="Marcar para baixar em lote na lista">${on?'☑ Marcado':'☐ Marcar'}</button>`:''}
 ${prev?`<a class="btn" href="${prev.href}" title="Anterior (←)">‹ ${esc(prev.t)}</a>`:''}${next?`<a class="btn" href="${next.href}" title="Próximo (→)">${esc(next.t)} ›</a>`:''}</div>`;
 return {html,wire(){lsOf(k).last=key;$('#cpy').onclick=()=>copiar(copy!=null?copy:key);const t=$('#selt');if(t)t.onclick=()=>{const s=selOf(k);s.has(key)?s.delete(key):s.add(key);const v=s.has(key);t.classList.toggle('on',v);t.textContent=v?'☑ Marcado':'☐ Marcar';renderNav();};
  S.kb=e=>{if(inField(e))return;if(e.key==='Escape'||e.key==='Backspace'){e.preventDefault();location.hash=b.href;}else if(e.key==='ArrowLeft'&&prev)location.hash=prev.href;else if(e.key==='ArrowRight'&&next)location.hash=next.href;};}};}
// atributos do dat (flags 10.x)
const pal=c=>{c=+c||0;if(c>=216)return '#000';const r=Math.floor(c/36)%6*51,g=Math.floor(c/6)%6*51,b=c%6*51;return `rgb(${r},${g},${b})`;};
const swc=c=>`<i class="sw" style="background:${pal(c)}"></i>`;
const AT={0:['Chão',v=>'velocidade '+v],1:['Borda de chão'],2:['Fica embaixo'],3:['Fica em cima'],4:['Container'],5:['Empilhável'],6:['Uso forçado'],7:['Multiuso'],
 8:['Escrevível',v=>'até '+v+' letras'],9:['Escrevível uma vez',v=>'até '+v+' letras'],10:['Recipiente de líquido'],11:['Líquido (splash)'],12:['Bloqueia passagem'],13:['Não movível'],
 14:['Bloqueia projétil'],15:['Bloqueia caminho'],16:['Sem animação de movimento'],17:['Pegável'],18:['Pendurável'],19:['Gancho sul'],20:['Gancho leste'],21:['Girável'],
 22:['Luz',v=>'nível '+v[0]+' · cor '+v[1]+' '+swc(v[1])],23:['Não esconde'],24:['Translúcido'],25:['Deslocamento',v=>v[0]+', '+v[1]],26:['Elevação',v=>String(v)],27:['Corpo deitado'],
 28:['Anima sempre'],29:['Cor no minimapa',v=>v+' '+swc(v)],30:['Ajuda da lente',v=>String(v)],31:['Chão cheio'],32:['Ignora look'],33:['Roupa',v=>'slot '+v],34:['Market',v=>esc(v[3])],
 35:['Ação padrão',v=>String(v)],36:['Embrulhável'],37:['Desembrulhável'],38:['Efeito no topo'],254:['Usável']};
function attrsHtml(a){const ks=Object.keys(a||{}).map(Number).sort((x,y)=>x-y);if(!ks.length)return '<span class="sub">Nenhum</span>';
 return '<div class="attrs">'+ks.map(k=>{const d=AT[k]||['Flag 0x'+k.toString(16)];const v=a[k];return `<div class="at"><span class="chip">0x${k.toString(16).padStart(2,'0').toUpperCase()}</span><b>${d[0]}</b>${d[1]&&v!==1?`<span>${d[1](v)}</span>`:''}</div>`;}).join('')+'</div>';}
function sprsHtml(s){const u=[...new Set(s)].filter(x=>x>0);const mx=240;const z=s.length-s.filter(x=>x>0).length;
 return `<div class="sub" style="margin:0 0 8px">${fmtN(s.length)} referência(s) · ${fmtN(u.length)} sprite(s) diferentes${z?' · '+fmtN(z)+' vazia(s) (0)':''} · clique para ver quem mais usa</div><div class="sprs">${u.slice(0,mx).map(x=>`<a class="chip" href="#/busca/spr:${x}">${x}</a>`).join('')}${u.length>mx?`<span class="chip">+${fmtN(u.length-mx)}</span>`:''}</div>`;}
function objDetail(k,id){const m=$('#main');const c=catOf(k);const me=mt(k,id);const nb=neigh(k,id);const tn=topNav(k,id,nb);const nm=objName(k,id);
 const existe=me||S.vaz[k].has(id);const po=k==='outfits'?S.useO.get(id):null;
 m.innerHTML=`${tn.html}<h1>${c.u} #${id}${nm?' <span class="sub">'+esc(cap(nm))+'</span>':''}</h1>
 <div class="detail"><div>${me?'<div class="panel" id="spr"></div><div id="expw"></div>':`<div class="panel empty">${existe?'Este id existe no dat, mas não tem sprite (vazio).':'Este id não existe no dat.'}</div>`}</div>
 <div>${existe?`<div class="panel" style="margin-bottom:14px"><h2 style="margin:0">Nome</h2><form class="nomear" id="nmf"><input id="nmi" maxlength="80" placeholder="Dê um nome para achar na busca, ex.: ${k==='outfits'?'charizard':'espada de fogo'}" value="${esc(nm)}" autocomplete="off"><button class="primary">Salvar</button></form>${po!=null?`<div class="minis" style="margin-top:12px">${miniPoke(po)}</div>`:''}</div>`:''}
 <div class="panel"><div class="kv"><span>ID</span><span>${id}</span>${nm?`<span>Nome</span><span>${esc(nm)}</span>`:''}${me?`<span>Tamanho</span><span>${me[0]/S.meta.tile}×${me[1]/S.meta.tile} sprite(s) · ${me[0]}×${me[1]} px</span><span>Área útil</span><span>${me[10]-me[8]}×${me[11]-me[9]} px (x ${me[8]}–${me[10]}, y ${me[9]}–${me[11]})</span><span>Quadros</span><span>${me[6]}</span><span>Padrões</span><span>X ${me[3]} · Y ${me[4]} · Z ${me[5]}</span><span>Camadas</span><span>${me[2]}</span>`:''}<span>Exact size</span><span id="exs">…</span></div>
 <h2>Atributos do dat</h2><div id="atr" class="sub">Carregando…</div></div>
 <div class="panel" style="margin-top:14px"><h2 style="margin-top:0">Sprites do Tibia.spr</h2><div id="sps" class="sub">Carregando…</div></div></div></div>`;
 tn.wire();const nf=$('#nmf');if(nf)nf.onsubmit=e=>{e.preventDefault();const v=$('#nmi').value.trim();enviar({acao:'nomear',cat:k,id,nome:v});if(v)S.names[k][id]=v;else delete S.names[k][id];indexar();renderNav();objDetail(k,id);toast(v?'Nome salvo.':'Nome removido.','ok');};
 if(me){$('#spr').appendChild(spriteBox(k,id,220));$('#expw').appendChild(exportPanel(k,id));}fillMinis(m);
 if(existe)loadInfo(k).then(inf=>{if(!$('#atr'))return;const o=inf[id];if(!o){$('#atr').textContent='—';$('#sps').textContent='—';$('#exs').textContent='—';return;}
  $('#atr').className='';$('#atr').innerHTML=attrsHtml(o.a);$('#sps').className='';$('#sps').innerHTML=sprsHtml(o.s);$('#exs').textContent=o.ex?String(o.ex):'—';});
 else{$('#atr').textContent='—';$('#sps').textContent='—';$('#exs').textContent='—';}}
function pokeDetail(i){const p=S.poke[i];const m=$('#main');if(!p){m.innerHTML='<div class="empty">Pokémon não encontrado.</div>';return;}
 const nb=neigh('pokemon',i);const tn=topNav('pokemon',i,nb,p.name);const v=pokeVis(p);const formas=S.poke.filter(x=>x._sp===p._sp&&x.i!==i);
 const evo=p.evolve.map(n=>{const t=S.poke.find(x=>x._n===n);return t?`<a class="chip" href="#/pokemon/${t.i}">${esc(cap(n))}</a>`:`<span class="chip">${esc(cap(n))}</span>`;}).join(' ');
 const itens=[...S.nl.items].filter(([id,n])=>n.includes(p._sp)).slice(0,60).map(([id])=>miniObj('items',id)).join('');
 m.innerHTML=`${tn.html}<h1>${esc(cap(p.name))} <span class="sub">#${esc(p.dex)}</span></h1>
 <div class="chips" style="margin-bottom:14px">${p.type.map(t=>`<span class="chip t-${esc(t)}">${esc(t)}</span>`).join('')}<span class="chip">${cap(p._var)}</span></div>
 <div class="detail"><div><div class="panel" id="spr"></div><div id="expw"></div></div>
 <div><div class="panel"><div class="kv"><span>Pokédex</span><span>${esc(p.dex)}</span><span>Tipo</span><span>${p.type.map(esc).join(' / ')}</span><span>Evolui para</span><span>${evo||'—'}</span></div>
  <h2>Outfits (${p.outfits.length})</h2><div class="minis">${p.outfits.map(o=>miniObj('outfits',o)).join('')}</div>
  ${itens?`<h2>Itens com “${esc(cap(p._sp))}” no nome</h2><div class="minis">${itens}</div>`:''}
  ${formas.length?`<h2>Outras formas (${formas.length})</h2><div class="minis">${formas.map(x=>miniPoke(x.i)).join('')}</div>`:''}</div></div></div>`;
 tn.wire();$('#spr').appendChild(spriteBox(v[0],v[1],220));$('#expw').appendChild(exportPanel(v[0],v[1]));fillMinis(m);}
function sheetPage(k,id){$('#main').innerHTML=`<div class="navrow"><a class="back" onclick="history.back()" title="Voltar (Esc)">‹ Voltar</a></div><h1>Sheet ${esc(catOf(k)?catOf(k).u:k)} #${id}</h1><div class="sub">Formato do Object Builder: colunas = direções (cima, direita, baixo, esquerda); linhas = quadros · células de ${S.meta.tile}px por sprite.</div><div class="sprite" style="padding:20px;overflow:auto"><canvas id="shc" style="image-rendering:pixelated;zoom:2"></canvas></div>`;
 img(sheetUrl(k,id)).then(im=>{const cv=$('#shc'),m=mt(k,id);if(!im||!cv||!m)return;const w=m[0],h=m[1],c=Math.max(1,m[2]*m[3]*Math.max(1,m[5])),ln=c*m[4],q=Math.max(1,m[6]);cv.width=w*c;cv.height=h*m[4]*q;const g=cv.getContext('2d');
  for(let f=0;f<q;f++)for(let l=0;l<ln;l++){const n=f*ln+l;g.drawImage(im,f*w,l*h,w,h,n%c*w,Math.floor(n/c)*h,w,h);}});
 S.kb=e=>{if(!inField(e)&&(e.key==='Escape'||e.key==='Backspace')){e.preventDefault();history.back();}};}
async function searchPage(q){const m=$('#main');const p=parseQ(q);const MX=120;
 m.innerHTML=`<h1>Busca: “${esc(q)}”</h1><div id="sr"><div class="sub">Buscando…</div></div>`;
 if(p.t==='spr')await Promise.all(CATS.map(c=>loadInfo(c.k)));
 if(!$('#sr'))return;
 let o='',tot=0;
 const sec=(k,t,L,mini)=>{tot+=L.length;if(!L.length)return '';return `<h2>${t} (${fmtN(L.length)})${L.length>MX?` · <a class="chip" href="#/${k}" data-q="${esc(q)}" data-k="${k}">ver todos na lista</a>`:''}</h2><div class="minis">${L.slice(0,MX).map(mini).join('')}</div>`;};
 if(p.t==='num'){const n=+p.v;const ex=CATS.filter(c=>mt(c.k,n)||S.vaz[c.k].has(n));tot+=ex.length;
  o+=`<h2>Objetos com o id ${n}</h2><div class="minis">${ex.map(c=>miniObj(c.k,n).replace('#'+n,c.u+' #'+n)).join('')||'<span class="sub">Nenhum</span>'}</div>`;}
 if(p.t==='nome'){
  const P=filtrar('pokemon',p);
  // tudo da mesma espécie (ex.: "dragonite" traz shiny, mega, corrupted…)
  const sp=new Set(P.map(i=>S.poke[i]._sp));const Pall=[...new Set([...P,...S.ids.pokemon.filter(i=>sp.has(S.poke[i]._sp))])];
  o+=sec('pokemon','Pokémon',Pall,miniPoke);
}
 for(const c of CATS){const L=filtrar(c.k,p);if(p.t==='num'&&!L.length)continue;o+=sec(c.k,c.t,L,i=>miniObj(c.k,i));}
 if(!tot)o+=`<div class="panel empty">Nenhum resultado${p.t==='nome'?'. Só dá para buscar por nome o que já tem nome; dê nomes na tela de cada objeto ou importe um arquivo em Clientes':''}.</div>`;
 if(p.t==='spr')o=`<div class="sub">Objetos que usam a sprite ${p.v} do Tibia.spr.</div>`+o;
 $('#sr').innerHTML=o;$('#sr').querySelectorAll('a[data-q]').forEach(a=>a.onclick=()=>{const ls=lsOf(a.dataset.k);ls.q=a.dataset.q;ls.scroll=0;ls.last=null;});fillMinis($('#sr'));}
// ---------- prévia na lateral ----------
// mostra a sprite sob o mouse, animada; ao sair da lista volta para a última marcada ou aberta (fixa)
const PV={k:null,id:null,cat:null,obj:null,fixa:null,st:{play:true},t:null,h:null};
function pvAlvo(k,id){return k==='pokemon'?(S.poke[id]?pokeVis(S.poke[id]):null):[k,id];}
function pvFixar(k,id){PV.fixa=[k,id];pvMostrar(k,id);}
function pvMostrar(k,id){const a=pvAlvo(k,id);if(!a||!mt(a[0],a[1]))return;if(PV.k===k&&PV.id===id)return;
 const [cat,obj]=a,m=mt(cat,obj),d=defPat(cat,m),fr=m[6],box=$('#prev');Object.assign(PV,{k,id,cat,obj});clearInterval(PV.t);
 const st=PV.st={play:PV.st.play,x:d.x,y:d.y,z:0,l:0,f:0};
 if(!box.firstChild){box.innerHTML='<a class="pvs" title="Abrir"><canvas width="204" height="204"></canvas></a><div class="pvn"><b></b><small></small></div><div class="pvb"><button data-a="dir" title="Girar"></button><button data-a="play"></button><button data-a="quadro" title="Próximo quadro">⏭</button></div><div class="pvd"><span>Baixar</span><button data-f="png">PNG</button><button data-f="obd">OBD</button><button data-f="jpeg">JPEG</button></div>';
  box.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.f){baixar(PV.cat,PV.obj,b.dataset.f);return;}const s=PV.st,q=mt(PV.cat,PV.obj);
   if(b.dataset.a==='dir'){s.x=(s.x+1)%q[3];if(s.x===0)s.y=(s.y+1)%q[4];}else if(b.dataset.a==='play')s.play=!s.play;else{s.play=false;s.f=(s.f+1)%q[6];}pvBotoes();PV.draw&&PV.draw();};}
 box.querySelector('.pvs').href='#/'+k+'/'+id;box.querySelector('b').textContent=k===cat?cap(objName(cat,obj))||catOf(cat).u+' #'+obj:keyTitle(k,id);
 box.querySelector('small').textContent=catOf(cat).u+' #'+obj+' · '+m[0]+'×'+m[1]+' px'+(fr>1?' · '+fr+' quadros':'');pvBotoes();pvVisivel();
 const cv=box.querySelector('canvas');PV.draw=null;
 img(sheetUrl(cat,obj)).then(im=>{if(PV.k!==k||PV.id!==id)return;if(!im){cv.getContext('2d').clearRect(0,0,204,204);return;}PV.draw=()=>drawFrame(cv,im,cat,obj,PV.st);PV.draw();
  if(fr>1)PV.t=setInterval(()=>{if(PV.st.play&&!document.hidden&&!$('#prev').hidden){PV.st.f=(PV.st.f+1)%fr;PV.draw();}},Math.max(50,m[7]||150));});}
function pvBotoes(){const q=mt(PV.cat,PV.obj),b=a=>$('#prev').querySelector('[data-a="'+a+'"]');b('dir').textContent=PV.cat==='outfits'?'⟲ Direção':'⟲ Padrão';b('dir').disabled=q[3]*q[4]<2;
 b('play').textContent=PV.st.play&&q[6]>1?'⏸ Pausar':'▶ Animar';b('play').disabled=b('quadro').disabled=q[6]<2;}
// na tela do próprio objeto a sprite já está grande: a prévia some
function pvVisivel(){const p=location.hash.slice(2).split('/');$('#prev').hidden=PV.k==null||(p.length>1&&p[0]!=='busca');}
$('#main').addEventListener('mouseover',e=>{const a=e.target.closest('a[href]'),m=a&&/^#\/(\w+)\/(\d+)$/.exec(a.getAttribute('href'));clearTimeout(PV.h);if(!m||!catOf(m[1]))return;PV.h=setTimeout(()=>pvMostrar(m[1],+m[2]),70);});
$('#main').addEventListener('mouseleave',()=>{clearTimeout(PV.h);if(PV.fixa)pvMostrar(...PV.fixa);});
function route(){stopAnims();S.kb=null;if(ctxEl)ctxEl.style.display='none';
 const hash=location.hash||'#/';const h=decodeURIComponent(hash.slice(2));const parts=h.split('/');const k=parts[0];const id=parts.slice(1).join('/')||null;const m=$('#main');
 const isCat=!!catOf(k);const isDetail=isCat&&id!=null;if(!isDetail&&k!=='sheet')S.origin=hash;
 renderNav(isCat?k:'');if(isDetail){const v=pvAlvo(k,+id);if(v&&mt(v[0],v[1]))PV.fixa=[k,+id],pvMostrar(k,+id);}pvVisivel();m.classList.remove('fill');const saved=S.mainScroll[hash];m.scrollTop=0;
 if(k==='clientes')clientes();else if(!S.ok)clientes();else if(!k)home();else if(k==='busca')searchPage(id||'');else if(k==='sheet')sheetPage(parts[1],+parts[2]);else if(!isCat)home();else if(id==null)listPage(k);
 else if(k==='pokemon')pokeDetail(+id);else objDetail(k,+id);
 if(!isDetail&&saved)m.scrollTop=saved;}
$('#main').addEventListener('scroll',()=>{S.mainScroll[location.hash||'#/']=$('#main').scrollTop;});
$('#gsearch').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.value.trim())location.hash='#/busca/'+encodeURIComponent(e.target.value.trim());else if(e.key==='Escape')e.target.blur();});
addEventListener('keydown',e=>{if(e.key==='/'&&!inField(e)){e.preventDefault();$('#gsearch').focus();$('#gsearch').select();return;}if(S.kb)S.kb(e);});
addEventListener('hashchange',route);
$('#site').onclick=()=>enviar({acao:'site'});
// ---------- clientes ----------
const eu=()=>S.est.clientes.find(c=>c.id===S.est.aberto);
function renderPick(){const c=eu();$('#pick').innerHTML=S.est.clientes.length?`<button title="Trocar de cliente"><b>${esc(c?c.nome:'Escolher cliente')}</b><i>⇅</i></button>`:'';const b=$('#pick button');if(b)b.onclick=()=>{location.hash='#/clientes';};}
function clientes(){const m=$('#main'),L=S.est.clientes;
 m.innerHTML=`<div class="inicio"><div><h1>${L.length?'Seus clientes':'Veja as sprites do seu servidor'}</h1><p>${L.length?'Cada cliente é uma pasta com Tibia.dat e Tibia.spr. O programa só lê os arquivos, nunca altera.':'Escolha o Tibia.dat do cliente. O Tibia.spr precisa estar na mesma pasta. O programa descobre o formato sozinho e só lê os arquivos, nunca altera.'}</p></div>
 ${S.est.erro?`<div class="panel" style="border-color:var(--danger)"><b>Não consegui abrir o cliente.</b><div style="margin-top:4px;color:var(--muted)">${esc(S.est.erro)}</div></div>`:''}
 <div class="go"><button class="primary" id="cAdd">${L.length?'Adicionar cliente':'Escolher Tibia.dat'}</button>${L.length?'':'<button class="btn" id="cEx">Ver com o exemplo</button>'}${S.ok?'<button class="btn" id="cImp">Importar nomes</button><button class="btn" id="cExp">Exportar nomes</button>':''}</div>
 <div class="cli">${L.map(c=>`<div class="it ${c.id===S.est.aberto?'on':''}" data-id="${c.id}"><div class="tx"><b>${esc(c.nome)}</b><small class="${c.existe?'':'ruim'}" title="${esc(c.pasta)}">${c.existe?'':'Arquivos não encontrados: '}${esc(c.pasta)}</small></div>
 ${c.id===S.est.aberto?'<span class="chip">Aberto</span>':'<button class="btn" data-a="usar">Abrir</button>'}<button class="btn" data-a="renomear">Renomear</button><button class="btn" data-a="remover">Tirar da lista</button></div>`).join('')}</div></div>`;
 $('#cAdd').onclick=()=>enviar({acao:'adicionar'});if($('#cEx'))$('#cEx').onclick=()=>enviar({acao:'exemplo'});if(S.ok){$('#cImp').onclick=()=>enviar({acao:'importarNomes'});$('#cExp').onclick=()=>enviar({acao:'exportarNomes'});}
 m.querySelector('.cli').onclick=e=>{const b=e.target.closest('button');if(!b)return;const id=b.closest('.it').dataset.id,c=L.find(x=>x.id===id),a=b.dataset.a;
  if(a==='usar')enviar({acao:a,id});else if(a==='renomear'){const v=prompt('Nome do cliente:',c.nome);if(v&&v.trim())enviar({acao:a,id,nome:v.trim()});}
  else if(confirm(`Tirar "${c.nome}" da lista? Os arquivos do servidor não são apagados.`))enviar({acao:a,id});};}
async function iniciar(){
 for(;;){S.est=await fetch(RAIZ+'estado.json').then(r=>r.json());if(!S.est.carregando)break;
  if(!$('.carga'))$('#main').innerHTML='<div class="carga"><div id="cEt"></div><div class="bb"><i id="cPc"></i></div></div>';$('#cEt').textContent=S.est.etapa+'…';$('#cPc').style.width=S.est.pct+'%';await new Promise(r=>setTimeout(r,200));}
 S.ok=!!S.est.aberto;if(S.ok){D=RAIZ+S.est.aberto+'/';V='?v='+S.est.versao;await loadAll();}
 renderPick();window.__ok=true;route();}
iniciar().catch(e=>{$('#main').innerHTML='<div class="loading">Erro ao carregar os dados: '+esc(e.message)+'</div>';});
