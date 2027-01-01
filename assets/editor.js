import {a as PDFDocument,editorRenderer} from "./PdfTools-eUwp0otx.js?v=106a"
const pdfjs=editorRenderer(), $=id=>document.getElementById(id)
const host=$('editor'),sheet=$('ed-sheet'),pen=sheet.getContext('2d'),commands=[...host.querySelectorAll('[data-mode]')]
const message=s=>$('ed-message').textContent=s
const help={
 replace:'Click an outlined text line, or choose it from the list under the page. The editor matches the selected text’s style.',
 text:'Tap to add text in the style of the nearest line. You can still change the color and size.',
 draw:'Drag to draw on the page. Size controls line thickness.',
 highlight:'Drag a rectangle over the words you want to highlight.',
 cover:'Drag a white rectangle over an area. For visual corrections only.',
 move:'Drag an added item to move it. Select it and press Remove edit to delete it.'
}
let doc,bytes,name,page=1,base,lines=[],zoom=1,mode='replace',active=-1,draft=null,drag=null,busy=false
let edits=[],past=[],future=[]
const clamp=(x,min,max)=>Math.min(Math.max(x,min),max)
const size=()=>clamp(Number($('fontsz').value)||16,0.1,2000)
function controls(){
 $('ed-undo').disabled=!past.length
 $('ed-redo').disabled=!future.length
 $('ed-delete').disabled=active<0
 $('ed-prev').disabled=page<=1
 $('ed-next').disabled=!doc||page>=doc.numPages
 $('page-num').textContent='Page '+page+' of '+(doc?.numPages||0)
 $('exportpdf').disabled=busy||!edits.length||!!draft
 $('zoom').textContent=Math.round(100*zoom)+'%'
 $('ed-minus').disabled=zoom<=0.5
 $('ed-plus').disabled=zoom>=3
 $('ed-form').hidden=!draft
 $('ed-work').inert=busy
 $('openpdf').disabled=busy
}
function setBusy(flag){busy=flag;controls()}
function history(next){past.push(edits);if(past.length>80)past.shift();future=[];edits=next;controls()}
function choose(next){
 mode=next;active=-1;drag=null;draft=null
 commands.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
 if(mode==='highlight')$('ink').value='#ffe000'
 else if($('ink').value==='#ffe000')$('ink').value='#000000'
 message(help[mode]);controls();paint()
}
function apply(c,item){
 const {kind,x,y,w,h,color,points,sz,mask}=item
 c.save()
 if(mask&&!mask.ids?.length){c.fillStyle=mask.paper||'#ffffff';c.fillRect(mask.x-0.4,mask.y,mask.w+0.8,mask.h)}
 c.fillStyle=color;c.strokeStyle=color
 if(kind==='text'){
  drawText(c,item)
 }else if(kind==='draw'){
  c.lineJoin='round';c.lineCap='round';c.lineWidth=sz/5;c.beginPath()
  points.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.stroke()
 }else if(kind==='img')c.drawImage(item.img,x,y,w,h)
 else{if(kind==='highlight'){c.globalAlpha=.42;c.globalCompositeOperation='multiply'}else c.fillStyle='#fff';c.fillRect(x,y,w,h)}
 c.restore()
}
function render(c,source,num){
 c.drawImage(source.canvas,0,0)
 c.save();c.scale(source.scale,source.scale)
 edits.filter(e=>e.page===num).forEach(e=>apply(c,e))
 c.restore()
}
function border(c,b){c.strokeRect(b.x,b.y,b.w,b.h)}
function paint(){
 if(!base)return
 if(!busy)syncSource()
 render(pen,base,page)
 pen.save();pen.scale(base.scale,base.scale)
 pen.strokeStyle='#276ff0';pen.lineWidth=1.2
 if(mode==='replace'){pen.globalAlpha=.5;for(let l of lines)border(pen,l);pen.globalAlpha=1}
 if(drag?.item)apply(pen,drag.item)
 if(active>=0&&edits[active]?.page===page){pen.setLineDash([4,3]);border(pen,edits[active])}
 pen.restore()
}
function fit(){if(base)sheet.style.width=(Math.min(base.width*1.36,sheet.parentNode.clientWidth-(innerWidth<651?10:24))*zoom)+'px'}
// Read the actual painted styles and glyph positions. PDF text extraction alone
// merges adjacent runs that use the same font but different ink.
const fontMaps=new Map()
function colorHex(v){
 if(typeof v!=='string')return null
 if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase()
 if(!v.startsWith('rgb'))return null
 const rgb=v.match(/[\d.]+/g)?.slice(0,3)
 return rgb?.length===3?'#'+rgb.map(n=>Math.round(Number(n)).toString(16).padStart(2,'0')).join(''):null
}
function omitFor(num){
 const ids=new Set()
 for(const e of edits)if(e.page===num&&e.mask?.ids)for(const i of e.mask.ids)ids.add(i)
 return ids
}
async function drawSource(b,omit,record){
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(b.width*b.scale);canvas.height=Math.ceil(b.height*b.scale)
 const c=canvas.getContext('2d'),rows=new Map()
 let seq=0
 for(const method of ['fillText','strokeText']){
  const paintText=c[method]
  c[method]=function(value,x,y,...rest){
   const id=seq++
   if(record){
    const m=this.getTransform(),px=(m.a*x+m.c*y+m.e)/b.scale,py=(m.b*x+m.d*y+m.f)/b.scale
    if(Math.abs(m.b)<.01&&m.a>0&&m.d>0){
     const key=Math.round(py)
     if(!rows.has(key))rows.set(key,[])
     rows.get(key).push({id,x:px,y:py,value,css:this.font,alpha:this.globalAlpha,stroke:method==='strokeText',color:colorHex(method==='strokeText'?this.strokeStyle:this.fillStyle)})
    }
   }
   if(!omit.has(id))return paintText.call(this,value,x,y,...rest)
  }
 }
 try{
  await b.p.render({canvasContext:c,viewport:b.p.getViewport({scale:b.scale})}).promise
 }finally{delete c.fillText;delete c.strokeText}
 if(record)b.rows=rows
 b.canvas=canvas;b.omitted=omit
}
async function syncSource(){
 const omit=omitFor(page)
 if(!base||busy||omit.size===base.omitted.size&&[...omit].every(i=>base.omitted.has(i)))return
 setBusy(true)
 try{await drawSource(base,omit,false);paint()}
 catch{message('Unable to refresh the page. Undo this edit and try again.')}
 finally{setBusy(false)}
}
async function raster(num,record=true){
 const p=await doc.getPage(num),view=p.getViewport({scale:1})
 const width=view.width,height=view.height
 const scale=Math.min(2.3,Math.sqrt(6000000/(width*height)),8192/Math.max(width,height))
 const b={scale,width,height,p,view}
 await drawSource(b,omitFor(num),record)
 return b
}
async function readGlyphs(p){
 const ops=await p.getOperatorList(),opsId=pdfjs.OPS
 let family=null,stack=[]
 for(let i=0;i<ops.fnArray.length;i++){
  const fn=ops.fnArray[i],args=ops.argsArray[i]
  if(fn===opsId.save||fn===opsId.paintFormXObjectBegin)stack.push(family)
  else if(fn===opsId.restore||fn===opsId.paintFormXObjectEnd)family=stack.pop()
  else if(fn===opsId.setFont)family=args[0]
  else if(fn===opsId.showText&&family&&Array.isArray(args?.[0])){
   if(!fontMaps.has(family))fontMaps.set(family,new Map())
   const map=fontMaps.get(family)
   for(const g of args[0])if(g?.unicode&&g.fontChar&&!g.accent&&g.isInFont!==false&&[...g.unicode].length===1){
    map.set(g.unicode,{char:g.fontChar,width:g.width/1000})
   }
  }
 }
}
function fontStyle(b,t,style,first){
 let font
 try{font=b.p.commonObjs.get(t.fontName)}catch{}
 const raw=String(font?.name||font?.systemFontInfo?.baseFontName||font?.loadedName||style?.fontFamily||'').replace(/^[A-Z]{6}\+/,'')
 const name=/^g_d\d+_f\d+$/.test(raw)?'Embedded font':raw
 const bold=font?.bold||font?.black||/bold|black|semibold/i.test(name)
 const italic=font?.italic||/italic|oblique/i.test(name)
 const fallback=font?.fallbackName||style?.fontFamily||'sans-serif'
 const family=/courier|mono/i.test(name)||fallback==='monospace'?'"Courier New",monospace':/times|georgia|garamond/i.test(name)||fallback==='serif'?'"Times New Roman",serif':'Arial,sans-serif'
 const safeFamily=name.split(/[-,]/)[0].replace(/[^a-zA-Z0-9 ]/g,'').trim()
 const local=(italic?'italic ':'')+(bold?'bold ':'')+'16px '+(safeFamily&&!/^(g_d|Embedded)/.test(name)?'"'+safeFamily+'",':'')+family
 const css=first?.css||local
 const map=fontMaps.get(t.fontName)||new Map()
 const embedded=!!font&&!font.missingFile&&!font.isType3Font
 if(font?.missingFile&&!font.composite&&font.widths){
  for(let n=32;n<127;n++){
   const u=String.fromCharCode(n)
   if(!map.has(u)&&!font.differences?.[n]&&font.widths[n]>0)map.set(u,{char:u,width:font.widths[n]/1000})
  }
 }
 // Simple Latin subsets sometimes include unused letters with a WinAnsi code.
 if(embedded&&!font.composite&&font.toFontChar&&font.defaultEncoding){
  for(let n=65;n<=122;n++){
   const letter=String.fromCharCode(n),code=font.toFontChar[n]
   if(!/[a-zA-Z]/.test(letter)||map.has(letter)||!code||font.differences?.[n]||font.defaultEncoding[n]!==letter)continue
   if(Number.isInteger(code)&&code>0&&code<=0x10ffff&&font.widths?.[n]>0)map.set(letter,{char:String.fromCodePoint(code),width:font.widths[n]/1000})
  }
 }
 return {name:name||'Document font',css,local,map,embedded,alpha:first?.alpha??1}
}
function sampleInk(b,x,y,width,height){
 const c=b.canvas.getContext('2d')
 const left=Math.max(0,Math.floor(x*b.scale)),top=Math.max(0,Math.floor(y*b.scale))
 const w=Math.min(750,Math.ceil(width*b.scale),b.canvas.width-left),h=Math.min(220,Math.ceil(height*b.scale),b.canvas.height-top)
 if(w<1||h<1)return {color:'#000000',paper:'#ffffff'}
 const data=c.getImageData(left,top,w,h).data,counts=new Map()
 for(let i=0;i<data.length;i+=4){
  const v=data[i]*65536+data[i+1]*256+data[i+2]
  counts.set(v,(counts.get(v)||0)+1)
 }
 let paper=0,count=0,score=-1,ink=0
 for(const [v,n] of counts)if(n>count){count=n;paper=v}
 for(const [v,n] of counts){
  const diff=Math.hypot((v>>16)-(paper>>16),(v>>8&255)-(paper>>8&255),(v&255)-(paper&255))*Math.min(1,n/3)
  if(diff>score){score=diff;ink=v}
 }
 const hex=n=>'#'+n.toString(16).padStart(6,'0')
 return {color:hex(ink),paper:hex(paper)}
}
function textLines(b,content){
 const result=[]
 for(const t of content.items){
  if(!t.str?.trim()||!t.width)continue
  const [a,bx,c,d,x,y]=pdfjs.Util.transform(b.view.transform,t.transform)
  if(Math.abs(bx)>.04||a<=0)continue
  const sz=Math.hypot(c,d),width=t.width*(b.view.scale||1)
  if(!sz)continue
  const hits=[]
  for(let i=Math.round(y)-1;i<=Math.round(y)+1;i++)for(const g of b.rows.get(i)||[]){
   if(Math.abs(g.y-y)<.8&&g.x>=x-.3&&g.x<x+width-.1)hits.push(g)
  }
  hits.sort((a,b)=>a.x-b.x)
  const fill=hits.filter(g=>!g.stroke),painted=fill.length?fill:hits
  const letters=[...t.str]
  const chunks=[{start:0,left:x,g:painted[0]}]
  if(painted.length===letters.length&&t.dir!=='rtl'){
   for(let i=1;i<painted.length;i++){
    const p=painted[i-1],n=painted[i]
    if((n.color!==p.color||n.css!==p.css||n.alpha!==p.alpha)&&n.x>p.x)chunks.push({start:i,left:n.x,g:n})
   }
  }
  for(let i=0;i<chunks.length;i++){
   const {start,left,g}=chunks[i],end=chunks[i+1]?.start??letters.length,right=chunks[i+1]?.left??(x+width)
   const str=letters.slice(start,end).join('')
   if(!str.trim())continue
   const ids=hits.filter(g=>g.x>=left-.3&&g.x<right-.1).map(g=>g.id)
   const y0=y-.9*sz,h=1.18*sz
   const sample=(!ids.length||!g?.color)?sampleInk(b,left,y0,right-left,h):null
   const face=fontStyle(b,t,content.styles?.[t.fontName],g)
   const line={x:left,y:y0,w:right-left,h,baseline:y,text:str,sz:Number(sz.toFixed(4)),color:g?.color||sample?.color||'#000000',paper:sample?.paper||'#ffffff',face,ids,stretch:a/sz}
   const expected=measureRow(str,line)
   if(expected>0&&Math.abs(expected-line.w)<expected*.1)line.stretch*=line.w/expected
   result.push(line)
  }
 }
 return result
}
function fontAt(css,sz){return css.replace(/[0-9.]+px/,sz+'px')}
function glyphRow(c,s,style,draw=false){
 const {face,sz}=style
 const css=face?.css||'16px Arial, sans-serif',fallback=face?.local||css
 const chars=Array.from(s)
 c.font=fontAt(css,sz)
 if(!face||/[\u0300-\u036f\u0590-\u0fff\u200d]/u.test(s)){
  if(face?.embedded)c.font=fontAt(fallback,sz)
  if(draw)c.fillText(s,0,0)
  return c.measureText(s).width
 }
 let dx=0
 for(const u of chars){
  const glyph=face.map.get(u)
  const ch=glyph?.char??u
  c.font=fontAt(!glyph&&face.embedded?fallback:css,sz)
  if(draw)c.fillText(ch,dx,0)
  dx+=glyph?.width>0?glyph.width*sz:c.measureText(ch).width
 }
 return dx
}
function renderSize(item){
 return Number(item.face?.css?.match(/([0-9.]+)px/)?.[1])||item.sz
}
function measureRow(s,style){
 const sz=renderSize(style)
 return glyphRow(pen,s,{...style,sz})*(style.stretch||1)*style.sz/sz
}
function drawText(c,item){
 c.textAlign='left';c.textBaseline='alphabetic'
 c.globalAlpha=item.face?.alpha??1
 const sz=renderSize(item),ratio=item.sz/sz
 c.translate(item.x,item.y+item.sz*.9);c.scale((item.stretch||1)*ratio,ratio)
 for(const line of item.text.split('\n')){
  glyphRow(c,line,{...item,sz},true)
  c.translate(0,sz*1.18)
 }
}
function nearby(x,y){
 const choices=lines.concat(edits.filter(e=>e.page===page&&e.kind==='text'))
 let best=null,distance=Infinity
 for(const l of choices){
  const dx=Math.max(0,l.x-x,x-l.x-l.w),dy=Math.max(0,l.y-y,y-l.y-l.h)
  const score=dx*dx+dy*dy*4
  if(score<distance){distance=score;best=l}
 }
 return best
}
function styleHint(){
 if(!draft)return
 const f=draft.face
 const mixed=f?.embedded&&Array.from($('ed-text').value).some(ch=>!/\s/.test(ch)&&(!f.map.has(ch)||/[\u0300-\u036f\u0590-\u0fff\u200d]/u.test(ch)))
 const txt=$('ed-text')
 txt.style.font=fontAt(f?.local||'16px Arial, sans-serif',Math.min(30,Math.max(16,size())))
 txt.style.color=$('ink').value
 const rgb=$('ink').value.match(/[a-f\d]{2}/ig).map(n=>parseInt(n,16))
 txt.style.backgroundColor=(rgb[0]*.299+rgb[1]*.587+rgb[2]*.114)>165?'#202632':'#ffffff'
 $('ed-type').textContent=(f?.name||'Arial')+' · '+size()+' pt · '+$('ink').value.toUpperCase()+(mixed?' · Some characters need a substitute font.':'')
}


