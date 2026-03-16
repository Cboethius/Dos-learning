const DAYS_INDEX_PATH = './content/days.json';

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
    } else node.setAttribute(k, String(v));
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function slugify(s) {
  return String(s)
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function pad3(n) {
  const x = String(n);
  if (x.length >= 3) return x;
  return '0'.repeat(3 - x.length) + x;
}

function storageKey(...parts) {
  return ['dosLearning', ...parts].join(':');
}

function getJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function setJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function fetchJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return await res.json();
}

const resourceExistsCache = new Map();
async function resourceExists(url) {
  if (!url) return false;
  const normalized = encodeURI(url);
  if (resourceExistsCache.has(normalized)) return resourceExistsCache.get(normalized);
  const p = (async () => {
    try {
      const res = await fetch(normalized, { method: 'HEAD', cache: 'no-cache' });
      if (res.ok) return true;
      // Some static servers may not support HEAD; fall back to a lightweight GET.
      const res2 = await fetch(normalized, { method: 'GET', cache: 'no-cache' });
      return res2.ok;
    } catch {
      return false;
    }
  })();
  resourceExistsCache.set(normalized, p);
  return p;
}

function asUrl(url) {
  return url ? encodeURI(url) : url;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

let _imageModal = null;
function getImageModal() {
  if (_imageModal) return _imageModal;
  const backdrop = el('div', { id: 'imageModal', class: 'imageModal hidden', role: 'dialog', 'aria-modal': 'true' });
  const title = el('div', { class: 'imageModalTitle', id: 'imageModalTitle' }, 'Image');
  const closeBtn = el('button', { class: 'imageModalClose', type: 'button', 'aria-label': 'Close image' }, 'Close');
  const top = el('div', { class: 'imageModalTop' }, [title, closeBtn]);
  const img = el('img', { class: 'imageModalImg', alt: '' });
  const body = el('div', { class: 'imageModalBody' }, [img]);
  const caption = el('div', { class: 'imageModalCaption', id: 'imageModalCaption' }, '');
  const content = el('div', { class: 'imageModalContent', 'aria-labelledby': 'imageModalTitle' }, [top, body, caption]);
  backdrop.appendChild(content);
  document.body.appendChild(backdrop);

  function close() {
    backdrop.classList.add('hidden');
    img.removeAttribute('src');
    img.style.maxHeight = '';
    content.style.width = '';
  }
  function open(src, cap, opts = {}) {
    title.textContent = cap ? String(cap).slice(0, 120) : 'Image';
    caption.textContent = cap ? String(cap) : '';
    img.setAttribute('src', asUrl(src));
    img.setAttribute('alt', cap ? String(cap) : 'Image');

    // Size the modal to ~2x the on-page thumbnail size (clamped to viewport).
    // This matches "make it twice as big" without going full-screen.
    const vw = window.innerWidth || 1200;
    const vh = window.innerHeight || 800;
    const baseW = Number.isFinite(opts.baseW) ? opts.baseW : 360;
    const baseH = Number.isFinite(opts.baseH) ? opts.baseH : 220;
    const targetW = clamp(baseW * 2, 420, vw * 0.92);
    const targetMaxH = clamp(baseH * 2, 260, vh * 0.78);
    content.style.width = `${Math.round(targetW)}px`;
    img.style.maxHeight = `${Math.round(targetMaxH)}px`;

    backdrop.classList.remove('hidden');
    closeBtn.focus();
  }

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) close();
  });

  _imageModal = { open, close };
  return _imageModal;
}

let _celebrateModal = null;
function getCelebrateModal() {
  if (_celebrateModal) return _celebrateModal;

  const backdrop = el('div', { id: 'celebrateModal', class: 'celebrateModal hidden', role: 'dialog', 'aria-modal': 'true' });
  const title = el('div', { class: 'celebrateTitle', id: 'celebrateTitle' }, 'Congrats');
  const closeBtn = el('button', { class: 'celebrateClose', type: 'button', 'aria-label': 'Close celebration' }, 'Close');
  const top = el('div', { class: 'celebrateTop' }, [title, closeBtn]);

  const confetti = el('div', { class: 'confetti', 'aria-hidden': 'true' }, []);
  const big = el('div', { class: 'celebrateBig' }, 'Well done!');
  const sub = el('p', { class: 'celebrateSub', id: 'celebrateSub' }, '');
  const actions = el('div', { class: 'row' }, []);
  const body = el('div', { class: 'celebrateBody', 'aria-labelledby': 'celebrateTitle' }, [big, sub, actions]);

  const card = el('div', { class: 'celebrateCard' }, [confetti, top, body]);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);

  let _onDone = null;
  let _confettiTimer = null;

  function clearConfetti() {
    confetti.textContent = '';
    if (_confettiTimer) {
      window.clearTimeout(_confettiTimer);
      _confettiTimer = null;
    }
  }

  function close() {
    backdrop.classList.add('hidden');
    clearConfetti();
    const cb = _onDone;
    _onDone = null;
    if (typeof cb === 'function') cb();
  }

  function open(opts = {}) {
    const {
      heading = 'Well done!',
      message = '',
      primaryLabel = 'Back to topics',
      onDone = null,
      secondary = null,
    } = opts;

    title.textContent = 'Congratulations';
    big.textContent = heading;
    sub.textContent = message;
    actions.textContent = '';
    _onDone = onDone;

    const primaryBtn = el('button', { class: 'button', type: 'button', onclick: close }, primaryLabel);
    actions.appendChild(primaryBtn);

    if (secondary && secondary.label && typeof secondary.onClick === 'function') {
      actions.appendChild(el('button', {
        class: 'button buttonSecondary',
        type: 'button',
        onclick: () => secondary.onClick(),
      }, secondary.label));
    }

    clearConfetti();
    const w = window.innerWidth || 1200;
    const count = clamp(Math.floor(w / 22), 28, 60);
    for (let i = 0; i < count; i++) {
      const hue = (200 + Math.floor(Math.random() * 160)) % 360;
      const x = Math.floor(Math.random() * 100);
      const delay = Math.floor(Math.random() * 180);
      const dur = 1200 + Math.floor(Math.random() * 700);
      const rw = 8 + Math.floor(Math.random() * 8);
      const rh = 10 + Math.floor(Math.random() * 10);
      const rot = Math.floor(Math.random() * 360);
      const piece = el('div', { class: 'confettiPiece' });
      piece.style.setProperty('--hue', String(hue));
      piece.style.setProperty('--x', `${x}vw`);
      piece.style.setProperty('--delay', `${delay}ms`);
      piece.style.setProperty('--dur', `${dur}ms`);
      piece.style.setProperty('--w', `${rw}px`);
      piece.style.setProperty('--h', `${rh}px`);
      piece.style.setProperty('--r', `${rot}deg`);
      confetti.appendChild(piece);
    }
    _confettiTimer = window.setTimeout(() => {
      clearConfetti();
    }, 2600);

    backdrop.classList.remove('hidden');
    closeBtn.focus();
  }

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) close();
  });

  _celebrateModal = { open, close };
  return _celebrateModal;
}

function isImageUrl(url) {
  return typeof url === 'string' && /\.(png|jpe?g|gif|webp)(\?.*)?$/i.test(url);
}

const state = {
  daysIndex: null,
  daysById: new Map(),
};

async function loadDaysIndex() {
  if (state.daysIndex) return state.daysIndex;
  const idx = await fetchJSON(DAYS_INDEX_PATH);
  state.daysIndex = idx;
  return idx;
}

async function loadDay(dayId) {
  if (state.daysById.has(dayId)) return state.daysById.get(dayId);
  const idx = await loadDaysIndex();
  const day = (idx.days || []).find(d => d.id === dayId);
  if (!day) throw new Error(`Unknown day: ${dayId}`);
  const dayData = await fetchJSON(day.contentPath);
  state.daysById.set(dayId, dayData);
  return dayData;
}

