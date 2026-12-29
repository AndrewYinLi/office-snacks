'use strict';
const $ = selector => document.querySelector(selector);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#'+name+'"/></svg>';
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
  t.hidden = false;
  t.replaceChildren(el('strong','',item.brand), item.flavor);
  const x = Math.min(innerWidth - t.offsetWidth - 8, Math.max(8,box.left + (box.width-t.offsetWidth)/2));
  const y = box.top > t.offsetHeight+15 ? box.top-t.offsetHeight-8 : box.bottom+8;
  t.style.left = x+'px';
  t.style.top = y+'px';
}
function hideTip() { $('#tooltip').hidden = true; }
function snack(item, tier) {
  const node = button('', 'snack', () => choose(item));
  node.setAttribute('aria-label',itemName(item)+(tier?', '+tierName(tier):''));
  node.dataset.id = item.id;
  node.append(photo(item));
  node.onpointerenter = e => {if(e.pointerType === 'mouse') tip(item,node);};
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
  $('#instruction').textContent = sorted()===snacks.length ? 'All sorted! Share your list or select a snack to move it.' :
    matchMedia('(pointer: coarse), (max-width: 900px)').matches ? 'Tap a snack to choose its tier.' : 'Drag a snack to a tier or click it to rate.';
}
function rate(item,tier,focus=false) {
  const old = data.ranks[item.id];
  if (old === tier) return;
  delete data.ranks[item.id];
  if(tier) data.ranks[item.id]=tier;
  save();
  render();
  if(focus) document.querySelector('[data-id="'+item.id+'"]')?.focus({preventScroll:true});
  if(sorted()===snacks.length && !old) say('All 29 sorted! Your tier list is ready.');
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
window.addEventListener('scroll',hideTip);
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
$('#how').onclick=()=>{
  show('How it works');
  const list=el('ol','help');
  for (const text of [
    'Pick a snack from the shelf or use the plus sign in a tier.',
    'S is your favorite. A through D go from great to disappointing, and F is your least favorite. Use “Haven’t tried” for the ones you still need to taste.',
    'Select any ranked snack to change its tier or put it back on the shelf.',
    'Your draft stays in this browser. Share publishes a copy that anyone with the site link can see under Office lists.'
  ])list.append(el('li','',text));
  body.append(list,button('Got it','btn yellow',closeModal));
};
$('#reset-list').onclick=()=>{
  if(!sorted())return say('The shelf is already full.');
  show('Reset your list?');
  body.append(el('p','','Put all snacks back on the shelf. Your name and any published list will stay as they are.'));
  const row=el('div','button-row');
  row.append(button('Cancel','btn',closeModal),button('Reset list','btn coral',()=>{
    data.ranks={};save();render();closeModal();say('All snacks are back on the shelf.');
  }));
  body.append(row);
};

function nameForm(shareAfter=false) {
  show(shareAfter?'Name your list':'Your name');
  body.append(el('p','',shareAfter?'Choose the name that will appear with your list. You can review it before publishing.':'Your name stays in this browser until you publish a list.'));
  const form=el('form');
  const fields=el('div','fields');
  for(const field of ['first','last']){
    const label=el('label','',field==='first'?'First name':'Last name');
    const input=el('input');
    Object.assign(input,{name:field, required:true, maxLength:35, autocomplete:field==='first'?'given-name':'family-name',value:data[field]});
    input.pattern='.*\\S.*';
    label.append(input);
    fields.append(label);
  }
  const submit=button(shareAfter?'Continue':'Save name','btn yellow');
  submit.type='submit';
  form.append(fields,submit);
  form.onsubmit=e=>{
    e.preventDefault();
    const val=new FormData(form);
    data.first=val.get('first').trim();
    data.last=val.get('last').trim();
    save();
    render();
    if(shareAfter)share();
    else closeModal();
  };
  body.append(form);
  if(fullName(data) && !shareAfter){
    body.append(button('Clear name','text-btn',()=>{
      data.first='';data.last='';save();render();closeModal();
      if(data.published)say('Your published name stays until you update or remove the list.');
    }));
  }
  form.querySelector('input').focus();
}
$('#name').onclick=()=>nameForm();
const shareUrl = id => location.origin+location.pathname+'#list/'+id;
async function api(path='', opts) {
  const response=await fetch('/api/lists'+path,opts);
  if(!response.headers.get('content-type')?.includes('application/json')) throw new Error('Sharing is unavailable right now. Your draft is unchanged.');
  const result=await response.json();
  if(!response.ok) throw new Error(result.error || 'Could not load this list.');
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
function draft() {return {first:data.first,last:data.last,ranks:data.ranks};}
async function publish(btn) {
  if(!data.publicId){
    data.publicId=crypto.randomUUID();
    data.editKey=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  }
  if(!save())throw new Error('Allow site storage to keep your edit key before publishing.');
  const payload=JSON.stringify(draft());
  await api('/'+data.publicId,{method:'PUT',headers:{'Content-Type':'application/json','X-Edit-Key':data.editKey},body:payload});
  data.published=payload;
  save();
  if(btn.isConnected)share(true);
}
function unpublish() {
  show('Remove your public list?');
  body.append(el('p','','Your link will stop working and the list will leave Office lists. Your draft stays on this device.'));
  const row=el('div','button-row');
  row.append(button('Cancel','btn',()=>share()),action('Remove list','btn coral',null,async btn=>{
    await api('/'+data.publicId,{method:'DELETE',headers:{'X-Edit-Key':data.editKey}});
    delete data.publicId;delete data.editKey;delete data.published;
    save();
    if(btn.isConnected){closeModal();say('Public list removed.');}
  }));
  body.append(row);
}
function share(done=false) {
  const current=JSON.stringify(draft())===data.published;
  if(sorted() && !fullName(data) && !data.published)return nameForm(true);
  show(done?'List published!':current?'Your public list':'Share your list');
  if(!sorted()){
    body.append(el('p','','Pick at least one snack from the shelf before you share your list.'),
      button('Back to shelf','btn yellow',closeModal));
  } else {
    body.append(el('p','byline',[fullName(data),summary(sorted())].filter(Boolean).join(' · ')));
    body.append(el('p','',current?'Anyone with the site address can view your name and ratings in Office lists.':
      'Publishing makes your first name, last name and ratings visible to anyone with the site address.'));
    body.append(el('p','small','Use this browser to update or remove your list. Clearing site data removes your editing access.'));
    if(!fullName(data))body.append(button('Set name to publish','btn coral',()=>nameForm(true),'user'));
    else if(!current)body.append(action(data.published?'Publish changes':'Publish list','btn coral','share',publish));
  }
  if(data.published){
    const row=el('div','button-row');
    row.append(copyButton(data.publicId),button('View public list','btn',()=>viewList(data.publicId)));
    body.append(row);
  }
  const extra=el('div','button-row');
  if(sorted())extra.append(download(data));
  if(data.published)extra.append(button('Remove public list','text-btn',unpublish));
  body.append(extra);
}
$('#share-list').onclick=()=>share();

async function gallery() {
  const label=show('Office lists',true);
  const list=el('div','gallery');
  const more=button('Load more','btn',nextPage);
  const state=el('p','','Loading lists…');
  let cursor='';
  body.append(list,state);
  async function nextPage() {
    more.remove();
    state.textContent='Loading lists…';
    try{
      const result=await api(cursor?'?cursor='+encodeURIComponent(cursor):'');
      if(!label.isConnected)return;
      for(const entry of result.lists){
        const row=button('','person',()=>viewList(entry.id,entry));
        const sort=Object.keys(entry.ranks).sort((a,b)=>tiers.indexOf(entry.ranks[a])-tiers.indexOf(entry.ranks[b]));
        const text=el('span','person-name');
        text.append(el('strong','',fullName(entry)),el('span','small',summary(sort.length)));
        row.append(text);
        for(const id of sort.slice(0,4))if(product(id))row.append(photo(product(id)));
        list.append(row);
      }
      cursor=result.next;
      state.textContent='';
      if(cursor)body.append(more);
      if(!list.children.length){
        list.append(el('img','empty-logo'));
        list.firstChild.src='assets/snack.svg';
        list.firstChild.alt='';
        state.textContent='No shared lists yet. Publish yours to start the office ranking.';
        body.append(button(sorted()?'Share my list':'Pick a snack','btn yellow',()=>sorted()?share():closeModal()));
      }
    }catch(err){
      if(label.isConnected){state.textContent=err.message;more.textContent='Try again';body.append(more);}
    }
  }
  await nextPage();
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
    row.append(button('Office lists','btn',gallery,'group'),copyButton(entry.id),download(entry));
    body.append(el('p','',summary(Object.keys(entry.ranks).length)),board,row,button('Back to my shelf','text-btn',closeModal));
  }catch(err){
    if(label.isConnected){
      label.textContent='Can’t open this list';
      errorNote(err);
      body.append(button('Browse office lists','btn yellow',gallery));
    }
  }
}
$('#community').onclick=gallery;
function route() {
  if(location.hash.startsWith('#list/'))viewList(location.hash.slice(6));
}
window.addEventListener('hashchange',route);
window.addEventListener('storage',e=>{if(e.key===key && !modal.open){load();render();}});
load();
render();
route();
