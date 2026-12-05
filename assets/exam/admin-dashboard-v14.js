document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const badge = document.getElementById("adm-badge"), loginSec = document.getElementById("adm-login"), panelSec = document.getElementById("adm-panel"), errEl = document.getElementById("adm-login-err");
  const state = JSON.parse(localStorage.getItem("ac_portal_v14_shared_state") || "null") || { exams: [], questions: [], students: [], attempts: [], certificates: [], notices: [] };
  function save() { localStorage.setItem("ac_portal_v14_shared_state", JSON.stringify(state)); }

  document.querySelectorAll(".side-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".side-btn").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll(".atab-sec").forEach((s) => s.classList.add("hidden"));
      b.classList.add("active");
      document.getElementById(b.dataset.atab)?.classList.remove("hidden");
    });
  });

  function lock(msg = "") {
    panelSec.classList.add("hidden"); loginSec.classList.remove("hidden");
    document.getElementById("adm-logout").classList.add("hidden");
    badge.textContent = "Locked"; if (msg) errEl.textContent = msg;
  }

  async function checkAuth() {
    var sb = window.getAcSupabase ? window.getAcSupabase() : null;
    if (!sb) { lock("Configure Supabase URL & Anon Key in config-v14.js to sign in."); return false; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.user) { lock(""); return false; }
    const { data: prof } = await sb.from("admin_profiles").select("role").eq("user_id", session.user.id).maybeSingle();
    if (!prof || !["admin", "exam_manager"].includes(prof.role)) { await sb.auth.signOut(); lock("Unauthorized admin role."); return false; }
    loginSec.classList.add("hidden"); panelSec.classList.remove("hidden");
    document.getElementById("adm-logout").classList.remove("hidden"); badge.textContent = "Unlocked";
    return true;
  }

  document.getElementById("adm-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); errEl.textContent = "";
    var sb = window.getAcSupabase ? window.getAcSupabase() : null;
    if (!sb) { lock("Configure Supabase URL & Anon Key in config-v14.js first."); return; }
    const fd = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({ email: String(fd.get("email")).trim(), password: String(fd.get("password")) });
    if (error) { errEl.textContent = error.message; return; }
    await loadAdmin();
  });

  document.getElementById("adm-logout")?.addEventListener("click", async () => { if (sb) await sb.auth.signOut(); lock("Signed out."); });

  async function loadAdmin() {
    if (!(await checkAuth())) return;
    const [st, ex, q, att, cert, not] = await Promise.all([
      sb.from("ac_student_registry").select("*"),
      sb.from("ac_exams").select("*"),
      sb.from("ac_exam_questions").select("*"),
      sb.from("ac_exam_attempts").select("*"),
      sb.from("ac_exam_certificates").select("*"),
      sb.from("ac_notices").select("*").order("created_at", { ascending: false })
    ]);
    if (st.data) state.students = st.data.map((s) => ({ student_id: s.student_id, full_name: s.full_name || s.name || "", dob: s.dob || "", phone: s.phone || s.mobile || "", email: s.email || "" }));
    if (ex.data) state.exams = ex.data;
    if (q.data) state.questions = q.data;
    if (att.data) state.attempts = att.data;
    if (cert.data) state.certificates = cert.data;
    if (not.data) state.notices = not.data;
    save(); renderAdmin();
  }

  function renderAdmin() {
    document.getElementById("adm-notices-list").innerHTML = (state.notices || []).map((n) => `<div style="padding:10px;border:1px solid var(--border);border-radius:10px;"><strong>${n.title}</strong><p style="margin:4px 0 0;font-size:0.84rem;color:var(--muted);">${n.body}</p></div>`).join("");
    const exSel = document.getElementById("adm-q-exam"); exSel.innerHTML = "";
    document.getElementById("adm-exams-body").innerHTML = (state.exams || []).map((x) => { exSel.innerHTML += `<option value="${x.id}">${x.subject} - ${x.title}</option>`; return `<tr><td>${x.subject}</td><td>${x.title}</td><td>${x.set_number || 1}</td><td>${x.duration_minutes || 20}m</td></tr>`; }).join("");
    document.getElementById("adm-students-body").innerHTML = (state.students || []).map((s) => `<tr><td><code>${s.student_id}</code></td><td>${s.full_name}</td><td>${s.dob || "-"}</td><td>${s.phone || "-"}</td></tr>`).join("");
    document.getElementById("adm-certs-body").innerHTML = (state.certificates || []).map((c) => `<tr><td><code>${c.certificate_no}</code></td><td>${c.student_id}</td><td>${c.student_name}</td><td>${c.subject}</td><td>${c.grade}</td></tr>`).join("");
    document.getElementById("adm-results-body").innerHTML = (state.attempts || []).map((a) => `<tr><td>${a.student_id}</td><td>${a.student_name || "-"}</td><td>${a.subject || "-"}</td><td>${a.score ?? `${a.score_num ?? 0}/${a.total_num ?? 0}`}</td><td>${a.passed === false ? "FAIL" : "PASS"}</td></tr>`).join("");
  }

  document.getElementById("adm-notice-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await checkAuth())) return;
    const fd = new FormData(e.target);
    let imgUrl = String(fd.get("image_url") || "").trim();
    const f = document.getElementById("adm-not-img")?.files?.[0];
    if (f) imgUrl = await new Promise((res) => { const r = new FileReader(); r.onload = (ev) => res(ev.target.result); r.readAsDataURL(f); });
    await sb.from("ac_notices").insert({ title: fd.get("title"), body: fd.get("body"), image_url: imgUrl });
    e.target.reset(); await loadAdmin();
  });

  document.getElementById("adm-exam-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await checkAuth())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_exams").insert({ subject: fd.get("subject"), title: fd.get("title"), set_number: Number(fd.get("set_number") || 1), duration_minutes: Number(fd.get("duration_minutes") || 20), is_active: true });
    e.target.reset(); await loadAdmin();
  });

  document.getElementById("adm-q-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await checkAuth())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_exam_questions").insert({ exam_id: fd.get("exam_id"), question_text: fd.get("question_text"), option_a: fd.get("option_a"), option_b: fd.get("option_b"), option_c: fd.get("option_c"), option_d: fd.get("option_d"), correct_option: fd.get("correct_option") });
    e.target.reset(); await loadAdmin();
  });

  document.getElementById("adm-cert-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await checkAuth())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_exam_certificates").insert({ certificate_no: fd.get("certificate_no"), student_id: fd.get("student_id"), student_name: fd.get("student_name"), subject: fd.get("subject"), grade: fd.get("grade") });
    e.target.reset(); await loadAdmin();
  });

  await loadAdmin();
});