function setBreadcrumbs(items) {
  const bc = document.getElementById('breadcrumbs');
  bc.textContent = '';
  const parts = items.map((it, i) => {
    const a = el('a', { class: 'link', href: it.href }, it.label);
    const wrap = el('span', {}, [a]);
    if (i < items.length - 1) wrap.appendChild(document.createTextNode(' / '));
    return wrap;
  });
  for (const p of parts) bc.appendChild(p);
}

function topicProgress(dayId) {
  return getJSON(storageKey('progress_v2', dayId), {
    completedTopicIds: [],
    unlockedTopicIds: [],
    unlockedChaptersByTopicId: {},
    topicQuizzesByTopicId: {},
    miniQuizzesByTopicId: {}
  });
}

function saveTopicProgress(dayId, progress) {
  setJSON(storageKey('progress_v2', dayId), progress);
}

function ensureUnlockedTopics(dayId, day) {
  const p = topicProgress(dayId);
  const topicIds = (day.topics || []).map(t => t.id);
  const firstId = (day.topics || []).find(t => t.unlockByDefault)?.id || topicIds[0] || null;

  let unlocked = Array.isArray(p.unlockedTopicIds) ? p.unlockedTopicIds.slice() : [];
  unlocked = unlocked.filter(id => topicIds.includes(id));
  if (firstId && unlocked.length === 0) unlocked = [firstId];

  if (JSON.stringify(unlocked) !== JSON.stringify(p.unlockedTopicIds || [])) {
    p.unlockedTopicIds = unlocked;
    saveTopicProgress(dayId, p);
  }
  return p;
}

