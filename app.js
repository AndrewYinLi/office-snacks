'use strict';
const $ = selector => document.querySelector(selector);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};
const icon = name => '<svg class="icon" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><use href="#'+name+'"/></svg>';
const colors = {S:'#ff8682', A:'#ffb276', B:'#ffe074', C:'#9cdda7', D:'#90cbf8', F:'#c6adef', N:'#e3ded5'};
const tiers = Object.keys(colors);
const tierName = tier => tier === 'N' ? 'Haven’t tried' : tier+' tier';
const fullName = ({first,last}) => [first,last].filter(Boolean).join(' ');
const itemName = s => s.brand+' · '+s.flavor;
const product = id => snacks.find(s => s.id === id);
const image = s => 'assets/products/'+s.id+'.webp';
const key = 'snackrank.v1';
const modal = $('#modal');
const body = $('#body');
let data = {first:'', last:'', ranks:{}};
let timer = 0, drag = null, hover = null;

function say(message) {
  clearTimeout(timer);
  $('#status').textContent = message;
  timer = setTimeout(() => $('#status').textContent = '', 2800);
}
function save() {
  try { localStorage.setItem(key, JSON.stringify(data)); return true; }
  catch { say('Enable site storage to keep your list.'); return false; }
}
function load() {
  try {
    const result = JSON.parse(localStorage.getItem(key));
    if (result && typeof result.first === 'string' && typeof result.last === 'string') {
      data = {...result, ranks: Object.fromEntries(Object.entries(result.ranks)
        .filter(([id,tier]) => product(id) && tiers.includes(tier)))};
      if (data.auto === undefined) {
        const {first,last,ranks,published,publicId,editKey}=data;
        data.auto=Boolean(publicId && editKey && published===JSON.stringify({first,last,ranks}));
      }
    }
  } catch { say('Draft storage is unavailable in this browser.'); }
}
const sorted = () => Object.keys(data.ranks).length;
const summary = n => n+' of '+snacks.length+' sorted';
function button(text, cls, run, glyph) {
  const btn = el('button', cls);
  if (glyph) btn.innerHTML = icon(glyph);
  btn.append(text);
  btn.type = 'button';
  btn.onclick = run;
  return btn;
}
function photo(item) {
  const img = el('img');
  img.src = image(item);
  img.alt = '';
  img.draggable = false;
  return img;
}
function tip(item, node) {
  if (drag || modal.open) return;
  const box = node.getBoundingClientRect(), t = $('#tooltip');
  if (!t.hidden && t.dataset.item === item.id) return;
  t.dataset.item = item.id;
  t.replaceChildren(el('strong','',item.brand), item.flavor);
  t.hidden = false;
  const x = Math.min(innerWidth - t.offsetWidth - 8, Math.max(8,box.left + (box.width-t.offsetWidth)/2));
  // Keep the label clear of the navigation, including keyboard focus on row one.
  const minY = Math.max(8, $('header').getBoundingClientRect().bottom + 8);
  const above = box.top - t.offsetHeight - 8;
  const y = above >= minY ? above : Math.max(minY, box.bottom + 8);
  if (y + t.offsetHeight > innerHeight) return hideTip();
  t.style.left = x+'px';
  t.style.top = y+'px';
}
function hideTip() { $('#tooltip').hidden = true; }
function snack(item, tier) {
  const node = button('', 'snack', () => choose(item));
  node.setAttribute('aria-label',itemName(item)+(tier?', '+tierName(tier):''));
  node.dataset.id = item.id;
  node.append(photo(item));
  // Enter can fire as the shelf appears beneath an idle cursor.
  node.onpointermove = e => {
    if (e.pointerType === 'mouse' && !e.buttons && (e.movementX || e.movementY)) tip(item,node);
  };
  node.onfocus = () => {if(node.matches(':focus-visible')) tip(item,node);};
  node.onblur = node.onpointerleave = hideTip;
  node.onpointerdown = e => beginDrag(e,item,node);
  return node;
}
function drawBoard(board,ranks,readOnly=false) {
  board.replaceChildren();
  for (const tier of tiers) {
    const row = el('div','tier');
    row.dataset.tier = tier;
    row.style.setProperty('--color', colors[tier]);
    const label = el('div','letter'+(tier==='N'?' untried':''), tier==='N'?tierName(tier):tier);
    const drop = el('div','drop');
    for (const [id,t] of Object.entries(ranks)) {
      const item = product(id);
      if (!item || t!==tier) continue;
      if (!readOnly) drop.append(snack(item,tier));
      else {
        const cell = el('div','rated-item');
        cell.append(photo(item),el('span','',itemName(item)));
        drop.append(cell);
      }
    }
    if (!readOnly && sorted()<snacks.length) {
      const plus = button('','add',()=>pick(tier),'add');
      plus.setAttribute('aria-label','Add snack to '+tierName(tier));
      drop.append(plus);
    }
    row.append(label,drop);
    board.append(row);
  }
}
function render() {
  hideTip();
  const name = fullName(data);
  $('#name span').textContent = name || 'Set name';
  $('#name').setAttribute('aria-label', name?'Edit name, '+name:'Set name');
  const shelves = $('.shelves');
  shelves.replaceChildren();
  const sizes = {
    top:[86,86,94,76,76,82,82,78,89,89,89,89,89],
    middle:[81,79,86,88,82,77,86,82],
    bottom:[87,89,89,86,86,89,89,84]
  };
  for(const row of ['top','middle','bottom']) {
    const frame = el('div','shelf-row');
    const rack = el('div','rack '+row);
    const items = snacks.filter(s=>s.row===row);
    rack.style.setProperty('--slots',items.length);
    items.forEach((s,i) => {
      const node = data.ranks[s.id] ? el('span','space') : snack(s);
      node.style.setProperty('--height',sizes[row][i]+'%');
      node.style.setProperty('--tilt',[-2,1,-1.5,0,1.5,-1,2,0][i%8]+'deg');
      rack.append(node);
    });
    frame.append(rack,el('div','beam'));
    shelves.append(frame);
  }
  drawBoard($('#board'),data.ranks);
  $('#fill').style.width = sorted()/snacks.length*100+'%';
  $('#count').textContent = summary(sorted());
  syncStatus();
}
function rate(item,tier,focus=false) {
  const old = data.ranks[item.id];
  if (old === tier) return;
  delete data.ranks[item.id];
  if(tier) data.ranks[item.id]=tier;
  publisher.change();
  render();
  if(focus) document.querySelector('[data-id="'+item.id+'"]')?.focus({preventScroll:true});
  if(!data.auto && sorted()===1 && !old) say('Set your name to publish your ratings.');
  else if(sorted()===snacks.length && !old) say('All 29 sorted! Your tier list is ready.');
  else if(matchMedia('(max-width: 900px)').matches) say(item.brand+' · '+(tier?tierName(tier):'Back on the shelf'));
}
function beginDrag(e,item,node) {
  if (!e.isPrimary || e.button!==0 || drag || modal.open) return;
  if (e.pointerType==='touch' && matchMedia('(max-width: 900px)').matches) return;
  node.setPointerCapture(e.pointerId);
  drag = {id:e.pointerId,item,node,x:e.clientX,y:e.clientY};
  hideTip();
}
function move(e) {
  if (!drag || e.pointerId!==drag.id) return;
  const {clientX:x,clientY:y} = e;
  if (!drag.ghost && Math.hypot(x-drag.x,y-drag.y)<6) return;
  if (!drag.ghost) {
    drag.ghost = photo(drag.item);
    drag.ghost.id='ghost';
    document.body.append(drag.ghost);
    document.body.classList.add('is-dragging');
    drag.node.classList.add('dragging');
  }
  Object.assign(drag.ghost.style,{left:x+'px',top:y+'px'});
  const target = document.elementFromPoint(x,y)?.closest('#board .tier,#shelf');
  if(hover!==target) {
    hover?.classList.remove('target');
    hover = target;
    hover?.classList.add('target');
  }
}
function endDrag(e,cancel=false) {
  if(!drag || (e?.pointerId!==undefined && drag.id!==e.pointerId)) return;
  const {node,item,ghost} = drag;
  drag=null;
  if(!ghost) return;
  ghost.remove();
  node.classList.remove('dragging');
  document.body.classList.remove('is-dragging');
  const target=hover;
  hover?.classList.remove('target');
  hover=null;
  node.onclick=null;
  setTimeout(()=>{node.onclick=()=>choose(item);},0);
  if (!cancel && target) rate(item,target.dataset.tier);
}
window.addEventListener('pointermove',move);
window.addEventListener('pointerup',e=>endDrag(e));
window.addEventListener('pointercancel',e=>endDrag(e,true));
window.addEventListener('blur',()=>endDrag(null,true));
for(const event of ['scroll','resize','blur','pagehide']) window.addEventListener(event,hideTip);
window.addEventListener('keydown',e=>{if(e.key==='Escape')endDrag(null,true);});

