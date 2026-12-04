// Scroll behaviour for everything after the opening scene (scene.js still owns the hero).
// One rAF-throttled pass per scroll frame reads a few rects and writes CSS variables and
// state classes; the layouts and transitions themselves live in page.css.

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const wide = matchMedia("(min-width: 861px)");
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const lerp = (from, to, t) => from + (to - from) * t;
const smooth = t => t * t * (3 - 2 * t);
const span = (value, from, to) => clamp((value - from) / (to - from)); // 0 → 1 between two marks

let vw = innerWidth;
let vh = innerHeight;
let pinned = false;

// ---------- smooth scrolling ----------
const lenis = window.Lenis ? new window.Lenis({ autoRaf: true, lerp: .1 }) : null;

// Smooth scrolling stays stopped until the preloader is done.
if (root.classList.contains("is-loading")) lenis?.stop();
addEventListener("site-start-reset",()=>{if(lenis){lenis.start();lenis.scrollTo(0,{immediate:true,force:true});}else scrollTo(0,0);});

// A gesture advances one completed scene; wheel momentum never queues another.
let captionGate = null;
let heroReleased = false;
function releaseCaptionGate() {
  if (!captionGate) return;
  root.removeAttribute("data-caption-hold");
  captionGate = null;
  lenis?.start();
}
function lockHero() {
  if (reduced.matches || heroReleased || captionGate) return;
  const scene = document.querySelector(".scroll-track");
  scene.style.removeProperty("height");
  const top = scene.getBoundingClientRect().top + scrollY;
  captionGate = {phase:"video", readyAt:Infinity, lastInput:performance.now(), effort:0, effortStarted:0};
  root.dataset.captionHold = "video";
  if (lenis) { lenis.scrollTo(top + 64, {immediate:true,force:true}); lenis.stop(); }
  else scrollTo(0, top + 64);
}
addEventListener("hero-playback-start", lockHero);
addEventListener("hero-intro-ready", () => {
  if (!captionGate) return;
  captionGate.phase = "intro";
  captionGate.readyAt = performance.now();
  root.dataset.captionHold = "intro";
});
addEventListener("hero-caption-start", () => {
  if (!captionGate) return;
  captionGate.phase = "captions";
  captionGate.readyAt = Infinity;
  root.dataset.captionHold = "reading";
});
addEventListener("hero-caption-complete", () => {
  if (captionGate) {
    captionGate.phase="reading";
    captionGate.readyAt=performance.now()+700;
    captionGate.effort=0;
    // Keep a short, real scroll runway after the reading hold, not another empty screen.
    const scene=document.querySelector(".scroll-track");
    const stageHeight=document.querySelector(".stage").clientHeight;
    const travelled=Math.max(0,-scene.getBoundingClientRect().top);
    scene.style.height=`${stageHeight*2 + travelled + Math.min(220,stageHeight*.3)}px`;
    lenis?.resize();
  }
});
function advanceHero(direction, fresh, amount=90) {
  // Input during the preloader is swallowed, so it cannot lock or skip the opening.
  if (root.classList.contains("is-loading")) return true;
  const scene = document.querySelector(".scroll-track");
  if (scrollY < 8 && !captionGate) heroReleased=false;
  if (!captionGate && direction>0 && !heroReleased && !reduced.matches && scene.getBoundingClientRect().top>=-80 && scene.getBoundingClientRect().top<=0) lockHero();
  if (!captionGate) return false;
  const now=performance.now();
  const quiet=now-captionGate.lastInput>240;
  captionGate.lastInput=now;
  if(direction<0) { heroReleased=false; releaseCaptionGate(); return false; }
  if(now<captionGate.readyAt) return true;
  if(captionGate.phase==="intro") {
    if(!fresh || !quiet) return true;
    captionGate.phase="captions"; captionGate.readyAt=Infinity;
    dispatchEvent(new Event("hero-caption-request"));
  } else if(captionGate.phase==="reading") {
    // Accumulate deliberate distance; trackpads need not go silent between ticks.
    if(!captionGate.effortStarted) captionGate.effortStarted=now;
    captionGate.effort+=Math.min(Math.abs(amount),120);
    if(captionGate.effort>=180 && now-captionGate.effortStarted>=160) {
      heroReleased=true; releaseCaptionGate(); return false;
    }
    root.dataset.captionHold="one-more";
  }
  return true;
}
addEventListener("wheel", event => {
  if(event.ctrlKey || Math.abs(event.deltaY)<1) return;
  const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  if(advanceHero(Math.sign(pixels),true,pixels)) event.preventDefault();
}, {passive:false,capture:true});
let touchY=0;
let touchFresh=true;
addEventListener("touchstart", e=>{touchY=e.touches[0].clientY;touchFresh=true;},{passive:true});
addEventListener("touchmove", e=>{
  const delta=touchY-e.touches[0].clientY;
  if(Math.abs(delta)<8)return;
  if(advanceHero(Math.sign(delta),touchFresh,delta))e.preventDefault();
  touchY=e.touches[0].clientY;
  touchFresh=false;
},{passive:false,capture:true});
addEventListener("keydown", event => {
  if(event.target.closest("input,textarea,select,[contenteditable]"))return;
  if(["Escape","Tab","Home","End"].includes(event.key)) { heroReleased=true;releaseCaptionGate(); }
  else if(["ArrowDown","PageDown"," ","ArrowUp","PageUp"].includes(event.key)) {
    if(advanceHero(["ArrowUp","PageUp"].includes(event.key)?-1:1,!event.repeat))event.preventDefault();
  }
});