function isTopicUnlocked(progress, topicId) {
  return Array.isArray(progress.unlockedTopicIds) && progress.unlockedTopicIds.includes(topicId);
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickRandomDistinct(arr, n) {
  const copy = arr.slice();
  shuffleInPlace(copy);
  return copy.slice(0, Math.max(0, Math.min(n, copy.length)));
}

function normalizeQuizFromBank(bank) {
  if (!bank || !Array.isArray(bank.questions)) return null;
  const count = typeof bank.questionCount === 'number' ? bank.questionCount : Math.min(5, bank.questions.length);
  const picked = pickRandomDistinct(bank.questions, count);

  const questions = picked.map((q, idx) => {
    const wrong = Array.isArray(q.wrong) ? q.wrong : [];
    const optionsRaw = [q.correct, ...wrong].filter(Boolean).slice(0, 4);
    while (optionsRaw.length < 4) optionsRaw.push(`Option ${optionsRaw.length + 1}`);
    shuffleInPlace(optionsRaw);
    const optionObjs = optionsRaw.map((label, i) => ({ id: String.fromCharCode(97 + i), label }));
    const correctIdx = optionsRaw.findIndex(x => x === q.correct);
    const correctOptionId = optionObjs[Math.max(0, correctIdx)].id;
    return {
      id: q.id || `q${idx + 1}`,
      prompt: q.prompt,
      options: optionObjs,
      correctOptionId,
      explanation: q.explanation || null,
    };
  });

  return {
    title: bank.title || 'Quiz',
    description: bank.description || null,
    questions,
  };
}

function normalizeQuizFromStatic(quiz) {
  if (!quiz || !Array.isArray(quiz.questions)) return null;
  const questions = quiz.questions.map(q => {
    const opts0 = Array.isArray(q.options) ? q.options.map(o => ({ ...o })) : [];
    const correctId = q.correctOptionId;
    shuffleInPlace(opts0);
    const remapped = opts0.map((o, i) => ({ id: String.fromCharCode(97 + i), label: o.label }));
    const correctLabel = opts0.find(o => o.id === correctId)?.label;
    const newCorrectIdx = remapped.findIndex(o => o.label === correctLabel);
    const newCorrect = remapped[Math.max(0, newCorrectIdx)].id;
    return { ...q, options: remapped, correctOptionId: newCorrect };
  });
  shuffleInPlace(questions);
  return { ...quiz, questions };
}

function getTopicQuizVariant(topic) {
  if (topic.quizBank) return normalizeQuizFromBank(topic.quizBank);
  if (topic.quiz) return normalizeQuizFromStatic(topic.quiz);
  return null;
}

function pct(correct, total) {
  if (!total) return 0;
  return Math.round((correct / total) * 100);
}

function getMiniQuizState(progress, topicId, chapterIdx) {
  const byTopic = (progress.miniQuizzesByTopicId && typeof progress.miniQuizzesByTopicId === 'object')
    ? progress.miniQuizzesByTopicId
    : {};
  const byChapter = (byTopic[topicId] && typeof byTopic[topicId] === 'object')
    ? byTopic[topicId]
    : {};
  return byChapter[String(chapterIdx)] || null;
}

function areAllMiniQuizzesPassed(progress, topic) {
  const secs = Array.isArray(topic.lessonSections) ? topic.lessonSections : [];
  for (let i = 0; i < secs.length; i++) {
    if (!secs[i]?.miniQuizBank) continue;
    const st = getMiniQuizState(progress, topic.id, i);
    if (!st?.passed) return false;
  }
  return true;
}

function computeOverallProgress(daysIndex) {
  const days = daysIndex.days || [];
  let totalTopics = 0;
  let completed = 0;
  for (const d of days) {
    const p = topicProgress(d.id);
    const plannedTopics = d.topicCount ?? null;
    if (typeof plannedTopics === 'number') totalTopics += plannedTopics;
    if (Array.isArray(p.completedTopicIds)) completed += p.completedTopicIds.length;
  }
  return { totalTopics, completed };
}

async function renderSidebar() {
  const idx = await loadDaysIndex();
  const daysNav = document.getElementById('daysNav');
  daysNav.textContent = '';
  for (const day of idx.days || []) {
    const href = `#/day/${encodeURIComponent(day.id)}`;
    const p = topicProgress(day.id);
    const doneCount = new Set(p.completedTopicIds || []).size;
    const plannedTopics = typeof day.topicCount === 'number' ? day.topicCount : null;
    const isComplete = typeof plannedTopics === 'number' && plannedTopics > 0 && doneCount >= plannedTopics;

    const a = el('a', { class: `navItem${isComplete ? ' navItemComplete' : ''}`, href }, [
      el('div', { class: 'navItemTitle' }, day.title ?? day.id),
      el('div', { class: 'navItemMeta' }, isComplete
        ? 'Completed'
        : (day.summary ?? '')
      ),
      plannedTopics ? el('div', { class: 'navItemMeta' }, `Topics: ${Math.min(doneCount, plannedTopics)}/${plannedTopics}`) : null,
    ]);
    daysNav.appendChild(a);
  }

  const { totalTopics, completed } = computeOverallProgress(idx);
  const pct = totalTopics > 0 ? Math.round((completed / totalTopics) * 100) : 0;
  const progressSummary = document.getElementById('progressSummary');
  progressSummary.innerHTML = '';
  progressSummary.appendChild(el('div', {}, [`Topics completed: `, el('strong', {}, `${completed}`)]));
  progressSummary.appendChild(el('div', {}, [`Topics planned: `, el('strong', {}, `${totalTopics || '—'}`)]));
  progressSummary.appendChild(el('div', {}, [`Completion: `, el('strong', {}, `${pct}%`)]));
  progressSummary.appendChild(el('div', { class: 'subtle' }, 'Progress is stored locally in your browser.'));
}

function markActiveNav() {
  const daysNav = document.getElementById('daysNav');
  const links = Array.from(daysNav.querySelectorAll('a.navItem'));
  const hash = location.hash || '#/';
  for (const a of links) {
    const active = hash.startsWith(a.getAttribute('href'));
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function parseRoute() {
  const hash = (location.hash || '#/').replace(/^#/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'day' && parts[1]) {
    const dayId = decodeURIComponent(parts[1]);
    if (parts.length === 2) return { name: 'day', dayId };
    if (parts[2] === 'topic' && parts[3]) {
      const topicSlug = decodeURIComponent(parts[3]);
      if (parts[4] === 'quiz') return { name: 'topicQuiz', dayId, topicSlug };
      if (parts[4] === 'chapter' && parts[5]) {
        const n = Number.parseInt(decodeURIComponent(parts[5]), 10);
        return { name: 'topic', dayId, topicSlug, chapter: Number.isFinite(n) && n > 0 ? n : 1 };
      }
      return { name: 'topic', dayId, topicSlug, chapter: 1 };
    }
  }
  return { name: 'notFound' };
}

function viewRoot() {
  return document.getElementById('view');
}

function renderNotFound() {
  setBreadcrumbs([{ label: 'Home', href: '#/' }, { label: 'Not found', href: '#/' }]);
  const v = viewRoot();
  v.textContent = '';
  v.appendChild(el('div', { class: 'h1' }, 'Not found'));
  v.appendChild(el('p', { class: 'subtle' }, 'That page does not exist.'));
}

async function renderHome() {
  const idx = await loadDaysIndex();
  setBreadcrumbs([]);
  const v = viewRoot();
  v.textContent = '';

  v.appendChild(el('div', { class: 'h1' }, 'Welcome'));
  v.appendChild(el('p', { class: 'subtle' }, 'Welcome to the DOS Learning Platform. This course is organized into days and short topics, designed to help you learn the workflow step-by-step.'));

  v.appendChild(el('div', { class: 'cards' }, [
    el('div', { class: 'card span6' }, [
      el('div', { class: 'cardTitle' }, 'How to use this course'),
      el('ul', { class: 'keyPoints' }, [
        el('li', {}, 'Select a day from the left-side menu.'),
        el('li', {}, 'Open each topic and read the lesson notes and key points.'),
        el('li', {}, 'Complete the practice checklist to reinforce what you learned.'),
        el('li', {}, 'Take the short quiz at the end of each topic to mark it completed.'),
      ]),
    ]),
    el('div', { class: 'card span6' }, [
      el('div', { class: 'cardTitle' }, 'Tips'),
      el('ul', { class: 'keyPoints' }, [
        el('li', {}, 'Go in order: topics are designed to build on each other.'),
        el('li', {}, 'Use the day “Study guide” to review key concepts before the topic quizzes.'),
        el('li', {}, 'If a slide deck is linked, you can open it in a new tab for reference while you study.'),
      ]),
      (idx.days || []).length
        ? el('div', { class: 'cardMeta' }, `Training currently includes ${idx.days.length} day(s).`)
        : null,
    ]),
  ]));
}

async function renderDay(dayId) {
  const idx = await loadDaysIndex();
  const dayMeta = (idx.days || []).find(d => d.id === dayId);
  const day = await loadDay(dayId);
  setBreadcrumbs([{ label: 'Home', href: '#/' }, { label: day.title ?? dayMeta?.title ?? dayId, href: `#/day/${encodeURIComponent(dayId)}` }]);

  const v = viewRoot();
  v.textContent = '';

  v.appendChild(el('div', { class: 'h1' }, day.title ?? dayMeta?.title ?? dayId));
  if (day.description) v.appendChild(el('p', { class: 'subtle' }, day.description));

  const p = ensureUnlockedTopics(dayId, day);
  const topics = day.topics || [];
  const completed = new Set(p.completedTopicIds || []);

  // If a day is structured as a single multi-chapter topic, present chapters directly
  // so learners don't have to go through an extra "topic" layer.
  if (
    topics.length === 1 &&
    Array.isArray(topics[0]?.lessonSections) &&
    topics[0].lessonSections.length > 1
  ) {
    const t = topics[0];
    const slug = t.slug || slugify(t.title || t.id);
    const isDone = completed.has(t.id);
    const chapters = t.lessonSections;
    const unlockedMap = (p.unlockedChaptersByTopicId && typeof p.unlockedChaptersByTopicId === 'object')
      ? p.unlockedChaptersByTopicId
      : {};
    const unlockedIdx = Math.max(0, Number.isFinite(Number(unlockedMap[t.id])) ? Number(unlockedMap[t.id]) : 0);

    v.appendChild(el('div', { class: 'cards' }, [
      el('div', { class: 'card' }, [
        el('div', { class: 'cardTitle' }, 'Chapters'),
        el('div', { class: 'cardMeta' }, 'Start at Chapter 1. Use “Next chapter” to unlock the next one.'),
        el('div', { class: 'row' }, [
          el('span', { class: 'pill' }, isDone ? 'Topic status: Completed' : 'Topic status: Not completed'),
          t.estimatedMinutes ? el('span', { class: 'pill' }, `${t.estimatedMinutes} min`) : null,
          el('a', { class: 'button', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(slug)}/chapter/1` }, 'Start Chapter 1'),
        ]),
        el('div', { class: 'divider' }),
        el('ul', { class: 'keyPoints' }, chapters.map((sec, i) => {
          const isUnlocked = i <= unlockedIdx;
          const href = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(slug)}/chapter/${i + 1}`;
          const title = sec?.title || `Chapter ${i + 1}`;
          return el('li', {}, [
            el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;width:100%;' }, [
              isUnlocked
                ? el('a', { class: 'link', href, style: 'font-weight:650;' }, title)
                : el('span', { style: 'color: var(--muted);' }, title),
              isUnlocked
                ? el('span', { class: 'pill' }, 'Unlocked')
                : el('span', { class: 'pill', style: 'opacity:0.6;' }, 'Locked'),
            ]),
          ]);
        })),
      ]),
    ]));
  } else {
    const cards = el('div', { class: 'cards' });
    for (const t of topics) {
      const slug = t.slug || slugify(t.title || t.id);
      const isDone = completed.has(t.id);
      const isUnlocked = isTopicUnlocked(p, t.id);
      const card = el('div', { class: `card span6${isDone ? ' cardComplete' : ''}${isUnlocked ? '' : ' cardLocked'}` }, [
        el('div', { class: 'cardTitle' }, t.title ?? t.id),
        el('div', { class: 'cardMeta' }, t.summary ?? ''),
        el('div', { class: 'row' }, [
          el('span', { class: 'pill' }, isDone ? 'Completed' : (isUnlocked ? 'Available' : 'Locked')),
          t.estimatedMinutes ? el('span', { class: 'pill' }, `${t.estimatedMinutes} min`) : null,
          isUnlocked
            ? el('a', { class: 'button', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(slug)}` }, 'Open topic')
            : el('span', { class: 'button buttonSecondary buttonDisabled', role: 'button', 'aria-disabled': 'true' }, 'Locked'),
        ]),
      ]);
      cards.appendChild(card);
    }
    v.appendChild(cards);
  }

  v.appendChild(el('div', { class: 'divider' }));

  const study = day.studyGuide || null;
  if (study) {
    v.appendChild(el('div', { class: 'cards' }, [
      el('div', { class: 'card span6' }, [
        el('div', { class: 'cardTitle' }, 'Study guide: must know'),
        Array.isArray(study.mustKnow) && study.mustKnow.length
          ? el('ul', { class: 'keyPoints' }, study.mustKnow.map(x => el('li', {}, x)))
          : el('div', { class: 'cardMeta' }, 'No must-know items yet.'),
      ]),
      el('div', { class: 'card span6' }, [
        el('div', { class: 'cardTitle' }, 'Quiz prep'),
        Array.isArray(study.beforeQuiz) && study.beforeQuiz.length
          ? el('ul', { class: 'keyPoints' }, study.beforeQuiz.map(x => el('li', {}, x)))
          : el('div', { class: 'cardMeta' }, 'No quiz-prep checklist yet.'),
        Array.isArray(study.keyTerms) && study.keyTerms.length
          ? el('div', { style: 'margin-top:10px;' }, [
              el('div', { class: 'cardMeta' }, 'Key terms'),
              el('div', { class: 'row' }, study.keyTerms.map(t => el('span', { class: 'pill' }, t))),
            ])
          : null,
      ]),
    ]));
    v.appendChild(el('div', { class: 'divider' }));
  }

  if (Array.isArray(day.resources) && day.resources.length) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Resources'),
      el('div', { class: 'row' }, day.resources.map(r =>
        el('a', { class: 'button buttonSecondary', href: asUrl(r.href), target: '_blank', rel: 'noreferrer' }, r.label)
      )),
    ]));
    v.appendChild(el('div', { class: 'divider' }));
  }

  const slidesPdf = day.slidesPdf || null;

  v.appendChild(el('div', { class: 'row' }, [
    slidesPdf ? el('a', { class: 'button buttonSecondary', href: asUrl(slidesPdf), target: '_blank', rel: 'noreferrer' }, 'Open slides (PDF)') : null,
  ]));
}

function findTopicBySlug(day, slug) {
  const topics = day.topics || [];
  for (const t of topics) {
    const s = t.slug || slugify(t.title || t.id);
    if (s === slug) return t;
  }
  return null;
}

async function renderTopic(dayId, topicSlug, chapterNumber = 1) {
  const idx = await loadDaysIndex();
  const dayMeta = (idx.days || []).find(d => d.id === dayId);
  const day = await loadDay(dayId);
  const topic = findTopicBySlug(day, topicSlug);
  if (!topic) return renderNotFound();

  const v = viewRoot();
  v.textContent = '';

  const p = ensureUnlockedTopics(dayId, day);
  if (!isTopicUnlocked(p, topic.id)) {
    location.hash = `#/day/${encodeURIComponent(dayId)}`;
    return;
  }
  const quizByTopicId = (p.topicQuizzesByTopicId && typeof p.topicQuizzesByTopicId === 'object')
    ? p.topicQuizzesByTopicId
    : {};
  const completed = new Set(p.completedTopicIds || []);
  const isDone = completed.has(topic.id);
  const topicQuizState = quizByTopicId[topic.id] || null;
  const topicQuizAttempt = topicQuizState?.lastAttempt ?? null;
  const topicQuizPassed = Boolean(topicQuizState?.passed);
  const hasTopicQuiz = Boolean(topic.quiz || topic.quizBank);

  const chapters = Array.isArray(topic.lessonSections) ? topic.lessonSections : [];
  const chapterCount = Math.max(1, chapters.length);
  const hasChapterPaging = chapters.length > 1;
  const requestedChapterIdx = Math.max(0, Math.min(chapterCount - 1, (Number.parseInt(String(chapterNumber), 10) || 1) - 1));

  const unlockedMap = (p.unlockedChaptersByTopicId && typeof p.unlockedChaptersByTopicId === 'object')
    ? p.unlockedChaptersByTopicId
    : {};
  const unlockedIdx = Math.max(0, Number.isFinite(Number(unlockedMap[topic.id])) ? Number(unlockedMap[topic.id]) : 0);

  if (hasChapterPaging && !String(location.hash || '').includes('/chapter/')) {
    // When reopening a topic from the day page, always start at Chapter 1.
    // (Chapters remain unlocked, but the entry point is reset for clarity.)
    location.hash = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/1`;
    return;
  }

  const chapterIdx = hasChapterPaging ? Math.min(requestedChapterIdx, unlockedIdx) : requestedChapterIdx;
  if (hasChapterPaging && requestedChapterIdx !== chapterIdx) {
    location.hash = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/${chapterIdx + 1}`;
    return;
  }

  const isFirstChapter = chapterIdx === 0;
  const isLastChapter = chapterIdx >= chapterCount - 1;

  const dayTitle = day.title ?? dayMeta?.title ?? dayId;
  const topicHref = hasChapterPaging
    ? `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/${chapterIdx + 1}`
    : `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}`;

  setBreadcrumbs([
    { label: 'Home', href: '#/' },
    { label: dayTitle, href: `#/day/${encodeURIComponent(dayId)}` },
    { label: topic.title ?? topic.id, href: topicHref },
    hasChapterPaging ? { label: `Chapter ${chapterIdx + 1}`, href: topicHref } : null,
  ].filter(Boolean));

  const topicSlidesPdf = topic.slidesPdf || day.slidesPdf || null;
  const topicSlidesImagesDir = topic.slidesImagesDir || day.slidesImagesDir || null;
  const slideFrom = topic.slidePages?.from ?? null;
  const slideTo = topic.slidePages?.to ?? null;
  const topicSlidesHref = topicSlidesPdf && slideFrom ? `${topicSlidesPdf}#page=${slideFrom}` : topicSlidesPdf;

  const [videoOk, slidesPdfOk] = await Promise.all([
    topic.videoClip ? resourceExists(topic.videoClip) : Promise.resolve(false),
    topicSlidesPdf ? resourceExists(topicSlidesPdf) : Promise.resolve(false),
  ]);

  // Prefer slide images (topic-specific). If images exist, we won't also embed the PDF to avoid repetition.
  let topicHasSlideImages = false;
  let expectedFirstSlideImageSrc = null;
  if (topicSlidesImagesDir && typeof slideFrom === 'number') {
    expectedFirstSlideImageSrc = `${topicSlidesImagesDir}/slide-${pad3(slideFrom)}.png`;
    topicHasSlideImages = await resourceExists(expectedFirstSlideImageSrc);
  }

  const header = el('div', { class: 'topicHeader' }, [
    el('div', {}, [
      el('div', { class: 'h1' }, topic.title ?? topic.id),
      topic.summary ? el('p', { class: 'subtle' }, topic.summary) : el('p', { class: 'subtle' }, 'Review the slides and key points, then mark complete.'),
    ]),
    el('div', { class: 'row' }, [
      el('span', { class: 'pill' }, isDone ? `Status: completed` : `Status: in progress`),
      topic.estimatedMinutes ? el('span', { class: 'pill' }, `${topic.estimatedMinutes} min`) : null,
      hasChapterPaging ? el('span', { class: 'pill' }, `Chapter ${chapterIdx + 1}/${chapterCount}`) : null,
      hasTopicQuiz
        ? el('span', { class: 'pill' }, topicQuizPassed
          ? 'Quiz: passed'
          : (topicQuizAttempt ? `Quiz: ${topicQuizAttempt.correct}/${topicQuizAttempt.total}` : 'Quiz: not taken')
        )
        : null,
    ]),
  ]);
  v.appendChild(header);

  if (topic.videoClip) {
    if (videoOk) {
      v.appendChild(el('div', { class: 'card' }, [
        el('div', { class: 'cardTitle' }, 'How to use (clip)'),
        el('div', { class: 'cardMeta' }, topic.videoClipNote ?? 'If the video does not load, confirm the clip file exists under assets/videos/clips/.'),
        el('video', { controls: 'true', preload: 'metadata' }, [
          el('source', { src: asUrl(topic.videoClip), type: 'video/mp4' }),
        ]),
      ]));
    } else {
      v.appendChild(el('div', { class: 'card' }, [
        el('div', { class: 'cardTitle' }, 'How to use (clip)'),
        el('div', { class: 'cardMeta' }, `Clip not found yet: ${topic.videoClip}.`),
      ]));
    }
  }

  if (isFirstChapter) {
    v.appendChild(el('div', { class: 'cards' }, [
      el('div', { class: 'card' }, [
        el('div', { class: 'cardTitle' }, 'Key points (topic overview)'),
        Array.isArray(topic.keyPoints) && topic.keyPoints.length
          ? el('ul', { class: 'keyPoints' }, topic.keyPoints.map(kp => el('li', {}, kp)))
          : el('div', { class: 'cardMeta' }, 'Key points will appear here once added from the slides/transcript.'),
      ]),
    ]));
  }

  const currentSec = chapters.length ? chapters[Math.min(chapterIdx, chapters.length - 1)] : null;
  const miniState = currentSec?.miniQuizBank ? getMiniQuizState(p, topic.id, chapterIdx) : null;
  const miniPassed = !currentSec?.miniQuizBank || Boolean(miniState?.passed);
  const allMiniPassed = areAllMiniQuizzesPassed(p, topic);

  // Embed PDF only when slide images are NOT available (avoids showing the same slides twice).
  if (isFirstChapter && !topicHasSlideImages && topicSlidesPdf && slidesPdfOk && day.embedSlidesPdf !== false) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, slideFrom ? 'Slides (embedded at topic pages)' : 'Slides (embedded)'),
      el('div', { class: 'cardMeta' }, 'If this is blank, your browser may block PDF embeds; use “Open slides (PDF)”.'),
      el('iframe', {
        src: asUrl(topicSlidesHref),
        style: 'width:100%;height:520px;border:1px solid rgba(85,98,109,0.22);border-radius:12px;background:rgba(255,255,255,0.85);',
        title: 'Slides PDF',
      }),
    ]));
  }

  // Slides as images (best for topic-specific visual learning).
  if (isFirstChapter && topicSlidesImagesDir && typeof slideFrom === 'number') {
    const from = slideFrom;
    const to = typeof slideTo === 'number' ? slideTo : slideFrom;
    const maxSlides = 12;
    const clampedTo = Math.min(to, from + maxSlides - 1);

    const firstSrc = `${topicSlidesImagesDir}/slide-${pad3(from)}.png`;
    const hasAny = topicHasSlideImages || (await resourceExists(firstSrc));

    if (!hasAny) {
      v.appendChild(el('div', { class: 'card' }, [
        el('div', { class: 'cardTitle' }, 'Slides (images for this topic)'),
        el('div', { class: 'cardMeta' }, `No slide images found yet for this topic. Expected at: ${expectedFirstSlideImageSrc || firstSrc}`),
      ]));
    } else {
    const gallery = el('div', { class: 'slideGallery' });
    const shown = new Set();
    for (let i = from; i <= clampedTo; i++) {
      if (shown.has(i)) continue;
      shown.add(i);
      const src = `${topicSlidesImagesDir}/slide-${pad3(i)}.png`;
      const img = el('img', { src: asUrl(src), alt: `Slide ${i}`, loading: 'lazy' });
      const link = el('a', { class: 'slideLink', href: asUrl(src) }, [img]);
      gallery.appendChild(el('div', { class: 'slideThumb' }, [
        link,
        el('div', { class: 'slideCaption' }, `Slide ${i}`),
      ]));
    }

    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Slides (images for this topic)'),
      el('div', { class: 'cardMeta' }, `Showing slides ${from}${to !== from ? `–${clampedTo}` : ''}.`),
      gallery,
    ]));

    if (to > clampedTo) {
      v.appendChild(el('div', { class: 'card' }, [
        el('div', { class: 'cardTitle' }, 'More slides not shown'),
        el('div', { class: 'cardMeta' }, `This topic has more than ${maxSlides} slides in range. The gallery is capped to ${maxSlides} images for performance.`),
      ]));
    }
    }
  }

  if (chapters.length) {
    const sec = chapters[Math.min(chapterIdx, chapters.length - 1)];
    const chapterChildren = [
      el('div', { class: 'cardTitle' }, sec.title || `Chapter ${chapterIdx + 1}`),
      Array.isArray(sec.refs) && sec.refs.length
        ? el('div', { class: 'row' }, sec.refs.map(r => el('span', { class: 'pill' }, r)))
        : null,
      Array.isArray(sec.bullets) && sec.bullets.length
        ? el('ul', { class: 'keyPoints' }, sec.bullets.map(b => el('li', {}, b)))
        : null,
      sec.callout ? el('div', { class: 'cardMeta' }, sec.callout) : null,
    ];

    if (sec.table && Array.isArray(sec.table.headers) && Array.isArray(sec.table.rows)) {
      const headers = sec.table.headers;
      const rows = sec.table.rows;
      const thead = el('thead', {}, [
        el('tr', {}, headers.map(h => el('th', {}, h))),
      ]);
      const tbody = el('tbody', {}, rows.map(r => {
        const cells = Array.isArray(r?.cells) ? r.cells : [];
        return el('tr', {}, cells.map((c, idx) => {
          if (c && typeof c === 'object' && c.img) {
            return el('td', { class: idx === 0 ? 'iconCell' : '' }, [
              el('a', { href: asUrl(c.img) }, [
                el('img', { src: asUrl(c.img), alt: c.alt || 'Icon' }),
              ]),
            ]);
          }
          return el('td', { class: idx === 0 ? 'iconCell' : '' }, String(c ?? ''));
        }));
      }));
      chapterChildren.push(el('div', { class: 'divider' }));
      chapterChildren.push(el('div', { class: 'cardTitle', style: 'font-size:14px;margin-top:2px;' }, sec.table.title || 'Reference table'));
      chapterChildren.push(el('table', { class: 'dataTable' }, [thead, tbody]));
    }

    if (Array.isArray(sec.images) && sec.images.length) {
      const gallery = el('div', { class: 'slideGallery' }, sec.images.map((im, idx) => {
        const src = im?.src;
        if (!src) return null;
        const caption = im?.caption || `Screenshot ${idx + 1}`;
        return el('div', { class: 'slideThumb' }, [
          el('a', { class: 'slideLink', href: asUrl(src) }, [
            el('img', { src: asUrl(src), alt: caption, loading: 'lazy' }),
          ]),
          el('div', { class: 'slideCaption' }, caption),
        ]);
      }));
      chapterChildren.push(el('div', { class: 'divider' }));
      chapterChildren.push(el('div', { class: 'cardTitle', style: 'font-size:14px;margin-top:2px;' }, 'Screenshots'));
      chapterChildren.push(gallery);
    }

    v.appendChild(el('div', { class: 'card' }, chapterChildren));
  }

  if (currentSec?.miniQuizBank) {
    const miniBox = el('div', { class: 'card' });
    miniBox.appendChild(el('div', { class: 'cardTitle' }, 'Mini-test (required to continue)'));

    if (miniState?.passed) {
      miniBox.appendChild(el('div', { class: 'cardMeta' }, 'Mini-test passed.'));
      miniBox.appendChild(el('div', { class: 'row' }, [
        el('span', { class: 'pill' }, 'Status: passed'),
      ]));
    } else if (miniState?.lastAttempt) {
      miniBox.appendChild(el('div', { class: 'cardMeta' }, `Last attempt: ${miniState.lastAttempt.correct}/${miniState.lastAttempt.total} (${miniState.lastAttempt.pct}%). Pass requires >85%.`));
      miniBox.appendChild(el('div', { class: 'row' }, [
        el('button', {
          class: 'button',
          type: 'button',
          onclick: () => {
            const next = topicProgress(dayId);
            const byTopic = (next.miniQuizzesByTopicId && typeof next.miniQuizzesByTopicId === 'object') ? next.miniQuizzesByTopicId : {};
            const byChapter = (byTopic[topic.id] && typeof byTopic[topic.id] === 'object') ? byTopic[topic.id] : {};
            delete byChapter[String(chapterIdx)];
            byTopic[topic.id] = byChapter;
            next.miniQuizzesByTopicId = byTopic;
            saveTopicProgress(dayId, next);
            route();
          },
        }, 'Retry mini-test (new questions)'),
      ]));
    } else {
      const miniQuiz = normalizeQuizFromBank(currentSec.miniQuizBank);
      const answersByQid = {};
      const questions = miniQuiz?.questions || [];
      const wrap = el('div', {});

      for (const q of questions) {
        const qBox = el('div', { class: 'quizQ', dataset: { qid: q.id } }, [
          el('div', { class: 'quizPrompt' }, q.prompt),
        ]);
        const opts = el('div', { class: 'quizOpts' });
        for (const opt of q.options || []) {
          const input = el('input', { type: 'radio', name: `miniq_${chapterIdx}_${q.id}`, value: opt.id });
          input.addEventListener('change', () => {
            answersByQid[q.id] = opt.id;
          });
          opts.appendChild(el('label', { class: 'opt' }, [
            input,
            el('div', {}, [el('div', {}, opt.label)]),
          ]));
        }
        qBox.appendChild(opts);
        wrap.appendChild(qBox);
      }

      const submit = el('button', { class: 'button', type: 'button' }, 'Submit mini-test');
      submit.addEventListener('click', () => {
        const missing = questions.filter(q => !answersByQid[q.id]);
        if (missing.length) {
          alert(`Please answer all questions (${missing.length} remaining).`);
          return;
        }
        const graded = gradeQuiz(miniQuiz, answersByQid);
        const scorePct = pct(graded.correct, graded.total);
        const passed = scorePct > 85;

        const next = topicProgress(dayId);
        const byTopic = (next.miniQuizzesByTopicId && typeof next.miniQuizzesByTopicId === 'object') ? next.miniQuizzesByTopicId : {};
        const byChapter = (byTopic[topic.id] && typeof byTopic[topic.id] === 'object') ? byTopic[topic.id] : {};
        byChapter[String(chapterIdx)] = {
          passed,
          lastAttempt: {
            timestamp: new Date().toISOString(),
            correct: graded.correct,
            total: graded.total,
            pct: scorePct,
          },
        };
        byTopic[topic.id] = byChapter;
        next.miniQuizzesByTopicId = byTopic;
        saveTopicProgress(dayId, next);
        route();
      });

      miniBox.appendChild(el('div', { class: 'cardMeta' }, 'Pass this mini-test (>85%) to unlock the next chapter.'));
      miniBox.appendChild(wrap);
      miniBox.appendChild(el('div', { class: 'row' }, [submit]));
    }

    v.appendChild(miniBox);
  }

  if (hasChapterPaging) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Chapter navigation'),
      el('div', { class: 'row' }, [
        chapterIdx > 0
          ? el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/${chapterIdx}` }, '← Previous chapter')
          : null,
        chapterIdx < chapterCount - 1
          ? el('button', {
              class: `button${miniPassed ? '' : ' buttonDisabled'}`,
              type: 'button',
              disabled: miniPassed ? null : 'true',
              onclick: () => {
                if (!miniPassed) return;
                const next = topicProgress(dayId);
                const map = (next.unlockedChaptersByTopicId && typeof next.unlockedChaptersByTopicId === 'object')
                  ? next.unlockedChaptersByTopicId
                  : {};
                const cur = Math.max(0, Number.isFinite(Number(map[topic.id])) ? Number(map[topic.id]) : 0);
                map[topic.id] = Math.max(cur, chapterIdx + 1);
                next.unlockedChaptersByTopicId = map;
                saveTopicProgress(dayId, next);
                location.hash = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/${chapterIdx + 2}`;
              },
            }, miniPassed ? 'Next chapter →' : 'Pass mini-test to continue')
          : el('span', { class: 'pill' }, 'Last chapter'),
        el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
      ]),
      el('div', { class: 'cardMeta' }, 'Chapters unlock in order. Your place is saved in this browser.'),
    ]));
  }

  if (isLastChapter && Array.isArray(topic.practiceSteps) && topic.practiceSteps.length) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Practice (do this)'),
      el('ul', { class: 'keyPoints' }, topic.practiceSteps.map(s => el('li', {}, s))),
    ]));
  }
  if (isLastChapter && hasTopicQuiz && allMiniPassed) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Topic quiz'),
      el('div', { class: 'cardMeta' }, topicQuizPassed
        ? 'Quiz passed — this topic is counted as completed.'
        : 'Take the short quiz to complete this topic.'
      ),
      topicQuizAttempt
        ? el('div', { class: 'row' }, [
            el('span', { class: 'pill' }, `Last attempt: ${topicQuizAttempt.correct}/${topicQuizAttempt.total} (${topicQuizAttempt.pct}%)`),
          ])
        : null,
      el('div', { class: 'row' }, [
        el('a', { class: 'button', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/quiz` }, topicQuizPassed ? 'Retake quiz' : 'Take quiz'),
        el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
      ]),
    ]));
  } else if (isLastChapter && hasTopicQuiz && !allMiniPassed) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Topic quiz (locked)'),
      el('div', { class: 'cardMeta' }, 'Complete the required mini-tests in the chapters above to unlock the final quiz for this topic.'),
      el('div', { class: 'row' }, [
        el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/1` }, 'Back to Chapter 1'),
        el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
      ]),
    ]));
  } else if (isLastChapter) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Back'),
      el('div', { class: 'row' }, [
        el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
      ]),
    ]));
  }

  const topics = day.topics || [];
  const idxTopic = topics.findIndex(t => t.id === topic.id);
  const prev = idxTopic > 0 ? topics[idxTopic - 1] : null;
  const nextT = idxTopic >= 0 && idxTopic < topics.length - 1 ? topics[idxTopic + 1] : null;
  const prevUnlocked = prev ? isTopicUnlocked(p, prev.id) : false;
  const nextUnlocked = nextT ? isTopicUnlocked(p, nextT.id) : false;
  const navRow = el('div', { class: 'row' }, [
    prev
      ? (prevUnlocked
          ? el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(prev.slug || slugify(prev.title || prev.id))}` }, '← Previous')
          : el('span', { class: 'button buttonSecondary buttonDisabled', role: 'button', 'aria-disabled': 'true' }, '← Previous (locked)')
        )
      : null,
    nextT
      ? (nextUnlocked
          ? el('a', { class: 'button', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(nextT.slug || slugify(nextT.title || nextT.id))}` }, 'Next →')
          : el('span', { class: 'button buttonSecondary buttonDisabled', role: 'button', 'aria-disabled': 'true' }, 'Next (locked) →')
        )
      : el('a', { class: 'button', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
  ]);
  if (isLastChapter) {
    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Navigation'),
      navRow,
    ]));
  }

  if (hasChapterPaging) {
    const list = el('ul', { class: 'keyPoints' }, chapters.map((sec, i) => {
      const href = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/${i + 1}`;
      const isUnlocked = i <= unlockedIdx;
      const isCurrent = i === chapterIdx;
      const title = sec?.title || `Chapter ${i + 1}`;
      const label = isUnlocked
        ? el('a', { class: 'link', href, style: isCurrent ? 'font-weight:700;text-decoration:underline;' : 'font-weight:650;' }, title)
        : el('span', { style: 'color: var(--muted);' }, title);

      const status = isCurrent
        ? el('span', { class: 'pill', style: 'border-color: rgba(0,79,146,0.35); background: rgba(0,79,146,0.08); color: var(--text);' }, 'Current')
        : (isUnlocked ? el('span', { class: 'pill' }, 'Unlocked') : el('span', { class: 'pill', style: 'opacity:0.6;' }, 'Locked'));

      return el('li', {}, [
        el('div', { class: 'row', style: 'justify-content:space-between;align-items:center;width:100%;' }, [
          label,
          status,
        ]),
      ]);
    }));

    v.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'cardTitle' }, 'Chapter list'),
      el('div', { class: 'cardMeta' }, 'Use “Next chapter” to unlock the next chapter. You can revisit any unlocked chapter from this list.'),
      list,
    ]));
  }
}

function gradeQuiz(quiz, answersByQid) {
  const questions = quiz.questions || [];
  let correct = 0;
  const details = questions.map(q => {
    const chosen = answersByQid[q.id];
    const ok = chosen && chosen === q.correctOptionId;
    if (ok) correct += 1;
    return { qid: q.id, chosen, correctOptionId: q.correctOptionId, ok };
  });
  return { correct, total: questions.length, details };
}

async function renderTopicQuiz(dayId, topicSlug) {
  const idx = await loadDaysIndex();
  const dayMeta = (idx.days || []).find(d => d.id === dayId);
  const day = await loadDay(dayId);
  const topic = findTopicBySlug(day, topicSlug);
  if (!topic) return renderNotFound();
  const progress0 = ensureUnlockedTopics(dayId, day);
  if (!isTopicUnlocked(progress0, topic.id)) {
    location.hash = `#/day/${encodeURIComponent(dayId)}`;
    return;
  }

  if (!areAllMiniQuizzesPassed(progress0, topic)) {
    // Force completing required mini-tests before taking final topic quiz.
    location.hash = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/chapter/1`;
    return;
  }

  const quiz = getTopicQuizVariant(topic);
  if (!quiz) return renderNotFound();

  const dayTitle = day.title ?? dayMeta?.title ?? dayId;
  setBreadcrumbs([
    { label: 'Home', href: '#/' },
    { label: dayTitle, href: `#/day/${encodeURIComponent(dayId)}` },
    { label: topic.title ?? topic.id, href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}` },
    { label: 'Quiz', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/quiz` },
  ]);

  const v = viewRoot();
  v.textContent = '';
  v.appendChild(el('div', { class: 'h1' }, quiz.title ?? `${topic.title ?? topic.id} quiz`));
  if (quiz.description) v.appendChild(el('p', { class: 'subtle' }, quiz.description));

  const progress = topicProgress(dayId);
  const byTopic = (progress.topicQuizzesByTopicId && typeof progress.topicQuizzesByTopicId === 'object')
    ? progress.topicQuizzesByTopicId
    : {};
  const prevAttempt = byTopic[topic.id]?.lastAttempt ?? null;

  const answersByQid = {};
  const questions = quiz.questions || [];
  const quizWrap = el('div', {});
  const resultBox = el('div', { class: 'card', style: 'display:none;' });

  for (const q of questions) {
    const qBox = el('div', { class: 'quizQ', dataset: { qid: q.id } }, [
      el('div', { class: 'quizPrompt' }, q.prompt),
    ]);
    const opts = el('div', { class: 'quizOpts' });
    for (const opt of q.options || []) {
      const input = el('input', { type: 'radio', name: `q_${q.id}`, value: opt.id });
      input.addEventListener('change', () => {
        answersByQid[q.id] = opt.id;
      });
      const label = el('label', { class: 'opt' }, [
        input,
        el('div', {}, [el('div', {}, opt.label)]),
      ]);
      opts.appendChild(label);
    }
    qBox.appendChild(opts);
    quizWrap.appendChild(qBox);
  }

  function showResults(graded) {
    for (const q of questions) {
      const qNode = quizWrap.querySelector(`[data-qid="${CSS.escape(q.id)}"]`);
      if (!qNode) continue;
      const chosen = answersByQid[q.id];
      const opts = Array.from(qNode.querySelectorAll('.opt'));
      for (const optNode of opts) {
        const input = optNode.querySelector('input');
        const optId = input?.value;
        optNode.classList.remove('good', 'bad');
        const isCorrect = optId === q.correctOptionId;
        const isChosen = optId === chosen;
        if (isCorrect) optNode.classList.add('good');
        else if (isChosen && !isCorrect) optNode.classList.add('bad');
        if (input) input.disabled = true;
      }
      const exp = q.explanation ? el('div', { class: 'explain' }, q.explanation) : null;
      if (exp) qNode.appendChild(exp);
    }

    const scorePct = pct(graded.correct, graded.total);
    const passed = scorePct > 85;

    resultBox.style.display = '';
    resultBox.textContent = '';
    resultBox.appendChild(el('div', { class: 'cardTitle' }, passed ? 'Passed' : 'Results'));
    resultBox.appendChild(el('div', { class: 'cardMeta' }, `Score: ${graded.correct}/${graded.total} (${scorePct}%) — pass requires >85%`));
    resultBox.appendChild(el('div', { class: 'row' }, [
      el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
      el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}` }, 'Back to topic'),
      el('button', {
        class: 'button',
        type: 'button',
        onclick: () => {
          const next = topicProgress(dayId);
          const map = (next.topicQuizzesByTopicId && typeof next.topicQuizzesByTopicId === 'object') ? next.topicQuizzesByTopicId : {};
          delete map[topic.id];
          next.topicQuizzesByTopicId = map;
          saveTopicProgress(dayId, next);
          location.hash = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/quiz`;
        },
      }, passed ? 'Generate new quiz' : 'Retry (new quiz)'),
    ]));
  }

  const submitBtn = el('button', { class: 'button', type: 'button' }, 'Submit quiz');
  submitBtn.addEventListener('click', () => {
    const missing = questions.filter(q => !answersByQid[q.id]);
    if (missing.length) {
      alert(`Please answer all questions (${missing.length} remaining).`);
      return;
    }
    const graded = gradeQuiz(quiz, answersByQid);
    const scorePct = pct(graded.correct, graded.total);
    const passed = scorePct > 85;

    const next = topicProgress(dayId);
    const map = (next.topicQuizzesByTopicId && typeof next.topicQuizzesByTopicId === 'object') ? next.topicQuizzesByTopicId : {};
    map[topic.id] = {
      passed,
      lastAttempt: {
        timestamp: new Date().toISOString(),
        correct: graded.correct,
        total: graded.total,
        pct: scorePct,
      },
    };
    next.topicQuizzesByTopicId = map;

    if (passed) {
      const ids = new Set(next.completedTopicIds || []);
      ids.add(topic.id);
      next.completedTopicIds = Array.from(ids);

      const unlocked = Array.isArray(next.unlockedTopicIds) ? next.unlockedTopicIds.slice() : [];
      const explicitNext = topic.unlocksTopicId || null;
      if (explicitNext && !unlocked.includes(explicitNext)) {
        unlocked.push(explicitNext);
        next.unlockedTopicIds = unlocked;
      } else if (!explicitNext) {
        // Fallback: unlock next topic in sequence (day order).
        const topics = day.topics || [];
        const idxTopic = topics.findIndex(t => t.id === topic.id);
        if (idxTopic >= 0 && idxTopic < topics.length - 1) {
          const nextId = topics[idxTopic + 1]?.id;
          if (nextId && !unlocked.includes(nextId)) unlocked.push(nextId);
          next.unlockedTopicIds = unlocked;
        }
      }
    }
    saveTopicProgress(dayId, next);
    renderSidebar().then(markActiveNav);

    showResults(graded);
    submitBtn.disabled = true;

    if (scorePct > 50) {
      const celeb = getCelebrateModal();
      const heading = passed ? 'Congratulations — you passed!' : 'Nice work — keep going!';
      const message = passed
        ? `You scored ${scorePct}%. Click to go back to the topics.`
        : `You scored ${scorePct}%. To unlock the next topic you still need >85%. Click to go back to the topics, or retry now for a new quiz.`;
      celeb.open({
        heading,
        message,
        primaryLabel: 'Back to topics',
        onDone: () => {
          location.hash = `#/day/${encodeURIComponent(dayId)}`;
        },
        secondary: passed ? null : {
          label: 'Retry now (new quiz)',
          onClick: () => {
            celeb.close();
            const next2 = topicProgress(dayId);
            const map2 = (next2.topicQuizzesByTopicId && typeof next2.topicQuizzesByTopicId === 'object') ? next2.topicQuizzesByTopicId : {};
            delete map2[topic.id];
            next2.topicQuizzesByTopicId = map2;
            saveTopicProgress(dayId, next2);
            location.hash = `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}/quiz`;
          },
        },
      });
    }
  });

  const actions = el('div', { class: 'row' }, [
    submitBtn,
    el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}/topic/${encodeURIComponent(topicSlug)}` }, 'Back to topic'),
    prevAttempt
      ? el('span', { class: 'pill' }, `Last attempt: ${prevAttempt.correct}/${prevAttempt.total} (${prevAttempt.pct}%)`)
      : null,
  ]);

  v.appendChild(quizWrap);
  v.appendChild(actions);
  v.appendChild(resultBox);
}

async function renderQuiz(dayId) {
  const idx = await loadDaysIndex();
  const dayMeta = (idx.days || []).find(d => d.id === dayId);
  const day = await loadDay(dayId);
  const quiz = day.quiz;
  if (!quiz) return renderNotFound();

  const dayTitle = day.title ?? dayMeta?.title ?? dayId;
  setBreadcrumbs([
    { label: 'Home', href: '#/' },
    { label: dayTitle, href: `#/day/${encodeURIComponent(dayId)}` },
    { label: 'Quiz', href: `#/day/${encodeURIComponent(dayId)}/quiz` },
  ]);

  const v = viewRoot();
  v.textContent = '';
  v.appendChild(el('div', { class: 'h1' }, quiz.title ?? `${dayTitle} quiz`));
  if (quiz.description) v.appendChild(el('p', { class: 'subtle' }, quiz.description));

  const progress = topicProgress(dayId);
  const prevAttempt = progress.quiz?.lastAttempt ?? null;

  const answersByQid = {};
  const questions = quiz.questions || [];
  const quizWrap = el('div', {});
  const resultBox = el('div', { class: 'card', style: 'display:none;' });

  for (const q of questions) {
    const qBox = el('div', { class: 'quizQ', dataset: { qid: q.id } }, [
      el('div', { class: 'quizPrompt' }, q.prompt),
    ]);
    const opts = el('div', { class: 'quizOpts' });
    for (const opt of q.options || []) {
      const input = el('input', { type: 'radio', name: `q_${q.id}`, value: opt.id });
      input.addEventListener('change', () => {
        answersByQid[q.id] = opt.id;
      });
      const label = el('label', { class: 'opt' }, [
        input,
        el('div', {}, [el('div', {}, opt.label)]),
      ]);
      opts.appendChild(label);
    }
    qBox.appendChild(opts);
    quizWrap.appendChild(qBox);
  }

  function showResults(graded) {
    // decorate options
    for (const q of questions) {
      const qNode = quizWrap.querySelector(`[data-qid="${CSS.escape(q.id)}"]`);
      if (!qNode) continue;
      const chosen = answersByQid[q.id];
      const opts = Array.from(qNode.querySelectorAll('.opt'));
      for (const optNode of opts) {
        const input = optNode.querySelector('input');
        const optId = input?.value;
        optNode.classList.remove('good', 'bad');
        const isCorrect = optId === q.correctOptionId;
        const isChosen = optId === chosen;
        if (isCorrect) optNode.classList.add('good');
        else if (isChosen && !isCorrect) optNode.classList.add('bad');
        if (input) input.disabled = true;
      }
      const exp = q.explanation ? el('div', { class: 'explain' }, q.explanation) : null;
      if (exp) qNode.appendChild(exp);
    }

    const pct = graded.total ? Math.round((graded.correct / graded.total) * 100) : 0;
    resultBox.style.display = '';
    resultBox.textContent = '';
    resultBox.appendChild(el('div', { class: 'cardTitle' }, 'Results'));
    resultBox.appendChild(el('div', { class: 'cardMeta' }, `Score: ${graded.correct}/${graded.total} (${pct}%)`));
    resultBox.appendChild(el('div', { class: 'row' }, [
      el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day'),
      el('button', {
        class: 'button',
        type: 'button',
        onclick: () => {
          const next = topicProgress(dayId);
          next.quiz = null;
          saveTopicProgress(dayId, next);
          const hash = `#/day/${encodeURIComponent(dayId)}/quiz`;
          if (location.hash === hash) route();
          else location.hash = hash;
        },
      }, 'Retry quiz'),
    ]));
  }

  const submitBtn = el('button', { class: 'button', type: 'button' }, 'Submit quiz');
  submitBtn.addEventListener('click', () => {
    const missing = questions.filter(q => !answersByQid[q.id]);
    if (missing.length) {
      alert(`Please answer all questions (${missing.length} remaining).`);
      return;
    }
    const graded = gradeQuiz(quiz, answersByQid);
    const next = topicProgress(dayId);
    next.quiz = {
      lastAttempt: {
        timestamp: new Date().toISOString(),
        correct: graded.correct,
        total: graded.total,
        pct: graded.total ? Math.round((graded.correct / graded.total) * 100) : 0,
      },
    };
    saveTopicProgress(dayId, next);
    renderSidebar().then(markActiveNav);
    showResults(graded);
    submitBtn.disabled = true;
  });

  const actions = el('div', { class: 'row' }, [
    submitBtn,
    el('a', { class: 'button buttonSecondary', href: `#/day/${encodeURIComponent(dayId)}` }, 'Back to day (study guide)'),
    prevAttempt
      ? el('span', { class: 'pill' }, `Last attempt: ${prevAttempt.correct}/${prevAttempt.total} (${prevAttempt.pct}%)`)
      : null,
  ]);

  v.appendChild(quizWrap);
  v.appendChild(actions);
  v.appendChild(resultBox);
}

