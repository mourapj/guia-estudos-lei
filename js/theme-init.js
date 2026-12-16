/* Aplica o tema guardado e a identidade data-uc antes da primeira pintura (evita flash e elimina script inline) */
(function () {
  "use strict";
  try {
    var saved = window.localStorage.getItem("uab_theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    }
    var params = new URLSearchParams(window.location.search);
    var uc = (params.get("uc") || "").trim().toLowerCase();
    if (uc && /^[a-z0-9_-]+$/.test(uc)) {
      document.documentElement.setAttribute("data-uc", uc);
    }
  } catch (_) {}
})();
