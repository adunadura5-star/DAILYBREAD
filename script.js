// script.js — single-file app logic for verses/prayers site
// Features:
// - loads verses.json / prayers.json
// - picks Verse of the Day deterministically by date
// - verse slider (autoplay adjustable)
// - search across verses
// - favorites (localStorage)
// - show prayers, add prayer request (optionally public locally)
// - modal for favorites and prayer printing

// ---------------- Helpers ----------------
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

function fetchJSON(url){ return fetch(url, {cache:'no-store'}).then(r=>r.json()); }
function formatDate(d=new Date()){ return d.toLocaleDateString(); }
function uid(prefix='id'){ return prefix + Math.floor(Math.random()*1e9).toString(36); }

// ---------------- App State ----------------
let VERSES = [];
let PRAYERS = [];
let sliderIndex = 0;
let sliderTimer = null;
let sliderDelay = 4000;
let sliderAutoplay = true;

// favorites store
const FAVORITES_KEY = 'tri_favs';
function loadFavs(){ try{ return JSON.parse(localStorage.getItem(FAVORITES_KEY))||[] }catch(e){return[]} }
function saveFavs(list){ localStorage.setItem(FAVORITES_KEY, JSON.stringify(list)) }

// ---------------- Render functions ----------------
async function initApp(){
  [VERSES, PRAYERS] = await Promise.all([fetchJSON('verses.json'), fetchJSON('prayers.json')]);
  setupVerseOfDay();
  buildSlider();
  renderPrayers(0,6);
  setupSearch();
  setupFavoritesUI();
  setupPrayerForm();
  setupSliderControls();
}

function setupVerseOfDay(){
  if(!VERSES.length) return;
  // deterministic index by date (so same verse all visitors get same verse)
  const today = new Date();
  const start = new Date(2025,0,1);
  const diff = Math.floor((today - start) / (1000*60*60*24));
  const idx = Math.abs(diff) % VERSES.length;
  const v = VERSES[idx];
  $('#voday .verse-text').textContent = v.text;
  $('#voday .verse-ref').textContent = `— ${v.ref}`;
  $('#favToday').onclick = ()=>toggleFavorite(v);
  $('#shareToday').onclick = ()=>navigator.share ? navigator.share({title:v.ref,text:v.text}) : alert('Share: ' + v.ref + ' — ' + v.text);
}

function buildSlider(){
  const container = $('#slidesContainer');
  container.innerHTML = '';
  VERSES.slice(0,12).forEach((v,i)=>{
    const div = document.createElement('div');
    div.className='slide';
    div.dataset.idx=i;
    div.innerHTML = `<p style="font-weight:600">${v.ref}</p><p class="muted">${v.text}</p>
      <div style="margin-top:.5rem"><button class="btn small" data-idx="${i}">Save</button></div>`;
    container.appendChild(div);
  });
  // attach save buttons
  $$('.slide .btn').forEach(b=>b.addEventListener('click', e=>{
    const i = parseInt(e.target.dataset.idx,10);
    toggleFavorite(VERSES[i]);
  }));
  if(sliderAutoplay) startSlider();
}

function startSlider(){
  stopSlider();
  sliderTimer = setInterval(()=>{ nextSlide() }, sliderDelay);
}
function stopSlider(){ if(sliderTimer) { clearInterval(sliderTimer); sliderTimer=null; } }
function nextSlide(){ const slides = $$('.slide'); sliderIndex = (sliderIndex+1)%slides.length; slides[sliderIndex].scrollIntoView({behavior:'smooth',inline:'center'}); }
function prevSlide(){ const slides = $$('.slide'); sliderIndex = (sliderIndex-1+slides.length)%slides.length; slides[sliderIndex].scrollIntoView({behavior:'smooth',inline:'center'}); }

function setupSliderControls(){
  $('#prevSlide').onclick = ()=>{ stopSlider(); prevSlide(); if(sliderAutoplay) startSlider(); };
  $('#nextSlide').onclick = ()=>{ stopSlider(); nextSlide(); if(sliderAutoplay) startSlider(); };
  $('#sliderSpeed').oninput = (e)=>{ sliderDelay = parseInt(e.target.value,10); if(sliderAutoplay) startSlider() };
  $('#autoplay').onchange = (e)=>{ sliderAutoplay = e.target.checked; if(sliderAutoplay) startSlider(); else stopSlider(); };
}

function setupSearch(){
  $('#searchBtn').onclick = performSearch;
  $('#searchInput').addEventListener('keydown', e=>{ if(e.key==='Enter') performSearch() });
}
function performSearch(){
  const q = $('#searchInput').value.trim().toLowerCase();
  const out = $('#searchResults');
  out.innerHTML = '';
  if(!q){ out.innerHTML = '<li class="muted">Type a word or reference to search verses.</li>'; return; }
  const results = VERSES.filter(v=> (v.text + ' ' + v.ref).toLowerCase().includes(q) ).slice(0,30);
  if(!results.length){ out.innerHTML = '<li class="muted">No matches found.</li>'; return; }
  results.forEach(v=>{
    const li = document.createElement('li');
    li.innerHTML = `<strong>${v.ref}</strong><div class="muted">${v.text}</div><div style="margin-top:.3rem"><button class="btn small">Save</button> <button class="btn small outline">Read</button></div>`;
    li.querySelector('.btn').addEventListener('click', ()=>toggleFavorite(v));
    out.appendChild(li);
  });
}