async function show(num){
 if(busy||!doc||num<1||num>doc.numPages)return
 setBusy(true);message('Rendering page '+num+'…')
 try{
 const b=await raster(num)
 const [text]=await Promise.all([b.p.getTextContent().catch(()=>({items:[]})),readGlyphs(b.p).catch(()=>{})])
 lines=textLines(b,text)
 b.rows.clear()
 $('ed-lines').replaceChildren()
 for(const l of lines){
 const btn=document.createElement('button');btn.textContent=l.text;btn.onclick=()=>editText(l);$('ed-lines').appendChild(btn)
 }
 if(!lines.length)$('ed-lines').textContent='No horizontal text found. Use Whiteout and Add text for scanned pages.'
 base=b;page=num;active=-1;draft=null;drag=null
 sheet.width=b.canvas.width;sheet.height=b.canvas.height;fit();paint()
 sheet.parentNode.scrollTop=0
 message(mode==='replace'&&!lines.length?'No editable text lines detected. Use Whiteout and Add text to correct scans.':help[mode])
 }catch{message('Could not display this page. Try a different PDF.')}
 finally{setBusy(false)}
}
async function openPDF(file){
 if(!file||busy)return
 if(file.size>50*1024**2||!file.name.toLowerCase().endsWith('.pdf'))return message('Choose a PDF file under 50 MB.')
 if(edits.length&&!confirm('Discard your current edits and open another PDF?'))return
 setBusy(true);message('Opening PDF…')
 try{
 const data=new Uint8Array(await file.arrayBuffer())
 const next=await pdfjs.getDocument({data:data.slice(),isEvalSupported:false,fontExtraProperties:true}).promise
 if(!next.numPages)throw Error()
 doc?.destroy();fontMaps.clear();doc=next;bytes=data;name=file.name;page=1;zoom=1
 edits=[];past=[];future=[];active=-1;draft=null;drag=null;base=null;lines=[]
 sheet.width=1;sheet.height=1;$('ed-lines').replaceChildren()
 $('ed-work').hidden=false;$('ed-name').textContent=name
 choose('replace');setBusy(false);await show(1)
 }catch{message('Unable to open this file. Choose a valid PDF without password protection.')}
 finally{setBusy(false)}
}
function editText(line,index=-1){
 if(index<0&&line.text){
  const existing=edits.findIndex(e=>e.page===page&&e.mask&&Math.abs(e.mask.x-line.x)<.1&&Math.abs(e.mask.y-line.y)<.1)
  if(existing>=0)return editText(edits[existing],existing)
 }
 active=index;draft={...line,index}
 $('ed-text').value=line.text||'';$('fontsz').value=line.sz||size()
 $('ink').value=line.color||'#000000'
 styleHint()
 controls();$('ed-text').focus();$('ed-text').select()
}
$('ed-apply').onclick=()=>{
 const text=$('ed-text').value,sz=size()
 if(!draft)return
 if(!text.trim())return message('Enter text or use Whiteout to cover an area.')
 const face=draft.face,stretch=draft.stretch||1
 const rows=text.split('\n')
 let w=0
 for(const row of rows)w=Math.max(w,measureRow(row,{face,stretch,sz}))
 const h=sz*1.18*rows.length
 if(w>base.width||h>base.height)return message('Text exceeds the page. Add a line break or reduce the size.')
 const mask=draft.index>=0?draft.mask:draft.text?{x:draft.x,y:draft.y,w:draft.w,h:draft.h,ids:draft.ids,paper:draft.paper}:null
 const top=draft.baseline!=null?draft.baseline-sz*.9:draft.y
 const item={kind:'text',text,sz,w,h,page,x:clamp(draft.x,0,base.width-w),y:clamp(top,0,base.height-h),color:$('ink').value,mask,face,stretch}
 const next=edits.slice(),index=draft.index>=0?draft.index:next.length
 next[index]=item;draft=null;history(next);choose('move');active=index;controls();paint();message('Text applied. Drag it to reposition, or double-click to revise it.')
}
$('ed-cancel').onclick=()=>choose(mode)
function point(e){const r=sheet.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width,0,1)*base.width,clamp((e.clientY-r.top)/r.height,0,1)*base.height]}
function hit(b,x,y){return x>=b.x-2&&x<=b.x+b.w+2&&y>=b.y-2&&y<=b.y+b.h+2}
function find(x,y){return edits.findLastIndex(o=>o.page===page&&hit(o,x,y))}
sheet.onpointerdown=e=>{
 if(!base||busy||!e.isPrimary||draft)return
 const [x,y]=point(e),idx=find(x,y)
 if(mode==='replace'){
 if(edits[idx]?.kind==='text')return editText(edits[idx],idx)
 const line=lines.find(l=>hit(l,x,y));if(line)return editText(line)
 return message('Click a blue text outline. Use Add text for blank areas or scanned pages.')
 }
 if(mode==='text'){
 const ref=nearby(x,y)
 return editText({x,y,face:ref?.face,sz:ref?.sz||size(),color:ref?.color||$('ink').value,stretch:ref?.stretch||1})
 }
 if(mode==='move'){active=idx;controls();paint();if(idx<0)return}
 sheet.setPointerCapture(e.pointerId)
 drag={x,y,before:edits,points:[[x,y]]}
}
sheet.onpointermove=e=>{
 if(!drag||!e.isPrimary)return
 const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y
 if(mode==='move'){
 const orig=drag.before[active];if(!orig)return
 const a=clamp(orig.x+dx,0,base.width-orig.w),b=clamp(orig.y+dy,0,base.height-orig.h)
 edits=drag.before.slice()
 edits[active]={...orig,x:a,y:b,points:orig.points?.map(([i,j])=>[i+a-orig.x,j+b-orig.y])}
 }else{
 if(mode==='draw')drag.points.push([x,y])
 let x0=Math.min(x,drag.x),y0=Math.min(y,drag.y),w=Math.abs(dx),h=Math.abs(dy)
 if(mode==='draw'){
 const last=drag.item||{x:drag.x,y:drag.y,w:0,h:0};x0=Math.min(last.x,x);y0=Math.min(last.y,y);w=Math.max(last.x+last.w,x)-x0;h=Math.max(last.y+last.h,y)-y0
 }
 drag.item={page,kind:mode,x:x0,y:y0,w,h,color:$('ink').value,sz:size(),points:drag.points}
 }
 paint()
}
sheet.onpointerup=e=>{
 if(!drag||!e.isPrimary)return
 if(mode==='move'){const next=edits;edits=drag.before;if(edits!==next)history(next)}
 else if(drag.item&&Math.max(drag.item.w,drag.item.h)>1){active=edits.length;history([...edits,drag.item])}
 drag=null;paint()
}
sheet.onpointercancel=()=>{if(drag){edits=drag.before;drag=null;paint()}}
sheet.ondblclick=e=>{const i=find(...point(e));if(edits[i]?.kind==='text')editText(edits[i],i)}
$('ed-delete').onclick=()=>{if(active<0)return;history(edits.filter((o,i)=>i!==active));choose(mode)}
$('ed-undo').onclick=()=>{if(!past.length)return;future.push(edits);edits=past.pop();choose(mode)}
$('ed-redo').onclick=()=>{if(!future.length)return;past.push(edits);edits=future.pop();choose(mode)}
$('ed-prev').onclick=()=>show(page-1);$('ed-next').onclick=()=>show(page+1)
for(let [id,step] of [['ed-minus',-.25],['ed-plus',.25]])$(id).onclick=()=>{zoom=clamp(zoom+step,.5,3);fit();controls()}
commands.forEach(b=>b.onclick=()=>choose(b.dataset.mode))
$('openpdf').onchange=e=>{openPDF(e.target.files[0]);e.target.value=''}
host.ondragover=e=>{e.preventDefault();host.classList.add('drag')}
host.ondragleave=()=>host.classList.remove('drag')
host.ondrop=e=>{e.preventDefault();host.classList.remove('drag');openPDF(e.dataTransfer.files[0])}
$('add-image').onclick=()=>$('ed-image').click()
$('ed-image').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file||!base)return
 if(file.size>12*1024**2||!/^image\/(png|jpeg|webp)$/.test(file.type))return message('Use a PNG, JPG or WebP file under 12 MB.')
 setBusy(true)
 try{
 const img=await createImageBitmap(file)
 const ratio=Math.min(base.width*.38/img.width,base.height*.45/img.height)
 const w=img.width*ratio,h=img.height*ratio
 history([...edits,{kind:'img',page,img,x:(base.width-w)/2,y:(base.height-h)/2,w,h}])
 choose('move');active=edits.length-1;paint()
 }catch{message('Could not read that image.')}finally{setBusy(false)}
}
$('exportpdf').onclick=async()=>{
 if(busy||!edits.length||draft)return
 setBusy(true)
 try{
 const original=await PDFDocument.load(bytes.slice()),out=await PDFDocument.create()
 for(let n=1;n<=doc.numPages;n++){
 message('Preparing page '+n+' of '+doc.numPages+'…')
 if(!edits.some(e=>e.page===n)){out.addPage((await out.copyPages(original,[n-1]))[0]);continue}
 const b=n===page?base:await raster(n,false),canvas=document.createElement('canvas')
 canvas.width=b.canvas.width;canvas.height=b.canvas.height
 render(canvas.getContext('2d'),b,n)
 const blob=await new Promise(r=>canvas.toBlob(r,'image/png'))
 const img=await out.embedPng(await blob.arrayBuffer())
 const p=out.addPage([b.width,b.height]);p.drawImage(img,{x:0,y:0,width:b.width,height:b.height})
 await img.embed();canvas.width=1;canvas.height=1
 }
 const pdf=await out.save(),link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));link.download=name.slice(0,-4)+'-edited.pdf';link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 message('Edited PDF prepared. Open the download and check the changed pages before sharing.')
 }catch{message('Export failed. Try a smaller PDF with fewer large images. Your edits are still here.')}
 finally{setBusy(false)}
}
for(const id of ['ed-text','ink','fontsz'])$(id).addEventListener('input',styleHint)
window.addEventListener('resize',fit)
controls()