function show(title,wide=false) {
  hideTip();
  body.replaceChildren();
  modal.classList.toggle('wide',wide);
  const heading=el('h2','',title);
  heading.id='title';
  body.append(heading);
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
  $('.close').focus({preventScroll:true});
  return heading;
}
function closeModal(){ modal.close(); }
$('.close').onclick=closeModal;
modal.onclick=e=>{
  const r=modal.getBoundingClientRect();
  if(e.target===modal && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeModal();
};
modal.onclose=()=>{
  if(location.hash.startsWith('#list/'))history.replaceState(null,'',location.pathname+location.search);
};
function choose(item) {
  show(item.brand);
  const hero=el('div','hero'+(item.row==='top'&&!/^(solely|chomps)/.test(item.id)?' bar':''));
  hero.append(photo(item));
  body.prepend(hero);
  body.append(el('p','flavor',item.flavor));
  const choices=el('div','choices');
  const selected=data.ranks[item.id];
  for(const tier of tiers) {
    const opt=button(tier==='N'?tierName(tier):tier,'choice',()=>{
      closeModal(); rate(item,tier,true);
    });
    opt.setAttribute('aria-label',tierName(tier));
    opt.setAttribute('aria-pressed',tier===selected);
    opt.style.backgroundColor=colors[tier];
    choices.append(opt);
  }
  body.append(choices);
  if(selected)body.append(button('Return to shelf','text-btn',()=>{closeModal();rate(item,null,true);},'reset'));
  choices.firstElementChild.focus({preventScroll:true});
}
function pick(tier) {
  show('Add to '+tierName(tier),true);
  const list=el('div','pick-grid');
  for(const item of snacks.filter(s=>!data.ranks[s.id])) {
    const b=button('','pick',()=>{closeModal();rate(item,tier,true);});
    b.append(photo(item),el('strong','',item.brand),el('span','',item.flavor));
    list.append(b);
  }
  body.append(list);
}
$('#reset-list').onclick=()=>{
  if(!sorted())return say('The shelf is already full.');
  show('Reset your list?');
  const detail = data.auto ? ' This also removes your public ratings. Your next rating will be public.' : '';
  body.append(el('p','','Put all snacks back on the shelf and keep your name.' + detail));
  const row=el('div','button-row');
  row.append(button('Cancel','btn',closeModal),button('Reset list','btn coral',()=>{
    data.ranks={};
    publisher.change();
    render();
    closeModal();
  }));
  body.append(row);
};

function syncStatus(failure=publisher.error) {
  const status=$('#sync');
  status.replaceChildren();
  if(failure){
    const retry=button('Retry','retry',()=>publisher.flush());
    retry.title=failure;
    retry.setAttribute('aria-label',failure+' Retry');
    status.append(retry);
  }else if(data.pending) status.textContent=data.removing?'Removing…':'Updating…';
  else if(data.auto && data.published) status.append(el('span','live','Public'));
  else if(data.auto) status.textContent='Auto-publish on';
  else if(sorted()) status.textContent='Private';
  const detail=body.querySelector('.sync-detail');
  if(detail){
    detail.replaceChildren();
    if(failure)detail.append(failure,' ',button('Retry','retry',()=>publisher.flush()));
    else if(data.pending)detail.append('Updating…');
  }
  const link=body.querySelector('.my-link');
  if(link)link.replaceChildren(...(data.published && !data.removing ? [copyButton(data.publicId)] : []));
}
const publisher=createPublisher({
  read:()=>data, write:save, request:api, notify:syncStatus,
  exclusive: work=>navigator.locks ? navigator.locks.request(key, work) : work()
});
const shareUrl = id => location.origin+location.pathname+'#list/'+id;
async function api(path='', opts) {
  const url=path==='/votes'?'/api/votes':'/api/lists'+path;
  const response=await fetch(url,opts);
  if(!response.headers.get('content-type')?.includes('application/json')) throw new Error('Lists are temporarily unavailable.');
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error || 'Could not load this list.'),{status:response.status});
  return result;
}
function errorNote(err) {
  body.querySelector('.error')?.remove();
  const message=el('p','error',err.message==='Failed to fetch'?'Check your connection and try again.':err.message);
  message.setAttribute('role','alert');
  body.append(message);
}
function action(text, cls, glyph, run) {
  const btn=button(text,cls,async()=>{
    btn.disabled=true;
    try {await run(btn);}
    catch(err){if(btn.isConnected)errorNote(err);}
    finally{btn.disabled=false;}
  },glyph);
  return btn;
}
function download(list) {
  return action('Download PNG','text-btn','download',()=>downloadTierList({
    name:fullName(list), ranks:list.ranks, items:snacks, colors
  }));
}
function copyButton(id) {
  return action('Copy link','btn yellow','copy',async btn=>{
    const url=shareUrl(id);
    try {
      await navigator.clipboard.writeText(url);
      btn.innerHTML=icon('check')+'Copied!';
      setTimeout(()=>btn.innerHTML=icon('copy')+'Copy link',2100);
    } catch {
      body.querySelector('.manual-url')?.remove();
      const input=el('input','manual-url');
      input.readOnly=true;
      input.setAttribute('aria-label','Share link');
      input.value=url;
      body.append(input);
      input.select();
    }
  });
}
function clearName() {
  const clear=()=>{
    data.first='';
    data.last='';
    data.auto=false;
    if(data.publicId)data.removing=true;
    publisher.change();
    render();
    closeModal();
  };
  if(!data.publicId)return clear();
  show('Remove your public list?');
  body.append(el('p','','This clears your name, stops automatic publishing and disables your link. Your ratings stay on this device.'));
  const row=el('div','button-row');
  row.append(button('Cancel','btn',()=>gallery(true)),button('Remove list','btn coral',clear));
  body.append(row);
}

