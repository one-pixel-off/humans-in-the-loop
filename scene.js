const track = document.querySelector(".scroll-track");
const stage = document.querySelector(".stage");
const canvas = document.querySelector("#scene");
const view = canvas.getContext("2d");
const heroCopy = document.querySelector(".hero-copy");
const headline = document.querySelector("#opening-title");
const headlineForeground = document.querySelector("#headline-foreground");
const foreground = headlineForeground.getContext("2d");
const opening = document.querySelector(".opening");
const humans = document.querySelector(".humans");
const teamIntro = document.querySelector(".team-intro");
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
// Approved hero: version A. Alternative assets remain saved for later comparison.
const heroSequence = { folder: "hero-dec03", count: 121 };
const stillPreview = new URLSearchParams(location.search).get("hero") === "still";
const frameCount = stillPreview ? 1 : heroSequence.count;
const sequenceFolder = `${heroSequence.folder}/matte`;
const frames = new Array(frameCount);
const fullFolder = `${heroSequence.folder}/full`; // 1440x806, lighter than full-hq
const photoLayer = document.createElement("canvas");
const photo = photoLayer.getContext("2d");
const fullLayer = document.createElement("canvas");
const full = fullLayer.getContext("2d");
const starLayer = document.createElement("canvas");
starLayer.setAttribute("aria-hidden", "true");
starLayer.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none";
stage.append(starLayer);
const starView = starLayer.getContext("2d");
const rearTrailLayer = document.createElement("canvas");
const rearTrailView = rearTrailLayer.getContext("2d");
let trailHistory = [];
let trailSerial = 0;
const credits = [...document.querySelectorAll(".credit")];
const creditRows = credits.map(credit => [...credit.children]);
let creditTop = 0;
let introPoints = [];
let introTop = 0;
const loading = new Set();
let desiredFrame = 0;
let displayedFrame = 0;
let playbackPhase = 0;
let playbackTarget = 0;
let bridgeStarted = null;
const bridgeLoopDuration = 1600 / 1.5;
const introAssemblyDuration = 1100;
let cachedPlate = null;
let lastPaintKey = "";
let captionPhase = 0;
const captionDissolveDuration = 1100;
const captionFlightDuration = 1700;
const captionDuration = captionDissolveDuration + captionFlightDuration;
let captionStartOffset = 0;
let captionTarget = 0;
let captionGateSent = false;
let introReadySent = false;
let captionCompleteSent = false;
let playbackLockSent = false;
let secondScrollAnchor = null;
let completedGesture = 0;
let scrollGesture = 0;
let lastScrollEvent = -Infinity;
let sequenceReady = false;
let lastRenderTime = 0;

function loadFrame(index) {
  if (frames[index] || loading.has(index)) return Promise.resolve();
  loading.add(index);
  return new Promise(resolve => {
    const image = new Image();
    const matte = new Image();
    const background = new Image();
    image.decoding = matte.decoding = "async";
    const needsMatte = true; // Rear trails need occlusion for their entire lifetime, including late frames.
    let remaining = (stillPreview ? 1 : 2) + (needsMatte ? 1 : 0);
    const ready = async () => {
      if (--remaining) return;
      await Promise.all([image, matte, background].filter(asset => asset.naturalWidth).map(asset => asset.decode().catch(() => {})));
      if (image.naturalWidth) { image.matte = matte.naturalWidth ? matte : null; image.background = background.naturalWidth ? background : null; frames[index] = image; }
      loading.delete(index); requestRender(); resolve();
    };
    image.onload = image.onerror = matte.onload = matte.onerror = ready;
    background.onload = background.onerror = ready;
    const name = String(index + 1).padStart(4, "0") + ".webp";
    if (!stillPreview) background.src = `assets/${heroSequence.folder}/bg/${name}`;
    image.src = stillPreview ? "assets/hero-still/start.webp" : `assets/${fullFolder}/${name}`;
    if (needsMatte) matte.src = stillPreview ? "assets/hero-still/start-matte.webp" : `assets/${sequenceFolder}/${name}`;
  });
}

