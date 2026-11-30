"use strict";
/* ============================================================ basics */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Q = location.search;
const MUTE = /[?&]mute\b/.test(Q);
const FAST = /[?&]fast\b/.test(Q);
const stage = $("#stage"), panel = $("#panel"), info = $(".meta"), tv = $("#tv");
function el(tag, cls, html){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
const SR = () => stage.getBoundingClientRect();
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

const SONGS = [
  { id: "cQq6iLF66Gc", title: "Alfaaz", artist: "Hamza Malik, Zain Zohaib", look: "gold", fx: ["#ffe2a8", "#ffd38a", "#fff3d6"] },
  { id: "kw4tT7SCmaY", title: "Afreen Afreen", artist: "Rahat Fateh Ali Khan, Momina Mustehsan", look: "rose", fx: ["#ffc2d6", "#ffd9e6", "#fff0f5"] },
  { id: "SxoTAvwCr4A", title: "Malang", artist: "Siddharth Mahadevan, Shilpa Rao", look: "run", fx: ["#ffd1a1", "#ffb37a", "#fff0dc"] },
];

/* ============================================================ in-app browsers → the real browser */
const UA = navigator.userAgent, ANDROID = /Android/i.test(UA);
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|Twitter/i.test(UA) && !/[?&]stay\b/.test(Q);
if (IN_APP){
  const here = location.host + location.pathname + Q, out = $("#eOut");
  out.href = ANDROID
    ? `intent://${here}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${here}${Q ? "&" : "?"}stay`)};end`
    : `x-safari-https://${here}`;
  out.textContent = ANDROID ? "Open in Chrome ›" : "Open in Safari ›";
  $("#eWhere").textContent = ANDROID ? "Chrome" : "Safari";
  $("#eIos").innerHTML = ANDROID
    ? "If nothing happens, tap <b>⋮</b> at the top right, then <b>Open in Chrome</b>."
    : "If nothing happens, tap <b>•••</b> at the top right, then <b>Open in external browser</b>.";
  $("#escape").hidden = false;
  $("#eStay").addEventListener("click", () => { $("#escape").hidden = true; quiet(); });
  setTimeout(() => out.click(), 250);
}

/* ============================================================ taps */
/* right after something opens or closes, ignore taps for a moment, so the second half of a
   double tap can't land on whatever just appeared under the finger */
let quietT = 0, tapT = -1e9;
const quiet = (ms = 450) => { quietT = Math.max(quietT, performance.now() + ms); };
document.addEventListener("click", (e) => {
  const t = performance.now();
  if (t < quietT || (e.isTrusted && t - tapT < 600)){ e.stopImmediatePropagation(); e.preventDefault(); }
}, true);

/* taps are read from the touches, far more forgivingly than the phone's own click (a slipping
   finger or a slow press still counts), and the phone's click is cancelled so nothing fires twice.
   A long sideways drag on the photo changes the song. */
const TAP = "button, [data-tap]";
const LAYER = ".layer, #stage";
const NEAR = [[0, -10], [0, 10], [-10, 0], [10, 0], [-9, -9], [9, -9], [-9, 9], [9, 9]];
const fingers = new Map();
function aim(x, y, n){
  if (n.closest(TAP)) return n;
  for (const [dx, dy] of NEAR){
    const m = document.elementFromPoint(x + dx, y + dy);
    if (m && m.closest(TAP)) return m;
  }
  return n;
}
document.addEventListener("touchstart", (e) => {
  if (e.touches.length === e.changedTouches.length) fingers.clear();
  for (const t of e.changedTouches){
    const n = t.target.closest ? t.target : t.target.parentElement;
    if (!n || n.closest("a[href]")) continue;
    const m = aim(t.clientX, t.clientY, n);
    fingers.set(t.identifier, { n: m, a: m.closest(TAP) || m, x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY, t0: performance.now(), far: false, long: false });
  }
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    if (!f) continue;
    f.lx = t.clientX; f.ly = t.clientY;
    if (Math.hypot(t.clientX - f.x, t.clientY - f.y) > 30) f.far = true;
  }
}, { passive: true });
document.addEventListener("touchend", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    fingers.delete(t.identifier);
    if (!f) continue;
    if (f.far){ swipe(f, t.clientX - f.x, t.clientY - f.y); continue; }
    if (performance.now() - f.t0 > 2000) continue;
    if (e.cancelable) e.preventDefault();
    tap(f);
  }
}, { passive: false });
document.addEventListener("touchcancel", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    fingers.delete(t.identifier);
    if (f && f.long && !f.far) tap(f);
  }
}, { passive: true });
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  fingers.forEach((f) => (f.long = true));
});
function tap(f){
  tapT = performance.now();
  const a = f.a, n = f.n.isConnected ? f.n : a;
  if (!a.isConnected) return;
  const r = a.getBoundingClientRect();
  const x = Math.min(Math.max(f.x, r.left + 1), r.right - 1), y = Math.min(Math.max(f.y, r.top + 1), r.bottom - 1);
  const top = document.elementFromPoint(x, y);
  if (!top || !(a.contains(top) || (top.contains(a) && top.closest(LAYER) === a.closest(LAYER)))) return;
  n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window, detail: 1, clientX: x, clientY: y }));
}
function swipe(f, dx, dy){
  if (!started || !$("#escape").hidden || f.n.closest("#panel, #top")) return;
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
  tapT = performance.now();
  go((IDX + (dx < 0 ? 1 : SONGS.length - 1)) % SONGS.length, dx < 0 ? 1 : -1);
}

