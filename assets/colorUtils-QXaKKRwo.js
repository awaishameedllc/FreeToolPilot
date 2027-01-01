function e(e){let t=e.trim().replace(/^#/,``);return/^[0-9a-fA-F]{3}$/.test(t)?`#${t.split(``).map(e=>e+e).join(``).toUpperCase()}`:/^[0-9a-fA-F]{6}$/.test(t)?`#${t.toUpperCase()}`:null}function t(t){let n=e(t);if(!n)return null;let r=parseInt(n.slice(1),16);return{r:r>>16&255,g:r>>8&255,b:r&255}}function n(e,t,n){let r=e=>Math.max(0,Math.min(255,Math.round(e))),i=e=>r(e).toString(16).padStart(2,`0`).toUpperCase();return`#${i(e)}${i(t)}${i(n)}`}function r({r:e,g:t,b:n}){let r=e/255,i=t/255,a=n/255,o=Math.max(r,i,a),s=Math.min(r,i,a),c=o-s,l=0,u=(o+s)/2,d=c===0?0:c/(1-Math.abs(2*u-1));return c!==0&&(l=o===r?(i-a)/c%6:o===i?(a-r)/c+2:(r-i)/c+4,(l=Math.round(l*60))<0&&(l+=360)),{h:l,s:Math.round(d*100),l:Math.round(u*100)}}function i({h:e,s:t,l:n}){let r=(e%360+360)%360,i=Math.max(0,Math.min(100,t))/100,a=Math.max(0,Math.min(100,n))/100,o=(1-Math.abs(2*a-1))*i,s=o*(1-Math.abs(r/60%2-1)),c=a-o/2,l=0,u=0,d=0;return r<60?[l,u,d]=[o,s,0]:r<120?[l,u,d]=[s,o,0]:r<180?[l,u,d]=[0,o,s]:r<240?[l,u,d]=[0,s,o]:r<300?[l,u,d]=[s,0,o]:[l,u,d]=[o,0,s],{r:Math.round((l+c)*255),g:Math.round((u+c)*255),b:Math.round((d+c)*255)}}function a({r:e,g:t,b:n}){let r=e=>{let t=e/255;return t<=.03928?t/12.92:((t+.055)/1.055)**2.4};return .2126*r(e)+.7152*r(t)+.0722*r(n)}function o(e,n){let r=t(e),i=t(n);if(!r||!i)return null;let o=a(r),s=a(i),c=Math.max(o,s),l=Math.min(o,s);return Number(((c+.05)/(l+.05)).toFixed(2))}function s(e,a){let o=t(e);if(!o)return[];let s=r(o),c=(e,t=s.s,r=s.l)=>{let a=i({h:e,s:t,l:r});return n(a.r,a.g,a.b)};const base=e.trim().toUpperCase().replace(/^#/,"");const exact="#"+(base.length===3?base.split("").map(x=>x+x).join(""):base);switch(a){case`complementary`:return[c(s.h,s.s,Math.max(20,s.l-15)),exact,c(s.h,s.s,Math.min(88,s.l+18)),c(s.h+180),c(s.h+180,s.s,Math.max(20,s.l-14))];case`analogous`:return[c(s.h-40),c(s.h-20),exact,c(s.h+20),c(s.h+40)];case`triadic`:return[exact,c(s.h+120),c(s.h+240),c(s.h,Math.max(20,s.s-20),Math.min(88,s.l+20)),c(s.h+120,Math.max(20,s.s-20),Math.max(22,s.l-16))];case`split-complementary`:return[exact,c(s.h+150),c(s.h+210),c(s.h,s.s,Math.min(85,s.l+20)),c(s.h,s.s,Math.max(20,s.l-18))];case`monochromatic`:return[c(s.h,s.s,18),c(s.h,s.s,34),c(s.h,s.s,50),c(s.h,s.s,68),c(s.h,s.s,86)]}}function c(css){
 // Keep spaces around math operators, preserve descendant selectors and strings.
 let out='',pending=false,quote='',paren=0
 for(let i=0;i<css.length;i++){
 const ch=css[i],next=css[i+1]
 if(quote){out+=ch;if(ch==='\\'&&next){out+=next;i++}else if(ch===quote)quote='';continue}
 if(ch==='/'&&next==='*'){const end=css.indexOf('*/',i+2);if(end<0)return css;i=end+1;continue}
 if(/\s/.test(ch)){pending=true;continue}
 const prev=out.at(-1)||''
 if(pending&&prev&&!/[{};,>~]/.test(prev)&&!/[{};,>~]/.test(ch)&&!(prev===':'&&/^[\w-]+:$/.test(out.slice(Math.max(out.lastIndexOf('{'),out.lastIndexOf(';'))+1))))out+=' '
 pending=false
 if(ch==='\\'&&next){out+=ch+next;i++;continue}
 if(ch==='"'||ch==="'")quote=ch
 if(ch==='(')paren++
 if(ch===')')paren--
 if(ch==='}'&&out.endsWith(';')&&!paren)out=out.slice(0,-1)
 out+=ch
 }
 return out
}export{c as a,r as c,i,o as n,e as o,t as r,n as s,s as t};