async function preloadSequence() {
  await loadFrame(0);
  document.documentElement.dataset.heroReady = "true";
  window.dispatchEvent(new Event("hero-ready"));
  await loadFrame(frameCount - 1);
  if (stillPreview || motionPreference.matches) return;
  // Load a sparse preview first, then fill the gaps with bounded concurrency.
  const order = [...Array.from({length: 25}, (_, i) => Math.round(i * (frameCount - 1) / 24)),
    ...Array.from({length: frameCount}, (_, i) => i)];
  let cursor = 0;
  await Promise.all(Array.from({length: 4}, async () => {
    while (cursor < order.length) await loadFrame(order[cursor++]);
  }));
  sequenceReady = true;
  document.documentElement.dataset.sequenceReady = "true";
  // Do not pull back a visitor who already scrolled well past the opening while frames loaded.
  if (window.scrollY > stage.clientHeight * .3) playbackLockSent = true;
  requestRender();
}

const layers = [canvas, photoLayer, fullLayer, headlineForeground, starLayer, rearTrailLayer];

let width = 0;
let height = 0;
let density = 1;
let pending = 0;
let entryStarted = document.documentElement.classList.contains("is-loading") ? null : performance.now();
const entryObserver = new MutationObserver(() => {
  if (!document.documentElement.classList.contains("is-loading")) {
    entryStarted = performance.now();
    entryObserver.disconnect();
    requestRender();
  }
});
if (entryStarted === null) entryObserver.observe(document.documentElement, {attributes: true, attributeFilter: ["class"]});
function entryOffset() {
  if (motionPreference.matches) return 0;
  const t = entryStarted === null ? 0 : clamp((performance.now() - entryStarted) / 1050);
  return Math.min(36, height * .045) * Math.pow(1 - t, 3);
}

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function lerp(start, end, fraction) {
  return start + (end - start) * fraction;
}

