/* ==========================================================================
   Motor Genérico de Cursos Interativos · Portal Multi-UC (LEI)
   - Portal inicial carregado a partir de data/catalog.json (quando sem ?uc=)
   - Renderizador local de fórmulas LaTeX -> HTML (sem CDN externa)
   - Carregamento dinâmico via ?uc=<id> com history.pushState e popstate
   - Persistência de progresso em localStorage ("uab_progress_<courseId>")
   ========================================================================== */

const DISCLAIMER_TEXT =
  "Ferramenta independente de apoio ao estudo desenvolvida por Paulo Moura · Sem afiliação oficial com a Universidade Aberta.";

const DEFAULT_ACCENT = "#1d4ed8";
const TOKEN_DEFINED_UCS = new Set(["sc", "mf", "epe", "so"]);
const THEME_STORAGE_KEY = "uab_theme";

const SUN_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const MOON_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

function hexToRgb(hex) {
  const clean = String(hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return { r: 16, g: 185, b: 129, str: "16, 185, 129" };
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return { r, g, b, str: `${r}, ${g}, ${b}` };
}

function computeAccentInk(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.32 ? "#0B1222" : "#FFFFFF";
}

function darkenHex(hex, factor = 0.72) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n * factor)));
  const toHex = (n) => clamp(n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function lightenHex(hex, mix = 0.42) {
  const { r, g, b } = hexToRgb(hex);
  const blend = (n) => Math.max(0, Math.min(255, Math.round(n + (255 - n) * mix)));
  const toHex = (n) => blend(n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function readBraceGroup(str, startIdx) {
  if (startIdx >= str.length || str[startIdx] !== "{") return null;
  let depth = 0;
  for (let i = startIdx; i < str.length; i++) {
    if (str[i] === "{") depth++;
    else if (str[i] === "}") {
      depth--;
      if (depth === 0) return { content: str.slice(startIdx + 1, i), endIdx: i + 1 };
    }
  }
  return null;
}

function processBalanced(str) {
  let out = "";
  let i = 0;
  while (i < str.length) {
    if (str.startsWith("\\frac", i)) {
      const g1 = readBraceGroup(str, i + 5);
      if (g1) {
        const g2 = readBraceGroup(str, g1.endIdx);
        if (g2) {
          out += `<span class="math-frac"><span class="math-num">${processBalanced(g1.content)}</span><span class="math-den">${processBalanced(g2.content)}</span></span>`;
          i = g2.endIdx;
          continue;
        }
      }
    }
    if (str.startsWith("\\text", i) || str.startsWith("\\mathrm", i)) {
      const len = str.startsWith("\\text", i) ? 5 : 7;
      const g = readBraceGroup(str, i + len);
      if (g) {
        out += `<span class="math-text">${processBalanced(g.content)}</span>`;
        i = g.endIdx;
        continue;
      }
    }
    if (str[i] === "^" && str[i + 1] === "{") {
      const g = readBraceGroup(str, i + 1);
      if (g) {
        out += `<sup>${processBalanced(g.content)}</sup>`;
        i = g.endIdx;
        continue;
      }
    }
    if (str[i] === "_" && str[i + 1] === "{") {
      const g = readBraceGroup(str, i + 1);
      if (g) {
        out += `<sub>${processBalanced(g.content)}</sub>`;
        i = g.endIdx;
        continue;
      }
    }
    out += str[i];
    i++;
  }
  return out;
}

function latexToHtml(raw) {
  let s = String(raw).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  s = s
    .replace(/\\\{/g, "&#123;").replace(/\\\}/g, "&#125;")
    .replace(/\\%/g, "%").replace(/\{,\}/g, ",")
    .replace(/\\,/g, "&#8239;").replace(/\\;/g, " ").replace(/\\!/g, "").replace(/\\quad/g, "&emsp;")
    .replace(/\\left\(/g, "(").replace(/\\right\)/g, ")")
    .replace(/\\times/g, "×").replace(/\\cdot/g, "·").replace(/\\approx/g, "≈")
    .replace(/\\le\b/g, "≤").replace(/\\ge\b/g, "≥").replace(/\\neq\b/g, "≠")
    .replace(/\\to\b/g, "→").replace(/\\implies\b/g, "⇒").replace(/\\iff\b/g, "⇔")
    .replace(/\\in\b/g, "∈").replace(/\\subseteq\b/g, "⊆").replace(/\\subset\b/g, "⊂")
    .replace(/\\infty\b/g, "∞").replace(/\\mid\b/g, "|")
    .replace(/\\delta\b/g, "δ").replace(/\\lambda\b/g, "λ")
    .replace(/\\varepsilon\b/g, "ε").replace(/\\mu\b/g, "μ")
    .replace(/\\min\b/g, "min").replace(/\\max\b/g, "max");
  s = processBalanced(s);
  s = s.replace(/\^([a-zA-Z0-9])/g, "<sup>$1</sup>").replace(/_([a-zA-Z0-9])/g, "<sub>$1</sub>");
  return s.replace(/[{}]/g, "");
}

function formatMath(html) {
  if (!html || !String(html).includes("$")) return html;
  return String(html).replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_, disp, inl) => {
    if (disp !== undefined) return `<div class="math-display">${latexToHtml(disp.trim())}</div>`;
    return `<span class="math-inline">${latexToHtml(inl.trim())}</span>`;
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlToPlainMath(s) {
  return String(s || "")
    .replace(/<span class="binom stirling-brace"><span class="binom-inner"><span>([\s\S]*?)<\/span><span>([\s\S]*?)<\/span><\/span><\/span>/g, "S($1, $2)")
    .replace(/<span class="binom stirling-bracket"><span class="binom-inner"><span>([\s\S]*?)<\/span><span>([\s\S]*?)<\/span><\/span><\/span>/g, "[$1, $2]")
    .replace(/<span class="binom"><span class="binom-inner"><span>([\s\S]*?)<\/span><span>([\s\S]*?)<\/span><\/span><\/span>/g, "C($1, $2)")
    .replace(/<span class="frac"><span>([\s\S]*?)<\/span><span>([\s\S]*?)<\/span><\/span>/g, "($1)/($2)")
    .replace(/<sup>([\s\S]*?)<\/sup>/g, "^($1)")
    .replace(/<sub>([\s\S]*?)<\/sub>/g, "_$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function copyTextFallback(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); } catch (_) {}
  document.body.removeChild(ta);
}

function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(text).catch(() => copyTextFallback(text));
  } else {
    copyTextFallback(text);
  }
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function resolveUcId() {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("uc") || "").trim().toLowerCase();
  return raw || null;
}

function readStoredProgress(courseId, validModuleIds = null, totalSections = null) {
  const storageKey = `uab_progress_${courseId}`;
  const visited = new Set();
  let examPassed = false;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.visited)) {
        parsed.visited.forEach((id) => {
          const numId = Number(id);
          if (!Number.isFinite(numId)) return;
          if (!validModuleIds || validModuleIds.has(numId)) visited.add(numId);
        });
      }
      if (parsed && typeof parsed.examPassed === "boolean") {
        examPassed = parsed.examPassed;
      }
    }
  } catch (_) {
    // Ignora erros de armazenamento indisponível ou dados corrompidos
  }
  const done = visited.size + (examPassed ? 1 : 0);
  const pct = totalSections && totalSections > 0
    ? Math.min(100, Math.round((done / totalSections) * 100))
    : 0;
  return { visited, examPassed, done, total: totalSections || 0, pct };
}

function buildCourseContext(ucId, data) {
  const meta = data.meta;
  const courseId = meta.courseId || ucId;
  const sidebarTitleText = meta.sidebarTitle || meta.title;
  const sidebarSubtitleText = meta.sidebarSubtitle || meta.badge || "";
  const totalExamQuestions = Array.isArray(data.exam) ? data.exam.length : 0;
  const passScore = Number.isFinite(meta.passScore) ? meta.passScore : Math.ceil(totalExamQuestions * 0.8);
  const passPct = totalExamQuestions > 0 ? Math.round((passScore / totalExamQuestions) * 100) : 80;
  return {
    ucId,
    data,
    meta,
    courseId,
    storageKey: `uab_progress_${courseId}`,
    sidebarTitleText,
    sidebarSubtitleText,
    totalExamQuestions,
    passScore,
    passPct,
    errorNotebookTitle: meta.errorNotebookTitle || `Caderno de Erros — ${sidebarTitleText}`,
    firstModuleId: data.modules[0].id,
    validModuleIds: new Set(data.modules.map((m) => m.id))
  };
}

