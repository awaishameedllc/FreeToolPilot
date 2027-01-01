const el=id=>document.getElementById(id), base=document.body.dataset.base
let saved=new Set(),delay
try{saved=new Set(JSON.parse(localStorage.getItem('pilot-saved')||'[]').filter(s=>catalog.some(t=>t[0]===s)))}catch{}
function notify(msg){
 el('toast').textContent=msg
 clearTimeout(delay)
 delay=setTimeout(()=>el('toast').textContent='',2200)
}
function update(){
 for(const b of document.querySelectorAll('[data-save]')){
 const slug=b.dataset.save,has=saved.has(slug)
 b.setAttribute('aria-pressed',has)
 b.title=has?'Remove from saved':'Save tool'
 b.setAttribute('aria-label',(has?'Unsave ':'Save ')+catalog.find(t=>t[0]===slug)[1])
 if(el('savedlist'))b.closest('[data-card]').hidden=!has
 }
 el('qty').textContent=saved.size
 el('qty').hidden=!saved.size
 if(el('savedlist')){el('savedlist').hidden=!saved.size;el('empty').hidden=!!saved.size}
}
update()
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-save]')
 if(b){
 const slug=b.dataset.save
 if(saved.has(slug))saved.delete(slug);else saved.add(slug)
 try{localStorage.setItem('pilot-saved',JSON.stringify([...saved]));notify(saved.has(slug)?'Added to saved tools':'Removed from saved tools')}catch{notify('Allow local storage to keep saved tools')}
 update()
 }
 if(!ev.target.closest('.drop'))fold(false)
 if(!ev.target.closest('.bar'))nav(false)
 if(!ev.target.closest('.finder'))hide()
})
el('theme').onclick=()=>{
 let flag=document.documentElement.classList.toggle('dark')
 try{localStorage.setItem('freetoolpilot-theme',flag?'dark':'light')}catch{}
}
function fold(open){el('categories').hidden=!open;el('all').setAttribute('aria-expanded',open)}
function nav(open){el('nav').classList.toggle('open',open);el('hamb').setAttribute('aria-expanded',open)}
el('all').onclick=()=>fold(el('categories').hidden)
el('hamb').onclick=()=>nav(!el('nav').classList.contains('open'))
const input=el('search'),result=el('results')
function hide(){if(result){result.hidden=true;input.setAttribute('aria-expanded','false')}}
function search(){
 const q=input.value.trim().toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 result.replaceChildren()
 if(!q&&!input.value.trim())return hide()
 let list=catalog.map(row=>{
 const name=row[1].toLowerCase()
 const words=row.join(' ').toLowerCase()
 return [row,name===q?100:name.startsWith(q)?80:name.includes(q)?65:q.split(' ').reduce((a,w)=>a+(name.includes(w)?6:0),0)+1,Boolean(q)&&q.split(' ').every(w=>words.includes(w))]
 }).filter(a=>a[2]).sort((a,b)=>b[1]-a[1]).slice(0,8)
 for(const [[slug,name,cat]] of list){
 let a=document.createElement('a'),s=document.createElement('small')
 a.href=base+slug+'/'+(location.protocol==='file:'?'index.html':'')
 a.textContent=name;s.textContent=cat;a.append(s);result.append(a)
 }
 if(!list.length){let p=document.createElement('p');p.textContent='No tools found. Try “PDF”, “image”, or “QR”.';result.append(p)}
 result.hidden=false;input.setAttribute('aria-expanded','true')
}
if(input){
 input.oninput=search;input.onfocus=search
 input.closest('.finder').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))hide()})
 input.closest('.finder').addEventListener('keydown',e=>{
 let links=[input,...result.querySelectorAll('a')],i=links.indexOf(document.activeElement)
 if(e.key==='Enter'&&i===0){links[1]?.click();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();links[(i+(e.key==='ArrowDown'?1:-1)+links.length)%links.length]?.focus()}
 })
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){fold(false);nav(false);if(result&&!result.hidden){input.focus();hide()}}
 if(e.key==='/'&&input&&!e.target.closest('input,textarea,[contenteditable]')){e.preventDefault();input.focus()}
})
if(location.protocol==='file:'){
 for(const a of document.links)if(a.getAttribute('href').endsWith('/'))a.href+='index.html'
 if(el('utility')||el('editor')){
 const bundle=document.createElement('script')
 bundle.src=base+'assets/local.js'
 document.head.append(bundle)
 }
}else if(el('utility')||el('editor')){
 (el('editor')?import('./editor.js?v=106a'):import('./index-BOZ-BCTU.js')).catch(()=>(el('utility')||el('ed-message')).textContent='The tool could not load. Check your connection and refresh this page.')
}


function filterGuides(){
 const phrase=el('article-search').value.toLowerCase().trim().split(/\s+/),topic=el('topic').value
 let count=0
 for(const card of document.querySelectorAll('a[data-topic]')){
 card.hidden=(!!topic&&card.dataset.topic!==topic)||!phrase.every(s=>card.textContent.toLowerCase().includes(s))
 if(!card.hidden)count++
 }
 el('matches').textContent=count?count+(count===1?' guide':' guides'):'No results. Try a different topic or phrase.'
}
if(el('article-search')){
 el('article-search').oninput=filterGuides
 el('topic').onchange=el('topic').oninput=filterGuides
 filterGuides()
}
if(el('clearPrefs'))el('clearPrefs').onclick=()=>{
 if(!confirm('Clear your saved tools and reset the theme on this browser?'))return
 try{
 localStorage.removeItem('pilot-saved')
 localStorage.removeItem('freetoolpilot-theme')
 document.documentElement.classList.remove('dark')
 saved.clear();update();notify('Preferences cleared')
 }catch{notify('Check your browser storage settings')}
}
window.addEventListener('pageshow',()=>{try{
 saved=new Set(JSON.parse(localStorage.getItem('pilot-saved')||'[]').filter(s=>catalog.some(t=>t[0]===s)))
 document.documentElement.classList.toggle('dark',localStorage.getItem('freetoolpilot-theme')==='dark')
 update()
}catch{}})

