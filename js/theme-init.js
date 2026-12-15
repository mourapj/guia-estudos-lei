/* Aplica o tema guardado antes da primeira pintura (evita flash e elimina script inline) */
(function () {
  "use strict";
  try {
    var saved = window.localStorage.getItem("uab_theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    }
  } catch (_) {}
})();