function scrollToY(y) {
  releaseCaptionGate();
  releaseMiddle(); middle.phase = "done";
  if (y < middleAnchor()) middle.phase = "pending";
  else dispatchEvent(new Event("paper-focus-request"));
  if (lenis) lenis.scrollTo(y);
  else scrollTo({ top: y, behavior: reduced.matches ? "auto" : "smooth" });
}

// ---------- elements ----------
const track = $(".scroll-track");
const nav = $("#site-nav");
const act = $(".act");
const actPin = $(".act-pin");
const steps = $$("[data-step]");
const stations = $$(".loop-station");
let stepActive = -1;
let actLive = null;
// Scroll distances are measured in viewport heights from the start of the pinned scene.
const ACT = {
  closeFrom: .25, closeTo: .95,   // the paper closes into the circle
  liveFrom: 1.06,
  step2: 1.68, step3: 2.48        // the light reaches the next station
};

function updateAct() {
  if (!pinned) return;
  const rect = act.getBoundingClientRect();
  if (rect.top > vh || rect.bottom < 0) return;
  let s = clamp(-rect.top, 0, rect.height - vh) / vh;
  if (s < .15) actEntrySeen = false;
  // Catch native/Lenis momentum too, even when the wheel gesture began on paper.
  if (!actEntrySeen && s >= .96 && s < 3.12) {
    landOnFirstStep();
    s = 1.3;
  }
  const r0 = Math.min(vh * .28, vw * .2);
  const full = Math.hypot(vw, vh) / 2 + 2;
  const style = actPin.style;

  style.setProperty("--iris", lerp(full, r0, smooth(span(s, ACT.closeFrom, ACT.closeTo))).toFixed(1) + "px");
  style.setProperty("--paper-o", (1 - smooth(span(s, .95, 1.1))).toFixed(3));
  style.setProperty("--say-o", (1 - smooth(span(s, .9, 1.05))).toFixed(3));
  style.setProperty("--ui-o", smooth(span(s, 1, 1.15)).toFixed(3));
  style.setProperty("--ring-o", smooth(span(s, .92, 1.02)).toFixed(3));

  // The light advances one third of the loop per step.
  const turn = smooth(span(s, 1.3, 2.1))
    + smooth(span(s, 2.1, 2.9));
  const green = Math.sin(turn * Math.PI / 2);
  style.setProperty("--depth-travel", String(turn));
  style.setProperty("--light-x", "80%");
  style.setProperty("--light-y", "110%");
  style.setProperty("--light-r", lerp(150, 23, green).toFixed(1));
  style.setProperty("--light-g", lerp(12, 100, green).toFixed(1));
  style.setProperty("--light-b", lerp(35, 91, green).toFixed(1));
  style.setProperty("--fly", (turn * 120).toFixed(2) + "deg");
  style.setProperty("--arc", (turn * 120).toFixed(2));
  style.setProperty("--fly-o", smooth(span(s, 1, 1.12)).toFixed(3));

  const live = s >= ACT.liveFrom;
  if (live !== actLive) {
    actLive = live;
    act.classList.toggle("is-live", live);
  }
  const active = (s >= ACT.step2) + (s >= ACT.step3);
  if (active !== stepActive) {
    const previous = stepActive;
    stepActive = active;
    if (previous >= 0 && actLive && !root.classList.contains("vapor-ready")) animateTitle(previous, active);
    steps.forEach((step, index) => {
      step.classList.toggle("is-active", index === active);
      step.classList.toggle("is-past", index < active);
    });
    stations.forEach((station, index) => station.classList.toggle("is-on", index <= active));
  }
}