function ease(start, end, value) {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

function paintBackdrop() {
  view.fillStyle = "#161416";
  view.fillRect(0, 0, width, height);
}

function paintPlate(progress, mobile) {
  const movement = motionPreference.matches ? ease(.035, .70, progress) : clamp(playbackPhase * 2500 / 2500);
  const framePosition = movement * (frameCount - 1);
  desiredFrame = Math.floor(framePosition);
  if (motionPreference.matches) desiredFrame = progress < .35 ? 0 : frameCount - 1;
  if (!frames[desiredFrame]) loadFrame(desiredFrame);
  let index = desiredFrame;
  if (!frames[index]) {
    index = frames.reduce((best, frame, i) => frame && Math.abs(i - desiredFrame) < Math.abs(best - desiredFrame) ? i : best,
      frames[displayedFrame] ? displayedFrame : 0);
  }
  const image = frames[index];
  if (!image) return;
  displayedFrame = index;
  const nextIndex = Math.min(index + 1, frameCount - 1);
  if (!frames[nextIndex]) loadFrame(nextIndex);
  const next = frames[nextIndex];
  const blend = !motionPreference.matches && index === desiredFrame && next ? framePosition - index : 0;
  // Fractional frames remove the hard 24 fps steps during slow scrubbing.
  const drawPair = (context, first, second, ...rect) => {
    context.drawImage(first, ...rect);
    if (blend > 0 && second) {
      context.globalAlpha = blend;
      context.drawImage(second, ...rect);
      context.globalAlpha = 1;
    }
  };
  const ratio = image.naturalWidth / image.naturalHeight;
  // Begin wider, then gently approach the approved final composition.
  const finalWidth = mobile ? width * .88 : Math.min(width * .72, height * 1.32);
  const zoom = lerp(.82, 1, ease(0, .84, progress));
  const photoWidth = finalWidth * zoom;
  const photoHeight = photoWidth / ratio;
  const x = (width - photoWidth) / 2;
  const y = height * lerp(.405, mobile ? .20 : .12, ease(.08, .70, progress)) + entryOffset() * (1 - ease(0, .12, progress));
  // Smooth per-frame studio extension sampled from the video's empty boundaries.
  if (image.background) {
    const bg = image.background;
    const backgroundHeight = finalWidth / ratio;
    const bx = width / 2 - finalWidth, by = y - backgroundHeight;
    const bw = finalWidth * 2, bh = backgroundHeight * 2.4;
    if (by > 0) drawPair(view, bg, next?.background, 0, 0, bg.naturalWidth, 1, bx, 0, bw, by + 1);
    drawPair(view, bg, next?.background, bx, by, bw, bh);
    if (by + bh < height) drawPair(view, bg, next?.background, 0, bg.naturalHeight - 1, bg.naturalWidth, 1, bx, by + bh - 1, bw, height - by - bh + 1);
  }
  full.clearRect(0, 0, width, height);
  drawPair(full, image, next, x, y, photoWidth, photoHeight);
  // A broad background feather with an opaque silhouette around the heads.
  // Reuse the foreground buffer as a mask before painting the headline overlap.
  photo.clearRect(0, 0, width, height);
  const horizontal = photo.createLinearGradient(x, 0, x + photoWidth, 0);
  horizontal.addColorStop(0, "#fff0"); horizontal.addColorStop(.14, "#fff");
  horizontal.addColorStop(.86, "#fff"); horizontal.addColorStop(1, "#fff0");
  photo.fillStyle = horizontal; photo.fillRect(0, 0, width, height);
  photo.globalCompositeOperation = "destination-in";
  const vertical = photo.createLinearGradient(0, y, 0, y + photoHeight);
  vertical.addColorStop(0, "#fff0");
  vertical.addColorStop(.035, "#ffffff08");
  vertical.addColorStop(index < Math.ceil(frameCount * .52) ? .10 : .06, "#ffffff70");
  vertical.addColorStop(index < Math.ceil(frameCount * .52) ? .20 : .10, "#fff");
  vertical.addColorStop(.72, "#fff"); vertical.addColorStop(1, "#fff0");
  photo.fillStyle = vertical; photo.fillRect(0, 0, width, height);
  if (image.matte && index < Math.ceil(frameCount * .52)) {
    photo.save();
    photo.beginPath(); photo.rect(x, y, photoWidth, photoHeight * .48); photo.clip();
    photo.globalCompositeOperation = "lighter";
    photo.globalAlpha = 1 - blend;
    photo.drawImage(image.matte, x, y, photoWidth, photoHeight);
    if (blend > 0 && next?.matte) {
      photo.globalAlpha = blend;
      photo.drawImage(next.matte, x, y, photoWidth, photoHeight);
    }
    photo.restore();
  }
  photo.globalAlpha = 1;
  photo.globalCompositeOperation = "source-over";
  full.globalCompositeOperation = "destination-in";
  full.drawImage(photoLayer, 0, 0, photoLayer.width, photoLayer.height, 0, 0, width, height);
  full.globalCompositeOperation = "source-over";
  view.drawImage(fullLayer, 0, 0, fullLayer.width, fullLayer.height, 0, 0, width, height);
  // Fade the cropped lower edge into the sampled background, not an opaque rectangle.
  photo.clearRect(0, 0, width, height);
  // This alpha layer is used exclusively where the headline overlaps the people.
  if (image.matte && progress < .43) {
    photo.globalAlpha = 1 - blend;
    photo.drawImage(image.matte, x, y, photoWidth, photoHeight);
    if (blend > 0 && next?.matte) {
      photo.globalCompositeOperation = "lighter";
      photo.globalAlpha = blend;
      photo.drawImage(next.matte, x, y, photoWidth, photoHeight);
    }
    photo.globalAlpha = 1;
    // Use segmentation only as alpha: keep the original frame's sharp colour detail.
    photo.globalCompositeOperation = "source-in";
    // One compositing pass only. Repeating source-in for the next frame
    // multiplied the mask alpha by blend and made the headline flash through.
    photo.drawImage(fullLayer, 0, 0, fullLayer.width, fullLayer.height, 0, 0, width, height);
    photo.globalCompositeOperation = "source-over";
  }
  stage.dataset.frame = String(index + 1);
  return { x, y, width: photoWidth, height: photoHeight, frameProgress: (index + blend) / Math.max(1, frameCount - 1), matte: image.matte, nextMatte: next?.matte, blend };
}

function smoother(value) {
  const t=clamp(value);
  return t*t*t*(t*(t*6-15)+10);
}

function paintFirefly(plate) {
  starView.clearRect(0,0,width,height);
  rearTrailView.clearRect(0,0,width,height);
  if(!plate || motionPreference.matches) { trailHistory=[]; return; }
  const now=performance.now();
  if(playbackPhase===0)trailHistory=[];
  const lowY=creditTop-18, left=width/2-plate.width*.44, right=width/2+plate.width*.34;
  let point=null, alpha=0, behind=false, trailOpacity=1;
  if(captionPhase>0) {
    const elapsed=captionPhase*captionDuration;
    const t=clamp((elapsed-captionDissolveDuration)/captionFlightDuration);
    // Ease into a shallow travelling wave, with gentle perspective breathing.
    const u=smoother(t);
    const wave=Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u);
    point={x:lerp(left,right,u),y:lowY+captionStartOffset*(1-smoother(elapsed/400))-wave*Math.min(24,height*.035),depth:1+wave*.16};
    alpha=ease(0,.12,t)*(1-ease(.88,1,t));
  } else if(playbackPhase===1 && bridgeStarted!==null) {
    const elapsed=now-bridgeStarted;
    const u=clamp(elapsed/bridgeLoopDuration);
    // Reverse the curl, then retreat upwards into depth before Introducing starts.
    const a=-(.65*u+1.7*u*u-1.35*u*u*u)*Math.PI*2;
    const retreat=smoother((u-.35)/.65);
    const curlX=30*(Math.cos(a)-1),curlY=26*Math.sin(a),tilt=.22;
    point={
      x:left+curlX*Math.cos(tilt)-curlY*Math.sin(tilt)-retreat*42,
      y:lowY+curlX*Math.sin(tilt)+curlY*Math.cos(tilt)-retreat*48,
      depth:lerp(1,.12,retreat)
    };
    alpha=.95*(1-smoother((u-.48)/.49));
    trailOpacity=1-smoother((u-.55)/.45);
    if(u>=1) {point=null;trailHistory=[];}
  } else if(playbackPhase>0) {
    // Follow the actual displayed video frame, including any decoding delay.
    const t=clamp(plate.frameProgress);
    // Enter at the rear-right shoulder; the lit near arc travels right to left.
    const orbitT=lerp(t,smoother(t),.3);
    const turn=lerp(-.62,Math.PI,orbitT);
    const rx=plate.width*.41, ry=plate.height*.23;
    const orbitX=width/2+rx*Math.cos(turn);
    const orbitY=plate.y+plate.height*.48+ry*Math.sin(turn)-Math.cos(turn)*plate.height*.055;
    point={x:orbitX,y:orbitY};
    if(t>.66) {
      const orbitAt=(v)=>{
        const angle=lerp(-.62,Math.PI,lerp(v,smoother(v),.3));
        return {x:width/2+rx*Math.cos(angle),y:plate.y+plate.height*.48+ry*Math.sin(angle)-Math.cos(angle)*plate.height*.055};
      };
      const start=orbitAt(.66),before=orbitAt(.6599),after=orbitAt(.6601);
      const u=(t-.66)/.34,u2=u*u,u3=u2*u;
      const h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
      // Match the reversed curl's upward tangent without a corner.
      const speed=26*Math.PI*2*.65/bridgeLoopDuration*2500;
      const endXVelocity=Math.sin(.22)*speed,endYVelocity=-Math.cos(.22)*speed;
      point={
        x:h00*start.x+h10*(after.x-before.x)/.0002*.34+h01*left+h11*endXVelocity*.34,
        y:h00*start.y+h10*(after.y-before.y)/.0002*.34+h01*lowY+h11*endYVelocity*.34
      };
    }
    behind=turn<0;
    alpha=ease(0,.035,t)*(behind?.9:1);
  }
  trailHistory=trailHistory.filter(p=>now-p.time<2400);
  if(point && alpha>.01) {
    const prev=trailHistory[trailHistory.length-1];
    if(!prev || (Math.hypot(point.x-prev.x,point.y-prev.y)>.7 && now-prev.time>10)) {
      trailHistory.push({...point,time:now,alpha,behind,id:trailSerial++});
      if(trailHistory.length>230)trailHistory.shift();
    }
  }
  drawMist(rearTrailView,now,true,trailOpacity);
  if(point && behind)drawStar(point,alpha,rearTrailView);
  const matte=plate.matte;
  if(matte) {
    rearTrailView.globalCompositeOperation="destination-out";
    // Conservative union of adjacent masks prevents bright leaks at moving silhouettes.
    rearTrailView.drawImage(matte,plate.x,plate.y,plate.width,plate.height);
    if(plate.blend>0 && plate.nextMatte) rearTrailView.drawImage(plate.nextMatte,plate.x,plate.y,plate.width,plate.height);
    rearTrailView.globalCompositeOperation="source-over";
  }
  starView.drawImage(rearTrailLayer,0,0,rearTrailLayer.width,rearTrailLayer.height,0,0,width,height);
  drawMist(starView,now,false,trailOpacity);
  if(point && !behind && alpha>.001)drawStar(point,alpha);
}

