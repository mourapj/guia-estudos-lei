/* ==========================================================================
   Simuladores Interativos · Sistemas Computacionais (UC 21174)
   API pública: window.UAbSimulators.mount(container, simulatorId)
   - "base-converter": Conversor de Bases (Dec/Bin/Oct/Hex) & Complemento para 2
   - "amdahl-calculator": Tempo de CPU (Iron Law) & Lei de Amdahl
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
        ironSummaryEl.innerHTML = `<p class="sim-metric-warn" style="margin:0;">Preencha todos os campos com valores superiores a zero para calcular o <em>Speedup</em> entre A e B.</p>`;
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
            <div class="sim-comp-track"><div class="sim-comp-fill sim-fill-blue" style="width:${pctA.toFixed(2)}%"></div></div>
            <span class="sim-comp-val">${formatPtDec(mA.timeSec * 1000, 1)} ms</span>
          </div>
          <div class="sim-comp-row">
            <span class="sim-comp-label">Arq. B</span>
            <div class="sim-comp-track"><div class="sim-comp-fill sim-fill-emerald" style="width:${pctB.toFixed(2)}%"></div></div>
            <span class="sim-comp-val">${formatPtDec(mB.timeSec * 1000, 1)} ms</span>
          </div>
        </div>
      `;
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

      amdahlBarsEl.innerHTML = `
        <div class="sim-bars-title">Comparação do Tempo de Execução (Original vs. Acelerado)</div>

        <div class="sim-bar-group">
          <div class="sim-bar-meta">
            <span>Tempo Original</span>
            <strong>100,0%</strong>
          </div>
          <div class="sim-stacked-bar" role="img" aria-label="Tempo original: ${formatPtDec(seqPct, 1)}% sequencial e ${formatPtDec(fPct, 1)}% melhorável">
            ${seqPct > 0 ? `<div class="sim-seg sim-seg-seq" style="width:${seqPct.toFixed(2)}%">${seqPct >= 14 ? `${formatPtDec(seqPct, 0)}%` : ""}</div>` : ""}
            ${fPct > 0 ? `<div class="sim-seg sim-seg-orig-par" style="width:${fPct.toFixed(2)}%">${fPct >= 14 ? `${formatPtDec(fPct, 0)}%` : ""}</div>` : ""}
          </div>
        </div>

        <div class="sim-bar-group">
          <div class="sim-bar-meta">
            <span>Novo Tempo de Execução</span>
            <strong>${formatPtDec(newTimePct, 1)}%</strong>
          </div>
          <div class="sim-stacked-bar" role="img" aria-label="Novo tempo: ${formatPtDec(seqPct, 1)}% sequencial, ${formatPtDec(accelPct, 1)}% acelerada e ${formatPtDec(savedPct, 1)}% poupado">
            ${seqPct > 0 ? `<div class="sim-seg sim-seg-seq" style="width:${seqPct.toFixed(2)}%">${seqPct >= 14 ? `${formatPtDec(seqPct, 0)}%` : ""}</div>` : ""}
            ${accelPct > 0 ? `<div class="sim-seg sim-seg-accel" style="width:${accelPct.toFixed(2)}%">${accelPct >= 12 ? `${formatPtDec(accelPct, 1)}%` : ""}</div>` : ""}
            ${savedPct > 0.1 ? `<div class="sim-seg sim-seg-saved" style="width:${savedPct.toFixed(2)}%">${savedPct >= 16 ? `−${formatPtDec(savedPct, 1)}%` : ""}</div>` : ""}
          </div>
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

  const REGISTRY = Object.assign(Object.create(null), {
    "base-converter": mountBaseConverter,
    "amdahl-calculator": mountAmdahlCalculator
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
