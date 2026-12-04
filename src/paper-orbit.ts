// A single quiet orbit complements the existing text reveal; ?paperOrbit=off disables it.
export function mountPaperOrbit(host:HTMLElement,onComplete:()=>void=()=>{}){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('paperOrbit')==='off')return onComplete;
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');svg.classList.add('paper-orbit');svg.setAttribute('aria-hidden','true');
  const paths=Array.from({length:36},()=>{const p=document.createElementNS(ns,'path');p.setAttribute('fill','none');p.setAttribute('stroke','#ad304b');p.setAttribute('stroke-width','.65');p.setAttribute('stroke-linecap','round');svg.append(p);return p;});
  const dust=Array.from({length:22},(_,i)=>{const p=document.createElementNS(ns,'circle');p.setAttribute('r',String(.35+(i%3)*.12));p.setAttribute('fill','#a75064');svg.append(p);return p;});
  const star=document.createElementNS(ns,'path');star.setAttribute('d','M0 -6 Q1 -1 5 0 Q1 1 0 6 Q-1 1 -5 0 Q-1 -1 0 -6Z');star.setAttribute('fill','#9e2946');svg.append(star);host.append(svg);
  let width=0,height=0;
  const resize=()=>{width=host.clientWidth+64;height=host.clientHeight+160;svg.setAttribute('viewBox',`0 0 ${width} ${height}`);};
  new ResizeObserver(resize).observe(host);resize();
  const point=(u:number)=>{
    const a=-Math.PI/2+u*Math.PI*2;
    const x=Math.cos(a)*(width*.47),y=Math.sin(a)*(height*.35);
    return {x:width/2+x,y:height/2+y-x*.13,near:(Math.sin(a)+1)/2};
  };
  let launched=false;
  return ()=>{
    if(launched)return;launched=true;
    let elapsed=0,last=0;
    const draw=(now:number)=>{
      const rect=host.getBoundingClientRect();
      const center=rect.top+rect.height/2;
      const visible=!document.hidden&&center>innerHeight*.2&&center<innerHeight*.8;
      if(last&&visible)elapsed+=Math.min(50,now-last);last=now;
      const t=Math.max(0,Math.min(1,elapsed/1550));
      const eased=t*t*(3-2*t);
      const fade=Math.min(1,t/.09,(1-t)/.15);
      svg.style.opacity=String(Math.max(0,fade));
      paths.forEach((p,i)=>{
        const lag=i/36*.16,u=eased-lag;
        if(u<0){p.setAttribute('opacity','0');return;}
        const a=point(u),b=point(Math.max(0,u-.16/36));
        p.setAttribute('d',`M${a.x} ${a.y}L${b.x} ${b.y}`);
        p.setAttribute('opacity',String((.12+a.near*.4)*Math.pow(1-i/36,2.5)));
      });
      dust.forEach((p,i)=>{const u=eased-i/22*.19;const q=point(Math.max(0,u));p.setAttribute('cx',String(q.x+Math.sin(i*2.399+elapsed/1100)*i*.2));p.setAttribute('cy',String(q.y+Math.cos(i*2.399+elapsed/1300)*i*.25));p.setAttribute('opacity',String(u<0?0:Math.pow(1-i/22,2)*.45));});
      const q=point(eased);star.setAttribute('transform',`translate(${q.x} ${q.y}) scale(${.75+q.near*.25})`);
      if(elapsed<1550)requestAnimationFrame(draw);else {svg.remove();onComplete();}
    };
    requestAnimationFrame(draw);
  };
}
