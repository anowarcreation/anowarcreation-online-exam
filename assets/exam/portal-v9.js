document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const storeKey = "ac_portal_v9_shared_state";
  let state = JSON.parse(localStorage.getItem(storeKey) || "null") || {
    exams: [], questions: [], students: [], attempts: [], certificates: [], notices: [], special_exams: []
  };

  const connBadge = document.getElementById("portal-conn-badge");
  if (sb) {
    connBadge.textContent = "Live Cloud & AI Proctor Ready";
    try {
      const [notRes, exRes, spRes] = await Promise.all([
        sb.from("ac_notices").select("*").order("created_at", { ascending: false }),
        sb.from("ac_exams").select("*").eq("is_active", true),
        sb.from("ac_special_exams").select("*").eq("is_active", true)
      ]);
      if (notRes.data) state.notices = notRes.data;
      if (exRes.data) state.exams = exRes.data;
      if (spRes.data) state.special_exams = spRes.data;
      localStorage.setItem(storeKey, JSON.stringify(state));
    } catch (e) { console.warn(e); }
  } else {
    connBadge.textContent = "Configure Supabase in config-v9.js";
  }

  const exams = state.exams || [];
  const subjects = [...new Set(exams.map((x) => x.subject).filter(Boolean))];
  document.getElementById("hero-subj-count").textContent = subjects.length;
  document.getElementById("hero-exam-count").textContent = exams.length;
  document.getElementById("hero-special-count").textContent = (state.special_exams || []).length;

  const chipsEl = document.getElementById("subject-chips-list");
  chipsEl.innerHTML = exams.length
    ? exams.map((ex) => `<button type="button" class="subj-chip" onclick="window.prefillExamCode('${ex.exam_code || ""}')">${ex.subject} • Set ${ex.set_number || 1} (${ex.exam_code || ""})</button>`).join("")
    : `<span style="font-size:0.84rem;color:var(--muted);">No published exam sets yet.</span>`;

  window.prefillExamCode = (code) => {
    window.openPortalCard("panel-enter");
    const inp = document.getElementById("portal-exam-code-input");
    if (inp) inp.value = code;
  };

  const notices = state.notices || [];
  document.getElementById("hero-notice-count").textContent = `${notices.length} Updates`;
  if (notices.length) {
    document.getElementById("running-notice-text").textContent = notices.map((n) => `★ [${n.category || "Notice"}] ${n.title}: ${n.body}`).join("   •   ");
  }

  const feedEl = document.getElementById("hero-notice-feed");
  feedEl.innerHTML = notices.length
    ? notices.map((n) => `
      <div class="notice-media-card">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="badge">${n.category || "Notice"}</span><span style="font-size:0.75rem;color:var(--muted);">${String(n.created_at || "").slice(0, 10)}</span></div>
        <h4 style="margin:6px 0 3px;">${n.title}</h4>
        <p style="margin:0;font-size:0.84rem;color:var(--muted);">${n.body}</p>
        ${n.image_url ? `<img src="${n.image_url}" alt="${n.title}" onclick="window.openLightboxImg('${n.image_url}')" />` : ""}
        ${n.video_url ? `<video src="${n.video_url}" controls preload="metadata"></video>` : ""}
      </div>`).join("")
    : `<p style="color:var(--muted);font-size:0.86rem;">No notices uploaded yet.</p>`;

  window.openLightboxImg = (src) => {
    document.getElementById("lightbox-img").src = src;
    document.getElementById("media-lightbox").classList.remove("hidden");
  };

  const cards = document.querySelectorAll(".portal-card");
  const panels = document.querySelectorAll("[id^='panel-']");
  function resetPanels() {
    panels.forEach((p) => { p.classList.add("hidden"); p.querySelectorAll("form").forEach((f) => f.reset()); p.querySelectorAll("[id$='-msg'], [id$='-output']").forEach((el) => (el.innerHTML = "")); });
    cards.forEach((c) => c.classList.remove("active"));
  }
  window.openPortalCard = (targetId) => {
    resetPanels();
    const card = document.querySelector(`.portal-card[data-target="${targetId}"]`);
    const panel = document.getElementById(targetId);
    if (card) card.classList.add("active");
    if (panel) { panel.classList.remove("hidden"); panel.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  };
  cards.forEach((card) => card.addEventListener("click", () => {
    const t = card.dataset.target;
    const isOpen = card.classList.contains("active");
    resetPanels();
    if (!isOpen) window.openPortalCard(t);
  }));

  function renderCertificateWithQr(cert) {
    const qrSrc = window.buildCertQrUrl(cert.certificate_no);
    return `
      <div class="cert-frame">
        <div class="cert-header">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="../assets/exam/anowar-creation-logo.png" onerror="this.onerror=null;this.src='../assets/exam/anowar-creation-logo.svg';" alt="Logo" style="height:44px;" />
            <div style="text-align:left;"><strong style="font-size:1.15rem;display:block;">ANOWAR CREATION DIGITAL ACADEMY</strong><span style="font-size:0.8rem;color:var(--muted);">Official Skill &amp; Academic Certification</span></div>
          </div>
          <span class="badge">QR VERIFIED CERTIFICATE</span>
        </div>
        <div class="cert-body">
          <div>
            <p style="margin:0 0 6px;color:var(--muted);">This is proudly awarded to</p>
            <h2 style="margin:0 0 8px;font-size:1.6rem;">${cert.student_name}</h2>
            <p style="margin:0 0 6px;">Student ID: <code>${cert.student_id}</code></p>
            <p style="margin:0 0 10px;">For successfully qualifying in <strong>${cert.subject}</strong> with Grade <strong>${cert.grade || "Pass"}</strong>.</p>
            <p style="margin:0;font-size:0.84rem;color:var(--muted);">Certificate No: <code>${cert.certificate_no}</code></p>
          </div>
          <div class="qr-box"><img src="${qrSrc}" alt="QR" /><span style="font-size:0.7rem;font-weight:700;display:block;margin-top:4px;">Scan to Verify</span></div>
        </div>
        <div class="no-print" style="margin-top:16px;text-align:right;"><button class="btn btn-primary" type="button" onclick="window.print()">Print / Save Certificate</button></div>
      </div>`;
  }

  const urlCert = new URLSearchParams(window.location.search).get("cert");
  if (urlCert) {
    window.openPortalCard("panel-cert");
    document.getElementById("cert-verify-input").value = urlCert;
    setTimeout(() => document.getElementById("form-cert")?.dispatchEvent(new Event("submit")), 150);
  }

  document.getElementById("form-enter")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const student_id = String(fd.get("student_id") || "").trim();
    const student_name = String(fd.get("student_name") || "").trim();
    const exam_code = String(fd.get("exam_code") || "").trim();
    const msg = document.getElementById("enter-msg");
    if (sb) {
      const { data, error } = await sb.functions.invoke("exam-start", { body: { student_id, student_name, exam_code } });
      if (!error && data?.ok) {
        sessionStorage.setItem("ac_exam_session", JSON.stringify({ student: data.student, exam: data.exam, questions: data.questions || [] }));
        window.location.href = "test.html";
        return;
      }
      msg.textContent = data?.error || error?.message || "Invalid credentials.";
      return;
    }
    const st = (state.students || []).find((s) => s.student_id.toLowerCase() === student_id.toLowerCase() && s.active !== false);
    if (!st || st.full_name.trim().toLowerCase() !== student_name.toLowerCase()) { msg.textContent = "Invalid Student ID or Name."; return; }
    const ex = (state.exams || []).find((x) => String(x.exam_code).toLowerCase() === exam_code.toLowerCase() && x.is_active);
    if (!ex) { msg.textContent = "Invalid Exam Code."; return; }
    sessionStorage.setItem("ac_exam_session", JSON.stringify({ student: st, exam: ex }));
    window.location.href = "test.html";
  });

  document.getElementById("form-register")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const full_name = String(fd.get("full_name") || "").trim();
    const dob = fd.get("dob");
    const phone = String(fd.get("phone") || "").trim();
    const email = String(fd.get("email") || "").trim();
    const box = document.getElementById("register-msg");
    if (sb) {
      const { data, error } = await sb.functions.invoke("student-portal", { body: { action: "register", full_name, dob, phone, email } });
      if (!error && data?.student_id) { box.innerHTML = `<p style="color:var(--emerald);font-weight:700;">Registered! Your Student ID is <code>${data.student_id}</code></p>`; return; }
      box.innerHTML = `<p style="color:var(--danger);">${data?.error || error?.message || "Registration failed."}</p>`;
      return;
    }
    const newId = "AC2026" + String((state.students || []).length + 1).padStart(3, "0");
    state.students.push({ student_id: newId, full_name, dob, phone, email, active: true });
    localStorage.setItem(storeKey, JSON.stringify(state));
    box.innerHTML = `<p style="color:var(--emerald);font-weight:700;">Registered! Your Student ID is <code>${newId}</code></p>`;
  });

  document.getElementById("form-admit")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const dob = fd.get("dob");
    let student = null;
    if (sb) { const { data } = await sb.functions.invoke("student-portal", { body: { action: "admit_card", student_id: sid, dob } }); student = data?.student; }
    else { student = (state.students || []).find((s) => s.student_id.toLowerCase() === sid.toLowerCase() && s.dob === dob); }
    const out = document.getElementById("admit-output");
    if (!student) { out.innerHTML = `<p style="color:var(--danger);">No matching candidate found.</p>`; return; }
    out.innerHTML = `<div style="border:2px solid var(--border);padding:22px;border-radius:16px;"><h3 style="margin-top:0;">Anowar Creation — Official Admit Card</h3><p><strong>Name:</strong> ${student.full_name} &nbsp;|&nbsp; <strong>ID:</strong> <code>${student.student_id}</code> &nbsp;|&nbsp; <strong>DOB:</strong> ${student.dob}</p><button class="btn btn-primary no-print" type="button" onclick="window.print()">Print Admit Card</button></div>`;
  });

  document.getElementById("form-result")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const dob = fd.get("dob");
    let list = [];
    if (sb) { const { data } = await sb.functions.invoke("student-portal", { body: { action: "results", student_id: sid, dob } }); list = data?.attempts || []; }
    else { list = (state.attempts || []).filter((a) => String(a.student_id).toLowerCase() === sid.toLowerCase()); }
    const out = document.getElementById("result-output");
    if (!list.length) { out.innerHTML = `<p>No exam results found.</p>`; return; }
    out.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Subject</th><th>Score</th><th>Status</th><th>Date</th></tr></thead><tbody>` + list.map((a) => `<tr><td>${a.subject || "Exam"}</td><td><strong>${a.score ?? `${a.score_num ?? 0}/${a.total_num ?? 0}`}</strong></td><td>${a.passed === false ? "FAIL" : "PASS"}</td><td>${String(a.created_at || "").slice(0, 10)}</td></tr>`).join("") + `</tbody></table></div>`;
  });

  document.getElementById("form-cert")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const certNo = String(fd.get("certificate_no") || "").trim();
    let cert = null;
    if (sb) { const { data } = await sb.functions.invoke("verify-certificate", { body: { certificate_no: certNo } }); cert = data?.certificate; }
    else { cert = (state.certificates || []).find((c) => c.certificate_no.toLowerCase() === certNo.toLowerCase()); }
    const out = document.getElementById("cert-output");
    if (!cert) { out.innerHTML = `<p style="color:var(--danger);font-weight:700;">Invalid Certificate Number.</p>`; return; }
    out.innerHTML = renderCertificateWithQr(cert);
  });
});