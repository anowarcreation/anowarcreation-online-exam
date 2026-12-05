// Anowar Creation Exam Portal v2.0 Config & Theme Helper
window.AC_CONFIG = {
  SUPABASE_URL: "YOUR_SUPABASE_URL",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY"
};

(function initTheme() {
  const saved = localStorage.getItem("ac_theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  window.toggleAcTheme = function () {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("ac_theme", next);
  };
})();
