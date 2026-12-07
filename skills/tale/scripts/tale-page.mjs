#!/usr/bin/env node
// tale-page.mjs <file.tale.dna.yaml> --out <dir>
// Reads a Tale (DNA), checks it, writes ONE offline index.html (images inlined as base64, rough.js inlined).
// No npm dependencies: Node 18+ only. Also exports buildPage() for build.mjs.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTale, CAPTION, captionOutAt } from './dna-tale.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }

export function buildPage(doc, base, out, name = 'index.html') {
  const s = doc.spec, cast = Object.fromEntries(s.cast.map((c) => [c.id, c]))
  const img = (rel) => `data:${MIME[extname(rel).toLowerCase()]};base64,` + readFileSync(resolve(base, rel)).toString('base64')
  const cache = {}, I = (rel) => (cache[rel] ||= img(rel))
  const data = {
    title: s.title, pitch: s.pitch, caption: CAPTION, palette: s.style?.palette || [],
    scenes: s.scenes.map((x) => ({
      id: x.id, title: x.title, alt: x.alt, duration: x.duration, transition: x.transition || 'turn', bg: I(x.background),
      layers: (x.layers || []).map((l) => ({ src: I(l.image), x: l.at.x, y: l.at.y, size: l.size || 0.25, animate: l.animate || 'none', delay: l.delay || 0 })),
      characters: (x.characters || []).map((c) => ({ name: cast[c.cast].name, src: I(cast[c.cast].image), x: c.at.x, y: c.at.y, size: c.size || 0.2, animate: c.animate || 'none', enter: c.enter || 'fade' })),
      lines: (x.lines || []).map((l, k, L) => { const at = l.at || 0; return { text: l.text, who: l.by === 'narrator' ? '' : cast[l.by].name, at, out: captionOutAt(at, k + 1 < L.length ? (L[k + 1].at || 0) : x.duration) } }),
    })),
  }
  const rough = readFileSync(resolve(HERE, 'rough.min.js'), 'utf8')
  mkdirSync(out, { recursive: true })
  const html = TEMPLATE.replace('__TITLE__', () => s.title.replace(/</g, '&lt;')).replace(/__OUT__/g, CAPTION.out).replace(/__IN__/g, CAPTION.in).replace('__ROUGH__', () => rough).replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c'))
  writeFileSync(resolve(out, name), html)
  return { scenes: data.scenes.length, bytes: html.length, file: resolve(out, name) }
}

