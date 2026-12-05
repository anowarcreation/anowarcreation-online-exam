// Anowar Creation Online Exam & AI Proctoring Portal v9.0 Configuration
window.AC_CONFIG = {
  SUPABASE_URL: "YOUR_SUPABASE_URL",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY"
};

window.getAcSupabase = function () {
  const cfg = window.AC_CONFIG || {};
  if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes("YOUR_SUPABASE") || !window.supabase) {
    return null;
  }
  return window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
};

window.buildCertQrUrl = function (certNo) {
  const base = window.location.origin + window.location.pathname.replace(/[^/]*$/, "portal.html");
  const verifyLink = `${base}?cert=${encodeURIComponent(certNo)}`;
  return `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(verifyLink)}`;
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
