(() => {
  "use strict";

  const SESSION_SECONDS = 5 * 60;
  const REVEAL_MS = 3000;
  const STORE_KEY = "kanjiCards.v1";

  // ---------- Storage ----------
  // { importedPacks: {id: pack}, sessions: [...], stats: {packId: {kanji: {seen, correct, last}}},
  //   settings: {advance: "auto"|"click"}, practice: {packId: {scope, start, count}} }
  const freshStore = () => ({ importedPacks: {}, sessions: [], stats: {}, settings: { advance: "auto" }, practice: {} });
  function loadStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return Object.assign(freshStore(), JSON.parse(raw));
    } catch (e) { /* fall through */ }
    return freshStore();
  }
  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
    catch (e) { console.warn("Could not save progress", e); }
  }
  let store = loadStore();

  // ---------- Packs ----------
  const builtInPacks = window.KANJI_PACKS || [];
  function allPacks() {
    const builtInIds = new Set(builtInPacks.map(p => p.id));
    const imported = Object.values(store.importedPacks).filter(p => !builtInIds.has(p.id));
    return [...builtInPacks.map(p => ({ ...p, builtIn: true })), ...imported];
  }
  const getPack = id => allPacks().find(p => p.id === id);

  function validatePack(p) {
    if (!p || typeof p !== "object") return "File isn't a JSON object.";
    if (!p.id || typeof p.id !== "string") return 'Pack needs an "id" (text).';
    if (!p.name) return 'Pack needs a "name".';
    if (!Array.isArray(p.cards) || !p.cards.length) return 'Pack needs a non-empty "cards" list.';
    for (const [i, c] of p.cards.entries()) {
      if (!c.kanji) return `Card ${i + 1} has no "kanji".`;
      if (!(c.on || []).length && !(c.kun || []).length) return `Card ${c.kanji} has no "on" or "kun" readings.`;
    }
    return null;
  }

  // ---------- Kana / romaji ----------
  const kataToHira = s => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));

  const ROMAJI = {
    a:"あ",i:"い",u:"う",e:"え",o:"お",
    ka:"か",ki:"き",ku:"く",ke:"け",ko:"こ", ga:"が",gi:"ぎ",gu:"ぐ",ge:"げ",go:"ご",
    sa:"さ",si:"し",shi:"し",su:"す",se:"せ",so:"そ", za:"ざ",zi:"じ",ji:"じ",zu:"ず",ze:"ぜ",zo:"ぞ",
    ta:"た",ti:"ち",chi:"ち",tu:"つ",tsu:"つ",te:"て",to:"と", da:"だ",di:"ぢ",du:"づ",de:"で",do:"ど",
    na:"な",ni:"に",nu:"ぬ",ne:"ね",no:"の",
    ha:"は",hi:"ひ",hu:"ふ",fu:"ふ",he:"へ",ho:"ほ", ba:"ば",bi:"び",bu:"ぶ",be:"べ",bo:"ぼ", pa:"ぱ",pi:"ぴ",pu:"ぷ",pe:"ぺ",po:"ぽ",
    ma:"ま",mi:"み",mu:"む",me:"め",mo:"も", ya:"や",yu:"ゆ",yo:"よ",
    ra:"ら",ri:"り",ru:"る",re:"れ",ro:"ろ", wa:"わ",wo:"を",
    kya:"きゃ",kyu:"きゅ",kyo:"きょ", gya:"ぎゃ",gyu:"ぎゅ",gyo:"ぎょ",
    sha:"しゃ",shu:"しゅ",sho:"しょ",sya:"しゃ",syu:"しゅ",syo:"しょ",
    ja:"じゃ",ju:"じゅ",jo:"じょ",jya:"じゃ",jyu:"じゅ",jyo:"じょ",zya:"じゃ",zyu:"じゅ",zyo:"じょ",
    cha:"ちゃ",chu:"ちゅ",cho:"ちょ",tya:"ちゃ",tyu:"ちゅ",tyo:"ちょ",
    nya:"にゃ",nyu:"にゅ",nyo:"にょ", hya:"ひゃ",hyu:"ひゅ",hyo:"ひょ",
    bya:"びゃ",byu:"びゅ",byo:"びょ", pya:"ぴゃ",pyu:"ぴゅ",pyo:"ぴょ",
    mya:"みゃ",myu:"みゅ",myo:"みょ", rya:"りゃ",ryu:"りゅ",ryo:"りょ",
    "-":"ー"
  };
  const VOWELS = "aiueo";
  const LONG_O = "\u0304"; // stands in for the second half of a typed ō, which may be う or お

  function romajiToHira(input) {
    const s = input.toLowerCase()
      .replace(/ā/g, "aa").replace(/ī/g, "ii").replace(/ū/g, "uu").replace(/ē/g, "ee").replace(/[ōô]/g, "o" + LONG_O);
    let out = "", i = 0;
    while (i < s.length) {
      const c = s[i], next = s[i + 1];
      if (c === "n") {
        if (next === "'") { out += "ん"; i += 2; continue; }
        if (next === "n" && i + 2 === s.length) { out += "ん"; i += 2; continue; }
        if (next === undefined || (!VOWELS.includes(next) && next !== "y")) { out += "ん"; i += 1; continue; }
      }
      // Doubled consonant (kk, tt, tch...) -> small tsu
      if (/[a-z]/.test(c) && !VOWELS.includes(c) && c !== "n" && (next === c || (c === "t" && next === "c"))) {
        out += "っ"; i += 1; continue;
      }
      let matched = false;
      for (let len = 3; len >= 1; len--) {
        const chunk = s.slice(i, i + len);
        if (ROMAJI[chunk]) { out += ROMAJI[chunk]; i += len; matched = true; break; }
      }
      if (!matched) { out += c; i += 1; }
    }
    return out;
  }

  function normaliseAnswer(raw) {
    let s = raw.trim().replace(/[\s.・、。]/g, "");
    if (/[a-zāīūēōô]/i.test(s)) s = romajiToHira(s);
    return kataToHira(s);
  }

  // Every string that counts as a correct answer for a card, mapped to the reading it came from.
  function acceptedReadings(card) {
    const map = new Map();
    const add = (form, source) => { if (form && !map.has(form)) map.set(form, source); };
    for (const r of card.on || []) add(kataToHira(r.replace(/-/g, "")), r);
    for (const r of card.kun || []) {
      const clean = r.replace(/-/g, "");
      add(clean.replace(/\./g, ""), r);          // full form: たべる
      add(clean.split(".")[0], r);               // stem: た (as in 食)
    }
    for (const r of card.accept || []) add(kataToHira(r), null);
    return map;
  }

  // The accepted form that a normalised answer matches, or undefined.
  // A typed ō matches either spelling: jō = じょう, ōkii = おおきい.
  function matchAnswer(accepted, answer) {
    const same = (ch, want) => ch === want || (ch === LONG_O && (want === "う" || want === "お"));
    return [...accepted.keys()].find(form =>
      form.length === answer.length && [...answer].every((ch, i) => same(ch, form[i])));
  }

  // ---------- DOM helpers ----------
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]));
  const fmtTime = secs => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;

  function showView(name) {
    document.querySelectorAll(".view").forEach(v => (v.hidden = v.id !== `view-${name}`));
    if (name === "home") renderHome();
    if (name === "progress") renderProgress();
  }

  document.addEventListener("click", e => {
    const go = e.target.closest("[data-go]");
    if (!go) return;
    if (quiz && !quiz.finished && !confirm("End the current session? It won't be saved.")) return;
    if (quiz && !quiz.finished) abortQuiz();
    showView(go.dataset.go);
  });

  // Renders the back-of-card details (used in quiz, results and progress).
  function cardDetailsHTML(card, hitReading) {
    const reading = r => `<span class="${r === hitReading ? "hit" : ""}">${esc(r)}</span>`;
    const ons = (card.on || []).map(reading).join("、") || "—";
    const kuns = (card.kun || []).map(reading).join("、") || "—";
    const examples = (card.examples || []).map(ex => `
      <li>
        <div class="ex-jp">${esc(ex.jp).split(esc(card.kanji)).join(`<mark>${esc(card.kanji)}</mark>`)}</div>
        ${ex.reading ? `<div class="ex-reading">${esc(ex.reading)}</div>` : ""}
        ${ex.en ? `<div class="ex-en">${esc(ex.en)}</div>` : ""}
      </li>`).join("");
    return `
      <div class="back-head">
        <div class="mid-kanji">${esc(card.kanji)}</div>
        <div>
          <div class="readings"><b>On</b>${ons}</div>
          <div class="readings"><b>Kun</b>${kuns}</div>
          <div class="meaning">${esc((card.meanings || []).join(", "))}</div>
        </div>
      </div>
      <ul class="examples">${examples}</ul>`;
  }

  function openDetail(card) {
    $("#detail-body").innerHTML = cardDetailsHTML(card);
    $("#detail").showModal();
  }

  // ---------- Home ----------
  function renderHome() {
    const list = $("#pack-list");
    list.innerHTML = allPacks().map(p => {
      const sessions = timedSessions(p.id);
      const best = sessions.reduce((m, s) => Math.max(m, s.score), 0);
      return `
        <div class="pack">
          <div>
            <h3>${esc(p.name)}${p.builtIn ? "" : '<span class="tag">imported</span>'}</h3>
            <p>${esc(p.description || "")} ${p.cards.length} cards${sessions.length ? ` · best score ${best}` : ""}</p>
          </div>
          <div class="actions">
            ${p.builtIn ? "" : `<button class="btn ghost small" data-remove="${esc(p.id)}">Remove</button>`}
            <button class="btn ghost" data-practice="${esc(p.id)}">Practice</button>
            <button class="btn" data-start="${esc(p.id)}">5-min run</button>
          </div>
        </div>`;
    }).join("") || '<p class="muted">No packs found.</p>';
  }

  $("#pack-list").addEventListener("click", e => {
    const start = e.target.closest("[data-start]");
    const practice = e.target.closest("[data-practice]");
    const remove = e.target.closest("[data-remove]");
    if (start) startQuiz(start.dataset.start, { mode: "timed" });
    if (practice) openSetup(practice.dataset.practice);
    if (remove && confirm("Remove this pack? Its progress history is kept.")) {
      delete store.importedPacks[remove.dataset.remove];
      saveStore();
      renderHome();
    }
  });

  $("#import-input").addEventListener("change", async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const msg = $("#import-msg");
    try {
      const pack = JSON.parse(await file.text());
      const err = validatePack(pack);
      if (err) { msg.textContent = `Couldn't import: ${err}`; return; }
      if (builtInPacks.some(p => p.id === pack.id)) { msg.textContent = `Couldn't import: id "${pack.id}" is used by a built-in pack.`; return; }
      store.importedPacks[pack.id] = pack;
      saveStore();
      msg.textContent = `Imported “${pack.name}” (${pack.cards.length} cards).`;
      renderHome();
    } catch (err) {
      msg.textContent = `Couldn't import: ${err.message}`;
    }
  });

  // ---------- Practice setup ----------
  let setupPackId = null;

  function practiceSettings(pack) {
    const saved = store.practice[pack.id] || {};
    const count = Math.max(1, Math.min(saved.count || 10, pack.cards.length));
    const start = Math.max(1, Math.min(saved.start || 1, pack.cards.length));
    return { scope: saved.scope || "range", start, count };
  }

  function openSetup(packId) {
    const pack = getPack(packId);
    if (!pack) return;
    setupPackId = packId;
    const s = practiceSettings(pack);
    $("#setup-title").textContent = `Practice — ${pack.name}`;
    $("#setup-total").textContent = pack.cards.length;
    document.querySelector(`input[name=scope][value=${s.scope}]`).checked = true;
    $("#range-start").max = pack.cards.length;
    $("#range-count").max = pack.cards.length;
    $("#range-start").value = s.start;
    $("#range-count").value = s.count;
    showView("setup");
    renderSetup();
  }

  // Reads the form, clamps it to the pack, saves it, and returns {scope, start, count, cards}.
  function readSetup() {
    const pack = getPack(setupPackId);
    const total = pack.cards.length;
    const scope = document.querySelector("input[name=scope]:checked").value;
    const start = Math.max(1, Math.min(parseInt($("#range-start").value, 10) || 1, total));
    const count = Math.max(1, Math.min(parseInt($("#range-count").value, 10) || 10, total));
    store.practice[pack.id] = { scope, start, count };
    saveStore();
    const cards = scope === "all" ? pack.cards : pack.cards.slice(start - 1, start - 1 + count);
    return { pack, scope, start, count, cards };
  }

  function renderSetup() {
    const { pack, scope, start, cards } = readSetup();
    $("#range-fields").classList.toggle("off", scope === "all");
    const end = start + cards.length - 1;
    $("#range-summary").textContent = scope === "all"
      ? `All ${cards.length} cards.`
      : `Cards #${start}–${end} of ${pack.cards.length} (${cards.length} cards).`;
    const stats = store.stats[pack.id] || {};
    $("#range-preview").innerHTML = cards.map(c => tileHTML(c.kanji, stats[c.kanji])).join("");
    $("#range-preview").onclick = tileClick(pack);
    $("#range-prev").disabled = scope === "all" || start <= 1;
    $("#range-next").disabled = scope === "all" || end >= pack.cards.length;
  }

  function shiftRange(direction) {
    const total = getPack(setupPackId).cards.length;
    const count = parseInt($("#range-count").value, 10) || 10;
    const start = parseInt($("#range-start").value, 10) || 1;
    $("#range-start").value = Math.max(1, Math.min(start + direction * count, total));
    renderSetup();
  }

  $("#view-setup").addEventListener("input", renderSetup);
  $("#range-prev").addEventListener("click", () => shiftRange(-1));
  $("#range-next").addEventListener("click", () => shiftRange(1));
  $("#setup-start").addEventListener("click", () => {
    const { pack, scope, start, cards } = readSetup();
    startQuiz(pack.id, { mode: "practice", cards, range: scope === "all" ? null : { start, end: start + cards.length - 1 } });
  });

  // ---------- Quiz ----------
  let quiz = null;

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // opts: { mode: "timed" } or { mode: "practice", cards, range: {start, end} | null }
  function startQuiz(packId, opts) {
    const pack = getPack(packId);
    if (!pack) return;
    const cards = opts.cards || pack.cards;
    quiz = {
      pack, opts, mode: opts.mode, cards, deck: shuffle(cards), index: -1,
      score: 0, results: [],
      remainingMs: SESSION_SECONDS * 1000, running: false, lastTick: 0, timerId: null, revealId: null,
      revealing: false, finished: false, startedAt: new Date().toISOString()
    };
    showView("quiz");
    $("#card").classList.remove("flipped", "right", "wrong");
    renderAdvanceToggle();
    updateScore();
    nextCard();
    if (quiz.mode === "timed") quiz.timerId = setInterval(tick, 100);
  }

  function tick() {
    if (!quiz || !quiz.running) return;
    const now = performance.now();
    quiz.remainingMs -= now - quiz.lastTick;
    quiz.lastTick = now;
    if (quiz.remainingMs <= 0) { quiz.remainingMs = 0; renderTimer(); finishQuiz(); return; }
    renderTimer();
  }

  function setRunning(on) {
    quiz.running = on;
    quiz.lastTick = performance.now();
    $("#timer").classList.toggle("paused", !on && quiz.mode === "timed");
  }

  // Timed: clock + draining bar. Practice: "card n of m" + filling bar.
  function renderTimer() {
    if (quiz.mode === "timed") {
      $("#timer").textContent = fmtTime(Math.ceil(quiz.remainingMs / 1000));
      $("#timer-fill").style.width = `${(quiz.remainingMs / (SESSION_SECONDS * 1000)) * 100}%`;
    } else {
      const shown = Math.min(quiz.index + 1, quiz.deck.length);
      $("#timer").textContent = `${shown} / ${quiz.deck.length}`;
      $("#timer-fill").style.width = `${(quiz.results.length / quiz.deck.length) * 100}%`;
    }
  }

  function updateScore() {
    $("#score").textContent = quiz.score;
    $("#answered").textContent = quiz.results.length;
  }

  function nextCard() {
    clearTimeout(quiz.revealId);
    quiz.index++;
    if (quiz.index >= quiz.deck.length) {
      if (quiz.mode === "practice") { finishQuiz(); return; }
      quiz.deck = shuffle(quiz.cards); quiz.index = 0;
    }
    const card = quiz.deck[quiz.index];
    $("#front-kanji").textContent = card.kanji;
    $("#card").classList.remove("flipped", "right", "wrong");
    quiz.revealing = false;
    $("#answer-form").hidden = false;
    $("#next-row").hidden = true;
    $("#quiz-hint").textContent = "Any on'yomi or kun'yomi counts. Press Enter with nothing typed to pass.";
    const input = $("#answer");
    input.value = "";
    input.disabled = false;
    input.focus();
    renderTimer();
    setRunning(true);
  }

  function submitAnswer() {
    if (!quiz || quiz.revealing || quiz.finished) return;
    const card = quiz.deck[quiz.index];
    const typed = $("#answer").value;
    const answer = normaliseAnswer(typed);
    const accepted = acceptedReadings(card);
    const matched = matchAnswer(accepted, answer);
    const correct = matched !== undefined;
    const hit = correct ? accepted.get(matched) : null;

    if (correct) quiz.score++;
    quiz.results.push({ kanji: card.kanji, correct, typed: typed.trim() });
    recordCardStat(quiz.pack.id, card.kanji, correct);
    updateScore();

    setRunning(false);
    quiz.revealing = true;
    $("#answer").disabled = true;

    const verdict = correct
      ? `<div class="verdict right">✓ Correct</div>`
      : `<div class="verdict wrong">✗ ${typed.trim() ? `“${esc(typed.trim())}” isn't a reading` : "Passed"}</div>`;
    $("#back").innerHTML = verdict + cardDetailsHTML(card, hit);
    $("#card").classList.add("flipped", correct ? "right" : "wrong");
    renderTimer();

    $("#answer-form").hidden = true;
    $("#next-row").hidden = false;
    scheduleAdvance();
  }

  // Sets up what happens after a flip, based on the Auto/Click switch. Safe to call again mid-reveal.
  function scheduleAdvance() {
    clearTimeout(quiz.revealId);
    const auto = store.settings.advance === "auto";
    const last = quiz.mode === "practice" && quiz.index + 1 >= quiz.deck.length;
    const label = last ? "See results" : "Next card";
    $("#next-btn").innerHTML = `${label} →${auto ? '<span class="countdown"></span>' : ""}`;
    $("#quiz-hint").textContent = auto
      ? "Moving on in 3 seconds — or press Enter / click to go now."
      : `Take your time${quiz.mode === "timed" ? " — the clock is paused" : ""}. Press Enter or click to continue.`;
    if (auto) {
      const bar = $("#next-btn .countdown");
      void bar.offsetWidth; // restart the CSS animation
      bar.classList.add("run");
      quiz.revealId = setTimeout(advance, REVEAL_MS);
    }
  }

  function advance() {
    if (!quiz || quiz.finished || !quiz.revealing) return;
    if (quiz.mode === "timed" && quiz.remainingMs <= 0) finishQuiz(); else nextCard();
  }

  $("#answer-form").addEventListener("submit", e => { e.preventDefault(); submitAnswer(); });
  $("#next-btn").addEventListener("click", advance);
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.repeat || !quiz || !quiz.revealing || quiz.finished) return;
    if ($("#view-quiz").hidden || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    advance();
  });

  function renderAdvanceToggle() {
    document.querySelectorAll("[data-advance]").forEach(b =>
      b.setAttribute("aria-pressed", String(b.dataset.advance === store.settings.advance)));
  }

  document.querySelector(".seg").addEventListener("click", e => {
    const b = e.target.closest("[data-advance]");
    if (!b) return;
    store.settings.advance = b.dataset.advance;
    saveStore();
    renderAdvanceToggle();
    if (quiz && quiz.revealing && !quiz.finished) scheduleAdvance();
    else if (quiz && !quiz.finished) $("#answer").focus();
  });

  function recordCardStat(packId, kanji, correct) {
    const packStats = (store.stats[packId] ||= {});
    const s = (packStats[kanji] ||= { seen: 0, correct: 0, last: null });
    s.seen++;
    if (correct) s.correct++;
    s.last = new Date().toISOString();
    saveStore();
  }

  function stopTimers() {
    clearInterval(quiz.timerId);
    clearTimeout(quiz.revealId);
    quiz.running = false;
  }

  function abortQuiz() {
    stopTimers();
    quiz.finished = true;
  }

  $("#quit-btn").addEventListener("click", () => {
    if (!quiz || quiz.finished) return;
    if (confirm("End this session now? Your score so far will be saved.")) finishQuiz(true);
  });

  function finishQuiz(endedEarly = false) {
    if (quiz.finished) return;
    stopTimers();
    quiz.finished = true;
    const session = {
      packId: quiz.pack.id, mode: quiz.mode, date: quiz.startedAt, endedEarly,
      score: quiz.score, answered: quiz.results.length
    };
    if (quiz.mode === "timed") session.seconds = Math.round(SESSION_SECONDS - quiz.remainingMs / 1000);
    else {
      session.range = quiz.opts.range;
      if (quiz.opts.label) session.label = quiz.opts.label;
    }
    if (session.answered > 0) { store.sessions.push(session); saveStore(); }
    renderResults(session);
  }

  function renderResults(session) {
    const acc = session.answered ? Math.round((session.score / session.answered) * 100) : 0;
    const stats = [stat(session.score, "correct"), stat(session.answered, "cards seen"), stat(`${acc}%`, "accuracy")];

    if (session.mode === "timed") {
      const prev = timedSessions(session.packId).filter(s => s !== session);
      const prevBest = prev.reduce((m, s) => Math.max(m, s.score), 0);
      const newBest = prev.length && session.score > prevBest;
      stats.push(stat(newBest ? "New!" : prevBest || "—", newBest ? `best (was ${prevBest})` : "previous best"));
      $("#results-title").textContent = session.endedEarly ? "Session ended" : "Time's up!";
    } else {
      $("#results-title").textContent = session.endedEarly ? "Practice ended" : "Set complete!";
      stats.push(stat(session.label || (session.range ? `#${session.range.start}–${session.range.end}` : "All"), "set"));
    }
    $("#results-stats").innerHTML = stats.join("");

    const missed = [...new Set(quiz.results.filter(x => !x.correct).map(x => x.kanji))];
    $("#retry-btn").hidden = !missed.length;
    $("#retry-btn").textContent = `Retry missed (${missed.length})`;
    const r = session.mode === "practice" && session.range;
    $("#nextset-btn").hidden = !r || r.end >= quiz.pack.cards.length;
    $("#again-btn").textContent = session.mode === "practice" ? "Practise this set again" : "Play again";

    $("#missed-heading").textContent = missed.length ? `To review (${missed.length})` : "Nothing missed — nice!";
    $("#missed").innerHTML = missed.map(k => tileHTML(k, store.stats[quiz.pack.id]?.[k])).join("");
    $("#missed").onclick = tileClick(quiz.pack);
    showView("results");
  }

  $("#again-btn").addEventListener("click", () => startQuiz(quiz.pack.id, quiz.opts));
  // Practice just the cards missed in the session that just ended (works after a timed run too).
  $("#retry-btn").addEventListener("click", () => {
    const missed = new Set(quiz.results.filter(x => !x.correct).map(x => x.kanji));
    const cards = quiz.pack.cards.filter(c => missed.has(c.kanji));
    startQuiz(quiz.pack.id, { mode: "practice", cards, range: null, label: "Retry missed" });
  });
  $("#nextset-btn").addEventListener("click", () => {
    const { start, end } = quiz.opts.range;
    const pack = quiz.pack;
    const count = end - start + 1;
    const nextStart = end + 1;
    store.practice[pack.id] = { scope: "range", start: nextStart, count };
    saveStore();
    const cards = pack.cards.slice(nextStart - 1, nextStart - 1 + count);
    startQuiz(pack.id, { mode: "practice", cards, range: { start: nextStart, end: nextStart + cards.length - 1 } });
  });

  const timedSessions = packId => store.sessions.filter(s => s.packId === packId && (s.mode || "timed") === "timed");

  // ---------- Progress ----------
  const stat = (v, l) => `<div class="stat"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`;

  function masteryClass(s) {
    if (!s || !s.seen) return "m-new";
    const pct = s.correct / s.seen;
    if (pct >= 0.8 && s.seen >= 3) return "m-strong";
    if (pct >= 0.5) return "m-ok";
    return "m-weak";
  }

  function tileHTML(kanji, s) {
    const label = s && s.seen ? `${s.correct}/${s.seen}` : "–";
    return `<button class="ktile ${masteryClass(s)}" data-kanji="${esc(kanji)}"><span class="k">${esc(kanji)}</span><span class="p">${label}</span></button>`;
  }

  const tileClick = pack => e => {
    const t = e.target.closest("[data-kanji]");
    if (!t) return;
    const card = pack.cards.find(c => c.kanji === t.dataset.kanji);
    if (card) openDetail(card);
  };

  function renderProgress() {
    const sel = $("#progress-pack");
    const packs = allPacks();
    const current = sel.value && getPack(sel.value) ? sel.value : (quiz?.pack.id || packs[0]?.id);
    sel.innerHTML = packs.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    if (!current) return;
    sel.value = current;
    const pack = getPack(current);
    const stats = store.stats[pack.id] || {};
    const sessions = store.sessions.filter(s => s.packId === pack.id);

    const timed = timedSessions(pack.id);
    const best = timed.reduce((m, s) => Math.max(m, s.score), 0);
    const totalAnswered = sessions.reduce((n, s) => n + s.answered, 0);
    const totalCorrect = sessions.reduce((n, s) => n + s.score, 0);
    const strong = pack.cards.filter(c => masteryClass(stats[c.kanji]) === "m-strong").length;
    const seen = pack.cards.filter(c => stats[c.kanji]?.seen).length;

    $("#progress-stats").innerHTML = [
      stat(sessions.length, "sessions"),
      stat(timed.length ? best : "—", "best 5-min score"),
      stat(totalAnswered ? `${Math.round((totalCorrect / totalAnswered) * 100)}%` : "—", "overall accuracy"),
      stat(`${seen}/${pack.cards.length}`, "kanji seen"),
      stat(`${strong}/${pack.cards.length}`, "kanji strong")
    ].join("");

    const grid = $("#progress-grid");
    grid.innerHTML = pack.cards.map(c => tileHTML(c.kanji, stats[c.kanji])).join("");
    grid.onclick = tileClick(pack);

    const rows = sessions.slice().reverse().slice(0, 50).map(s => {
      const d = new Date(s.date);
      const acc = s.answered ? Math.round((s.score / s.answered) * 100) : 0;
      const mode = (s.mode || "timed") === "timed"
        ? `5-min run (${fmtTime(s.seconds)})`
        : `Practice ${s.label ? `· ${s.label}` : s.range ? `#${s.range.start}–${s.range.end}` : "(all)"}`;
      return `<tr><td>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
        <td>${esc(mode)}${s.endedEarly ? " · ended early" : ""}</td><td>${s.score}</td><td>${s.answered}</td><td>${acc}%</td></tr>`;
    }).join("");
    $("#session-table").innerHTML = sessions.length
      ? `<thead><tr><th>When</th><th>Mode</th><th>Score</th><th>Seen</th><th>Accuracy</th></tr></thead><tbody>${rows}</tbody>`
      : `<tbody><tr><td class="muted">No sessions yet — go play one!</td></tr></tbody>`;
  }

  $("#progress-pack").addEventListener("change", renderProgress);

  $("#reset-btn").addEventListener("click", () => {
    const id = $("#progress-pack").value;
    const pack = getPack(id);
    if (!pack || !confirm(`Delete all scores and history for “${pack.name}”? This can't be undone.`)) return;
    delete store.stats[id];
    store.sessions = store.sessions.filter(s => s.packId !== id);
    saveStore();
    renderProgress();
  });

  showView("home");

  // Offline support (see sw.js). Service workers only run over http(s), so file:// skips this.
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(e => console.warn("Offline support unavailable", e));
  }
})();
