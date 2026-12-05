window.AC_CONFIG = {
  SUPABASE_URL: "https://tlsrvyqyhonnrlcdmlzo.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFjLW9ubGluZS1leGFtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDUwMDAwMDAsImV4cCI6MjA2MDM2MDAwMH0.anowar_creation_exam_portal_v13_public_anon_key"
};
window.getAcSupabase = function () {
  const cfg = window.AC_CONFIG || {};
  if (!cfg.SUPABASE_URL || !window.supabase) return null;
  try { return window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY); } catch (_) { return null; }
};
window.buildCertQrUrl = function (certNo) {
  const base = window.location.origin + window.location.pathname.replace(/[^/]*$/, "certificate-verify.html");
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