// One deliberate gesture advances one station. Momentum cannot queue transitions.
let actEntrySeen = false;
let actBusyUntil = 0;
function landOnFirstStep() {
  actEntrySeen = true;
  actEffort = 0;
  actBusyUntil = performance.now() + 1750;
  const target = act.getBoundingClientRect().top + scrollY + vh * 1.3;
  if (lenis) lenis.scrollTo(target, {duration:1.05, force:true, lock:true, easing:smooth});
  else scrollTo({top:target, behavior:"smooth"});
}
let actEffort = 0;
let actDirection = 0;
let actLastInput = 0;
function advanceAct(delta) {
  if (!pinned || captionGate || !delta) return false;
  if (advanceMiddle(delta)) return true;
  const position = -act.getBoundingClientRect().top / vh;
  const now = performance.now();
  if (!actEntrySeen && delta > 0 && position >= .15 && position < 1.68) {
    landOnFirstStep();
    return true;
  }
  if (position < .15 || position > 3.12) return false;
  if (now < actBusyUntil) return true;
  const direction = Math.sign(delta);
  if ((stepActive === 2 && direction > 0) || (stepActive === 0 && direction < 0)) return false;
  if (direction !== actDirection || now - actLastInput > 240) actEffort = 0;
  actDirection = direction; actLastInput = now;
  actEffort += Math.min(Math.abs(delta), 100);
  if (actEffort < 65) return true;
  actEffort = 0;
  const next = Math.max(0, Math.min(2, stepActive + direction));
  const target = act.getBoundingClientRect().top + scrollY + (1.3 + next * .8) * vh;
  actBusyUntil = now + 2450;
  if (lenis) lenis.scrollTo(target, {duration: 1.15, force: true, lock: true, easing: smooth});
  else scrollTo({top: target, behavior: "smooth"});
  return true;
}
addEventListener("wheel", e => {
  if (e.defaultPrevented || e.ctrlKey) return;
  const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1);
  if (advanceAct(delta)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, {capture:true, passive:false});
let actTouchY = 0;
addEventListener("touchstart", e => {actTouchY = e.touches[0].clientY;}, {passive:true});
addEventListener("touchmove", e => {
  const delta = actTouchY - e.touches[0].clientY;
  actTouchY = e.touches[0].clientY;
  if (!e.defaultPrevented && advanceAct(delta)) {e.preventDefault(); e.stopImmediatePropagation();}
}, {capture:true, passive:false});
addEventListener("keydown", e => {
  if (e.defaultPrevented || e.target.closest("input,textarea,select,[contenteditable]")) return;
  const direction = ["ArrowDown","PageDown"," "].includes(e.key) ? 1 : ["ArrowUp","PageUp"].includes(e.key) ? -1 : 0;
  if (direction && e.repeat && !["pending","done"].includes(middle.phase)) {e.preventDefault();return;}
  if (direction && advanceAct(direction * 90)) e.preventDefault();
});

// Sample the actual heading glyphs: dust retains the typography of the site.
const titleDust = document.createElement("canvas");
titleDust.className = "act-title-dust";
titleDust.setAttribute("aria-hidden", "true");
actPin.append(titleDust);
let dustFrame = 0;
function titlePoints(index) {
  const points = [];
  const pinRect = actPin.getBoundingClientRect();
  for (const word of $$(".w > span", steps[index])) {
    const rect = word.getBoundingClientRect();
    const css = getComputedStyle(word);
    const sample = document.createElement("canvas");
    sample.width = Math.ceil(rect.width + 8); sample.height = Math.ceil(rect.height + 16);
    const ctx = sample.getContext("2d", {willReadFrequently:true});
    ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    ctx.textBaseline = "top"; ctx.fillStyle = "white";
    ctx.fillText(word.textContent, 0, 0);
    const data = ctx.getImageData(0,0,sample.width,sample.height).data;
    for (let y=0;y<sample.height;y+=3) for(let x=0;x<sample.width;x+=3) {
      if(data[(y*sample.width+x)*4+3] < 90) continue;
      points.push({x:rect.left-pinRect.left+x,y:rect.top-pinRect.top+y,dx:(Math.random()-.5)*100,dy:(Math.random()-.5)*65,phase:Math.random()*6.28});
    }
  }
  return points;
}
function animateTitle(from, to) {
  cancelAnimationFrame(dustFrame);
  const old = titlePoints(from), next = titlePoints(to);
  const dpr = Math.min(devicePixelRatio, 2);
  titleDust.width = vw*dpr; titleDust.height = vh*dpr;
  const ctx = titleDust.getContext("2d"); ctx.scale(dpr,dpr);
  const start = performance.now();
  actPin.style.setProperty("--title-alpha", "0");
  function draw(now) {
    const t = clamp((now-start)/1000);
    ctx.clearRect(0,0,vw,vh); ctx.fillStyle = "#f4e8e3";
    const scatter = smooth(span(t,0,.58));
    const gather = 1-smooth(span(t,.25,.94));
    for (const [points, distance, alpha] of [[old,scatter,1-span(t,.05,.56)],[next,gather,span(t,.26,.65)*(1-span(t,.8,1))]]) {
      ctx.globalAlpha = alpha;
      for(const p of points) {
        const wave = Math.sin(p.phase+distance*3)*distance*6;
        ctx.fillRect(p.x+p.dx*distance,p.y+p.dy*distance+wave,1.5,1.5);
      }
    }
    actPin.style.setProperty("--title-alpha", String(smooth(span(t,.78,1))));
    if(t<1) dustFrame=requestAnimationFrame(draw);
    else {ctx.clearRect(0,0,vw,vh);actPin.style.removeProperty("--title-alpha");}
  }
  dustFrame=requestAnimationFrame(draw);
}
// Experimental background motion can be disabled independently with ?spaceLight=off.
act.classList.toggle("has-spatial-light", new URLSearchParams(location.search).get("spaceLight") !== "off");

// ---------- in-page links ----------
for (const link of $$('a[href^="#"]')) {
  link.addEventListener("click", event => {
    const hash = link.getAttribute("href");
    let y = 0;
    if (link.dataset.jump !== "top") {
      const target = $(hash);
      if (!target) return;
      y = target.getBoundingClientRect().top + scrollY;
      // inside the pinned act these are moments, not places
      if (pinned && hash === "#how-it-works") y += vh * 1.3;
    }
    event.preventDefault();
    scrollToY(Math.round(y));
  });
}

// The middle chapter consumes gestures, never queues momentum for the next beat.
const middle = {phase:"pending", readyAt:0, lastInput:0, started:0, frame:0,
  focusDone:false, cardsSeen:false, cardsStarted:null, cardEffort:0, cardGesture:false, exitEffort:0, exitStarted:0, previousY:scrollY};
const briefGrid = $(".brief-grid");
const manifesto = $(".manifesto");
function middleAnchor() {
  return briefGrid.getBoundingClientRect().top + scrollY - Math.max(90, vh - briefGrid.offsetHeight - Math.min(64, vh * .09));
}
function placeMiddle(y) {
  if (lenis) lenis.scrollTo(y, {immediate:true, force:true});
  else scrollTo(0,y);
}
function releaseMiddle() {
  cancelAnimationFrame(middle.frame);
  lenis?.start();
  root.removeAttribute("data-middle-hold");
}
function holdMiddle(phase) {
  middle.phase=phase; middle.started=performance.now(); middle.lastInput=performance.now();
  middle.cardEffort=0; middle.cardGesture=false; middle.exitEffort=0; middle.exitStarted=0;
  root.dataset.middleHold=phase;
  lenis?.stop();
}
function enterPaper() {
  holdMiddle(middle.focusDone ? "caption" : "focus");
  middle.readyAt=performance.now()+350;
  dispatchEvent(new Event("paper-focus-request"));
}
addEventListener("paper-focus-complete",()=>{
  middle.focusDone=true;
  if(middle.phase==="focus") {
    middle.phase="caption";root.dataset.middleHold="caption";
    middle.readyAt=performance.now()+500;
  }
});
function departCards() {
  holdMiddle("transition");
  dispatchEvent(new Event("paper-focus-request"));
  const from=scrollY, start=performance.now();
  function frame(now) {
    const t=clamp((now-start)/1050);
    const to=act.getBoundingClientRect().top+scrollY;
    placeMiddle(lerp(from,to,smooth(t)));
    updateBarriers();
    if(t<1) middle.frame=requestAnimationFrame(frame);
    else enterPaper();
  }
  middle.frame=requestAnimationFrame(frame);
}
function advanceMiddle(delta) {
  const now=performance.now(), quiet=now-middle.lastInput>220;
  middle.lastInput=now;
  if(middle.phase==="pending" || middle.phase==="done") return false;
  if(delta<0) {
    releaseMiddle(); middle.phase="pending";
    return false;
  }
  if(now<middle.readyAt) return true;
  if(middle.phase==="cards") {
    // Arm only after the arrival gesture has ended; accumulate the next gesture.
    if(quiet) {middle.cardGesture=true;middle.cardEffort=0;}
    if(!middle.cardGesture) return true;
    middle.cardEffort+=Math.min(Math.abs(delta),100);
    if(middle.cardEffort>=85) departCards();
    return true;
  }
  if(middle.phase==="caption") {
    // Trackpad events may never pause for 220 ms. Do not require silence to exit.
    // The completed reveal + reading hold already protects this section.
    if(!middle.exitStarted || quiet) {
      middle.exitStarted=now; middle.exitEffort=0;
    }
    middle.exitEffort+=Math.min(Math.abs(delta),100);
    if(quiet || middle.exitEffort>=85 || now-middle.exitStarted>=350) {
      middle.phase="done"; releaseMiddle();
      return false;
    }
  }
  return true;
}
function updateMiddle() {
  const y=scrollY, forward=y>middle.previousY;
  middle.previousY=y;
  if(!pinned) {
    if(!["pending","done"].includes(middle.phase)) {releaseMiddle();middle.phase="done";}
    return;
  }
  if(middle.phase==="pending" && forward && !captionGate && y>=middleAnchor() && y<act.offsetTop+vh) {
    holdMiddle("cards"); middle.cardsSeen=true; middle.readyAt=performance.now()+950;
    if(middle.cardsStarted===null) middle.cardsStarted=performance.now();
    placeMiddle(middleAnchor());

  }
}
addEventListener("keydown", e=>{
  if(["Escape","Tab","Home","End"].includes(e.key)) {releaseMiddle();middle.phase="done";}
});

// Stagger rows horizontally on arrival, then close upward on departure.
// Read their untransformed positions to avoid transform/scroll feedback.
const barrierRows=$$(".barriers > li");
const briefNote=$(".brief-note");
const barrierOffsets=new WeakMap();
function updateBarriers() {
  const elements=[...barrierRows,briefNote].filter(Boolean);
  const positions=elements.map(el=>({el,top:el.getBoundingClientRect().top-(barrierOffsets.get(el)||0)}));
  for(const {el,top} of positions) {
    if(reduced.matches) {
      el.style.removeProperty("opacity");el.style.removeProperty("transform");
      barrierOffsets.set(el,0);continue;
    }
    const rowIndex=barrierRows.indexOf(el);
    // Arrival has its own monotonic clock; scroll/phase changes cannot restart it.
    let enter=1;
    if(rowIndex>=0) {
      if(pinned) {
        const delay=rowIndex*160;
        const elapsed=middle.cardsStarted===null ? -1 : performance.now()-middle.cardsStarted;
        const t=span(elapsed,delay,440+delay);
        enter=1-Math.pow(1-t,3);
      } else enter=smooth(span(vh-top,vh*.06,vh*.34));
    }
    const leave=middle.phase==="cards" ? 0 : smooth(span(vh*.22-top,0,vh*.34));
    const x=rowIndex>=0 ? -(1-enter)*54 : 0;
    const y=-leave*100;
    el.style.opacity=String(enter*(1-leave));
    el.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    barrierOffsets.set(el,y);
  }
  const departure=middle.phase==="transition" ? smooth(span(performance.now()-middle.started,0,1050)) : 0;
  manifesto.style.transform=departure ? `translate3d(0,${-departure*100}px,0)` : "";
  manifesto.style.opacity=departure ? String(1-departure) : "";
}

// ---------- frame loop ----------
let queued = 0;

function update() {
  queued = 0;
  updateMiddle();
  updateAct();
  updateBarriers();
  if(pinned && middle.cardsStarted!==null && performance.now()-middle.cardsStarted<800) requestUpdate();
  nav.classList.toggle("is-visible", document.querySelector(".stage").dataset.navigation === "true" || track.getBoundingClientRect().bottom < vh * 1.45);
}

function requestUpdate() {
  if (!queued) queued = requestAnimationFrame(update);
}

function measure() {
  vw = innerWidth;
  vh = innerHeight;
  const next = wide.matches && !reduced.matches && vh >= 560;
  if (next !== pinned) {
    pinned = next;
    root.classList.toggle("is-pinned", pinned);
    stepActive = -1;
    actLive = null;
    if (!pinned) {
      act.classList.remove("is-live");
      for (const name of ["--iris", "--paper-o", "--say-o", "--ui-o", "--ring-o", "--fly", "--arc", "--fly-o"]) {
        actPin.style.removeProperty(name);
      }
    }
  }
  if (pinned) {
    const height = Math.max(...$$(".step .spec, .step-text").map(el => el.offsetHeight));
    actPin.style.setProperty("--details-height", `${height}px`);
  }
  requestUpdate();
}

addEventListener("hero-navigation-change", requestUpdate);
addEventListener("scroll", requestUpdate, { passive: true });
addEventListener("resize", measure, { passive: true });
addEventListener("load", measure);
reduced.addEventListener("change", measure);
document.fonts?.ready.then(measure);
measure();
