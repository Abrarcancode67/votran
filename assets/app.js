/* Votran: vocab you handle. Modes: Swipe, Fill, Match, Build, plus Words.
   Read design.md first. Rule of thumb: change state first, then animate from the old position. */
(function () {
  "use strict";

  const SET_SIZE = 10;
  const BOARD = 5;            // pairs on one Match board
  const CLEAR_STREAK = 2;     // right this many times in a row and a word leaves Weak
  const STORE = "votran:v1";
  const MODES = {
    swipe: { label: "Swipe", key: "s", icon: "layers", what: "Flip a card, then throw it right if you knew it, left if you didn't." },
    fill: { label: "Fill", key: "f", icon: "text-cursor-input", what: "Drop the right word into the gap in the sentence." },
    match: { label: "Match", key: "m", icon: "link-2", what: "Drag each word onto its meaning until the board is clear." },
    build: { label: "Build", key: "b", icon: "blocks", what: "Read the meaning and spell the word from loose letters." },
  };
  const POOLS = { mix: "Mix", new: "New", weak: "Weak", known: "Known" };
  const STATUS = { new: "New", weak: "Weak", known: "Known" };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];
  const view = $("#view");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  let words = [], byKey = {}, similar = {};
  let screen = {};            // the current screen's key handler: { key(k, e) }
  let mode = null;
  let pool = "mix", hotOnly = false, picked = null;   // picked = a custom list of words

  /* ================= small helpers ================= */
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (n) => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const icons = () => window.lucide && window.lucide.createIcons({ attrs: { "stroke-width": 1.75 } });
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const say = (t) => { $("#say").textContent = t; };
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* ================= progress ================= */
  let P = { words: {} };
  function load() {
    try { P = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { P = {}; }
    P.words = P.words || {};
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(P)); } catch (e) { /* private mode: progress isn't kept */ } }

  function status(w) {
    const s = P.words[w.word];
    if (!s || !s.seen) return "new";
    return s.missed > 0 && s.streak < CLEAR_STREAK ? "weak" : "known";
  }
  const isHot = (w) => w.sources.includes("reported");
  const count = (st) => words.filter((w) => status(w) === st && (!hotOnly || isHot(w))).length;

  // Records one first try. Returns the sentence that tells the student what changed.
  function record(w, ok) {
    const before = status(w);
    const s = P.words[w.word] || (P.words[w.word] = { seen: 0, knew: 0, missed: 0, streak: 0, last: 0 });
    s.seen += 1;
    s.last = Date.now();
    if (ok) { s.knew += 1; s.streak += 1; } else { s.missed += 1; s.streak = 0; }
    save();
    const now = status(w);
    paintKnown(now === before ? null : now === "known" ? "up" : before === "known" ? "down" : null);
    if (before === "weak" && now === "known") return "It's off your Weak list.";
    if (now === "weak" && ok) return "One more right answer and it leaves Weak.";
    if (now === "weak") return before === "weak" ? "It stays in Weak." : "It's in Weak now, so you'll see it again.";
    return "";
  }

  /* ================= counting visits =================
     Google Analytics loads only on the live site, and only once the visitor may be counted. */
  const GA = "G-S9XN6LDT74", COUNT = "votran:count";
  const LIVE = location.hostname === "votran.vercel.app" && !navigator.webdriver;
  let zone = "", counting = null;   // true, false, or null = not asked yet
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* unknown: ask */ }
  const mustAsk = !/^(America|Asia|Africa|Australia|Pacific|Indian|Antarctica)\//.test(zone) || /Nicosia|Famagusta|Ceuta|Reunion|Mayotte|Martinique|Guadeloupe|Cayenne/.test(zone);
  try { counting = { 1: true, 0: false }[localStorage.getItem(COUNT)] ?? null; } catch (e) { /* not kept */ }
  if (counting === null) counting = navigator.globalPrivacyControl ? false : mustAsk ? null : true;
  let tagLoaded = false;
  function applyCount() {
    window[`ga-disable-${GA}`] = counting !== true;
    if (counting === false) document.cookie.split("; ").map((c) => c.split("=")[0]).filter((n) => n.startsWith("_ga")).forEach((n) => { document.cookie = `${n}=; path=/; max-age=0`; document.cookie = `${n}=; path=/; domain=${location.hostname}; max-age=0`; });
    if (counting && LIVE && !tagLoaded) {
      tagLoaded = true;
      window.dataLayer = window.dataLayer || [];
      const gtag = function () { window.dataLayer.push(arguments); };
      gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
      gtag("js", new Date());
      gtag("config", GA, { allow_google_signals: false, allow_ad_personalization_signals: false });
      document.head.append(Object.assign(document.createElement("script"), { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${GA}` }));
    }
  }
  function paintCount() {
    const b = $("#count");
    if (b) { b.dataset.count = counting ? "0" : "1"; b.textContent = counting ? "Turn off visit counting" : "Turn on visit counting"; $("#count-note").textContent = counting ? "Votran counts your visits with Google Analytics, which uses cookies." : "Google Analytics is off, so it isn’t counting your visits."; }
    const strip = $(".strip");
    if (counting !== null) { if (strip) strip.remove(); return; }
    if (!strip) document.body.insertAdjacentHTML("beforeend", `<section class="strip" aria-label="Counting visits"><p>May Votran use Google Analytics cookies to count visits?</p><div><button type="button" class="btn" data-count="0">No thanks</button><button type="button" class="btn" data-count="1">Allow</button></div></section>`);
  }

  /* ================= sound and voice ================= */
  let soundOn = false, audio = null;
  try { soundOn = localStorage.getItem("votran:sound") === "1"; } catch (e) { /* stays off */ }
  function blip(kind) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const notes = { pick: [[420, 0, 0.04]], ok: [[587, 0, 0.09], [880, 0.08, 0.14]], bad: [[196, 0, 0.16]] }[kind];
      notes.forEach(([hz, at, len]) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
        o.type = "triangle"; o.frequency.value = hz;
        g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
      });
    } catch (e) { /* no audio here: the site works without it */ }
  }
  const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  function speak(w) {
    if (!canSpeak) return;
    const u = new SpeechSynthesisUtterance(w.word.replace(" / ", ", "));
    u.lang = "en-US"; u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }
  const hearBtn = (w) => canSpeak ? `<button type="button" class="hear" data-hear="${esc(w.word)}" aria-label="Hear ${esc(w.word)}">${icon("volume-2")}Hear it</button>` : "";

  /* ================= motion ================= */
  function animate(el, frames, opts) { if (el && el.animate && !reduce.matches) return el.animate(frames, opts); return null; }
  // Element is already in its new place: play it travelling there from an old rectangle.
  function travel(el, from, ms) {
    if (!el || !from) return;
    const to = el.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    animate(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: ms || 240, easing: "ease-out" });
  }

  // Pick up, carry and let go. A tap still arrives as an ordinary click.
  function carry(el, o) {
    let sx = 0, sy = 0, id = null, held = false, over = null, moved = false, lastX = 0, lastT = 0, vx = 0;
    const tilt = o.tilt || (() => 2);
    const zoneAt = (x, y) => (o.zones ? o.zones() : []).find((z) => {
      const r = z.getBoundingClientRect();
      return x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14;
    }) || null;
    const setOver = (z) => { if (z === over) return; if (over) over.classList.remove("is-over"); over = z; if (z) z.classList.add("is-over"); };
    el.addEventListener("pointerdown", (e) => {
      if (e.button || id !== null || (o.can && !o.can()) || (o.ignore && e.target.closest(o.ignore))) return;
      id = e.pointerId; sx = lastX = e.clientX; sy = e.clientY; lastT = e.timeStamp; vx = 0; held = moved = false;
      // on the window, so a fast flick that leaves the tile at once still counts
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    });
    const onMove = (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - sx, dy = o.axis === "x" ? (e.clientY - sy) * 0.25 : e.clientY - sy;
      if (!held) {
        if (Math.hypot(dx, dy) < 6) return;
        held = moved = true;
        try { el.setPointerCapture(id); } catch (err) { /* already let go */ }
        el.classList.add("is-held");
        blip("pick");
      }
      if (e.timeStamp > lastT) { vx = (e.clientX - lastX) / (e.timeStamp - lastT); lastX = e.clientX; lastT = e.timeStamp; }
      el.style.transform = `translate(${dx}px, ${dy}px) rotate(${tilt(dx)}deg)`;
      setOver(zoneAt(e.clientX, e.clientY));
      if (o.move) o.move(dx);
    };
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!held) return;
      held = false;
      const from = el.getBoundingClientRect(), was = el.style.transform, dx = e.clientX - sx, zone = over;
      setOver(null);
      el.classList.remove("is-held");
      el.style.transform = "";
      if (o.move) o.move(0);
      const landed = e.type === "pointerup" && o.drop({ zone, dx, vx, from, was });
      if (!landed) animate(el, [{ transform: was }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.3, 1.4, .5, 1)" });
      setTimeout(() => { moved = false; }, 0);
    };
    el.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  // The matching key sinks the tile just like a finger does.
  function press(btn) {
    if (!btn || btn.disabled) return;
    btn.classList.add("is-pressed");
    setTimeout(() => btn.classList.remove("is-pressed"), 100);
    btn.click();
  }

  /* ================= words in sentences ================= */
  // Finds the target word in its sentence: an exact form first, then the same stem.
  function split(w) {
    const forms = [w.word, ...(w.forms || [])].flatMap((f) => f.split(" / ")).map((f) => f.trim().toLowerCase()).filter((f) => !f.includes(" "));
    const toks = [...w.sentence.matchAll(/[A-Za-z][A-Za-z'-]*/g)];
    const hit = toks.find((t) => forms.includes(t[0].toLowerCase()))
      || toks.find((t) => forms.some((f) => t[0].toLowerCase().startsWith(f.length > 5 ? f.slice(0, -2) : f)));
    if (!hit) return { before: `${w.sentence} `, hit: w.word, after: "" };
    return { before: w.sentence.slice(0, hit.index), hit: hit[0], after: w.sentence.slice(hit.index + hit[0].length) };
  }
  const marked = (w) => { const p = split(w); return `${esc(p.before)}<u class="target">${esc(p.hit)}</u>${esc(p.after)}`; };
  // "an" in front of a gap would give the answer away.
  const gapBefore = (w) => esc(split(w).before.replace(/\b([Aa])n? $/, "$1(n) "));
  // The gap and any comma or full stop after it stay on one line.
  const withGap = (w, gap) => {
    const after = split(w).after, stop = (after.match(/^[.,;:!?]+/) || [""])[0];
    return `${gapBefore(w)}<span class="nb">${gap}${stop}</span>${esc(after.slice(stop.length))}`;
  };
  const badge = (w) => isHot(w) ? `<span class="badge">${icon("zap")}High-voltage</span>` : "";
  const isPair = (w) => w.word.includes("/");
  const clash = (a, b) => a === b || a.meaning === b.meaning || (similar[a.word] || new Set()).has(b.word);

  function rivals(w, n) {
    const pos = (x) => x.pos.split(" ")[0];
    const ok = shuffle(words).filter((x) => !isPair(x) && !clash(w, x));
    const out = [];
    for (const x of [...ok.filter((y) => pos(y) === pos(w)), ...ok]) {
      if (out.length === n) break;
      if (!out.some((y) => clash(x, y))) out.push(x);
    }
    return out;
  }

  /* ================= choosing the words of a set ================= */
  function poolWords(m) {
    const usable = (w) => m === "swipe" || m === "match" || !isPair(w);
    if (pool === "picked" && picked) return picked.map((k) => byKey[k]).filter((w) => w && usable(w));
    const all = shuffle(words.filter((w) => usable(w) && (!hotOnly || isHot(w))));
    const last = (w) => (P.words[w.word] || {}).last || 0;
    const of = (st) => all.filter((w) => status(w) === st);
    const oldest = of("known").sort((a, b) => last(a) - last(b));
    if (pool === "new") return of("new");
    if (pool === "weak") return of("weak");
    if (pool === "known") return oldest;
    const weak = of("weak");
    return shuffle([...weak.slice(0, 4), ...of("new"), ...oldest, ...weak.slice(4)].slice(0, SET_SIZE));
  }

  // Match boards: five words each, none of them close in meaning.
  function boards(list) {
    const out = [];
    const total = Math.max(1, Math.min(2, Math.ceil(list.length / BOARD)));
    const queue = list.slice();
    const spare = shuffle(words).filter((w) => !list.includes(w));
    for (let b = 0; b < total; b++) {
      const board = [];
      const used = (w) => out.flat().includes(w);
      for (const w of [...queue, ...spare]) {
        if (board.length === BOARD) break;
        if (!used(w) && !board.some((x) => clash(w, x))) board.push(w);
      }
      out.push(board);
    }
    return out;
  }

  /* ================= header ================= */
  function paintBar() {
    const here = mode || (location.hash.startsWith("#/words") ? "words" : null);
    document.body.classList.toggle("home", !here);
    document.body.classList.toggle("is-first", !here && isNew());
    document.body.classList.toggle("round", here === "start");
    $("#tabs").innerHTML = [...Object.entries(MODES).map(([id, m]) => [id, m.label, m.icon]), ["words", "Words", "grid-3x3"]]
      .map(([id, label, ic]) => `<a href="#/${id}" data-mode="${id}"${here === id ? ' aria-current="page"' : ""}>${icon(ic)}${label}</a>`).join("");
    paintKnown(null);
    paintSound();
  }
  function paintKnown(dir) {
    const el = $("#known");
    const n = words.filter((w) => status(w) === "known").length;
    el.innerHTML = `<span class="num">${n} / ${words.length}</span> known`;
    $$(".picker [data-pool]").forEach((b) => { if (STATUS[b.dataset.pool]) $(".n", b).textContent = count(b.dataset.pool); });
    if (dir) {
      const tint = getComputedStyle(document.documentElement).getPropertyValue(dir === "up" ? "--correct" : "--incorrect");
      animate($(".num", el), [{ transform: "scale(1)" }, { transform: "scale(1.2)", background: tint }, { transform: "scale(1)" }], { duration: 300, easing: "ease-out" });
    }
  }
  function paintSound() {
    const b = $("#sound");
    b.innerHTML = icon(soundOn ? "volume-2" : "volume-x");
    b.setAttribute("aria-pressed", String(soundOn));
    b.setAttribute("aria-label", "Sound effects");
    b.title = soundOn ? "Sound effects are on" : "Sound effects are off";
  }

  /* ================= FILL ================= */
  function fill(root, w, o) {
    const p = split(w);
    const opts = shuffle([w, ...rivals(w, 3)]);
    let solved = false, missed = false;
    root.innerHTML = `
      <div class="play" data-mode="fill">
        <p class="sentence">${withGap(w, '<span class="slot" role="img" aria-label="gap"></span>')}</p>
        <p class="needs">The missing word means <b>${esc(w.meaning)}</b>.</p>
        <div class="hand hand-fill">${opts.map((x, i) => `<button type="button" class="tile" data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(x.word)}</span></button>`).join("")}</div>
        <div class="after"><p class="msg">Drag a word into the gap, or tap it.</p><div class="acts"></div></div>
      </div>`;
    const slot = $(".slot", root), msg = $(".msg", root), tiles = $$(".tile", root);
    function attempt(btn, from) {
      if (solved || btn.disabled) return false;
      const x = opts[btn.dataset.i];
      if (x === w) {
        solved = true;
        slot.innerHTML = `<span class="placed">${esc(p.hit)}</span>`;
        slot.classList.add("is-right");
        slot.removeAttribute("role"); slot.removeAttribute("aria-label");
        travel(slot.firstChild, from || btn.getBoundingClientRect());
        btn.classList.add("is-used");
        tiles.forEach((t) => { t.disabled = true; });
        const note = missed ? "" : record(w, true);
        msg.className = "msg is-ok";
        msg.innerHTML = `${icon("circle-check")}<span><b>${esc(w.word)}</b> fits. ${missed ? "It's in Weak, so you'll see it again." : note}</span>`;
        say(`${w.word} is right.`);
        blip("ok");
        $(".acts", root).innerHTML = `${hearBtn(w)}<button type="button" class="btn btn-primary" data-next>${o.nextLabel}<kbd>Enter</kbd></button>`;
        $("[data-next]", root).addEventListener("click", o.next);
        $("[data-next]", root).focus({ preventScroll: true });
        if (o.done) o.done(!missed);
        icons();
        return true;
      }
      btn.disabled = true;
      btn.classList.add("is-wrong");
      if (!missed) { missed = true; record(w, false); }
      msg.className = "msg is-bad";
      msg.innerHTML = `${icon("circle-x")}<span><b>${esc(x.word)}</b> means “${esc(x.meaning)}”. Try another.</span>`;
      say(`${x.word} doesn't fit. It means ${x.meaning}.`);
      blip("bad");
      icons();
      return false;
    }
    tiles.forEach((t) => {
      t.addEventListener("click", () => attempt(t));
      carry(t, { can: () => !solved && !t.disabled, zones: () => [slot], drop: ({ zone, from }) => !!zone && attempt(t, from) });
    });
    icons();
    return { key(k) {
      if (/^[1-4]$/.test(k)) { press(tiles[Number(k) - 1]); return true; }
      if (k === "enter" && solved) { o.next(); return true; }
    } };
  }

  /* ================= SWIPE ================= */
  function swipe(root, w, o) {
    let flipped = false, marked_ = false, hinted = false;
    const cue = () => {
      let first = true;
      return w.meaning.replace(/[A-Za-z][A-Za-z'-]*/g, (t) => {
        if (t.length <= 2) return t;
        if (first) { first = false; return t; }
        return t[0] + "_".repeat(Math.min(5, t.length - 1));
      });
    };
    root.innerHTML = `
      <div class="play play-swipe" data-mode="swipe">
        <div class="deck${o.left > 1 ? " has-more" : ""}${o.left > 2 ? " has-lots" : ""}">
          <div class="flash${isHot(w) ? " is-hot" : ""}">
            <span class="stamp stamp-ok" aria-hidden="true">${icon("check")}Knew it</span>
            <span class="stamp stamp-bad" aria-hidden="true">${icon("x")}Missed it</span>
            <div class="flip">
              <div class="face front">
                <div class="face-top"><span>${esc(w.pos)}</span>${badge(w)}</div>
                <p class="word">${esc(w.word)}</p>
                <p class="sentence">${marked(w)}</p>
                <div class="face-foot"><button type="button" class="link" data-hint>${icon("lightbulb")}<span>Hint</span><kbd>H</kbd></button>${hearBtn(w)}</div>
              </div>
              <div class="face back" inert>
                <div class="face-top"><span>${esc(w.word)}</span>${badge(w)}</div>
                <p class="meaning">${esc(w.meaning)}</p>
                <p class="sentence">${marked(w)}</p>
                ${w.listSaid ? `<p class="small">Your list said “${esc(w.listSaid)}”. This meaning is the corrected one.</p>` : ""}
                <div class="face-foot">${hearBtn(w)}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="after after-swipe">
          <button type="button" class="tile t-bad" data-miss>${icon("arrow-left")}<span>Missed it</span><kbd>F</kbd></button>
          <button type="button" class="tile" data-flip>${icon("refresh-cw")}<span>Flip</span><kbd>Space</kbd></button>
          <button type="button" class="tile t-ok" data-knew><kbd>J</kbd><span>Knew it</span>${icon("arrow-right")}</button>
        </div>
      </div>`;
    const card = $(".flash", root), flipEl = $(".flip", root);
    animate(card, [{ transform: "translateY(8px) scale(.97)" }, { transform: "none" }], { duration: 200, easing: "ease-out" });

    function flip() {
      flipped = !flipped;
      flipEl.classList.toggle("is-flipped", flipped);
      $(".front", root).inert = flipped;
      $(".back", root).inert = !flipped;
      say(flipped ? w.meaning : w.word);
      blip("pick");
    }
    function leave(dir, was) {
      const r = card.getBoundingClientRect();
      if (!reduce.matches) {
        const ghost = card.cloneNode(true);
        ghost.classList.add("ghost");
        ghost.inert = true;
        Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, transform: "" });
        document.body.append(ghost);
        const a = was && was.startsWith("translate") ? was : "none";
        if (was) { const c = card.parentElement.getBoundingClientRect(); ghost.style.left = `${c.left}px`; ghost.style.top = `${c.top}px`; ghost.style.width = `${card.offsetWidth}px`; ghost.style.height = `${card.offsetHeight}px`; }
        animate(ghost, [{ transform: a, opacity: 1 }, { transform: `translate(${dir * 480}px, 24px) rotate(${dir * 16}deg)`, opacity: 0 }], { duration: 280, easing: "ease-in", fill: "forwards" });
        setTimeout(() => ghost.remove(), 300);
      }
      o.next();
    }
    // Returns true when the card actually leaves.
    function judge(knew, was) {
      if (!marked_) {
        marked_ = true;
        const note = record(w, knew);
        o.done(knew);
        blip(knew ? "ok" : "bad");
        say(`${w.word}: ${knew ? "knew it" : "missed it"}. ${note}`);
        if (!knew && !flipped) {            // never let a missed word go without its meaning
          flip();
          card.classList.add("is-missed");
          $(".after", root).className = "after";
          $(".after", root).innerHTML = `<p class="msg is-bad">${icon("circle-x")}<span>Here's what it means. ${note}</span></p><div class="acts"><button type="button" class="btn btn-primary" data-next>Next card<kbd>Enter</kbd></button></div>`;
          $("[data-next]", root).addEventListener("click", () => leave(-1));
          $("[data-next]", root).focus({ preventScroll: true });
          icons();
          return false;
        }
      }
      leave(knew ? 1 : -1, was);
      return true;
    }
    card.addEventListener("click", (e) => { if (!e.target.closest("button") && !marked_) flip(); });
    $("[data-flip]", root).addEventListener("click", flip);
    $("[data-knew]", root).addEventListener("click", () => judge(true));
    $("[data-miss]", root).addEventListener("click", () => judge(false));
    $("[data-hint]", root).addEventListener("click", (e) => {
      if (hinted) return;
      hinted = true;
      const b = e.currentTarget;
      b.insertAdjacentHTML("afterend", `<p class="cue">${icon("lightbulb")}<span>${esc(cue())}</span></p>`);
      b.remove();
      icons();
    });
    const okS = $(".stamp-ok", root), badS = $(".stamp-bad", root);
    carry(card, {
      axis: "x", ignore: "button", tilt: (dx) => dx / 24,
      move: (dx) => { okS.style.opacity = Math.max(0, Math.min(1, dx / 90)); badS.style.opacity = Math.max(0, Math.min(1, -dx / 90)); },
      drop: ({ dx, vx, was }) => {
        const far = Math.abs(dx) > 100 || (Math.abs(vx) > 0.6 && Math.abs(dx) > 30 && Math.sign(vx) === Math.sign(dx));
        if (!far) return false;
        if (marked_) { leave(Math.sign(dx), was); return true; }
        return judge(dx > 0, was);
      },
    });
    icons();
    return { key(k) {
      if (marked_) { if (k === "enter" || k === " ") { leave(-1); return true; } return false; }
      if (k === " ") { press($("[data-flip]", root)); return true; }
      if (k === "j" || k === "arrowright") { press($("[data-knew]", root)); return true; }
      if (k === "f" || k === "arrowleft") { press($("[data-miss]", root)); return true; }
      if (k === "h" && !flipped) { const h = $("[data-hint]", root); if (h) h.click(); return true; }
    } };
  }

  /* ================= MATCH (one board of five) ================= */
  function match(root, board, o) {
    const right = shuffle(board);
    const missed = new Set(), done = new Set();
    let sel = null;
    root.innerHTML = `
      <div class="play" data-mode="match">
        <div class="board">
          <div class="col" role="group" aria-label="Words">${board.map((w, i) => `<button type="button" class="tile" data-w="${esc(w.word)}" data-side="word" aria-pressed="false"><kbd>${i + 1}</kbd><span>${esc(w.word)}</span></button>`).join("")}</div>
          <div class="col" role="group" aria-label="Meanings">${right.map((w, i) => `<button type="button" class="tile tile-meaning" data-w="${esc(w.word)}" data-side="meaning" aria-pressed="false"><kbd>${"ABCDE"[i]}</kbd><span>${esc(w.meaning)}</span></button>`).join("")}</div>
        </div>
        <div class="after"><p class="msg">Drag a word onto its meaning, or tap one of each.</p><div class="acts"></div></div>
      </div>`;
    const tiles = $$(".tile", root), msg = $(".msg", root);
    const live = (side) => tiles.filter((t) => t.dataset.side === side && !t.disabled);
    const choose = (t) => { tiles.forEach((x) => x.setAttribute("aria-pressed", String(x === t))); sel = t; };
    function pair(a, b, from) {
      const wt = a.dataset.side === "word" ? a : b, mt = wt === a ? b : a;
      const w = byKey[wt.dataset.w];
      choose(null);
      tiles.forEach((t) => t.classList.remove("is-wrong"));
      if (wt.dataset.w === mt.dataset.w) {
        done.add(w);
        const ok = !missed.has(w);
        const note = ok ? record(w, true) : "";
        o.done(w, ok);
        [wt, mt].forEach((t) => { t.disabled = true; t.classList.add("is-right"); });
        travel(a, from, 200);
        msg.className = "msg is-ok";
        msg.innerHTML = `${icon("circle-check")}<span><b>${esc(w.word)}</b>: ${esc(w.meaning)}. ${note}</span>`;
        say(`${w.word} matched.`);
        blip("ok");
        if (done.size === board.length) {
          $(".acts", root).innerHTML = `<button type="button" class="btn btn-primary" data-next>${o.nextLabel}<kbd>Enter</kbd></button>`;
          $("[data-next]", root).addEventListener("click", o.next);
          $("[data-next]", root).focus({ preventScroll: true });
        }
        icons();
        return true;
      }
      if (!missed.has(w)) { missed.add(w); record(w, false); }
      [wt, mt].forEach((t) => t.classList.add("is-wrong"));
      msg.className = "msg is-bad";
      msg.innerHTML = `${icon("circle-x")}<span><b>${esc(w.word)}</b> doesn't mean “${esc(byKey[mt.dataset.w].meaning)}”.</span>`;
      say("Not a pair.");
      blip("bad");
      icons();
      return false;
    }
    function tap(t) {
      if (t.disabled) return;
      if (!sel || sel.dataset.side === t.dataset.side) { tiles.forEach((x) => x.classList.remove("is-wrong")); blip("pick"); return choose(sel === t ? null : t); }
      pair(sel, t);
    }
    tiles.forEach((t) => {
      t.addEventListener("click", () => tap(t));
      carry(t, { can: () => !t.disabled, zones: () => live(t.dataset.side === "word" ? "meaning" : "word"), drop: ({ zone, from }) => !!zone && pair(t, zone, from) });
    });
    icons();
    return { key(k) {
      const n = "12345".indexOf(k), l = "abcde".indexOf(k);
      if (k.length === 1 && n >= 0) { press($$('[data-side="word"]', root)[n]); return true; }
      if (k.length === 1 && l >= 0) { press($$('[data-side="meaning"]', root)[l]); return true; }
      if (k === "enter" && done.size === board.length) { o.next(); return true; }
    } };
  }

  /* ================= BUILD ================= */
  function build(root, w, o) {
    const answer = w.word.toLowerCase().split("");
    let letters = shuffle(answer);
    for (let i = 0; i < 12 && letters[0] === answer[0]; i++) letters = shuffle(answer);
    const slots = answer.map(() => null);     // index of the letter tile in each slot
    const locked = answer.map(() => false);
    let missed = false, solved = false, hints = 0;
    const p = split(w);
    root.innerHTML = `
      <div class="play" data-mode="build">
        <p class="meaning">${esc(w.meaning)}</p>
        <p class="needs">${esc(w.pos)}, as in: ${withGap(w, '<span class="gap" role="img" aria-label="gap"></span>')}</p>
        <div class="slots" style="--n:${answer.length}" role="group" aria-label="Your word, ${answer.length} letters">${answer.map((_, i) => `<button type="button" class="cell" data-cell="${i}" aria-label="Letter ${i + 1}, empty"></button>`).join("")}</div>
        <div class="hand hand-build">${letters.map((c, i) => `<button type="button" class="tile tile-letter" data-l="${i}">${esc(c)}</button>`).join("")}</div>
        <div class="after"><p class="msg">Type the word, or tap the letters.</p><div class="acts">
          <button type="button" class="btn" data-hint>${icon("lightbulb")}Hint<kbd>?</kbd></button>
          <button type="button" class="btn" data-back aria-label="Take back the last letter">${icon("delete")}</button></div></div>
      </div>`;
    const cells = $$(".cell", root), tiles = $$(".tile-letter", root), msg = $(".msg", root);
    const tell = (cls, ic, html) => { msg.className = `msg ${cls}`; msg.innerHTML = `${icon(ic)}<span>${html}</span>`; icons(); };
    const miss = () => { if (!missed) { missed = true; record(w, false); } };

    function paint() {
      cells.forEach((c, i) => {
        const l = slots[i];
        c.textContent = l === null ? "" : letters[l];
        c.classList.toggle("is-full", l !== null);
        c.classList.toggle("is-right", locked[i]);
        c.setAttribute("aria-label", `Letter ${i + 1}, ${l === null ? "empty" : letters[l]}`);
      });
      tiles.forEach((t, i) => { const used = slots.includes(i); t.disabled = used || solved; t.classList.toggle("is-used", used); });
    }
    function put(l, at, from) {
      if (solved || slots.includes(l)) return false;
      const i = at !== undefined && slots[at] === null ? at : slots.indexOf(null);
      if (i < 0) return false;
      const r = from || tiles[l].getBoundingClientRect();
      slots[i] = l;
      paint();
      travel(cells[i], r, 160);
      blip("pick");
      if (!slots.includes(null)) check();
      return true;
    }
    function take(i) {
      if (solved || slots[i] === null || locked[i]) return;
      const l = slots[i], r = cells[i].getBoundingClientRect();
      slots[i] = null;
      paint();
      travel(tiles[l], r, 160);
    }
    function check() {
      if (slots.every((l, i) => letters[l] === answer[i])) {
        solved = true;
        locked.fill(true);
        paint();
        const ok = !missed;
        const note = ok ? record(w, true) : "It's in Weak, so you'll see it again.";
        tell("is-ok", "circle-check", `<b>${esc(w.word)}</b>. ${note || "Built first time."}`);
        say(`${w.word} is right.`);
        blip("ok");
        $(".gap", root).outerHTML = `<b class="gap-done">${esc(p.hit)}</b>`;
        $(".acts", root).innerHTML = `${hearBtn(w)}<button type="button" class="btn btn-primary" data-next>${o.nextLabel}<kbd>Enter</kbd></button>`;
        $("[data-next]", root).addEventListener("click", o.next);
        $("[data-next]", root).focus({ preventScroll: true });
        o.done(ok);
        icons();
        return;
      }
      miss();
      let back = 0;
      slots.forEach((l, i) => {
        if (letters[l] === answer[i]) { locked[i] = true; return; }
        const r = cells[i].getBoundingClientRect();
        slots[i] = null; back += 1;
        travel(tiles[l], r, 320);
      });
      paint();
      tell("is-bad", "circle-x", `${plural(back, "letter was", "letters were")} in the wrong place. The green ones are right.`);
      say(`${back} letters in the wrong place.`);
      blip("bad");
    }
    function hint() {
      if (solved) return;
      const i = locked.indexOf(false);
      if (i < 0) return;
      hints += 1;
      if (hints > 1) miss();
      // clear this slot, then find a free tile with the right letter (or take one back from a wrong slot)
      if (slots[i] !== null) slots[i] = null;
      let l = letters.findIndex((c, x) => c === answer[i] && !slots.includes(x));
      if (l < 0) { const j = slots.findIndex((x, y) => x !== null && !locked[y] && letters[x] === answer[i]); l = slots[j]; slots[j] = null; }
      const r = tiles[l].getBoundingClientRect();
      slots[i] = l; locked[i] = true;
      paint();
      travel(cells[i], r, 200);
      tell("", "lightbulb", hints === 1 ? "The first hint is free. The next one sends this word to Weak." : "This word is in Weak now, so you'll see it again.");
      if (!slots.includes(null)) check();
    }
    function back() { for (let i = slots.length - 1; i >= 0; i--) if (slots[i] !== null && !locked[i]) return take(i); }
    tiles.forEach((t, l) => {
      t.addEventListener("click", () => put(l));
      carry(t, { can: () => !t.disabled, zones: () => cells.filter((c) => !c.classList.contains("is-full")), drop: ({ zone, from }) => !!zone && put(l, Number(zone.dataset.cell), from) });
    });
    cells.forEach((c, i) => c.addEventListener("click", () => take(i)));
    $("[data-hint]", root).addEventListener("click", hint);
    $("[data-back]", root).addEventListener("click", back);
    paint();
    icons();
    return { key(k) {
      if (k === "enter" && solved) { o.next(); return true; }
      if (solved) return false;
      if (k === "backspace") { back(); return true; }
      if (k === "?" || k === "/") { hint(); return true; }
      if (/^[a-z]$/.test(k)) {
        const l = letters.findIndex((c, i) => c === k && !slots.includes(i));
        if (l >= 0) put(l); else tell("", "info", `There's no ${esc(k)} left to use.`);
        return true;
      }
    } };
  }

  /* ================= a practice set ================= */
  function picker() {
    const tab = (id, label, n) => `<button type="button" data-pool="${id}" aria-pressed="${pool === id}">${label}${n === undefined ? "" : `<span class="n">${n}</span>`}</button>`;
    return `<div class="picker">
      <div class="seg" role="group" aria-label="Which words">
        ${picked ? tab("picked", "Picked", picked.length) : ""}${tab("mix", "Mix")}${["new", "weak", "known"].map((k) => tab(k, POOLS[k], count(k))).join("")}
      </div>
      <button type="button" class="switch" data-hot aria-pressed="${hotOnly}"${pool === "picked" ? " disabled" : ""}>${icon("zap")}High-voltage only</button>
    </div>`;
  }

  function play(m) {
    mode = m;
    const cfg = MODES[m];
    const list = poolWords(m).slice(0, SET_SIZE);
    document.title = `Votran: ${cfg.label}`;
    view.innerHTML = `<div class="wrap stage" data-mode="${m}">
      <h1 class="visually-hidden">${cfg.label}</h1>
      ${picker()}
      <div class="pips" role="img" aria-label="Set progress"></div>
      <div id="game"></div></div>`;
    const game = $("#game"), pips = $(".pips");
    paintBar();
    icons();

    if (!list.length) {
      const why = { weak: "No weak words here. Words you miss collect in Weak until you get them right twice in a row.", known: "No known words here yet. Get a word right and it shows up in Known, ready to revise before the test.", new: "You've met every word in this group. Switch to Known to revise them.", picked: "Those words don't work in this mode. Pick a few more in Words." }[pool] || "No words here.";
      game.innerHTML = `<div class="empty"><p>${why}</p><button type="button" class="btn btn-primary" data-pool="mix">Practise a mix</button></div>`;
      pips.remove();
      screen = {};
      return;
    }

    const results = [];
    let i = 0;
    const sets = m === "match" ? boards(list) : null;
    const total = sets ? sets.flat().length : list.length;
    const mark = (w, ok) => { results.push({ w, ok }); paintPips(); };
    function paintPips() {
      pips.innerHTML = Array.from({ length: total }, (_, n) => `<span class="${n < results.length ? (results[n].ok ? "ok" : "bad") : n === results.length ? "now" : ""}"></span>`).join("");
      pips.setAttribute("aria-label", `${results.length} of ${total} done`);
    }
    function step() {
      const steps = sets || list;
      paintPips();
      if (i >= steps.length) return finish(m, results);
      const last = i + 1 >= steps.length;
      const next = () => { i += 1; step(); if (!view.contains(document.activeElement)) view.focus({ preventScroll: true }); };
      const o = { next, nextLabel: last ? "See results" : m === "match" ? "Next five" : "Next word", left: steps.length - i };
      if (m === "match") screen = match(game, sets[i], { ...o, done: mark });
      else screen = { swipe, fill, build }[m](game, list[i], { ...o, done: (ok) => mark(list[i], ok) });
    }
    step();
  }

  function finish(m, results) {
    const missed = results.filter((r) => !r.ok), right = results.length - missed.length;
    const game = $("#game");
    const line = !missed.length ? "Every word right first time." : `${plural(missed.length, "word", "words")} to see again. Tap one to check its meaning.`;
    game.innerHTML = `<div class="play results">
      <p class="score"><span class="num">${right} / ${results.length}</span> right first time</p>
      <p class="needs">${line}</p>
      <div class="hand">${[...missed, ...results.filter((r) => r.ok)].map((r) => `<button type="button" class="tile tile-sm ${r.ok ? "is-ok" : "is-miss"}" data-peek="${esc(r.w.word)}" aria-pressed="false">${icon(r.ok ? "check" : "x")}<span>${esc(r.w.word)}</span></button>`).join("")}</div>
      <p class="peek" aria-live="polite"></p>
      <div class="after">
        ${missed.length ? `<div class="again"><span>Play the missed ones in</span>${Object.entries(MODES).map(([id, x]) => `<button type="button" class="btn btn-mode" data-mode="${id}" data-again="${id}">${icon(x.icon)}${x.label}</button>`).join("")}</div>` : `<p class="msg">Try the next set, or switch mode to meet the words another way.</p>`}
        <div class="acts"><button type="button" class="btn btn-primary" data-set>Next set<kbd>Enter</kbd></button></div>
      </div></div>`;
    const go = () => { if (pool === "picked") { pool = "mix"; picked = null; } play(m); };
    $("[data-set]", game).addEventListener("click", go);
    $("[data-set]", game).focus({ preventScroll: true });
    $$("[data-again]", game).forEach((b) => b.addEventListener("click", () => {
      picked = missed.map((r) => r.w.word); pool = "picked";
      start(b.dataset.again);
    }));
    const peek = (b) => {
      const w = byKey[b.dataset.peek];
      $$("[data-peek]", game).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $(".peek", game).innerHTML = `<b>${esc(w.word)}</b>: ${esc(w.meaning)}. ${marked(w)}`;
    };
    $$("[data-peek]", game).forEach((b) => b.addEventListener("click", () => peek(b)));
    if (missed.length) peek($("[data-peek]", game));
    // refresh the counts in the picker: this set changed them
    $(".picker").outerHTML = picker();
    icons();
    screen = { key(k) { if (k === "enter") { go(); return true; } } };
  }

  // Go to a mode even if its address is already showing.
  function start(m) { if (location.hash === `#/${m}`) play(m); else location.hash = `#/${m}`; }

  /* ================= loose tiles: things you can throw =================
     A very small physics loop that sleeps when nothing moves. Each frame it first works out
     where every tile fits (solve), then eases the tiles towards that. Tiles are never shoved
     apart and shoved back in separate steps: that is what made a crowded pile shake.
     o.tap(b)            a click, tap or Enter on a tile
     o.over(b, e) -> bool while a tile is held: is it over a target?
     o.drop(b)           let go over that target                          */
  function loose(area, o) {
    let gap = 10, tick = 0, tidied = false;
    const touch = {};                         // tiles in contact: which way each pair is being kept apart
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    let W = 0, H = 0, raf = 0, last = 0, left = 0, off = false;
    const bodies = $$(".tile", area).map((el, i) => ({ el, i, x: 0, y: 0, vx: 0, vy: 0, w: 0, h: 0, tilt: (i % 2 ? 1 : -1) * (1.5 + Math.random() * 3), lean: 0, at: 0, goal: null, held: false }));
    function measure() {
      W = area.clientWidth; H = area.clientHeight;
      bodies.forEach((b) => { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; });
      gap = bodies.reduce((s, b) => s + b.w * b.h, 0) > W * H * 0.5 ? 4 : 10;    // little room: sit closer
    }
    const draw = () => bodies.forEach((b) => { b.el.style.transform = `translate(${b.x}px, ${b.y}px) rotate(${b.held ? 2 : b.tilt + b.lean}deg)`; });
    const pairs = (fn) => { for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) fn(bodies[i], bodies[j], i * 99 + j); };
    const fixed = (b) => b.held || !!b.goal;
    // How a pair overlaps, and the way to part them. A pair keeps its way until another is clearly better.
    function contact(a, b, k) {
      const c = touch[k], live = c && c.seen >= tick - 1;
      const way = (ax, pos, size, max) => {
        const mid = b[pos] + b[size] / 2 - a[pos] - a[size] / 2;
        const dir = live && c.ax === ax && Math.abs(mid) < 8 ? c.dir : mid >= 0 ? 1 : -1;
        const [lo, hi] = dir > 0 ? [a, b] : [b, a];
        const depth = lo[pos] + lo[size] - hi[pos] + gap;
        const room = (fixed(lo) ? 0 : Math.max(0, lo[pos])) + (fixed(hi) ? 0 : Math.max(0, max - hi[pos] - hi[size]));
        return { ax, dir, depth, cost: depth + Math.max(0, depth - room) * 3 - (live && c.ax === ax ? 12 : 0) };
      };
      const x = way("x", "px", "w", W), y = way("y", "py", "h", H);
      return x.depth <= 0 || y.depth <= 0 ? null : x.cost < y.cost ? x : y;
    }
    // Where every tile fits (px, py), keeping held tiles where they are and everything else inside.
    function solve(rounds) {
      bodies.forEach((b) => { b.px = b.x; b.py = b.y; });
      const now = {};
      for (let n = 0; n < rounds; n++) {
        pairs((a, b, k) => {
          if (fixed(a) && fixed(b)) return;
          let c = contact(a, b, k);
          if (!c) return;
          if (now[k]) {                       // one way per pair per frame
            const [pos, size] = now[k].ax === "x" ? ["px", "w"] : ["py", "h"], [lo, hi] = now[k].dir > 0 ? [a, b] : [b, a];
            c = { ax: now[k].ax, dir: now[k].dir, depth: lo[pos] + lo[size] - hi[pos] + gap };
          } else now[k] = c;
          const pos = c.ax === "x" ? "px" : "py", push = c.depth * c.dir;
          if (fixed(a)) b[pos] += push; else if (fixed(b)) a[pos] -= push;
          else { a[pos] -= push / 2; b[pos] += push / 2; }
        });
        bodies.forEach((b) => { if (!fixed(b)) { b.px = clamp(b.px, 0, Math.max(0, W - b.w)); b.py = clamp(b.py, 0, Math.max(0, H - b.h)); } });
      }
      return now;
    }
    // Speeds: a real knock passes speed on, once. Leaning on something just stops.
    function knock(now) {
      pairs((a, b, k) => {
        const c = now[k];
        if (!c) return;
        const v = c.ax === "x" ? "vx" : "vy", closing = (a[v] - b[v]) * c.dir;
        const fresh = !(touch[k] && touch[k].seen >= tick - 1);
        if (closing > 0) {
          const hit = fresh && closing > 60, va = a[v], vb = b[v];
          if (!fixed(a)) a[v] = hit ? vb * 0.7 : 0;
          if (!fixed(b)) b[v] = hit ? va * 0.7 : 0;
        }
        touch[k] = { ax: c.ax, dir: c.dir, seen: tick };
      });
    }
    function wall(b, pos, v, size, max, was) {
      const hi = Math.max(0, max - size);
      if ((b[pos] >= 0 && b[pos] <= hi) || was < 0 || was > hi) return;   // inside, or let go outside: solve() brings it back
      b[pos] = b[pos] < 0 ? 0 : hi;
      b[v] = Math.abs(b[v]) > 60 ? b[v] * -0.45 : 0;
    }
    function frame(t) {
      raf = 0;
      if (off || !area.isConnected) return;
      const dt = clamp((t - last) / 1000 || 0.016, 0.001, 0.032), ease = 1 - Math.exp(-24 * dt);
      last = t; tick++;
      left -= dt;                             // counts time actually animated, so a background tab can't use it up
      let busy = false;
      bodies.forEach((b) => {
        if (b.held) { if (t - b.at > 60) b.vx = b.vy = 0; return; }       // a finger that has stopped pushes nothing
        const wx = b.x, wy = b.y;
        if (b.goal) {
          b.vx += ((b.goal.x - b.x) * 190 - b.vx * 21) * dt;
          b.vy += ((b.goal.y - b.y) * 190 - b.vy * 21) * dt;
        } else { const drag = Math.exp(-3.2 * dt); b.vx *= drag; b.vy *= drag; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.goal) {
          if (Math.hypot(b.goal.x - b.x, b.goal.y - b.y) < 1 && Math.hypot(b.vx, b.vy) < 12) b.goal = null;
          else if (bodies.some((h) => h.held && b.x < h.x + h.w && h.x < b.x + b.w && b.y < h.y + h.h && h.y < b.y + b.h)) b.goal = null;
        } else { wall(b, "x", "vx", b.w, W, wx); wall(b, "y", "vy", b.h, H, wy); }
      });
      knock(solve(12));
      bodies.forEach((b) => {
        if (fixed(b)) { busy = true; b.lean += ((b.held ? 0 : clamp(b.vx * 0.008, -8, 8)) - b.lean) * ease; return; }
        const cx = b.px - b.x, cy = b.py - b.y;
        if (cx * b.vx < 0 && Math.abs(cx) > 0.5) b.vx = 0;
        if (cy * b.vy < 0 && Math.abs(cy) > 0.5) b.vy = 0;
        const far = Math.hypot(cx, cy), step = far ? Math.min(far * ease, 1100 * dt) / far : 0;       // glide there, never hop
        b.x += cx * step; b.y += cy * step;
        if (Math.hypot(b.vx, b.vy) <= 8) b.vx = b.vy = 0;
        b.lean += (clamp(b.vx * 0.008, -8, 8) - b.lean) * ease;
        if (b.vx || b.vy || Math.abs(cx) > 0.4 || Math.abs(cy) > 0.4 || Math.abs(b.lean) > 0.05) busy = true;
      });
      // Jammed with no way out by nudging: lay them out in rows again, once.
      if (!tidied && (!busy || left <= 0) && stuck()) { tidied = busy = true; left = 2; arrange(); }
      draw();
      if (busy && (left > 0 || bodies.some((b) => b.held))) raf = requestAnimationFrame(frame);
    }
    // Reduced motion: work out where everything ends up and put it there.
    function rest() {
      bodies.forEach((b) => { if (b.held) return; if (b.goal) { b.x = b.goal.x; b.y = b.goal.y; b.goal = null; } b.vx = b.vy = b.lean = 0; });
      tick++;
      solve(60);
      bodies.forEach((b) => { if (!b.held) { b.x = b.px; b.y = b.py; } });
      if (bodies.every((b) => !b.held) && stuck()) { arrange(); bodies.forEach((b) => { b.x = b.goal.x; b.y = b.goal.y; b.goal = null; }); }
      draw();
    }
    function wake() {
      if (off) return;
      if (reduce.matches) return rest();
      left = 4; tidied = false;
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }
    // Lay the tiles out in uneven rows. Dealing slides them in from below.
    function arrange() {
      measure();
      const pack = (list, gapX) => {
        const rows = [[]];
        let used = 0;
        list.forEach((b) => {
          if (used && used + gapX + b.w > W) { rows.push([]); used = 0; }
          rows[rows.length - 1].push(b);
          used += (used ? gapX : 0) + b.w;
        });
        return rows;
      };
      const tall = (row) => Math.max(...row.map((b) => b.h));
      const need = (rows) => rows.reduce((s, row) => s + tall(row), 0);
      let rows = pack(bodies, 24);
      if (need(rows) > H) rows = [rows, pack(bodies, 8), pack([...bodies].sort((a, b) => b.w - a.w), 8)].sort((a, b) => need(a) - need(b))[0];   // tight: whichever takes least height
      const spare = H - need(rows), lane = rows.length > 1 ? Math.min(36, spare / (rows.length - 1)) : 0;
      let y = Math.max(0, (spare - lane * (rows.length - 1)) / (o.wide ? 3 : 2));
      rows.forEach((row, r) => {
        const free = W - row.reduce((s, b) => s + b.w, 0);
        const space = row.length > 1 ? Math.min(o.wide ? 140 : 72, free / (row.length - 1)) : 0;
        let x = row.length > 1 ? (r % 2 ? 1 : 0) * Math.max(0, free - space * (row.length - 1)) : free * [0.08, 0.85, 0.2, 0.7][r % 4];
        const wobble = rows.length > 1 ? clamp(lane / 2, 0, 10) : clamp(spare / 2, 0, 28);
        row.forEach((b, i) => { if (!b.held) b.goal = { x: clamp(x, 0, Math.max(0, W - b.w)), y: clamp(y + (i % 2 ? wobble : 0), 0, Math.max(0, H - b.h)) }; x += b.w + space; });
        y += tall(row) + lane;
      });
    }
    // Do any tiles still sit on each other?
    function stuck() {
      let hit = false;
      pairs((a, b) => { if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2) hit = true; });
      return hit;
    }
    function deal() {
      arrange();
      bodies.forEach((b, i) => { b.x = b.goal.x; b.y = H + 40 + i * 50; });
      wake();
    }

    bodies.forEach((b) => {
      const el = b.el;
      let id = null, moved = false, sx = 0, sy = 0, gx = 0, gy = 0, lx = 0, ly = 0, lt = 0, over = false;
      const move = (e) => {
        if (e.pointerId !== id || off) return;
        if (!b.held) {
          if (Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return;
          b.held = moved = true; b.goal = null;
          el.classList.add("is-held");
          try { el.setPointerCapture(id); } catch (err) { /* already let go */ }
          blip("pick");
        }
        const r = area.getBoundingClientRect();
        b.x = e.clientX - r.left - gx; b.y = e.clientY - r.top - gy;
        const dt = (e.timeStamp - lt) / 1000;
        if (dt > 0) { b.vx = clamp((e.clientX - lx) / dt, -1600, 1600) * 0.6 + b.vx * 0.4; b.vy = clamp((e.clientY - ly) / dt, -1600, 1600) * 0.6 + b.vy * 0.4; lx = e.clientX; ly = e.clientY; lt = b.at = e.timeStamp; }
        over = !!o.over && o.over(b, e);
        if (reduce.matches) draw(); else wake();
      };
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        if (!b.held) return;
        b.held = false;
        el.classList.remove("is-held", "is-ghost");
        setTimeout(() => { moved = false; }, 0);
        if (over && e.type === "pointerup") { b.vx = b.vy = 0; draw(); return o.drop(b); }
        if (o.over) o.over(b, null);
        if (e.timeStamp - lt > 80) b.vx = b.vy = 0;     // held still before letting go: no throw
        wake();
      };
      el.addEventListener("pointerdown", (e) => {
        if (e.button || id !== null || off) return;
        const r = area.getBoundingClientRect();
        id = e.pointerId; sx = lx = e.clientX; sy = ly = e.clientY; lt = e.timeStamp; over = moved = false;
        gx = e.clientX - r.left - b.x; gy = e.clientY - r.top - b.y;
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", end);
        window.addEventListener("pointercancel", end);
      });
      el.addEventListener("click", () => { if (!moved && !off) o.tap(b); });
    });

    deal();
    const refit = () => {
      if (off || !area.isConnected) return;
      measure();
      bodies.forEach((b) => { if (!b.goal && !b.held) { b.x = clamp(b.x, 0, Math.max(0, W - b.w)); b.y = clamp(b.y, 0, Math.max(0, H - b.h)); } });
      wake();
    };
    // A new width (resized window, turned phone) spreads the tiles out again, so they never stay bunched up.
    let wide = area.clientWidth;
    new ResizeObserver(() => {
      if (off || !area.isConnected) return;
      if (area.clientWidth === wide) return refit();
      wide = area.clientWidth;
      arrange();
      wake();
    }).observe(area);
    // The web font can change every width: deal again if it arrives before anyone has touched a tile.
    if (document.fonts && document.fonts.status !== "loaded") document.fonts.ready.then(() => { if (!off && area.isConnected && bodies.every((b) => !b.held)) deal(); });
    return { bodies, measure, wake, refit, stop() { off = true; } };
  }

  // Words to play with: throw them, or tap one to read its meaning.
  function toys(area, list, look) {
    // Red and green never stand alone: the tile carries an icon and says it in words too.
    const mark = (w) => ({ "is-ok": `${icon("check")}<span class="visually-hidden">Right: </span>`, "is-miss": `${icon("x")}<span class="visually-hidden">Weak: </span>` }[look ? look(w) : ""] || "");
    area.innerHTML = list.map((w) => `<button type="button" class="tile tile-loose tile-toy ${look ? look(w) : ""}" aria-expanded="false">${mark(w)}<span>${esc(w.word)}</span></button>`).join("");
    icons();
    let open = null;
    const face = (b, on) => {
      const w = list[b.i];
      b.el.setAttribute("aria-expanded", String(on));
      b.el.classList.toggle("is-open", on);
      b.el.innerHTML = `${mark(w)}<span>${esc(w.word)}${on ? `<small>${esc(w.meaning)}</small>` : ""}</span>`;
      icons();
    };
    const t = loose(area, { tap(b) {
      if (open && open !== b) face(open, false);
      open = open === b ? null : b;
      face(b, open === b);
      if (open) say(`${list[b.i].word}: ${list[b.i].meaning}`);
      blip("pick");
      t.refit();
    } });
    return t;
  }

  /* ================= START SCREEN ================= */
  const DEMO = {
    swipe: `<span class="d-card d-b"></span><span class="d-card d-a">word</span>`,
    fill: `<span class="d-line"></span><span class="d-slot"></span><span class="d-line d-short"></span><span class="d-tile">word</span>`,
    match: `<span class="d-half d-l">word</span><span class="d-half d-r">meaning</span>`,
    build: `<span class="d-let">w</span><span class="d-let">o</span><span class="d-let">r</span><span class="d-let">d</span>`,
  };
  const SHOWCASE = ["lucrative", "elusive", "thwart", "resilient", "haughty", "ubiquitous"];
  const OPENERS = ["refute", "abundant", "lucrative", "conceal", "scrutinize"];
  const ROUND = 5;
  const isNew = () => !Object.keys(P.words).length;
  const named = (list) => list.map((k) => byKey[k]).filter(Boolean);

  const startBtn = (label) => `<a class="btn btn-primary btn-big" href="#/start">${label}<kbd>Enter</kbd></a>`;
  const hero = (o) => `
    <section class="hero"><div class="wrap hero-in">
      <div class="pitch">
        <h1>${o.title}</h1>
        <p class="sub">${o.sub}</p>
        ${o.extra || ""}
        <div class="cta">${o.actions}</div>
        ${o.fine ? `<p class="fine">${o.fine}</p>` : ""}
      </div>
      <div class="play-side"><div class="toys" id="toys"></div><p class="fine">${o.hint}</p></div>
    </div></section>`;

  function showHome() {
    mode = null;
    document.title = "Votran: free Digital SAT vocabulary practice";
    const first = isNew();
    const known = words.filter((w) => status(w) === "known"), weak = words.filter((w) => status(w) === "weak");
    const top = first ? hero({
      title: "SAT vocab you can play with",
      sub: `Learn ${words.length} words the way the Digital SAT uses them: inside a sentence. Miss one, and it comes back until you’ve got it.`,
      actions: `${startBtn("Start with 5 words")}<button type="button" class="btn btn-big btn-quiet" id="to-games">Pick a game</button>`,
      fine: "Free. No sign-up.",
      hint: "Tap a word for its meaning, or throw it around.",
    }) : hero({
      title: "Welcome back",
      sub: `You know ${known.length} of ${words.length} words${weak.length ? `, and ${plural(weak.length, "word needs", "words need")} another look` : ""}.`,
      extra: `<div class="meter" role="img" aria-label="${known.length} known, ${weak.length} weak, ${words.length - known.length - weak.length} new"><span class="m-known" style="flex:${known.length}"></span><span class="m-weak" style="flex:${weak.length}"></span><span class="m-new" style="flex:${words.length - known.length - weak.length}"></span></div>`,
      actions: `${startBtn("Keep going")}${weak.length ? `<button type="button" class="btn btn-big btn-quiet" id="to-weak">Practise ${plural(weak.length, "weak word", "weak words")}</button>` : `<button type="button" class="btn btn-big btn-quiet" id="to-games">Pick a game</button>`}`,
      hint: weak.length ? "Red ones are weak. Tap a word for its meaning." : "Tap a word for its meaning, or throw it around.",
    });
    const step = (cls, ic, title, text) => `<li><span class="tile tile-sm ${cls}">${ic ? icon(ic) : ""}thwart</span><h3>${title}</h3><p>${text}</p></li>`;
    const ask = (q, a) => `<details><summary>${q}${icon("chevron-down")}</summary><p>${a}</p></details>`;
    view.innerHTML = `${top}
      <section class="wrap band" aria-labelledby="all">
        <div class="all">
          <div class="all-text">
            <h2 id="all">All ${words.length} words</h2>
            <p>Tap a word to see what it means.</p>
            <label class="search">${icon("search")}<span class="visually-hidden">Find a word or meaning</span><input type="search" id="find" placeholder="Find a word or meaning" autocomplete="off"><kbd>/</kbd></label>
            ${first ? "" : `<div class="seg" role="group" aria-label="Status">${["all", "new", "weak", "known"].map((k) => `<button type="button" data-see="${k}" aria-pressed="${k === "all"}">${k === "all" ? "All" : STATUS[k]}${k === "all" ? "" : `<span class="n">${words.filter((w) => status(w) === k).length}</span>`}</button>`).join("")}</div>`}
            <div class="all-go"><a class="btn" href="#/words" id="see-all">${icon("grid-3x3")}<span>See all words</span></a><button type="button" class="btn" id="mix-up">${icon("shuffle")}Shuffle</button></div>
          </div>
          <div class="all-play"><div class="all-tiles" id="all-tiles"></div><div class="look" id="look"></div></div>
        </div>
      </section>
      <section class="wrap band" aria-labelledby="games">
        <h2 id="games" tabindex="-1">Pick a game</h2>
        <div class="games">${Object.entries(MODES).map(([id, m]) => `
          <a class="game" href="#/${id}" data-mode="${id}">
            <span class="demo" aria-hidden="true">${DEMO[id]}</span>
            <span class="g-name">${m.label}<kbd>${m.key.toUpperCase()}</kbd></span>
            <span class="g-what">${m.what}</span>
          </a>`).join("")}</div>
      </section>
      ${first ? `<section class="wrap band" aria-labelledby="how">
        <h2 id="how">How a word sticks</h2>
        <ol class="steps">
          ${step("", "", "Meet it in a sentence", "That’s how the SAT asks about words, so that’s how you learn them here.")}
          ${step("is-miss", "x", "Miss it, and it comes back", "Missed words are marked weak and turn up again in your next sets.")}
          ${step("is-ok", "check", "Get it right twice in a row", "Now it’s known. You can still revise it any time before the test.")}
        </ol>
        <div class="cta">${startBtn("Start with 5 words")}</div>
      </section>
      <section class="wrap band" aria-labelledby="ask">
        <h2 id="ask">Questions</h2>
        <div class="ask">
          ${ask("What is Votran?", `Votran is a free website for practising Digital SAT vocabulary. You learn ${words.length} words by using them in sentences and playing four quick games: Swipe, Fill, Match and Build. There’s no sign-up.`)}
          ${ask("Where do the words come from?", `${words.filter(isHot).length} of the ${words.length} words are marked High-voltage, which means students reported seeing them on past SATs. The rest are core words from practice lists. The example sentences are written for Votran.`)}
          ${ask("Does it work on a phone?", "Yes. Every game works by dragging or tapping on a phone, and with the keyboard on a laptop.")}
          ${ask("Does it remember my progress?", "Yes, in the browser you use. Words you miss are marked weak and come back until you get them right twice in a row. Progress doesn’t move between devices.")}
        </div>
      </section>` : ""}
      <div class="wrap foot"><p>Your progress is saved in this browser. <span id="count-note">Votran counts your visits with Google Analytics, which uses cookies.</span></p><p class="foot-acts"><button type="button" class="link" id="count" data-count="0">Turn off visit counting</button><a class="link" href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">How Google uses this data</a></p></div>`;
    paintBar();
    const rest = shuffle([...words.filter((w) => status(w) === "new" && w.word.length < 12), ...known]);
    toys($("#toys"), first ? named(SHOWCASE) : [...shuffle(weak).slice(0, 3), ...rest].filter((w) => !isPair(w)).slice(0, 6), first ? null : (w) => (status(w) === "weak" ? "is-miss" : ""));
    const find = browse();
    const games = $("#to-games"), weakBtn = $("#to-weak");
    if (games) games.addEventListener("click", () => {
      const h = $("#games");
      h.focus({ preventScroll: true });
      h.scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "start" });
    });
    if (weakBtn) weakBtn.addEventListener("click", () => { pool = "weak"; picked = null; hotOnly = false; start("fill"); });
    screen = { key(k) {
      if (k === "enter") { location.hash = "#/start"; return true; }
      if (k === "/") { find.focus(); return true; }
    } };
    icons();
  }

  // The words block on the start screen: tap a tile, or search, and the word opens in place.
  function browse() {
    const box = $("#all-tiles"), look = $("#look"), find = $("#find"), go = $("#see-all"), mix = $("#mix-up");
    let see = "all", open = null, list = [];
    const mark = (w) => ({ known: `${icon("check")}<span class="visually-hidden">Known: </span>`, weak: `${icon("x")}<span class="visually-hidden">Weak: </span>` }[status(w)] || "");
    function show(w, tile) {
      open = w;
      $$(".tile", box).forEach((b) => b.setAttribute("aria-pressed", String(!!w && b.dataset.look === w.word)));
      look.innerHTML = w
        ? `<div class="look-top"><h3>${esc(w.word)}</h3><span class="small">${esc(w.pos)}</span>${hearBtn(w)}</div><p class="look-means">${esc(w.meaning)}</p><p class="look-says">${marked(w)}</p>`
        : `<p class="needs">${find.value.trim() ? "No words match. Check the spelling, or try part of the word." : see === "weak" ? "No weak words. Words you miss show up here." : see === "known" ? "No known words yet. Get a word right and it shows up here." : "No new words left. You’ve met them all."}</p>`;
      if (tile) { travel($("h3", look), tile.getBoundingClientRect()); say(`${w.word}: ${w.meaning}`); blip("pick"); }
      icons();
    }
    // Only as many tiles as fit in the rows, so the block never changes height.
    function fit() {
      box.innerHTML = list.slice(0, 24).map((w) => `<button type="button" class="tile tile-sm is-st-${status(w)}" data-look="${esc(w.word)}" aria-pressed="${w === open}">${mark(w)}<span>${esc(w.word)}</span></button>`).join("");
      icons();
      const end = box.getBoundingClientRect().bottom + 1;
      $$(".tile", box).filter((b) => b.getBoundingClientRect().bottom > end).forEach((b) => b.remove());
    }
    function paint() {
      const t = find.value.trim().toLowerCase();
      const all = words.filter((w) => (see === "all" || status(w) === see) && matches(w, t));
      const starts = (w) => (w.word.startsWith(t) ? 0 : w.word.includes(t) ? 1 : 2);
      list = t ? all.sort((a, b) => starts(a) - starts(b)) : shuffle(all);
      fit();
      show(list[0] || null);
      mix.disabled = !!t || all.length <= $$(".tile", box).length;
      $("span", go).textContent = !all.length || all.length === words.length ? "See all words" : all.length === 1 ? "See it in Words" : `See all ${all.length}`;
    }
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-look]"); if (b) show(byKey[b.dataset.look], b); });
    find.addEventListener("input", paint);
    find.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); go.click(); }
      if (e.key === "Escape") { e.stopPropagation(); if (find.value) { find.value = ""; paint(); } else find.blur(); }
    });
    mix.addEventListener("click", paint);
    $$("[data-see]").forEach((b) => b.addEventListener("click", () => {
      see = b.dataset.see;
      $$("[data-see]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      paint();
    }));
    go.addEventListener("click", () => { const any = list.length > 0; wq = any ? find.value : ""; wst = any ? see : "all"; hotOnly = false; });
    // The web font changes how wide every word is, so count the rows again once it arrives.
    const refont = () => { if (box.isConnected) fit(); else document.fonts.removeEventListener("loadingdone", refont); };
    if (document.fonts) document.fonts.addEventListener("loadingdone", refont);
    let wide = box.clientWidth;
    new ResizeObserver(() => { if (box.isConnected && box.clientWidth !== wide) { wide = box.clientWidth; fit(); } }).observe(box);
    paint();
    return find;
  }

  /* ================= QUICK ROUND: five sentences ================= */
  function showRound() {
    mode = "start";
    document.title = "Votran: Quick round";
    const keep = [pool, hotOnly];
    pool = "mix"; hotOnly = false;           // a quick round always draws from every word
    const list = (isNew() ? named(OPENERS) : poolWords("fill")).slice(0, ROUND);
    [pool, hotOnly] = keep;
    const results = [];
    let i = 0;
    view.innerHTML = `<h1 class="visually-hidden">Quick round</h1><section class="opening wrap"><div class="pips" role="img"></div><div class="question" id="question"></div></section>`;
    paintBar();
    function pips() {
      const el = $(".pips");
      el.innerHTML = list.map((_, n) => `<span class="${n < results.length ? (results[n].ok ? "ok" : "bad") : n === results.length ? "now" : ""}"></span>`).join("");
      el.setAttribute("aria-label", `${results.length} of ${list.length} done`);
    }
    function step() {
      if (i >= list.length) return finishRound(results);
      pips();
      screen = question($("#question"), list[i], {
        label: i + 1 < list.length ? "Next word" : "See how you did",
        done(ok) { results.push({ w: list[i], ok }); pips(); },
        next() { i += 1; step(); },
      });
    }
    step();
    icons();
  }

  function finishRound(results) {
    const missed = results.filter((r) => !r.ok), right = results.length - missed.length;
    const names = missed.map((r) => `<b>${esc(r.w.word)}</b>`);
    const listed = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    view.innerHTML = hero({
      title: `${right} of ${results.length} on the first try`,
      sub: missed.length ? `${listed} will come back until you get ${missed.length > 1 ? "them" : "it"} right twice in a row.` : "Every word right. Try five more, or meet them another way in a game.",
      actions: `<button type="button" class="btn btn-primary btn-big" id="more">5 more words<kbd>Enter</kbd></button>`,
      extra: "",
      hint: "Tap a word for its meaning.",
    });
    $(".cta").insertAdjacentHTML("afterend", `<div class="again"><span>Or play a game</span>${Object.entries(MODES).map(([id, x]) => `<a class="btn btn-mode" data-mode="${id}" href="#/${id}">${icon(x.icon)}${x.label}</a>`).join("")}</div>`);
    toys($("#toys"), results.map((r) => r.w), (w) => (results.find((r) => r.w === w).ok ? "is-ok" : "is-miss"));
    $("#more").addEventListener("click", showRound);
    $("#more").focus({ preventScroll: true });
    window.scrollTo(0, 0);
    say(`${right} of ${results.length} right on the first try.`);
    icons();
    screen = { key(k) {
      if (k === "enter") { showRound(); return true; }
      const m = Object.keys(MODES).find((id) => MODES[id].key === k);
      if (m) { location.hash = `#/${m}`; return true; }
    } };
  }

  function question(root, w, o) {
    const p = split(w), opts = shuffle([w, ...rivals(w, 2)]);
    let solved = false, missed = false;
    const means = (lead) => `${lead} the word that means <b>${esc(w.meaning)}</b>.`;
    // Every candidate sits in the hole invisibly, so it is always wide enough and the sentence never jumps.
    const hole = `<span class="hole" role="img" aria-label="gap">${[p.hit, ...opts.map((x) => x.word)].map((t, i) => `<span${i ? ` data-try="${i - 1}"` : ""}>${esc(t)}</span>`).join("")}</span>`;
    root.innerHTML = `
      <p class="big${w.sentence.length > 80 ? " is-long" : ""}">${withGap(w, hole)}</p>
      <p class="clue">${means("Tap or drag in")}</p>
      <div class="table">${opts.map((x, i) => `<button type="button" class="tile tile-loose"><kbd>${i + 1}</kbd><span>${esc(x.word)}</span></button>`).join("")}</div>`;
    const area = $(".table", root), clue = $(".clue", root), holeEl = $(".hole", root);

    // The hole shows whichever word is being considered.
    function consider(i) {
      if (solved) return;
      $$("[data-try]", holeEl).forEach((s) => s.classList.toggle("is-on", Number(s.dataset.try) === i));
      holeEl.classList.toggle("is-try", i >= 0);
    }
    const t = loose(area, {
      wide: true,
      tap: (b) => attempt(b, false),
      drop: (b) => attempt(b, true),
      over(b, e) {
        const h = holeEl.getBoundingClientRect(), pad = 28;
        const on = !!e && !b.out && e.clientX > h.left - pad && e.clientX < h.right + pad && e.clientY > h.top - pad && e.clientY < h.bottom + pad;
        b.el.classList.toggle("is-ghost", on);
        consider(on ? b.i : -1);
        return on;
      },
    });
    t.bodies.forEach((b) => {
      b.el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !e.buttons && !b.out) consider(b.i); });
      b.el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !b.held) consider(-1); });
      b.el.addEventListener("focus", () => { if (b.el.matches(":focus-visible") && !b.out) consider(b.i); });
      b.el.addEventListener("blur", () => consider(-1));
    });

    function attempt(b, dropped) {
      if (solved || b.out) return;
      const x = opts[b.i];
      if (x === w) {
        solved = true;
        t.stop();
        const from = b.el.getBoundingClientRect();
        const note = missed ? "You’ll get this one again soon." : record(w, true);
        holeEl.outerHTML = `<span class="landed">${esc(p.hit)}</span>`;
        travel($(".landed", root), from);
        b.el.remove();
        t.bodies.forEach((y) => { if (y !== b) { y.el.disabled = true; y.el.classList.add("is-gone"); } });
        clue.className = "clue is-done";
        clue.innerHTML = `${icon("circle-check")}<span><b>${esc(w.word)}</b> means ${esc(w.meaning)}. ${note}</span>`;
        area.classList.add("is-won");
        area.insertAdjacentHTML("beforeend", `<div class="won"><button type="button" class="btn btn-primary btn-big" data-next>${o.label}<kbd>Enter</kbd></button>${hearBtn(w)}</div>`);
        const go = $("[data-next]", area);
        go.addEventListener("click", next);
        go.focus({ preventScroll: true });
        say(`${w.word} is right.`);
        blip("ok");
        o.done(!missed);
        icons();
        return;
      }
      b.out = true;
      if (!missed) { missed = true; record(w, false); }
      consider(-1);
      b.el.classList.add("is-out");
      b.el.setAttribute("aria-disabled", "true");
      b.el.innerHTML = `${icon("x")}<span>${esc(x.word)}<small>${esc(x.meaning)}</small></span>`;
      clue.innerHTML = means("Not that one. Find");
      say(`${x.word} doesn't fit. It means ${x.meaning}.`);
      blip("bad");
      icons();
      t.measure();
      b.goal = null;
      if (!dropped) { b.vy = -420; b.vx = b.i % 2 ? 160 : -160; }
      t.wake();
    }
    const next = () => { o.next(); if (!view.contains(document.activeElement)) view.focus({ preventScroll: true }); };
    icons();
    return { key(k) {
      if (/^[1-3]$/.test(k) && !solved) { press(t.bodies[Number(k) - 1].el); return true; }
      if (k === "enter" && solved) { next(); return true; }
    } };
  }

  /* ================= WORDS ================= */
  let wq = "", wst = "all";
  const matches = (w, t) => !t || `${w.word} ${w.meaning} ${(w.forms || []).join(" ")}`.toLowerCase().includes(t);
  function showWords(key) {
    mode = null;
    document.title = "Votran: Words";
    view.innerHTML = `<div class="wrap words">
      <h1>Words</h1>
      <div class="tools">
        <label class="search">${icon("search")}<span class="visually-hidden">Find a word or meaning</span><input type="search" id="q" placeholder="Find a word or meaning" autocomplete="off" value="${esc(wq)}"><kbd>/</kbd></label>
        <div class="seg" role="group" aria-label="Status">${["all", "new", "weak", "known"].map((k) => `<button type="button" data-st="${k}" aria-pressed="${wst === k}">${k === "all" ? "All" : STATUS[k]}<span class="n"></span></button>`).join("")}</div>
        <button type="button" class="switch" data-hotw aria-pressed="${hotOnly}">${icon("zap")}High-voltage only</button>
      </div>
      <div class="again"><span id="shown"></span>${Object.entries(MODES).map(([id, x]) => `<button type="button" class="btn btn-mode" data-mode="${id}" data-run="${id}">${icon(x.icon)}${x.label}</button>`).join("")}</div>
      <div class="shelf"><div class="wall" id="wall"></div><aside class="panel" id="panel" aria-live="polite"></aside></div>
    </div>`;
    paintBar();
    const wall = $("#wall"), panel = $("#panel"), q = $("#q");
    let open = byKey[key] || null, shown = [];

    function paintWall() {
      const t = wq.trim().toLowerCase();
      const base = words.filter((w) => (!hotOnly || isHot(w)) && matches(w, t));
      shown = base.filter((w) => wst === "all" || status(w) === wst);
      $$("[data-st]").forEach((b) => { $(".n", b).textContent = b.dataset.st === "all" ? base.length : base.filter((w) => status(w) === b.dataset.st).length; b.setAttribute("aria-pressed", String(b.dataset.st === wst)); });
      $("#shown").textContent = shown.length ? `Practise ${shown.length === 1 ? "this word" : `these ${shown.length}`} in` : "";
      $$("[data-run]").forEach((b) => { b.disabled = !shown.length; });
      wall.innerHTML = shown.length
        ? shown.map((w) => `<button type="button" class="tile tile-sm is-st-${status(w)}" data-open="${esc(w.word)}" aria-pressed="${w === open}">${isHot(w) ? icon("zap") : ""}<span>${esc(w.word)}</span></button>`).join("")
        : `<p class="needs">No words match. Clear the search or choose another filter.</p>`;
      icons();
    }
    function paintPanel() {
      if (!open) { panel.innerHTML = `<p class="needs">Pick a word to see what it means and how it's used.</p>`; panel.classList.remove("is-open"); return; }
      const w = open, st = status(w), s = P.words[w.word];
      panel.classList.add("is-open");
      panel.innerHTML = `
        <div class="face-top"><span>${esc(w.pos)}</span>${badge(w)}<button type="button" class="close" data-close aria-label="Close">${icon("x")}</button></div>
        <h2 class="word">${esc(w.word)}</h2>
        <p class="meaning">${esc(w.meaning)}</p>
        <p class="sentence">${marked(w)}</p>
        <p class="small">${st === "new" ? "You haven't practised this one yet." : `${STATUS[st]}. Seen ${plural(s.seen, "time", "times")}, missed ${s.missed}.`}</p>
        <div class="acts">${hearBtn(w)}
          ${st !== "known" ? `<button type="button" class="btn b-ok" data-set-st="known">${icon("check")}Mark as known</button>` : ""}
          ${st !== "weak" ? `<button type="button" class="btn b-bad" data-set-st="weak">${icon("rotate-ccw")}Mark as weak</button>` : ""}</div>`;
      icons();
    }
    function pick(w) {
      open = w;
      $$("[data-open]", wall).forEach((b) => b.setAttribute("aria-pressed", String(!!w && b.dataset.open === w.word)));
      paintPanel();
    }
    view.firstElementChild.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      if (d.open) return pick(open && open.word === d.open ? null : byKey[d.open]);
      if ("close" in d) return pick(null);
      if (d.st) { wst = d.st; return paintWall(); }
      if ("hotw" in d) { hotOnly = !hotOnly; b.setAttribute("aria-pressed", String(hotOnly)); return paintWall(); }
      if (d.run) { picked = shuffle(shown).map((w) => w.word); pool = "picked"; return start(d.run); }
      if (d.setSt) {
        const s = P.words[open.word] || (P.words[open.word] = { seen: 0, knew: 0, missed: 0, streak: 0, last: 0 });
        s.seen = Math.max(1, s.seen); s.last = Date.now();
        if (d.setSt === "known") s.streak = Math.max(s.streak, CLEAR_STREAK); else { s.missed += 1; s.streak = 0; }
        save(); paintKnown(d.setSt === "known" ? "up" : "down"); paintWall(); paintPanel();
        say(`${open.word} marked as ${d.setSt}.`);
      }
    });
    q.addEventListener("input", () => { wq = q.value; paintWall(); });
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && shown[0]) { e.preventDefault(); pick(shown[0]); }
      if (e.key === "Escape") { e.stopPropagation(); q.blur(); }
    });
    paintWall();
    paintPanel();
    if (open) { const b = $$("[data-open]", wall).find((x) => x.dataset.open === open.word); if (b) b.scrollIntoView({ block: "center" }); }
    screen = { key(k) {
      if (k === "/") { q.focus(); return true; }
      if (k === "escape" && open) { pick(null); return true; }
      if ((k === "arrowright" || k === "arrowleft") && shown.length) {
        const i = shown.indexOf(open), n = i < 0 ? 0 : (i + (k === "arrowright" ? 1 : -1) + shown.length) % shown.length;
        pick(shown[n]);
        const b = $$("[data-open]", wall)[n]; b.focus({ preventScroll: true }); b.scrollIntoView({ block: "nearest" });
        return true;
      }
    } };
  }

  /* ================= routing and events ================= */
  function route() {
    if (!words.length) return;
    document.documentElement.classList.remove("wait");
    const [a, b] = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    window.scrollTo(0, 0);
    if (a !== undefined && MODES[a]) return play(a);
    if (a === "start") return showRound();
    if (a === "words") { let k = b; try { k = b && decodeURIComponent(b); } catch (e) { /* keep as typed */ } return showWords(k); }
    // addresses from the earlier version
    if (a === "vocab") {
      if (b === "list") return location.replace("#/words");
      if (b === "weak") pool = "weak";
      if (b === "revise") pool = "known";
      return location.replace("#/swipe");
    }
    if (a === "weak") { pool = "weak"; return location.replace("#/swipe"); }
    if (a) return location.replace("#/");
    showHome();
    paintCount();
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.count) {
      const inStrip = b.closest(".strip");
      counting = b.dataset.count === "1";
      try { localStorage.setItem(COUNT, counting ? "1" : "0"); } catch (err) { /* asks again next time */ }
      applyCount(); paintCount();
      if (inStrip) view.focus({ preventScroll: true });
      return say(counting ? "Visit counting is on." : "Visit counting is off.");
    }
    if (b.dataset.hear) return speak(byKey[b.dataset.hear]);
    if (b.id === "sound") {
      soundOn = !soundOn;
      try { localStorage.setItem("votran:sound", soundOn ? "1" : "0"); } catch (err) { /* not kept */ }
      paintSound(); icons(); return blip("ok");
    }
    if (b.dataset.pool && mode) { pool = b.dataset.pool; if (pool !== "picked") picked = null; return play(mode); }
    if ("hot" in b.dataset && mode) { hotOnly = !hotOnly; return play(mode); }
  });

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !words.length) return;
    const t = e.target instanceof Element ? e.target : document.body;
    if (t.closest("input")) return;
    const k = e.key.toLowerCase();
    // Enter and Space on a focused control already do what the control does.
    if ((k === "enter" || k === " ") && t.closest("a, button, summary")) return;
    if (e.repeat && k !== "backspace") return;
    if (screen.key && screen.key(k, e)) return e.preventDefault();
    if (k === "escape") { location.hash = "#/"; return; }
    if (!mode && !location.hash.startsWith("#/words")) {
      const m = Object.keys(MODES).find((id) => MODES[id].key === k);
      if (m) { e.preventDefault(); location.hash = `#/${m}`; }
      if (k === "w") { e.preventDefault(); location.hash = "#/words"; }
    }
  });
  window.addEventListener("hashchange", route);
  window.addEventListener("storage", (e) => { if (e.key === STORE) { load(); paintKnown(null); } });

  const json = (u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  Promise.all([json("data/vocab.json"), json("data/similar.json")]).then(([v, sim]) => {
    words = v.words.slice().sort((a, b) => a.word.localeCompare(b.word));
    words.forEach((w) => { byKey[w.word] = w; });
    sim.groups.forEach((g) => g.forEach((x) => { const s = similar[x] || (similar[x] = new Set()); g.forEach((y) => { if (y !== x) s.add(y); }); }));
    load();
    route();
    applyCount();
  }).catch((err) => {
    console.error(err);
    document.documentElement.classList.remove("wait");
    view.innerHTML = `<div class="wrap"><p class="msg is-bad">${icon("circle-x")}<span>The words couldn't load. Check your connection, then reload the page.</span></p></div>`;
    icons();
  });
})();
