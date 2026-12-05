window.AC_CONFIG = {
  SUPABASE_URL: "https://tlsrvyqyhonnrlcdmlzo.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsc3J2eXF5aG9ubnJsY2RtbHpvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NjM3MDMsImV4cCI6MjEwNjMzOTcwM30.Vp-9sfJwcIhwPMFgQ5MjV0qbKSJQmzhB7btF92OY7oY"
};

window.getAcSupabase = function () {
  var cfg = window.AC_CONFIG || {};
  var key = (localStorage.getItem("ac_supa_key") || cfg.SUPABASE_ANON_KEY || "").trim();
  if (!cfg.SUPABASE_URL || !key || !window.supabase) {
    return null;
  }
  try {
    return window.supabase.createClient(cfg.SUPABASE_URL, key);
  } catch (e) {
    return null;
  }
};

window.buildCertQrUrl = function (certNo) {
  var base = window.location.origin + window.location.pathname.replace(/[^/]*$/, "certificate-verify.html");
  var verifyLink = base + "?cert=" + encodeURIComponent(certNo);
  return "https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=" + encodeURIComponent(verifyLink);
};

(function () {
  var saved = localStorage.getItem("ac_theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  window.toggleAcTheme = function () {
    var cur = document.documentElement.getAttribute("data-theme");
    var next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("ac_theme", next);
  };
})();