async function route() {
  try {
    const r = parseRoute();
    markActiveNav();
    if (r.name === 'home') return await renderHome();
    if (r.name === 'day') return await renderDay(r.dayId);
    if (r.name === 'topic') return await renderTopic(r.dayId, r.topicSlug, r.chapter || 1);
    if (r.name === 'topicQuiz') return await renderTopicQuiz(r.dayId, r.topicSlug);
    return renderNotFound();
  } catch (err) {
    console.error(err);
    setBreadcrumbs([{ label: 'Home', href: '#/' }, { label: 'Error', href: '#/' }]);
    const v = viewRoot();
    v.textContent = '';
    v.appendChild(el('div', { class: 'h1' }, 'Error'));
    v.appendChild(el('p', { class: 'subtle' }, err?.message || String(err)));
    v.appendChild(el('p', { class: 'subtle' }, 'If you opened this file directly, run a local static server so JSON can be loaded.'));
  }
}

async function init() {
  await renderSidebar();
  markActiveNav();
  route();

  // Lightbox: click screenshots/slides to enlarge in-place.
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a.slideLink, .iconCell a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (!isImageUrl(href)) return;

    const clickedImg = a.querySelector?.('img') || e.target?.closest?.('img') || null;
    const rect = clickedImg?.getBoundingClientRect?.() || null;
    const baseW = rect ? rect.width : 360;
    const baseH = rect ? rect.height : 220;

    const cap = a.closest('.slideThumb')?.querySelector?.('.slideCaption')?.textContent
      || a.querySelector?.('img')?.getAttribute?.('alt')
      || 'Image';
    e.preventDefault();
    getImageModal().open(href, cap, { baseW, baseH });
  });
}

document.getElementById('resetProgressBtn').addEventListener('click', async () => {
  const idx = await loadDaysIndex();
  for (const d of idx.days || []) {
    // Clear legacy + current progress keys.
    localStorage.removeItem(storageKey('progress', d.id));
    localStorage.removeItem(storageKey('progress_v2', d.id));
  }
  await renderSidebar();
  route();
});

window.addEventListener('hashchange', route);
init();

