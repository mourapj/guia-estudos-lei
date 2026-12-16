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
    if (uc === "sc" || uc === "mf" || uc === "epe" || uc === "so") {
      document.documentElement.dataset.uc = uc;
    } else {
      delete document.documentElement.dataset.uc;
    }
  } catch (_) {}
})();
