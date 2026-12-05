document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const badge = document.getElementById("db-mode-badge"), loginBox = document.getElementById("admin-login-box"), workspace = document.getElementById("admin-main-workspace"), loginMsg = document.getElementById("admin-login-msg");
  const storeKey = "ac_portal_v17_shared_state";

  window.switchAdminTab = (tabId) => {
    document.querySelectorAll(".side-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
    document.querySelectorAll(".tab-section").forEach((s) => s.classList.toggle("hidden", s.id !== tabId));
  };
  document.querySelectorAll(".side-btn").forEach((btn) => btn.addEventListener("click", () => window.switchAdminTab(btn.dataset.tab)));

  let state = JSON.parse(localStorage.getItem(storeKey) || "null") || { exams: [], questions: [], students: [], attempts: [], certificates: [], notices: [], special_exams: [] };
  function saveLocal() { localStorage.setItem(storeKey, JSON.stringify(state)); }

  function lockAdmin(msgText = "") {
    workspace.classList.add("hidden");
    loginBox.classList.remove("hidden");
    document.getElementById("admin-logout-btn").classList.add("hidden");
    badge.textContent = "Locked • Password Required";
    if (msgText) loginMsg.textContent = msgText;
  }

  async function verifyAdminAccess() {
    if (!sb) {
      lockAdmin("Configure SUPABASE_URL and SUPABASE_ANON_KEY in assets/exam/config-v10.js first so password login can authenticate your Admin account.");
      return false;
    }
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.user) { lockAdmin(""); return false; }
    const { data: prof } = await sb.from("admin_profiles").select("role").eq("user_id", session.user.id).maybeSingle();
    if (!prof || !["admin", "exam_manager"].includes(prof.role)) {
      await sb.auth.signOut();
      lockAdmin("Access denied: Account is not authorized in admin_profiles.");
      return false;
    }
    loginBox.classList.add("hidden");
    workspace.classList.remove("hidden");
    document.getElementById("admin-logout-btn").classList.remove("hidden");
    badge.textContent = `Authenticated (${prof.role})`;
    return true;
  }

  document.getElementById("admin-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginMsg.textContent = "";
    if (!sb) { lockAdmin("Configure SUPABASE_URL and SUPABASE_ANON_KEY in assets/exam/config-v10.js first."); return; }
    const fd = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({ email: String(fd.get("email")).trim(), password: String(fd.get("password")) });
    if (error) { loginMsg.textContent = error.message; return; }
    await loadAllAdminData();
  });

  document.getElementById("admin-logout-btn")?.addEventListener("click", async () => { if (sb) await sb.auth.signOut(); lockAdmin("Signed out."); });

  function readCompressedImage(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 900, scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readVideoFile(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = (ev) => resolve(ev.target.result);
      reader.readAsDataURL(file);
    });
  }

  async function loadProctorSessions() {
    if (!(await verifyAdminAccess())) return;
    const wall = document.getElementById("live-proctor-wall");
    if (!wall) return;
    let sessions = [];
    if (sb) { const { data } = await sb.from("ac_proctor_sessions").select("*").eq("status", "LIVE").order("updated_at", { ascending: false }); if (data) sessions = data; }
    if (!sessions.length) { const localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}"); sessions = Object.values(localMap).filter((s) => s.status === "LIVE"); }
    document.getElementById("stat-live-cams").textContent = sessions.length;
    wall.innerHTML = sessions.length
      ? sessions.map((s) => `<div class="proctor-feed-tile">${s.snapshot_data ? `<img src="${s.snapshot_data}" />` : `<div style="height:185px;display:flex;align-items:center;justify-content:center;background:#090d16;color:#94a3b8;">Waiting for camera...</div>`}<div class="proctor-feed-meta"><div style="display:flex;justify-content:space-between;"><strong>${s.student_name}</strong><span class="badge">${s.camera_active ? "CAM ON" : "CAM OFF"}</span></div><p style="margin:4px 0;font-size:0.8rem;color:var(--muted);">ID: <code>${s.student_id}</code> • Exam: <code>${s.exam_code}</code><br>Tab Switches: <strong style="color:var(--danger);">${s.tab_switches || 0}</strong> • Warnings: <strong>${s.warning_count || 0}/3</strong></p><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"><button class="btn btn-warm btn-sm" type="button" onclick="window.sendProctorWarning('${s.session_key}', ${s.warning_count || 0})">Send Warning</button><button class="btn btn-danger btn-sm" type="button" onclick="window.forceSubmitStudent('${s.session_key}')">Terminate Exam</button></div></div></div>`).join("")
      : `<p style="color:var(--muted);">No active Special Exam camera feeds right now.</p>`;
  }

  window.sendProctorWarning = async (sessionKey, currentCount) => {
    const msg = prompt("Enter warning message for the student:", "Warning: Keep your face visible inside the camera frame and stay on the exam tab!");
    if (!msg) return;
    const nextCount = Number(currentCount || 0) + 1, wid = "warn-" + Date.now();
    const localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
    if (localMap[sessionKey]) { localMap[sessionKey].latest_warning = msg; localMap[sessionKey].warning_count = nextCount; localMap[sessionKey].warning_id = wid; localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(localMap)); }
    if (sb) await sb.from("ac_proctor_sessions").update({ latest_warning: msg, warning_count: nextCount, warning_id: wid }).eq("session_key", sessionKey);
    loadProctorSessions();
  };

  window.forceSubmitStudent = async (sessionKey) => {
    if (!confirm("Force-submit and terminate this exam?")) return;
    const localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
    if (localMap[sessionKey]) { localMap[sessionKey].force_submit = true; localMap[sessionKey].status = "TERMINATED"; localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(localMap)); }
    if (sb) await sb.from("ac_proctor_sessions").update({ force_submit: true, status: "TERMINATED" }).eq("session_key", sessionKey);
    loadProctorSessions();
  };

  async function loadAllAdminData() {
    if (!(await verifyAdminAccess())) return;
    document.getElementById("admin-cert-no-input").value = "AC-CERT-2026-" + String((state.certificates || []).length + 1).padStart(3, "0");
    const [stRes, exRes, qRes, attRes, certRes, notRes, spRes] = await Promise.all([
      sb.from("ac_student_registry").select("*").order("created_at", { ascending: false }),
      sb.from("ac_exams").select("*").order("subject", { ascending: true }),
      sb.from("ac_exam_questions").select("*"),
      sb.from("ac_exam_attempts").select("*").order("created_at", { ascending: false }),
      sb.from("ac_exam_certificates").select("*"),
      sb.from("ac_notices").select("*").order("created_at", { ascending: false }),
      sb.from("ac_special_exams").select("*").order("created_at", { ascending: false })
    ]);
    if (stRes.data) state.students = stRes.data.map((s) => ({ student_id: s.student_id, full_name: s.full_name || s.name || "", dob: s.dob || "", phone: s.phone || s.mobile || "", email: s.email || "", address: s.address || "", active: s.is_active !== false }));
    if (exRes.data) state.exams = exRes.data;
    if (qRes.data) state.questions = qRes.data;
    if (attRes.data) state.attempts = attRes.data;
    if (certRes.data) state.certificates = certRes.data;
    if (notRes.data) state.notices = notRes.data;
    if (spRes.data) state.special_exams = spRes.data;
    saveLocal(); renderAll(); loadProctorSessions();
  }

  document.getElementById("sync-db-btn")?.addEventListener("click", loadAllAdminData);
  document.getElementById("refresh-proctor-btn")?.addEventListener("click", loadProctorSessions);

  function renderAll() {
    document.getElementById("stat-exams").textContent = state.exams.length;
    document.getElementById("stat-questions").textContent = state.questions.length;
    document.getElementById("stat-students").textContent = state.students.length;
    document.getElementById("stat-special").textContent = (state.special_exams || []).length;
    document.getElementById("stat-attempts").textContent = state.attempts.length;
    document.getElementById("stat-certs").textContent = state.certificates.length;

    const term = (document.getElementById("student-search-input")?.value || "").toLowerCase(), filter = document.getElementById("student-status-filter")?.value || "all", sTbody = document.getElementById("students-tbody");
    sTbody.innerHTML = "";
    state.students.filter((s) => (filter === "active" ? s.active : filter === "blocked" ? !s.active : true) && (!term || String(s.student_id).toLowerCase().includes(term) || String(s.full_name).toLowerCase().includes(term) || String(s.phone).includes(term))).forEach((s) => {
      const cnt = state.attempts.filter((a) => String(a.student_id).toLowerCase() === String(s.student_id).toLowerCase()).length;
      sTbody.innerHTML += `<tr><td><code>${s.student_id}</code></td><td><strong>${s.full_name}</strong></td><td>${s.dob || "-"}</td><td>${s.phone || "-"}</td><td>${cnt}</td><td><span class="badge">${s.active ? "Active" : "Blocked"}</span></td><td><button class="btn btn-primary btn-sm" onclick="window.openStudentProfile('${s.student_id}')">Manage</button></td></tr>`;
    });

    const examsTbody = document.getElementById("exams-tbody"), qExamSelect = document.getElementById("q-exam-select");
    examsTbody.innerHTML = ""; qExamSelect.innerHTML = "";
    state.exams.forEach((ex) => {
      qExamSelect.innerHTML += `<option value="${ex.id}">${ex.subject} — Set ${ex.set_number || 1}</option>`;
      examsTbody.innerHTML += `<tr><td><strong>${ex.subject}</strong> • Set ${ex.set_number || 1}</td><td>${ex.title}</td><td><code>${ex.exam_code || "-"}</code></td><td>${ex.duration_minutes || 30}m / ${ex.pass_percent || 40}%</td><td>${ex.is_active ? "Live" : "Draft"}</td><td><button class="btn btn-danger btn-sm" onclick="window.deleteExam('${ex.id}')">Del</button></td></tr>`;
    });

    const qTbody = document.getElementById("questions-tbody"); qTbody.innerHTML = "";
    state.questions.forEach((q, i) => { qTbody.innerHTML += `<tr><td>${i + 1}</td><td>${q.question_text}</td><td><strong>${q.correct_option}</strong></td><td>${q.chapter || "-"}</td><td><button class="btn btn-danger btn-sm" onclick="window.deleteQuestion('${q.id}')">Del</button></td></tr>`; });

    const spTbody = document.getElementById("special-exams-tbody"); spTbody.innerHTML = "";
    (state.special_exams || []).forEach((sx) => { spTbody.innerHTML += `<tr><td><strong>${sx.title}</strong></td><td>${sx.subject}</td><td><code>${sx.exam_code}</code></td><td>${sx.duration_minutes}m</td><td><button class="btn btn-danger btn-sm" onclick="window.deleteSpecialExam('${sx.id}')">Del</button></td></tr>`; });

    const nList = document.getElementById("admin-notices-list"); nList.innerHTML = "";
    state.notices.forEach((n) => { nList.innerHTML += `<div class="notice-media-card"><span class="badge">${n.category || "Notice"}</span><h4 style="margin:6px 0 4px;">${n.title}</h4><p style="margin:0 0 8px;font-size:0.85rem;color:var(--muted);">${n.body}</p>${n.image_url ? `<img src="${n.image_url}" />` : ""}${n.video_url ? `<video src="${n.video_url}" controls></video>` : ""}<div style="margin-top:8px;"><button class="btn btn-danger btn-sm" onclick="window.deleteNotice('${n.id}')">Delete</button></div></div>`; });

    const cTbody = document.getElementById("certs-tbody"); cTbody.innerHTML = "";
    state.certificates.forEach((c) => { cTbody.innerHTML += `<tr><td><img src="${window.buildCertQrUrl(c.certificate_no)}" style="width:46px;height:46px;border-radius:6px;" /></td><td><code>${c.certificate_no}</code></td><td>${c.student_name} (${c.student_id})</td><td>${c.subject}</td><td>${c.grade || "-"}</td><td><button class="btn btn-danger btn-sm" onclick="window.revokeCert('${c.certificate_no}')">Revoke</button></td></tr>`; });

    const aTbody = document.getElementById("attempts-tbody"); aTbody.innerHTML = "";
    state.attempts.forEach((a) => { aTbody.innerHTML += `<tr><td><input type="checkbox" class="attempt-chk" value="${a.id}" /></td><td>${a.student_id}</td><td>${a.student_name || "-"}</td><td>${a.subject || "-"}</td><td><strong>${a.score ?? `${a.score_num ?? 0}/${a.total_num ?? 0}`}</strong></td><td>${a.passed === false ? "FAIL" : "PASS"}</td><td>${String(a.created_at || "").slice(0, 10)}</td></tr>`; });
  }

  const modal = document.getElementById("student-profile-modal"), profileForm = document.getElementById("form-student-profile");
  window.openStudentProfile = (studentId) => {
    const st = state.students.find((s) => String(s.student_id) === String(studentId));
    if (!st) return;
    document.getElementById("modal-student-title").textContent = `Manage Profile — ${st.full_name}`;
    profileForm.is_new.value = "false"; profileForm.student_id.value = st.student_id; profileForm.student_id.readOnly = true;
    profileForm.full_name.value = st.full_name; profileForm.dob.value = st.dob || ""; profileForm.phone.value = st.phone || "";
    profileForm.email.value = st.email || ""; profileForm.active.value = String(st.active); profileForm.address.value = st.address || "";
    document.getElementById("delete-student-btn").classList.remove("hidden"); modal.classList.remove("hidden");
  };
  document.getElementById("open-add-student-btn")?.addEventListener("click", () => {
    document.getElementById("modal-student-title").textContent = "Register New Student";
    profileForm.reset(); profileForm.is_new.value = "true"; profileForm.student_id.readOnly = false;
    profileForm.student_id.value = "AC2026" + String(state.students.length + 1).padStart(3, "0");
    document.getElementById("delete-student-btn").classList.add("hidden"); modal.classList.remove("hidden");
  });
  document.getElementById("close-student-modal")?.addEventListener("click", () => modal.classList.add("hidden"));
  profileForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!(await verifyAdminAccess())) return;
    const fd = new FormData(e.target), isNew = fd.get("is_new") === "true";
    const record = { student_id: String(fd.get("student_id")).trim(), full_name: String(fd.get("full_name")).trim(), dob: fd.get("dob"), phone: String(fd.get("phone")).trim(), email: String(fd.get("email") || "").trim(), address: String(fd.get("address") || "").trim(), active: fd.get("active") === "true" };
    const row = { student_id: record.student_id, full_name: record.full_name, dob: record.dob, phone: record.phone, email: record.email, address: record.address, is_active: record.active };
    const { error } = isNew ? await sb.from("ac_student_registry").insert(row) : await sb.from("ac_student_registry").update(row).eq("student_id", record.student_id);
    if (error) return alert(error.message);
    modal.classList.add("hidden"); await loadAllAdminData();
  });
  document.getElementById("delete-student-btn")?.addEventListener("click", async () => {
    if (!(await verifyAdminAccess())) return;
    const sid = profileForm.student_id.value;
    if (!confirm(`Delete ${sid}?`)) return;
    await sb.from("ac_student_registry").delete().eq("student_id", sid);
    modal.classList.add("hidden"); await loadAllAdminData();
  });

  document.getElementById("form-exam-save")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await verifyAdminAccess())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_exams").insert({ subject: fd.get("subject"), title: fd.get("title"), set_number: Number(fd.get("set_number") || 1), exam_code: fd.get("exam_code"), duration_minutes: Number(fd.get("duration_minutes") || 30), pass_percent: Number(fd.get("pass_percent") || 40), negative_mark: Number(fd.get("negative_mark") || 0), is_active: fd.get("is_active") === "true", instructions: fd.get("instructions") || "" });
    e.target.reset(); await loadAllAdminData();
  });
  window.deleteExam = async (id) => { if (!(await verifyAdminAccess())) return; await sb.from("ac_exams").delete().eq("id", id); await loadAllAdminData(); };

  document.getElementById("form-question-save")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await verifyAdminAccess())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_exam_questions").insert({ exam_id: fd.get("exam_id"), question_text: fd.get("question_text"), option_a: fd.get("option_a"), option_b: fd.get("option_b"), option_c: fd.get("option_c"), option_d: fd.get("option_d"), correct_option: fd.get("correct_option"), chapter: fd.get("chapter"), explanation: fd.get("explanation") });
    e.target.reset(); await loadAllAdminData();
  });

  async function importQuestionLines(rawText, isJson = false) {
    if (!(await verifyAdminAccess())) return;
    const examId = document.getElementById("q-exam-select").value;
    if (!examId) return alert("Create a Subject Exam first!");
    const rows = [];
    if (isJson) {
      JSON.parse(rawText).forEach((item) => rows.push({ exam_id: examId, question_text: item.question_text || item.question || "", option_a: item.option_a || item.a || "", option_b: item.option_b || item.b || "", option_c: item.option_c || item.c || "", option_d: item.option_d || item.d || "", correct_option: String(item.correct_option || item.answer || "A").toUpperCase(), chapter: item.chapter || "", explanation: item.explanation || "" }));
    } else {
      rawText.split(/
?
/).forEach((line) => {
        if (!line.trim()) return;
        const cols = line.includes("	") ? line.split("	") : line.split(",");
        if (cols.length >= 6 && cols[0].trim().toLowerCase() !== "question") rows.push({ exam_id: examId, question_text: cols[0].trim(), option_a: cols[1].trim(), option_b: cols[2].trim(), option_c: cols[3].trim(), option_d: cols[4].trim(), correct_option: cols[5].trim().toUpperCase(), chapter: (cols[6] || "").trim(), explanation: (cols[7] || "").trim() });
      });
    }
    if (!rows.length) return alert("No valid questions found.");
    await sb.from("ac_exam_questions").insert(rows);
    await loadAllAdminData();
  }
  document.getElementById("upload-q-file-btn")?.addEventListener("click", () => {
    const file = document.getElementById("question-file-upload")?.files?.[0];
    if (!file) return alert("Select a file first.");
    const reader = new FileReader();
    reader.onload = (ev) => importQuestionLines(ev.target.result, file.name.toLowerCase().endsWith(".json"));
    reader.readAsText(file);
  });
  document.getElementById("bulk-import-btn")?.addEventListener("click", () => { const raw = document.getElementById("bulk-questions-input").value.trim(); if (raw) { importQuestionLines(raw, raw.startsWith("[")); document.getElementById("bulk-questions-input").value = ""; } });
  window.deleteQuestion = async (id) => { if (!(await verifyAdminAccess())) return; await sb.from("ac_exam_questions").delete().eq("id", id); await loadAllAdminData(); };

  document.getElementById("form-special-create")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await verifyAdminAccess())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_special_exams").insert({ title: fd.get("title"), subject: fd.get("subject"), exam_code: fd.get("exam_code"), duration_minutes: Number(fd.get("duration_minutes") || 30), show_banner: fd.get("show_banner") === "true", is_active: true });
    e.target.reset(); await loadAllAdminData();
  });
  window.deleteSpecialExam = async (id) => { if (!(await verifyAdminAccess())) return; await sb.from("ac_special_exams").delete().eq("id", id); await loadAllAdminData(); };

  document.getElementById("form-notice-save")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await verifyAdminAccess())) return;
    const fd = new FormData(e.target);
    let image_url = String(fd.get("image_url") || "").trim(), video_url = String(fd.get("video_url") || "").trim();
    const photoFile = document.getElementById("notice-photo-file")?.files?.[0], videoFile = document.getElementById("notice-video-file")?.files?.[0];
    if (photoFile) image_url = await readCompressedImage(photoFile);
    if (videoFile) video_url = await readVideoFile(videoFile);
    await sb.from("ac_notices").insert({ title: fd.get("title"), category: fd.get("category"), body: fd.get("body"), image_url, video_url });
    e.target.reset(); await loadAllAdminData();
  });
  window.deleteNotice = async (id) => { if (!(await verifyAdminAccess())) return; await sb.from("ac_notices").delete().eq("id", id); await loadAllAdminData(); };

  document.getElementById("form-cert-issue")?.addEventListener("submit", async (e) => {
    e.preventDefault(); if (!(await verifyAdminAccess())) return;
    const fd = new FormData(e.target);
    await sb.from("ac_exam_certificates").insert({ certificate_no: fd.get("certificate_no"), student_id: fd.get("student_id"), student_name: fd.get("student_name"), subject: fd.get("subject"), grade: fd.get("grade") });
    e.target.reset(); await loadAllAdminData();
  });
  window.revokeCert = async (certNo) => { if (!(await verifyAdminAccess())) return; await sb.from("ac_exam_certificates").delete().eq("certificate_no", certNo); await loadAllAdminData(); };

  document.getElementById("select-all-attempts")?.addEventListener("change", (e) => document.querySelectorAll(".attempt-chk").forEach((c) => (c.checked = e.target.checked)));
  document.getElementById("erase-selected-btn")?.addEventListener("click", async () => {
    if (!(await verifyAdminAccess())) return;
    const ids = Array.from(document.querySelectorAll(".attempt-chk:checked")).map((c) => c.value);
    if (!ids.length || !confirm(`Erase ${ids.length} attempt(s)?`)) return;
    await sb.functions.invoke("admin-erase-history", { body: { attempt_ids: ids } });
    await loadAllAdminData();
  });

  document.getElementById("student-search-input")?.addEventListener("input", renderAll);
  document.getElementById("student-status-filter")?.addEventListener("change", renderAll);

  setInterval(loadProctorSessions, 4000);
  await loadAllAdminData();
});