const TEMPLATE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>__TITLE__</title>
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#2a2622;color:#2b2118;font:16px/1.4 Georgia,serif;overflow:hidden}
#book{position:fixed;inset:0;perspective:1600px;display:grid;place-items:center}
.scene{position:absolute;width:min(100vw,calc(100vh*1.5 - 90px));aspect-ratio:3/2;transform-origin:left center;backface-visibility:hidden;opacity:0;pointer-events:none;border-radius:6px;overflow:hidden;box-shadow:0 12px 40px #0008;background-size:cover;background-position:center}
.scene.on{opacity:1}
.scene.turn-in{animation:turnIn .9s ease both}.scene.turn-out{animation:turnOut .9s ease both;opacity:1}
.scene.fade-in{animation:fadeIn .8s ease both}.scene.fade-out{animation:fadeOut .8s ease both;opacity:1}
.scene.slide-in{animation:slideIn .7s ease both}.scene.slide-out{animation:slideOut .7s ease both;opacity:1}
@keyframes turnIn{from{transform:rotateY(-70deg);opacity:0}to{transform:none;opacity:1}}
@keyframes turnOut{from{transform:none}to{transform:rotateY(70deg);opacity:0}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}@keyframes fadeOut{from{opacity:1}to{opacity:0}}
@keyframes slideIn{from{transform:translateX(12%);opacity:0}to{transform:none;opacity:1}}@keyframes slideOut{from{transform:none}to{transform:translateX(-12%);opacity:0}}
.rs{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.piece{position:absolute;transform:translate(-50%,-100%);opacity:0;filter:drop-shadow(3px 5px 4px #0006)}
.piece img{width:100%;display:block}
.scene.play .piece{opacity:1;transition:opacity .5s,transform .8s cubic-bezier(.2,.9,.3,1.2)}
.e-left{transform:translate(-160%,-100%)}.e-right{transform:translate(60%,-100%)}.e-bottom{transform:translate(-50%,40%)}.e-top{transform:translate(-50%,-260%)}.e-fade{}
.scene.play .piece{transform:translate(-50%,-100%)}
.a-bob img{animation:bob 2.4s ease-in-out infinite}.a-sway img{transform-origin:50% 100%;animation:sway 3.2s ease-in-out infinite}
.a-rise img{animation:rise 1s cubic-bezier(.2,.9,.3,1.3) both}.a-pulse img{animation:pulse 1.8s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-4%)}}@keyframes sway{50%{transform:rotate(2.5deg)}}
@keyframes rise{from{transform:scaleY(.05);opacity:0}}@keyframes pulse{50%{transform:scale(1.05)}}
.cap{position:absolute;left:4%;right:4%;bottom:4%;display:grid;gap:6px;justify-items:start}
.line{position:relative;background:#f2e3bcee;border:2px solid #2b2118;border-radius:12px;padding:8px 14px;max-width:80%;opacity:0;transform:translateY(8px);transition:opacity __OUT__s,transform __OUT__s}
.line.show{opacity:1;transform:none;transition:opacity __IN__s,transform __IN__s}.line b{display:block;font:700 12px system-ui;letter-spacing:.1em;text-transform:uppercase;color:#c75b39}
h1{position:absolute;top:3%;left:3%;margin:0;padding:4px 14px;background:#f2e3bcdd;border-radius:999px;font-size:clamp(14px,2.4vw,24px)}
#ui{position:fixed;bottom:10px;left:0;right:0;display:flex;justify-content:center;gap:10px;align-items:center;font:600 13px system-ui;color:#f3e7cf}
button{font:600 14px system-ui;border:2px solid #f2e3bc;background:#0006;color:#f2e3bc;padding:8px 16px;border-radius:999px;cursor:pointer}button:disabled{opacity:.3}
#bar{position:fixed;top:0;left:0;height:4px;background:#e9a23b;width:0}
</style></head><body>
<div id="book"></div><div id="bar"></div>
<div id="ui"><button id="prev" aria-label="Back">←</button><span id="count"></span><button id="auto">Auto ▶</button><button id="next" aria-label="Next">→</button></div>
<script>__ROUGH__</script>
<script>
const D=__DATA__
const book=document.getElementById('book'),el=[],timers=[]
D.scenes.forEach((s,i)=>{const d=document.createElement('section');d.className='scene';d.style.backgroundImage='url('+s.bg+')';d.setAttribute('role','img');d.setAttribute('aria-label',s.alt)
 const h='<h1>'+s.title+'</h1>'
 const piece=(p,c,n)=>'<div class="piece e-'+(p.enter||'fade')+' a-'+p.animate+'" style="left:'+p.x*100+'%;top:'+p.y*100+'%;width:'+p.size*100+'%;transition-delay:'+(c)+'s"><img alt="'+(n||'')+'" src="'+p.src+'"></div>'
 d.innerHTML=h+s.layers.map(l=>piece(l,l.delay)).join('')+s.characters.map((c,k)=>piece(c,.2+k*.25,c.name)).join('')+'<div class="cap">'+s.lines.map(l=>'<div class="line">'+(l.who?'<b>'+l.who+'</b>':'')+l.text+'</div>').join('')+'</div>'
 book.appendChild(d);el.push(d)})
const NS='http://www.w3.org/2000/svg'
function sketch(host,seed,w,r){let s=host.querySelector(':scope>.rs');if(!s){s=document.createElementNS(NS,'svg');s.setAttribute('class','rs');host.appendChild(s)}
 const W=host.offsetWidth,H=host.offsetHeight;s.setAttribute('viewBox','0 0 '+W+' '+H);s.replaceChildren()
 s.appendChild(rough.svg(s).rectangle(w,w,W-2*w,H-2*w,{roughness:r,strokeWidth:w/1.5,stroke:'#2b2118',seed}))}
function sketchAll(){el.forEach((d,i)=>{sketch(d,i+1,6,2.2);sketch(d.querySelector('h1'),i+50,2,1.4);d.querySelectorAll('.line').forEach((l,k)=>sketch(l,i*9+k+100,2,1.4))})}
sketchAll();addEventListener('resize',sketchAll)
let cur=-1,auto=false,at
const bar=document.getElementById('bar')
function show(n){if(n<0||n>=D.scenes.length||n===cur)return
 timers.splice(0).forEach(clearTimeout);clearTimeout(at)
 const old=cur>=0?el[cur]:null,s=D.scenes[n],d=el[n],fwd=n>cur
 if(old){const t=D.scenes[fwd?n:cur].transition;old.className='scene '+t+'-out'+(fwd?'':'');setTimeout(()=>{if(old!==el[cur])old.className='scene'},900)}
 d.className='scene on '+s.transition+'-in';cur=n
 d.querySelectorAll('.line').forEach(l=>l.classList.remove('show'))
 requestAnimationFrame(()=>requestAnimationFrame(()=>d.classList.add('play')))
 s.lines.forEach((l,k)=>{const e=d.querySelectorAll('.line')[k];timers.push(setTimeout(()=>e.classList.add('show'),l.at*1000),setTimeout(()=>e.classList.remove('show'),l.out*1000))})
 bar.style.transition='none';bar.style.width='0';requestAnimationFrame(()=>{bar.style.transition='width '+s.duration+'s linear';bar.style.width='100%'})
 if(auto&&n<D.scenes.length-1)at=setTimeout(()=>show(n+1),s.duration*1000)
 document.getElementById('count').textContent=(n+1)+' / '+D.scenes.length
 prev.disabled=n===0;next.disabled=n===D.scenes.length-1}
const prev=document.getElementById('prev'),next=document.getElementById('next')
prev.onclick=()=>show(cur-1);next.onclick=()=>show(cur+1)
document.getElementById('auto').onclick=function(){auto=!auto;this.textContent=auto?'Auto ■':'Auto ▶';if(auto){const n=cur;cur=-1;show(n)}else clearTimeout(at)}
addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')show(cur+1);if(e.key==='ArrowLeft')show(cur-1)})
let x0;addEventListener('pointerdown',e=>x0=e.clientX);addEventListener('pointerup',e=>{if(x0==null)return;const dx=e.clientX-x0;if(Math.abs(dx)>40)show(cur+(dx<0?1:-1));x0=null})
show(0)
</script></body></html>`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), oi = args.indexOf('--out')
  if (!args[0] || oi < 0) { console.error('usage: tale-page.mjs <file.tale.dna.yaml> --out <dir>'); process.exit(2) }
  const { doc, base } = loadTale(args[0])
  const r = buildPage(doc, base, resolve(args[oi + 1]))
  console.log(`ok: ${r.scenes} scenes, ${(r.bytes / 1e6).toFixed(2)} MB -> ${r.file}`)
}