function profile(panel, editing, focus) {
  panel.replaceChildren();
  const actions=el('div','profile-actions');
  const link=el('div','my-link');
  const feedback=el('div','sync-detail');
  feedback.setAttribute('role','status');
  if(editing || !data.auto){
    const form=el('form','profile-form');
    for(const field of ['first','last']){
      const label=el('label','',field==='first'?'First name':'Last name');
      const input=el('input');
      Object.assign(input,{name:field, required:true, maxLength:35, autocomplete:field==='first'?'given-name':'family-name',value:data[field]});
      input.pattern='.*\\S.*';
      label.append(input);
      form.append(label);
    }
    const submit=button('Save name','btn yellow');
    submit.type='submit';
    form.append(submit);
    form.onsubmit=e=>{
      e.preventDefault();
      const val=new FormData(form);
      data.first=val.get('first').trim();
      data.last=val.get('last').trim();
      data.auto=true;
      delete data.removing;
      publisher.change();
      render();
      if(focus && !publisher.error)closeModal();
      else profile(panel,false,false);
    };
    const notice=el('p','small','Save your name to publish ratings automatically. Anyone with the site link can see your name and ratings.');
    notice.id='notice';
    form.setAttribute('aria-describedby','notice');
    panel.append(form,notice);
    if(fullName(data)||data.published)actions.append(button(data.publicId?'Remove public list':'Clear name','text-btn',clearName));
    if(focus)form.querySelector('input').focus({preventScroll:true});
  } else {
    const summaryRow=el('div','profile-head');
    const who=el('div','person-name');
    who.append(el('strong','',fullName(data)),el('span','small','My list · '+summary(sorted())));
    summaryRow.append(who,button('Edit name','text-btn',()=>profile(panel,true,true)),link);
    panel.append(summaryRow);
  }
  if(!link.parentNode)actions.prepend(link);
  if(sorted())actions.append(download(data));
  panel.append(feedback,actions);
  syncStatus();
}

