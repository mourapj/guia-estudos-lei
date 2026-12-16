/* ==========================================================================
   Simuladores Interativos · Portal Multi-UC (LEI)
   API pública: window.UAbSimulators.mount(container, simulatorId)
   - "base-converter": Conversor de Bases (Dec/Bin/Oct/Hex) & Complemento para 2
   - "amdahl-calculator": Tempo de CPU (Iron Law) & Lei de Amdahl
   - "cpu-scheduler": Escalonador de CPU (FIFO, SJF não-preemptivo, Round-Robin)
   - "prob-distributions": Distribuições de Probabilidade (Binomial, Poisson, Normal, Exponencial)
   ========================================================================== */
(function (global) {
  "use strict";

  const simStateStore = {};

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatPtInt(bigVal) {
    const neg = bigVal < 0n;
    const digits = (neg ? -bigVal : bigVal).toString();
    const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
    return neg ? `−${grouped}` : grouped;
  }

  function formatPtDec(num, decimals = 2) {
    if (!Number.isFinite(num)) return "—";
    return num.toFixed(decimals).replace(".", ",");
  }

  function groupNibbles(binStr) {
    const clean = String(binStr).replace(/\s+/g, "");
    const parts = [];
    for (let i = 0; i < clean.length; i += 4) {
      parts.push(clean.slice(i, i + 4));
    }
    return parts.join(" ");
  }

  function groupHex(hexStr) {
    const clean = String(hexStr).toUpperCase();
    if (clean.length <= 4) return clean;
    const parts = [];
    for (let i = 0; i < clean.length; i += 4) {
      parts.push(clean.slice(i, i + 4));
    }
    return parts.join(" ");
  }

  function invertBits(binStr) {
    let out = "";
    for (let i = 0; i < binStr.length; i++) {
      out += binStr[i] === "0" ? "1" : "0";
    }
    return out;
  }

  /* ========================================================================
     SIMULADOR 1: Conversor de Bases e Complemento para 2 ("base-converter")
     ======================================================================== */
  function mountBaseConverter(container) {
    const saved = simStateStore["base-converter"] || {
      width: 8,
      signed: true,
      value: -42n,
      rawInput: "-42",
      sourceBase: 10
    };
    simStateStore["base-converter"] = saved;

    const uid = "bc";

    container.innerHTML = `
      <div class="sim-shell" data-sim="base-converter">
        <div class="sim-header">
          <div>
            <h3 class="sim-title">Conversor de Bases e Complemento para 2</h3>
            <p class="sim-desc">Edite qualquer base ou clique diretamente nos bits para observar a representação binária em <em>nibbles</em> e o processo de Complemento para 2.</p>
          </div>
          <div class="sim-presets" aria-label="Exemplos rápidos">
            <span class="sim-presets-label">Exemplos:</span>
            <button type="button" class="sim-chip" data-bc-preset="-42">−42</button>
            <button type="button" class="sim-chip" data-bc-preset="127">127</button>
            <button type="button" class="sim-chip" data-bc-preset="-128">−128</button>
            <button type="button" class="sim-chip" data-bc-preset="255">255</button>
          </div>
        </div>

        <div class="sim-controls-bar">
          <div class="sim-control-group" role="group" aria-label="Largura de palavra">
            <span class="sim-control-label">Largura (n bits)</span>
            <div class="sim-seg-group">
              ${[4, 8, 16, 32].map((w) => `<button type="button" class="sim-seg-btn" data-bc-width="${w}" aria-pressed="${saved.width === w}">${w} bits</button>`).join("")}
            </div>
          </div>

          <div class="sim-control-group" role="group" aria-label="Modo de sinal">
            <span class="sim-control-label">Interpretação</span>
            <div class="sim-seg-group">
              <button type="button" class="sim-seg-btn" data-bc-signed="true" aria-pressed="${saved.signed}">Com Sinal (C2)</button>
              <button type="button" class="sim-seg-btn" data-bc-signed="false" aria-pressed="${!saved.signed}">Sem Sinal</button>
            </div>
          </div>
        </div>

        <div id="${uid}-range" class="sim-range-banner" aria-live="polite"></div>
        <div id="${uid}-alert" class="sim-alert hidden" role="alert"></div>

        <div class="sim-bases-grid">
          <div class="sim-field">
            <label for="${uid}-dec" class="sim-label">Decimal <span class="sim-base-tag">Base 10</span></label>
            <input id="${uid}-dec" type="text" class="sim-input sim-mono" data-bc-base="10" autocomplete="off" spellcheck="false" inputmode="text">
          </div>
          <div class="sim-field">
            <label for="${uid}-bin" class="sim-label">Binário <span class="sim-base-tag">Base 2 · Nibbles</span></label>
            <input id="${uid}-bin" type="text" class="sim-input sim-mono" data-bc-base="2" autocomplete="off" spellcheck="false">
          </div>
          <div class="sim-field">
            <label for="${uid}-oct" class="sim-label">Octal <span class="sim-base-tag">Base 8</span></label>
            <input id="${uid}-oct" type="text" class="sim-input sim-mono" data-bc-base="8" autocomplete="off" spellcheck="false">
          </div>
          <div class="sim-field">
            <label for="${uid}-hex" class="sim-label">Hexadecimal <span class="sim-base-tag">Base 16</span></label>
            <input id="${uid}-hex" type="text" class="sim-input sim-mono" data-bc-base="16" autocomplete="off" spellcheck="false">
          </div>
        </div>

        <div class="sim-bitstrip-wrap">
          <div class="sim-bitstrip-head">
            <span class="sim-control-label">Representação Interativa por Nibbles (clique num bit para alternar)</span>
            <span id="${uid}-msb-info" class="sim-msb-info"></span>
          </div>
          <div id="${uid}-bitstrip" class="sim-bitstrip" role="group" aria-label="Bits da palavra"></div>
        </div>

        <div id="${uid}-steps" class="sim-steps-box" aria-live="polite"></div>
      </div>
    `;

    const shell = container.firstElementChild;
    const rangeEl = shell.querySelector(`#${uid}-range`);
    const alertEl = shell.querySelector(`#${uid}-alert`);
    const decInput = shell.querySelector(`#${uid}-dec`);
    const binInput = shell.querySelector(`#${uid}-bin`);
    const octInput = shell.querySelector(`#${uid}-oct`);
    const hexInput = shell.querySelector(`#${uid}-hex`);
    const bitstripEl = shell.querySelector(`#${uid}-bitstrip`);
    const msbInfoEl = shell.querySelector(`#${uid}-msb-info`);
    const stepsEl = shell.querySelector(`#${uid}-steps`);

    function getBounds(width, signed) {
      const n = BigInt(width);
      const mod = 1n << n;
      if (signed) {
        const half = 1n << (n - 1n);
        return { min: -half, max: half - 1n, mod, mask: mod - 1n };
      }
      return { min: 0n, max: mod - 1n, mod, mask: mod - 1n };
    }

    function parseInput(rawStr, base, width, signed) {
      const cleaned = String(rawStr || "").trim().replace(/\u2212/g, "-");
      if (!cleaned) return { status: "empty" };

      const bounds = getBounds(width, signed);

      if (base === 10) {
        const compact = cleaned.replace(/[\s_]/g, "");
        if (!/^[+-]?\d+$/.test(compact)) {
          return { status: "syntax", message: "Decimal inválido: utilize apenas algarismos 0–9 e sinal opcional (+ ou −)." };
        }
        const val = BigInt(compact);
        if (val < bounds.min || val > bounds.max) {
          return { status: "overflow", value: val, bounds };
        }
        const unsignedBits = val < 0n ? (val + bounds.mod) : val;
        return { status: "ok", value: val, unsignedBits, bounds };
      }

      if (base === 2) {
        const compact = cleaned.replace(/[\s_]/g, "").replace(/^0[bB]/, "");
        if (!compact || !/^[01]+$/.test(compact)) {
          return { status: "syntax", message: "Binário inválido: utilize apenas os dígitos 0 e 1 (espaços são permitidos)." };
        }
        if (compact.length > width) {
          const val = BigInt("0b" + compact);
          return {
            status: "overflow",
            value: val,
            bounds,
            extra: `A sequência introduzida tem ${compact.length} bits, excedendo a largura selecionada de ${width} bits.`
          };
        }
        const unsignedBits = BigInt("0b" + compact);
        const half = 1n << BigInt(width - 1);
        const val = (signed && unsignedBits >= half) ? (unsignedBits - bounds.mod) : unsignedBits;
        return { status: "ok", value: val, unsignedBits, bounds };
      }

      if (base === 8) {
        const compact = cleaned.replace(/[\s_]/g, "").replace(/^0[oO]/, "");
        if (!compact || !/^[0-7]+$/.test(compact)) {
          return { status: "syntax", message: "Octal inválido: utilize apenas algarismos de 0 a 7." };
        }
        const unsignedBits = BigInt("0o" + compact);
        if (unsignedBits > bounds.mask) {
          return { status: "overflow", value: unsignedBits, bounds };
        }
        const half = 1n << BigInt(width - 1);
        const val = (signed && unsignedBits >= half) ? (unsignedBits - bounds.mod) : unsignedBits;
        return { status: "ok", value: val, unsignedBits, bounds };
      }

      if (base === 16) {
        const compact = cleaned.replace(/[\s_]/g, "").replace(/^0[xX]/, "");
        if (!compact || !/^[0-9a-fA-F]+$/.test(compact)) {
          return { status: "syntax", message: "Hexadecimal inválido: utilize algarismos 0–9 e letras A–F." };
        }
        const unsignedBits = BigInt("0x" + compact);
        if (unsignedBits > bounds.mask) {
          return { status: "overflow", value: unsignedBits, bounds };
        }
        const half = 1n << BigInt(width - 1);
        const val = (signed && unsignedBits >= half) ? (unsignedBits - bounds.mod) : unsignedBits;
        return { status: "ok", value: val, unsignedBits, bounds };
      }

      return { status: "syntax", message: "Base não suportada." };
    }

    function renderRangeBanner() {
      const { width, signed } = saved;
      const bounds = getBounds(width, signed);
      if (signed) {
        rangeEl.innerHTML = `
          <span><strong>Intervalo Com Sinal (${width} bits):</strong> <code>[-2<sup>${width - 1}</sup>, 2<sup>${width - 1}</sup> − 1]</code> = <strong>[${formatPtInt(bounds.min)}, ${formatPtInt(bounds.max)}]</strong></span>
        `;
      } else {
        rangeEl.innerHTML = `
          <span><strong>Intervalo Sem Sinal (${width} bits):</strong> <code>[0, 2<sup>${width}</sup> − 1]</code> = <strong>[0, ${formatPtInt(bounds.max)}]</strong></span>
        `;
      }
    }

    function renderBitstrip(binPadded) {
      const { width, signed } = saved;
      const nibbleCount = width / 4;
      let html = "";
      for (let g = 0; g < nibbleCount; g++) {
        const startBit = g * 4;
        const nibbleBits = binPadded.slice(startBit, startBit + 4);
        const nibbleHex = parseInt(nibbleBits, 2).toString(16).toUpperCase();
        html += `<div class="sim-nibble-group">`;
        html += `<div class="sim-nibble-bits">`;
        for (let b = 0; b < 4; b++) {
          const idx = startBit + b;
          const bitPos = width - 1 - idx;
          const bitChar = nibbleBits[b];
          const isMsb = idx === 0 && signed;
          const cls = `sim-bit-btn${bitChar === "1" ? " is-one" : ""}${isMsb ? " is-msb" : ""}`;
          html += `<button type="button" class="${cls}" data-bc-toggle-bit="${bitPos}" aria-label="Bit ${bitPos}${isMsb ? " (sinal)" : ""}: ${bitChar}" aria-pressed="${bitChar === "1"}">${bitChar}</button>`;
        }
        html += `</div><span class="sim-nibble-hex">0x${nibbleHex}</span></div>`;
      }
      bitstripEl.innerHTML = html;

      if (signed) {
        const msb = binPadded[0];
        msbInfoEl.innerHTML = msb === "1"
          ? `<span class="sim-pill sim-pill-amber">MSB = 1 (Negativo)</span>`
          : `<span class="sim-pill sim-pill-emerald">MSB = 0 (Não-negativo)</span>`;
      } else {
        msbInfoEl.innerHTML = `<span class="sim-pill sim-pill-muted">Todos os ${width} bits são de magnitude</span>`;
      }
    }

    function renderSteps(val, binPadded) {
      const { width, signed } = saved;
      if (!signed) {
        stepsEl.innerHTML = `
          <div class="sim-steps-title">Modo Sem Sinal (${width} bits)</div>
          <p class="sim-steps-note">Todos os ${width} bits contribuem com peso positivo <code>2<sup>i</sup></code>. Mude para <strong>Com Sinal (C2)</strong> e introduza um número negativo (ex.: <code>−42</code>) para visualizar a conversão passo a passo em Complemento para 2.</p>
        `;
        return;
      }

      if (val >= 0n) {
        stepsEl.innerHTML = `
          <div class="sim-steps-title">Complemento para 2 · Valor Não-Negativo (${formatPtInt(val)})</div>
          <p class="sim-steps-note">Como <code>${val.toString()} ≥ 0</code>, o bit mais significativo (MSB) é <code>0</code> e a codificação em Complemento para 2 coincide diretamente com a representação binária natural: <code>${groupNibbles(binPadded)}</code>. Introduza um valor negativo (ex.: <code>−42</code>) para ver a transformação passo a passo.</p>
        `;
        return;
      }

      const absVal = -val;
      const bounds = getBounds(width, true);
      const isAsymmetricMin = val === bounds.min;
      const magBin = absVal.toString(2).padStart(width, "0");
      const invBin = invertBits(magBin);

      stepsEl.innerHTML = `
        <div class="sim-steps-title">Conversão Passo a Passo · Complemento para 2 de ${formatPtInt(val)} (${width} bits)</div>
        <ol class="sim-c2-steps">
          <li>
            <span class="sim-c2-step-label">1. Magnitude positiva <code>|${formatPtInt(val)}| = ${formatPtInt(absVal)}</code> em ${width} bits:</span>
            <code class="sim-c2-code">${groupNibbles(magBin)}</code>
          </li>
          <li>
            <span class="sim-c2-step-label">2. Inversão de todos os bits (Complemento para 1, <code>0 ↔ 1</code>):</span>
            <code class="sim-c2-code">${groupNibbles(invBin)}</code>
          </li>
          <li>
            <span class="sim-c2-step-label">3. Somar <code>+ 1</code> (Complemento para 2 final):</span>
            <code class="sim-c2-code sim-c2-final">${groupNibbles(binPadded)}</code>
          </li>
        </ol>
        ${isAsymmetricMin
          ? `<p class="sim-steps-note sim-steps-warn"><strong>Caso limite assimétrico:</strong> <code>${formatPtInt(bounds.min)} = −2<sup>${width - 1}</sup></code> é o menor inteiro representável em ${width} bits; o seu simétrico <code>+${formatPtInt(absVal)}</code> não cabe em ${width} bits com sinal (intervalo máximo é <code>+${formatPtInt(bounds.max)}</code>).</p>`
          : `<p class="sim-steps-note">Verificação algébrica: <code>2<sup>${width}</sup> − ${formatPtInt(absVal)} = ${formatPtInt(bounds.mod - absVal)}</code> (sem sinal) ≡ <code>0x${groupHex((bounds.mod - absVal).toString(16).padStart(width / 4, "0"))}</code>.</p>`}
      `;
    }

    function updateFromParsed(res, keepRawBase = null) {
      const { width, signed } = saved;
      renderRangeBanner();

      container.querySelectorAll("[data-bc-width]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(Number(btn.dataset.bcWidth) === width));
      });
      container.querySelectorAll("[data-bc-signed]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String((btn.dataset.bcSigned === "true") === signed));
      });

      if (res.status === "empty") {
        alertEl.classList.add("hidden");
        [decInput, binInput, octInput, hexInput].forEach((inp) => inp.classList.remove("sim-input-err"));
        return;
      }

      if (res.status === "syntax") {
        alertEl.className = "sim-alert sim-alert-warn";
        alertEl.innerHTML = `<strong>Formato inválido:</strong> ${escapeHtml(res.message)}`;
        [decInput, binInput, octInput, hexInput].forEach((inp) => {
          inp.classList.toggle("sim-input-err", Number(inp.dataset.bcBase) === keepRawBase);
        });
        return;
      }

      if (res.status === "overflow") {
        const b = res.bounds;
        const formula = signed
          ? `[-2<sup>${width - 1}</sup>, 2<sup>${width - 1}</sup> − 1]`
          : `[0, 2<sup>${width}</sup> − 1]`;
        alertEl.className = "sim-alert sim-alert-err";
        alertEl.innerHTML = `
          <strong>Overflow detetado (${width} bits, ${signed ? "Com Sinal" : "Sem Sinal"})!</strong>
          O valor <code>${formatPtInt(res.value)}</code> está fora do intervalo admissível
          <code>${formula}</code> = <strong>[${formatPtInt(b.min)}, ${formatPtInt(b.max)}]</strong>.
          ${res.extra ? `<span>${escapeHtml(res.extra)}</span>` : "Aumente a largura de palavra ou ajuste o modo de sinal."}
        `;
        [decInput, binInput, octInput, hexInput].forEach((inp) => {
          inp.classList.toggle("sim-input-err", Number(inp.dataset.bcBase) === keepRawBase);
        });
        bitstripEl.innerHTML = `<div class="sim-overflow-placeholder">Valor em overflow — fora dos ${width} bits disponíveis</div>`;
        msbInfoEl.innerHTML = `<span class="sim-pill sim-pill-red">OVERFLOW</span>`;
        stepsEl.innerHTML = `
          <div class="sim-steps-title">Diagnóstico de Overflow</div>
          <p class="sim-steps-note">Com ${width} bits em modo ${signed ? "Com Sinal (Complemento para 2)" : "Sem Sinal"}, só é possível codificar inteiros no intervalo <strong>[${formatPtInt(b.min)}, ${formatPtInt(b.max)}]</strong>.</p>
        `;
        return;
      }

      // Valid state
      saved.value = res.value;
      alertEl.classList.add("hidden");
      [decInput, binInput, octInput, hexInput].forEach((inp) => inp.classList.remove("sim-input-err"));

      const binPadded = res.unsignedBits.toString(2).padStart(width, "0");
      const octStr = res.unsignedBits.toString(8);
      const hexPadded = res.unsignedBits.toString(16).toUpperCase().padStart(width / 4, "0");

      if (keepRawBase !== 10) decInput.value = res.value.toString(10);
      if (keepRawBase !== 2) binInput.value = groupNibbles(binPadded);
      if (keepRawBase !== 8) octInput.value = octStr;
      if (keepRawBase !== 16) hexInput.value = groupHex(hexPadded);

      renderBitstrip(binPadded);
      renderSteps(res.value, binPadded);
    }

    function syncFromCurrentRaw() {
      const res = parseInput(saved.rawInput, saved.sourceBase, saved.width, saved.signed);
      if (res.status === "ok") {
        updateFromParsed(res, null);
      } else {
        updateFromParsed(res, saved.sourceBase);
      }
    }

    // Event delegation inside simulator shell (safe across repeated mounts)
    shell.addEventListener("input", (e) => {
      const inp = e.target.closest("[data-bc-base]");
      if (!inp) return;
      const base = Number(inp.dataset.bcBase);
      saved.sourceBase = base;
      saved.rawInput = inp.value;
      const res = parseInput(inp.value, base, saved.width, saved.signed);
      updateFromParsed(res, base);
    });

    shell.addEventListener("click", (e) => {
      const widthBtn = e.target.closest("[data-bc-width]");
      if (widthBtn) {
        const nextWidth = Number(widthBtn.dataset.bcWidth);
        if (![4, 8, 16, 32].includes(nextWidth)) return;
        saved.width = nextWidth;
        saved.sourceBase = 10;
        saved.rawInput = decInput.value;
        syncFromCurrentRaw();
        return;
      }

      const signBtn = e.target.closest("[data-bc-signed]");
      if (signBtn) {
        saved.signed = signBtn.dataset.bcSigned === "true";
        saved.sourceBase = 10;
        saved.rawInput = decInput.value;
        syncFromCurrentRaw();
        return;
      }

      const presetBtn = e.target.closest("[data-bc-preset]");
      if (presetBtn) {
        saved.sourceBase = 10;
        saved.rawInput = presetBtn.dataset.bcPreset;
        decInput.value = saved.rawInput;
        syncFromCurrentRaw();
        return;
      }

      const bitBtn = e.target.closest("[data-bc-toggle-bit]");
      if (bitBtn) {
        const rawPos = Number(bitBtn.dataset.bcToggleBit);
        if (!Number.isInteger(rawPos) || rawPos < 0 || rawPos >= saved.width) return;
        const bitPos = BigInt(rawPos);
        const bounds = getBounds(saved.width, saved.signed);
        const curUnsigned = saved.value < 0n ? (saved.value + bounds.mod) : saved.value;
        const nextUnsigned = curUnsigned ^ (1n << bitPos);
        const half = 1n << BigInt(saved.width - 1);
        const nextVal = (saved.signed && nextUnsigned >= half) ? (nextUnsigned - bounds.mod) : nextUnsigned;
        saved.value = nextVal;
        saved.sourceBase = 10;
        saved.rawInput = nextVal.toString(10);
        updateFromParsed({ status: "ok", value: nextVal, unsignedBits: nextUnsigned, bounds }, null);
      }
    });

    // Initial render
    syncFromCurrentRaw();
  }

  /* ========================================================================
     SIMULADOR 2: Desempenho de CPU & Lei de Amdahl ("amdahl-calculator")
     ======================================================================== */
  function mountAmdahlCalculator(container) {
    const saved = simStateStore["amdahl-calculator"] || {
      activeTab: "iron-law",
      iron: {
        icA: 2000,
        cpiA: 1.5,
        freqA: 3.0,
        icB: 1800,
        cpiB: 1.8,
        freqB: 3.6
      },
      amdahl: {
        fPct: 80,
        s: 4
      }
    };
    simStateStore["amdahl-calculator"] = saved;

    const uid = "ac";

    container.innerHTML = `
      <div class="sim-shell" data-sim="amdahl-calculator">
        <div class="sim-header">
          <div>
            <h3 class="sim-title">Simulador de Desempenho de CPU</h3>
            <p class="sim-desc">Compare duas arquiteturas pela Equação Clássica da CPU (<em>Iron Law</em>) e visualize os limites assintóticos da Lei de Amdahl.</p>
          </div>
        </div>

        <div class="sim-tabs" role="tablist" aria-label="Modos do simulador de desempenho">
          <button type="button" role="tab" id="${uid}-tab-iron" class="sim-tab-btn" data-ac-tab="iron-law"
            aria-selected="${saved.activeTab === "iron-law"}" aria-controls="${uid}-panel-iron"
            tabindex="${saved.activeTab === "iron-law" ? "0" : "-1"}">Tempo de CPU (Iron Law)</button>
          <button type="button" role="tab" id="${uid}-tab-amdahl" class="sim-tab-btn" data-ac-tab="amdahl"
            aria-selected="${saved.activeTab === "amdahl"}" aria-controls="${uid}-panel-amdahl"
            tabindex="${saved.activeTab === "amdahl" ? "0" : "-1"}">Lei de Amdahl</button>
        </div>

        <!-- Painel A: Tempo de CPU (Iron Law) -->
        <div id="${uid}-panel-iron" role="tabpanel" aria-labelledby="${uid}-tab-iron" class="${saved.activeTab === "iron-law" ? "" : "hidden"}">
          <div class="sim-arch-grid">
            <fieldset class="sim-arch-card">
              <legend class="sim-arch-legend sim-arch-a">Arquitetura A</legend>
              <div class="sim-field">
                <label for="${uid}-icA" class="sim-label">Instruções (IC) <span class="sim-base-tag">× 10⁶ inst</span></label>
                <input id="${uid}-icA" type="number" class="sim-input sim-mono" data-iron="icA" min="0.001" step="any" value="${saved.iron.icA}">
              </div>
              <div class="sim-field">
                <label for="${uid}-cpiA" class="sim-label">CPI médio <span class="sim-base-tag">ciclos/inst</span></label>
                <input id="${uid}-cpiA" type="number" class="sim-input sim-mono" data-iron="cpiA" min="0.05" step="0.05" value="${saved.iron.cpiA}">
              </div>
              <div class="sim-field">
                <label for="${uid}-freqA" class="sim-label">Frequência de relógio <span class="sim-base-tag">GHz</span></label>
                <input id="${uid}-freqA" type="number" class="sim-input sim-mono" data-iron="freqA" min="0.01" step="0.1" value="${saved.iron.freqA}">
              </div>
              <div id="${uid}-res-a" class="sim-metrics-mini"></div>
            </fieldset>

            <fieldset class="sim-arch-card">
              <legend class="sim-arch-legend sim-arch-b">Arquitetura B</legend>
              <div class="sim-field">
                <label for="${uid}-icB" class="sim-label">Instruções (IC) <span class="sim-base-tag">× 10⁶ inst</span></label>
                <input id="${uid}-icB" type="number" class="sim-input sim-mono" data-iron="icB" min="0.001" step="any" value="${saved.iron.icB}">
              </div>
              <div class="sim-field">
                <label for="${uid}-cpiB" class="sim-label">CPI médio <span class="sim-base-tag">ciclos/inst</span></label>
                <input id="${uid}-cpiB" type="number" class="sim-input sim-mono" data-iron="cpiB" min="0.05" step="0.05" value="${saved.iron.cpiB}">
              </div>
              <div class="sim-field">
                <label for="${uid}-freqB" class="sim-label">Frequência de relógio <span class="sim-base-tag">GHz</span></label>
                <input id="${uid}-freqB" type="number" class="sim-input sim-mono" data-iron="freqB" min="0.01" step="0.1" value="${saved.iron.freqB}">
              </div>
              <div id="${uid}-res-b" class="sim-metrics-mini"></div>
            </fieldset>
          </div>
          <div id="${uid}-iron-summary" class="sim-summary-box" aria-live="polite"></div>
        </div>

        <!-- Painel B: Lei de Amdahl -->
        <div id="${uid}-panel-amdahl" role="tabpanel" aria-labelledby="${uid}-tab-amdahl" class="${saved.activeTab === "amdahl" ? "" : "hidden"}">
          <div class="sim-sliders-grid">
            <div class="sim-slider-card">
              <div class="sim-slider-head">
                <label for="${uid}-f-num" class="sim-label">Fração paralelizável / melhorada (<em>f</em>)</label>
                <div class="sim-inline-num">
                  <input id="${uid}-f-num" type="number" class="sim-input sim-input-compact sim-mono" data-amdahl="f" min="0" max="100" step="1" value="${saved.amdahl.fPct}" aria-label="Fração f em percentagem">
                  <span class="sim-unit">%</span>
                </div>
              </div>
              <input id="${uid}-f-range" type="range" class="sim-range" data-amdahl="f" min="0" max="100" step="1" value="${saved.amdahl.fPct}" aria-label="Deslizador para fração f">
              <div class="sim-range-ticks"><span>0% (100% sequencial)</span><span>50%</span><span>100% (total)</span></div>
            </div>

            <div class="sim-slider-card">
              <div class="sim-slider-head">
                <label for="${uid}-s-num" class="sim-label">Fator de aceleração local (<em>s</em>)</label>
                <div class="sim-inline-num">
                  <input id="${uid}-s-num" type="number" class="sim-input sim-input-compact sim-mono" data-amdahl="s" min="1" max="64" step="1" value="${saved.amdahl.s}" aria-label="Fator de aceleração local s">
                  <span class="sim-unit">×</span>
                </div>
              </div>
              <input id="${uid}-s-range" type="range" class="sim-range" data-amdahl="s" min="1" max="64" step="1" value="${saved.amdahl.s}" aria-label="Deslizador para fator de aceleração s">
              <div class="sim-range-ticks"><span>1×</span><span>16×</span><span>32×</span><span>64×</span></div>
            </div>
          </div>

          <div id="${uid}-amdahl-kpis" class="sim-kpi-grid" aria-live="polite"></div>
          <div id="${uid}-amdahl-bars" class="sim-bars-card" aria-live="polite"></div>
        </div>
      </div>
    `;

    const shell = container.firstElementChild;
    const tabIron = shell.querySelector(`#${uid}-tab-iron`);
    const tabAmdahl = shell.querySelector(`#${uid}-tab-amdahl`);
    const panelIron = shell.querySelector(`#${uid}-panel-iron`);
    const panelAmdahl = shell.querySelector(`#${uid}-panel-amdahl`);
    const resAEl = shell.querySelector(`#${uid}-res-a`);
    const resBEl = shell.querySelector(`#${uid}-res-b`);
    const ironSummaryEl = shell.querySelector(`#${uid}-iron-summary`);
    const fNum = shell.querySelector(`#${uid}-f-num`);
    const fRange = shell.querySelector(`#${uid}-f-range`);
    const sNum = shell.querySelector(`#${uid}-s-num`);
    const sRange = shell.querySelector(`#${uid}-s-range`);
    const amdahlKpisEl = shell.querySelector(`#${uid}-amdahl-kpis`);
    const amdahlBarsEl = shell.querySelector(`#${uid}-amdahl-bars`);

    function formatCpuTime(sec) {
      const ms = sec * 1000;
      if (sec >= 1) {
        return `${formatPtDec(sec, 3)} s <small>(${formatPtDec(ms, 1)} ms)</small>`;
      }
      return `${formatPtDec(ms, 2)} ms <small>(${formatPtDec(sec, 4)} s)</small>`;
    }

    function computeArch(icM, cpi, freqGhz) {
      if (!Number.isFinite(icM) || !Number.isFinite(cpi) || !Number.isFinite(freqGhz) || icM <= 0 || cpi <= 0 || freqGhz <= 0) {
        return null;
      }
      const periodNs = 1 / freqGhz;
      const timeSec = (icM * cpi) / (freqGhz * 1000);
      const mips = (freqGhz * 1000) / cpi;
      return { timeSec, periodNs, mips };
    }

    function renderArchMetrics(el, metrics) {
      if (!metrics) {
        el.innerHTML = `<p class="sim-metric-warn">Introduza valores positivos válidos (&gt; 0).</p>`;
        return;
      }
      el.innerHTML = `
        <div class="sim-metric-row"><span>Tempo de CPU</span><strong>${formatCpuTime(metrics.timeSec)}</strong></div>
        <div class="sim-metric-row"><span>Período de relógio</span><strong>${formatPtDec(metrics.periodNs, 3)} ns</strong></div>
        <div class="sim-metric-row"><span>MIPS</span><strong>${formatPtDec(metrics.mips, 1)} MIPS</strong></div>
      `;
    }

    function renderIronLaw() {
      const { icA, cpiA, freqA, icB, cpiB, freqB } = saved.iron;
      const mA = computeArch(icA, cpiA, freqA);
      const mB = computeArch(icB, cpiB, freqB);
      renderArchMetrics(resAEl, mA);
      renderArchMetrics(resBEl, mB);

      if (!mA || !mB) {
        ironSummaryEl.innerHTML = `<p class="sim-metric-warn sim-mt-0">Preencha todos os campos com valores superiores a zero para calcular o <em>Speedup</em> entre A e B.</p>`;
        return;
      }

      const ratioAB = mA.timeSec / mB.timeSec; // > 1 => B é mais rápida
      const ratioBA = mB.timeSec / mA.timeSec;
      const maxT = Math.max(mA.timeSec, mB.timeSec);
      const pctA = (mA.timeSec / maxT) * 100;
      const pctB = (mB.timeSec / maxT) * 100;

      let headline;
      if (Math.abs(ratioAB - 1) < 0.0005) {
        headline = `<strong>Desempenho equivalente:</strong> Speedup = <code>1,00×</code> (mesmo tempo de CPU).`;
      } else if (ratioAB > 1) {
        const gainPct = (1 - mB.timeSec / mA.timeSec) * 100;
        headline = `<strong>Arquitetura B é ${formatPtDec(ratioAB, 2)}× mais rápida</strong> que A (redução de ${formatPtDec(gainPct, 1)}% no tempo de execução).`;
      } else {
        const gainPct = (1 - mA.timeSec / mB.timeSec) * 100;
        headline = `<strong>Arquitetura A é ${formatPtDec(ratioBA, 2)}× mais rápida</strong> que B (redução de ${formatPtDec(gainPct, 1)}% no tempo de execução).`;
      }

      ironSummaryEl.innerHTML = `
        <div class="sim-speedup-headline">${headline}</div>
        <div class="sim-speedup-meta">
          <span>Speedup (T<sub>A</sub> / T<sub>B</sub>): <strong>${formatPtDec(ratioAB, 3)}×</strong></span>
          <span>Speedup (T<sub>B</sub> / T<sub>A</sub>): <strong>${formatPtDec(ratioBA, 3)}×</strong></span>
        </div>
        <div class="sim-comp-bars" aria-label="Comparação visual do tempo de execução entre Arquitetura A e B">
          <div class="sim-comp-row">
            <span class="sim-comp-label">Arq. A</span>
            <progress class="sim-comp-progress sim-prog-blue" max="100" value="${pctA.toFixed(2)}" aria-label="Arquitetura A: ${formatPtDec(mA.timeSec * 1000, 1)} ms"></progress>
            <span class="sim-comp-val">${formatPtDec(mA.timeSec * 1000, 1)} ms</span>
          </div>
          <div class="sim-comp-row">
            <span class="sim-comp-label">Arq. B</span>
            <progress class="sim-comp-progress sim-prog-emerald" max="100" value="${pctB.toFixed(2)}" aria-label="Arquitetura B: ${formatPtDec(mB.timeSec * 1000, 1)} ms"></progress>
            <span class="sim-comp-val">${formatPtDec(mB.timeSec * 1000, 1)} ms</span>
          </div>
        </div>
      `;
    }

    function buildStackedBarSvg(segments, ariaLabel) {
      const w = 600;
      const h = 30;
      let cursor = 0;
      let inner = `<rect x="0" y="0" width="${w}" height="${h}" rx="7" fill="#1e293b"/>`;
      for (const seg of segments) {
        if (seg.pct <= 0) continue;
        const segW = (seg.pct / 100) * w;
        const cx = cursor + segW / 2;
        inner += `<rect x="${cursor.toFixed(2)}" y="0" width="${segW.toFixed(2)}" height="${h}" fill="${seg.fill}"/>`;
        if (seg.label) {
          inner += `<text x="${cx.toFixed(2)}" y="19" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11.5" font-weight="700" fill="${seg.ink}">${escapeHtml(seg.label)}</text>`;
        }
        cursor += segW;
      }
      return `<svg class="sim-stacked-svg" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(ariaLabel)}">${inner}</svg>`;
    }

    function renderAmdahl() {
      const fPct = Math.min(100, Math.max(0, Number(saved.amdahl.fPct) || 0));
      const s = Math.min(64, Math.max(1, Number(saved.amdahl.s) || 1));
      const f = fPct / 100;
      const seqFrac = 1 - f;
      const accelFrac = f / s;
      const newTimeFrac = seqFrac + accelFrac;
      const speedup = 1 / newTimeFrac;
      const savedPct = (1 - newTimeFrac) * 100;
      const seqPct = seqFrac * 100;
      const accelPct = accelFrac * 100;
      const newTimePct = newTimeFrac * 100;
      const maxSpeedupText = f >= 1 ? "∞" : `${formatPtDec(1 / seqFrac, 2)}×`;
      const maxSpeedupSub = f >= 1 ? "Sem parte sequencial (1 − f = 0)" : `1 / (1 − ${formatPtDec(f, 2)}) com s → ∞`;

      amdahlKpisEl.innerHTML = `
        <div class="sim-kpi-card sim-kpi-primary">
          <span class="sim-kpi-label">Speedup Global S(f, s)</span>
          <strong class="sim-kpi-value">${formatPtDec(speedup, 2)}×</strong>
          <span class="sim-kpi-sub">Novo tempo: ${formatPtDec(newTimePct, 1)}% do original (−${formatPtDec(savedPct, 1)}%)</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Limite Teórico Máximo 1/(1−f)</span>
          <strong class="sim-kpi-value">${maxSpeedupText}</strong>
          <span class="sim-kpi-sub">${maxSpeedupSub}</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Eficiência Relativa (S / s)</span>
          <strong class="sim-kpi-value">${formatPtDec((speedup / s) * 100, 1)}%</strong>
          <span class="sim-kpi-sub">Aproveitamento do fator ${formatPtDec(s, s % 1 === 0 ? 0 : 1)}×</span>
        </div>
      `;

      const origBarSvg = buildStackedBarSvg(
        [
          { pct: seqPct, fill: "#f59e0b", ink: "#1c1302", label: seqPct >= 14 ? `${formatPtDec(seqPct, 0)}%` : "" },
          { pct: fPct, fill: "#38bdf8", ink: "#082f49", label: fPct >= 14 ? `${formatPtDec(fPct, 0)}%` : "" }
        ],
        `Tempo original: ${formatPtDec(seqPct, 1)}% sequencial e ${formatPtDec(fPct, 1)}% melhorável`
      );

      const accelBarSvg = buildStackedBarSvg(
        [
          { pct: seqPct, fill: "#f59e0b", ink: "#1c1302", label: seqPct >= 14 ? `${formatPtDec(seqPct, 0)}%` : "" },
          { pct: accelPct, fill: "#10b981", ink: "#06281e", label: accelPct >= 12 ? `${formatPtDec(accelPct, 1)}%` : "" },
          { pct: savedPct > 0.1 ? savedPct : 0, fill: "#334155", ink: "#cbd5e1", label: savedPct >= 16 ? `−${formatPtDec(savedPct, 1)}%` : "" }
        ],
        `Novo tempo: ${formatPtDec(seqPct, 1)}% sequencial, ${formatPtDec(accelPct, 1)}% acelerada e ${formatPtDec(savedPct, 1)}% poupado`
      );

      amdahlBarsEl.innerHTML = `
        <div class="sim-bars-title">Comparação do Tempo de Execução (Original vs. Acelerado)</div>

        <div class="sim-bar-group">
          <div class="sim-bar-meta">
            <span>Tempo Original</span>
            <strong>100,0%</strong>
          </div>
          ${origBarSvg}
        </div>

        <div class="sim-bar-group">
          <div class="sim-bar-meta">
            <span>Novo Tempo de Execução</span>
            <strong>${formatPtDec(newTimePct, 1)}%</strong>
          </div>
          ${accelBarSvg}
        </div>

        <div class="sim-legend">
          <span class="sim-legend-item"><i class="sim-swatch sim-seg-seq"></i>Sequencial (1 − f): <strong>${formatPtDec(seqPct, 1)}%</strong></span>
          <span class="sim-legend-item"><i class="sim-swatch sim-seg-orig-par"></i>Melhorável original (f): <strong>${formatPtDec(fPct, 1)}%</strong></span>
          <span class="sim-legend-item"><i class="sim-swatch sim-seg-accel"></i>Acelerada (f / s): <strong>${formatPtDec(accelPct, 1)}%</strong></span>
          <span class="sim-legend-item"><i class="sim-swatch sim-seg-saved"></i>Tempo poupado: <strong>${formatPtDec(savedPct, 1)}%</strong></span>
        </div>
      `;
    }

    function setTab(tabName) {
      saved.activeTab = tabName;
      const isIron = tabName === "iron-law";
      tabIron.setAttribute("aria-selected", String(isIron));
      tabIron.setAttribute("tabindex", isIron ? "0" : "-1");
      tabAmdahl.setAttribute("aria-selected", String(!isIron));
      tabAmdahl.setAttribute("tabindex", !isIron ? "0" : "-1");
      panelIron.classList.toggle("hidden", !isIron);
      panelAmdahl.classList.toggle("hidden", isIron);
    }

    shell.addEventListener("click", (e) => {
      const tabBtn = e.target.closest("[data-ac-tab]");
      if (tabBtn) {
        setTab(tabBtn.dataset.acTab);
      }
    });

    shell.addEventListener("keydown", (e) => {
      const tabBtn = e.target.closest("[data-ac-tab]");
      if (!tabBtn) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = tabBtn.dataset.acTab === "iron-law" ? "amdahl" : "iron-law";
        setTab(next);
        (next === "iron-law" ? tabIron : tabAmdahl).focus();
      }
    });

    shell.addEventListener("input", (e) => {
      const ironInp = e.target.closest("[data-iron]");
      if (ironInp) {
        const key = ironInp.dataset.iron;
        saved.iron[key] = Number(ironInp.value);
        renderIronLaw();
        return;
      }

      const amdahlInp = e.target.closest("[data-amdahl]");
      if (amdahlInp) {
        const param = amdahlInp.dataset.amdahl;
        const val = Number(amdahlInp.value);
        if (!Number.isFinite(val)) return;
        if (param === "f") {
          const clamped = Math.min(100, Math.max(0, val));
          saved.amdahl.fPct = clamped;
          if (amdahlInp !== fNum) fNum.value = String(clamped);
          if (amdahlInp !== fRange) fRange.value = String(clamped);
        } else if (param === "s") {
          const clamped = Math.min(64, Math.max(1, val));
          saved.amdahl.s = clamped;
          if (amdahlInp !== sNum) sNum.value = String(clamped);
          if (amdahlInp !== sRange) sRange.value = String(clamped);
        }
        renderAmdahl();
      }
    });

    renderIronLaw();
    renderAmdahl();
  }

  /* ========================================================================
     SIMULADOR 3: Escalonamento de CPU ("cpu-scheduler")
     ======================================================================== */
  const SCHED_PALETTE = [
    { fill: "#38BDF8", stroke: "#0284C7", ink: "#082F49" },
    { fill: "#10B981", stroke: "#059669", ink: "#06281E" },
    { fill: "#F59E0B", stroke: "#D97706", ink: "#1C1302" },
    { fill: "#A78BFA", stroke: "#7C3AED", ink: "#1E1B4B" },
    { fill: "#FB7185", stroke: "#E11D48", ink: "#4C0519" },
    { fill: "#2DD4BF", stroke: "#0D9488", ink: "#042F2E" }
  ];

  const SCHED_PRESETS = Object.assign(Object.create(null), {
    convoy: {
      label: "Efeito de Comboio",
      algo: "fifo",
      quantum: 4,
      processes: [
        { id: "P1", arrival: 0, burst: 24 },
        { id: "P2", arrival: 0, burst: 3 },
        { id: "P3", arrival: 0, burst: 3 }
      ]
    },
    staggered: {
      label: "Chegadas Escalonadas",
      algo: "sjf",
      quantum: 3,
      processes: [
        { id: "P1", arrival: 0, burst: 6 },
        { id: "P2", arrival: 2, burst: 4 },
        { id: "P3", arrival: 4, burst: 2 },
        { id: "P4", arrival: 5, burst: 3 }
      ]
    },
    idle: {
      label: "Com Tempo Ocioso",
      algo: "fifo",
      quantum: 2,
      processes: [
        { id: "P1", arrival: 0, burst: 3 },
        { id: "P2", arrival: 6, burst: 5 },
        { id: "P3", arrival: 7, burst: 2 },
        { id: "P4", arrival: 9, burst: 4 }
      ]
    },
    mixed: {
      label: "Carga Mista (5 proc.)",
      algo: "rr",
      quantum: 3,
      processes: [
        { id: "P1", arrival: 0, burst: 7 },
        { id: "P2", arrival: 1, burst: 4 },
        { id: "P3", arrival: 2, burst: 9 },
        { id: "P4", arrival: 3, burst: 2 },
        { id: "P5", arrival: 4, burst: 5 }
      ]
    }
  });

  function cloneProcesses(list) {
    return list.map((p, idx) => ({
      id: String(p.id || `P${idx + 1}`).trim().slice(0, 10) || `P${idx + 1}`,
      arrival: Math.max(0, Math.min(99, Math.trunc(Number(p.arrival) || 0))),
      burst: Math.max(1, Math.min(99, Math.trunc(Number(p.burst) || 1)))
    }));
  }

  function simulateCpuSchedule(processes, algo, quantum) {
    const q = Math.max(1, Math.min(10, Math.trunc(Number(quantum) || 1)));
    const items = processes.map((p, idx) => ({
      idx,
      colorIdx: idx % SCHED_PALETTE.length,
      id: String(p.id || `P${idx + 1}`).trim().slice(0, 10) || `P${idx + 1}`,
      arrival: p.arrival,
      burst: p.burst,
      rem: p.burst,
      firstRun: null,
      completion: null
    }));

    const segments = [];
    let t = 0;

    if (algo === "fifo") {
      const ordered = items.slice().sort((a, b) => (a.arrival - b.arrival) || (a.idx - b.idx));
      for (const p of ordered) {
        if (t < p.arrival) {
          segments.push({ idle: true, start: t, end: p.arrival });
          t = p.arrival;
        }
        p.firstRun = t;
        p.completion = t + p.burst;
        segments.push({ idle: false, procIdx: p.idx, colorIdx: p.colorIdx, id: p.id, start: t, end: p.completion });
        t = p.completion;
      }
    } else if (algo === "sjf") {
      const remaining = items.slice();
      while (remaining.length > 0) {
        const ready = remaining.filter((p) => p.arrival <= t);
        if (ready.length === 0) {
          const nextArrival = Math.min(...remaining.map((p) => p.arrival));
          segments.push({ idle: true, start: t, end: nextArrival });
          t = nextArrival;
          continue;
        }
        ready.sort((a, b) => (a.burst - b.burst) || (a.arrival - b.arrival) || (a.idx - b.idx));
        const chosen = ready[0];
        const remPos = remaining.indexOf(chosen);
        remaining.splice(remPos, 1);
        chosen.firstRun = t;
        chosen.completion = t + chosen.burst;
        segments.push({ idle: false, procIdx: chosen.idx, colorIdx: chosen.colorIdx, id: chosen.id, start: t, end: chosen.completion });
        t = chosen.completion;
      }
    } else {
      // Round-Robin (empate: quem chega em t entra na fila antes de quem esgotou o quantum em t)
      const pending = items.slice().sort((a, b) => (a.arrival - b.arrival) || (a.idx - b.idx));
      const queue = [];
      let nextPending = 0;

      const enqueueArrivals = (upTo) => {
        while (nextPending < pending.length && pending[nextPending].arrival <= upTo) {
          queue.push(pending[nextPending]);
          nextPending++;
        }
      };

      while (queue.length > 0 || nextPending < pending.length) {
        enqueueArrivals(t);
        if (queue.length === 0) {
          const nextT = pending[nextPending].arrival;
          segments.push({ idle: true, start: t, end: nextT });
          t = nextT;
          enqueueArrivals(t);
        }
        const cur = queue.shift();
        if (cur.firstRun === null) cur.firstRun = t;
        const run = Math.min(q, cur.rem);
        const start = t;
        const end = t + run;
        segments.push({ idle: false, procIdx: cur.idx, colorIdx: cur.colorIdx, id: cur.id, start, end });
        t = end;
        cur.rem -= run;
        enqueueArrivals(t);
        if (cur.rem > 0) {
          queue.push(cur);
        } else {
          cur.completion = t;
        }
      }
    }

    const metrics = items.map((p) => {
      const turnaround = p.completion - p.arrival;
      const waiting = turnaround - p.burst;
      const response = p.firstRun - p.arrival;
      return {
        idx: p.idx,
        colorIdx: p.colorIdx,
        id: p.id,
        arrival: p.arrival,
        burst: p.burst,
        firstRun: p.firstRun,
        completion: p.completion,
        turnaround,
        waiting,
        response
      };
    });

    const n = metrics.length;
    const sumT = metrics.reduce((acc, m) => acc + m.turnaround, 0);
    const sumW = metrics.reduce((acc, m) => acc + m.waiting, 0);
    const sumR = metrics.reduce((acc, m) => acc + m.response, 0);
    const cpuBusy = metrics.reduce((acc, m) => acc + m.burst, 0);
    const totalTime = t;
    const utilization = totalTime > 0 ? (cpuBusy / totalTime) * 100 : 0;

    return {
      segments,
      metrics,
      totalTime,
      cpuBusy,
      utilization,
      avgT: n > 0 ? sumT / n : 0,
      avgW: n > 0 ? sumW / n : 0,
      avgR: n > 0 ? sumR / n : 0
    };
  }

  function buildGanttSvg(result, algo, quantum) {
    const svgW = 760;
    const svgH = 158;
    const padX = 28;
    const barY = 48;
    const barH = 54;
    const barW = svgW - padX * 2;
    const total = Math.max(1, result.totalTime);

    const algoLabel = algo === "fifo"
      ? "FIFO (First-In, First-Out)"
      : algo === "sjf"
        ? "SJF Não-Preemptivo"
        : `Round-Robin (q = ${quantum})`;

    const titleText = `Diagrama de Gantt · ${algoLabel} · Total: ${result.totalTime} u.t. · CPU: ${formatPtDec(result.utilization, 1)}%`;

    let blocksSvg = "";
    const tickTimes = [0];

    for (const seg of result.segments) {
      const x = padX + (seg.start / total) * barW;
      const w = ((seg.end - seg.start) / total) * barW;
      const dur = seg.end - seg.start;
      const cx = x + w / 2;
      tickTimes.push(seg.end);

      if (seg.idle) {
        const tooltip = `CPU Ociosa: [${seg.start}–${seg.end}] (${dur} u.t.)`;
        blocksSvg += `<g><title>${escapeHtml(tooltip)}</title>` +
          `<rect x="${x.toFixed(2)}" y="${barY}" width="${Math.max(1, w).toFixed(2)}" height="${barH}" rx="4" fill="#1E293B" stroke="#475569" stroke-width="1" stroke-dasharray="4 3"/>`;
        if (w >= 44) {
          blocksSvg += `<text x="${cx.toFixed(2)}" y="${barY + 31}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" fill="#94A3B8">Idle</text>`;
        }
        blocksSvg += `</g>`;
      } else {
        const pal = SCHED_PALETTE[seg.colorIdx % SCHED_PALETTE.length];
        const tooltip = `${seg.id}: [${seg.start}–${seg.end}] (duração ${dur} u.t.)`;
        const safeId = escapeHtml(seg.id);
        const shortId = seg.id.length > 5 && w < 48 ? escapeHtml(seg.id.slice(0, 4) + "…") : safeId;
        blocksSvg += `<g><title>${escapeHtml(tooltip)}</title>` +
          `<rect x="${x.toFixed(2)}" y="${barY}" width="${Math.max(1, w).toFixed(2)}" height="${barH}" rx="4" fill="${pal.fill}" stroke="#0B1120" stroke-width="1.5"/>`;
        if (w >= 54) {
          blocksSvg += `<text x="${cx.toFixed(2)}" y="${barY + 24}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" font-weight="700" fill="${pal.ink}">${shortId}</text>` +
            `<text x="${cx.toFixed(2)}" y="${barY + 41}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600" fill="${pal.ink}">${dur} u.t.</text>`;
        } else if (w >= 24) {
          blocksSvg += `<text x="${cx.toFixed(2)}" y="${barY + 31}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="${pal.ink}">${shortId}</text>`;
        }
        blocksSvg += `</g>`;
      }
    }

    // Deduplicate ticks and suppress overlapping intermediate labels
    const uniqueTicks = [...new Set(tickTimes)].sort((a, b) => a - b);
    const axisY = barY + barH + 12;
    let ticksSvg = `<line x1="${padX}" y1="${axisY}" x2="${padX + barW}" y2="${axisY}" stroke="#475569" stroke-width="1.2"/>`;
    let lastLabelX = -Infinity;
    const endX = padX + barW;

    uniqueTicks.forEach((timeVal, idx) => {
      const tx = padX + (timeVal / total) * barW;
      const isFirst = idx === 0;
      const isLast = idx === uniqueTicks.length - 1;
      ticksSvg += `<line x1="${tx.toFixed(2)}" y1="${barY + barH}" x2="${tx.toFixed(2)}" y2="${axisY + 5}" stroke="#64748B" stroke-width="1"/>`;
      const fitsLeft = tx - lastLabelX >= 24;
      const fitsBeforeEnd = isLast || (endX - tx >= 24);
      if (isFirst || isLast || (fitsLeft && fitsBeforeEnd)) {
        ticksSvg += `<text x="${tx.toFixed(2)}" y="${axisY + 20}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600" fill="#CBD5E1">${timeVal}</text>`;
        lastLabelX = tx;
      }
    });

    const ariaLabel = `Diagrama de Gantt para ${algoLabel} com ${result.metrics.length} processos e tempo total ${result.totalTime}`;

    return `<svg class="sim-gantt-svg" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(ariaLabel)}">` +
      `<rect x="0" y="0" width="${svgW}" height="${svgH}" rx="10" fill="#0B1120"/>` +
      `<text x="${padX}" y="26" font-family="Inter, sans-serif" font-size="12.5" font-weight="700" fill="#F8FAFC">${escapeHtml(titleText)}</text>` +
      blocksSvg +
      ticksSvg +
      `<text x="${padX + barW}" y="${svgH - 8}" text-anchor="end" font-family="Inter, sans-serif" font-size="10" fill="#94A3B8">Tempo (unidades de CPU)</text>` +
      `</svg>`;
  }

  function mountCpuScheduler(container) {
    const saved = simStateStore["cpu-scheduler"] || {
      algo: "fifo",
      quantum: 4,
      processes: cloneProcesses(SCHED_PRESETS.convoy.processes)
    };
    simStateStore["cpu-scheduler"] = saved;

    const uid = "cs";

    container.innerHTML = `
      <div class="sim-shell" data-sim="cpu-scheduler">
        <div class="sim-header">
          <div>
            <h3 class="sim-title">Simulador de Escalonamento de CPU</h3>
            <p class="sim-desc">Configure de 3 a 6 processos, alterne entre <strong>FIFO</strong>, <strong>SJF não-preemptivo</strong> e <strong>Round-Robin</strong> e observe o Diagrama de Gantt e as métricas em tempo real.</p>
          </div>
          <div class="sim-presets" aria-label="Cenários predefinidos">
            <span class="sim-presets-label">Cenários:</span>
            ${Object.keys(SCHED_PRESETS).map((key) => `<button type="button" class="sim-chip" data-action="sim-load-preset" data-preset="${key}">${escapeHtml(SCHED_PRESETS[key].label)}</button>`).join("")}
          </div>
        </div>

        <div class="sim-controls-bar">
          <div class="sim-control-group" role="group" aria-label="Algoritmo de escalonamento">
            <span class="sim-control-label">Algoritmo</span>
            <div class="sim-seg-group">
              <button type="button" class="sim-seg-btn" data-action="sim-select-algo" data-algo="fifo" aria-pressed="${saved.algo === "fifo"}">FIFO (FCFS)</button>
              <button type="button" class="sim-seg-btn" data-action="sim-select-algo" data-algo="sjf" aria-pressed="${saved.algo === "sjf"}">SJF (Não-Preemptivo)</button>
              <button type="button" class="sim-seg-btn" data-action="sim-select-algo" data-algo="rr" aria-pressed="${saved.algo === "rr"}">Round-Robin</button>
            </div>
          </div>

          <div id="${uid}-quantum-group" class="sim-control-group sim-sched-quantum${saved.algo === "rr" ? "" : " hidden"}">
            <label for="${uid}-q-num" class="sim-control-label">Quantum (q: 1–10)</label>
            <div class="sim-sched-q-row">
              <input id="${uid}-q-range" type="range" class="sim-range" data-action="sim-change-quantum" min="1" max="10" step="1" value="${saved.quantum}" aria-label="Deslizador do quantum">
              <input id="${uid}-q-num" type="number" class="sim-input sim-input-compact sim-mono" data-action="sim-change-quantum" min="1" max="10" step="1" value="${saved.quantum}" aria-label="Valor numérico do quantum">
            </div>
          </div>
        </div>

        <div class="sim-sched-editor-card">
          <div class="sim-table-head-bar">
            <span class="sim-control-label">Processos Configurados (<span id="${uid}-proc-count">${saved.processes.length}</span>/6)</span>
            <button type="button" id="${uid}-add-btn" class="btn btn-secondary btn-sm" data-action="sim-add-process">+ Adicionar Processo</button>
          </div>
          <div class="sim-table-wrap">
            <table class="sim-table" aria-label="Configuração de processos">
              <thead>
                <tr>
                  <th scope="col">Processo (ID)</th>
                  <th scope="col">Chegada (≥ 0)</th>
                  <th scope="col">Execução / Burst (≥ 1)</th>
                  <th scope="col" class="sim-col-action">Ação</th>
                </tr>
              </thead>
              <tbody id="${uid}-proc-tbody"></tbody>
            </table>
          </div>
        </div>

        <div id="${uid}-alert" class="sim-alert sim-alert-warn hidden" role="alert"></div>

        <div id="${uid}-gantt-card" class="sim-gantt-card" aria-live="polite"></div>

        <div id="${uid}-kpis" class="sim-kpi-grid" aria-live="polite"></div>

        <div class="sim-sched-metrics-card">
          <div class="sim-table-head-bar">
            <span class="sim-control-label">Tabela de Métricas por Processo</span>
            <span class="sim-base-tag">T = Conclusão − Chegada · W = T − Burst · R = 1.ª Exec. − Chegada</span>
          </div>
          <div class="sim-table-wrap">
            <table class="sim-table sim-metrics-table" aria-label="Métricas calculadas de escalonamento">
              <thead>
                <tr>
                  <th scope="col">Processo</th>
                  <th scope="col">Chegada</th>
                  <th scope="col">Burst</th>
                  <th scope="col">1.ª Exec.</th>
                  <th scope="col">Conclusão</th>
                  <th scope="col">Retorno (T)</th>
                  <th scope="col">Espera (W)</th>
                  <th scope="col">Resposta (R)</th>
                </tr>
              </thead>
              <tbody id="${uid}-metrics-tbody"></tbody>
              <tfoot id="${uid}-metrics-tfoot"></tfoot>
            </table>
          </div>
        </div>
      </div>
    `;

    const shell = container.firstElementChild;
    const quantumGroup = shell.querySelector(`#${uid}-quantum-group`);
    const qRange = shell.querySelector(`#${uid}-q-range`);
    const qNum = shell.querySelector(`#${uid}-q-num`);
    const procCountEl = shell.querySelector(`#${uid}-proc-count`);
    const addBtn = shell.querySelector(`#${uid}-add-btn`);
    const procTbody = shell.querySelector(`#${uid}-proc-tbody`);
    const alertEl = shell.querySelector(`#${uid}-alert`);
    const ganttCard = shell.querySelector(`#${uid}-gantt-card`);
    const kpisEl = shell.querySelector(`#${uid}-kpis`);
    const metricsTbody = shell.querySelector(`#${uid}-metrics-tbody`);
    const metricsTfoot = shell.querySelector(`#${uid}-metrics-tfoot`);

    function validateProcesses() {
      const issues = [];
      const sanitized = [];
      const rowInputs = procTbody.querySelectorAll("tr");

      saved.processes.forEach((p, idx) => {
        const row = rowInputs[idx];
        const idInp = row ? row.querySelector('[data-field="id"]') : null;
        const arrInp = row ? row.querySelector('[data-field="arrival"]') : null;
        const burstInp = row ? row.querySelector('[data-field="burst"]') : null;

        const rawId = String(p.id || "").trim();
        const safeId = rawId.slice(0, 10) || `P${idx + 1}`;
        const rawArr = p.rawArrival !== undefined ? String(p.rawArrival).trim() : String(p.arrival);
        const rawBurst = p.rawBurst !== undefined ? String(p.rawBurst).trim() : String(p.burst);

        const arrValid = /^\d+$/.test(rawArr) && Number(rawArr) >= 0 && Number(rawArr) <= 99;
        const burstValid = /^\d+$/.test(rawBurst) && Number(rawBurst) >= 1 && Number(rawBurst) <= 99;

        if (idInp) idInp.classList.toggle("sim-input-err", rawId.length === 0);
        if (arrInp) arrInp.classList.toggle("sim-input-err", !arrValid);
        if (burstInp) burstInp.classList.toggle("sim-input-err", !burstValid);

        if (!arrValid) {
          issues.push(`${safeId}: tempo de chegada deve ser inteiro entre 0 e 99.`);
        }
        if (!burstValid) {
          issues.push(`${safeId}: tempo de execução deve ser inteiro entre 1 e 99.`);
        }

        sanitized.push({
          id: safeId,
          arrival: arrValid ? Number(rawArr) : 0,
          burst: burstValid ? Number(rawBurst) : 1
        });
      });

      return { ok: issues.length === 0, issues, sanitized };
    }

    function renderProcessRows() {
      const canRemove = saved.processes.length > 3;
      procCountEl.textContent = String(saved.processes.length);
      addBtn.disabled = saved.processes.length >= 6;

      procTbody.innerHTML = saved.processes.map((p, idx) => {
        const colorIdx = idx % SCHED_PALETTE.length;
        const arrVal = p.rawArrival !== undefined ? p.rawArrival : String(p.arrival);
        const burstVal = p.rawBurst !== undefined ? p.rawBurst : String(p.burst);
        return `
          <tr>
            <td>
              <div class="sim-proc-id-cell">
                <span class="sim-swatch sim-proc-color-${colorIdx}" aria-hidden="true"></span>
                <input type="text" class="sim-input sim-input-table sim-mono" data-action="sim-edit-process" data-index="${idx}" data-field="id" maxlength="10" value="${escapeHtml(p.id)}" aria-label="ID do processo ${idx + 1}" autocomplete="off" spellcheck="false">
              </div>
            </td>
            <td>
              <input type="number" class="sim-input sim-input-table sim-mono" data-action="sim-edit-process" data-index="${idx}" data-field="arrival" min="0" max="99" step="1" value="${escapeHtml(arrVal)}" aria-label="Tempo de chegada de ${escapeHtml(p.id)}">
            </td>
            <td>
              <input type="number" class="sim-input sim-input-table sim-mono" data-action="sim-edit-process" data-index="${idx}" data-field="burst" min="1" max="99" step="1" value="${escapeHtml(burstVal)}" aria-label="Tempo de execução de ${escapeHtml(p.id)}">
            </td>
            <td class="sim-col-action">
              <button type="button" class="sim-icon-btn" data-action="sim-remove-process" data-index="${idx}" ${canRemove ? "" : "disabled"} aria-label="Remover processo ${escapeHtml(p.id)}" title="${canRemove ? "Remover processo" : "Mínimo de 3 processos"}">✕</button>
            </td>
          </tr>`;
      }).join("");
    }

    function renderControlsState() {
      shell.querySelectorAll('[data-action="sim-select-algo"]').forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.algo === saved.algo));
      });
      quantumGroup.classList.toggle("hidden", saved.algo !== "rr");
      qRange.value = String(saved.quantum);
      qNum.value = String(saved.quantum);
    }

    function renderResults() {
      const check = validateProcesses();
      if (!check.ok) {
        alertEl.classList.remove("hidden");
        alertEl.innerHTML = `<strong>Corrija os valores assinalados:</strong> ${escapeHtml(check.issues[0])}`;
        return;
      }
      alertEl.classList.add("hidden");

      const result = simulateCpuSchedule(check.sanitized, saved.algo, saved.quantum);
      const hasIdle = result.segments.some((s) => s.idle);

      const legendHtml = result.metrics.map((m) => `
        <span class="sim-legend-item"><i class="sim-swatch sim-proc-color-${m.colorIdx}"></i><strong>${escapeHtml(m.id)}</strong> (${m.burst} u.t.)</span>
      `).join("") + (hasIdle ? `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-idle"></i>CPU Ociosa</span>` : "");

      ganttCard.innerHTML = `
        ${buildGanttSvg(result, saved.algo, saved.quantum)}
        <div class="sim-legend">${legendHtml}</div>
      `;

      kpisEl.innerHTML = `
        <div class="sim-kpi-card sim-kpi-primary">
          <span class="sim-kpi-label">Tempo Médio de Retorno (T̄)</span>
          <strong class="sim-kpi-value">${formatPtDec(result.avgT, 2)} u.t.</strong>
          <span class="sim-kpi-sub">Conclusão − Chegada</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Tempo Médio de Espera (W̄)</span>
          <strong class="sim-kpi-value">${formatPtDec(result.avgW, 2)} u.t.</strong>
          <span class="sim-kpi-sub">Tempo total na fila de prontos</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Tempo Médio de Resposta (R̄)</span>
          <strong class="sim-kpi-value">${formatPtDec(result.avgR, 2)} u.t.</strong>
          <span class="sim-kpi-sub">1.ª Execução − Chegada</span>
        </div>
      `;

      metricsTbody.innerHTML = result.metrics.map((m) => `
        <tr>
          <td><span class="sim-proc-badge"><i class="sim-swatch sim-proc-color-${m.colorIdx}"></i><strong>${escapeHtml(m.id)}</strong></span></td>
          <td class="sim-mono">${m.arrival}</td>
          <td class="sim-mono">${m.burst}</td>
          <td class="sim-mono">${m.firstRun}</td>
          <td class="sim-mono">${m.completion}</td>
          <td class="sim-mono"><strong>${m.turnaround}</strong></td>
          <td class="sim-mono"><strong>${m.waiting}</strong></td>
          <td class="sim-mono"><strong>${m.response}</strong></td>
        </tr>
      `).join("");

      metricsTfoot.innerHTML = `
        <tr>
          <th scope="row" colspan="5">Médias (${result.metrics.length} processos · Utilização CPU: ${formatPtDec(result.utilization, 1)}%)</th>
          <td class="sim-mono"><strong>${formatPtDec(result.avgT, 2)}</strong></td>
          <td class="sim-mono"><strong>${formatPtDec(result.avgW, 2)}</strong></td>
          <td class="sim-mono"><strong>${formatPtDec(result.avgR, 2)}</strong></td>
        </tr>
      `;
    }

    shell.addEventListener("click", (e) => {
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const action = el.dataset.action;

      if (action === "sim-select-algo") {
        const algo = el.dataset.algo;
        if (!["fifo", "sjf", "rr"].includes(algo)) return;
        saved.algo = algo;
        renderControlsState();
        renderResults();
        return;
      }

      if (action === "sim-load-preset") {
        const key = el.dataset.preset;
        if (!Object.prototype.hasOwnProperty.call(SCHED_PRESETS, key)) return;
        const preset = SCHED_PRESETS[key];
        saved.algo = preset.algo;
        saved.quantum = preset.quantum;
        saved.processes = cloneProcesses(preset.processes);
        renderControlsState();
        renderProcessRows();
        renderResults();
        return;
      }

      if (action === "sim-add-process") {
        if (saved.processes.length >= 6) return;
        const usedIds = new Set(saved.processes.map((p) => p.id.toUpperCase()));
        let nextNum = saved.processes.length + 1;
        while (usedIds.has(`P${nextNum}`)) nextNum++;
        const lastArr = saved.processes.length > 0 ? saved.processes[saved.processes.length - 1].arrival : 0;
        saved.processes.push({ id: `P${nextNum}`, arrival: Math.min(99, lastArr + 1), burst: 4 });
        renderProcessRows();
        renderResults();
        return;
      }

      if (action === "sim-remove-process") {
        if (saved.processes.length <= 3) return;
        const idx = Number(el.dataset.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= saved.processes.length) return;
        saved.processes.splice(idx, 1);
        renderProcessRows();
        renderResults();
      }
    });

    shell.addEventListener("input", (e) => {
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const action = el.dataset.action;

      if (action === "sim-change-quantum") {
        const val = Math.trunc(Number(el.value));
        if (!Number.isFinite(val)) return;
        const clamped = Math.max(1, Math.min(10, val));
        saved.quantum = clamped;
        if (el !== qRange) qRange.value = String(clamped);
        if (el !== qNum) qNum.value = String(clamped);
        renderResults();
        return;
      }

      if (action === "sim-edit-process") {
        const idx = Number(el.dataset.index);
        const field = el.dataset.field;
        if (!Number.isInteger(idx) || idx < 0 || idx >= saved.processes.length) return;
        const proc = saved.processes[idx];

        if (field === "id") {
          proc.id = String(el.value).slice(0, 10);
        } else if (field === "arrival") {
          proc.rawArrival = el.value;
          const n = Number(el.value);
          if (/^\d+$/.test(el.value.trim()) && n >= 0 && n <= 99) {
            proc.arrival = n;
          }
        } else if (field === "burst") {
          proc.rawBurst = el.value;
          const n = Number(el.value);
          if (/^\d+$/.test(el.value.trim()) && n >= 1 && n <= 99) {
            proc.burst = n;
          }
        }
        renderResults();
      }
    });

    shell.addEventListener("change", (e) => {
      const qEl = e.target.closest('[data-action="sim-change-quantum"]');
      if (qEl) {
        const clamped = Math.max(1, Math.min(10, Math.trunc(Number(qEl.value) || saved.quantum || 1)));
        saved.quantum = clamped;
        qRange.value = String(clamped);
        qNum.value = String(clamped);
        renderResults();
        return;
      }

      const el = e.target.closest('[data-action="sim-edit-process"]');
      if (!el) return;
      const idx = Number(el.dataset.index);
      const field = el.dataset.field;
      if (!Number.isInteger(idx) || idx < 0 || idx >= saved.processes.length) return;
      const proc = saved.processes[idx];

      if (field === "id") {
        const clean = String(el.value).trim().slice(0, 10) || `P${idx + 1}`;
        proc.id = clean;
        el.value = clean;
        renderResults();
      } else if (field === "arrival") {
        const clamped = Math.max(0, Math.min(99, Math.trunc(Number(el.value) || 0)));
        proc.arrival = clamped;
        delete proc.rawArrival;
        el.value = String(clamped);
        renderResults();
      } else if (field === "burst") {
        const clamped = Math.max(1, Math.min(99, Math.trunc(Number(el.value) || 1)));
        proc.burst = clamped;
        delete proc.rawBurst;
        el.value = String(clamped);
        renderResults();
      }
    });

    renderControlsState();
    renderProcessRows();
    renderResults();
  }

  /* ========================================================================
     SIMULADOR 4: Distribuições de Probabilidade ("prob-distributions")
     ======================================================================== */
  const LOG_FACT_CACHE = [0, 0];

  function logFactorial(n) {
    const k = Math.max(0, Math.trunc(n));
    while (LOG_FACT_CACHE.length <= k) {
      const m = LOG_FACT_CACHE.length;
      LOG_FACT_CACHE.push(LOG_FACT_CACHE[m - 1] + Math.log(m));
    }
    return LOG_FACT_CACHE[k];
  }

  function binomialPmf(k, n, p) {
    if (!Number.isInteger(k) || k < 0 || k > n) return 0;
    if (p <= 0) return k === 0 ? 1 : 0;
    if (p >= 1) return k === n ? 1 : 0;
    const logP = logFactorial(n) - logFactorial(k) - logFactorial(n - k)
      + k * Math.log(p) + (n - k) * Math.log(1 - p);
    return Math.exp(logP);
  }

  function poissonPmf(k, lambda) {
    if (!Number.isInteger(k) || k < 0 || lambda <= 0) return 0;
    const logP = -lambda + k * Math.log(lambda) - logFactorial(k);
    return Math.exp(logP);
  }

  // Aproximação racional de Abramowitz & Stegun (fórmula 26.2.17, erro máx. < 7.5e-8)
  function normalStdCdf(z) {
    if (!Number.isFinite(z)) return z > 0 ? 1 : 0;
    const absZ = Math.abs(z);
    if (absZ > 10) return z > 0 ? 1 : 0;
    const t = 1 / (1 + 0.2316419 * absZ);
    const poly = t * (
      0.319381530 + t * (
        -0.356563782 + t * (
          1.781477937 + t * (
            -1.821255978 + t * 1.330274429
          )
        )
      )
    );
    const phi = Math.exp(-0.5 * absZ * absZ) / Math.sqrt(2 * Math.PI);
    const cdfPos = 1 - phi * poly;
    return z >= 0 ? cdfPos : (1 - cdfPos);
  }

  function normalPdf(x, mu, sigma) {
    const z = (x - mu) / sigma;
    return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
  }

  function expPdf(x, lambda) {
    return x < 0 ? 0 : lambda * Math.exp(-lambda * x);
  }

  function expCdf(x, lambda) {
    return x <= 0 ? 0 : 1 - Math.exp(-lambda * x);
  }

  function clampNum(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
  }

  function roundStep(val, decimals = 2) {
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }

  const PROB_PRESETS = Object.assign(Object.create(null), {
    "std-normal": {
      label: "Normal N(0, 1) · 95%",
      dist: "normal",
      params: { mu: 0, variance: 1, a: -1.96, b: 1.96 }
    },
    "binom-fair": {
      label: "Binomial B(10; 0,5)",
      dist: "binomial",
      params: { n: 10, p: 0.5, a: 3, b: 7 }
    },
    "pois-arrivals": {
      label: "Poisson Pois(4)",
      dist: "poisson",
      params: { lambda: 4, a: 0, b: 2 }
    },
    "exp-ssd": {
      label: "Exponencial Exp(0,2)",
      dist: "exponential",
      params: { lambda: 0.2, a: 0, b: 5 }
    }
  });

  function computeProbDistribution(dist, params) {
    if (dist === "binomial") {
      const n = Math.trunc(clampNum(params.n, 1, 50, 10));
      const p = roundStep(clampNum(params.p, 0.01, 0.99, 0.5), 2);
      let a = Math.trunc(clampNum(params.a, 0, n, 0));
      let b = Math.trunc(clampNum(params.b, 0, n, n));
      if (a > b) b = a;

      const bars = [];
      let probInterval = 0;
      let cdfB = 0;
      let yMax = 0;
      for (let k = 0; k <= n; k++) {
        const y = binomialPmf(k, n, p);
        if (y > yMax) yMax = y;
        if (k >= a && k <= b) probInterval += y;
        if (k <= b) cdfB += y;
        bars.push({ k, y, inRange: k >= a && k <= b });
      }
      const mean = n * p;
      const variance = n * p * (1 - p);
      const sigma = Math.sqrt(variance);

      return {
        dist,
        discrete: true,
        n,
        p,
        a,
        b,
        kMax: n,
        bars,
        yMax: Math.max(0.05, yMax),
        mean,
        variance,
        sigma,
        probInterval: Math.min(1, Math.max(0, probInterval)),
        cdfB: Math.min(1, Math.max(0, cdfB)),
        modelLabel: `Binomial B(n = ${n}; p = ${formatPtDec(p, 2)})`,
        intervalLabel: `P(${a} ≤ X ≤ ${b})`
      };
    }

    if (dist === "poisson") {
      const lambda = roundStep(clampNum(params.lambda, 0.5, 25, 4), 1);
      const kMax = Math.max(20, Math.ceil(lambda + 4.5 * Math.sqrt(lambda)));
      let a = Math.trunc(clampNum(params.a, 0, kMax, 0));
      let b = Math.trunc(clampNum(params.b, 0, kMax, Math.min(kMax, Math.ceil(lambda))));
      if (a > b) b = a;

      const bars = [];
      let probInterval = 0;
      let cdfB = 0;
      let yMax = 0;
      for (let k = 0; k <= kMax; k++) {
        const y = poissonPmf(k, lambda);
        if (y > yMax) yMax = y;
        if (k >= a && k <= b) probInterval += y;
        if (k <= b) cdfB += y;
        bars.push({ k, y, inRange: k >= a && k <= b });
      }
      const mean = lambda;
      const variance = lambda;
      const sigma = Math.sqrt(lambda);

      return {
        dist,
        discrete: true,
        lambda,
        a,
        b,
        kMax,
        bars,
        yMax: Math.max(0.05, yMax),
        mean,
        variance,
        sigma,
        probInterval: Math.min(1, Math.max(0, probInterval)),
        cdfB: Math.min(1, Math.max(0, cdfB)),
        modelLabel: `Poisson Pois(λ = ${formatPtDec(lambda, 1)})`,
        intervalLabel: `P(${a} ≤ X ≤ ${b})`
      };
    }

    if (dist === "normal") {
      const mu = roundStep(clampNum(params.mu, -50, 50, 0), 2);
      const variance = roundStep(clampNum(params.variance, 0.25, 100, 1), 2);
      const sigma = Math.sqrt(variance);
      const xMin = mu - 4 * sigma;
      const xMax = mu + 4 * sigma;
      const hardMin = mu - 6 * sigma;
      const hardMax = mu + 6 * sigma;
      let a = roundStep(clampNum(params.a, hardMin, hardMax, mu - sigma), 2);
      let b = roundStep(clampNum(params.b, hardMin, hardMax, mu + sigma), 2);
      if (a > b) b = a;

      const zA = (a - mu) / sigma;
      const zB = (b - mu) / sigma;
      const phiA = normalStdCdf(zA);
      const phiB = normalStdCdf(zB);
      const probInterval = Math.min(1, Math.max(0, phiB - phiA));
      const yMax = normalPdf(mu, mu, sigma);

      return {
        dist,
        discrete: false,
        mu,
        variance,
        sigma,
        a,
        b,
        xMin,
        xMax,
        yMax,
        mean: mu,
        zA,
        zB,
        phiA,
        phiB,
        probInterval,
        cdfB: phiB,
        pdf: (x) => normalPdf(x, mu, sigma),
        modelLabel: `Normal N(μ = ${formatPtDec(mu, 2)}; σ² = ${formatPtDec(variance, 2)})`,
        intervalLabel: `P(${formatPtDec(a, 2)} ≤ X ≤ ${formatPtDec(b, 2)})`
      };
    }

    // Exponencial Exp(lambda)
    const lambda = roundStep(clampNum(params.lambda, 0.1, 5.0, 0.5), 2);
    const xMin = 0;
    const xMax = Math.max(4, Math.ceil(5 / lambda));
    let a = roundStep(clampNum(params.a, 0, Math.max(xMax, 50), 0), 2);
    let b = roundStep(clampNum(params.b, 0, Math.max(xMax, 50), Math.min(xMax, roundStep(1 / lambda, 2))), 2);
    if (a > b) b = a;

    const mean = 1 / lambda;
    const variance = 1 / (lambda * lambda);
    const sigma = 1 / lambda;
    const median = Math.LN2 / lambda;
    const cdfA = expCdf(a, lambda);
    const cdfB = expCdf(b, lambda);
    const probInterval = Math.min(1, Math.max(0, Math.exp(-lambda * a) - Math.exp(-lambda * b)));

    return {
      dist: "exponential",
      discrete: false,
      lambda,
      a,
      b,
      xMin,
      xMax,
      yMax: lambda,
      mean,
      variance,
      sigma,
      median,
      cdfA,
      cdfB,
      probInterval,
      pdf: (x) => expPdf(x, lambda),
      modelLabel: `Exponencial Exp(λ = ${formatPtDec(lambda, 2)})`,
      intervalLabel: `P(${formatPtDec(a, 2)} ≤ X ≤ ${formatPtDec(b, 2)})`
    };
  }

  function buildProbSvg(res) {
    const svgW = 760;
    const svgH = 280;
    const padL = 62;
    const padR = 24;
    const padT = 42;
    const padB = 46;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const yBase = padT + plotH;
    const yScaleMax = res.yMax * 1.15;

    const mapY = (yVal) => yBase - (Math.min(yVal, yScaleMax) / yScaleMax) * plotH;

    // Horizontal gridlines + Y labels
    let gridSvg = "";
    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const frac = i / yTicks;
      const yVal = frac * yScaleMax;
      const py = yBase - frac * plotH;
      gridSvg += `<line x1="${padL}" y1="${py.toFixed(2)}" x2="${padL + plotW}" y2="${py.toFixed(2)}" stroke="#1E293B" stroke-width="1"${i > 0 ? ' stroke-dasharray="4 4"' : ""}/>`;
      gridSvg += `<text x="${padL - 8}" y="${(py + 3.5).toFixed(2)}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="10" fill="#94A3B8">${formatPtDec(yVal, yScaleMax < 0.1 ? 3 : 2)}</text>`;
    }

    const yAxisTitle = res.discrete ? "P(X = k)" : "f(x)";
    gridSvg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${yBase}" stroke="#475569" stroke-width="1.3"/>`;
    gridSvg += `<line x1="${padL}" y1="${yBase}" x2="${padL + plotW}" y2="${yBase}" stroke="#475569" stroke-width="1.3"/>`;
    gridSvg += `<text x="16" y="${(padT + plotH / 2).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#94A3B8" transform="rotate(-90 16 ${(padT + plotH / 2).toFixed(1)})">${yAxisTitle}</text>`;

    let dataSvg = "";
    let xAxisSvg = "";

    if (res.discrete) {
      const count = res.bars.length;
      const slotW = plotW / count;
      const barW = Math.max(2, Math.min(28, slotW * 0.72));
      const mapBarCenter = (k) => padL + (k + 0.5) * slotW;

      for (const bar of res.bars) {
        const cx = mapBarCenter(bar.k);
        const bx = cx - barW / 2;
        const by = mapY(bar.y);
        const bh = Math.max(0, yBase - by);
        const fill = bar.inRange ? "#F59E0B" : "#334155";
        const stroke = bar.inRange ? "#FDE68A" : "#475569";
        const tip = `P(X = ${bar.k}) = ${formatPtDec(bar.y, 6)} (${formatPtDec(bar.y * 100, 2)}%)`;
        dataSvg += `<g><title>${escapeHtml(tip)}</title>` +
          `<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${barW.toFixed(2)}" height="${bh.toFixed(2)}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
          `</g>`;
      }

      // Mean dashed line
      if (res.mean >= 0 && res.mean <= res.kMax) {
        const mx = mapBarCenter(res.mean);
        dataSvg += `<line x1="${mx.toFixed(2)}" y1="${padT}" x2="${mx.toFixed(2)}" y2="${yBase}" stroke="#38BDF8" stroke-width="1.5" stroke-dasharray="4 3"/>`;
        dataSvg += `<text x="${Math.min(padL + plotW - 18, Math.max(padL + 18, mx)).toFixed(2)}" y="${padT + 12}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="#38BDF8">μ = ${formatPtDec(res.mean, 2)}</text>`;
      }

      // X ticks (non-overlapping)
      const step = count <= 16 ? 1 : count <= 32 ? 2 : 5;
      for (let k = 0; k < count; k++) {
        if (k % step !== 0 && k !== count - 1) continue;
        const tx = mapBarCenter(k);
        if (k === count - 1 && (count - 1) % step !== 0 && slotW * ((count - 1) % step) < 20) continue;
        xAxisSvg += `<line x1="${tx.toFixed(2)}" y1="${yBase}" x2="${tx.toFixed(2)}" y2="${yBase + 5}" stroke="#64748B" stroke-width="1"/>`;
        xAxisSvg += `<text x="${tx.toFixed(2)}" y="${yBase + 19}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" fill="#CBD5E1">${k}</text>`;
      }
      xAxisSvg += `<text x="${padL + plotW}" y="${svgH - 8}" text-anchor="end" font-family="Inter, sans-serif" font-size="10" fill="#94A3B8">Valores inteiros k</text>`;
    } else {
      const span = Math.max(1e-6, res.xMax - res.xMin);
      const mapX = (xVal) => padL + ((xVal - res.xMin) / span) * plotW;

      // Shaded area for [a, b] clipped to visible plot range
      const sA = Math.max(res.xMin, Math.min(res.xMax, res.a));
      const sB = Math.max(res.xMin, Math.min(res.xMax, res.b));
      if (sB > sA) {
        const shadeSamples = 80;
        let areaD = `M ${mapX(sA).toFixed(2)} ${yBase.toFixed(2)}`;
        for (let i = 0; i <= shadeSamples; i++) {
          const x = sA + ((sB - sA) * i) / shadeSamples;
          areaD += ` L ${mapX(x).toFixed(2)} ${mapY(res.pdf(x)).toFixed(2)}`;
        }
        areaD += ` L ${mapX(sB).toFixed(2)} ${yBase.toFixed(2)} Z`;
        dataSvg += `<path d="${areaD}" fill="#F59E0B" fill-opacity="0.34"/>`;
      }

      // Full smooth PDF curve
      const samples = 180;
      let curveD = "";
      for (let i = 0; i <= samples; i++) {
        const x = res.xMin + (span * i) / samples;
        const px = mapX(x);
        const py = mapY(res.pdf(x));
        curveD += (i === 0 ? "M " : " L ") + `${px.toFixed(2)} ${py.toFixed(2)}`;
      }
      dataSvg += `<path d="${curveD}" fill="none" stroke="#38BDF8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;

      // Mean dashed line
      if (res.mean >= res.xMin && res.mean <= res.xMax) {
        const mx = mapX(res.mean);
        dataSvg += `<line x1="${mx.toFixed(2)}" y1="${padT}" x2="${mx.toFixed(2)}" y2="${yBase}" stroke="#6EE7B7" stroke-width="1.4" stroke-dasharray="4 3"/>`;
        dataSvg += `<text x="${Math.min(padL + plotW - 24, Math.max(padL + 24, mx)).toFixed(2)}" y="${padT + 12}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="#6EE7B7">μ = ${formatPtDec(res.mean, 2)}</text>`;
      }

      // Boundary markers at a and b
      const xa = mapX(sA);
      const xb = mapX(sB);
      const ya = mapY(res.pdf(sA));
      const yb = mapY(res.pdf(sB));
      if (res.a >= res.xMin && res.a <= res.xMax) {
        dataSvg += `<line x1="${xa.toFixed(2)}" y1="${ya.toFixed(2)}" x2="${xa.toFixed(2)}" y2="${yBase}" stroke="#F59E0B" stroke-width="1.8"/>`;
        dataSvg += `<circle cx="${xa.toFixed(2)}" cy="${ya.toFixed(2)}" r="3.2" fill="#F59E0B"/>`;
      }
      if (res.b >= res.xMin && res.b <= res.xMax) {
        dataSvg += `<line x1="${xb.toFixed(2)}" y1="${yb.toFixed(2)}" x2="${xb.toFixed(2)}" y2="${yBase}" stroke="#F59E0B" stroke-width="1.8"/>`;
        dataSvg += `<circle cx="${xb.toFixed(2)}" cy="${yb.toFixed(2)}" r="3.2" fill="#F59E0B"/>`;
      }
      if (Math.abs(xb - xa) >= 24) {
        if (res.a >= res.xMin && res.a <= res.xMax) {
          dataSvg += `<text x="${xa.toFixed(2)}" y="${(yBase - 6).toFixed(2)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="#FDE68A">a</text>`;
        }
        if (res.b >= res.xMin && res.b <= res.xMax) {
          dataSvg += `<text x="${xb.toFixed(2)}" y="${(yBase - 6).toFixed(2)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="#FDE68A">b</text>`;
        }
      }

      // X ticks
      let tickVals;
      if (res.dist === "normal") {
        tickVals = [-3, -2, -1, 0, 1, 2, 3].map((k) => res.mu + k * res.sigma);
      } else {
        tickVals = [0, 1, 2, 3, 4, 5].map((i) => (res.xMax * i) / 5);
      }
      for (const xv of tickVals) {
        const tx = mapX(xv);
        xAxisSvg += `<line x1="${tx.toFixed(2)}" y1="${yBase}" x2="${tx.toFixed(2)}" y2="${yBase + 5}" stroke="#64748B" stroke-width="1"/>`;
        xAxisSvg += `<text x="${tx.toFixed(2)}" y="${yBase + 19}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" fill="#CBD5E1">${formatPtDec(xv, res.dist === "normal" && Math.abs(xv - Math.round(xv)) > 0.01 ? 1 : (res.dist === "exponential" ? 1 : 0))}</text>`;
      }
      xAxisSvg += `<text x="${padL + plotW}" y="${svgH - 8}" text-anchor="end" font-family="Inter, sans-serif" font-size="10" fill="#94A3B8">Suporte contínuo x</text>`;
    }

    const headlineRight = `${res.intervalLabel} = ${formatPtDec(res.probInterval, 4)} (${formatPtDec(res.probInterval * 100, 2)}%)`;
    const ariaLabel = `Gráfico da distribuição ${res.modelLabel} com ${headlineRight}`;

    return `<svg class="sim-prob-svg" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(ariaLabel)}">` +
      `<rect x="0" y="0" width="${svgW}" height="${svgH}" rx="10" fill="#0B1120"/>` +
      `<text x="${padL}" y="24" font-family="Inter, sans-serif" font-size="12.5" font-weight="700" fill="#F8FAFC">${escapeHtml(res.modelLabel)}</text>` +
      `<text x="${padL + plotW}" y="24" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="11.5" font-weight="700" fill="#FDE68A">${escapeHtml(headlineRight)}</text>` +
      gridSvg +
      dataSvg +
      xAxisSvg +
      `</svg>`;
  }

  function mountProbDistributions(container) {
    const saved = simStateStore["prob-distributions"] || {
      dist: "normal",
      binomial: { n: 10, p: 0.5, a: 3, b: 7 },
      poisson: { lambda: 4, a: 1, b: 5 },
      normal: { mu: 0, variance: 1, a: -1.96, b: 1.96 },
      exponential: { lambda: 0.5, a: 0, b: 2 }
    };
    simStateStore["prob-distributions"] = saved;

    const uid = "pd";

    container.innerHTML = `
      <div class="sim-shell" data-sim="prob-distributions">
        <div class="sim-header">
          <div>
            <h3 class="sim-title">Simulador de Distribuições de Probabilidade</h3>
            <p class="sim-desc">Explore modelos discretos (<strong>Binomial</strong>, <strong>Poisson</strong>) e contínuos (<strong>Normal N(μ, σ²)</strong>, <strong>Exponencial Exp(λ)</strong>), ajuste os parâmetros e observe a probabilidade <code>P(a ≤ X ≤ b)</code> em tempo real.</p>
          </div>
          <div class="sim-presets" aria-label="Exemplos rápidos">
            <span class="sim-presets-label">Exemplos:</span>
            ${Object.keys(PROB_PRESETS).map((k) => `<button type="button" class="sim-chip" data-action="sim-pd-preset" data-preset="${k}">${escapeHtml(PROB_PRESETS[k].label)}</button>`).join("")}
          </div>
        </div>

        <div class="sim-controls-bar">
          <div class="sim-control-group" role="group" aria-label="Distribuição de probabilidade">
            <span class="sim-control-label">Distribuição</span>
            <div class="sim-seg-group">
              <button type="button" class="sim-seg-btn" data-action="sim-pd-dist" data-dist="binomial" aria-pressed="${saved.dist === "binomial"}">Binomial B(n, p)</button>
              <button type="button" class="sim-seg-btn" data-action="sim-pd-dist" data-dist="poisson" aria-pressed="${saved.dist === "poisson"}">Poisson Pois(λ)</button>
              <button type="button" class="sim-seg-btn" data-action="sim-pd-dist" data-dist="normal" aria-pressed="${saved.dist === "normal"}">Normal N(μ, σ²)</button>
              <button type="button" class="sim-seg-btn" data-action="sim-pd-dist" data-dist="exponential" aria-pressed="${saved.dist === "exponential"}">Exponencial Exp(λ)</button>
            </div>
          </div>
        </div>

        <div id="${uid}-params-grid" class="sim-sliders-grid"></div>
        <div id="${uid}-interval-grid" class="sim-sliders-grid"></div>

        <div id="${uid}-chart-card" class="sim-gantt-card" aria-live="polite"></div>
        <div id="${uid}-kpis" class="sim-kpi-grid sim-kpi-grid-4" aria-live="polite"></div>
        <div id="${uid}-details" class="sim-steps-box" aria-live="polite"></div>
      </div>
    `;

    const shell = container.firstElementChild;
    const paramsGrid = shell.querySelector(`#${uid}-params-grid`);
    const intervalGrid = shell.querySelector(`#${uid}-interval-grid`);
    const chartCard = shell.querySelector(`#${uid}-chart-card`);
    const kpisEl = shell.querySelector(`#${uid}-kpis`);
    const detailsEl = shell.querySelector(`#${uid}-details`);

    function sliderCardHtml(idPrefix, paramKey, labelHtml, min, max, step, val, unit, tickLeft, tickMid, tickRight) {
      return `
        <div class="sim-slider-card">
          <div class="sim-slider-head">
            <label for="${idPrefix}-num" class="sim-label">${labelHtml}</label>
            <div class="sim-inline-num">
              <input id="${idPrefix}-num" type="number" class="sim-input sim-input-compact sim-mono" data-action="sim-pd-param" data-param="${paramKey}" data-kind="num" min="${min}" max="${max}" step="${step}" value="${val}">
              ${unit ? `<span class="sim-unit">${escapeHtml(unit)}</span>` : ""}
            </div>
          </div>
          <input id="${idPrefix}-range" type="range" class="sim-range" data-action="sim-pd-param" data-param="${paramKey}" data-kind="range" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${escapeHtml(paramKey)}">
          <div class="sim-range-ticks"><span>${escapeHtml(tickLeft)}</span><span>${escapeHtml(tickMid)}</span><span>${escapeHtml(tickRight)}</span></div>
        </div>
      `;
    }

    function renderParamSliders() {
      const d = saved.dist;
      const p = saved[d];

      if (d === "binomial") {
        paramsGrid.innerHTML =
          sliderCardHtml(`${uid}-n`, "n", "Número de ensaios (<em>n</em>)", 1, 50, 1, p.n, "", "1", "25", "50") +
          sliderCardHtml(`${uid}-p`, "p", "Probabilidade de sucesso (<em>p</em>)", 0.01, 0.99, 0.01, p.p, "", "0,01", "0,50", "0,99");
      } else if (d === "poisson") {
        paramsGrid.innerHTML =
          sliderCardHtml(`${uid}-lam`, "lambda", "Taxa média de ocorrências (<em>λ</em>)", 0.5, 25, 0.5, p.lambda, "", "0,5", "12,5", "25,0");
      } else if (d === "normal") {
        const sigma = Math.sqrt(p.variance);
        paramsGrid.innerHTML =
          sliderCardHtml(`${uid}-mu`, "mu", "Média (<em>μ</em>)", -50, 50, 0.5, p.mu, "", "−50", "0", "+50") +
          sliderCardHtml(`${uid}-var`, "variance", `Variância (<em>σ²</em>) <span id="${uid}-sigma-tag" class="sim-base-tag">σ = ${formatPtDec(sigma, 2)}</span>`, 0.25, 100, 0.25, p.variance, "", "0,25", "50", "100");
      } else {
        paramsGrid.innerHTML =
          sliderCardHtml(`${uid}-lam`, "lambda", `Taxa (<em>λ</em>) <span id="${uid}-expmean-tag" class="sim-base-tag">E[X] = 1/λ = ${formatPtDec(1 / p.lambda, 2)}</span>`, 0.1, 5.0, 0.05, p.lambda, "", "0,10", "2,50", "5,00");
      }
    }

    function renderIntervalSliders() {
      const d = saved.dist;
      const p = saved[d];

      if (d === "binomial") {
        intervalGrid.innerHTML =
          sliderCardHtml(`${uid}-a`, "a", "Limite inferior (<em>a</em>)", 0, p.n, 1, p.a, "", "0", String(Math.round(p.n / 2)), String(p.n)) +
          sliderCardHtml(`${uid}-b`, "b", "Limite superior (<em>b</em>)", 0, p.n, 1, p.b, "", "0", String(Math.round(p.n / 2)), String(p.n));
      } else if (d === "poisson") {
        const kMax = Math.max(20, Math.ceil(p.lambda + 4.5 * Math.sqrt(p.lambda)));
        intervalGrid.innerHTML =
          sliderCardHtml(`${uid}-a`, "a", "Limite inferior (<em>a</em>)", 0, kMax, 1, p.a, "", "0", String(Math.round(kMax / 2)), String(kMax)) +
          sliderCardHtml(`${uid}-b`, "b", "Limite superior (<em>b</em>)", 0, kMax, 1, p.b, "", "0", String(Math.round(kMax / 2)), String(kMax));
      } else if (d === "normal") {
        const sigma = Math.sqrt(p.variance);
        const lo = roundStep(p.mu - 4 * sigma, 2);
        const hi = roundStep(p.mu + 4 * sigma, 2);
        intervalGrid.innerHTML =
          sliderCardHtml(`${uid}-a`, "a", "Limite inferior (<em>a</em>)", lo, hi, 0.05, roundStep(clampNum(p.a, lo, hi, lo), 2), "", formatPtDec(lo, 1), formatPtDec(p.mu, 1), formatPtDec(hi, 1)) +
          sliderCardHtml(`${uid}-b`, "b", "Limite superior (<em>b</em>)", lo, hi, 0.05, roundStep(clampNum(p.b, lo, hi, hi), 2), "", formatPtDec(lo, 1), formatPtDec(p.mu, 1), formatPtDec(hi, 1));
      } else {
        const xMax = Math.max(4, Math.ceil(5 / p.lambda));
        intervalGrid.innerHTML =
          sliderCardHtml(`${uid}-a`, "a", "Limite inferior (<em>a</em> ≥ 0)", 0, xMax, 0.05, roundStep(clampNum(p.a, 0, xMax, 0), 2), "", "0", formatPtDec(xMax / 2, 1), formatPtDec(xMax, 0)) +
          sliderCardHtml(`${uid}-b`, "b", "Limite superior (<em>b</em> ≥ 0)", 0, xMax, 0.05, roundStep(clampNum(p.b, 0, xMax, xMax), 2), "", "0", formatPtDec(xMax / 2, 1), formatPtDec(xMax, 0));
      }
    }

    function renderSliders() {
      renderParamSliders();
      renderIntervalSliders();
    }

    function syncControlValues() {
      const d = saved.dist;
      const p = saved[d];
      shell.querySelectorAll('[data-action="sim-pd-dist"]').forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.dist === d));
      });
      shell.querySelectorAll('[data-action="sim-pd-param"]').forEach((inp) => {
        const key = inp.dataset.param;
        if (Object.prototype.hasOwnProperty.call(p, key) && document.activeElement !== inp) {
          inp.value = String(p[key]);
        }
      });
    }

    function renderOutput() {
      const d = saved.dist;
      const res = computeProbDistribution(d, saved[d]);
      // Persist normalized a, b
      saved[d].a = res.a;
      saved[d].b = res.b;
      syncControlValues();

      const legendHtml = res.discrete
        ? `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-2"></i>No intervalo [${res.a}, ${res.b}]: <strong>${formatPtDec(res.probInterval, 4)}</strong></span>` +
          `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-idle"></i>Fora do intervalo</span>` +
          `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-0"></i>Esperança μ = <strong>${formatPtDec(res.mean, 4)}</strong></span>`
        : `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-2"></i>Área sombreada ${escapeHtml(res.intervalLabel)}: <strong>${formatPtDec(res.probInterval, 4)}</strong></span>` +
          `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-0"></i>Densidade f(x)</span>` +
          `<span class="sim-legend-item"><i class="sim-swatch sim-proc-color-1"></i>Esperança μ = <strong>${formatPtDec(res.mean, 4)}</strong></span>`;

      chartCard.innerHTML = `
        ${buildProbSvg(res)}
        <div class="sim-legend">${legendHtml}</div>
      `;

      kpisEl.innerHTML = `
        <div class="sim-kpi-card sim-kpi-primary">
          <span class="sim-kpi-label">${escapeHtml(res.intervalLabel)}</span>
          <strong class="sim-kpi-value">${formatPtDec(res.probInterval, 4)}</strong>
          <span class="sim-kpi-sub">${formatPtDec(res.probInterval * 100, 2)}% de probabilidade</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Esperança E[X]</span>
          <strong class="sim-kpi-value">${formatPtDec(res.mean, 4)}</strong>
          <span class="sim-kpi-sub">Valor médio teórico (μ)</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Variância Var(X)</span>
          <strong class="sim-kpi-value">${formatPtDec(res.variance, 4)}</strong>
          <span class="sim-kpi-sub">Dispersão quadrática (σ²)</span>
        </div>
        <div class="sim-kpi-card">
          <span class="sim-kpi-label">Desvio-Padrão σ</span>
          <strong class="sim-kpi-value">${formatPtDec(res.sigma, 4)}</strong>
          <span class="sim-kpi-sub">√Var(X) nas unidades de X</span>
        </div>
      `;

      if (res.dist === "normal") {
        detailsEl.innerHTML = `
          <div class="sim-steps-title">Estandardização Z e Aproximação de Abramowitz &amp; Stegun (26.2.17)</div>
          <div class="sim-prob-z-grid">
            <div class="sim-prob-z-item">
              <span class="sim-control-label">Limite Inferior (a = ${formatPtDec(res.a, 2)})</span>
              <div class="sim-mono">z<sub>a</sub> = (${formatPtDec(res.a, 2)} − ${formatPtDec(res.mu, 2)}) / ${formatPtDec(res.sigma, 4)} = <strong>${formatPtDec(res.zA, 4)}</strong></div>
              <div class="sim-steps-note">Φ(z<sub>a</sub>) = P(Z ≤ ${formatPtDec(res.zA, 4)}) = <strong>${formatPtDec(res.phiA, 4)}</strong></div>
            </div>
            <div class="sim-prob-z-item">
              <span class="sim-control-label">Limite Superior (b = ${formatPtDec(res.b, 2)})</span>
              <div class="sim-mono">z<sub>b</sub> = (${formatPtDec(res.b, 2)} − ${formatPtDec(res.mu, 2)}) / ${formatPtDec(res.sigma, 4)} = <strong>${formatPtDec(res.zB, 4)}</strong></div>
              <div class="sim-steps-note">Φ(z<sub>b</sub>) = P(Z ≤ ${formatPtDec(res.zB, 4)}) = <strong>${formatPtDec(res.phiB, 4)}</strong></div>
            </div>
          </div>
          <p class="sim-steps-note"><strong>Cálculo acumulado:</strong> <code>P(${formatPtDec(res.a, 2)} ≤ X ≤ ${formatPtDec(res.b, 2)}) = Φ(${formatPtDec(res.zB, 4)}) − Φ(${formatPtDec(res.zA, 4)}) = ${formatPtDec(res.phiB, 4)} − ${formatPtDec(res.phiA, 4)} = ${formatPtDec(res.probInterval, 4)}</code></p>
        `;
      } else if (res.dist === "binomial") {
        detailsEl.innerHTML = `
          <div class="sim-steps-title">Propriedades da Binomial B(n, p)</div>
          <p class="sim-steps-note"><strong>Função Massa:</strong> <code>P(X = k) = C(n, k) · p<sup>k</sup> · (1 − p)<sup>n−k</sup></code>, com <code>E[X] = n·p = ${formatPtDec(res.mean, 4)}</code> e <code>Var(X) = n·p·(1 − p) = ${formatPtDec(res.variance, 4)}</code> (sempre <code>Var(X) &lt; E[X]</code>).</p>
          <p class="sim-steps-note"><strong>Acumulada e Cauda:</strong> <code>F(${res.b}) = P(X ≤ ${res.b}) = ${formatPtDec(res.cdfB, 4)}</code> · <code>P(X &gt; ${res.b}) = ${formatPtDec(Math.max(0, 1 - res.cdfB), 4)}</code>.</p>
        `;
      } else if (res.dist === "poisson") {
        detailsEl.innerHTML = `
          <div class="sim-steps-title">Propriedades da Poisson Pois(λ)</div>
          <p class="sim-steps-note"><strong>Função Massa:</strong> <code>P(X = k) = e<sup>−λ</sup> · λ<sup>k</sup> / k!</code>, com assinatura exata <code>E[X] = Var(X) = λ = ${formatPtDec(res.lambda, 4)}</code> e <code>P(X = 0) = e<sup>−λ</sup> = ${formatPtDec(Math.exp(-res.lambda), 4)}</code>.</p>
          <p class="sim-steps-note"><strong>Acumulada e Cauda:</strong> <code>F(${res.b}) = P(X ≤ ${res.b}) = ${formatPtDec(res.cdfB, 4)}</code> · <code>P(X &gt; ${res.b}) = ${formatPtDec(Math.max(0, 1 - res.cdfB), 4)}</code>.</p>
        `;
      } else {
        detailsEl.innerHTML = `
          <div class="sim-steps-title">Propriedades da Exponencial Exp(λ)</div>
          <p class="sim-steps-note"><strong>Densidade e Sobrevivência:</strong> <code>f(x) = λ·e<sup>−λx</sup></code> e <code>P(X &gt; x) = e<sup>−λx</sup></code> (falta de memória). Tem <code>E[X] = σ = 1/λ = ${formatPtDec(res.mean, 4)}</code> e mediana <code>ln(2)/λ = ${formatPtDec(res.median, 4)}</code>.</p>
          <p class="sim-steps-note"><strong>Cálculo no intervalo:</strong> <code>P(${formatPtDec(res.a, 2)} ≤ X ≤ ${formatPtDec(res.b, 2)}) = e<sup>−λa</sup> − e<sup>−λb</sup> = ${formatPtDec(Math.exp(-res.lambda * res.a), 4)} − ${formatPtDec(Math.exp(-res.lambda * res.b), 4)} = ${formatPtDec(res.probInterval, 4)}</code> · <code>P(X &gt; ${formatPtDec(res.b, 2)}) = ${formatPtDec(Math.exp(-res.lambda * res.b), 4)}</code>.</p>
        `;
      }
    }

    shell.addEventListener("click", (e) => {
      const el = e.target.closest("[data-action]");
      if (!el) return;
      const action = el.dataset.action;

      if (action === "sim-pd-dist") {
        const nextDist = el.dataset.dist;
        if (!["binomial", "poisson", "normal", "exponential"].includes(nextDist)) return;
        saved.dist = nextDist;
        renderSliders();
        renderOutput();
        return;
      }

      if (action === "sim-pd-preset") {
        const key = el.dataset.preset;
        if (!Object.prototype.hasOwnProperty.call(PROB_PRESETS, key)) return;
        const preset = PROB_PRESETS[key];
        saved.dist = preset.dist;
        saved[preset.dist] = Object.assign({}, preset.params);
        renderSliders();
        renderOutput();
      }
    });

    shell.addEventListener("input", (e) => {
      const el = e.target.closest('[data-action="sim-pd-param"]');
      if (!el) return;
      const param = el.dataset.param;
      const d = saved.dist;
      const p = saved[d];
      const raw = Number(el.value);
      if (!Number.isFinite(raw)) return;

      let needsSliderRebuild = false;

      if (d === "binomial") {
        if (param === "n") {
          p.n = Math.trunc(clampNum(raw, 1, 50, p.n));
          p.a = Math.min(p.a, p.n);
          p.b = Math.min(p.b, p.n);
          needsSliderRebuild = true;
        } else if (param === "p") {
          p.p = roundStep(clampNum(raw, 0.01, 0.99, p.p), 2);
        } else if (param === "a") {
          p.a = Math.trunc(clampNum(raw, 0, p.n, p.a));
          if (p.a > p.b) p.b = p.a;
        } else if (param === "b") {
          p.b = Math.trunc(clampNum(raw, 0, p.n, p.b));
          if (p.b < p.a) p.a = p.b;
        }
      } else if (d === "poisson") {
        const kMax = Math.max(20, Math.ceil(p.lambda + 4.5 * Math.sqrt(p.lambda)));
        if (param === "lambda") {
          p.lambda = roundStep(clampNum(raw, 0.5, 25, p.lambda), 1);
          const nextMax = Math.max(20, Math.ceil(p.lambda + 4.5 * Math.sqrt(p.lambda)));
          p.a = Math.min(p.a, nextMax);
          p.b = Math.min(p.b, nextMax);
          needsSliderRebuild = true;
        } else if (param === "a") {
          p.a = Math.trunc(clampNum(raw, 0, kMax, p.a));
          if (p.a > p.b) p.b = p.a;
        } else if (param === "b") {
          p.b = Math.trunc(clampNum(raw, 0, kMax, p.b));
          if (p.b < p.a) p.a = p.b;
        }
      } else if (d === "normal") {
        if (param === "mu") {
          const oldMu = p.mu;
          p.mu = roundStep(clampNum(raw, -50, 50, p.mu), 2);
          const shift = p.mu - oldMu;
          p.a = roundStep(p.a + shift, 2);
          p.b = roundStep(p.b + shift, 2);
          needsSliderRebuild = true;
        } else if (param === "variance") {
          p.variance = roundStep(clampNum(raw, 0.25, 100, p.variance), 2);
          const sig = Math.sqrt(p.variance);
          p.a = roundStep(clampNum(p.a, p.mu - 4 * sig, p.mu + 4 * sig, p.mu - sig), 2);
          p.b = roundStep(clampNum(p.b, p.mu - 4 * sig, p.mu + 4 * sig, p.mu + sig), 2);
          if (p.a > p.b) p.b = p.a;
          needsSliderRebuild = true;
        } else if (param === "a") {
          const sig = Math.sqrt(p.variance);
          p.a = roundStep(clampNum(raw, p.mu - 6 * sig, p.mu + 6 * sig, p.a), 2);
          if (p.a > p.b) p.b = p.a;
        } else if (param === "b") {
          const sig = Math.sqrt(p.variance);
          p.b = roundStep(clampNum(raw, p.mu - 6 * sig, p.mu + 6 * sig, p.b), 2);
          if (p.b < p.a) p.a = p.b;
        }
      } else {
        const xMax = Math.max(4, Math.ceil(5 / p.lambda));
        if (param === "lambda") {
          p.lambda = roundStep(clampNum(raw, 0.1, 5.0, p.lambda), 2);
          const nextMax = Math.max(4, Math.ceil(5 / p.lambda));
          p.a = roundStep(Math.min(p.a, nextMax), 2);
          p.b = roundStep(Math.min(p.b, nextMax), 2);
          if (p.a > p.b) p.b = p.a;
          needsSliderRebuild = true;
        } else if (param === "a") {
          p.a = roundStep(clampNum(raw, 0, Math.max(xMax, 50), p.a), 2);
          if (p.a > p.b) p.b = p.a;
        } else if (param === "b") {
          p.b = roundStep(clampNum(raw, 0, Math.max(xMax, 50), p.b), 2);
          if (p.b < p.a) p.a = p.b;
        }
      }

      // Sync paired range/number inputs without destroying the active control
      shell.querySelectorAll(`[data-action="sim-pd-param"][data-param="${param}"]`).forEach((peer) => {
        if (peer !== el) peer.value = String(p[param]);
      });
      if (d === "normal") {
        const sigmaTag = shell.querySelector(`#${uid}-sigma-tag`);
        if (sigmaTag) sigmaTag.textContent = `σ = ${formatPtDec(Math.sqrt(p.variance), 2)}`;
      } else if (d === "exponential") {
        const expTag = shell.querySelector(`#${uid}-expmean-tag`);
        if (expTag) expTag.textContent = `E[X] = 1/λ = ${formatPtDec(1 / p.lambda, 2)}`;
      }
      if (needsSliderRebuild) {
        renderIntervalSliders();
      }
      renderOutput();
    });

    shell.addEventListener("change", (e) => {
      const el = e.target.closest('[data-action="sim-pd-param"]');
      if (!el) return;
      renderSliders();
      renderOutput();
    });

    renderSliders();
    renderOutput();
  }

  const REGISTRY = Object.assign(Object.create(null), {
    "base-converter": mountBaseConverter,
    "amdahl-calculator": mountAmdahlCalculator,
    "cpu-scheduler": mountCpuScheduler,
    "prob-distributions": mountProbDistributions
  });

  global.UAbSimulators = {
    mount(container, simulatorId) {
      if (!container || typeof simulatorId !== "string" || !simulatorId) return false;
      const factory = Object.prototype.hasOwnProperty.call(REGISTRY, simulatorId) ? REGISTRY[simulatorId] : null;
      if (typeof factory !== "function") {
        container.innerHTML = `<p class="sim-metric-warn">Simulador "${escapeHtml(simulatorId)}" não encontrado.</p>`;
        return false;
      }
      factory(container);
      return true;
    },
    list() {
      return Object.keys(REGISTRY);
    }
  };
})(window);