/* ============================================================ the yellow "tap here" pill */
const coach = $("#coach"), cLbl = $("#coachLbl"), cHand = $("#coachHand");
let coachFor = null, coachSince = 0;
function coachLoop(){
  requestAnimationFrame(coachLoop);
  const hit = cueTarget(), t = performance.now();
  if (!hit){ coachFor = null; coach.classList.remove("on"); return; }
  const [b, text, want] = hit;
  if (b !== coachFor){ coachFor = b; coachSince = t; }
  if (t - coachSince < (FAST ? 50 : 600)){ coach.classList.remove("on"); return; }
  if (cLbl.textContent !== text) cLbl.textContent = text;
  const s = SR(), r = b.getBoundingClientRect(), w = coach.offsetWidth, h = coach.offsetHeight;
  let place = want || "below";
  if (place === "below" && r.bottom - s.top + h + 6 > s.height - 8) place = "above";
  if (place === "above" && r.top - s.top - h - 6 < 8) place = "below";
  let y = place === "below" ? r.bottom - s.top + 2 : r.top - s.top - h - 2;
  y = clamp(y, 8, s.height - h - 8);
  const x = clamp(r.left + r.width / 2 - s.left - w / 2, 8, s.width - w - 8);
  coach.classList.toggle("above", place === "above");
  cHand.textContent = place === "above" ? "👇" : "👆";
  coach.style.transform = `translate(${x}px, ${y}px)`;
  coach.classList.add("on");
}
const visible = (b) => {
  if (!b || !b.isConnected) return false;
  const r = b.getBoundingClientRect(), s = SR();
  return r.height > 0 && r.top > s.top + 4 && r.bottom < s.bottom - 4;
};

let toastT = 0;
function toast(msg, ms = 2200){
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms);
}

/* ============================================================ Android: back goes to the previous song */
let guard = 0, leaveT = 0;
document.addEventListener("click", () => {
  if (guard >= 2) return;
  try { history.pushState({ g: guard + 1 }, ""); guard++; } catch (e) {}
}, true);
addEventListener("popstate", () => {
  guard = Math.max(0, guard - 1);
  if (IDX > 0){ quiet(); go(IDX - 1, -1); return; }
  if (performance.now() - leaveT < 2500) return history.go(-(guard + 1));
  leaveT = performance.now();
  toast("Press back again to leave", 2400);
});

/* ============================================================ little sounds (the songs themselves come from YouTube) */
let AC = null, sfxBus = null, noiseBuf = null;
function ac(){
  if (MUTE) return null;
  if (!AC){
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    AC = new C();
    sfxBus = AC.createGain(); sfxBus.gain.value = .6; sfxBus.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (AC.state === "suspended") AC.resume();
  return AC;
}
function tone(f, t, dur, vol = .08, type = "sine"){
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + .05);
}
function noise(t, dur, f, vol){
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = 1.2;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + .05);
}
const sfx = {
  clack(){ if (!ac()) return; const t = AC.currentTime; noise(t, .06, 2600, .2); tone(180, t, .12, .1, "triangle"); },
  tick(){ if (!ac()) return; tone(1400, AC.currentTime, .05, .03); },
  pop(){ if (!ac()) return; const t = AC.currentTime; tone(880, t, .12, .04); tone(1320, t + .06, .16, .035); },
};

