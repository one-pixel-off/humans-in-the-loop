const overlay = document.querySelector('.preloader');
const canvas = overlay.querySelector('canvas');
const ctx = canvas.getContext('2d');
const label = overlay.querySelector('.preloader-label');
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let w, h, raf, finished = false, exitAt = null;
const started = performance.now();
let ready = false;
const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
function resize() {
  w = innerWidth; h = innerHeight;
  const d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = w * d; canvas.height = h * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
function finish() {
  if (finished) return;
  finished = true;
  cancelAnimationFrame(raf);
  window.scrollTo(0,0);
  dispatchEvent(new Event("site-start-reset"));
  root.classList.remove('is-loading');
  overlay.remove();
  removeEventListener('resize', resize);
  clearTimeout(safety);
}
const safety = setTimeout(finish, 60000);
Promise.all([document.fonts.ready, new Promise(resolve => {
  if (root.dataset.heroReady) resolve();
  else addEventListener('hero-ready', resolve, {once:true});
})]).then(() => { ready = true; });
function draw(now) {
  if (finished) return;
  const elapsed = now - started;
  if (ready && reduced.matches) { finish(); return; }
  // Exit at the middle crossing, keeping the orbit and flight continuous.
  const lap = 1200;
  if (ready && elapsed >= 1800 && exitAt === null) exitAt = Math.ceil(elapsed / (lap / 2)) * (lap / 2);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#08090b'; ctx.fillRect(0, 0, w, h);
  // Slow, dim pools of light stay on the periphery; the center remains black.
  const seconds = elapsed / 1000;
  function edgeGlow(x, y, rx, ry, color) {
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0, color);g.addColorStop(.4,color.replace(/[^,]+\)$/,'.045)'));
    g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;
    ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  edgeGlow(w*(1.04 + .035*Math.sin(seconds*.36)),h*(.58+.16*Math.sin(seconds*.28)),w*.42,h*.7,'rgba(144,23,47,.16)');
  edgeGlow(w*(-.08 + .025*Math.sin(seconds*.31)),h*(.38+.15*Math.cos(seconds*.26)),w*.36,h*.62,'rgba(38,125,115,.095)');
  const radiusLoop = Math.min(w * .12, 60) * .70;
  // Two exact tangent circles. Both join with the same tangent at the centre.
  const pos = phase => {
    const t=((phase%(Math.PI*2))+Math.PI*2)%(Math.PI*2);
    const right=t<Math.PI, angle=2*(right?t:t-Math.PI);
    return {x:w/2+(right?1:-1)*radiusLoop*(1-Math.cos(angle)),y:h/2+radiusLoop*Math.sin(angle)};
  };
  const phase = Math.min(elapsed, exitAt ?? elapsed) / lap * Math.PI * 2;
  const flying = exitAt !== null && elapsed >= exitAt;
  const t = flying ? Math.min(1, (elapsed - exitAt)/1450) : 0;
  if(label) label.style.opacity=String(1-smooth(t*2.5));
  if (!reduced.matches) {
    ctx.globalAlpha = 1 - smooth(Math.min(1, t*3));
    // Only the moving star draws the mark: no pre-painted infinity outline.
    const tailSpan=Math.min(phase,Math.PI*1.5);
    ctx.lineCap='round';
    for (let i=100;i>0;i--) {
      const age=i/100;
      const p=pos(phase-age*tailSpan),q=pos(phase-(i-1)/100*tailSpan);
      const opacity=Math.pow(1-smooth((age-.3)/.45),2)*.82;
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);
      ctx.strokeStyle=`rgba(250,244,255,${opacity})`;ctx.lineWidth=.48*(1-age*.55);ctx.stroke();
    }
    for(let i=0;i<240;i++) {
      const age=i/240;
      const seed=Math.sin(i*127.1+3.7)*43758.5453;
      const noise=seed-Math.floor(seed);
      const density=.025+.975*Math.pow(1-age,1.8);
      const survival=1-smooth((noise-density+.09)/.18);
      const q=pos(phase-age*tailSpan);
      const spread=1+age*age*13;
      const angle=i*2.399+seconds*.3;
      const opacity=survival*(1-smooth((age-.82)/.18))*(.4+noise*.45);
      ctx.fillStyle=`rgba(250,244,255,${opacity})`;
      ctx.beginPath();ctx.arc(q.x+Math.cos(angle)*spread,q.y+Math.sin(angle)*spread,.24+noise*.38,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const p = flying || reduced.matches ? {x:w/2,y:h/2} : pos(phase);
  // Keep the crystal through the approach; round it only near the viewer.
  const morph = smooth((t-.20)/.52);
  const spin = Math.PI*1.5*smooth(t/.8);
  const radius = 7.7 + 54*Math.pow(t,2) + Math.pow(clamp((t-.48)/.52),3)*Math.hypot(w,h)*1.12;
  const opening = smooth((t-.56)/.24);
  const haloRadius = radius*(2.6-morph*.9)+24;
  const halo = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,haloRadius);
  halo.addColorStop(0,`rgba(255,224,214,${.15*(1-opening)})`);
  halo.addColorStop(.33,`rgba(210,81,95,${.09*(1-t)})`);
  halo.addColorStop(1,'rgba(210,81,95,0)');
  ctx.fillStyle=halo;ctx.fillRect(p.x-haloRadius,p.y-haloRadius,haloRadius*2,haloRadius*2);
  function crystalPath(size) {
    ctx.beginPath();
    for (let i=0;i<=192;i++) {
      const angle=i/192*Math.PI*2;
      const star=1/Math.pow(Math.sqrt(Math.abs(Math.cos(angle)))+Math.sqrt(Math.abs(Math.sin(angle))),2);
      const r=size*(star+(1-star)*morph);
      const x=p.x+Math.cos(angle+spin)*r,y=p.y+Math.sin(angle+spin)*r;
      i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
    }
    ctx.closePath();
  }
  if (opening < 1) {
    ctx.save();ctx.globalAlpha=1-opening;
    crystalPath(radius);ctx.fillStyle='#faf4ff';
    ctx.shadowColor='#eee2ff';ctx.shadowBlur=15+24*t;ctx.fill();ctx.restore();
  }
  if (opening > 0) {
    // Feathered transparent aperture reveals the actual page: no outline stroke.
    ctx.save();ctx.globalCompositeOperation='destination-out';
    ctx.globalAlpha=opening;ctx.filter=`blur(${12+38*morph}px)`;
    crystalPath(radius);ctx.fillStyle='#000';ctx.fill();ctx.restore();
  }
  if (t >= 1) { finish(); return; }
  raf=requestAnimationFrame(draw);
}
addEventListener('resize',resize);
resize();raf=requestAnimationFrame(draw);
