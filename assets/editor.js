import {a as PDFDocument,editorRenderer} from "./PdfTools-eUwp0otx.js?v=106a"
const pdfjs=editorRenderer(), $=id=>document.getElementById(id)
const host=$('editor'),sheet=$('ed-sheet'),pen=sheet.getContext('2d'),commands=[...host.querySelectorAll('[data-mode]')]
const message=s=>$('ed-message').textContent=s
const help={
 replace:'Click an outlined text line, or choose it from the list under the page. Edits cover that area and draw new text.',
 text:'Tap the page where the top left of your text should go.',
 draw:'Drag to draw on the page. Size controls line thickness.',
 highlight:'Drag a rectangle over the words you want to highlight.',
 cover:'Drag a white rectangle over an area. For visual corrections only.',
 move:'Drag an added item to move it. Select it and press Remove edit to delete it.'
}
let doc,bytes,name,page=1,base,lines=[],zoom=1,mode='replace',active=-1,draft=null,drag=null,busy=false
let edits=[],past=[],future=[]
const clamp=(x,min,max)=>Math.min(Math.max(x,min),max)
const size=()=>clamp(Number($('fontsz').value)||16,5,144)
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
 else if($('ink').value==='#ffe000')$('ink').value='#19345b'
 message(help[mode]);controls();paint()
}
function apply(c,item){
 const {kind,x,y,w,h,color,points,sz,mask}=item
 c.save()
 if(mask){c.fillStyle='#fff';c.fillRect(mask.x,mask.y,mask.w,mask.h)}
 c.fillStyle=color;c.strokeStyle=color
 if(kind==='text'){
  c.font=sz+'px Arial, sans-serif';c.textBaseline='top';c.textAlign='left'
  item.text.split('\n').forEach((s,i)=>c.fillText(s,x,y+sz*1.18*i))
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
 render(pen,base,page)
 pen.save();pen.scale(base.scale,base.scale)
 pen.strokeStyle='#276ff0';pen.lineWidth=1.2
 if(mode==='replace'){pen.globalAlpha=.5;for(let l of lines)border(pen,l);pen.globalAlpha=1}
 if(drag?.item)apply(pen,drag.item)
 if(active>=0&&edits[active]?.page===page){pen.setLineDash([4,3]);border(pen,edits[active])}
 pen.restore()
}
function fit(){if(base)sheet.style.width=(Math.min(base.width*1.36,sheet.parentNode.clientWidth-(innerWidth<651?10:24))*zoom)+'px'}
async function raster(num){
 const p=await doc.getPage(num),view=p.getViewport({scale:1})
 const width=view.width,height=view.height
 const scale=Math.min(2.3,Math.sqrt(6000000/(width*height)),8192/Math.max(width,height))
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale)
 await p.render({canvasContext:canvas.getContext('2d'),viewport:p.getViewport({scale})}).promise
 return {canvas,scale,width,height,p,view}
}
async function show(num){
 if(busy||!doc||num<1||num>doc.numPages)return
 setBusy(true);message('Rendering page '+num+'…')
 try{
 const b=await raster(num)
 const text=await b.p.getTextContent().catch(()=>({items:[]}))
 lines=[]
 for(let t of text.items){
 if(!t.str?.trim()||!t.width)continue
 const [a,bx,c,d,x,y]=pdfjs.Util.transform(b.view.transform,t.transform)
 if(Math.abs(bx)>.04||a<=0)continue
 const sz=Math.hypot(c,d)
 lines.push({x:x-1,y:y-sz*.9,w:t.width+2,h:sz*1.18,text:t.str,sz:Math.round(sz*10)/10})
 }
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
 const next=await pdfjs.getDocument({data:data.slice(),isEvalSupported:false}).promise
 if(!next.numPages)throw Error()
 doc?.destroy();doc=next;bytes=data;name=file.name;page=1;zoom=1
 edits=[];past=[];future=[];active=-1;draft=null;drag=null;base=null;lines=[]
 sheet.width=1;sheet.height=1;$('ed-lines').replaceChildren()
 $('ed-work').hidden=false;$('ed-name').textContent=name
 choose('replace');setBusy(false);await show(1)
 }catch{message('Unable to open this file. Choose a valid PDF without password protection.')}
 finally{setBusy(false)}
}
function editText(line,index=-1){
 active=index;draft={...line,index}
 $('ed-text').value=line.text||'';$('fontsz').value=line.sz||size()
 if(line.color)$('ink').value=line.color
 controls();$('ed-text').focus();$('ed-text').select()
}
$('ed-apply').onclick=()=>{
 const text=$('ed-text').value,sz=size()
 if(!draft)return
 if(!text.trim())return message('Enter text or use Whiteout to cover an area.')
 pen.font=sz+'px Arial, sans-serif'
 const w=Math.max(...text.split('\n').map(s=>pen.measureText(s).width)),h=sz*1.18*text.split('\n').length
 if(w>base.width||h>base.height)return message('Text exceeds the page. Add a line break or reduce the size.')
 const item={kind:'text',text,sz,w,h,page,x:clamp(draft.x,0,base.width-w),y:clamp(draft.y,0,base.height-h),color:$('ink').value,mask:draft.index>=0?draft.mask:draft.text?{x:draft.x,y:draft.y,w:draft.w,h:draft.h}:null}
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
 if(mode==='text')return editText({x,y})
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
 const b=n===page?base:await raster(n),canvas=document.createElement('canvas')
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
window.addEventListener('resize',fit)
controls()