function renderPrayers(offset=0,count=6){
  const list = $('#prayersList');
  list.innerHTML = '';
  const slice = PRAYERS.slice(offset, offset+count);
  slice.forEach(p=>{
    const d = document.createElement('div');
    d.className='prayer-card';
    d.innerHTML = `<h4>${p.title}</h4><p class="muted">${p.theme || ''}</p><p>${p.text.substring(0,220)}${p.text.length>220?'...':''}</p>
      <div style="margin-top:.5rem"><button class="btn small">Open</button></div>`;
    d.querySelector('.btn').addEventListener('click', ()=>openPrayerModal(p));
    list.appendChild(d);
  });
  $('#morePrayers').onclick = ()=>{ renderPrayers(offset+count,count) };
}

function openPrayerModal(p){
  const modal = createModal(`<h3>${p.title}</h3><p class="muted">${p.theme || ''} • ${p.ref||''}</p><p style="margin-top:.5rem">${p.text}</p>`, 'Close');
  // add print button
  const printBtn = document.createElement('button'); printBtn.className='btn outline'; printBtn.textContent='Print';
  printBtn.onclick = ()=>printContent(p.title + '\n\n' + p.text);
  modal.querySelector('.modal-footer').appendChild(printBtn);
}

function createModal(htmlContent, closeText='Close'){
  const modal = document.createElement('div'); modal.className='modal'; modal.setAttribute('aria-hidden','false');
  const content = document.createElement('div'); content.className='modal-content';
  const close = document.createElement('button'); close.className='modal-close'; close.innerHTML='✕';
  close.onclick = ()=>modal.remove();
  content.appendChild(close);
  const body = document.createElement('div'); body.innerHTML = htmlContent;
  content.appendChild(body);
  const foot = document.createElement('div'); foot.className='modal-footer'; foot.style.marginTop='.75rem;display:flex;gap:.5rem;justify-content:flex-end';
  const closeBtn=document.createElement('button'); closeBtn.className='btn'; closeBtn.textContent=closeText; closeBtn.onclick=()=>modal.remove();
  foot.appendChild(closeBtn);
  content.appendChild(foot);
  modal.appendChild(content);
  document.body.appendChild(modal);
  return content;
}

function printContent(text){
  const w = window.open('','print','width=600,height=800');
  w.document.write(`<pre style="font-family:inherit;white-space:pre-wrap">${escapeHtml(text)}</pre>`);
  w.document.close();
  w.focus();
  w.print();
  // w.close();
}

function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// Favorites UI
function toggleFavorite(v){
  const favs = loadFavs();
  const exists = favs.find(x=>x.ref===v.ref && x.text===v.text);
  if(exists){
    const list = favs.filter(x=>!(x.ref===v.ref && x.text===v.text));
    saveFavs(list);
    alert('Removed from favorites');
  } else {
    favs.push(v);
    saveFavs(favs);
    alert('Saved to favorites');
  }
  refreshFavoritesList();
}
function refreshFavoritesList(){
  const listEl = $('#favoritesList');
  if(!listEl) return;
  const favs = loadFavs();
  listEl.innerHTML = favs.length ? favs.map(f=>`<li><strong>${f.ref}</strong><div class="muted">${f.text}</div></li>`).join('') : '<li class="muted">No favorites yet</li>';
}

// Favorites modal controls
function setupFavoritesUI(){
  $('#favoritesBtn').onclick = ()=>{
    const modal = $('#favoritesModal');
    modal.setAttribute('aria-hidden','false');
    refreshFavoritesList();
  };
  $('#closeFav').onclick = ()=>$('#favoritesModal').setAttribute('aria-hidden','true');
}

// Prayer request form
function setupPrayerForm(){
  const form = $('#prayerForm');
  const msg = $('#prayerMsg');
  form.addEventListener('submit', (e)=>{
    e.preventDefault();
    const name = $('#prayerName').value || 'Anonymous';
    const text = $('#prayerText').value.trim();
    const isPublic = $('#prayerPublic').value === 'yes';
    if(!text){ msg.style.color='red'; msg.textContent='Please write your request.'; return; }
    const p = { id:uid('pr'), name, text, date: new Date().toISOString(), public:isPublic };
    if(isPublic){
      // add to PRAYERS (front-end only) at top and re-render small card
      PRAYERS.unshift({ title: `Prayer by ${name}`, theme:'Community', text:text });
      renderPrayers(0,6);
    }
    msg.style.color='green';
    msg.textContent='Your prayer request has been recorded. We are praying with you.';
    form.reset();
  });

  $('#printPrayer').onclick = ()=> {
    const name = $('#prayerName').value || 'Anonymous';
    const text = $('#prayerText').value || '(no content)';
    printContent(`Prayer Request\n\nFrom: ${name}\nDate: ${formatDate()}\n\n${text}`);
  }
}

// utility: load and show first N prayers on init
// ---------------- Favorites local storage helpers (already above) ----------------

// ---------------- Init app ----------------
initApp().catch(err=>{ console.error(err); alert('Failed to load app data. Make sure verses.json and prayers.json exist.') });
