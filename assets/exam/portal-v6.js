document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const storeKey = "ac_portal_v6_shared_state";
  let state = JSON.parse(localStorage.getItem(storeKey) || "null") || {
    exams: [], questions: [], students: [], attempts: [], certificates: [], notices: [], special_exams: []
  };

  const statusPill = document.getElementById("portal-status-pill");

  if (sb) {
    statusPill.textContent = "Live Database Connected";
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
    } catch (err) {
      console.warn("Portal sync warning:", err);
    }
  } else {
    statusPill.textContent = "Configure Supabase in config-v6.js";
  }

  // Update Hero Metrics
  document.getElementById("hero-exam-count").textContent = (state.exams || []).length;
  document.getElementById("hero-special-count").textContent = (state.special_exams || []).length;
  document.getElementById("hero-notice-count").textContent = (state.notices || []).length;

  // Special Exam Spotlight
  const activeSpecial = (state.special_exams || []).find((sx) => sx.show_banner !== false) || (state.special_exams || [])[0];
  if (activeSpecial) {
    document.getElementById("special-exam-spotlight").classList.remove("hidden");
    document.getElementById("spotlight-title").textContent = activeSpecial.title;
    document.getElementById("spotlight-meta").textContent = `Subject: ${activeSpecial.subject || "Special"} • Duration: ${activeSpecial.duration_minutes || 30} mins`;
  }

  // Render Notices (With Images) & Ticker
  const notices = state.notices || [];
  const pinned = notices.find((n) => n.pin_ticker) || notices[0];
  if (pinned) {
    document.getElementById("ticker-text").textContent = `${pinned.title}: ${pinned.body}`;
  }

  const nGrid = document.getElementById("portal-notices-grid");
  if (notices.length) {
    nGrid.innerHTML = notices.map((n) => `
      <div class="notice-card">
        ${n.image_url ? `<img src="${n.image_url}" alt="${n.title}" onclick="window.openNoticeImg('${n.image_url}')" />` : ""}
        <div class="notice-card-body">
          <span class="badge">${n.category || "Notice"}</span>
          <h3 style="margin:8px 0 4px;">${n.title}</h3>
          <p style="margin:0;font-size:0.88rem;color:var(--muted);">${n.body}</p>
        </div>
      </div>`).join("");
  } else {
    nGrid.innerHTML = `<p style="color:var(--muted);">No notices published yet.</p>`;
  }

  window.openNoticeImg = (src) => {
    document.getElementById("lightbox-img").src = src;
    document.getElementById("image-lightbox").classList.remove("hidden");
  };

  // 5-Card Isolation (Collapsed by default, opens 1 at a time, clears on leave)
  const cards = document.querySelectorAll(".portal-card");
  const panels = document.querySelectorAll("[id^='panel-']");
  function resetAll() {
    panels.forEach((p) => {
      p.classList.add("hidden");
      p.querySelectorAll("form").forEach((f) => f.reset());
      p.querySelectorAll("[id$='-msg'], [id$='-output']").forEach((el) => (el.innerHTML = ""));
    });
    cards.forEach((c) => c.classList.remove("active"));
  }

  cards.forEach((card) => {
    card.addEventListener("click", () => {
      const targetId = card.dataset.target;
      const isOpen = card.classList.contains("active");
      resetAll();
      if (!isOpen) {
        card.classList.add("active");
        const panel = document.getElementById(targetId);
        if (panel) {
          panel.classList.remove("hidden");
          panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
    });
  });

  // 1. Enter Examination
  document.getElementById("form-enter")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const student_id = String(fd.get("student_id") || "").trim();
    const student_name = String(fd.get("student_name") || "").trim();
    const exam_code = String(fd.get("exam_code") || "").trim();
    const msg = document.getElementById("enter-msg");
    msg.textContent = "Verifying candidate & exam code...";

    if (sb) {
      const { data, error } = await sb.functions.invoke("exam-start", {
        body: { student_id, student_name, exam_code }
      });
      if (!error && data?.ok) {
        sessionStorage.setItem("ac_exam_session", JSON.stringify({ student: data.student, exam: data.exam, questions: data.questions || [] }));
        window.location.href = "test.html";
        return;
      }
      msg.textContent = data?.error || error?.message || "Invalid Student ID, Name, or Exam Code.";
      return;
    }

    const st = (state.students || []).find((s) => s.student_id.toLowerCase() === student_id.toLowerCase() && s.active !== false);
    if (!st || st.full_name.trim().toLowerCase() !== student_name.toLowerCase()) {
      msg.textContent = "Invalid Student ID or Name mismatch.";
      return;
    }
    const ex = (state.exams || []).find((x) => String(x.exam_code).toLowerCase() === exam_code.toLowerCase() && x.is_active);
    if (!ex) {
      msg.textContent = "Invalid or inactive Exam Code.";
      return;
    }
    sessionStorage.setItem("ac_exam_session", JSON.stringify({ student: st, exam: ex }));
    window.location.href = "test.html";
  });

  // 2. Registration
  document.getElementById("form-register")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const full_name = String(fd.get("full_name") || "").trim();
    const dob = fd.get("dob");
    const phone = String(fd.get("phone") || "").trim();
    const email = String(fd.get("email") || "").trim();
    const box = document.getElementById("register-msg");
    box.textContent = "Generating Student ID...";

    if (sb) {
      const { data, error } = await sb.functions.invoke("student-portal", {
        body: { action: "register", full_name, dob, phone, email }
      });
      if (!error && data?.student_id) {
        box.innerHTML = `<p style="color:var(--success);font-weight:700;">Registration Complete! Your Student ID is <code>${data.student_id}</code></p>`;
        return;
      }
      box.innerHTML = `<p style="color:var(--danger);">${data?.error || error?.message || "Registration failed."}</p>`;
      return;
    }

    const newId = "AC2026" + String((state.students || []).length + 1).padStart(3, "0");
    state.students.push({ student_id: newId, full_name, dob, phone, email, active: true });
    localStorage.setItem(storeKey, JSON.stringify(state));
    box.innerHTML = `<p style="color:var(--success);font-weight:700;">Registration Complete! Your Student ID is <code>${newId}</code></p>`;
  });

  // 3. Admit Card
  document.getElementById("form-admit")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const dob = fd.get("dob");
    const out = document.getElementById("admit-output");
    out.textContent = "Loading Admit Card...";
    let student = null;

    if (sb) {
      const { data } = await sb.functions.invoke("student-portal", {
        body: { action: "admit_card", student_id: sid, dob }
      });
      student = data?.student;
    } else {
      student = (state.students || []).find((s) => s.student_id.toLowerCase() === sid.toLowerCase() && s.dob === dob);
    }

    if (!student) {
      out.innerHTML = `<p style="color:var(--danger);">No matching candidate found for this Student ID & DOB.</p>`;
      return;
    }
    out.innerHTML = `
      <div style="border:2px solid var(--border);padding:22px;border-radius:16px;">
        <h3 style="margin-top:0;">Anowar Creation — Official Examination Admit Card</h3>
        <p><strong>Candidate Name:</strong> ${student.full_name}</p>
        <p><strong>Student ID:</strong> <code>${student.student_id}</code> &nbsp;|&nbsp; <strong>DOB:</strong> ${student.dob} &nbsp;|&nbsp; <strong>Phone:</strong> ${student.phone || "-"}</p>
        <button class="btn btn-primary no-print" type="button" onclick="window.print()">Print / Save Admit Card</button>
      </div>`;
  });

  // 4. Result History
  document.getElementById("form-result")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const dob = fd.get("dob");
    const out = document.getElementById("result-output");
    out.textContent = "Fetching Result History...";
    let list = [];

    if (sb) {
      const { data } = await sb.functions.invoke("student-portal", {
        body: { action: "results", student_id: sid, dob }
      });
      list = data?.attempts || [];
    } else {
      list = (state.attempts || []).filter((a) => String(a.student_id).toLowerCase() === sid.toLowerCase());
    }

    if (!list.length) {
      out.innerHTML = `<p>No exam results found for this Student ID & DOB.</p>`;
      return;
    }
    out.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Exam</th><th>Score</th><th>Status</th><th>Date</th></tr></thead><tbody>` +
      list.map((a) => `<tr><td>${a.subject || a.exam_title || "Exam"}</td><td><strong>${a.score ?? `${a.score_num ?? 0}/${a.total_num ?? 0}`}</strong></td><td>${a.passed === false ? "FAIL" : "PASS"}</td><td>${String(a.created_at || "").slice(0, 10)}</td></tr>`).join("") +
      `</tbody></table></div>`;
  });

  // 5. Certificate Validation
  document.getElementById("form-cert")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const certNo = String(fd.get("certificate_no") || "").trim();
    const out = document.getElementById("cert-output");
    out.textContent = "Verifying certificate...";
    let cert = null;

    if (sb) {
      const { data } = await sb.functions.invoke("verify-certificate", { body: { certificate_no: certNo } });
      cert = data?.certificate;
    } else {
      cert = (state.certificates || []).find((c) => c.certificate_no.toLowerCase() === certNo.toLowerCase());
    }

    if (!cert) {
      out.innerHTML = `<p style="color:var(--danger);font-weight:600;">Certificate Number not found or invalid.</p>`;
      return;
    }
    out.innerHTML = `
      <div class="cert-frame">
        <span class="badge">VERIFIED CERTIFICATE</span>
        <h2 style="margin:10px 0 4px;">Anowar Creation Digital Academy</h2>
        <p>This certifies that <strong>${cert.student_name}</strong> (ID: <code>${cert.student_id}</code>)</p>
        <p>successfully completed <strong>${cert.subject}</strong> with Grade <strong>${cert.grade || "Pass"}</strong>.</p>
        <p style="font-size:0.85rem;color:var(--muted);">Certificate No: <code>${cert.certificate_no}</code></p>
        <button class="btn btn-primary no-print" type="button" onclick="window.print()">Print Certificate</button>
      </div>`;
  });
});
