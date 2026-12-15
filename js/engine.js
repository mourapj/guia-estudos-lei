/* ==========================================================================
   Motor Genérico de Cursos Interativos (UAb)
   - Renderizador local de fórmulas LaTeX -> HTML (sem CDN externa)
   - Carregamento dinâmico via ?uc=<id> (omissão: "sc") -> data/<id>.json
   - Persistência de progresso em localStorage ("uab_progress_<courseId>")
   ========================================================================== */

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
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
  return raw || "sc";
}

document.addEventListener("DOMContentLoaded", async () => {
  const coverScreen = document.getElementById("cover-screen");
  const coverCard = document.getElementById("cover-card");
  const appShell = document.getElementById("app-shell");
  const sidebar = document.getElementById("sidebar");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const sidebarBrand = document.getElementById("sidebar-brand");
  const sidebarUc = document.getElementById("sidebar-uc");
  const mobileUc = document.getElementById("mobile-uc");
  const sidebarNav = document.getElementById("sidebar-nav");
  const mainContent = document.getElementById("main-content");
  const lightbox = document.getElementById("lightbox");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxBody = document.getElementById("lightbox-body");

  function renderLoadError(ucId, detail) {
    coverCard.innerHTML = `
      <span class="pill-badge pill-error">Erro ao carregar curso</span>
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
        <a class="btn btn-primary" href="?uc=sc">Abrir UC por omissão (sc)</a>
      </div>`;
  }

  const ucId = resolveUcId();
  if (!/^[a-z0-9_-]+$/i.test(ucId)) {
    renderLoadError(ucId, "O parâmetro ?uc contém caracteres inválidos.");
    return;
  }

  let COURSE_DATA;
  try {
    const response = await fetch(`data/${encodeURIComponent(ucId)}.json`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao obter data/${ucId}.json`);
    }
    COURSE_DATA = await response.json();
    if (!COURSE_DATA || !COURSE_DATA.meta || !Array.isArray(COURSE_DATA.modules) || COURSE_DATA.modules.length === 0) {
      throw new Error("Estrutura do ficheiro JSON inválida ou incompleta.");
    }
  } catch (err) {
    renderLoadError(ucId, err instanceof Error ? err.message : "Falha inesperada ao carregar os dados.");
    return;
  }

  const meta = COURSE_DATA.meta;
  const courseId = meta.courseId || ucId;
  const storageKey = `uab_progress_${courseId}`;
  const sidebarTitleText = meta.sidebarTitle || meta.title;
  const sidebarSubtitleText = meta.sidebarSubtitle || meta.badge || "";
  const totalExamQuestions = Array.isArray(COURSE_DATA.exam) ? COURSE_DATA.exam.length : 0;
  const passScore = Number.isFinite(meta.passScore) ? meta.passScore : Math.ceil(totalExamQuestions * 0.8);
  const passPct = totalExamQuestions > 0 ? Math.round((passScore / totalExamQuestions) * 100) : 80;
  const errorNotebookTitle = meta.errorNotebookTitle || `Caderno de Erros — ${sidebarTitleText}`;
  const firstModuleId = COURSE_DATA.modules[0].id;
  const validModuleIds = new Set(COURSE_DATA.modules.map((m) => m.id));

  document.title = sidebarSubtitleText
    ? `${sidebarTitleText} (${sidebarSubtitleText})`
    : sidebarTitleText;
  sidebarBrand.textContent = sidebarTitleText;
  sidebarUc.textContent = sidebarSubtitleText;
  mobileUc.textContent = sidebarSubtitleText || sidebarTitleText;

  const state = {
    started: false,
    view: "module",
    moduleId: firstModuleId,
    visited: new Set(),
    examPassed: false,
    activeTab: {},
    exam: { phase: "intro", index: 0, questions: [], records: [], answered: false }
  };

  function loadProgress() {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.visited)) {
        parsed.visited.forEach((id) => {
          const numId = Number(id);
          if (validModuleIds.has(numId)) state.visited.add(numId);
        });
      }
      if (parsed && typeof parsed.examPassed === "boolean") {
        state.examPassed = parsed.examPassed;
      }
    } catch (_) {
      // Ignora erros de armazenamento indisponível ou dados corrompidos
    }
  }

  function saveProgress() {
    try {
      const payload = {
        visited: [...state.visited],
        examPassed: state.examPassed
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch (_) {
      // Ignora falhas de quota/modo privado
    }
  }

  function clearProgress() {
    try {
      window.localStorage.removeItem(storageKey);
    } catch (_) {
      // Ignora falhas de armazenamento
    }
  }

  function renderCover() {
    const startLabel = state.visited.size > 0 ? "Continuar Curso →" : "Iniciar Curso →";
    coverCard.innerHTML = `
      <span class="pill-badge">${escapeHtml(meta.badge)}</span>
      <h1 class="cover-title">${escapeHtml(meta.title)}</h1>
      <p class="cover-subtitle">${escapeHtml(meta.subtitle)}</p>
      <div class="cover-obj-box">
        <h2>No final deste curso, será capaz de:</h2>
        <ul>${meta.objectives.map((o) => `<li>${escapeHtml(o)}</li>`).join("")}</ul>
      </div>
      <div class="cover-actions">
        <button type="button" class="btn btn-primary" data-action="start-course">${startLabel}</button>
        <span class="cover-summary">${escapeHtml(meta.summaryLine)}</span>
      </div>
      <p class="cover-disclaimer">Ferramenta independente de apoio ao estudo desenvolvida por Paulo Moura · Sem afiliação oficial com a Universidade Aberta.</p>`;
  }

  function allModulesVisited() {
    return COURSE_DATA.modules.every((m) => state.visited.has(m.id));
  }

  function updateProgress() {
    const total = COURSE_DATA.modules.length + 1;
    const done = state.visited.size + (state.examPassed ? 1 : 0);
    const pct = Math.round((done / total) * 100);
    document.getElementById("progress-label").textContent = `${done} de ${total} secções`;
    document.getElementById("progress-pct").textContent = `${pct}%`;
    document.getElementById("mobile-progress").textContent = `${pct}%`;
    document.getElementById("progress-fill").style.width = `${pct}%`;
    document.getElementById("progress-bar").setAttribute("aria-valuenow", String(pct));
  }

  function renderSidebar() {
    const unlocked = allModulesVisited();
    let html = "";
    COURSE_DATA.sections.forEach((sec) => {
      html += `<div class="nav-group-label">${escapeHtml(sec.label)}</div>`;
      sec.moduleIds.forEach((id) => {
        const mod = COURSE_DATA.modules.find((x) => x.id === id);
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

  function renderModule(id, options = {}) {
    const { persist = true } = options;
    const mod = COURSE_DATA.modules.find((m) => m.id === id);
    if (!mod) return;

    state.visited.add(id);
    if (persist) saveProgress();

    const tabIdx = state.activeTab[id] || 0;

    const tabsBar = mod.concepts.map((c, idx) => `
      <button type="button" role="tab" class="tab-btn" id="tab-${id}-${idx}"
        aria-selected="${idx === tabIdx}" aria-controls="panel-${id}-${idx}"
        data-action="select-tab" data-tab="${idx}">${escapeHtml(c.title)}</button>`).join("");

    const c = mod.concepts[tabIdx];
    const visualHtml = c.type === "svg"
      ? `<div class="visual-box">
           <div class="svg-frame" tabindex="0" role="button" aria-label="Ampliar diagrama: ${escapeHtml(c.caption)}" data-action="zoom-svg" data-caption="${escapeHtml(c.caption)}">${c.svg}</div>
           <div class="zoom-hint"><span>${escapeHtml(c.caption)}</span><span>Clique para ampliar</span></div>
         </div>`
      : renderCodeBlock(c.code, c.lang, `${id}-${tabIdx}`);

    const dictHtml = mod.dictionary.map((d, idx) => `
      <div class="acc-item">
        <button type="button" class="acc-trigger" aria-expanded="false" data-action="toggle-acc" data-acc="${idx}">
          <span>${escapeHtml(d.term)} <small style="color:var(--text-muted); font-weight:400;">(${escapeHtml(d.read)})</small></span>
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
        <p style="margin:0 0 0.5rem;"><strong>Cenário ${idx + 1}:</strong> ${formatMath(l.q)}</p>
        <div id="lab-ans-${id}-${idx}" class="lab-answer hidden">${formatMath(escapeHtml(l.a))}</div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-lab" data-target="lab-ans-${id}-${idx}">Revelar resposta</button>
      </div>`).join("");

    const trapsHtml = mod.traps.map((t) => `
      <div class="trap-card">
        <p style="margin:0 0 0.4rem;"><strong>Armadilha:</strong> ${formatMath(t.trap)}</p>
        <p style="margin:0; color:var(--text-sec);"><strong>Correção:</strong> ${formatMath(t.fix)}</p>
        <div class="trap-rule">Regra de Ouro: ${escapeHtml(t.rule)}</div>
      </div>`).join("");

    const currentPos = COURSE_DATA.modules.findIndex((m) => m.id === id);
    const prevId = currentPos > 0 ? COURSE_DATA.modules[currentPos - 1].id : null;
    const nextId = currentPos < COURSE_DATA.modules.length - 1 ? COURSE_DATA.modules[currentPos + 1].id : null;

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
        <div class="module-kicker">Módulo ${id} de ${COURSE_DATA.modules.length}</div>
        <h1 class="module-title">${escapeHtml(mod.fullTitle)}</h1>
      </div>

      <section class="card obj-card">
        <h2>Neste módulo, será capaz de:</h2>
        <ul>${mod.objectives.map((o) => `<li>${formatMath(o)}</li>`).join("")}</ul>
      </section>

      <h2 class="section-heading"><span class="sec-badge">01</span> Intuição e Enquadramento</h2>
      <div class="card"><p style="margin:0; color:var(--text-sec);">${formatMath(mod.hook)}</p></div>

      <h2 class="section-heading"><span class="sec-badge">02</span> Conceitos Profundos</h2>
      <div class="tabs-bar" role="tablist" aria-label="Conceitos do módulo">${tabsBar}</div>
      <div class="card" role="tabpanel" id="panel-${id}-${tabIdx}" aria-labelledby="tab-${id}-${tabIdx}">
        <div class="concept-grid">
          <div class="concept-prose">
            <h3>${escapeHtml(c.title)}</h3>
            ${formatMath(c.prose)}
          </div>
          <div>${visualHtml}</div>
        </div>
      </div>

      <h2 class="section-heading"><span class="sec-badge">03</span> Dicionário de Símbolos e Termos</h2>
      <div>${dictHtml}</div>

      <h2 class="section-heading"><span class="sec-badge">04</span> Protocolo Metódico e Verificação Rápida</h2>
      <div class="stepper">
        ${stepperHtml}
        <div class="sanity-card">
          <span class="sanity-icon" aria-hidden="true">✓</span>
          <div>
            <strong>Verificação Rápida (10 segundos)</strong>
            <p style="margin:0.25rem 0 0;">${formatMath(mod.sanityCheck)}</p>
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
        <p style="margin:0 0 0.9rem; color:var(--text-sec);">${formatMath(mod.blanks.intro)}</p>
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
        ${prevId ? `<button type="button" class="btn btn-secondary" data-action="go-module" data-id="${prevId}">← Módulo Anterior</button>` : `<span></span>`}
        ${nextId
          ? `<button type="button" class="btn btn-primary" data-action="go-module" data-id="${nextId}">Módulo Seguinte →</button>`
          : `<button type="button" class="btn btn-primary" data-action="go-exam">Avançar para Simulado Final →</button>`}
      </div>`;

    renderSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderExam() {
    if (!allModulesVisited()) {
      const missing = COURSE_DATA.modules.filter((m) => !state.visited.has(m.id));
      mainContent.innerHTML = `
        <div class="exam-card">
          <h1 style="margin-top:0;">Simulado Final Bloqueado 🔒</h1>
          <p style="color:var(--text-sec);">Para desbloquear o Simulado WISEflow de ${totalExamQuestions} questões, conclua primeiro a visita aos módulos em falta:</p>
          <div style="display:flex; flex-wrap:wrap; gap:0.6rem; margin-top:1rem;">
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
          <h1 style="margin:0 0 0.6rem;">Simulado Final (${totalExamQuestions} Questões)</h1>
          <p style="color:var(--text-sec);">Teste o seu domínio transversal dos ${COURSE_DATA.modules.length} módulos de ${escapeHtml(sidebarTitleText)} (${escapeHtml(sidebarSubtitleText)}). Cada questão apresenta feedback imediato e explicação detalhada.</p>
          <p style="color:#6EE7B7; font-weight:600;">Critério de aprovação: mínimo de ${passScore} em ${totalExamQuestions} respostas corretas (${passPct}%).</p>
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
          <p style="font-size:1.08rem; margin:0 0 1.2rem;">${formatMath(q.question)}</p>
          <div id="exam-options">
            ${q.shuffledOptions.map((opt, idx) => `
              <button type="button" class="exam-option-btn" data-action="answer-exam" data-opt="${idx}">
                <span class="opt-letter">${letters[idx] || String(idx + 1)}</span>
                <span>${formatMath(opt)}</span>
              </button>`).join("")}
          </div>
          <div id="exam-fb-slot"></div>
          <div id="exam-next-slot" class="hidden" style="margin-top:1rem;">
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
        ? `<p style="color:#6EE7B7; margin:0;">Excelente! Não registou erros nesta sessão.</p>`
        : `<ul style="margin:0.5rem 0 1rem; padding-left:1.2rem; color:var(--text-sec);">
            ${missed.map((r) => `<li style="margin-bottom:0.45rem;"><strong>${escapeHtml(r.question.topic)}:</strong> ${escapeHtml(r.question.errorRule)}</li>`).join("")}
           </ul>
           <button type="button" class="btn btn-secondary btn-sm" id="copy-errlog-btn" data-action="copy-errlog">Copiar Caderno de Erros (Markdown)</button>`;

      const reviewHtml = state.exam.records.map((r, i) => `
        <div class="review-item ${r.isCorrect ? "ok" : "err"}">
          <div style="font-weight:700; margin-bottom:0.35rem; color:${r.isCorrect ? "#6EE7B7" : "#FCA5A5"};">
            Questão ${i + 1} (${r.isCorrect ? "Correta" : "Incorreta"}) · ${escapeHtml(r.question.topic)}
          </div>
          <p style="margin:0 0 0.4rem;">${formatMath(r.question.question)}</p>
          <p style="margin:0 0 0.35rem; color:var(--text-sec);"><strong>Sua resposta:</strong> ${formatMath(r.chosen)} ${r.isCorrect ? "" : `<br><strong>Resposta correta:</strong> ${formatMath(r.question.correct)}`}</p>
          <p style="margin:0; color:var(--text-muted); font-size:0.92rem;">${formatMath(r.question.explanation)}</p>
        </div>`).join("");

      mainContent.innerHTML = `
        <div class="exam-card" style="margin-bottom:1.25rem;">
          <span class="pill-badge ${passed ? "" : "pill-error"}">
            ${passed ? "Aprovado no Simulado!" : `Ainda não atingiu ${passPct}%`}
          </span>
          <h1 style="margin:0 0 0.4rem;">Pontuação Final: ${score}/${total} (${pct}%)</h1>
          <p style="color:var(--text-sec); margin:0 0 1.2rem;">
            ${passed
              ? `Parabéns! Completou os ${COURSE_DATA.modules.length} módulos e atingiu o patamar de aprovação exigido (${escapeHtml(sidebarSubtitleText)}).`
              : "Reveja os módulos onde registou falhas e repita o simulado com questões e opções baralhadas."}
          </p>
          ${!passed && missedModules.length ? `
            <div style="margin-bottom:1rem;">
              <strong style="display:block; margin-bottom:0.45rem;">Rever módulos recomendados:</strong>
              <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
                ${missedModules.map((mid) => {
                  const m = COURSE_DATA.modules.find((x) => x.id === mid);
                  return m ? `<button type="button" class="btn btn-secondary btn-sm" data-action="go-module" data-id="${mid}">Módulo ${mid}: ${escapeHtml(m.sidebarTitle)}</button>` : "";
                }).join("")}
              </div>
            </div>` : ""}
          <div style="display:flex; flex-wrap:wrap; gap:0.75rem;">
            <button type="button" class="btn btn-primary" data-action="start-exam">Repetir Simulado</button>
            ${passed ? `<button type="button" class="btn btn-secondary" data-action="reset-course">Reiniciar Curso</button>` : ""}
          </div>
        </div>

        <div class="card" style="border-left:4px solid var(--amber);">
          <h2 style="margin:0 0 0.6rem; font-size:1.1rem; color:#FDE68A;">Caderno de Erros desta Sessão</h2>
          ${errLogHtml}
        </div>

        <h2 class="section-heading"><span class="sec-badge">${total}</span> Revisão Completa das Questões</h2>
        <div>${reviewHtml}</div>`;
    }
    renderSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function normalizeVal(v) {
    return String(v).trim().toLowerCase().replace(/\s+/g, " ").replace(/,/g, ".");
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
    document.body.style.overflow = "";
  }

  /* Delegação global de eventos */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;

    if (action === "start-course") {
      state.started = true;
      coverScreen.classList.add("hidden");
      appShell.classList.remove("hidden");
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
      state.activeTab[state.moduleId] = Number(el.dataset.tab);
      renderModule(state.moduleId);
    } else if (action === "zoom-svg") {
      openLightbox(el.dataset.caption || "Diagrama Técnico", el.innerHTML);
    } else if (action === "close-lightbox") {
      closeLightbox();
    } else if (action === "close-lightbox-backdrop" && e.target === lightbox) {
      closeLightbox();
    } else if (action === "copy-code") {
      const mod = COURSE_DATA.modules.find((m) => m.id === state.moduleId);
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
      const mod = COURSE_DATA.modules.find((m) => m.id === id);
      mod.blanks.items.forEach((b, idx) => {
        const inp = document.getElementById(`blank-${id}-${idx}`);
        const fb = document.getElementById(`blank-fb-${id}-${idx}`);
        const userVal = normalizeVal(inp.value);
        const accepted = [b.expected, ...(b.variants || [])].map(normalizeVal);
        const isOk = accepted.includes(userVal);
        inp.classList.toggle("ok", isOk);
        inp.classList.toggle("err", !isOk);
        fb.classList.remove("hidden", "ok", "err");
        fb.classList.add(isOk ? "ok" : "err");
        fb.textContent = isOk ? `✓ Correto! ${b.hint}` : `✗ Tente novamente. Dica: ${b.hint}`;
      });
      document.getElementById(`show-sol-${id}`).classList.remove("hidden");
    } else if (action === "show-solution") {
      const id = Number(el.dataset.id);
      const mod = COURSE_DATA.modules.find((m) => m.id === id);
      mod.blanks.items.forEach((b, idx) => {
        const inp = document.getElementById(`blank-${id}-${idx}`);
        const fb = document.getElementById(`blank-fb-${id}-${idx}`);
        inp.value = b.expected;
        inp.classList.remove("err");
        inp.classList.add("ok");
        fb.classList.remove("hidden", "err");
        fb.classList.add("ok");
        fb.textContent = `Solução: ${b.expected} · ${b.hint}`;
      });
    } else if (action === "start-exam") {
      state.exam = {
        phase: "question",
        index: 0,
        answered: false,
        records: [],
        questions: shuffle(COURSE_DATA.exam).map((q) => ({ ...q, shuffledOptions: shuffle(q.options) }))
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
          <strong style="display:block; margin-bottom:0.35rem;">${isCorrect ? "Resposta correta!" : "Resposta incorreta."}</strong>
          <p style="margin:0;">${formatMath(q.explanation)}</p>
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
        missed.map((r) => `- **${r.question.topic}:** ${r.question.errorRule}`).join("\n");
      copyText(md);
      el.textContent = "Copiado em Markdown!";
      setTimeout(() => { el.textContent = "Copiar Caderno de Erros (Markdown)"; }, 1800);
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

  /* Suporte de teclado para abas (setas), zoom SVG (Enter/Space) e fecho do lightbox (ESC) */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lightbox.classList.contains("hidden")) {
      closeLightbox();
    }
    if ((e.key === "Enter" || e.key === " ") && document.activeElement?.dataset?.action === "zoom-svg") {
      e.preventDefault();
      openLightbox(document.activeElement.dataset.caption || "Diagrama Técnico", document.activeElement.innerHTML);
    }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && document.activeElement?.getAttribute("role") === "tab") {
      const tabs = [...document.querySelectorAll('[role="tab"]')];
      const cur = tabs.indexOf(document.activeElement);
      if (cur >= 0) {
        const next = e.key === "ArrowRight" ? (cur + 1) % tabs.length : (cur - 1 + tabs.length) % tabs.length;
        state.activeTab[state.moduleId] = next;
        renderModule(state.moduleId);
        document.getElementById(`tab-${state.moduleId}-${next}`)?.focus();
      }
    }
  });

  loadProgress();
  renderCover();
  renderSidebar();
});
