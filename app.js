(() => {
  "use strict";

  const QUESTIONS = window.EXAM_QUESTIONS || [];
  const TOPICS = window.EXAM_TOPICS || [];
  const TOPIC_MAP = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
  const Q_BY_STT = new Map(QUESTIONS.map((q) => [q.stt, q]));
  const LETTERS = ["A", "B", "C", "D"];
  const STORE_KEY = "odt_2775_progress_v1";

  // ---------- Storage & Progress ----------
  const defaultState = () => ({
    mastered: [],    // stt numbers answered correctly most recently
    wrong: [],       // stt numbers answered wrong (needs review)
    bookmarks: [],   // stt numbers starred by user
    lastStt: 1,      // resume point
    history: [],     // mock exam attempts [{date, title, score, total, pct, rank, passed}]
  });

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch (_) {
      return defaultState();
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  let progress = loadProgress();

  const masteredSet = () => new Set(progress.mastered);
  const wrongSet = () => new Set(progress.wrong);
  const bookmarkSet = () => new Set(progress.bookmarks);

  function recordAnswer(stt, isCorrect) {
    const m = masteredSet();
    const w = wrongSet();
    if (isCorrect) {
      m.add(stt);
      w.delete(stt);
    } else {
      w.add(stt);
      m.delete(stt);
    }
    progress.mastered = [...m];
    progress.wrong = [...w];
    progress.lastStt = stt;
    saveProgress();
  }

  function toggleBookmark(stt) {
    const b = bookmarkSet();
    if (b.has(stt)) b.delete(stt);
    else b.add(stt);
    progress.bookmarks = [...b];
    saveProgress();
    return b.has(stt);
  }

  // ---------- Utilities ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripVN(str) {
    return String(str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase();
  }

  function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function announce(msg) {
    const el = $("#live-announcer");
    if (!el) return;
    el.textContent = "";
    requestAnimationFrame(() => { el.textContent = msg; });
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function classifyExamScore(pct) {
    if (pct >= 90) return { rank: "Xuất sắc", passed: true };
    if (pct >= 80) return { rank: "Giỏi", passed: true };
    if (pct >= 60) return { rank: "Khá", passed: true };
    if (pct >= 50) return { rank: "Trung bình (Đạt)", passed: true };
    return { rank: "Chưa đạt", passed: false };
  }

  // ---------- Navigation ----------
  let activeView = "home";
  const VIEW_TITLES = {
    home: "Ôn Thi Đấu Thầu 430 Câu — TB 2775/2026",
    study: "Học bài | Ôn Thi Đấu Thầu 430 Câu",
    exam: "Thi thử | Ôn Thi Đấu Thầu 430 Câu",
    search: "Tra cứu 430 câu | Ôn Thi Đấu Thầu",
  };

  function switchView(view) {
    activeView = view;
    document.title = VIEW_TITLES[view] || VIEW_TITLES.home;
    $$(".view-panel").forEach((el) => {
      el.hidden = el.id !== `view-${view}`;
    });
    $$("[data-nav]").forEach((btn) => {
      if (btn.dataset.nav === view) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    if (view === "home") renderHome();
    if (view === "study") renderStudy();
    if (view === "exam") renderExamScreen();
    if (view === "search") renderSearch();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  $$("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.nav));
  });

  // ---------- HOME VIEW ----------
  function renderHome() {
    const m = masteredSet();
    const w = wrongSet();
    const b = bookmarkSet();
    const total = QUESTIONS.length;
    const pct = total ? Math.round((m.size / total) * 100) : 0;

    $("#home-progress-fill").style.inlineSize = `${pct}%`;
    $("#home-progress-bar").setAttribute("aria-valuenow", String(m.size));
    $("#home-stat-mastered").textContent = `Đã thuộc: ${m.size} / ${total} (${pct}%)`;
    $("#home-stat-exams").textContent = `Đã thi thử: ${progress.history.length} lần`;
    $("#btn-continue-study").textContent = `Học tiếp Câu ${progress.lastStt || 1}`;

    $("#tile-mastered").textContent = String(m.size);
    $("#tile-wrong").textContent = String(w.size);
    $("#tile-bookmarks").textContent = String(b.size);
    $("#tile-changed").textContent = String(QUESTIONS.filter((q) => q.c).length);

    // Topics grid
    const topicGrid = $("#home-topic-grid");
    topicGrid.innerHTML = TOPICS.map((t) => {
      const qs = QUESTIONS.filter((q) => q.t === t.id);
      const done = qs.filter((q) => m.has(q.stt)).length;
      const tPct = qs.length ? Math.round((done / qs.length) * 100) : 0;
      const isNew = t.id === "moi_2026" || t.id === "lcn_dt";
      return `
        <button type="button" class="topic-card" data-open-topic="${esc(t.id)}">
          <div class="topic-top">
            <span class="topic-name">${esc(t.name)}</span>
            ${isNew ? '<span class="badge badge-warn">Mới 2026</span>' : `<span class="topic-meta">${done}/${qs.length}</span>`}
          </div>
          <div class="mini-bar"><span style="inline-size:${tPct}%"></span></div>
          <div class="topic-meta">${qs.length} câu • Đã thuộc ${done} câu (${tPct}%)</div>
        </button>
      `;
    }).join("");

    $$("[data-open-topic]", topicGrid).forEach((btn) => {
      btn.addEventListener("click", () => openStudyDeck(`topic:${btn.dataset.openTopic}`));
    });

    // 18 bite-sized lessons (25 questions each)
    const lessonGrid = $("#home-lesson-grid");
    const lessons = [];
    for (let i = 0; i < 18; i++) {
      const start = i * 25 + 1;
      const end = Math.min(total, (i + 1) * 25);
      const qs = QUESTIONS.filter((q) => q.stt >= start && q.stt <= end);
      const done = qs.filter((q) => m.has(q.stt)).length;
      lessons.push(`
        <button type="button" class="lesson-btn" data-open-lesson="${i + 1}">
          <span class="lesson-title">Bài ${i + 1}</span>
          <span class="lesson-range">Câu ${start}–${end}</span>
          <span class="lesson-prog">${done}/${qs.length} đúng</span>
        </button>
      `);
    }
    lessonGrid.innerHTML = lessons.join("");
    $$("[data-open-lesson]", lessonGrid).forEach((btn) => {
      btn.addEventListener("click", () => openStudyDeck(`lesson:${btn.dataset.openLesson}`));
    });
  }

  $("#btn-continue-study").addEventListener("click", () => {
    openStudyDeck("all", progress.lastStt || 1);
  });
  $("#btn-quick-new2026").addEventListener("click", () => openStudyDeck("new2026"));
  $("#btn-quick-exam").addEventListener("click", () => {
    switchView("exam");
    startMockExam("standard60");
  });
  $$("[data-jump-study]").forEach((tile) => {
    tile.addEventListener("click", () => openStudyDeck(tile.dataset.jumpStudy));
  });

  // ---------- STUDY VIEW ----------
  const study = {
    deckId: "all",
    mode: "quiz", // 'quiz' | 'read'
    shuffled: false,
    items: [],
    index: 0,
    picked: {}, // stt -> chosen letter for current session
  };

  function populateDeckSelect() {
    const sel = $("#study-deck-select");
    const wCount = progress.wrong.length;
    const bCount = progress.bookmarks.length;
    const opts = [
      `<optgroup label="Bộ lọc thông minh">`,
      `<option value="all">Tất cả 430 câu hỏi</option>`,
      `<option value="new2026">46 câu mới & cập nhật 2026</option>`,
      `<option value="changed">12 câu đổi đáp án / sửa đề</option>`,
      `<option value="wrong">Câu hay sai cần ôn lại (${wCount})</option>`,
      `<option value="bookmarks">Câu đã đánh dấu (${bCount})</option>`,
      `</optgroup>`,
      `<optgroup label="Theo 7 chuyên đề">`,
      ...TOPICS.map((t) => {
        const cnt = QUESTIONS.filter((q) => q.t === t.id).length;
        return `<option value="topic:${esc(t.id)}">${esc(t.name)} (${cnt})</option>`;
      }),
      `</optgroup>`,
      `<optgroup label="Theo 18 bài học (25 câu/bài)">`,
      ...Array.from({ length: 18 }, (_, i) => {
        const s = i * 25 + 1;
        const e = Math.min(QUESTIONS.length, (i + 1) * 25);
        return `<option value="lesson:${i + 1}">Bài ${i + 1}: Câu ${s} – ${e}</option>`;
      }),
      `</optgroup>`,
    ];
    sel.innerHTML = opts.join("");
    sel.value = study.deckId;
  }

  function buildStudyItems(deckId) {
    let list;
    if (deckId === "all") list = [...QUESTIONS];
    else if (deckId === "new2026") list = QUESTIONS.filter((q) => q.n);
    else if (deckId === "changed") list = QUESTIONS.filter((q) => q.c);
    else if (deckId === "wrong") {
      const w = wrongSet();
      list = QUESTIONS.filter((q) => w.has(q.stt));
    } else if (deckId === "bookmarks") {
      const b = bookmarkSet();
      list = QUESTIONS.filter((q) => b.has(q.stt));
    } else if (deckId.startsWith("topic:")) {
      const tid = deckId.slice(6);
      list = QUESTIONS.filter((q) => q.t === tid);
    } else if (deckId.startsWith("lesson:")) {
      const n = Number(deckId.slice(7));
      const start = (n - 1) * 25 + 1;
      const end = n * 25;
      list = QUESTIONS.filter((q) => q.stt >= start && q.stt <= end);
    } else {
      list = [...QUESTIONS];
    }
    return study.shuffled ? shuffleArray(list) : list;
  }

  function openStudyDeck(deckId, targetStt = null) {
    study.deckId = deckId;
    study.picked = {};
    study.items = buildStudyItems(deckId);
    study.index = 0;
    if (targetStt !== null) {
      const idx = study.items.findIndex((q) => q.stt === targetStt);
      if (idx >= 0) study.index = idx;
    }
    switchView("study");
  }

  function renderStudy() {
    populateDeckSelect();
    if (!study.items.length && study.deckId === "all") {
      study.items = buildStudyItems("all");
    }
    $("#mode-quiz-btn").setAttribute("aria-pressed", String(study.mode === "quiz"));
    $("#mode-read-btn").setAttribute("aria-pressed", String(study.mode === "read"));
    $("#btn-shuffle-study").setAttribute("aria-pressed", String(study.shuffled));

    const stage = $("#study-stage");
    if (!study.items.length) {
      stage.innerHTML = `
        <div class="card empty-state">
          <p style="font-weight:700;color:var(--text);margin:0 0 8px">Chưa có câu nào trong mục này!</p>
          <p style="margin:0 0 14px">Bạn có thể chuyển sang bộ 430 câu hoặc chọn bài học để bắt đầu ôn tập.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-to-all">Học tất cả 430 câu</button>
        </div>
      `;
      $("#btn-empty-to-all")?.addEventListener("click", () => openStudyDeck("all"));
      return;
    }

    if (study.index >= study.items.length) study.index = study.items.length - 1;
    const q = study.items[study.index];
    const picked = study.picked[q.stt];
    const reveal = study.mode === "read" || Boolean(picked);
    const isStarred = bookmarkSet().has(q.stt);
    const topicObj = TOPIC_MAP[q.t];

    const optsHtml = LETTERS.map((L) => {
      let cls = "option-btn";
      if (reveal) {
        if (L === q.a) cls += " is-correct";
        else if (picked === L && L !== q.a) cls += " is-wrong";
      }
      const disabledAttr = (study.mode === "read" || picked) ? "disabled" : "";
      return `
        <button type="button" class="${cls}" data-pick="${L}" ${disabledAttr}>
          <span class="opt-letter" aria-hidden="true">${L}</span>
          <span class="opt-body">${esc(q.o[L])}</span>
        </button>
      `;
    }).join("");

    let feedbackHtml = "";
    if (picked) {
      const ok = picked === q.a;
      feedbackHtml = `
        <div class="feedback-box ${ok ? "ok" : "err"}" role="status">
          <div class="feedback-title">${ok ? `Chính xác! Đáp án đúng là ${q.a}` : `Chưa đúng — Đáp án đúng là ${q.a}`}</div>
          ${q.note ? `<div>${esc(q.note)}</div>` : ""}
        </div>
      `;
    } else if (study.mode === "read") {
      feedbackHtml = `
        <div class="feedback-box ${q.note ? "note" : "ok"}">
          <div class="feedback-title">Đáp án chuẩn: ${q.a}</div>
          ${q.note ? `<div>${esc(q.note)}</div>` : "<div>Đang ở chế độ Đọc thuộc nhanh (hiện sẵn đáp án xanh).</div>"}
        </div>
      `;
    }

    stage.innerHTML = `
      <article class="question-card">
        <div class="q-header">
          <div class="q-badges">
            <span class="badge badge-brand">Câu ${q.stt}</span>
            ${topicObj ? `<span class="badge badge-neutral">${esc(topicObj.short)}</span>` : ""}
            ${q.n ? '<span class="badge badge-warn">Mới 2026</span>' : ""}
            ${q.c ? '<span class="badge badge-err">Đổi đáp án / Sửa đề</span>' : ""}
          </div>
          <button type="button" class="btn btn-sm" id="btn-star-q" aria-pressed="${isStarred}">
            ${isStarred ? "★ Đã đánh dấu" : "☆ Đánh dấu"}
          </button>
        </div>

        <p class="q-text">${esc(q.q)}</p>

        <div class="options-list">${optsHtml}</div>

        ${feedbackHtml}

        <div class="q-footer">
          <button type="button" class="btn" id="btn-prev-q" ${study.index === 0 ? "disabled" : ""}>← Câu trước</button>
          <span class="q-counter">${study.index + 1} / ${study.items.length}</span>
          <button type="button" class="btn btn-primary" id="btn-next-q" ${study.index >= study.items.length - 1 ? "disabled" : ""}>Câu tiếp →</button>
        </div>
      </article>
    `;

    $$("[data-pick]", stage).forEach((btn) => {
      btn.addEventListener("click", () => {
        const L = btn.dataset.pick;
        study.picked[q.stt] = L;
        const ok = L === q.a;
        recordAnswer(q.stt, ok);
        announce(ok ? `Đúng, đáp án là ${q.a}` : `Sai, đáp án đúng là ${q.a}`);
        renderStudy();
      });
    });

    $("#btn-star-q").addEventListener("click", () => {
      const now = toggleBookmark(q.stt);
      announce(now ? `Đã đánh dấu câu ${q.stt}` : `Đã bỏ đánh dấu câu ${q.stt}`);
      renderStudy();
    });

    $("#btn-prev-q").addEventListener("click", () => {
      if (study.index > 0) {
        study.index--;
        progress.lastStt = study.items[study.index].stt;
        saveProgress();
        renderStudy();
      }
    });

    $("#btn-next-q").addEventListener("click", () => {
      if (study.index < study.items.length - 1) {
        study.index++;
        progress.lastStt = study.items[study.index].stt;
        saveProgress();
        renderStudy();
      }
    });
  }

  $("#study-deck-select").addEventListener("change", (e) => {
    openStudyDeck(e.target.value);
  });

  $("#mode-quiz-btn").addEventListener("click", () => {
    study.mode = "quiz";
    renderStudy();
  });

  $("#mode-read-btn").addEventListener("click", () => {
    study.mode = "read";
    renderStudy();
  });

  $("#btn-shuffle-study").addEventListener("click", () => {
    study.shuffled = !study.shuffled;
    study.items = buildStudyItems(study.deckId);
    study.index = 0;
    study.picked = {};
    renderStudy();
  });

  $("#btn-open-study-grid").addEventListener("click", () => openNavigator("study"));

  // ---------- MOCK EXAM VIEW ----------
  const EXAM_PRESETS = {
    standard60: { title: "Đề chuẩn 60 câu", count: 60, minutes: 60, pool: "balanced" },
    full70: { title: "Đề sát hạch 70 câu", count: 70, minutes: 90, pool: "balanced" },
    quick30: { title: "Đề nhanh 30 câu", count: 30, minutes: 30, pool: "balanced" },
    new2026: { title: "Kiểm tra 46 câu mới 2026", count: 46, minutes: 45, pool: "new2026" },
  };

  let exam = null; // { presetKey, title, items, answers:{stt:L}, flagged:Set, index, remainingSec, timerId, finished, reviewFilter }

  function pickBalancedQuestions(count) {
    // Ensure fresh 2026 questions are well represented (~20%) plus random from rest
    const newPool = shuffleArray(QUESTIONS.filter((q) => q.n));
    const otherPool = shuffleArray(QUESTIONS.filter((q) => !q.n));
    const takeNew = Math.min(newPool.length, Math.max(6, Math.round(count * 0.2)));
    const selected = [...newPool.slice(0, takeNew), ...otherPool.slice(0, count - takeNew)];
    return shuffleArray(selected);
  }

  function startMockExam(presetKey) {
    if (exam && exam.timerId) clearInterval(exam.timerId);
    const p = EXAM_PRESETS[presetKey] || EXAM_PRESETS.standard60;
    const items = p.pool === "new2026"
      ? shuffleArray(QUESTIONS.filter((q) => q.n))
      : pickBalancedQuestions(p.count);

    exam = {
      presetKey,
      title: p.title,
      items,
      answers: {},
      flagged: new Set(),
      index: 0,
      remainingSec: p.minutes * 60,
      timerId: null,
      finished: false,
      reviewFilter: "all", // 'all' | 'wrong'
    };

    exam.timerId = setInterval(() => {
      if (!exam || exam.finished) return;
      exam.remainingSec--;
      updateExamTimerUI();
      if (exam.remainingSec <= 0) {
        finalizeExam();
      }
    }, 1000);

    renderExamScreen();
  }

  function updateExamTimerUI() {
    const el = $("#exam-timer");
    if (!el || !exam) return;
    el.textContent = formatTime(Math.max(0, exam.remainingSec));
    el.classList.toggle("urgent", exam.remainingSec <= 300);
  }

  function renderExamScreen() {
    const setupEl = $("#exam-setup");
    const runEl = $("#exam-running");
    const resEl = $("#exam-result");

    if (!exam) {
      setupEl.hidden = false;
      runEl.hidden = true;
      resEl.hidden = true;
      renderExamHistory();
      return;
    }

    if (exam.finished) {
      setupEl.hidden = true;
      runEl.hidden = true;
      resEl.hidden = false;
      renderExamResult();
      return;
    }

    setupEl.hidden = true;
    runEl.hidden = false;
    resEl.hidden = true;

    const answeredCount = Object.keys(exam.answers).length;
    $("#exam-title-live").textContent = exam.title;
    $("#exam-answered-count").textContent = `Đã làm: ${answeredCount} / ${exam.items.length}`;
    updateExamTimerUI();

    const q = exam.items[exam.index];
    const chosen = exam.answers[q.stt];
    const isFlagged = exam.flagged.has(q.stt);

    const optsHtml = LETTERS.map((L) => `
      <button type="button" class="option-btn ${chosen === L ? "is-selected" : ""}" data-exam-pick="${L}">
        <span class="opt-letter" aria-hidden="true">${L}</span>
        <span class="opt-body">${esc(q.o[L])}</span>
      </button>
    `).join("");

    const stage = $("#exam-question-stage");
    stage.innerHTML = `
      <article class="question-card">
        <div class="q-header">
          <div class="q-badges">
            <span class="badge badge-brand">Câu ${exam.index + 1} / ${exam.items.length}</span>
            <span class="badge badge-neutral">Mã ngân hàng: #${q.stt}</span>
          </div>
          <button type="button" class="btn btn-sm" id="btn-flag-exam" aria-pressed="${isFlagged}">
            ${isFlagged ? "⚑ Đã đánh dấu xem lại" : "⚐ Đánh dấu xem lại"}
          </button>
        </div>

        <p class="q-text">${esc(q.q)}</p>
        <div class="options-list">${optsHtml}</div>

        <div class="q-footer">
          <button type="button" class="btn" id="btn-exam-prev" ${exam.index === 0 ? "disabled" : ""}>← Câu trước</button>
          <span class="q-counter">${exam.index + 1} / ${exam.items.length}</span>
          <button type="button" class="btn btn-primary" id="btn-exam-next" ${exam.index >= exam.items.length - 1 ? "disabled" : ""}>Câu tiếp →</button>
        </div>
      </article>
    `;

    $$("[data-exam-pick]", stage).forEach((btn) => {
      btn.addEventListener("click", () => {
        exam.answers[q.stt] = btn.dataset.examPick;
        renderExamScreen();
      });
    });

    $("#btn-flag-exam").addEventListener("click", () => {
      if (exam.flagged.has(q.stt)) exam.flagged.delete(q.stt);
      else exam.flagged.add(q.stt);
      renderExamScreen();
    });

    $("#btn-exam-prev").addEventListener("click", () => {
      if (exam.index > 0) { exam.index--; renderExamScreen(); }
    });

    $("#btn-exam-next").addEventListener("click", () => {
      if (exam.index < exam.items.length - 1) { exam.index++; renderExamScreen(); }
    });
  }

  function finalizeExam() {
    if (!exam || exam.finished) return;
    if (exam.timerId) clearInterval(exam.timerId);
    exam.finished = true;

    let correct = 0;
    for (const q of exam.items) {
      const chosen = exam.answers[q.stt];
      const ok = chosen === q.a;
      if (ok) correct++;
      recordAnswer(q.stt, ok);
    }

    const total = exam.items.length;
    const pct = Math.round((correct / total) * 100);
    const { rank, passed } = classifyExamScore(pct);
    exam.summary = { correct, total, pct, rank, passed };

    progress.history.unshift({
      date: new Date().toLocaleString("vi-VN"),
      title: exam.title,
      score: correct,
      total,
      pct,
      rank,
      passed,
    });
    progress.history = progress.history.slice(0, 12);
    saveProgress();

    announce(`Kết quả thi: ${correct} trên ${total} câu, ${pct} phần trăm, ${rank}`);
    renderExamScreen();
  }

  function renderExamResult() {
    const resEl = $("#exam-result");
    const { correct, total, pct, rank, passed } = exam.summary;
    const wrongCount = total - correct;
    const list = exam.reviewFilter === "wrong"
      ? exam.items.filter((q) => exam.answers[q.stt] !== q.a)
      : exam.items;

    const reviewCards = list.map((q) => {
      const chosen = exam.answers[q.stt];
      const ok = chosen === q.a;
      return `
        <article class="search-item">
          <div class="q-header" style="margin-bottom:6px">
            <div class="q-badges">
              <span class="badge ${ok ? "badge-ok" : "badge-err"}">${ok ? "Đúng" : (chosen ? `Sai (chọn ${chosen})` : "Bỏ trống")}</span>
              <span class="badge badge-neutral">Câu #${q.stt}</span>
              ${q.n ? '<span class="badge badge-warn">Mới 2026</span>' : ""}
            </div>
            <strong style="color:var(--ok)">Đáp án: ${q.a}</strong>
          </div>
          <p style="margin:0;font-weight:700">${esc(q.q)}</p>
          <ul class="search-opts">
            ${LETTERS.map((L) => {
              const isAns = L === q.a;
              const isBad = !ok && chosen === L;
              const style = isBad ? 'style="color:var(--err);text-decoration:line-through"' : "";
              return `<li class="${isAns ? "ans" : ""}" ${style}>${L}: ${esc(q.o[L])}</li>`;
            }).join("")}
          </ul>
          ${q.note ? `<div class="feedback-box note" style="margin-top:8px">${esc(q.note)}</div>` : ""}
        </article>
      `;
    }).join("");

    resEl.innerHTML = `
      <div class="result-banner ${passed ? "" : "fail"}">
        <span class="badge ${passed ? "badge-ok" : "badge-err"}">${passed ? "ĐẠT YÊU CẦU" : "CHƯA ĐẠT (< 50%)"}</span>
        <div class="result-score">${correct} / ${total} (${pct}%)</div>
        <div style="font-weight:800;font-size:1.05rem;margin-bottom:14px">Xếp loại: ${esc(rank)}</div>
        <div class="toolbar" style="justify-content:center">
          <button type="button" class="btn btn-primary" id="btn-retry-exam">Thi lại đề mới</button>
          <button type="button" class="btn" id="btn-exit-exam">Chọn bộ đề khác</button>
          ${wrongCount > 0 ? `<button type="button" class="btn" id="btn-study-wrong-now">Ôn ngay ${wrongCount} câu sai</button>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="section-head" style="margin-bottom:0">
          <h2 class="section-title">Chi tiết bài làm</h2>
          <div class="segmented" role="group" aria-label="Lọc câu xem lại">
            <button type="button" id="rev-all" aria-pressed="${exam.reviewFilter === "all"}">Tất cả (${total})</button>
            <button type="button" id="rev-wrong" aria-pressed="${exam.reviewFilter === "wrong"}">Câu sai (${wrongCount})</button>
          </div>
        </div>
      </div>

      <div>${reviewCards || '<div class="card empty-state">Xuất sắc! Bạn không sai câu nào trong đề này.</div>'}</div>
    `;

    $("#btn-retry-exam").addEventListener("click", () => startMockExam(exam.presetKey));
    $("#btn-exit-exam").addEventListener("click", () => { exam = null; renderExamScreen(); });
    $("#btn-study-wrong-now")?.addEventListener("click", () => openStudyDeck("wrong"));
    $("#rev-all").addEventListener("click", () => { exam.reviewFilter = "all"; renderExamResult(); });
    $("#rev-wrong").addEventListener("click", () => { exam.reviewFilter = "wrong"; renderExamResult(); });
  }

  function renderExamHistory() {
    const card = $("#exam-history-card");
    const list = $("#exam-history-list");
    if (!progress.history.length) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    list.innerHTML = progress.history.map((h) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">
        <div>
          <div style="font-weight:700">${esc(h.title)}</div>
          <div class="section-hint">${esc(h.date)}</div>
        </div>
        <div style="text-align:right">
          <div style="font-weight:800;color:${h.passed ? "var(--ok)" : "var(--err)"}">${h.score}/${h.total} (${h.pct}%)</div>
          <span class="badge ${h.passed ? "badge-ok" : "badge-err"}">${esc(h.rank)}</span>
        </div>
      </div>
    `).join("");
  }

  $$("[data-start-exam]").forEach((btn) => {
    btn.addEventListener("click", () => startMockExam(btn.dataset.startExam));
  });

  $("#btn-open-exam-grid").addEventListener("click", () => openNavigator("exam"));

  const dlgSubmit = $("#dlg-submit");
  $("#btn-finish-exam").addEventListener("click", () => {
    if (!exam) return;
    const done = Object.keys(exam.answers).length;
    const left = exam.items.length - done;
    $("#dlg-submit-msg").textContent = left > 0
      ? `Bạn đã làm ${done}/${exam.items.length} câu (còn ${left} câu chưa chọn). Bạn có chắc chắn muốn nộp bài ngay không?`
      : `Bạn đã hoàn thành đủ ${done}/${exam.items.length} câu. Nộp bài để xem điểm và lời giải chi tiết?`;
    dlgSubmit.showModal();
  });

  dlgSubmit.addEventListener("close", () => {
    const val = dlgSubmit.returnValue;
    dlgSubmit.returnValue = "";
    if (val === "confirm") finalizeExam();
  });

  // ---------- SEARCH VIEW ----------
  let searchFilter = "all";
  let searchQuery = "";
  let searchLimit = 40;

  function highlightMatch(text, rawQuery) {
    const safe = esc(text);
    const q = rawQuery.trim();
    if (!q || q.length < 2) return safe;
    const normText = stripVN(text);
    const normQ = stripVN(q);
    const idx = normText.indexOf(normQ);
    if (idx === -1) return safe;
    return esc(text.slice(0, idx)) + "<mark>" + esc(text.slice(idx, idx + q.length)) + "</mark>" + esc(text.slice(idx + q.length));
  }

  function renderSearch() {
    const w = wrongSet();
    const b = bookmarkSet();
    const qNorm = stripVN(searchQuery.trim());

    let list = QUESTIONS;
    if (searchFilter === "new2026") list = list.filter((x) => x.n);
    else if (searchFilter === "changed") list = list.filter((x) => x.c);
    else if (searchFilter === "wrong") list = list.filter((x) => w.has(x.stt));
    else if (searchFilter === "bookmarks") list = list.filter((x) => b.has(x.stt));

    if (qNorm) {
      // Allow searching by question number like "32" or "cau 387"
      const numMatch = qNorm.match(/^(?:cau\s*)?(\d{1,3})$/);
      if (numMatch) {
        const target = Number(numMatch[1]);
        list = list.filter((x) => x.stt === target || stripVN(x.q).includes(qNorm) || Object.values(x.o).some((v) => stripVN(v).includes(qNorm)));
      } else {
        list = list.filter((x) => {
          const hay = stripVN(`${x.q} ${x.o.A} ${x.o.B} ${x.o.C} ${x.o.D} ${x.note}`);
          return hay.includes(qNorm);
        });
      }
    }

    $("#search-count-label").textContent = `Tìm thấy ${list.length} câu`;
    const container = $("#search-results");
    if (!list.length) {
      container.innerHTML = `<div class="card empty-state">Không tìm thấy câu hỏi nào khớp với từ khóa "${esc(searchQuery)}".</div>`;
      return;
    }

    const slice = list.slice(0, searchLimit);
    container.innerHTML = slice.map((q) => {
      const starred = b.has(q.stt);
      return `
        <article class="search-item">
          <div class="q-header" style="margin-bottom:6px">
            <div class="q-badges">
              <span class="badge badge-brand">Câu ${q.stt}</span>
              ${q.n ? '<span class="badge badge-warn">Mới 2026</span>' : ""}
              ${q.c ? '<span class="badge badge-err">Đổi đáp án</span>' : ""}
            </div>
            <div class="toolbar">
              <strong style="color:var(--ok)">Đáp án: ${q.a}</strong>
              <button type="button" class="btn btn-sm" data-search-star="${q.stt}" aria-pressed="${starred}">
                ${starred ? "★" : "☆"}
              </button>
            </div>
          </div>
          <p style="margin:0;font-weight:700">${highlightMatch(q.q, searchQuery)}</p>
          <ul class="search-opts">
            ${LETTERS.map((L) => `<li class="${L === q.a ? "ans" : ""}">${L}: ${highlightMatch(q.o[L], searchQuery)}</li>`).join("")}
          </ul>
          ${q.note ? `<div class="feedback-box note" style="margin-top:8px">${esc(q.note)}</div>` : ""}
        </article>
      `;
    }).join("") + (list.length > searchLimit ? `
      <div style="text-align:center;margin-top:14px">
        <button type="button" class="btn" id="btn-load-more-search">Xem thêm (${list.length - searchLimit} câu nữa)</button>
      </div>
    ` : "");

    $$("[data-search-star]", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        toggleBookmark(Number(btn.dataset.searchStar));
        renderSearch();
      });
    });

    $("#btn-load-more-search")?.addEventListener("click", () => {
      searchLimit += 50;
      renderSearch();
    });
  }

  let searchDebounce = null;
  $("#search-input").addEventListener("input", (e) => {
    searchQuery = e.target.value;
    searchLimit = 40;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(renderSearch, 120);
  });

  $$("[data-quick-kw]").forEach((chip) => {
    chip.addEventListener("click", () => {
      searchQuery = chip.dataset.quickKw;
      $("#search-input").value = searchQuery;
      searchLimit = 40;
      renderSearch();
    });
  });

  $$("[data-sfilter]").forEach((chip) => {
    chip.addEventListener("click", () => {
      searchFilter = chip.dataset.sfilter;
      searchLimit = 40;
      $$("[data-sfilter]").forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      renderSearch();
    });
  });

  // ---------- QUESTION NAVIGATOR DIALOG ----------
  const dlgNav = $("#dlg-navigator");
  $("#btn-close-nav").addEventListener("click", () => dlgNav.close());

  function openNavigator(context) {
    const grid = $("#nav-palette-grid");
    const m = masteredSet();
    const w = wrongSet();
    const b = bookmarkSet();

    if (context === "study") {
      $("#dlg-nav-title").textContent = `Danh sách câu (${study.items.length} câu)`;
      grid.innerHTML = study.items.map((q, idx) => {
        let cls = "pal-btn";
        if (idx === study.index) cls += " current";
        if (m.has(q.stt)) cls += " ok";
        else if (w.has(q.stt)) cls += " err";
        if (b.has(q.stt)) cls += " flagged";
        return `<button type="button" class="${cls}" data-nav-idx="${idx}">${q.stt}</button>`;
      }).join("");
      $$("[data-nav-idx]", grid).forEach((btn) => {
        btn.addEventListener("click", () => {
          study.index = Number(btn.dataset.navIdx);
          progress.lastStt = study.items[study.index].stt;
          saveProgress();
          dlgNav.close();
          renderStudy();
        });
      });
    } else if (context === "exam" && exam) {
      $("#dlg-nav-title").textContent = `Bảng câu thi (${Object.keys(exam.answers).length}/${exam.items.length} đã làm)`;
      grid.innerHTML = exam.items.map((q, idx) => {
        let cls = "pal-btn";
        if (idx === exam.index) cls += " current";
        if (exam.answers[q.stt]) cls += " answered";
        if (exam.flagged.has(q.stt)) cls += " flagged";
        return `<button type="button" class="${cls}" data-nav-idx="${idx}">${idx + 1}</button>`;
      }).join("");
      $$("[data-nav-idx]", grid).forEach((btn) => {
        btn.addEventListener("click", () => {
          exam.index = Number(btn.dataset.navIdx);
          dlgNav.close();
          renderExamScreen();
        });
      });
    }
    dlgNav.showModal();
  }

  // ---------- SETTINGS DIALOG (Theme + Font Size + Reset) ----------
  const dlgSettings = $("#dlg-settings");
  const dlgReset = $("#dlg-reset");

  function syncSettingsUI() {
    let theme = "system";
    let font = "md";
    try {
      theme = localStorage.getItem("color-scheme") || "system";
      font = localStorage.getItem("odt_font") || "md";
    } catch (_) {}

    $$("[data-set-theme]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.setTheme === theme));
    });
    $$("[data-set-font]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.setFont === font));
    });
  }

  function applyTheme(val) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (val === "light" || val === "dark") {
      meta.content = val;
      try { localStorage.setItem("color-scheme", val); } catch (_) {}
    } else {
      meta.content = "light dark";
      try { localStorage.removeItem("color-scheme"); } catch (_) {}
    }
    syncSettingsUI();
  }

  function applyFont(val) {
    document.documentElement.setAttribute("data-font", val);
    try { localStorage.setItem("odt_font", val); } catch (_) {}
    syncSettingsUI();
  }

  $("#btn-open-settings").addEventListener("click", () => {
    syncSettingsUI();
    dlgSettings.showModal();
  });
  $("#btn-close-settings").addEventListener("click", () => dlgSettings.close());

  $$("[data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.setTheme));
  });
  $$("[data-set-font]").forEach((btn) => {
    btn.addEventListener("click", () => applyFont(btn.dataset.setFont));
  });

  $("#btn-ask-reset").addEventListener("click", () => {
    dlgSettings.close();
    dlgReset.showModal();
  });

  dlgReset.addEventListener("close", () => {
    const val = dlgReset.returnValue;
    dlgReset.returnValue = "";
    if (val === "reset") {
      progress = defaultState();
      saveProgress();
      study.picked = {};
      exam = null;
      announce("Đã đặt lại toàn bộ tiến độ ôn tập.");
      switchView("home");
    }
  });

  // Sync color-scheme across browser tabs (modern-web-guidance)
  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme") {
      document.querySelector('meta[name="color-scheme"]').content = e.newValue || "light dark";
      syncSettingsUI();
    }
  });

  // Fallback light-dismiss for browsers lacking <dialog closedby="any"> (Safari)
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of $$('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener("pointerup", (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    }
  }

  // ---------- KEYBOARD SHORTCUTS (Desktop study & exam) ----------
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;

    if (activeView === "study") {
      if (e.key === "ArrowLeft") $("#btn-prev-q")?.click();
      else if (e.key === "ArrowRight") $("#btn-next-q")?.click();
      else {
        const map = { "1": "A", "2": "B", "3": "C", "4": "D", a: "A", b: "B", c: "C", d: "D" };
        const letter = map[e.key.toLowerCase()];
        if (letter) $(`[data-pick="${letter}"]`)?.click();
      }
    } else if (activeView === "exam" && exam && !exam.finished) {
      if (e.key === "ArrowLeft") $("#btn-exam-prev")?.click();
      else if (e.key === "ArrowRight") $("#btn-exam-next")?.click();
      else {
        const map = { "1": "A", "2": "B", "3": "C", "4": "D", a: "A", b: "B", c: "C", d: "D" };
        const letter = map[e.key.toLowerCase()];
        if (letter) $(`[data-exam-pick="${letter}"]`)?.click();
      }
    }
  });

  // ---------- PWA Service Worker ----------
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  // Initial render
  if (!document.documentElement.getAttribute("data-font")) {
    document.documentElement.setAttribute("data-font", "md");
  }
  renderHome();
})();