/* ============================================================ sparkles at the edges, hearts where she taps */
const fx = (() => {
  const cv = $("#fx"), c = cv.getContext("2d");
  let W = 0, H = 0, last = 0, cols = SONGS[0].fx;
  const S = [], B = [];
  function size(){
    const r = SR(), d = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0);
  }
  addEventListener("resize", size);
  /* kept to the sides, so nothing drifts across her face */
  const sx = () => (Math.random() < .5 ? rnd(0, W * .2) : rnd(W * .8, W));
  const spark = (any) => ({ x: sx(), y: any ? rnd(0, H) : H + 10, r: rnd(.8, 2), vy: rnd(-15, -5), vx: rnd(-3, 3), ph: rnd(0, 6.3), col: pick(cols) });
  function hearts(x, y, n = 10){
    for (let i = 0; i < n; i++){
      const a = rnd(-2.6, -.5), v = rnd(70, 170);
      B.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: rnd(6, 11), life: 0, ttl: rnd(.9, 1.5) });
    }
  }
  function heart(x, y, s){
    c.beginPath();
    c.moveTo(x, y + s * .35);
    c.bezierCurveTo(x - s, y - s * .35, x - s * .45, y - s * 1.05, x, y - s * .45);
    c.bezierCurveTo(x + s * .45, y - s * 1.05, x + s, y - s * .35, x, y + s * .35);
    c.fill();
  }
  function frame(t){
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    if (!W) size();
    if (!S.length) for (let i = 0; i < 26; i++) S.push(spark(true));
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = "lighter";
    for (const p of S){
      p.ph += dt * 2.2; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.ph) * 4) * dt;
      if (p.y < -10) Object.assign(p, spark(false));
      const a = .3 + .4 * Math.sin(p.ph * 1.4);
      if (a <= 0) continue;
      c.fillStyle = p.col; c.globalAlpha = a * .3;
      c.beginPath(); c.arc(p.x, p.y, p.r * 3.2, 0, 6.3); c.fill();
      c.globalAlpha = a;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill();
    }
    c.globalCompositeOperation = "source-over";
    for (let i = B.length - 1; i >= 0; i--){
      const b = B[i];
      b.life += dt; if (b.life > b.ttl){ B.splice(i, 1); continue; }
      b.vy += 160 * dt; b.vx *= 1 - dt; b.x += b.vx * dt; b.y += b.vy * dt;
      c.globalAlpha = 1 - b.life / b.ttl; c.fillStyle = "#ff7aa2";
      heart(b.x, b.y, b.s);
    }
    c.globalAlpha = 1;
  }
  requestAnimationFrame(frame);
  return { hearts, colours(cs){ cols = cs; S.forEach((p) => (p.col = pick(cs))); } };
})();
const ptIn = (n) => { const r = n.getBoundingClientRect(), s = SR(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 }; };

/* ============================================================ the two slides: the same photo, two looks */
const SLIDES = SONGS.map((s, i) => {
  const d = el("div", `slide ${s.look}${i ? "" : " on"}`, `<div class="ph"><img src="img/${s.look}.webp?v=2" alt="Jess" decoding="async"></div>`);
  $("#slides").append(d);
  const seg = el("button", "", "<i><b></b></i>");
  seg.type = "button"; seg.setAttribute("aria-label", s.title);
  seg.addEventListener("click", () => go(i, i > IDX ? 1 : -1));
  $("#segs").append(seg);
  return d;
});
const SEGS = $$("#segs button");

let IDX = 0, playing = false, everPlayed = false, playedSec = 0, started = false, busy = false, repeat = false;
const seen = new Set();
let blocked = false, blockT = 0;

function setInfo(){
  const s = SONGS[IDX];
  $("#title").textContent = s.title;
  $("#artist").textContent = s.artist;
  $("#kick").textContent = everPlayed ? `Song ${IDX + 1} of ${SONGS.length}` : "🔊 Sound on";
  SEGS.forEach((g, k) => { g.classList.toggle("done", k < IDX); if (k !== IDX) $("b", g).style.width = "0%"; });
}
function resetBar(){
  $(".fill").style.width = "0%"; $(".knob").style.left = "0%";
  $("#cur").textContent = "0:00"; $("#dur").textContent = "–:––";
}