async function gallery(editing=false) {
  const label=show('Coworkers’ lists',true);
  const mine=el('section','mine');
  mine.setAttribute('aria-label','My list');
  const list=el('div','gallery');
  const more=button('Load more','btn',nextPage);
  const state=el('p','small','Loading lists…');
  let cursor='';
  body.append(mine,list,state);
  profile(mine,editing,editing);
  async function nextPage() {
    more.remove();
    state.textContent='Loading lists…';
    try{
      const result=await api(cursor?'?cursor='+encodeURIComponent(cursor):'');
      if(!label.isConnected)return;
      for(const entry of result.lists){
        if(entry.id===data.publicId)continue;
        const row=button('','person',()=>viewList(entry.id,entry));
        const sort=Object.keys(entry.ranks).sort((a,b)=>tiers.indexOf(entry.ranks[a])-tiers.indexOf(entry.ranks[b]));
        const text=el('span','person-name');
        text.append(el('strong','',fullName(entry)),el('span','small',summary(sort.length)));
        row.append(text);
        for(const id of sort.slice(0,4))if(product(id))row.append(photo(product(id)));
        list.append(row);
      }
      cursor=result.next;
      state.textContent=list.children.length || cursor?'':'No other lists yet.';
      if(cursor)body.append(more);
    }catch(err){
      if(label.isConnected){state.textContent=err.message;more.textContent='Try again';body.append(more);}
    }
  }
  await nextPage();
}

