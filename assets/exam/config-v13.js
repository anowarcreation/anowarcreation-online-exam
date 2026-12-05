// Anowar Creation Online Exam Portal v13.0 Configuration
window.AC_CONFIG = {
  SUPABASE_URL: "sb_publishable_znUuYPAf3U-FQoUtp4JRcA_kGZOIvoh",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsc3J2eXF5aG9ubnJsY2RtbHpvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NjM3MDMsImV4cCI6MjEwNjMzOTcwM30.Vp-9sfJwcIhwPMFgQ5MjV0qbKSJQmzhB7btF92OY7oY"
};

window.getAcSupabase = function () {
  const cfg = window.AC_CONFIG || {};
  if (
    !cfg.SUPABASE_URL ||
    !cfg.SUPABASE_ANON_KEY ||
    cfg.SUPABASE_ANON_KEY.includes("PASTE_YOUR_FULL") ||
    !window.supabase
  ) {
    return null;
  }
  try {
    return window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  } catch (_) {
    return null;
  }
};

window.buildCertQrUrl = function (certNo) {
  const base =
    window.location.origin +
    window.location.pathname.replace(/[^/]*$/, "certificate-verify.html");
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
```[cite: 152, 165, 172]