document.addEventListener("DOMContentLoaded", () => {
  const portalScreen = document.getElementById("portal-screen");
  const portalContainer = document.getElementById("portal-container");
  const coverScreen = document.getElementById("cover-screen");
  const coverCard = document.getElementById("cover-card");
  const appShell = document.getElementById("app-shell");
  const sidebar = document.getElementById("sidebar");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const sidebarBrand = document.getElementById("sidebar-brand");
  const sidebarUc = document.getElementById("sidebar-uc");
  const mobileUc = document.getElementById("mobile-uc");
  const sidebarNav = document.getElementById("sidebar-nav");
  const resetProgressBtn = document.getElementById("reset-progress-btn");
  const mainContent = document.getElementById("main-content");
  const lightbox = document.getElementById("lightbox");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxBody = document.getElementById("lightbox-body");
  const ethicsModal = document.getElementById("ethics-modal");
  const ethicsModalClose = document.getElementById("ethics-modal-close");
  const readingProgress = document.getElementById("reading-progress");
  const readingProgressFill = document.getElementById("reading-progress-fill");

  let lastEthicsTrigger = null;
  let currentTheme = "light";
  let readingRafPending = false;

  function applyUcAccent(accentHex) {
    const hex = /^#[0-9a-f]{6}$/i.test(String(accentHex || "").trim())
      ? String(accentHex).trim()
      : DEFAULT_ACCENT;
    const rgb = hexToRgb(hex);
    const rootStyle = document.documentElement && document.documentElement.style;
    if (!rootStyle || typeof rootStyle.setProperty !== "function") return;
    rootStyle.setProperty("--uc-accent", hex);
    rootStyle.setProperty("--uc-accent-rgb", rgb.str);
    rootStyle.setProperty("--uc-accent-ink", computeAccentInk(hex));
    rootStyle.setProperty("--uc-accent-light", lightenHex(hex, 0.42));
    rootStyle.setProperty("--uc-accent-dark", darkenHex(hex, 0.72));
  }

  function applyUcIdentity(ucId, fallbackAccent = null) {
    const root = document.documentElement;
    if (!root) return;
    if (root.style && typeof root.style.removeProperty === "function") {
      ["--uc-accent", "--uc-accent-rgb", "--uc-accent-ink", "--uc-accent-light", "--uc-accent-dark"].forEach((prop) => {
        root.style.removeProperty(prop);
      });
    }
    const cleanUc = String(ucId || "").trim().toLowerCase();
    if (cleanUc && /^[a-z0-9_-]+$/.test(cleanUc)) {
      root.setAttribute("data-uc", cleanUc);
      if (!TOKEN_DEFINED_UCS.has(cleanUc) && fallbackAccent) {
        applyUcAccent(fallbackAccent);
      }
    } else {
      root.removeAttribute("data-uc");
    }
  }

  function getSystemTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function syncThemeButtons() {
    const isLight = currentTheme === "light";
    const icon = isLight ? MOON_ICON_SVG : SUN_ICON_SVG;
    const label = isLight ? "Mudar para modo escuro" : "Mudar para modo claro";
    document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
      btn.innerHTML = icon;
      btn.setAttribute("aria-label", label);
      btn.setAttribute("title", label);
      btn.setAttribute("aria-pressed", String(!isLight));
    });
  }

  function applyTheme(theme, persist = false) {
    currentTheme = theme === "dark" ? "dark" : "light";
    if (persist) {
      if (document.documentElement && typeof document.documentElement.setAttribute === "function") {
        document.documentElement.setAttribute("data-theme", currentTheme);
      }
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
      } catch (_) {
        // Ignora falhas de armazenamento
      }
    } else if (document.documentElement && typeof document.documentElement.removeAttribute === "function") {
      const savedAttr = document.documentElement.getAttribute("data-theme");
      if (savedAttr !== "light" && savedAttr !== "dark") {
        document.documentElement.removeAttribute("data-theme");
      }
    }
    syncThemeButtons();
  }

  function initTheme() {
    let saved = null;
    try {
      saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    } catch (_) {}
    if (saved === "light" || saved === "dark") {
      applyTheme(saved, true);
    } else {
      applyTheme(getSystemTheme(), false);
    }
    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const onSystemThemeChange = (ev) => {
        let persisted = null;
        try {
          persisted = window.localStorage.getItem(THEME_STORAGE_KEY);
        } catch (_) {}
        if (persisted !== "light" && persisted !== "dark") {
          currentTheme = ev.matches ? "dark" : "light";
          syncThemeButtons();
        }
      };
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", onSystemThemeChange);
      }
    }
  }

  function updateReadingProgress() {
    readingRafPending = false;
    if (!readingProgress || !readingProgressFill || readingProgress.classList.contains("hidden")) return;
    const docEl = document.documentElement;
    const scrollHeight = docEl ? docEl.scrollHeight : 0;
    const innerH = window.innerHeight || 0;
    const maxScroll = scrollHeight - innerH;
    const scrollY = window.scrollY || 0;
    const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollY / maxScroll) * 100)) : 0;
    readingProgressFill.style.width = `${pct.toFixed(1)}%`;
  }

  function scheduleReadingProgress() {
    if (readingRafPending) return;
    readingRafPending = true;
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(updateReadingProgress);
    } else {
      updateReadingProgress();
    }
  }

  let catalogData = null;
  const courseCache = new Map();
  let activeCourse = null;
  let currentRouteToken = 0;

  const state = {
    started: false,
    view: "module",
    moduleId: null,
    visited: new Set(),
    examPassed: false,
    activeTab: {},
    exam: { phase: "intro", index: 0, questions: [], records: [], answered: false }
  };

  function showScreen(name) {
    portalScreen.classList.toggle("hidden", name !== "portal");
    coverScreen.classList.toggle("hidden", name !== "cover");
    appShell.classList.toggle("hidden", name !== "app");
    if (resetProgressBtn) {
      resetProgressBtn.classList.toggle("hidden", !activeCourse);
    }
    if (readingProgress) {
      readingProgress.classList.toggle("hidden", name !== "app");
      if (name !== "app" && readingProgressFill) {
        readingProgressFill.style.width = "0%";
      } else {
        scheduleReadingProgress();
      }
    }
  }

  function pushUrlUc(ucId) {
    try {
      const url = new URL(window.location.href);
      if (ucId) {
        url.searchParams.set("uc", ucId);
      } else {
        url.searchParams.delete("uc");
      }
      url.hash = "";
      window.history.pushState({ uc: ucId || null }, "", url);
    } catch (_) {
      // Fallback silencioso em ambientes sem suporte a pushState
    }
  }

  async function loadCatalog() {
    if (catalogData) return catalogData;
    const response = await fetch("data/catalog.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao obter data/catalog.json`);
    }
    const parsed = await response.json();
    if (!parsed || !Array.isArray(parsed.courses)) {
      throw new Error("Estrutura de data/catalog.json inválida.");
    }
    catalogData = parsed;
    return catalogData;
  }

  async function loadCourseData(ucId, dataFile) {
    if (courseCache.has(ucId)) return courseCache.get(ucId);
    const path = dataFile || `data/${encodeURIComponent(ucId)}.json`;
    if (!/^data\/[a-z0-9_-]+\.json$/i.test(path)) {
      throw new Error("Caminho de ficheiro de dados inválido.");
    }
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao obter ${path}`);
    }
    const parsed = await response.json();
    if (!parsed || !parsed.meta || !Array.isArray(parsed.modules) || parsed.modules.length === 0) {
      throw new Error("Estrutura do ficheiro JSON inválida ou incompleta.");
    }
    courseCache.set(ucId, parsed);
    return parsed;
  }

  function loadProgress() {
    if (!activeCourse) return;
    const stored = readStoredProgress(
      activeCourse.courseId,
      activeCourse.validModuleIds,
      activeCourse.data.modules.length + 1
    );
    state.visited = stored.visited;
    state.examPassed = stored.examPassed;
  }

  function saveProgress() {
    if (!activeCourse) return;
    try {
      const payload = {
        visited: [...state.visited],
        examPassed: state.examPassed
      };
      window.localStorage.setItem(activeCourse.storageKey, JSON.stringify(payload));
    } catch (_) {
      // Ignora falhas de quota/modo privado
    }
  }

  function clearProgress() {
    if (!activeCourse) return;
    try {
      window.localStorage.removeItem(activeCourse.storageKey);
      const ucKey = `uab_progress_${activeCourse.ucId}`;
      if (ucKey !== activeCourse.storageKey) {
        window.localStorage.removeItem(ucKey);
      }
    } catch (_) {
      // Ignora falhas de armazenamento
    }
  }

  function renderPortalError(detail) {
    portalContainer.innerHTML = `
      <div class="cover-card cover-card-centered">
        <span class="pill-badge pill-error">Erro ao carregar catálogo</span>
        <h1 class="cover-title">Não foi possível abrir o Portal Multi-UC</h1>
        <p class="cover-subtitle">${escapeHtml(detail)}</p>
        <div class="cover-obj-box">
          <h2>Verificações sugeridas</h2>
          <ul>
            <li>Confirme se o ficheiro <code>data/catalog.json</code> existe e contém JSON válido.</li>
            <li>Se estiver a abrir diretamente via <code>file://</code>, inicie um servidor HTTP local (ex.: <code>python3 -m http.server</code>).</li>
          </ul>
        </div>
        <div class="cover-actions">
          <a class="btn btn-primary" href="?uc=sc">Abrir Sistemas Computacionais (sc)</a>
        </div>
        <p class="cover-disclaimer">${escapeHtml(DISCLAIMER_TEXT)}</p>
      </div>`;
  }

  function renderLoadError(ucId, detail) {
    showScreen("cover");
    coverCard.innerHTML = `
      <div class="cover-top-row">
        <span class="pill-badge pill-error">Erro ao carregar curso</span>
        <button type="button" class="back-portal-btn" data-action="go-portal">← Todas as UCs</button>
      </div>
      <h1 class="cover-title">Não foi possível abrir a UC "${escapeHtml(ucId)}"</h1>
      <p class="cover-subtitle">${escapeHtml(detail)}</p>
      <div class="cover-obj-box">
        <h2>Verificações sugeridas</h2>
        <ul>
          <li>Confirme se o ficheiro <code>data/${escapeHtml(ucId)}.json</code> existe e contém JSON válido.</li>
          <li>Se estiver a abrir diretamente via <code>file://</code>, inicie um servidor HTTP local (ex.: <code>python3 -m http.server</code>).</li>
        </ul>
      </div>
      <div class="cover-actions">
        <button type="button" class="btn btn-primary" data-action="go-portal">← Voltar ao Portal de UCs</button>
        <button type="button" class="btn btn-secondary" data-action="open-uc" data-uc="sc">Abrir Sistemas Computacionais</button>
      </div>
      <p class="cover-disclaimer">${escapeHtml(DISCLAIMER_TEXT)}</p>`;
  }

  function renderComingSoon(entry) {
    showScreen("cover");
    document.title = `${entry.title} (Em breve)`;
    coverCard.innerHTML = `
      <div class="cover-top-row">
        <span class="pill-badge pill-soon">${escapeHtml(entry.tag)} · Em breve</span>
        <button type="button" class="back-portal-btn" data-action="go-portal">← Todas as UCs</button>
      </div>
      <h1 class="cover-title">${escapeHtml(entry.title)}</h1>
      <p class="cover-subtitle">${escapeHtml(entry.summary)}</p>
      <div class="cover-obj-box">
        <h2>Estado da Unidade Curricular</h2>
        <ul>
          <li>Os módulos interativos e o simulado desta UC estão atualmente em preparação.</li>
          <li>Volte ao portal para aceder às unidades curriculares já disponíveis.</li>
        </ul>
      </div>
      <div class="cover-actions">
        <button type="button" class="btn btn-primary" data-action="go-portal">← Voltar ao Portal de UCs</button>
      </div>
      <p class="cover-disclaimer">${escapeHtml(DISCLAIMER_TEXT)}</p>`;
  }

  function renderPortal() {
    const courses = catalogData.courses;
    const portalTitle = catalogData.title || "Portal de Apoio ao Estudo · LEI";
    const portalSubtitle = catalogData.subtitle || "Selecione uma unidade curricular para iniciar ou continuar o seu estudo.";
    document.title = portalTitle;

    const cardsHtml = courses.map((uc) => {
      const isActive = uc.status === "active";
      const iconHtml = uc.icon ? `<span class="uc-icon-badge" aria-hidden="true">${uc.icon}</span>` : "";

      if (isActive) {
        const courseData = courseCache.get(uc.id);
        const courseId = courseData?.meta?.courseId || uc.id;
        const validIds = courseData ? new Set(courseData.modules.map((m) => m.id)) : null;
        const totalSections = courseData ? courseData.modules.length + 1 : null;
        const progress = readStoredProgress(courseId, validIds, totalSections);
        const ctaLabel = progress.pct > 0 ? "Continuar estudo →" : "Iniciar estudo →";
        const sectionsText = progress.total > 0
          ? `${progress.done} de ${progress.total} secções`
          : "Pronto a iniciar";

        return `
          <button type="button" class="uc-card is-active" data-action="open-uc" data-uc="${escapeHtml(uc.id)}">
            <span class="uc-card-top">
              <span class="uc-card-head-left">
                ${iconHtml}
                <span class="uc-tag">${escapeHtml(uc.tag)}</span>
              </span>
              <span class="uc-status uc-status-active">Disponível</span>
            </span>
            <span class="uc-card-title">${escapeHtml(uc.title)}</span>
            <span class="uc-card-summary">${escapeHtml(uc.summary)}</span>
            <span class="uc-progress-block">
              <span class="uc-progress-meta">
                <span>${escapeHtml(sectionsText)}</span>
                <span class="uc-progress-pct">${progress.pct}%</span>
              </span>
              <progress class="uc-progress" value="${progress.pct}" max="100" aria-label="Progresso em ${escapeHtml(uc.title)}: ${progress.pct}%"></progress>
            </span>
            <span class="uc-card-cta">${ctaLabel}</span>
          </button>`;
      }

      return `
        <article class="uc-card is-soon" data-uc="${escapeHtml(uc.id)}" aria-disabled="true">
          <div class="uc-card-top">
            <div class="uc-card-head-left">
              ${iconHtml}
              <span class="uc-tag">${escapeHtml(uc.tag)}</span>
            </div>
            <span class="uc-status uc-status-soon">Em breve</span>
          </div>
          <h2 class="uc-card-title">${escapeHtml(uc.title)}</h2>
          <p class="uc-card-summary">${escapeHtml(uc.summary)}</p>
          <div class="uc-card-soon-note">Conteúdos interativos em preparação</div>
        </article>`;
    }).join("");

    portalContainer.innerHTML = `
      <header class="portal-header">
        <div class="portal-header-top">
          <div class="portal-header-meta">
            <span class="pill-badge">Portal Multi-UC · LEI</span>
            <span class="portal-year-tag">Ano letivo de referência: 2026/2027</span>
          </div>
          <button type="button" class="theme-toggle-btn theme-toggle-portal" data-action="toggle-theme" aria-label="Alternar tema claro/escuro" title="Alternar tema"></button>
        </div>
        <h1 class="portal-title">${escapeHtml(portalTitle)}</h1>
        <p class="portal-subtitle">${escapeHtml(portalSubtitle)}</p>
      </header>
      <aside class="portal-framing-box" aria-label="Enquadramento pedagógico e transparência">
        <p>Estes guias não substituem o estudo atento dos Recursos Formativos (RF) nem a prática sistemática indispensável para consolidar a matéria. Concebidos como um fio condutor para articular as diversas fontes e a estrutura de cada unidade curricular, têm como propósito apoiar a organização da aprendizagem, sem substituir o papel da Universidade Aberta nem dos seus docentes.</p>
        <p>O portal e os respetivos conteúdos foram desenvolvidos com o auxílio de Inteligência Artificial (IA) e objeto de revisão humana. Apesar desse cuidado, podem conter imprecisões ou erros; caso detete algum, agradeço a sua identificação na secção de <a class="portal-inline-link" href="https://github.com/mourapj/guia-estudos-lei/issues" target="_blank" rel="noopener noreferrer">Issues do repositório</a> para que possa ser revisto e corrigido.</p>
      </aside>
      <div class="portal-grid">
        ${cardsHtml}
      </div>
      <footer class="portal-footer">
        <span>${escapeHtml(DISCLAIMER_TEXT)}</span>
        <button type="button" class="portal-legal-link" data-action="open-ethics" aria-haspopup="dialog" aria-controls="ethics-modal">Ética, Privacidade e Licença</button>
      </footer>`;
    syncThemeButtons();
  }

  async function openPortal(token) {
    activeCourse = null;
    applyUcIdentity(null);
    showScreen("portal");
    if (!catalogData) {
      portalContainer.innerHTML = `<p class="cover-subtitle u-text-center">A carregar catálogo de unidades curriculares…</p>`;
    }

    try {
      await loadCatalog();
    } catch (err) {
      if (token !== currentRouteToken) return;
      renderPortalError(err instanceof Error ? err.message : "Falha inesperada ao carregar o catálogo.");
      return;
    }

    if (token !== currentRouteToken) return;

    const activeEntries = catalogData.courses.filter((c) => c.status === "active");
    await Promise.allSettled(
      activeEntries.map((entry) => loadCourseData(entry.id, entry.dataFile))
    );

    if (token !== currentRouteToken) return;
    renderPortal();
    window.scrollTo({ top: 0 });
  }

  async function openCourse(ucId, token) {
    if (!/^[a-z0-9_-]+$/i.test(ucId)) {
      activeCourse = null;
      renderLoadError(ucId, "O parâmetro ?uc contém caracteres inválidos.");
      return;
    }

    showScreen("cover");
    if (!courseCache.has(ucId)) {
      coverCard.innerHTML = `<p class="cover-subtitle u-m-0">A carregar conteúdos do curso…</p>`;
    }

    let catalogEntry = null;
    try {
      const cat = await loadCatalog();
      catalogEntry = cat.courses.find((c) => c.id.toLowerCase() === ucId) || null;
    } catch (_) {
      // Permite abrir diretamente ?uc=<id> mesmo se o catálogo falhar
    }

    if (token !== currentRouteToken) return;

    applyUcIdentity(ucId, catalogEntry ? catalogEntry.accent : null);

    if (catalogEntry && catalogEntry.status === "coming-soon") {
      activeCourse = null;
      renderComingSoon(catalogEntry);
      return;
    }

    let data;
    try {
      data = await loadCourseData(ucId, catalogEntry?.dataFile);
    } catch (err) {
      if (token !== currentRouteToken) return;
      activeCourse = null;
      renderLoadError(ucId, err instanceof Error ? err.message : "Falha inesperada ao carregar os dados.");
      return;
    }

    if (token !== currentRouteToken) return;

    activeCourse = buildCourseContext(ucId, data);
    state.started = false;
    state.view = "module";
    state.moduleId = activeCourse.firstModuleId;
    state.visited = new Set();
    state.examPassed = false;
    state.activeTab = {};
    state.exam = { phase: "intro", index: 0, questions: [], records: [], answered: false };

    loadProgress();

    document.title = activeCourse.sidebarSubtitleText
      ? `${activeCourse.sidebarTitleText} (${activeCourse.sidebarSubtitleText})`
      : activeCourse.sidebarTitleText;
    sidebarBrand.textContent = activeCourse.sidebarTitleText;
    sidebarUc.textContent = activeCourse.sidebarSubtitleText;
    mobileUc.textContent = activeCourse.sidebarSubtitleText || activeCourse.sidebarTitleText;

    renderCover();
    renderSidebar();
    showScreen("cover");
    window.scrollTo({ top: 0 });
  }

  function syncRouteFromUrl() {
    const token = ++currentRouteToken;
    const ucId = resolveUcId();
    if (!ucId) {
      openPortal(token);
    } else {
      openCourse(ucId, token);
    }
  }

  function renderCover() {
    if (!activeCourse) return;
    const { meta } = activeCourse;
    const startLabel = state.visited.size > 0 ? "Continuar Curso →" : "Iniciar Curso →";
    coverCard.innerHTML = `
      <div class="cover-top-row">
        <span class="pill-badge">${escapeHtml(meta.badge)}</span>
        <div class="cover-top-actions">
          <button type="button" class="back-portal-btn" data-action="go-portal">← Todas as UCs</button>
          <button type="button" class="theme-toggle-btn" data-action="toggle-theme" aria-label="Alternar tema claro/escuro" title="Alternar tema"></button>
        </div>
      </div>
      <h1 class="cover-title">${escapeHtml(meta.title)}</h1>
      <p class="cover-subtitle">${escapeHtml(meta.subtitle)}</p>
      <div class="cover-obj-box">
        <h2>No final deste curso, será capaz de:</h2>
        <ul>${meta.objectives.map((o) => `<li>${formatMath(o)}</li>`).join("")}</ul>
      </div>
      <div class="cover-actions">
        <button type="button" class="btn btn-primary" data-action="start-course">${startLabel}</button>
        <span class="cover-summary">${escapeHtml(meta.summaryLine)}</span>
      </div>
      <p class="cover-disclaimer">${escapeHtml(DISCLAIMER_TEXT)}</p>`;
    syncThemeButtons();
  }

  function allModulesVisited() {
    if (!activeCourse) return false;
    return activeCourse.data.modules.every((m) => state.visited.has(m.id));
  }

  function updateProgress() {
    if (!activeCourse) return;
    const total = activeCourse.data.modules.length + 1;
    const done = state.visited.size + (state.examPassed ? 1 : 0);
    const pct = Math.round((done / total) * 100);
    document.getElementById("progress-label").textContent = `${done} de ${total} secções`;
    document.getElementById("progress-pct").textContent = `${pct}%`;
    document.getElementById("mobile-progress").textContent = `${pct}%`;
    document.getElementById("progress-fill").style.width = `${pct}%`;
    document.getElementById("progress-bar").setAttribute("aria-valuenow", String(pct));
  }

  function renderSidebar() {
    if (!activeCourse) return;
    const { data, totalExamQuestions } = activeCourse;
    const unlocked = allModulesVisited();
    let html = "";
    data.sections.forEach((sec) => {
      html += `<div class="nav-group-label">${escapeHtml(sec.label)}</div>`;
      sec.moduleIds.forEach((id) => {
        const mod = data.modules.find((x) => x.id === id);
        if (!mod) return;
        const active = state.view === "module" && state.moduleId === id;
        const visited = state.visited.has(id);
        html += `
          <button type="button" class="nav-item ${active ? "active" : ""}" data-action="go-module" data-id="${id}" title="${escapeHtml(mod.fullTitle)}">
            <span class="nav-num">${id}</span>
            <span class="nav-label">${escapeHtml(mod.sidebarTitle)}</span>
            <span class="nav-status">${visited ? "✓" : ""}</span>
          </button>`;
      });
    });
    const examActive = state.view === "exam";
    html += `<div class="nav-group-label">Avaliação Final</div>
      <button type="button" class="nav-item ${examActive ? "active" : ""}" data-action="go-exam" title="Simulado WISEflow (${totalExamQuestions} Questões)">
        <span class="nav-num">★</span>
        <span class="nav-label">Simulado Final</span>
        <span class="nav-status ${unlocked ? "" : "locked"}">${state.examPassed ? "✓" : (unlocked ? "" : "🔒")}</span>
      </button>`;
    sidebarNav.innerHTML = html;
    updateProgress();
  }

  function renderCodeBlock(code, lang, idx) {
    const lines = code.split("\n").map((ln, i) => `<div class="code-line"><span class="line-num">${i + 1}</span><span>${escapeHtml(ln)}</span></div>`).join("");
    return `
      <div class="visual-box">
        <div class="code-header">
          <span>${escapeHtml(lang)}</span>
          <button type="button" class="btn btn-secondary btn-sm" data-action="copy-code" data-code-idx="${idx}">Copiar código</button>
        </div>
        <pre class="code-pre" id="code-block-${idx}">${lines}</pre>
      </div>`;
  }

  function buildConceptPanelInnerHtml(id, mod, tabIdx) {
    const c = mod.concepts[tabIdx];
    const visualHtml = c.type === "svg"
      ? `<div class="visual-box">
           <div class="svg-frame" tabindex="0" role="button" aria-label="Ampliar diagrama: ${escapeHtml(c.caption)}" data-action="zoom-svg" data-caption="${escapeHtml(c.caption)}">${c.svg}</div>
           <div class="zoom-hint"><span>${escapeHtml(c.caption)}</span><span>Clique para ampliar</span></div>
         </div>`
      : renderCodeBlock(c.code, c.lang, `${id}-${tabIdx}`);

    return `
        <div class="concept-grid">
          <div class="concept-prose">
            <h3>${escapeHtml(c.title)}</h3>
            ${formatMath(c.prose)}
          </div>
          <div>${visualHtml}</div>
        </div>`;
  }

  function switchConceptTab(nextTabIdx, options = {}) {
    if (!activeCourse) return;
    const { data } = activeCourse;
    const { focusTab = false } = options;
    const id = state.moduleId;
    const mod = data.modules.find((m) => m.id === id);
    if (!mod || !Array.isArray(mod.concepts) || !mod.concepts.length) return;
    if (!Number.isInteger(nextTabIdx) || nextTabIdx < 0 || nextTabIdx >= mod.concepts.length) return;

    const navConceitos = document.getElementById(`concepts-tabs-${id}`);
    const panelEl = mainContent.querySelector(`[data-concept-panel="${id}"]`);
    if (!navConceitos || !panelEl) {
      state.activeTab[id] = nextTabIdx;
      renderModule(id, { scrollTop: false });
      return;
    }

    const topAntes = navConceitos.getBoundingClientRect().top;
    const alturaAtual = panelEl.offsetHeight;
    if (alturaAtual > 0) {
      panelEl.style.minHeight = `${alturaAtual}px`;
    }

    state.activeTab[id] = nextTabIdx;

    navConceitos.querySelectorAll('[role="tab"][data-action="select-tab"]').forEach((btn) => {
      const isSelected = Number(btn.dataset.tab) === nextTabIdx;
      btn.setAttribute("aria-selected", String(isSelected));
    });

    panelEl.id = `panel-${id}-${nextTabIdx}`;
    panelEl.setAttribute("aria-labelledby", `tab-${id}-${nextTabIdx}`);
    panelEl.innerHTML = buildConceptPanelInnerHtml(id, mod, nextTabIdx);

    const deltaAntes = navConceitos.getBoundingClientRect().top - topAntes;
    if (Math.abs(deltaAntes) > 0.5) {
      window.scrollBy(0, deltaAntes);
    }

    if (focusTab) {
      const targetBtn = document.getElementById(`tab-${id}-${nextTabIdx}`);
      if (targetBtn && typeof targetBtn.focus === "function") {
        try {
          targetBtn.focus({ preventScroll: true });
        } catch (_) {
          targetBtn.focus();
        }
      }
    }

    const releaseMinHeight = () => {
      panelEl.style.minHeight = "";
      const deltaDepois = navConceitos.getBoundingClientRect().top - topAntes;
      if (Math.abs(deltaDepois) > 0.5) {
        window.scrollBy(0, deltaDepois);
      }
      scheduleReadingProgress();
    };

    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(releaseMinHeight);
    } else {
      releaseMinHeight();
    }
  }

  function renderModule(id, options = {}) {
    if (!activeCourse) return;
    const { data } = activeCourse;
    const { persist = true, scrollTop = true } = options;
    const mod = data.modules.find((m) => m.id === id);
    if (!mod) return;

    state.visited.add(id);
    if (persist) saveProgress();

    const tabIdx = state.activeTab[id] || 0;

    const tabsBar = mod.concepts.map((c, idx) => `
      <button type="button" role="tab" class="tab-btn" id="tab-${id}-${idx}"
        aria-selected="${idx === tabIdx}" aria-controls="panel-${id}-${idx}"
        data-action="select-tab" data-tab="${idx}">${escapeHtml(c.title)}</button>`).join("");

    const conceptPanelInner = buildConceptPanelInnerHtml(id, mod, tabIdx);

    const dictHtml = mod.dictionary.map((d, idx) => `
      <div class="acc-item">
        <button type="button" class="acc-trigger" aria-expanded="false" data-action="toggle-acc" data-acc="${idx}">
          <span>${formatMath(d.term)} <small class="acc-read">(${escapeHtml(d.read)})</small></span>
          <span aria-hidden="true">+</span>
        </button>
        <div class="acc-body hidden" id="acc-body-${idx}">${formatMath(d.def)}</div>
      </div>`).join("");

    const stepperHtml = mod.protocol.map((p, idx) => `
      <div class="step-row">
        <span class="step-num">${idx + 1}</span>
        <div>${formatMath(p)}</div>
      </div>`).join("");

    const blanksHtml = mod.blanks.items.map((b, idx) => `
      <div class="blank-row">
        <div>
          ${formatMath(b.before)}
          <input type="text" class="blank-input" id="blank-${id}-${idx}" aria-label="Lacuna ${idx + 1}" placeholder="Resposta..." autocomplete="off">
          ${formatMath(b.after)}
        </div>
        <div id="blank-fb-${id}-${idx}" class="blank-fb hidden"></div>
      </div>`).join("");

    const labHtml = mod.lab.map((l, idx) => `
      <div class="lab-card">
        <p class="lab-q"><strong>Cenário ${idx + 1}:</strong> ${formatMath(l.q)}</p>
        <div id="lab-ans-${id}-${idx}" class="lab-answer hidden">${formatMath(l.a)}</div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-lab" data-target="lab-ans-${id}-${idx}">Revelar resposta</button>
      </div>`).join("");

    const trapsHtml = mod.traps.map((t) => `
      <div class="trap-card">
        <p class="trap-title"><strong>Armadilha:</strong> ${formatMath(t.trap)}</p>
        ${t.fix ? `<p class="trap-fix"><strong>Correção:</strong> ${formatMath(t.fix)}</p>` : ""}
        <div class="trap-rule">Regra de Ouro: ${formatMath(t.rule)}</div>
      </div>`).join("");

    const hasValidVideo = Boolean(mod.video && /^[a-zA-Z0-9_-]{11}$/.test(String(mod.video.id || "")));
    const videoHtml = hasValidVideo ? `
      <h2 class="section-heading"><span class="sec-badge">▶</span> Vídeo de Apoio</h2>
      <div class="card">
        <p class="card-prose-flush">${formatMath(mod.video.intro)}</p>
        <div class="video-wrapper">
          <iframe
            src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(mod.video.id)}?rel=0"
            title="${escapeHtml(mod.video.title)}"
            referrerpolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
            loading="lazy"
          ></iframe>
        </div>
        <div class="video-footer">
          <span><strong>${escapeHtml(mod.video.title)}</strong> (${escapeHtml(mod.video.channel)}) · ${escapeHtml(mod.video.langNote)}</span>
          <a class="video-fallback-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(mod.video.id)}" target="_blank" rel="noopener noreferrer">
            Ver no YouTube ↗
          </a>
        </div>
      </div>` : "";

    const currentPos = data.modules.findIndex((m) => m.id === id);
    const prevId = currentPos > 0 ? data.modules[currentPos - 1].id : null;
    const nextId = currentPos < data.modules.length - 1 ? data.modules[currentPos + 1].id : null;

    mainContent.innerHTML = `
      <div class="module-banner">
        <svg class="banner-motif" viewBox="0 0 120 120" aria-hidden="true">
          <rect x="20" y="20" width="80" height="80" rx="12" fill="none" stroke="#6EE7B7" stroke-width="3"/>
          <rect x="42" y="42" width="36" height="36" rx="6" fill="none" stroke="#38BDF8" stroke-width="2.5"/>
          <line x1="60" y1="4" x2="60" y2="20" stroke="#6EE7B7" stroke-width="3"/>
          <line x1="60" y1="100" x2="60" y2="116" stroke="#6EE7B7" stroke-width="3"/>
          <line x1="4" y1="60" x2="20" y2="60" stroke="#6EE7B7" stroke-width="3"/>
          <line x1="100" y1="60" x2="116" y2="60" stroke="#6EE7B7" stroke-width="3"/>
        </svg>
        <div class="module-kicker">Módulo ${id} de ${data.modules.length}</div>
        <h1 class="module-title">${escapeHtml(mod.fullTitle)}</h1>
      </div>

      <section class="card obj-card">
        <h2>Neste módulo, será capaz de:</h2>
        <ul>${mod.objectives.map((o) => `<li>${formatMath(o)}</li>`).join("")}</ul>
      </section>

      <h2 class="section-heading"><span class="sec-badge">01</span> Intuição e Enquadramento</h2>
      <div class="card"><p class="card-prose-flush">${formatMath(mod.hook)}</p></div>

      ${videoHtml}

      <h2 class="section-heading"><span class="sec-badge">02</span> Conceitos Profundos</h2>
      <div class="tabs-bar" id="concepts-tabs-${id}" role="tablist" aria-label="Conceitos do módulo">${tabsBar}</div>
      <div class="card concept-panel" role="tabpanel" id="panel-${id}-${tabIdx}" data-concept-panel="${id}" aria-labelledby="tab-${id}-${tabIdx}">
        ${conceptPanelInner}
      </div>

      ${mod.simulator ? `
      <h2 class="section-heading"><span class="sec-badge sec-badge-sim">SIM</span> Simulador Interativo</h2>
      <section class="sim-host" id="simulator-mount-${id}" aria-label="Simulador interativo"></section>` : ""}

      <h2 class="section-heading"><span class="sec-badge">03</span> Dicionário de Símbolos e Termos</h2>
      <div>${dictHtml}</div>

      <h2 class="section-heading"><span class="sec-badge">04</span> Protocolo Metódico e Verificação Rápida</h2>
      <div class="stepper">
        ${stepperHtml}
        <div class="sanity-card">
          <span class="sanity-icon" aria-hidden="true">✓</span>
          <div>
            <strong>Verificação Rápida (10 segundos)</strong>
            <p class="sanity-copy">${formatMath(mod.sanityCheck)}</p>
          </div>
        </div>
      </div>

      <h2 class="section-heading"><span class="sec-badge">05</span> Prática Guiada em 3 Degraus</h2>
      <div class="degrau-card">
        <div class="degrau-header">
          <div>
            <span class="degrau-tag">Degrau 1 · Exemplo 100% Narrado</span>
            <h3 class="degrau-title">${escapeHtml(mod.worked.title)}</h3>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-worked" data-target="worked-${id}">Ver resolução narrada passo a passo</button>
        </div>
        <div id="worked-${id}" class="worked-box hidden">${formatMath(mod.worked.body)}</div>
      </div>

      <div class="degrau-card">
        <div class="degrau-header">
          <div>
            <span class="degrau-tag">Degrau 2 · Prática Interativa com Lacunas</span>
            <h3 class="degrau-title">Preencha os pontos de verificação</h3>
          </div>
        </div>
        <p class="blanks-intro">${formatMath(mod.blanks.intro)}</p>
        ${blanksHtml}
        <div class="blank-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="check-blanks" data-id="${id}">Verificar respostas</button>
          <button type="button" class="btn btn-secondary btn-sm hidden" id="show-sol-${id}" data-action="show-solution" data-id="${id}">Mostrar solução</button>
        </div>
      </div>

      <div class="degrau-card">
        <div class="degrau-header">
          <div>
            <span class="degrau-tag">Degrau 3 · Laboratório e Perturbações</span>
            <h3 class="degrau-title">O que acontece se...?</h3>
          </div>
        </div>
        ${labHtml}
      </div>

      <h2 class="section-heading"><span class="sec-badge">06</span> Armadilhas Clássicas de Exame</h2>
      <div>${trapsHtml}</div>

      <footer class="sources-box">
        <strong>Fontes do Módulo:</strong>
        <ul>${mod.sources.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
      </footer>

      <div class="module-nav-footer">
        ${prevId !== null ? `<button type="button" class="btn btn-secondary" data-action="go-module" data-id="${prevId}">← Módulo Anterior</button>` : `<span></span>`}
        ${nextId !== null
          ? `<button type="button" class="btn btn-primary" data-action="go-module" data-id="${nextId}">Módulo Seguinte →</button>`
          : `<button type="button" class="btn btn-primary" data-action="go-exam">Avançar para Simulado Final →</button>`}
      </div>`;

    if (mod.simulator && window.UAbSimulators && typeof window.UAbSimulators.mount === "function") {
      const simContainer = document.getElementById(`simulator-mount-${id}`);
      if (simContainer) {
        window.UAbSimulators.mount(simContainer, mod.simulator);
      }
    }

    renderSidebar();
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (readingProgressFill) readingProgressFill.style.width = "0%";
    }
    scheduleReadingProgress();
  }

  function renderExam() {
    if (!activeCourse) return;
    const { data, totalExamQuestions, sidebarTitleText, sidebarSubtitleText, passScore, passPct } = activeCourse;

    if (!allModulesVisited()) {
      const missing = data.modules.filter((m) => !state.visited.has(m.id));
      mainContent.innerHTML = `
        <div class="exam-card">
          <h1 class="exam-title">Simulado Final Bloqueado 🔒</h1>
          <p class="exam-desc">Para desbloquear o Simulado WISEflow de ${totalExamQuestions} questões, conclua primeiro a visita aos módulos em falta:</p>
          <div class="exam-btn-row">
            ${missing.map((m) => `<button type="button" class="btn btn-secondary btn-sm" data-action="go-module" data-id="${m.id}">Módulo ${m.id}: ${escapeHtml(m.sidebarTitle)}</button>`).join("")}
          </div>
        </div>`;
      renderSidebar();
      return;
    }

    if (state.exam.phase === "intro") {
      mainContent.innerHTML = `
        <div class="exam-card">
          <span class="pill-badge">Avaliação Sumativa · Formato WISEflow</span>
          <h1 class="exam-title exam-title-tight">Simulado Final (${totalExamQuestions} Questões)</h1>
          <p class="exam-desc">Teste o seu domínio transversal dos ${data.modules.length} módulos de ${escapeHtml(sidebarTitleText)} (${escapeHtml(sidebarSubtitleText)}). Cada questão apresenta feedback imediato e explicação detalhada.</p>
          <p class="exam-pass-note">Critério de aprovação: mínimo de ${passScore} em ${totalExamQuestions} respostas corretas (${passPct}%).</p>
          <button type="button" class="btn btn-primary" data-action="start-exam">Iniciar Simulado →</button>
        </div>`;
    } else if (state.exam.phase === "question") {
      const q = state.exam.questions[state.exam.index];
      const letters = ["A", "B", "C", "D"];
      mainContent.innerHTML = `
        <div class="exam-card">
          <div class="exam-meta">
            <strong>Questão ${state.exam.index + 1} de ${state.exam.questions.length}</strong>
            <span class="exam-topic-pill">${escapeHtml(q.topic)}</span>
          </div>
          <p class="exam-question-text">${formatMath(q.question)}</p>
          <div id="exam-options">
            ${q.shuffledOptions.map((opt, idx) => `
              <button type="button" class="exam-option-btn" data-action="answer-exam" data-opt="${idx}">
                <span class="opt-letter">${letters[idx] || String(idx + 1)}</span>
                <span>${formatMath(opt)}</span>
              </button>`).join("")}
          </div>
          <div id="exam-fb-slot"></div>
          <div id="exam-next-slot" class="exam-next-slot hidden">
            <button type="button" class="btn btn-primary" data-action="next-exam">
              ${state.exam.index + 1 < state.exam.questions.length ? "Questão Seguinte →" : "Ver Resultados e Caderno de Erros →"}
            </button>
          </div>
        </div>`;
    } else if (state.exam.phase === "results") {
      const score = state.exam.records.filter((r) => r.isCorrect).length;
      const total = state.exam.records.length;
      const pct = total > 0 ? Math.round((score / total) * 100) : 0;
      const passed = score >= passScore;
      if (passed && !state.examPassed) {
        state.examPassed = true;
        saveProgress();
      }
      const missed = state.exam.records.filter((r) => !r.isCorrect);
      const missedModules = [...new Set(missed.map((r) => r.question.moduleId))];

      const errLogHtml = missed.length === 0
        ? `<p class="errlog-ok">Excelente! Não registou erros nesta sessão.</p>`
        : `<ul class="errlog-list">
            ${missed.map((r) => `<li><strong>${escapeHtml(r.question.topic)}:</strong> ${formatMath(r.question.errorRule)}</li>`).join("")}
           </ul>
           <button type="button" class="btn btn-secondary btn-sm" id="copy-errlog-btn" data-action="copy-errlog">Copiar Caderno de Erros (Markdown)</button>`;

      const reviewHtml = state.exam.records.map((r, i) => `
        <div class="review-item ${r.isCorrect ? "ok" : "err"}">
          <div class="review-head ${r.isCorrect ? "ok" : "err"}">
            Questão ${i + 1} (${r.isCorrect ? "Correta" : "Incorreta"}) · ${escapeHtml(r.question.topic)}
          </div>
          <p class="review-q">${formatMath(r.question.question)}</p>
          <p class="review-ans"><strong>Sua resposta:</strong> ${formatMath(r.chosen)} ${r.isCorrect ? "" : `<br><strong>Resposta correta:</strong> ${formatMath(r.question.correct)}`}</p>
          <p class="review-exp">${formatMath(r.question.explanation)}</p>
        </div>`).join("");

      mainContent.innerHTML = `
        <div class="exam-card exam-card-mb">
          <span class="pill-badge ${passed ? "" : "pill-error"}">
            ${passed ? "Aprovado no Simulado!" : `Ainda não atingiu ${passPct}%`}
          </span>
          <h1 class="exam-title exam-title-score">Pontuação Final: ${score}/${total} (${pct}%)</h1>
          <p class="exam-desc exam-desc-score">
            ${passed
              ? `Parabéns! Completou os ${data.modules.length} módulos e atingiu o patamar de aprovação exigido (${escapeHtml(sidebarSubtitleText)}).`
              : "Reveja os módulos onde registou falhas e repita o simulado com questões e opções baralhadas."}
          </p>
          ${!passed && missedModules.length ? `
            <div class="exam-review-group">
              <strong class="exam-review-label">Rever módulos recomendados:</strong>
              <div class="exam-review-btns">
                ${missedModules.map((mid) => {
                  const m = data.modules.find((x) => x.id === mid);
                  return m ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-module" data-id="${mid}">Módulo ${mid}: ${escapeHtml(m.sidebarTitle)}</button>` : "";
                }).join("")}
              </div>
            </div>` : ""}
          <div class="exam-actions-row">
            <button type="button" class="btn btn-primary" data-action="start-exam">Repetir Simulado</button>
            ${passed ? `<button type="button" class="btn btn-secondary" data-action="reset-course">Reiniciar Curso</button>` : ""}
          </div>
        </div>

        <div class="card errlog-card">
          <h2 class="errlog-title">Caderno de Erros desta Sessão</h2>
          ${errLogHtml}
        </div>

        <h2 class="section-heading"><span class="sec-badge">${total}</span> Revisão Completa das Questões</h2>
        <div>${reviewHtml}</div>`;
    }
    renderSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (readingProgressFill) readingProgressFill.style.width = "0%";
    scheduleReadingProgress();
  }

  function normalizeVal(v) {
    return String(v).trim().toLowerCase().replace(/\u2212/g, "-").replace(/\s+/g, " ").replace(/,/g, ".");
  }

  function normalizeCompact(v) {
    return normalizeVal(v).replace(/\s+/g, "");
  }

  function closeDrawer() {
    sidebar.classList.remove("open");
    drawerBackdrop.classList.remove("open");
  }

  function openLightbox(title, html) {
    lightboxTitle.textContent = title;
    lightboxBody.innerHTML = html;
    lightbox.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    document.getElementById("lightbox-close").focus();
  }

  function closeLightbox() {
    lightbox.classList.add("hidden");
    if (!ethicsModal || ethicsModal.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  function openEthicsModal(triggerEl) {
    if (!ethicsModal) return;
    lastEthicsTrigger = triggerEl || document.activeElement;
    ethicsModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (ethicsModalClose) ethicsModalClose.focus();
  }

  function closeEthicsModal(options = {}) {
    if (!ethicsModal || ethicsModal.classList.contains("hidden")) return;
    const { restoreFocus = true } = options;
    ethicsModal.classList.add("hidden");
    if (lightbox.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
    if (restoreFocus && lastEthicsTrigger && typeof lastEthicsTrigger.focus === "function") {
      lastEthicsTrigger.focus();
    }
    lastEthicsTrigger = null;
  }

  /* Delegação global de eventos */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "toggle-theme") {
      applyTheme(currentTheme === "light" ? "dark" : "light", true);
      return;
    }

    if (action === "open-ethics") {
      openEthicsModal(el);
      return;
    }
    if (action === "close-ethics") {
      closeEthicsModal();
      return;
    }
    if (action === "close-ethics-backdrop" && e.target === ethicsModal) {
      closeEthicsModal();
      return;
    }

    if (action === "open-uc") {
      const ucId = (el.dataset.uc || "").trim().toLowerCase();
      if (!ucId || !/^[a-z0-9_-]+$/i.test(ucId)) return;
      closeDrawer();
      closeLightbox();
      closeEthicsModal({ restoreFocus: false });
      if (resolveUcId() !== ucId) {
        pushUrlUc(ucId);
      }
      syncRouteFromUrl();
      return;
    }

    if (action === "go-portal") {
      closeDrawer();
      closeLightbox();
      closeEthicsModal({ restoreFocus: false });
      if (resolveUcId() !== null) {
        pushUrlUc(null);
      }
      syncRouteFromUrl();
      return;
    }

    if (action === "close-lightbox") {
      closeLightbox();
      return;
    }
    if (action === "close-lightbox-backdrop" && e.target === lightbox) {
      closeLightbox();
      return;
    }

    if (!activeCourse) return;
    const { data, firstModuleId, errorNotebookTitle } = activeCourse;

    if (action === "start-course") {
      state.started = true;
      showScreen("app");
      state.view = "module";
      state.moduleId = firstModuleId;
      renderModule(firstModuleId);
    } else if (action === "go-module") {
      closeDrawer();
      state.view = "module";
      state.moduleId = Number(el.dataset.id);
      renderModule(state.moduleId);
    } else if (action === "go-exam") {
      closeDrawer();
      state.view = "exam";
      if (state.exam.phase !== "question") state.exam.phase = "intro";
      renderExam();
    } else if (action === "toggle-drawer") {
      sidebar.classList.toggle("open");
      drawerBackdrop.classList.toggle("open");
    } else if (action === "close-drawer") {
      closeDrawer();
    } else if (action === "select-tab") {
      e.preventDefault();
      switchConceptTab(Number(el.dataset.tab));
    } else if (action === "zoom-svg") {
      openLightbox(el.dataset.caption || "Diagrama Técnico", el.innerHTML);
    } else if (action === "copy-code") {
      const mod = data.modules.find((m) => m.id === state.moduleId);
      const tabIdx = state.activeTab[state.moduleId] || 0;
      copyText(mod.concepts[tabIdx].code || "");
      el.textContent = "Copiado!";
      setTimeout(() => { el.textContent = "Copiar código"; }, 1600);
    } else if (action === "toggle-acc") {
      const idx = el.dataset.acc;
      const expanded = el.getAttribute("aria-expanded") === "true";
      document.querySelectorAll(".acc-trigger").forEach((b) => {
        b.setAttribute("aria-expanded", "false");
        b.lastElementChild.textContent = "+";
      });
      document.querySelectorAll(".acc-body").forEach((b) => b.classList.add("hidden"));
      if (!expanded) {
        el.setAttribute("aria-expanded", "true");
        el.lastElementChild.textContent = "−";
        document.getElementById(`acc-body-${idx}`).classList.remove("hidden");
      }
    } else if (action === "toggle-worked") {
      const box = document.getElementById(el.dataset.target);
      const hidden = box.classList.toggle("hidden");
      el.textContent = hidden ? "Ver resolução narrada passo a passo" : "Ocultar resolução";
    } else if (action === "toggle-lab") {
      const box = document.getElementById(el.dataset.target);
      const hidden = box.classList.toggle("hidden");
      el.textContent = hidden ? "Revelar resposta" : "Ocultar resposta";
    } else if (action === "check-blanks") {
      const id = Number(el.dataset.id);
      const mod = data.modules.find((m) => m.id === id);
      mod.blanks.items.forEach((b, idx) => {
        const inp = document.getElementById(`blank-${id}-${idx}`);
        const fb = document.getElementById(`blank-fb-${id}-${idx}`);
        const userVal = normalizeVal(inp.value);
        const userCompact = normalizeCompact(inp.value);
        const rawAccepted = [b.expected, ...(b.variants || [])];
        const isOk = rawAccepted.some((v) => normalizeVal(v) === userVal || normalizeCompact(v) === userCompact);
        inp.classList.toggle("ok", isOk);
        inp.classList.toggle("err", !isOk);
        fb.classList.remove("hidden", "ok", "err");
        fb.classList.add(isOk ? "ok" : "err");
        fb.innerHTML = isOk ? `✓ Correto! ${formatMath(b.hint)}` : `✗ Tente novamente. Dica: ${formatMath(b.hint)}`;
      });
      document.getElementById(`show-sol-${id}`).classList.remove("hidden");
    } else if (action === "show-solution") {
      const id = Number(el.dataset.id);
      const mod = data.modules.find((m) => m.id === id);
      mod.blanks.items.forEach((b, idx) => {
        const inp = document.getElementById(`blank-${id}-${idx}`);
        const fb = document.getElementById(`blank-fb-${id}-${idx}`);
        inp.value = b.expected;
        inp.classList.remove("err");
        inp.classList.add("ok");
        fb.classList.remove("hidden", "err");
        fb.classList.add("ok");
        fb.innerHTML = `Solução: ${escapeHtml(b.expected)} · ${formatMath(b.hint)}`;
      });
    } else if (action === "start-exam") {
      state.exam = {
        phase: "question",
        index: 0,
        answered: false,
        records: [],
        questions: shuffle(data.exam).map((q) => ({ ...q, shuffledOptions: shuffle(q.options) }))
      };
      renderExam();
    } else if (action === "answer-exam" && !state.exam.answered) {
      state.exam.answered = true;
      const q = state.exam.questions[state.exam.index];
      const optIdx = Number(el.dataset.opt);
      const chosen = q.shuffledOptions[optIdx];
      const isCorrect = chosen === q.correct;
      state.exam.records.push({ question: q, chosen, isCorrect });

      document.querySelectorAll(".exam-option-btn").forEach((btn, i) => {
        btn.disabled = true;
        const val = q.shuffledOptions[i];
        if (val === q.correct) btn.classList.add("correct");
        else if (i === optIdx && !isCorrect) btn.classList.add("wrong");
      });

      document.getElementById("exam-fb-slot").innerHTML = `
        <div class="exam-fb ${isCorrect ? "correct" : "wrong"}">
          <strong class="exam-fb-title">${isCorrect ? "Resposta correta!" : "Resposta incorreta."}</strong>
          <p class="exam-fb-body">${formatMath(q.explanation)}</p>
        </div>`;
      document.getElementById("exam-next-slot").classList.remove("hidden");
    } else if (action === "next-exam") {
      if (state.exam.index + 1 < state.exam.questions.length) {
        state.exam.index++;
        state.exam.answered = false;
      } else {
        state.exam.phase = "results";
      }
      renderExam();
    } else if (action === "copy-errlog") {
      const missed = state.exam.records.filter((r) => !r.isCorrect);
      const md = `# ${errorNotebookTitle}\n\n` +
        missed.map((r) => `- **${r.question.topic}:** ${htmlToPlainMath(r.question.errorRule)}`).join("\n");
      copyText(md);
      el.textContent = "Copiado em Markdown!";
      setTimeout(() => { el.textContent = "Copiar Caderno de Erros (Markdown)"; }, 1800);
    } else if (action === "reset-progress") {
      const confirmed = window.confirm(
        "Tens a certeza de que pretendes apagar todo o teu progresso nesta unidade curricular e recomeçar do início?"
      );
      if (!confirmed) return;
      closeDrawer();
      closeLightbox();
      clearProgress();
      state.started = false;
      state.view = "module";
      state.moduleId = firstModuleId;
      state.visited.clear();
      state.examPassed = false;
      state.activeTab = {};
      state.exam = { phase: "intro", index: 0, questions: [], records: [], answered: false };
      renderSidebar();
      renderCover();
      showScreen("cover");
      window.scrollTo({ top: 0 });
    } else if (action === "reset-course") {
      state.visited.clear();
      state.examPassed = false;
      state.activeTab = {};
      state.exam = { phase: "intro", index: 0, questions: [], records: [], answered: false };
      clearProgress();
      state.view = "module";
      state.moduleId = firstModuleId;
      renderModule(firstModuleId, { persist: false });
    }
  });

  /* Suporte de teclado para abas (setas), zoom SVG (Enter/Space) e fecho de modais (ESC) */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (ethicsModal && !ethicsModal.classList.contains("hidden")) {
        closeEthicsModal();
        return;
      }
      if (!lightbox.classList.contains("hidden")) {
        closeLightbox();
        return;
      }
    }
    if (!activeCourse) return;
    if ((e.key === "Enter" || e.key === " ") && document.activeElement?.dataset?.action === "zoom-svg") {
      e.preventDefault();
      openLightbox(document.activeElement.dataset.caption || "Diagrama Técnico", document.activeElement.innerHTML);
    }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && document.activeElement?.getAttribute("role") === "tab" && document.activeElement?.dataset?.action === "select-tab") {
      e.preventDefault();
      const tabs = [...document.querySelectorAll('[role="tab"][data-action="select-tab"]')];
      const cur = tabs.indexOf(document.activeElement);
      if (cur >= 0) {
        const next = e.key === "ArrowRight" ? (cur + 1) % tabs.length : (cur - 1 + tabs.length) % tabs.length;
        switchConceptTab(next, { focusTab: true });
      }
    }
  });

  /* Barra de progresso de leitura no scroll */
  window.addEventListener("scroll", scheduleReadingProgress, { passive: true });
  window.addEventListener("resize", scheduleReadingProgress, { passive: true });

  /* Navegação Avançar / Recuar do navegador */
  window.addEventListener("popstate", () => {
    closeDrawer();
    closeLightbox();
    closeEthicsModal({ restoreFocus: false });
    syncRouteFromUrl();
  });

  initTheme();
  syncRouteFromUrl();
});
