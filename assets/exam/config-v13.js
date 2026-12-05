window.AC_CONFIG = {
  SUPABASE_URL: "https://tlsrvyqyhonnrlcdmlzo.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsc3J2eXF5aG9ubnJsY2RtbHpvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NjM3MDMsImV4cCI6MjEwNjMzOTcwM30.Vp-9sfJwcIhwPMFgQ5MjV0qbKSJQmzhB7btF92OY7oY"
};

window.getAcSupabase = function () {
  var cfg = window.AC_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_ANON_KEY.indexOf("PASTE_YOUR") !== -1 || !window.supabase) {
    return null;
  }
  try {
    return window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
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
```[cite: 152, 165, 173]

### ঠিক হয়েছে কি না যেভাবে বুঝবে
1. ফাইলটি সেভ করে ব্রাউজারে **Ctrl + Shift + R** চেপে পেজ রিলোড করো[cite: 165]।
2. Console-এ লাল রঙের `SyntaxError` লেখাটি চলে যাবে[cite: 173]।
3. এবার `anowarali2707@outlook.com` ও পাসওয়ার্ড দিয়ে **Sign In** করলে সরাসরি Supabase-এ লগ ইন রিকোয়েস্ট যাবে[cite: 173]।

লগ ইন করার পর যদি **"Unauthorized admin role"** লেখা দেখায়, তবে বুঝবে লগ ইন সফল হয়েছে—শুধু তোমার অ্যাকাউন্টের User UID-টি `admin_profiles` টেবিলে যোগ করতে হবে। সেটি দেখালে জানিও, আমি এক লাইনের SQL দিয়ে ঠিক করে দেব।
