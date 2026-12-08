/* ===== Hệ thống Ôn tập Môn học — Đa môn (LSD & PLDC) ===== */
(function () {
  "use strict";

  /* ---------- Data sources ---------- */
  var LSD_DATA = window.QUIZ_DATA || { chapters: [] };
  var TTHCM_DATA = window.TTHCM_DATA || { chapters: [] };
  var LSD_ESSAY_DATA = window.ESSAY_DATA || { questions: [] };
  var TTHCM_ESSAY_DATA = window.TTHCM_ESSAY_DATA || { questions: [] };
  var PLDC_DATA = window.PLDC_DATA || { trac_nghiem: [], dung_sai: [], qppl: [], thua_ke: [] };

  /* ---------- State ---------- */
  var SUBJ_KEY = "last_selected_subject";
  var currentSubject = localStorage.getItem(SUBJ_KEY) || "lsd";
  if (currentSubject !== "lsd" && currentSubject !== "pldc" && currentSubject !== "tthcm") currentSubject = "lsd";

  var LSD_STORE_KEY = "lsd_quiz_results_v2";
  var TTHCM_STORE_KEY = "tthcm_quiz_results_v1";
  var LSD_ESSAY_KEY = "lsd_essay_learned_v1";
  var TTHCM_ESSAY_KEY = "tthcm_essay_learned_v1";
  var PLDC_STORE_KEY = "pldc_quiz_results_v1";
  var PNAME_KEY = "lsd_player_name";
  var LSD_NOTES_KEY = "lsd_notes_v1";
  var TTHCM_NOTES_KEY = "tthcm_notes_v1";
  var PLDC_NOTES_KEY = "pldc_notes_v1";
  var SHUFFLE_KEY = "quiz_shuffle_v1";
  var LABELS = ["A", "B", "C", "D", "E", "F", "G", "H"];

  /* ---------- Shuffle state (đảo đáp án) ---------- */
  var shuffleState = (function () {
    try { return JSON.parse(localStorage.getItem(SHUFFLE_KEY)) || {}; }
    catch (e) { return {}; }
  })();
  function saveShuffle() {
    try { localStorage.setItem(SHUFFLE_KEY, JSON.stringify(shuffleState)); } catch (e) {}
  }
  function getDisplayOptions(q) {
    var st = shuffleState[q.id];
    if (!st || !st.order || !st.order.length) {
      return Object.keys(q.options).sort().map(function (k) {
        return { displayKey: k, origKey: k, text: q.options[k] };
      });
    }
    return st.order.map(function (origKey, idx) {
      return { displayKey: LABELS[idx] || String(idx + 1), origKey: origKey, text: q.options[origKey] };
    });
  }
  function getCorrectDisplayKey(q) {
    var st = shuffleState[q.id];
    if (!st || !st.newAnswer) return q.answer;
    return st.newAnswer;
  }
  function shuffleQuestions(questions) {
    (questions || []).forEach(function (q) {
      var keys = Object.keys(q.options).sort();
      if (keys.length < 2) return;
      var arr = keys.slice();
      var tries = 0;
      do {
        for (var i = arr.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
        }
        tries++;
      } while (tries < 8 && arr.join("") === keys.join(""));
      var idx = arr.indexOf(q.answer);
      if (idx < 0) idx = 0;
      shuffleState[q.id] = { order: arr, newAnswer: LABELS[idx] };
    });
    saveShuffle();
  }
  function unshuffleQuestions(questions) {
    (questions || []).forEach(function (q) { delete shuffleState[q.id]; });
    saveShuffle();
  }
  /* Hiện modal hỏi "Bạn có muốn đảo đáp án không?" với 2 lựa chọn Có / Không */
  function askClearWithShuffle(msg, onYes, onNo) {
    var modal = document.getElementById("shuffleModal");
    var msgEl = document.getElementById("shuffleMsg");
    var btnYes = document.getElementById("btnShuffleYes");
    var btnNo = document.getElementById("btnShuffleNo");
    var btnCancel = document.getElementById("btnShuffleCancel");
    var btnClose = document.getElementById("btnShuffleClose");
    if (!modal || !btnYes || !btnNo) {
      if (confirm(msg + "\n\nBạn có muốn đảo đáp án không? (OK = Có, Cancel = Không)")) onYes();
      else onNo();
      return;
    }
    if (msgEl) msgEl.innerHTML = esc(msg) + "<br>Bạn có muốn <b>đảo thứ tự đáp án</b> không?";
    modal.classList.remove("hidden");
    btnYes.onclick = function () { modal.classList.add("hidden"); onYes(); };
    btnNo.onclick = function () { modal.classList.add("hidden"); onNo(); };
    function cancel() { modal.classList.add("hidden"); }
    if (btnCancel) btnCancel.onclick = cancel;
    if (btnClose) btnClose.onclick = cancel;
    modal.onclick = function (e) { if (e.target === modal) cancel(); };
  }

  /* ---------- Storage helpers ---------- */
  function loadResults(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch (e) { return {}; }
  }
  function saveResults(key, r) {
    try { localStorage.setItem(key, JSON.stringify(r)); } catch (e) {}
  }
  function getNotesStore(subj){
    if (subj === "tthcm") return tthcmNotes;
    return subj === "lsd" ? lsdNotes : pldcNotes;
  }
  function getNotesKey(subj){
    if (subj === "tthcm") return TTHCM_NOTES_KEY;
    return subj === "lsd" ? LSD_NOTES_KEY : PLDC_NOTES_KEY;
  }
  function saveNote(subj, qid, text){
    var store = getNotesStore(subj);
    if (text && text.trim()) store[qid]=text;
    else delete store[qid];
    saveResults(getNotesKey(subj), store);
  }
  function createNoteUI(q, subj){
    var wrap = document.createElement("div");
    wrap.className = "note-wrap";
    var btn = document.createElement("button");
    btn.className = "ghost-btn note-toggle";
    var store = getNotesStore(subj);
    var hasNote = !!(store[q.id] && store[q.id].trim());
    btn.textContent = hasNote ? "📝 Ghi chú (có nội dung) ▼" : "📝 Ghi chú";
    var panel = document.createElement("div");
    panel.className = "note-panel";
    var ta = document.createElement("textarea");
    ta.className = "note-input";
    ta.placeholder = "Ghi chú riêng của bạn cho câu này (chỉ bạn thấy)...";
    ta.value = store[q.id] || "";
    ta.addEventListener("input", function(){ saveNote(subj, q.id, ta.value); btn.textContent = ta.value.trim() ? "📝 Ghi chú (có nội dung) ▼" : "📝 Ghi chú"; });
    var hint = document.createElement("small");
    hint.textContent = "Tự động lưu • Ấn nút Ghi chú để ẩn/hiện, làm lại vẫn giữ nguyên";
    hint.style.cssText = "color:var(--ink-soft);font-size:11px;display:block;margin-top:4px";
    btn.onclick = function(){ panel.classList.toggle("open"); btn.textContent = panel.classList.contains("open") ? "🙈 Ẩn ghi chú" : (ta.value.trim() ? "📝 Ghi chú (có nội dung) ▼" : "📝 Ghi chú"); };
    panel.appendChild(ta);
    panel.appendChild(hint);
    wrap.appendChild(btn);
    wrap.appendChild(panel);
    return wrap;
  }

  var lsdResults = loadResults(LSD_STORE_KEY);
  var tthcmResults = loadResults(TTHCM_STORE_KEY);
  var pldcResults = loadResults(PLDC_STORE_KEY);
  var essayLearned = loadResults(LSD_ESSAY_KEY);
  var tthcmEssayLearned = loadResults(TTHCM_ESSAY_KEY);
  var lsdNotes = loadResults(LSD_NOTES_KEY);
  var tthcmNotes = loadResults(TTHCM_NOTES_KEY);
  var pldcNotes = loadResults(PLDC_NOTES_KEY);
  var playerName = "";
  try { playerName = localStorage.getItem(PNAME_KEY) || ""; } catch (e) {}

  var currentStreak = 0;
  var prevStreak = 0;
  var lastLsdRankKey = null;
  var lastTthcmRankKey = null;
  var lastPldcRankKey = null;
  var lastUploadedLsd = -1;
  var lastUploadedTthcm = -1;
  var lastUploadedPldc = -1;
  var lastShownRank = null;
  var lastShownScore = 0;

  /* ---------- Rank LADDERS ---------- */
  var LSD_RANKS = [
    { key: "1",  name: "Hạng Sắt",        min: 0 },
    { key: "2",  name: "Hạng Đồng",       min: 30 },
    { key: "3",  name: "Hạng Bạc",        min: 70 },
    { key: "4",  name: "Hạng Vàng",       min: 120 },
    { key: "5",  name: "Hạng Bạch Kim",   min: 180 },
    { key: "6",  name: "Hạng Lục Bảo",    min: 250 },
    { key: "7",  name: "Hạng Kim Cương",  min: 330 },
    { key: "8",  name: "Hạng Cao Thủ",    min: 410 },
    { key: "9",  name: "Hạng Đại Cao Thủ", min: 460 },
    { key: "10", name: "Hạng Thách Đấu",  min: 550 }
  ];

  var PLDC_RANKS = [
    { key: "1",  name: "Hạng Sắt",        min: 0 },
    { key: "2",  name: "Hạng Đồng",       min: 30 },
    { key: "3",  name: "Hạng Bạc",        min: 60 },
    { key: "4",  name: "Hạng Vàng",       min: 100 },
    { key: "5",  name: "Hạng Bạch Kim",   min: 150 },
    { key: "6",  name: "Hạng Lục Bảo",    min: 200 },
    { key: "7",  name: "Hạng Kim Cương",  min: 250 },
    { key: "8",  name: "Hạng Cao Thủ",    min: 300 },
    { key: "9",  name: "Hạng Đại Cao Thủ", min: 350 },
    { key: "10", name: "Hạng Thách Đấu",  min: 400 }
  ];

  var lsdMode = "trac_nghiem"; // "trac_nghiem" | "tu_luan"
  var tthcmMode = "trac_nghiem"; // "trac_nghiem" | "tu_luan"
  var pldcMode = "trac_nghiem"; // "trac_nghiem" | "dung_sai" | "qppl" | "thua_ke"
  var currentView = null; // { type: 'lsd_bai', ci: 0 } or { type: 'pldc_tn', ci: 0 } etc.
  var qnavCells = [];

  /* ---------- Chapters-subject helpers (LSD & TTHCM share the chapters path) ---------- */
  function chapData(){ return currentSubject === "tthcm" ? TTHCM_DATA : LSD_DATA; }
  function chapResults(){ return currentSubject === "tthcm" ? tthcmResults : lsdResults; }
  function chapStoreKey(){ return currentSubject === "tthcm" ? TTHCM_STORE_KEY : LSD_STORE_KEY; }
  function chapSubj(){ return currentSubject === "tthcm" ? "tthcm" : "lsd"; }
  function activeEssayData(){ return currentSubject === "tthcm" ? TTHCM_ESSAY_DATA : LSD_ESSAY_DATA; }
  function activeEssayLearned(){ return currentSubject === "tthcm" ? tthcmEssayLearned : essayLearned; }
  function activeEssayKey(){ return currentSubject === "tthcm" ? TTHCM_ESSAY_KEY : LSD_ESSAY_KEY; }
  function subjName(s){ return s === "lsd" ? "Lịch sử Đảng" : (s === "tthcm" ? "Tư tưởng HCM" : "Pháp luật đại cương"); }

  /* ---------- DOM elements ---------- */
  var tree = document.getElementById("tree");
  var content = document.getElementById("content");
  var welcome = document.getElementById("welcome");
  var qnav = document.getElementById("qnav");
  var qnavTitle = document.getElementById("qnavTitle");
  var qnavGrid = document.getElementById("qnavGrid");
  var lessonProgress = document.getElementById("lessonProgress");
  var sidebarModeTabs = document.getElementById("sidebarModeTabs");
  var brandMark = document.getElementById("brandMark");
  var brandTitle = document.getElementById("brandTitle");
  var brandSub = document.getElementById("brandSub");
  var btnSubjectLSD = document.getElementById("btnSubjectLSD");
  var btnSubjectTTHCM = document.getElementById("btnSubjectTTHCM");
  var btnSubjectPLDC = document.getElementById("btnSubjectPLDC");
  var dashModal = document.getElementById("dashModal");
  var dashBody = document.getElementById("dashBody");

  /* ---------- Audio / Web Audio helpers ---------- */
  var _audioCtx = null;
  function _getCtx() {
    if (!_audioCtx) {
      var Cls = window.AudioContext || window.webkitAudioContext;
      if (Cls) _audioCtx = new Cls();
    }
    return _audioCtx;
  }
  function _tone(ctx, freq, start, dur, gainVal, type, detune) {
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      if (detune) osc.detune.value = detune;
      gain.gain.setValueAtTime(gainVal || 0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 4200;
      filter.Q.value = 0.7;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
      if (detune) {
        var osc2 = ctx.createOscillator();
        var gain2 = ctx.createGain();
        osc2.type = type || "sine";
        osc2.frequency.value = freq;
        osc2.detune.value = -detune;
        gain2.gain.setValueAtTime((gainVal||0.15)*0.85, start);
        gain2.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc2.connect(filter);
        filter.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(start);
        osc2.stop(start + dur);
      }
    } catch (e) {}
  }
  function _hit(ctx, freq, start, dur, gainVal){
    try{
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq*0.5, start+dur*0.6);
      gain.gain.setValueAtTime(gainVal||0.4, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start+dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(start); osc.stop(start+dur);
      var osc2 = ctx.createOscillator();
      var gain2 = ctx.createGain();
      osc2.type="sine";
      osc2.frequency.value=freq*0.5;
      gain2.gain.setValueAtTime((gainVal||0.4)*0.6, start);
      gain2.gain.exponentialRampToValueAtTime(0.0001, start+dur*1.2);
      osc2.connect(gain2); gain2.connect(ctx.destination);
      osc2.start(start); osc2.stop(start+dur*1.2);
    }catch(e){}
  }
  function playCorrect() {
    var ctx = _getCtx(); if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    var t = ctx.currentTime;
    _tone(ctx, 587.33, t, 0.1, 0.15);
    _tone(ctx, 880, t + 0.08, 0.18, 0.18);
  }
  function playWrong() {
    var ctx = _getCtx(); if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    var t = ctx.currentTime;
    _tone(ctx, 220, t, 0.15, 0.2);
    _tone(ctx, 164.81, t + 0.1, 0.25, 0.22);
  }
  function playCombo(streak) {
    var ctx = _getCtx(); if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    var t = ctx.currentTime;
    var step = Math.min(streak - 1, 14);
    _tone(ctx, 523.25 * Math.pow(2, step / 12), t, 0.12, 0.13);
  }
  function playRankUp(tier) {
    var ctx = _getCtx(); if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();
    var t = ctx.currentTime;
    var rank = Math.min(Math.max(tier||1,1),10);
    var base = 392 * Math.pow(2, (rank-1)/12 * 0.55);
    var isHigh = rank >= 7;
    var isMax = rank >= 9;
    _hit(ctx, 90 + rank*6, t, 0.55, 0.45);
    _hit(ctx, 180 + rank*8, t+0.08, 0.35, 0.25);
    var semis = isMax ? [0,4,7,12,16,19,24] : isHigh ? [0,4,7,12,16,19] : [0,4,7,12,16];
    semis.forEach(function(semi,i){
      var f = base * Math.pow(2, semi/12);
      var gain = 0.18 + (i*0.015);
      var dur = 0.28 + (i*0.04);
      var tt = t + 0.18 + i*0.095;
      _tone(ctx, f, tt, dur, gain, "triangle", 7);
      _tone(ctx, f*2, tt+0.02, dur*0.7, gain*0.32, "sine", 0);
      if(i>=3) _tone(ctx, f/2, tt, dur*0.9, gain*0.18, "sine", 0);
    });
    var finalT = t + 0.18 + semis.length*0.095 + 0.05;
    var chord = [0,4,7,12,16,24];
    chord.forEach(function(semi){
      var f = base * 2 * Math.pow(2, semi/12);
      _tone(ctx, f, finalT, 1.1, 0.14, "triangle", 5);
      _tone(ctx, f, finalT, 1.4, 0.08, "sine", 0);
    });
    for(var s=0;s<6;s++){
      var sf = base * 4 * Math.pow(2, (Math.random()*12)/12);
      _tone(ctx, sf, finalT+0.05+s*0.06, 0.18, 0.09, "sine", 0);
    }
    if(isMax){
      _hit(ctx, 55, finalT, 0.9, 0.55);
      _tone(ctx, base*0.5, finalT, 1.2, 0.22, "sine", 0);
    }
  }

  var WRONG_TAUNTS = [
    "{name} ơi là {name}, sai be bét rồi! Mở sách ra học lại đi!",
    "Trời ơi {name}, câu dễ thế mà cũng tạch à? Ngáo à?",
    "{name} ngáo ngơ à, đáp án lù lù kia mà chọn trượt!",
    "Học hành kiểu gì vậy {name}? Sai tè le luôn!",
    "Ủa {name}, não lag à? Câu dễ ợt mà cũng sai được!",
    "{name} tỉnh lại đi, sai nữa là đội sổ đấy!",
    "Ôi {name} của tôi, sai cú này đau tim quá!",
    "{name} à, chọn bừa đúng không? Sai không trượt phát nào!",
    "Chán {name} ghê, câu cho điểm mà cũng để mất!",
    "Sai nữa là rớt môn đấy {name} ơi, học lại đi!",
    "{name} mắt để đâu vậy? Đáp án sờ sờ kia kìa!",
    "Thua luôn {name} ạ, sai mà tự tin thế!",
    "Ngáo đá à {name}? Câu này mà cũng sai được sao?",
    "{name} làm ơn học lại đi, sai hoài nhục lắm!",
    "Toang rồi {name} ơi, sai câu này là mất gốc luôn đấy!"
  ];
  function showWrongTaunt() {
    try {
      var name = (playerName || "").trim() || "bạn";
      var raw = WRONG_TAUNTS[Math.floor(Math.random()*WRONG_TAUNTS.length)];
      var msg = raw.replace(/\{name\}/g, name);
      showToast(msg);
      if ("speechSynthesis" in window) {
        try { window.speechSynthesis.cancel(); } catch(e){}
        var u = new SpeechSynthesisUtterance(msg);
        u.lang = "vi-VN"; u.rate = 1.05; u.pitch = 1.0; u.volume = 0.9;
        window.speechSynthesis.speak(u);
      }
    } catch(e){}
  }

  function esc(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    var t = document.getElementById("toastMsg");
    if (!t) {
      t = document.createElement("div");
      t.id = "toastMsg";
      t.className = "toast-msg";
      document.body.appendChild(t);
    }
    t.innerHTML = "📋 " + esc(msg);
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
    setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  function closeSidebarMobile() {
    var s = document.getElementById("sidebar");
    if (s) s.classList.remove("open");
  }

  /* ---------- Rank Calculation ---------- */
  function countsForRank(r) {
    return !!(r && (r.status === "correct" || r.everCorrect));
  }

  function computeRankLSD() {
    var correct = 0, total = 0;
    chapData().chapters.forEach(function (ch) {
      (ch.questions || []).forEach(function (q) {
        total++;
        if (countsForRank(chapResults()[q.id])) correct++;
      });
    });
    var currentRank = LSD_RANKS[0];
    var nextRank = null;
    for (var i = 0; i < LSD_RANKS.length; i++) {
      if (correct >= LSD_RANKS[i].min) {
        currentRank = LSD_RANKS[i];
        nextRank = LSD_RANKS[i + 1] || null;
      }
    }
    return { correct: correct, total: total, current: currentRank, next: nextRank };
  }

  function computeRankPLDC() {
    var correct = 0, total = 0;
    (PLDC_DATA.trac_nghiem || []).forEach(function (ch) {
      (ch.questions || []).forEach(function (q) {
        total++;
        if (countsForRank(pldcResults[q.id])) correct++;
      });
    });
    (PLDC_DATA.dung_sai || []).forEach(function (q) {
      total++;
      if (countsForRank(pldcResults[q.id])) correct++;
    });
    var currentRank = PLDC_RANKS[0];
    var nextRank = null;
    for (var i = 0; i < PLDC_RANKS.length; i++) {
      if (correct >= PLDC_RANKS[i].min) {
        currentRank = PLDC_RANKS[i];
        nextRank = PLDC_RANKS[i + 1] || null;
      }
    }
    return { correct: correct, total: total, current: currentRank, next: nextRank };
  }

  function updateRank() {
    var rInfo = currentSubject === "pldc" ? computeRankPLDC() : computeRankLSD();
    var lastKey = currentSubject === "lsd" ? lastLsdRankKey : (currentSubject === "tthcm" ? lastTthcmRankKey : lastPldcRankKey);

    if (lastKey && lastKey !== rInfo.current.key) {
      showRankUpAnim(rInfo.current, rInfo.correct);
      playRankUp(parseInt(rInfo.current.key, 10));
    }
    if (currentSubject === "lsd") lastLsdRankKey = rInfo.current.key;
    else if (currentSubject === "tthcm") lastTthcmRankKey = rInfo.current.key;
    else lastPldcRankKey = rInfo.current.key;
    lastShownRank = rInfo.current;
    lastShownScore = rInfo.correct;

    var el = document.getElementById("rankBig");
    if (!el) return;
    var pct = 100;
    var nextText = "Tối đa";
    if (rInfo.next) {
      var span = rInfo.next.min - rInfo.current.min;
      var prog = rInfo.correct - rInfo.current.min;
      pct = Math.min(100, Math.max(0, Math.round((prog / span) * 100)));
      nextText = rInfo.correct + "/" + rInfo.next.min + " để lên " + rInfo.next.name;
    }

    el.innerHTML =
      "<img src='ranks/" + rInfo.current.key + ".png' alt='" + esc(rInfo.current.name) + "' class='rb-emblem'>" +
      "<div class='rb-info'>" +
      "<div class='rb-name'>" + esc(rInfo.current.name) + "</div>" +
      "<div class='rb-sub'>" + rInfo.correct + "/" + rInfo.total + " câu đúng (" + nextText + ")</div>" +
      "<div class='rb-track'><span class='rb-fill' style='width:" + pct + "%'></span></div>" +
      "</div>";

    uploadScore();
  }

  function showRankUpAnim(rank, score) {
    var fx = document.getElementById("rankUpFx");
    if (!fx) return;
    var sc = typeof score === "number" ? score : lastShownScore;
    fx.innerHTML = "<div class='ru-card'><img src='ranks/" + rank.key + ".png' alt='" + esc(rank.name) + "'>" +
      "<div class='ru-title'>THĂNG HẠNG!</div><div class='ru-name'>" + esc(rank.name) + "</div>" +
      "<div class='ru-score'>" + sc + " điểm</div></div>";
    fx.classList.remove("show"); void fx.offsetWidth; fx.classList.add("show");
    setTimeout(function () { fx.classList.remove("show"); }, 5000);
  }

  function uploadScore() {
    if (!playerName) return;
    var rInfo = currentSubject === "pldc" ? computeRankPLDC() : computeRankLSD();
    var lastUp = currentSubject === "lsd" ? lastUploadedLsd : (currentSubject === "tthcm" ? lastUploadedTthcm : lastUploadedPldc);
    if (rInfo.correct === lastUp) return;
    if (currentSubject === "lsd") lastUploadedLsd = rInfo.correct;
    else if (currentSubject === "tthcm") lastUploadedTthcm = rInfo.correct;
    else lastUploadedPldc = rInfo.correct;

    try {
      fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: playerName, score: rInfo.correct, subject: currentSubject })
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- Switch Subject ---------- */
  function setSubject(subj) {
    currentSubject = subj;
    localStorage.setItem(SUBJ_KEY, subj);

    if (subj === "lsd") {
      btnSubjectLSD.classList.add("active");
      btnSubjectPLDC.classList.remove("active");
      if (btnSubjectTTHCM) btnSubjectTTHCM.classList.remove("active");
      brandMark.textContent = "ĐCSVN";
      brandTitle.textContent = "Lịch sử Đảng";
      brandSub.textContent = "Trắc nghiệm & Tự luận";
      renderLsdModeTabs();
    } else if (subj === "tthcm") {
      if (btnSubjectTTHCM) btnSubjectTTHCM.classList.add("active");
      btnSubjectLSD.classList.remove("active");
      btnSubjectPLDC.classList.remove("active");
      brandMark.textContent = "TTHCM";
      brandTitle.textContent = "Tư tưởng Hồ Chí Minh";
      brandSub.textContent = "Trắc nghiệm & Tự luận (9 bài)";
      renderTthcmModeTabs();
    } else {
      btnSubjectPLDC.classList.add("active");
      btnSubjectLSD.classList.remove("active");
      if (btnSubjectTTHCM) btnSubjectTTHCM.classList.remove("active");
      brandMark.textContent = "PLDC";
      brandTitle.textContent = "Pháp luật đại cương";
      brandSub.textContent = "Trắc nghiệm & Tình huống";
      renderPldcModeTabs();
    }

    currentView = null;
    showWelcome();
    renderTree();
    updateRank();
    updateQnavVisibility();
  }

  /* ---------- Sidebar Mode Tabs ---------- */
  function renderLsdModeTabs() {
    sidebarModeTabs.innerHTML =
      "<button id='tabTracNghiem' class='mode-tab " + (lsdMode === "trac_nghiem" ? "active" : "") + "'>🎯 Trắc nghiệm</button>" +
      "<button id='tabTuLuan' class='mode-tab " + (lsdMode === "tu_luan" ? "active" : "") + "'>📝 Tự luận (8 câu)</button>";

    document.getElementById("tabTracNghiem").onclick = function () {
      lsdMode = "trac_nghiem";
      renderLsdModeTabs();
      renderTree();
      selectLsdBai(0);
      closeSidebarMobile();
    };
    document.getElementById("tabTuLuan").onclick = function () {
      lsdMode = "tu_luan";
      renderLsdModeTabs();
      renderTree();
      selectLsdEssay();
      closeSidebarMobile();
    };
  }

  function renderTthcmModeTabs() {
    sidebarModeTabs.innerHTML =
      "<button id='tabTthcmTN' class='mode-tab " + (tthcmMode === "trac_nghiem" ? "active" : "") + "'>🎯 Trắc nghiệm</button>" +
      "<button id='tabTthcmTL' class='mode-tab " + (tthcmMode === "tu_luan" ? "active" : "") + "'>📝 Tự luận (9 bài)</button>";

    document.getElementById("tabTthcmTN").onclick = function () {
      tthcmMode = "trac_nghiem";
      renderTthcmModeTabs();
      renderTree();
      selectLsdBai(0);
      closeSidebarMobile();
    };
    document.getElementById("tabTthcmTL").onclick = function () {
      tthcmMode = "tu_luan";
      renderTthcmModeTabs();
      renderTree();
      selectLsdEssay();
      closeSidebarMobile();
    };
  }

  function renderPldcModeTabs() {
    sidebarModeTabs.innerHTML =
      "<button id='tabPldcTN' class='mode-tab " + (pldcMode === "trac_nghiem" ? "active" : "") + "'>🎯 Trắc nghiệm ABCD</button>" +
      "<button id='tabPldcDS' class='mode-tab " + (pldcMode === "dung_sai" ? "active" : "") + "'>⚖️ Nhận định Đúng/Sai</button>" +
      "<button id='tabPldcQPPL' class='mode-tab " + (pldcMode === "qppl" ? "active" : "") + "'>📜 Cấu trúc 16 Điều luật</button>" +
      "<button id='tabPldcTH' class='mode-tab " + (pldcMode === "tinh_huong" ? "active" : "") + "'>⚡ 16 Tình huống VPPL & QHPL</button>" +
      "<button id='tabPldcTK' class='mode-tab " + (pldcMode === "thua_ke" ? "active" : "") + "'>💼 7 Bài tập Chia thừa kế</button>";

    document.getElementById("tabPldcTN").onclick = function () {
      pldcMode = "trac_nghiem";
      renderPldcModeTabs();
      renderTree();
      selectPldcTN(0);
      closeSidebarMobile();
    };
    document.getElementById("tabPldcDS").onclick = function () {
      pldcMode = "dung_sai";
      renderPldcModeTabs();
      renderTree();
      selectPldcDS();
      closeSidebarMobile();
    };
    document.getElementById("tabPldcQPPL").onclick = function () {
      pldcMode = "qppl";
      renderPldcModeTabs();
      renderTree();
      selectPldcQPPL();
      closeSidebarMobile();
    };
    document.getElementById("tabPldcTH").onclick = function () {
      pldcMode = "tinh_huong";
      renderPldcModeTabs();
      renderTree();
      selectPldcTH();
      closeSidebarMobile();
    };
    document.getElementById("tabPldcTK").onclick = function () {
      pldcMode = "thua_ke";
      renderPldcModeTabs();
      renderTree();
      selectPldcTK();
      closeSidebarMobile();
    };
  }

  /* ---------- Render Tree Sidebar ---------- */
  function renderTree() {
    tree.innerHTML = "";
    if (currentSubject === "lsd" || currentSubject === "tthcm") {
      if ((currentSubject === "lsd" && lsdMode === "tu_luan") || (currentSubject === "tthcm" && tthcmMode === "tu_luan")) {
        var eData = activeEssayData();
        var eLearned = activeEssayLearned();
        var eQs = eData.questions || [];
        var b = document.createElement("button");
        b.className = "lesson-btn active";
        var count = 0;
        eQs.forEach(function (q) { if (eLearned[q.id]) count++; });
        var label = currentSubject === "tthcm" ? "📝 9 Bài Tự luận KTHP" : "📝 8 Câu hỏi Tự luận";
        var sub = currentSubject === "tthcm" ? "Đề cương ôn tập KTHP" : "Trọng tâm Kỳ II";
        b.innerHTML = "<span class='lt'>" + label + "</span><span class='ls'>" + sub + "</span>" +
          "<span class='lp'><span class='a'>" + count + "</span>/<span>" + eQs.length + " đã thuộc</span></span>";
        b.onclick = selectLsdEssay;
        tree.appendChild(b);
        return;
      }
      chapData().chapters.forEach(function (ch, ci) {
        var total = 0, done = 0, correct = 0;
        ch.questions.forEach(function (q) {
          total++;
          var r = chapResults()[q.id];
          if (r) { done++; if (countsForRank(r)) correct++; }
        });
        var b = document.createElement("button");
        b.className = "lesson-btn" + (currentView && currentView.type === "lsd_bai" && currentView.ci === ci ? " active" : "");
        b.innerHTML = "<span class='lt'>" + esc(ch.title) + "</span>" +
          (ch.subtitle ? "<span class='ls'>" + esc(ch.subtitle) + "</span>" : "") +
          "<span class='lp'><span class='a'>" + correct + "</span>/<span class='w'>" +
          (total - correct) + "</span> (" + done + "/" + total + ")</span>";
        b.onclick = function () { selectLsdBai(ci); closeSidebarMobile(); };
        tree.appendChild(b);
      });
    } else {
      /* PLDC Tree */
      if (pldcMode === "trac_nghiem") {
        (PLDC_DATA.trac_nghiem || []).forEach(function (ch, ci) {
          var total = 0, done = 0, correct = 0;
          ch.questions.forEach(function (q) {
            total++;
            var r = pldcResults[q.id];
            if (r) { done++; if (countsForRank(r)) correct++; }
          });
          var b = document.createElement("button");
          b.className = "lesson-btn" + (currentView && currentView.type === "pldc_tn" && currentView.ci === ci ? " active" : "");
          b.innerHTML = "<span class='lt'>" + esc(ch.title) + "</span>" +
            (ch.subtitle ? "<span class='ls'>" + esc(ch.subtitle) + "</span>" : "") +
            "<span class='lp'><span class='a'>" + correct + "</span>/<span class='w'>" +
            (total - correct) + "</span> (" + done + "/" + total + ")</span>";
          b.onclick = function () { selectPldcTN(ci); closeSidebarMobile(); };
          tree.appendChild(b);
        });
      } else if (pldcMode === "dung_sai") {
        var totalDS = (PLDC_DATA.dung_sai || []).length;
        var doneDS = 0, correctDS = 0;
        (PLDC_DATA.dung_sai || []).forEach(function (q) {
          var r = pldcResults[q.id];
          if (r) { doneDS++; if (countsForRank(r)) correctDS++; }
        });
        var bDS = document.createElement("button");
        bDS.className = "lesson-btn active";
        bDS.innerHTML = "<span class='lt'>⚖️ Nhận định Đúng / Sai</span><span class='ls'>Tổng hợp toàn bộ chương</span>" +
          "<span class='lp'><span class='a'>" + correctDS + "</span>/<span class='w'>" + (totalDS - correctDS) + "</span> (" + doneDS + "/" + totalDS + ")</span>";
        bDS.onclick = selectPldcDS;
        tree.appendChild(bDS);
      } else if (pldcMode === "qppl") {
        var bQP = document.createElement("button");
        bQP.className = "lesson-btn active";
        bQP.innerHTML = "<span class='lt'>📜 16 Điều luật Cấu trúc QPPL</span><span class='ls'>Giả định - Quy định - Chế tài - Hình thức thực hiện</span>";
        bQP.onclick = selectPldcQPPL;
        tree.appendChild(bQP);
      } else if (pldcMode === "tinh_huong") {
        var bTH = document.createElement("button");
        bTH.className = "lesson-btn active";
        bTH.innerHTML = "<span class='lt'>⚡ 16 Tình huống VPPL & QHPL</span><span class='ls'>Phân tích 4 yếu tố cấu thành & Cấu trúc QHPL</span>";
        bTH.onclick = selectPldcTH;
        tree.appendChild(bTH);
      } else if (pldcMode === "thua_ke") {
        var bTK = document.createElement("button");
        bTK.className = "lesson-btn active";
        bTK.innerHTML = "<span class='lt'>💼 Chia thừa kế & Tình huống</span><span class='ls'>Phương pháp giải & Đề thi mẫu</span>";
        bTK.onclick = selectPldcTK;
        tree.appendChild(bTK);
      }
    }
  }

  /* ---------- Welcome Screen ---------- */
  function showWelcome() {
    welcome.style.display = "block";
    content.innerHTML = "";
    content.appendChild(welcome);

    if (currentSubject === "lsd") {
      welcome.innerHTML =
        '<div class="welcome-essay-banner" id="btnWelcomeEssay">' +
          '<div class="web-content">' +
            '<span class="web-tag">🔥 Đề cương tự luận mới nhất</span>' +
            '<h2>📝 8 Câu hỏi Tự luận Lịch sử Đảng (Kỳ II)</h2>' +
            '<p>Tổng hợp cô đọng, gạch đầu dòng siêu ngắn, dễ thuộc, kèm mẹo làm câu Đúng/Sai và phần liên hệ sinh viên.</p>' +
          '</div>' +
          '<button class="ghost-btn web-btn">Vào ôn Tự luận ngay →</button>' +
        '</div>' +
        '<h1>Ôn tập Lịch sử Đảng Cộng sản Việt Nam</h1>' +
        '<p>Hơn 300 câu trắc nghiệm ABCD chia theo chương &amp; bài. Chọn đáp án để nhận phản hồi: ' +
        '<span class="tag ok">xanh</span> kèm giải thích khi đúng, <span class="tag bad">đỏ</span> kèm gợi ý khi sai.</p>' +
        '<ul class="welcome-tips">' +
          '<li>📝 <b>Mục Tự luận riêng biệt:</b> Ôn nhanh 8 câu tự luận trọng tâm kèm phân tích và mẹo Đúng/Sai.</li>' +
          '<li>🟩 Chọn đúng → tô xanh &amp; giải thích lý do.</li>' +
          '<li>🟥 Chọn sai → tô đỏ &amp; hiện gợi ý + đáp án đúng.</li>' +
          '<li>📊 Mở <b>Thống kê</b> để xem kết quả, tỉ lệ đúng theo chương.</li>' +
          '<li>💾 Tiến độ lưu tự động trên trình duyệt này.</li>' +
        '</ul>';

      var bWe = document.getElementById("btnWelcomeEssay");
      if (bWe) bWe.onclick = selectLsdEssay;
    } else if (currentSubject === "pldc") {
      welcome.innerHTML =
        '<div class="welcome-essay-banner" id="btnWelcomePLDC">' +
          '<div class="web-content">' +
            '<span class="web-tag">⚖️ Môn học Pháp luật đại cương</span>' +
            '<h2>💼 Tổng hợp Đề cương &amp; 4 Dạng bài Ôn tập Chuẩn (HAUI)</h2>' +
            '<p>Hệ thống đầy đủ Trắc nghiệm ABCD, nhận định Đúng/Sai có giải thích, phân tích Cấu trúc QPPL và Hướng dẫn giải chi tiết Bài tập Chia thừa kế (Điều 644, 651, 652 BLDS 2015).</p>' +
          '</div>' +
          '<button class="ghost-btn web-btn">Vào ôn Trắc nghiệm ngay →</button>' +
        '</div>' +
        '<h1>Ôn tập Pháp luật đại cương</h1>' +
        '<p>Cấu trúc ôn tập 4 dạng bài bám sát đề thi kết thúc học phần:</p>' +
        '<ul class="welcome-tips">' +
          '<li>🎯 <b>Trắc nghiệm 4 lựa chọn (ABCD):</b> Đầy đủ các chương kèm giải thích điều luật cụ thể.</li>' +
          '<li>⚖️ <b>Nhận định Đúng / Sai:</b> Luyện nhận định nhanh kèm căn cứ pháp lý và phân tích điểm mấu chốt.</li>' +
          '<li>📜 <b>Cấu trúc QPPL &amp; Vi phạm PL:</b> Hướng dẫn bóc tách Giả định - Quy định - Chế tài và 4 yếu tố cấu thành.</li>' +
          '<li>💼 <b>Chia thừa kế &amp; Tình huống:</b> Hướng dẫn phương pháp giải từng bước kèm sơ đồ gia phả trực quan.</li>' +
          '<li>⚠️ <b>Tag [Nghi vấn kết quả]:</b> Tự động cảnh báo và đối chiếu các câu có đáp án tài liệu cũ mâu thuẫn hoặc căn cứ luật đã sửa đổi.</li>' +
        '</ul>';

      var bWp = document.getElementById("btnWelcomePLDC");
      if (bWp) bWp.onclick = function () { selectPldcTN(0); };
    } else {
      var totalTthcm = 0;
      (TTHCM_DATA.chapters || []).forEach(function (ch) { totalTthcm += (ch.questions || []).length; });
      welcome.innerHTML =
        '<div class="welcome-essay-banner" id="btnWelcomeTTHCM">' +
          '<div class="web-content">' +
            '<span class="web-tag">🔥 Đề cương ôn tập KTHP mới cập nhật</span>' +
            '<h2>📝 Tự luận 9 Bài (Thi KTHP) &amp; ' + totalTthcm + ' Câu Trắc nghiệm</h2>' +
            '<p>Đầy đủ 10 Bài HAUI + Đề Tổng hợp 1–3 + Đề cương Tổng hợp Studocu (426 câu) và phần Tự luận giải chi tiết 9 bài kèm bẫy Đúng/Sai.</p>' +
          '</div>' +
          '<button class="ghost-btn web-btn">Vào ôn Tự luận ngay →</button>' +
        '</div>' +
        '<h1>Ôn tập Tư tưởng Hồ Chí Minh</h1>' +
        '<p>Trắc nghiệm ABCD gồm 10 Bài HAUI, Đề Tổng hợp và Đề cương Studocu, cùng phần Tự luận 9 bài thi KTHP. Chọn đáp án để nhận phản hồi: ' +
        '<span class="tag ok">xanh</span> kèm giải thích khi đúng, <span class="tag bad">đỏ</span> kèm gợi ý khi sai.</p>' +
        '<ul class="welcome-tips">' +
          '<li>📕 <b>Trắc nghiệm (' + totalTthcm + ' câu):</b> Bài 1–10 HAUI, Đề Tổng hợp 1–3 và Đề cương Tổng hợp Studocu (426 câu).</li>' +
          '<li>📝 <b>Tự luận (9 bài KTHP):</b> Giải chi tiết từng bài, gạch đầu dòng trọng tâm, mẹo Đúng/Sai (ý a Bài 1–5, ý b Bài 6–9) &amp; liên hệ sinh viên.</li>' +
          '<li>🟩 Chọn đúng → tô xanh &amp; giải thích lý do.</li>' +
          '<li>🟥 Chọn sai → tô đỏ &amp; hiện gợi ý + đáp án đúng.</li>' +
          '<li>📊 Mở <b>Thống kê</b> để xem kết quả, tỉ lệ đúng theo bài.</li>' +
        '</ul>';

      var bWt = document.getElementById("btnWelcomeTTHCM");
      if (bWt) bWt.onclick = function () {
        tthcmMode = "tu_luan";
        renderTthcmModeTabs();
        selectLsdEssay();
      };
    }
  }

  function updateQnavVisibility() {
    if (!qnav) return;
    if (currentView) qnav.classList.remove("hidden");
    else qnav.classList.add("hidden");
  }

  /* ========================================================
     LSD RENDERING (Trắc nghiệm & Tự luận)
     ======================================================== */
  function selectLsdBai(ci) {
    currentView = { type: "lsd_bai", ci: ci };
    welcome.style.display = "none";
    renderTree();
    renderLsdBai(ci);
    renderLsdQnav(ci);
    updateLsdProgress(ci);
    updateQnavVisibility();
  }

  function selectLsdEssay() {
    currentView = { type: "lsd_essay" };
    welcome.style.display = "none";
    renderTree();
    renderLsdEssay();
    renderLsdEssayQnav();
    updateLsdEssayProgress();
    updateQnavVisibility();
  }

  function renderLsdBai(ci) {
    content.innerHTML = "";
    var ch = chapData().chapters[ci];
    if (!ch) return;

    var h = document.createElement("div");
    h.className = "lesson-heading";
    h.textContent = ch.title + (ch.subtitle ? " — " + ch.subtitle : "");
    content.appendChild(h);
    var toolbarLsd = document.createElement("div");
    toolbarLsd.style.cssText = "display:flex;gap:8px;margin:0 0 14px;flex-wrap:wrap";
    var clearBtnLsd = document.createElement("button");
    clearBtnLsd.className = "ghost-btn danger";
    clearBtnLsd.style.cssText = "font-size:12px;padding:6px 10px";
    clearBtnLsd.textContent = "🗑 Xóa đáp án bài này";
    clearBtnLsd.onclick = function(){ clearLsdChapter(ci); };
    toolbarLsd.appendChild(clearBtnLsd);
    content.appendChild(toolbarLsd);

    ch.questions.forEach(function (q, qi) {
      var card = createQuestionCard(q, qi, chapSubj(), function (optKey) {
        handleAnswer(q, optKey, chapSubj(), function () {
          updateLsdProgress(ci);
          refreshLsdQnav(ci);
        });
      });
      content.appendChild(card);
    });
  }

  function renderLsdQnav(ci) {
    var ch = chapData().chapters[ci];
    if (!ch) return;
    qnavGrid.innerHTML = "";
    qnavCells = [];
    qTitle("Câu hỏi " + ch.title);

    ch.questions.forEach(function (q, qi) {
      var cell = document.createElement("div");
      var r = chapResults()[q.id];
      cell.className = "qnav-cell" + (r ? (r.status === "correct" ? " done" : " miss") : "");
      cell.textContent = qi + 1;
      cell.onclick = function () {
        var cards = content.querySelectorAll(".q-card");
        if (cards[qi]) cards[qi].scrollIntoView({ behavior: "smooth", block: "center" });
      };
      qnavGrid.appendChild(cell);
      qnavCells.push(cell);
    });
  }

  function refreshLsdQnav(ci) {
    var ch = chapData().chapters[ci];
    if (!ch) return;
    ch.questions.forEach(function (q, qi) {
      var cell = qnavCells[qi];
      if (!cell) return;
      var r = chapResults()[q.id];
      cell.className = "qnav-cell" + (r ? (r.status === "correct" ? " done" : " miss") : "");
    });
  }

  function updateLsdProgress(ci) {
    var ch = chapData().chapters[ci];
    if (!ch) return;
    var total = ch.questions.length, correct = 0, done = 0;
    ch.questions.forEach(function (q) {
      var r = chapResults()[q.id];
      if (r) { done++; if (r.status === "correct") correct++; }
    });
    if (lessonProgress) {
      lessonProgress.innerHTML =
        "<div class='qp-row'>" +
        "<span class='qp-item ok'>Đúng: <b>" + correct + "</b></span>" +
        "<span class='qp-item bad'>Sai: <b>" + (done - correct) + "</b></span>" +
        "<span class='qp-item'>Còn lại: <b>" + (total - done) + "</b></span>" +
        "</div>";
    }
  }

  function renderLsdEssay() {
    content.innerHTML = "";
    var eData = activeEssayData();
    var eLearned = activeEssayLearned();
    var eKey = activeEssayKey();
    var qs = eData.questions || [];
    var container = document.createElement("div");
    container.className = "essay-container";

    var info = eData.examInfo || {};
    var isTthcm = currentSubject === "tthcm";
    var heroBadge = isTthcm ? "ĐỀ CƯƠNG ÔN TẬP KTHP" : "ĐỀ CƯƠNG TRỌNG TÂM";
    var heroSem = info.semester || "KỲ II NĂM HỌC 2025 - 2026";
    var heroTitle = isTthcm
      ? "📝 9 Bài Tự luận Tư tưởng Hồ Chí Minh (KTHP)"
      : "📝 8 Câu hỏi Tự luận Lịch sử Đảng";
    var heroSub = isTthcm
      ? "Giải chi tiết đầy đủ 9 bài ôn tập KTHP (HAUI), tích hợp mẹo Đúng/Sai (ý a Bài 1–5, ý b Bài 6–9) và liên hệ thực tiễn sinh viên."
      : "Đề cương rút gọn, gạch đầu dòng then chốt, tích hợp phân tích Đúng/Sai và liên hệ thực tế sinh viên.";

    var structHtml = "";
    if (isTthcm && Array.isArray(info.structure) && info.structure.length) {
      structHtml = "<div style='margin-top:12px;padding:12px 14px;border-radius:10px;background:rgba(255,255,255,0.7);border:1px solid var(--line);font-size:14px;line-height:1.6'>" +
        info.structure.map(function (st) {
          return "<div style='margin-bottom:4px'><b>" + esc(st.part) + ":</b> " + esc(st.desc).replace(/\n/g, "<br>") + "</div>";
        }).join("") +
        "</div>";
    }

    var hero = document.createElement("div");
    hero.className = "essay-hero";
    hero.innerHTML =
      '<div class="essay-hero-head"><span class="essay-hero-badge">' + esc(heroBadge) + '</span>' +
      '<span style="font-size:12px;color:var(--gold);font-weight:700">' + esc(heroSem) + '</span></div>' +
      '<h1 class="essay-hero-title">' + heroTitle + '</h1>' +
      '<p class="essay-hero-sub">' + heroSub + '</p>' + structHtml;
    container.appendChild(hero);

    qs.forEach(function (q) {
      var isL = !!eLearned[q.id];
      var card = document.createElement("div");
      card.id = "essayCard_" + q.id;
      card.className = "essay-card" + (isL ? " learned" : "");

      var badgeText = q.number || ("Câu " + q.id);
      var head = document.createElement("div");
      head.className = "essay-card-header";
      head.innerHTML =
        "<div class='ec-no'>" + esc(badgeText) + "</div>" +
        "<div class='ec-title-wrap'>" +
        "<div class='ec-title'>" + esc(q.title) + "</div>" +
        "<div class='ec-tags'>" + (q.tags || []).map(function (t) { return "<span class='ec-tag'>" + esc(t) + "</span>"; }).join("") + "</div>" +
        "</div>" +
        "<div class='ec-actions'>" +
        "<button class='btn-learn-check" + (isL ? " is-learned" : "") + "'>" + (isL ? "✓ Đã thuộc" : "Đánh dấu đã thuộc") + "</button>" +
        "<span class='ec-chev'>▼</span>" +
        "</div>";

      var body = document.createElement("div");
      body.className = "essay-card-body";

      var shortItems = q.shortPoints || q.shortSummary || [];
      var shortBox = "<div class='essay-short-box'><div class='esb-title'>⚡ Tóm tắt siêu ngắn:</div><ul class='esb-list'>" +
        shortItems.map(function (p) { return "<li>" + p + "</li>"; }).join("") + "</ul></div>";

      var secHtml = "<div class='essay-sections-wrap'>" +
        (q.sections || []).map(function (s) {
          var cls = "essay-sec";
          if (s.heading && s.heading.indexOf("Đúng/Sai") !== -1) cls += " sec-tips";
          if (s.heading && s.heading.indexOf("Liên hệ") !== -1) cls += " sec-lienhe";
          return "<div class='" + cls + "'><div class='essay-sec-head'>" + esc(s.heading) + "</div>" +
            "<div class='essay-sec-items'>" + (s.items || []).map(function (it) { return "<div>" + it + "</div>"; }).join("") + "</div></div>";
        }).join("") + "</div>";

      body.innerHTML = shortBox + secHtml;

      head.onclick = function (e) {
        if (e.target.closest(".btn-learn-check")) {
          eLearned[q.id] = !eLearned[q.id];
          saveResults(eKey, eLearned);
          card.classList.toggle("learned", !!eLearned[q.id]);
          var btn = head.querySelector(".btn-learn-check");
          btn.classList.toggle("is-learned", !!eLearned[q.id]);
          btn.textContent = eLearned[q.id] ? "✓ Đã thuộc" : "Đánh dấu đã thuộc";
          updateLsdEssayProgress();
          refreshLsdEssayQnav();
          return;
        }
        card.classList.toggle("open");
      };

      card.appendChild(head);
      card.appendChild(body);
      container.appendChild(card);
    });

    content.appendChild(container);
  }

  function renderLsdEssayQnav() {
    var qs = activeEssayData().questions || [];
    var eLearned = activeEssayLearned();
    var isTthcm = currentSubject === "tthcm";
    qnavGrid.innerHTML = "";
    qnavCells = [];
    qTitle(isTthcm ? "Tự luận 9 bài" : "Tự luận 8 câu");
    qs.forEach(function (q) {
      var cell = document.createElement("div");
      cell.className = "qnav-cell" + (eLearned[q.id] ? " done" : "");
      cell.textContent = (isTthcm ? "B" : "C") + q.id;
      cell.onclick = function () {
        var card = document.getElementById("essayCard_" + q.id);
        if (card) {
          card.classList.add("open");
          card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      };
      qnavGrid.appendChild(cell);
      qnavCells.push(cell);
    });
  }

  function refreshLsdEssayQnav() {
    var qs = activeEssayData().questions || [];
    var eLearned = activeEssayLearned();
    qs.forEach(function (q, qi) {
      var cell = qnavCells[qi];
      if (!cell) return;
      cell.className = "qnav-cell" + (eLearned[q.id] ? " done" : "");
    });
  }

  function updateLsdEssayProgress() {
    var qs = activeEssayData().questions || [];
    var eLearned = activeEssayLearned();
    var total = qs.length, count = 0;
    qs.forEach(function (q) { if (eLearned[q.id]) count++; });
    if (lessonProgress) {
      lessonProgress.innerHTML =
        "<div class='qp-row'>" +
        "<span class='qp-item ok'>Đã thuộc: <b>" + count + "/" + total + "</b></span>" +
        "<span class='qp-item'>Chưa thuộc: <b>" + (total - count) + "</b></span>" +
        "</div>";
    }
  }

  /* ========================================================
     PLDC RENDERING (4 Dạng bài)
     ======================================================== */
  function selectPldcTN(ci) {
    currentView = { type: "pldc_tn", ci: ci };
    welcome.style.display = "none";
    renderTree();
    renderPldcTN(ci);
    renderPldcTNQnav(ci);
    updatePldcTNProgress(ci);
    updateQnavVisibility();
  }

  function selectPldcDS() {
    currentView = { type: "pldc_ds" };
    welcome.style.display = "none";
    renderTree();
    renderPldcDS();
    renderPldcDSQnav();
    updatePldcDSProgress();
    updateQnavVisibility();
  }

  function selectPldcQPPL() {
    currentView = { type: "pldc_qppl" };
    welcome.style.display = "none";
    renderTree();
    renderPldcQPPL();
    qnav.classList.add("hidden");
  }

  function selectPldcTH() {
    currentView = { type: "pldc_tinh_huong" };
    welcome.style.display = "none";
    renderTree();
    renderPldcTH();
    qnav.classList.add("hidden");
  }

  function selectPldcTK() {
    currentView = { type: "pldc_thua_ke" };
    welcome.style.display = "none";
    renderTree();
    renderPldcTK();
    qnav.classList.add("hidden");
  }

  function clearPldcChapter(ci) {
    var ch = PLDC_DATA.trac_nghiem[ci];
    if (!ch) return;
    askClearWithShuffle("Xóa toàn bộ đáp án đã làm trong bài này?", function () {
      ch.questions.forEach(function(q){ delete pldcResults[q.id]; });
      shuffleQuestions(ch.questions);
      saveResults(PLDC_STORE_KEY, pldcResults);
      currentStreak = 0; prevStreak = 0; updateCombo();
      renderPldcTN(ci);
      renderPldcTNQnav(ci);
      updatePldcTNProgress(ci);
      renderTree();
      updateRank();
      showToast("Đã xóa & đảo đáp án bài này 🔀");
    }, function () {
      ch.questions.forEach(function(q){ delete pldcResults[q.id]; });
      unshuffleQuestions(ch.questions);
      saveResults(PLDC_STORE_KEY, pldcResults);
      currentStreak = 0; prevStreak = 0; updateCombo();
      renderPldcTN(ci);
      renderPldcTNQnav(ci);
      updatePldcTNProgress(ci);
      renderTree();
      updateRank();
      showToast("Đã xóa đáp án, giữ nguyên thứ tự");
    });
  }
  function clearPldcDSAll() {
    if (!confirm("Xóa toàn bộ đáp án phần Đúng/Sai?")) return;
    (PLDC_DATA.dung_sai || []).forEach(function(q){ delete pldcResults[q.id]; });
    saveResults(PLDC_STORE_KEY, pldcResults);
    currentStreak = 0; prevStreak = 0; updateCombo();
    renderPldcDS();
    renderPldcDSQnav();
    updatePldcDSProgress();
    renderTree();
    updateRank();
  }
  function clearLsdChapter(ci) {
    var ch = chapData().chapters[ci];
    if (!ch) return;
    askClearWithShuffle("Xóa toàn bộ đáp án đã làm trong bài này?", function () {
      ch.questions.forEach(function(q){ delete chapResults()[q.id]; });
      shuffleQuestions(ch.questions);
      saveResults(chapStoreKey(), chapResults());
      currentStreak = 0; prevStreak = 0; updateCombo();
      renderLsdBai(ci);
      renderLsdQnav(ci);
      updateLsdProgress(ci);
      renderTree();
      updateRank();
      showToast("Đã xóa & đảo đáp án bài này 🔀");
    }, function () {
      ch.questions.forEach(function(q){ delete chapResults()[q.id]; });
      unshuffleQuestions(ch.questions);
      saveResults(chapStoreKey(), chapResults());
      currentStreak = 0; prevStreak = 0; updateCombo();
      renderLsdBai(ci);
      renderLsdQnav(ci);
      updateLsdProgress(ci);
      renderTree();
      updateRank();
      showToast("Đã xóa đáp án, giữ nguyên thứ tự");
    });
  }

  function renderPldcTN(ci) {
    content.innerHTML = "";
    var ch = PLDC_DATA.trac_nghiem[ci];
    if (!ch) return;

    var h = document.createElement("div");
    h.className = "lesson-heading";
    h.textContent = ch.title + (ch.subtitle ? " — " + ch.subtitle : "");
    content.appendChild(h);
    var toolbar = document.createElement("div");
    toolbar.style.cssText = "display:flex;gap:8px;margin:0 0 14px;flex-wrap:wrap";
    var clearBtn = document.createElement("button");
    clearBtn.className = "ghost-btn danger";
    clearBtn.style.cssText = "font-size:12px;padding:6px 10px";
    clearBtn.textContent = "🗑 Xóa đáp án bài này";
    clearBtn.onclick = function(){ clearPldcChapter(ci); };
    toolbar.appendChild(clearBtn);
    content.appendChild(toolbar);

    ch.questions.forEach(function (q, qi) {
      var card = createQuestionCard(q, qi, "pldc", function (optKey) {
        handleAnswer(q, optKey, "pldc", function () {
          updatePldcTNProgress(ci);
          refreshPldcTNQnav(ci);
        });
      });
      content.appendChild(card);
    });
  }

  function renderPldcTNQnav(ci) {
    var ch = PLDC_DATA.trac_nghiem[ci];
    if (!ch) return;
    qnavGrid.innerHTML = "";
    qnavCells = [];
    qTitle(ch.title);

    ch.questions.forEach(function (q, qi) {
      var cell = document.createElement("div");
      var r = pldcResults[q.id];
      cell.className = "qnav-cell" + (r ? (r.status === "correct" ? " done" : " miss") : "");
      cell.textContent = qi + 1;
      cell.onclick = function () {
        var cards = content.querySelectorAll(".q-card");
        if (cards[qi]) cards[qi].scrollIntoView({ behavior: "smooth", block: "center" });
      };
      qnavGrid.appendChild(cell);
      qnavCells.push(cell);
    });
  }

  function refreshPldcTNQnav(ci) {
    var ch = PLDC_DATA.trac_nghiem[ci];
    if (!ch) return;
    ch.questions.forEach(function (q, qi) {
      var cell = qnavCells[qi];
      if (!cell) return;
      var r = pldcResults[q.id];
      cell.className = "qnav-cell" + (r ? (r.status === "correct" ? " done" : " miss") : "");
    });
  }

  function updatePldcTNProgress(ci) {
    var ch = PLDC_DATA.trac_nghiem[ci];
    if (!ch) return;
    var total = ch.questions.length, correct = 0, done = 0;
    ch.questions.forEach(function (q) {
      var r = pldcResults[q.id];
      if (r) { done++; if (r.status === "correct") correct++; }
    });
    if (lessonProgress) {
      lessonProgress.innerHTML =
        "<div class='qp-row'>" +
        "<span class='qp-item ok'>Đúng: <b>" + correct + "</b></span>" +
        "<span class='qp-item bad'>Sai: <b>" + (done - correct) + "</b></span>" +
        "<span class='qp-item'>Còn lại: <b>" + (total - done) + "</b></span>" +
        "</div>";
    }
  }

  function renderPldcDS() {
    content.innerHTML = "";
    var qs = PLDC_DATA.dung_sai || [];

    var hero = document.createElement("div");
    hero.className = "lesson-heading";
    hero.textContent = "⚖️ Nhận định Đúng / Sai — Toàn bộ học phần";
    content.appendChild(hero);
    var toolbarDS = document.createElement("div");
    toolbarDS.style.cssText = "display:flex;gap:8px;margin:0 0 14px;flex-wrap:wrap";
    var clearBtnDS = document.createElement("button");
    clearBtnDS.className = "ghost-btn danger";
    clearBtnDS.style.cssText = "font-size:12px;padding:6px 10px";
    clearBtnDS.textContent = "🗑 Xóa đáp án phần này";
    clearBtnDS.onclick = function(){ clearPldcDSAll(); };
    toolbarDS.appendChild(clearBtnDS);
    content.appendChild(toolbarDS);

    qs.forEach(function (q, qi) {
      var card = document.createElement("div");
      card.className = "ds-card";
      card.id = "dsCard_" + q.id;

      var qNo = document.createElement("span");
      qNo.className = "q-no";
      qNo.textContent = "Câu " + (qi + 1);
      card.appendChild(qNo);

      var qText = document.createElement("div");
      qText.className = "ds-q-text";
      var doubtTag = q.isDoubt ? " <span class='tag-doubt'>⚠️ Nghi vấn</span>" : "";
      qText.innerHTML = esc(q.q) + doubtTag;
      card.appendChild(qText);

      var btnWrap = document.createElement("div");
      btnWrap.className = "ds-btn-wrap";

      var btnD = document.createElement("button");
      btnD.className = "ds-opt-btn";
      btnD.innerHTML = "<span class='key' style='background:#e3f3e8;color:#1f7a44'>Đ</span> Đúng";

      var btnS = document.createElement("button");
      btnS.className = "ds-opt-btn";
      btnS.innerHTML = "<span class='key' style='background:#fbe7e5;color:#b3261e'>S</span> Sai";

      var fbBox = document.createElement("div");
      fbBox.className = "feedback";

      function updateCard(selectedVal, isRestore) {
        if (btnD.classList.contains("locked") || btnS.classList.contains("locked")) return;
        var isCorrect = (selectedVal === q.answer || (selectedVal === "Đ" && q.answer === "Đúng") || (selectedVal === "S" && q.answer === "Sai"));
        btnD.classList.add("locked");
        btnS.classList.add("locked");

        if (selectedVal === "Đ") {
          btnD.classList.add(isCorrect ? "correct" : "wrong");
          if (!isCorrect) btnS.classList.add("correct");
        } else {
          btnS.classList.add(isCorrect ? "correct" : "wrong");
          if (!isCorrect) btnD.classList.add("correct");
        }

        fbBox.className = "feedback show " + (isCorrect ? "ok" : "bad");
        var doubtBox = (q.isDoubt && q.doubtNote) ? "<div class='doubt-box'><strong>⚠️ Phân tích nghi vấn:</strong> " + esc(q.doubtNote) + "</div>" : "";
        fbBox.innerHTML = "<span class='fb-title'>" + (isCorrect ? "Chính xác! Đáp án là " + (q.answer === "Đ" ? "ĐÚNG" : "SAI") : "Đáp án đúng là " + (q.answer === "Đ" ? "ĐÚNG" : "SAI")) + "</span>" +
          "<div>" + esc(q.explain) + "</div>" + doubtBox;

        pldcResults[q.id] = {
          selected: selectedVal,
          status: isCorrect ? "correct" : "wrong",
          everCorrect: isCorrect,
          answeredAt: Date.now()
        };
        saveResults(PLDC_STORE_KEY, pldcResults);

        if (isCorrect) {
          currentStreak++;
          playCorrect();
        } else {
          currentStreak = 0;
          playWrong();
          if (!isRestore) showWrongTaunt();
        }
        updateCombo();
        updateRank();
        renderTree();
        updatePldcDSProgress();
        refreshPldcDSQnav();
      }

      btnD.onclick = function () { updateCard("Đ"); };
      btnS.onclick = function () { updateCard("S"); };

      btnWrap.appendChild(btnD);
      btnWrap.appendChild(btnS);
      card.appendChild(btnWrap);
      card.appendChild(fbBox);
      card.appendChild(createNoteUI(q, "pldc"));

      var saved = pldcResults[q.id];
      if (saved && saved.selected) {
        updateCard(saved.selected, true);
      }

      content.appendChild(card);
    });
  }

  function renderPldcDSQnav() {
    var qs = PLDC_DATA.dung_sai || [];
    qnavGrid.innerHTML = "";
    qnavCells = [];
    qTitle("Nhận định Đúng/Sai");

    qs.forEach(function (q, qi) {
      var cell = document.createElement("div");
      var r = pldcResults[q.id];
      cell.className = "qnav-cell" + (r ? (r.status === "correct" ? " done" : " miss") : "");
      cell.textContent = qi + 1;
      cell.onclick = function () {
        var card = document.getElementById("dsCard_" + q.id);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
      };
      qnavGrid.appendChild(cell);
      qnavCells.push(cell);
    });
  }

  function refreshPldcDSQnav() {
    var qs = PLDC_DATA.dung_sai || [];
    qs.forEach(function (q, qi) {
      var cell = qnavCells[qi];
      if (!cell) return;
      var r = pldcResults[q.id];
      cell.className = "qnav-cell" + (r ? (r.status === "correct" ? " done" : " miss") : "");
    });
  }

  function updatePldcDSProgress() {
    var qs = PLDC_DATA.dung_sai || [];
    var total = qs.length, correct = 0, done = 0;
    qs.forEach(function (q) {
      var r = pldcResults[q.id];
      if (r) { done++; if (r.status === "correct") correct++; }
    });
    if (lessonProgress) {
      lessonProgress.innerHTML =
        "<div class='qp-row'>" +
        "<span class='qp-item ok'>Đúng: <b>" + correct + "</b></span>" +
        "<span class='qp-item bad'>Sai: <b>" + (done - correct) + "</b></span>" +
        "<span class='qp-item'>Còn lại: <b>" + (total - done) + "</b></span>" +
        "</div>";
    }
  }

  function renderPldcQPPL() {
    content.innerHTML = "";
    var list = PLDC_DATA.qppl_dieu_luat || [];
    var container = document.createElement("div");
    container.className = "essay-container";

    var hero = document.createElement("div");
    hero.className = "essay-hero";
    hero.innerHTML =
      '<div class="essay-hero-head"><span class="essay-hero-badge">CẤU TRÚC ĐIỀU LUẬT (QPPL)</span></div>' +
      '<h1 class="essay-hero-title">📜 16 Câu hỏi Cấu trúc Quy phạm pháp luật</h1>' +
      '<p class="essay-hero-sub">Phân tích rõ Giả định - Quy định - Chế tài và Hình thức thực hiện pháp luật chuẩn theo đề cương.</p>';
    container.appendChild(hero);

    list.forEach(function (item, idx) {
      var card = document.createElement("div");
      card.className = "essay-card";

      var head = document.createElement("div");
      head.className = "essay-card-header";
      head.innerHTML =
        "<div class='ec-no'>Câu " + (idx + 1) + "</div>" +
        "<div class='ec-title-wrap'><div class='ec-title'>" + esc(item.title) + "</div></div>" +
        "<div class='ec-actions'><span class='ec-chev'>▼</span></div>";

      var body = document.createElement("div");
      body.className = "essay-card-body";

      var qHtml = "<div class='essay-short-box'><div class='esb-title'>📖 Đề bài điều luật:</div><p style='margin:0;line-height:1.6;font-size:16px;white-space:pre-line'>" + esc(item.question) + "</p></div>";

      var secHtml = "<div class='essay-sections-wrap'>" +
        (item.sections || []).map(function (s) {
          var cls = "essay-sec";
          if (s.heading && s.heading.indexOf("Hình thức") !== -1) cls += " sec-lienhe";
          if (s.heading && s.heading.indexOf("Chế tài") !== -1) cls += " sec-tips";
          return "<div class='" + cls + "'><div class='essay-sec-head'>" + esc(s.heading) + "</div>" +
            "<div class='essay-sec-items'>" +
            (s.items || []).map(function (it) { return "<div>" + esc(it) + "</div>"; }).join("") +
            "</div></div>";
        }).join("") +
        "</div>";

      body.innerHTML = qHtml + secHtml;
      head.onclick = function () { card.classList.toggle("open"); };

      card.appendChild(head);
      card.appendChild(body);
      container.appendChild(card);
    });

    content.appendChild(container);
  }

  function renderPldcTH() {
    content.innerHTML = "";
    var list = PLDC_DATA.qppl_tinh_huong || [];
    var container = document.createElement("div");
    container.className = "essay-container";

    var hero = document.createElement("div");
    hero.className = "essay-hero";
    hero.innerHTML =
      '<div class="essay-hero-head"><span class="essay-hero-badge">TÌNH HUỐNG THỰC TẾ</span></div>' +
      '<h1 class="essay-hero-title">⚡ 16 Bài tập Tình huống Vi phạm PL &amp; Quan hệ PL</h1>' +
      '<p class="essay-hero-sub">Phân tích các yếu tố cấu thành vi phạm pháp luật và quan hệ pháp luật chuẩn theo đề cương.</p>';
    container.appendChild(hero);

    list.forEach(function (item, idx) {
      var card = document.createElement("div");
      card.className = "essay-card";

      var head = document.createElement("div");
      head.className = "essay-card-header";
      head.innerHTML =
        "<div class='ec-no'>TH " + (idx + 1) + "</div>" +
        "<div class='ec-title-wrap'><div class='ec-title'>" + esc(item.title) + "</div></div>" +
        "<div class='ec-actions'><span class='ec-chev'>▼</span></div>";

      var body = document.createElement("div");
      body.className = "essay-card-body";

      var probHtml = "<div class='essay-short-box'><div class='esb-title'>📋 Đề bài tình huống:</div><p style='margin:0;line-height:1.6;font-size:16px;white-space:pre-line'>" + esc(item.problem) + "</p></div>";

      var secHtml = "<div class='essay-sections-wrap'>" +
        (item.sections || []).map(function (s) {
          var cls = "essay-sec";
          if (s.heading && (s.heading.indexOf("Khách quan") !== -1 || s.heading.indexOf("Chủ thể") !== -1)) cls += " sec-tips";
          if (s.heading && (s.heading.indexOf("Nội dung") !== -1 || s.heading.indexOf("Trách nhiệm") !== -1 || s.heading.indexOf("Kết luận") !== -1 || s.heading.indexOf("Có VPPL") !== -1)) cls += " sec-lienhe";
          return "<div class='" + cls + "'><div class='essay-sec-head'>" + esc(s.heading) + "</div>" +
            "<div class='essay-sec-items'>" +
            (s.items || []).map(function (it) { return "<div>" + esc(it) + "</div>"; }).join("") +
            "</div></div>";
        }).join("") +
        "</div>";

      body.innerHTML = probHtml + secHtml;
      head.onclick = function () { card.classList.toggle("open"); };

      card.appendChild(head);
      card.appendChild(body);
      container.appendChild(card);
    });

    content.appendChild(container);
  }

  function renderPldcTK() {
    content.innerHTML = "";
    var list = PLDC_DATA.thua_ke || [];
    var container = document.createElement("div");
    container.className = "essay-container";

    var hero = document.createElement("div");
    hero.className = "essay-hero";
    hero.innerHTML =
      '<div class="essay-hero-head"><span class="essay-hero-badge">CHIA THỪA KẾ (BLDS 2015)</span></div>' +
      '<h1 class="essay-hero-title">💼 Bài tập Chia thừa kế &amp; Tình huống thực tế</h1>' +
      '<p class="essay-hero-sub">Phương pháp giải từng bước: Tính di sản, phân định di chúc/pháp luật, áp dụng Điều 644 (người thừa kế không phụ thuộc di chúc) và thừa kế thế vị Điều 652.</p>';
    container.appendChild(hero);

    list.forEach(function (item, idx) {
      var card = document.createElement("div");
      card.className = "essay-card";

      var head = document.createElement("div");
      head.className = "essay-card-header";
      head.innerHTML =
        "<div class='ec-no'>Bài " + (idx + 1) + "</div>" +
        "<div class='ec-title-wrap'><div class='ec-title'>" + esc(item.title) + "</div></div>" +
        "<div class='ec-actions'><span class='ec-chev'>▼</span></div>";

      var body = document.createElement("div");
      body.className = "essay-card-body";

      var probHtml = "<div class='essay-short-box'><div class='esb-title'>📋 Đề bài:</div><p style='margin:0;line-height:1.6;font-size:16px'>" + esc(item.problem) + "</p></div>";
      var diagHtml = item.diagram ? "<div class='diagram-paper-box'><strong>Sơ đồ gia phả:</strong>\n" + esc(item.diagram) + "</div>" : "";

      var stepsHtml = "<div class='essay-sections-wrap'>" +
        (item.steps || []).map(function (st) {
          return "<div class='essay-sec'><div class='essay-sec-head'>" + esc(st.title) + "</div>" +
            "<div class='essay-sec-items' style='white-space:pre-line'>" + esc(st.content) + "</div></div>";
        }).join("") +
        "</div>";

      body.innerHTML = probHtml + diagHtml + stepsHtml;

      head.onclick = function () { card.classList.toggle("open"); };

      card.appendChild(head);
      card.appendChild(body);
      container.appendChild(card);
    });

    content.appendChild(container);
  }

  /* ========================================================
     GENERIC QUESTION CARD RENDERER (ABCD)
     ======================================================== */
  function createQuestionCard(q, qi, subj, onSelect) {
    var card = document.createElement("div");
    card.className = "q-card";
    card.id = "qCard_" + q.id;

    var qNo = document.createElement("span");
    qNo.className = "q-no";
    qNo.textContent = "Câu " + (qi + 1);
    card.appendChild(qNo);

    var qText = document.createElement("div");
    qText.className = "q-text";
    var doubtTag = q.isDoubt ? " <span class='tag-doubt'>⚠️ Nghi vấn kết quả</span>" : "";
    qText.innerHTML = esc(q.q) + doubtTag;
    card.appendChild(qText);

    var optWrap = document.createElement("div");
    optWrap.className = "options";

    var fbBox = document.createElement("div");
    fbBox.className = "feedback";

    var store = subj === "lsd" ? lsdResults : (subj === "tthcm" ? tthcmResults : pldcResults);
    var r = store[q.id];

    var btnMap = {};
    getDisplayOptions(q).forEach(function (opt) {
      (function (optKey, optText) {
        var btn = document.createElement("button");
        btn.className = "opt";
        btn.innerHTML = "<span class='key'>" + optKey + "</span><span class='oval'>" + esc(optText) + "</span>";
        btn.onclick = function () {
          if (card.classList.contains("answered-ok") || card.classList.contains("answered-bad")) return;
          onSelect(optKey);
        };
        btnMap[optKey] = btn;
        optWrap.appendChild(btn);
      })(opt.displayKey, opt.text);
    });
    card.appendChild(optWrap);
    card.appendChild(fbBox);
    card.appendChild(createNoteUI(q, subj));

    if (r) {
      applyCardResult(card, q, r, btnMap, fbBox);
    }

    return card;
  }

  function handleAnswer(q, optKey, subj, onDone) {
    var store = subj === "lsd" ? lsdResults : (subj === "tthcm" ? tthcmResults : pldcResults);
    var isCorrect = (optKey === getCorrectDisplayKey(q));
    var storeKey = subj === "lsd" ? LSD_STORE_KEY : (subj === "tthcm" ? TTHCM_STORE_KEY : PLDC_STORE_KEY);

    var prev = store[q.id] || {};
    store[q.id] = {
      selected: optKey,
      status: isCorrect ? "correct" : "wrong",
      everCorrect: prev.everCorrect || isCorrect,
      answeredAt: Date.now()
    };
    saveResults(storeKey, store);

    if (isCorrect) {
      currentStreak++;
      playCorrect();
    } else {
      currentStreak = 0;
      playWrong();
      showWrongTaunt();
    }

    updateCombo();
    updateRank();
    renderTree();

    var card = document.getElementById("qCard_" + q.id);
    if (card) {
      var fbBox = card.querySelector(".feedback");
      var btnMap = {};
      card.querySelectorAll(".opt").forEach(function (b) {
        var k = b.querySelector(".key").textContent.trim();
        btnMap[k] = b;
      });
      applyCardResult(card, q, store[q.id], btnMap, fbBox);
    }

    if (onDone) onDone();
  }

  function applyCardResult(card, q, r, btnMap, fbBox) {
    for (var k in btnMap) {
      btnMap[k].classList.remove("correct", "wrong", "dim");
    }
    var correctKey = getCorrectDisplayKey(q);
    var doubtBox = (q.isDoubt && q.doubtNote) ? "<div class='doubt-box'><strong>⚠️ Phân tích nghi vấn:</strong> " + esc(q.doubtNote) + "</div>" : "";

    if (r.status === "correct") {
      card.classList.add("answered-ok");
      card.classList.remove("answered-bad");
      if (btnMap[r.selected]) btnMap[r.selected].classList.add("correct");
      for (var optK in btnMap) {
        if (optK !== r.selected) btnMap[optK].classList.add("dim");
        btnMap[optK].classList.add("locked");
      }
      if (fbBox) {
        fbBox.className = "feedback show ok";
        fbBox.innerHTML = "<span class='fb-title'>✓ Chính xác!</span><div>" + esc(q.explain) + "</div>" + doubtBox;
      }
    } else {
      card.classList.remove("answered-ok");
      card.classList.add("answered-bad");
      if (btnMap[r.selected]) btnMap[r.selected].classList.add("wrong");
      if (btnMap[correctKey]) btnMap[correctKey].classList.add("correct");
      for (var optKey in btnMap) {
        if (optKey !== r.selected && optKey !== correctKey) btnMap[optKey].classList.add("dim");
        btnMap[optKey].classList.add("locked");
      }
      if (fbBox) {
        fbBox.className = "feedback show bad";
        var hintHtml = q.hint ? "<div style='margin-top:6px;color:var(--hint)'>💡 <b>Gợi ý:</b> " + esc(q.hint) + "</div>" : "";
        fbBox.innerHTML = "<span class='fb-title'>✗ Chưa chính xác (Đáp án đúng là " + correctKey + ")</span><div>" + esc(q.explain) + "</div>" + hintHtml + doubtBox;
      }
    }
  }

  function qTitle(t) {
    if (qnavTitle) qnavTitle.textContent = t;
  }

  /* ---------- Combo animation ---------- */
  function updateCombo() {
    var el = document.getElementById("comboBadge");
    if (!el) return;
    if (prevStreak > 0 && currentStreak === 0) {
      prevStreak = 0;
      breakCombo();
      return;
    }
    prevStreak = currentStreak;
    var scale = 1 + Math.min(currentStreak, 25) * 0.022;
    var hue = 28 + (Math.min(currentStreak, 25) / 25) * 252;
    el.style.setProperty("--combo-scale", scale.toFixed(3));
    el.style.setProperty("--combo-hue", hue.toFixed(0));
    el.style.background = "linear-gradient(135deg, hsl(var(--combo-hue),85%,55%), hsl(calc(var(--combo-hue) + 18),85%,62%))";
    el.innerHTML = currentStreak >= 1 ? ("🔥 <b>x" + currentStreak + "</b>") : "🔥";
    el.classList.add("show");
    if (currentStreak >= 1) {
      el.classList.remove("pop");
      void el.offsetWidth;
      el.classList.add("pop");
      playCombo(currentStreak);
    }
  }

  function breakCombo() {
    var el = document.getElementById("comboBadge");
    if (!el) return;
    el.classList.remove("show");
  }

  /* ---------- Leaderboard Modal ---------- */
  var activeLbSubj = "lsd";
  function openLeaderboard() {
    activeLbSubj = currentSubject;
    var m = document.getElementById("leaderboardModal");
    m.classList.remove("hidden");
    updateLbTabs();
    fetchLeaderboard(activeLbSubj);
  }

  function updateLbTabs() {
    var btnLsd = document.getElementById("btnLbLsd");
    var btnTthcm = document.getElementById("btnLbTthcm");
    var btnPldc = document.getElementById("btnLbPldc");
    if (btnLsd) btnLsd.classList.toggle("active", activeLbSubj === "lsd");
    if (btnTthcm) btnTthcm.classList.toggle("active", activeLbSubj === "tthcm");
    if (btnPldc) btnPldc.classList.toggle("active", activeLbSubj === "pldc");
  }

  function fetchLeaderboard(subj) {
    var body = document.getElementById("lbBody");
    body.innerHTML = "<p style='color:var(--ink-soft)'>Đang tải bảng xếp hạng " + subjName(subj) + "…</p>";

    fetch("/api/leaderboard?subject=" + subj)
      .then(function (r) { return r.json(); })
      .then(function (list) {
        if (!list || !list.length) {
          body.innerHTML = "<p style='color:var(--ink-soft)'>Chưa có dữ liệu bảng xếp hạng môn này. Hãy làm bài để lên top!</p>";
          return;
        }
        var ranksLadder = subj === "pldc" ? PLDC_RANKS : LSD_RANKS;
        function getRk(score) {
          var cur = ranksLadder[0];
          for (var i = 0; i < ranksLadder.length; i++) {
            if (score >= ranksLadder[i].min) cur = ranksLadder[i];
          }
          return cur;
        }
        var rows = list.map(function (e) {
          var me = (e.name === playerName) ? " me" : "";
          var rk = getRk(e.score);
          return "<tr class='lb-row" + me + "'><td>" + e.rank + "</td><td>" + esc(e.name) + "</td><td>" + e.score + "</td>" +
            "<td class='lb-rank'><img src='ranks/" + rk.key + ".png' alt='" + rk.name + "'><span>" + rk.name + "</span></td></tr>";
        }).join("");
        body.innerHTML =
          "<table class='lb-table'><thead><tr><th>#</th><th>Tên</th><th>Câu đúng</th><th>Hạng</th></tr></thead><tbody>" + rows + "</tbody></table>";
      })
      .catch(function () {
        body.innerHTML = "<p style='color:var(--bad)'>Không tải được bảng xếp hạng.</p>";
      });
  }

  /* ---------- Dashboard Modal ---------- */
  function openDashboard() {
    dashModal.classList.remove("hidden");
    if (currentSubject === "pldc") {
      var rInfoP = computeRankPLDC();
      dashBody.innerHTML =
        "<h3>📊 Tiến độ Pháp luật đại cương</h3>" +
        "<div class='stat-grid'>" +
        "<div class='stat'><div class='n'>" + rInfoP.correct + "</div><div class='l'>Câu đúng</div></div>" +
        "<div class='stat'><div class='n'>" + rInfoP.total + "</div><div class='l'>Tổng câu</div></div>" +
        "<div class='stat'><div class='n'>" + (rInfoP.total ? Math.round((rInfoP.correct / rInfoP.total) * 100) : 0) + "%</div><div class='l'>Hoàn thành</div></div>" +
        "</div>" +
        "<p>Hạng hiện tại: <b>" + rInfoP.current.name + "</b></p>";
    } else {
      var rInfo = computeRankLSD();
      dashBody.innerHTML =
        "<h3>📊 Tiến độ " + subjName(currentSubject) + "</h3>" +
        "<div class='stat-grid'>" +
        "<div class='stat'><div class='n'>" + rInfo.correct + "</div><div class='l'>Câu đúng</div></div>" +
        "<div class='stat'><div class='n'>" + rInfo.total + "</div><div class='l'>Tổng câu</div></div>" +
        "<div class='stat'><div class='n'>" + (rInfo.total ? Math.round((rInfo.correct / rInfo.total) * 100) : 0) + "%</div><div class='l'>Hoàn thành</div></div>" +
        "</div>" +
        "<p>Hạng hiện tại: <b>" + rInfo.current.name + "</b></p>";
    }
  }

  /* ---------- Rank modal ---------- */
  function openRankModal() {
    var ranks = currentSubject === "pldc" ? PLDC_RANKS : LSD_RANKS;
    var rInfo = currentSubject === "pldc" ? computeRankPLDC() : computeRankLSD();
    var modal = document.getElementById("rankModal");
    var body = document.getElementById("rankBody");
    body.innerHTML =
      "<p style='margin:0 0 12px;color:var(--ink-soft)'>Môn hiện tại: <b>" + subjName(currentSubject) + "</b></p>" +
      "<div class='rank-list'>" +
      ranks.map(function (rk) {
        var isCur = (rk.key === rInfo.current.key) ? " cur" : "";
        return "<div class='rank-row" + isCur + "'>" +
          "<img src='ranks/" + rk.key + ".png' alt='" + rk.name + "' class='rank-emblem-sm'>" +
          "<div class='rr-meta'><span class='rr-name'>" + rk.name + "</span><span class='rr-min'>Từ " + rk.min + " câu đúng</span></div>" +
          (isCur ? "<span class='rr-badge'>Hiện tại</span>" : "") +
          "</div>";
      }).join("") +
      "</div>";
    modal.classList.remove("hidden");
  }

  /* ---------- Player Name ---------- */
  function renderPlayerName() {
    var el = document.getElementById("playerName");
    if (el) {
      el.textContent = playerName ? ("👤 " + playerName + "  ↻") : "";
      el.style.cursor = "pointer";
      el.title = "Bấm để xem lại hiệu ứng thăng hạng";
    }
  }
  function ensureName() {
    if (playerName) { renderPlayerName(); return; }
    var m = document.getElementById("nameModal");
    var input = document.getElementById("nameInput");
    m.classList.remove("hidden");
    input.value = "";
    setTimeout(function () { input.focus(); }, 30);
  }
  function submitName() {
    var input = document.getElementById("nameInput");
    var v = (input.value || "").trim().slice(0, 24);
    if (!v) { input.focus(); return; }
    playerName = v;
    try { localStorage.setItem(PNAME_KEY, v); } catch (e) {}
    document.getElementById("nameModal").classList.add("hidden");
    renderPlayerName();
    uploadScore();
  }

  /* ---------- Wire top events & Initialization ---------- */
  btnSubjectLSD.onclick = function () { setSubject("lsd"); };
  if (btnSubjectTTHCM) btnSubjectTTHCM.onclick = function () { setSubject("tthcm"); };
  btnSubjectPLDC.onclick = function () { setSubject("pldc"); };

  document.getElementById("btnDashboard").onclick = openDashboard;
  document.getElementById("btnDashClose").onclick = function () { dashModal.classList.add("hidden"); };
  dashModal.onclick = function (e) { if (e.target === dashModal) dashModal.classList.add("hidden"); };

  document.getElementById("rankBig").onclick = openRankModal;
  document.getElementById("btnRankClose").onclick = function () { document.getElementById("rankModal").classList.add("hidden"); };
  document.getElementById("rankModal").onclick = function (e) { if (e.target === document.getElementById("rankModal")) document.getElementById("rankModal").classList.add("hidden"); };

  document.getElementById("btnLeaderboard").onclick = openLeaderboard;
  document.getElementById("btnLbClose").onclick = function () { document.getElementById("leaderboardModal").classList.add("hidden"); };
  document.getElementById("leaderboardModal").onclick = function (e) { if (e.target === document.getElementById("leaderboardModal")) document.getElementById("leaderboardModal").classList.add("hidden"); };

  var btnLbLsd = document.getElementById("btnLbLsd");
  if (btnLbLsd) {
    btnLbLsd.onclick = function () {
      activeLbSubj = "lsd";
      updateLbTabs();
      fetchLeaderboard("lsd");
    };
  }
  var btnLbTthcm = document.getElementById("btnLbTthcm");
  if (btnLbTthcm) {
    btnLbTthcm.onclick = function () {
      activeLbSubj = "tthcm";
      updateLbTabs();
      fetchLeaderboard("tthcm");
    };
  }
  var btnLbPldc = document.getElementById("btnLbPldc");
  if (btnLbPldc) {
    btnLbPldc.onclick = function () {
      activeLbSubj = "pldc";
      updateLbTabs();
      fetchLeaderboard("pldc");
    };
  }

  document.getElementById("btnNameOk").onclick = submitName;
  document.getElementById("nameInput").addEventListener("keydown", function (e) { if (e.key === "Enter") submitName(); });
  document.getElementById("btnMenu").onclick = function () { document.getElementById("sidebar").classList.toggle("open"); };
  var playerNameEl = document.getElementById("playerName");
  if (playerNameEl) {
    playerNameEl.onclick = function(){
      if (lastShownRank) {
        showRankUpAnim(lastShownRank, lastShownScore);
        playRankUp(parseInt(lastShownRank.key,10));
      } else {
        var rInfo = currentSubject === "pldc" ? computeRankPLDC() : computeRankLSD();
        showRankUpAnim(rInfo.current, rInfo.correct);
      }
    };
  }

  document.getElementById("btnResetAll").onclick = function () {
    if (confirm("Xóa TOÀN BỘ tiến độ môn " + subjName(currentSubject) + "?")) {
      if (currentSubject === "lsd") {
        lsdResults = {};
        saveResults(LSD_STORE_KEY, lsdResults);
      } else if (currentSubject === "tthcm") {
        tthcmResults = {};
        saveResults(TTHCM_STORE_KEY, tthcmResults);
      } else {
        pldcResults = {};
        saveResults(PLDC_STORE_KEY, pldcResults);
      }
      renderTree();
      showWelcome();
      updateRank();
      updateQnavVisibility();
    }
  };

  /* Initialize */
  setSubject(currentSubject);
  ensureName();
})();