function go(i, dir = 1){
  if (i === IDX || busy || !started) return;
  busy = true; setTimeout(() => (busy = false), FAST ? 50 : 760);
  quiet(500);
  seen.add(i); playedSec = 0;
  const old = SLIDES[IDX], neu = SLIDES[i];
  old.classList.remove("on", "snap");
  old.classList.add(dir > 0 ? "outL" : "outR");
  neu.classList.remove("outL", "outR");
  neu.classList.add(dir > 0 ? "inR" : "inL");
  void neu.offsetWidth;
  neu.classList.remove("inR", "inL");
  neu.classList.add("on");
  setTimeout(() => { neu.classList.add("snap"); sfx.clack(); buzz(10); sweep(); }, FAST ? 20 : 700);
  setTimeout(() => neu.classList.remove("snap"), FAST ? 100 : 1350);
  IDX = i;
  stage.dataset.look = SONGS[i].look;
  info.classList.add("swap");
  setTimeout(() => { setInfo(); info.classList.remove("swap"); }, 180);
  fx.colours(SONGS[i].fx);
  playing = false; panel.classList.remove("playing");
  resetBar();
  ytErr = false; $("#ytOut").classList.remove("on");
  $("#ytOut").href = `https://www.youtube.com/watch?v=${SONGS[i].id}`;
  if (ytReady){ player.loadVideoById(SONGS[i].id); watchStart(); }
  else want = true;
}

/* the video stays out of sight; it comes forward only when the phone wants a tap on it to start */
function reveal(on){
  if (tv.classList.contains("show") === on) return;
  tv.classList.toggle("show", on);
  if (on) quiet(600);
}

$(".play").addEventListener("click", () => toggle());
$(".prev").addEventListener("click", () => go((IDX + SONGS.length - 1) % SONGS.length, -1));
$(".next").addEventListener("click", () => go((IDX + 1) % SONGS.length, 1));
$(".rep").addEventListener("click", (e) => {
  repeat = !repeat;
  e.currentTarget.classList.toggle("on", repeat);
  sfx.tick();
  toast(repeat ? "🔁 This song will repeat" : "The next song plays after this one", 1800);
});
$(".bar").addEventListener("click", (e) => {
  const r = e.currentTarget.getBoundingClientRect(), d = ytReady ? player.getDuration() : 0;
  if (!d) return toggle();
  player.seekTo(clamp((e.clientX - r.left) / r.width, 0, 1) * d, true);
  if (!playing) play();
  show();
});
$("#heart").addEventListener("click", (e) => {
  const b = e.currentTarget;
  b.classList.toggle("on");
  b.classList.add("pop"); setTimeout(() => b.classList.remove("pop"), 300);
  if (b.classList.contains("on")){ const p = ptIn(b); fx.hearts(p.x, p.y + 6, 9); sfx.pop(); buzz(12); } else sfx.tick();
});
/* the photo: before the first song a tap anywhere starts it; after that, a tap leaves a few hearts */
$("#slides").addEventListener("click", (e) => {
  if (!started) return;
  if (!everPlayed){ play(); return; }
  const s = SR();
  fx.hearts(e.clientX - s.left, e.clientY - s.top, 7); sfx.pop();
});

/* ============================================================ the songs: official uploads, played through YouTube's own player */
let player = null, ytReady = false, want = false, ytErr = false;
window.onYouTubeIframeAPIReady = () => {
  player = new YT.Player("yt", {
    width: 200, height: 200, videoId: SONGS[IDX].id,
    playerVars: { playsinline: 1, rel: 0, controls: 1, modestbranding: 1 },
    events: {
      onReady: () => { ytReady = true; if (MUTE) player.mute(); if (want){ want = false; if (IDX) player.loadVideoById(SONGS[IDX].id); else player.playVideo(); watchStart(); } },
      onStateChange: (e) => {
        const S = YT.PlayerState;
        if (e.data === S.PLAYING){
          playing = true; blocked = adNow = false; $("#ytOut").classList.remove("on"); reveal(false);
          if (!everPlayed){ everPlayed = true; $("#kick").textContent = `Song ${IDX + 1} of ${SONGS.length}`; }
        }
        else if (e.data === S.PAUSED || e.data === S.CUED) playing = false;
        else if (e.data === S.ENDED){
          playing = false;
          if (repeat){ player.seekTo(0, true); player.playVideo(); }
          else go((IDX + 1) % SONGS.length, 1);
        }
        panel.classList.toggle("playing", playing);
      },
      onError: (e) => {
        ytErr = true; blocked = adNow = false; clearInterval(blockT);
        playing = false; panel.classList.remove("playing");
        reveal(false);
        $("#ytOut").href = `https://www.youtube.com/watch?v=${SONGS[IDX].id}`;
        $("#ytOut").classList.add("on");
        toast(`YouTube couldn’t play it here (error ${e.data}).`, 3200);
      },
    },
  });
};
(() => {
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  tag.onerror = () => $("#ytOut").classList.add("on");
  document.head.appendChild(tag);
  $("#ytOut").href = `https://www.youtube.com/watch?v=${SONGS[0].id}`;
})();

/* the video comes forward when YouTube runs an ad first (so she can see and skip it), or when the
   phone refuses to start it from our button; it goes back out of sight once the song itself plays.
   During an ad the player reports "unstarted" while its clock runs. */