async function averages() {
  const label=show('Office averages',true);
  const legend=el('div','legend');
  for (const [score,tier] of scoreTiers.entries()) {
    const chip=el('span','',tier+' = '+score);
    chip.style.backgroundColor=colors[tier];
    legend.prepend(chip);
  }
  const state=el('p','small','Loading ratings…');
  body.append(legend,el('p','small','Grades round to the nearest tier, with ties rounded up. “Haven’t tried” and missing ratings don’t count.'),state);
  try {
    if(data.pending)await publisher.flush();
    const {votes}=await api('/votes');
    if(!label.isConnected)return;
    const list=el('ol','score-list');
    for(const {item,mean,count,grade} of officeScores(snacks,votes)){
      const row=el('li','score');
      const title=el('div','person-name');
      title.append(el('strong','',item.brand),el('span','small',item.flavor));
      const stats=el('div','stats');
      if(count)stats.append(el('strong','',mean.toFixed(2)+' / 5'),el('span','small',count+(count===1?' rating':' ratings')));
      else stats.append(el('span','small','Unrated'));
      const badge=el('span','grade',grade||'–');
      badge.style.backgroundColor=colors[grade||'N'];
      row.append(photo(item),title,stats,badge);
      list.append(row);
    }
    state.replaceWith(list);
  } catch {
    if(label.isConnected)state.replaceWith(el('p','error','Couldn’t load ratings.'),button('Retry','btn yellow',averages));
  }
}
async function viewList(id,cached) {
  const label=show('Opening list…',true);
  try{
    const entry=cached || await api('/'+encodeURIComponent(id));
    if(!label.isConnected)return;
    label.textContent=fullName(entry);
    const board=el('div','mini-board');
    drawBoard(board,entry.ranks,true);
    const row=el('div','button-row');
    row.append(button('Coworkers’ lists','btn',()=>gallery(),'group'),copyButton(entry.id),download(entry));
    body.append(el('p','',summary(Object.keys(entry.ranks).length)),board,row,button('Back to my shelf','text-btn',closeModal));
  }catch(err){
    if(label.isConnected){
      label.textContent='Can’t open this list';
      errorNote(err);
      body.append(button('Browse coworkers’ lists','btn yellow',()=>gallery()));
    }
  }
}
$('#name').onclick=()=>gallery(true);
$('#community').onclick=()=>gallery();
$('#averages').onclick=averages;
function route() {
  if(location.hash.startsWith('#list/'))viewList(location.hash.slice(6));
}
window.addEventListener('hashchange',route);
window.addEventListener('storage',e=>{if(e.key===key && e.newValue){load();render();}});
window.addEventListener('online',publisher.flush);
window.addEventListener('pageshow',e=>{if(e.persisted){load();render();publisher.flush();}});
load();
render();
publisher.flush();
route();