function drawMist(ctx,now,behind,opacity=1) {
  const points=trailHistory;
  if(points.length<2)return;
  const random=(seed)=>{const v=Math.sin(seed*127.1+311.7)*43758.5453;return v-Math.floor(v);};
  const distances=new Float32Array(points.length);
  for(let i=points.length-2;i>=0;i--) distances[i]=distances[i+1]+Math.hypot(points[i+1].x-points[i].x,points[i+1].y-points[i].y);
  const tailLength=Math.max(1,distances[0]);
  ctx.save();
  ctx.globalAlpha=opacity;
  ctx.lineCap="round";ctx.lineJoin="round";
  // A luminous core follows the exact orbit and fades smoothly along the ageing tail.
  for(let i=1;i<points.length;i++) {
    const p=points[i],prev=points[i-1];
    if(p.behind!==behind || prev.behind!==behind)continue;
    const age=clamp((now-p.time)/2400);
    // Fade by visible arc length as well as age, including during the first short sweep.
    const tail=distances[i]/tailLength;
    const dissolve=smoother((tail-.32)/.43);
    const opacity=Math.min(p.alpha,prev.alpha)*(1-ease(.15,.8,age))*Math.pow(1-dissolve,2);
    for(const [lineWidth,strength,color] of [[1.8,.065,"245,238,255"],[.48,.82,"255,250,255"]]) {
      ctx.lineWidth=lineWidth*(p.depth||1)*(1-tail*.55);
      ctx.strokeStyle=`rgba(${color},${opacity*strength})`;
      ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(p.x,p.y);ctx.stroke();
    }
  }
  // A few independently drifting grains soften the fading tail.
  for(let i=1;i<points.length;i++) {
    const p=points[i],prev=points[i-1];
    if(p.behind!==behind || prev.behind!==behind)continue;
    const age=clamp((now-p.time)/2400);
    const dx=p.x-prev.x,dy=p.y-prev.y,length=Math.hypot(dx,dy)||1;
    const nx=-dy/length,ny=dx/length;
    for(let n=0;n<8;n++) {
      const seed=p.id*13+n;
      const life=.60+random(seed+2)**3*.40;
      const tail=distances[i]/tailLength;
      const density=.025+.975*Math.pow(1-tail,1.8);
      const survival=1-ease(density-.09,density+.09,random(seed+25));
      const fade=survival*(1-ease(life*.55,life,age))*(1-ease(.82,1,tail));
      if(fade<.005)continue;
      const u=random(seed+4), side=random(seed+8)*2-1;
      const spread=1.1+smoother(tail)*19;
      const drift=side*spread+Math.sin(age*5+seed)*age*3;
      const along=(random(seed+12)-.5)*age*17;
      const x=lerp(prev.x,p.x,u)+nx*drift+dx/length*along;
      const y=lerp(prev.y,p.y,u)+ny*drift+dy/length*along+age*age*6;
      const opacity=p.alpha*fade*(.4+random(seed+16)*.5);
      const radius=(.24+random(seed+20)*.38)*(1-age*.3);
      ctx.fillStyle=`rgba(250,244,255,${opacity})`;
      ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
      // Tiny low-opacity halos on a few grains keep the tail luminous without a solid ribbon.
      if(n%3===0 && age<.55) {
        ctx.fillStyle=`rgba(245,237,255,${opacity*.05*(1-age/.55)})`;
        ctx.beginPath();ctx.arc(x,y,radius*3.2,0,Math.PI*2);ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawStar(point, alpha, ctx = starView) {
  ctx.save(); ctx.globalAlpha = alpha;
  const depth=point.depth||1;
  ctx.translate(point.x,point.y);ctx.scale(depth,depth);ctx.translate(-point.x,-point.y);
  const halo = ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,38);
  halo.addColorStop(0,"#ffffff70"); halo.addColorStop(.14,"#f8f0ff40"); halo.addColorStop(.4,"#e8d5f512"); halo.addColorStop(1,"#e8d5f500");
  ctx.fillStyle=halo; ctx.fillRect(point.x-38,point.y-38,76,76);
  // Sparse orbiting motes keep the waiting crystal alive without obscuring its silhouette.
  const clock = performance.now() / 1000;
  for (let i=0;i<7;i++) {
    const angle = clock * (.45 + (i%3)*.12) + i * 2.399;
    const radius = 5 + (i%5)*2.6;
    const x=point.x+Math.cos(angle)*radius;
    const y=point.y+Math.sin(angle)*radius*.7;
    ctx.fillStyle=`rgba(255,229,235,${.2+.25*(.5+.5*Math.sin(clock*1.2+i))})`;
    ctx.beginPath();ctx.arc(x,y,.45+(i%3)*.2,0,Math.PI*2);ctx.fill();
  }
  ctx.translate(point.x,point.y); ctx.rotate(-.12); ctx.scale(.72,.72);
  ctx.shadowColor="#ffffff"; ctx.shadowBlur=3; ctx.fillStyle="#fff";
  ctx.beginPath(); ctx.moveTo(0,-8);
  ctx.quadraticCurveTo(1.5,-1.5,7,0); ctx.quadraticCurveTo(1.5,1.5,0,8);
  ctx.quadraticCurveTo(-1.5,1.5,-7,0); ctx.quadraticCurveTo(-1.5,-1.5,0,-8);
  ctx.fill(); ctx.restore();
}

function prepareIntroParticles() {
  const sample = document.createElement("canvas");
  sample.width = 360; sample.height = 80;
  const ctx = sample.getContext("2d", {willReadFrequently:true});
  const style = getComputedStyle(teamIntro);
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff"; ctx.fillText("Introducing",180,40);
  const pixels=ctx.getImageData(0,0,360,80).data;
  introPoints=[];
  for(let y=0;y<80;y+=2) for(let x=0;x<360;x+=2) {
    if(pixels[(y*360+x)*4+3]>70) {
      const i=introPoints.length;
      introPoints.push({x:x-180,y:y-40,dx:Math.sin(i*12.989)*100,dy:Math.cos(i*7.123)*45,r:.5+(i%3)*.15});
    }
  }
}

let lastVaporState = "";
function paintIntroParticles(now) {
  const introElapsed=bridgeStarted===null ? -1 : now-bridgeStarted-(motionPreference.matches?0:bridgeLoopDuration);
  const introActive=introElapsed>=0 && playbackPhase>.99;
  if (document.documentElement.classList.contains("vapor-ready")) {
    const state = introActive ? (captionPhase > 0 ? "out" : "show") : "hidden";
    if (state !== lastVaporState) { lastVaporState = state; dispatchEvent(new CustomEvent("hero-intro-vapor", {detail:state})); }
    return;
  }
  const active = introActive;
  const assembling = active ? ease(0, 750, introElapsed) : 0;
  const dissolve = ease(0, 350, captionPhase*captionDuration);
  const textOpacity = active ? ease(.72, 1, assembling)*(1-ease(0,.28,dissolve)) : 0;
  teamIntro.style.opacity = textOpacity;
  teamIntro.style.transform = "translate(-50%, 0)";
  teamIntro.setAttribute("aria-hidden", textOpacity < .1 ? "true":"false");
  if(!active || motionPreference.matches) return;
  const assemblingDust = (1-ease(.72,1,assembling))*ease(0,.15,assembling);
  const dispersingDust = (1-ease(.35,1,dissolve));
  const opacity = captionPhase>0 ? dispersingDust : assemblingDust;
  if(opacity<.001) return;
  const spread = captionPhase>0 ? dissolve : 1-assembling;
  const ctx=starView; ctx.save();
  ctx.fillStyle="#e9dce0";
  const baseline = introTop + teamIntro.offsetHeight/2;
  for(const p of introPoints) {
    ctx.globalAlpha=opacity*.8;
    ctx.beginPath();ctx.arc(width/2+p.x+p.dx*spread,baseline+p.y+p.dy*spread,p.r,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

function paintHeadlineForeground(plate, visible, offset) {
  foreground.clearRect(0, 0, width, height);
  if (!plate || !visible) return;

  foreground.save();
  foreground.beginPath();
  const top = heroCopy.offsetTop + headline.offsetTop + offset;
  foreground.rect(0, top, width, headline.offsetHeight + 4);
  foreground.clip();
  foreground.drawImage(photoLayer, 0, 0, photoLayer.width, photoLayer.height, 0, 0, width, height);
  foreground.restore();
}

function render(now) {
  pending = 0;
  if (!width || !height) return;
  // With .has-curtain the track is one screen longer: the scene finishes, then holds
  // while the next section slides over it (--cover runs 0 → 1 during that last screen).
  const overlap = track.classList.contains("has-curtain") && track.offsetHeight > stage.offsetHeight * 2
    ? stage.offsetHeight : 0;
  const distance = track.offsetHeight - stage.offsetHeight - overlap;
  const scrolled = -track.getBoundingClientRect().top;
  const realProgress = clamp(scrolled / Math.max(1, distance));
  const cover = overlap ? clamp((scrolled - distance) / overlap) : 0;
  stage.style.setProperty("--cover", ease(0, 1, cover).toFixed(3));
  if (realProgress === 1 && (cover === 1 || stage.getBoundingClientRect().bottom <= 0)) return;

  // Scroll starts a complete time-based shot; it no longer seeks a few frames per tick.
  // Separate thresholds avoid chatter near the beginning. Native page scrolling stays free.
  if (scrolled > 32) playbackTarget = 1;
  else if (scrolled < 8) playbackTarget = 0;
  if (playbackTarget && sequenceReady && !playbackLockSent) {
    playbackLockSent=true;
    dispatchEvent(new Event("hero-playback-start"));
  }
  const dt = document.hidden ? 0 : Math.min(100, Math.max(0, now - lastRenderTime));
  lastRenderTime = now;
  if (motionPreference.matches) playbackPhase = playbackTarget;
  else if (sequenceReady) {
    const step = dt / 2500;
    playbackPhase += Math.sign(playbackTarget - playbackPhase) * Math.min(step, Math.abs(playbackTarget - playbackPhase));
  }
  // The second flight requires a fresh gesture after the first shot has finished.
  if (playbackPhase === 1 && secondScrollAnchor === null) {
    secondScrollAnchor = scrolled;
    bridgeStarted = now;
    completedGesture = scrollGesture;
  }
  if (bridgeStarted !== null && now-bridgeStarted>=(motionPreference.matches?0:bridgeLoopDuration)+introAssemblyDuration && !introReadySent) {
    introReadySent=true;
    dispatchEvent(new Event("hero-intro-ready"));
  }
  if (secondScrollAnchor !== null && scrolled < secondScrollAnchor - 24) captionTarget = 0;
  if (playbackTarget === 0) {
    captionTarget = 0;
    captionGateSent = false;
    introReadySent=false; captionCompleteSent=false; playbackLockSent=false;
    secondScrollAnchor = null;
    bridgeStarted = null;
  }
  if (captionTarget === 1 && !captionGateSent) {
    captionGateSent = true;
    window.dispatchEvent(new Event("hero-caption-start"));
  }
  if (motionPreference.matches) captionPhase = captionTarget;
  else captionPhase += Math.sign(captionTarget - captionPhase) * Math.min(dt / captionDuration, Math.abs(captionTarget - captionPhase));
  if(captionPhase===1 && !captionCompleteSent) {
    captionCompleteSent=true;
    dispatchEvent(new Event("hero-caption-complete"));
  }
  const settling = playbackPhase !== playbackTarget || captionPhase !== captionTarget;
  stage.dataset.captionPhase = captionPhase.toFixed(3);
  const progress = clamp(playbackPhase * 2500 / 2500) * .84;
  stage.dataset.playback = settling ? (playbackTarget ? "forward" : "reverse") : "paused";
  const mobile = width <= 700;
  const lift = motionPreference.matches ? 0 : -height * .46 * ease(0, .52, progress);
  const openingOpacity = 1 - ease(.115, .43, progress);
  const showNavigation = progress >= .43;
  if (stage.dataset.navigation !== String(showNavigation)) {
    stage.dataset.navigation = String(showNavigation);
    dispatchEvent(new Event("hero-navigation-change"));
  }
  const captionTime = smoother(clamp((captionPhase * captionDuration - captionDissolveDuration) / captionFlightDuration)) * 1100;
  const teamOpacity = ease(0, 90, captionTime);

  heroCopy.style.transform = "translateY(" + lift + "px)";
  opening.style.opacity = openingOpacity;
  opening.classList.toggle("is-visible", openingOpacity > .015);
  humans.style.opacity = teamOpacity;
  humans.classList.toggle("is-visible", teamOpacity > .035);
  humans.style.setProperty("--credit-rise", "0px");
  creditRows.forEach((rows, column) => {
    rows.forEach((element, row) => {
      const start = 40 + column * 330 + row * 55;
      const reveal = motionPreference.matches ? captionTarget : ease(start, start + 170, captionTime);
      element.style.opacity = reveal;
      element.style.transform = `translateY(${(1-reveal)*9}px)`;
      element.style.filter = "none";
    });
  });
  stage.style.setProperty("--scrim-opacity", Math.max(ease(.55, .84, progress) * .68, ease(.65, 1, playbackPhase) * .58));

  // Idle hint animates only its small overlay; do not repaint the video underneath.
  const paintKey = [width,height,progress,entryOffset().toFixed(2),frames[desiredFrame] ? 1 : 0].join(":");
  if (paintKey !== lastPaintKey) {
    paintBackdrop(progress);
    cachedPlate = paintPlate(progress, mobile);
    paintHeadlineForeground(cachedPlate, openingOpacity > .015, lift);
    lastPaintKey = paintKey;
  }
  paintFirefly(cachedPlate);
  paintIntroParticles(now);
  if (!motionPreference.matches && (settling || trailHistory.length > 0 || (playbackPhase === 1 && captionPhase === 0 && bridgeStarted !== null) || (entryStarted !== null && performance.now() - entryStarted < 1050))) requestRender();
}

function requestRender() {
  if (!pending) pending = requestAnimationFrame(render);
}

function resize() {
  lastPaintKey = "";
  trailHistory = [];
  width = stage.clientWidth;
  height = stage.clientHeight;
  density = Math.min(devicePixelRatio || 1, 2);
  for (const layer of layers) {
    // The particle overlay needs fewer pixels than the photographic layers.
    const layerDensity = (layer === starLayer || layer === rearTrailLayer) ? Math.min(density, 1.25) : density;
    layer.width = Math.round(width * layerDensity);
    layer.height = Math.round(height * layerDensity);
    const context = layer.getContext("2d");
    context.setTransform(layerDensity, 0, 0, layerDensity, 0, 0);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "medium";
  }
  creditTop = document.querySelector(".credits").offsetTop;
  introTop = height * .87;
  stage.style.setProperty("--intro-top", `${introTop}px`);
  prepareIntroParticles();
  requestRender();
}

window.addEventListener("scroll", () => {
  const now = performance.now();
  if (now - lastScrollEvent > 180) scrollGesture++;
  lastScrollEvent = now;
  requestRender();
}, { passive: true });
window.addEventListener("hero-caption-request", () => {
  if(playbackPhase===1 && introReadySent && captionTarget!==1) {
    captionStartOffset=0;
    trailHistory=[];
    captionTarget=1; requestRender();
  }
});
document.fonts?.ready.then(resize);
window.addEventListener("resize", resize, { passive: true });
motionPreference.addEventListener("change", requestRender);
resize();

preloadSequence();

// Two separated glints answer each other, without moving the H letters.
const logoStars = [...document.querySelectorAll(".logo-twinkle")];
let lastPair = [];
function flashLogoStar(index) {
  if (motionPreference.matches || document.hidden) return;
  const star = logoStars[index];
  star.classList.add("is-twinkling");
  star.addEventListener("animationend", () => star.classList.remove("is-twinkling"), { once: true });
}
function twinkleNextStar() {
  if (!motionPreference.matches && !document.hidden && entryStarted !== null && performance.now() - entryStarted > 2050 && logoStars.length === 8) {
    const candidates = [0, 1, 2, 3].filter(i => !lastPair.includes(i));
    const first = candidates[Math.floor(Math.random() * candidates.length)];
    // Opposite lower arc, so the accents read across the infinity symbol.
    const second = 4 + ((first + 2) % 4);
    flashLogoStar(first);
    setTimeout(() => flashLogoStar(second), 120);
    lastPair = [first, second];
  }
  setTimeout(twinkleNextStar, 950 + Math.random() * 250);
}
twinkleNextStar();