let adNow = false;
function watchStart(){
  clearInterval(blockT);
  const t0 = performance.now();
  let last = -1;
  blockT = setInterval(() => {
    const age = performance.now() - t0;
    if (ytErr || age > 120000){ clearInterval(blockT); return; }
    if (!ytReady){ if (age > 3500){ $("#ytOut").classList.add("on"); clearInterval(blockT); } return; }
    const S = YT.PlayerState, st = player.getPlayerState(), ct = player.getCurrentTime() || 0;
    if (st === S.PLAYING){ adNow = blocked = false; reveal(false); clearInterval(blockT); return; }
    if (st === S.UNSTARTED && last >= 0 && ct > last + .05){ adNow = true; blocked = false; reveal(true); }
    else if (!adNow && age > 3500 && st !== S.BUFFERING){ blocked = true; reveal(true); }
    last = ct;
  }, 400);
}
function play(){
  ac();
  if (ytErr){ $("#ytOut").classList.add("on"); toast("YouTube won’t play it here. Use the button above.", 2600); return; }
  if (!ytReady){ want = true; watchStart(); return; }
  player.playVideo();
  watchStart();
}
function pause(){ clearInterval(blockT); blocked = adNow = false; reveal(false); if (ytReady) player.pauseVideo(); }
function toggle(){ if (playing) pause(); else play(); }

/* real time and length, straight from the player */
function show(){
  if (!ytReady || !player.getDuration || adNow || player.getPlayerState() === YT.PlayerState.UNSTARTED) return;
  const cur = player.getCurrentTime() || 0, dur = player.getDuration() || 0;
  const f = dur ? clamp(cur / dur, 0, 1) * 100 : 0;
  $(".fill").style.width = `${f}%`; $(".knob").style.left = `${f}%`;
  $("b", SEGS[IDX]).style.width = `${f}%`;
  $("#cur").textContent = fmt(cur);
  if (dur) $("#dur").textContent = fmt(dur);
}
setInterval(() => { show(); if (playing) playedSec += .25; }, 250);

function cueTarget(){
  if (!started || !$("#escape").hidden) return null;
  if (adNow){ return visible(tv) ? [tv, "A YouTube ad first · skip it when you can", "above"] : null; }
  if (blocked){ return visible(tv) ? [tv, "Tap the video to start", "above"] : null; }
  if (!everPlayed){ const b = $(".play"); return visible(b) ? [b, "Tap to play", "above"] : null; }
  if (IDX < SONGS.length - 1 && !seen.has(IDX + 1) && playedSec > (FAST ? 2 : 25)){ const b = $(".next"); return visible(b) ? [b, "Next song", "above"] : null; }
  return null;
}
requestAnimationFrame(coachLoop);

/* ============================================================ the acrylic: the photo shifts and the shine slides as the phone tilts */
function sweep(){
  stage.classList.remove("sweep"); void stage.offsetWidth; stage.classList.add("sweep");
  setTimeout(() => stage.classList.remove("sweep"), 1200);
}
let base = null;
addEventListener("deviceorientation", (e) => {
  if (e.beta == null || e.gamma == null) return;
  if (base == null) base = e.beta;
  base += (e.beta - base) * .02;
  const ty = clamp(e.beta - base, -20, 20), tx = clamp(e.gamma, -25, 25);
  stage.classList.remove("idle");
  stage.style.setProperty("--px", `${(-tx * .45).toFixed(1)}px`);
  stage.style.setProperty("--py", `${(-ty * .35).toFixed(1)}px`);
  stage.style.setProperty("--sx", `${(-70 + (tx + 25) * 3.6).toFixed(1)}%`);
});

/* ============================================================ start */
(function start(){
  const m = Q.match(/[?&]at=(\d)/);
  if (m && +m[1] > 0 && +m[1] < SONGS.length){
    SLIDES[0].classList.remove("on"); SLIDES[+m[1]].classList.add("on"); IDX = +m[1];
    stage.dataset.look = SONGS[IDX].look;
    fx.colours(SONGS[IDX].fx);
  }
  seen.add(IDX);
  setInfo();
  const img = $("img", SLIDES[IDX]);
  let done = false;
  const begin = () => {
    if (done) return;
    done = true;
    setTimeout(() => stage.classList.remove("intro"), 80);
    setTimeout(() => (started = true), FAST ? 50 : 1300);
  };
  if (img.complete) begin(); else { img.addEventListener("load", begin); img.addEventListener("error", begin); setTimeout(begin, 2500); }
})();
