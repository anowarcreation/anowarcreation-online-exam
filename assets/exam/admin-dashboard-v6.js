// Anowar Creation Admin Control Center v6.0 (Live Supabase + Local Sync)
document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const badge = document.getElementById("db-mode-badge");
  const storeKey = "ac_portal_v6_shared_state";

  // Sidebar Tabs
  const sideBtns = document.querySelectorAll(".side-btn");
  const tabSections = document.querySelectorAll(".tab-section");
  sideBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      sideBtns.forEach((b) => b.classList.remove("active"));
      tabSections.forEach((s) => s.classList.add("hidden"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab)?.classList.remove("hidden");
    });
  });

  // Shared State (Hydrated from Supabase when connected)
  let state = JSON.parse(localStorage.getItem(storeKey) || "null") || {
    exams: [],
    questions: [],
    students: [],
    attempts: [],
    certificates: [],
    notices: [],
    special: { banner_title: "", banner_code: "", banner_active: false, max_tab_switches: 3, shuffle_questions: true }
  };

  function saveLocal() {
    localStorage.setItem(storeKey, JSON.stringify(state));
  }

  // Convert uploaded notice image to compressed DataURL (or upload to Supabase Storage if bucket exists)
  function readCompressedImage(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 900;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // Load ALL live records from Supabase
  async function loadFromSupabase() {
    if (!sb) {
      badge.textContent = "Local Mode (Set Supabase Keys in config-v6.js)";
      renderAll();
      return;
    }

    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      badge.textContent = "Supabase Sign-In Required";
      document.getElementById("admin-login-box").classList.remove("hidden");
      document.getElementById("admin-main-workspace").classList.add("hidden");
      return;
    }

    document.getElementById("admin-login-box").classList.add("hidden");
    document.getElementById("admin-main-workspace").classList.remove("hidden");
    document.getElementById("admin-logout-btn").classList.remove("hidden");
    badge.textContent = "Live Supabase Connected";

    const [stRes, exRes, qRes, attRes, certRes, notRes] = await Promise.all([
      sb.from("ac_student_registry").select("*").order("created_at", { ascending: false }),
      sb.from("ac_exams").select("*").order("subject", { ascending: true }),
      sb.from("ac_exam_questions").select("*"),
      sb.from("ac_exam_attempts").select("*").order("created_at", { ascending: false }),
      sb.from("ac_exam_certificates").select("*"),
      sb.from("ac_notices").select("*").order("created_at", { ascending: false })
    ]);

    if (stRes.data) {
      state.students = stRes.data.map((s) => ({
        student_id: s.student_id,
        full_name: s.full_name || s.name || "",
        dob: s.dob || "",
        phone: s.phone || s.mobile || "",
        email: s.email || "",
        address: s.address || "",
        active: s.is_active !== false
      }));
    }
    if (exRes.data) state.exams = exRes.data;
    if (qRes.data) state.questions = qRes.data;
    if (attRes.data) state.attempts = attRes.data;
    if (certRes.data) state.certificates = certRes.data;
    if (notRes.data) state.notices = notRes.data;

    saveLocal();
    renderAll();
  }

  // Admin Login / Logout
  document.getElementById("admin-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sb) return;
    const fd = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({
      email: fd.get("email"),
      password: fd.get("password")
    });
    if (error) {
      document.getElementById("admin-login-msg").textContent = error.message;
    } else {
      loadFromSupabase();
    }
  });

  document.getElementById("admin-logout-btn")?.addEventListener("click", async () => {
    if (sb) await sb.auth.signOut();
    location.reload();
  });

  document.getElementById("sync-db-btn")?.addEventListener("click", loadFromSupabase);

  function renderAll() {
    document.getElementById("stat-exams").textContent = state.exams.length;
    document.getElementById("stat-questions").textContent = state.questions.length;
    document.getElementById("stat-students").textContent = state.students.length;
    document.getElementById("stat-attempts").textContent = state.attempts.length;
    document.getElementById("stat-certs").textContent = state.certificates.length;
    document.getElementById("stat-notices").textContent = state.notices.length;

    // 1. Students Table
    const term = (document.getElementById("student-search-input")?.value || "").toLowerCase();
    const filter = document.getElementById("student-status-filter")?.value || "all";
    const sTbody = document.getElementById("students-tbody");
    sTbody.innerHTML = "";
    state.students
      .filter((s) => {
        if (filter === "active" && !s.active) return false;
        if (filter === "blocked" && s.active) return false;
        if (!term) return true;
        return (
          String(s.student_id).toLowerCase().includes(term) ||
          String(s.full_name).toLowerCase().includes(term) ||
          String(s.phone).includes(term) ||
          String(s.email || "").toLowerCase().includes(term)
        );
      })
      .forEach((s) => {
        const attCount = state.attempts.filter((a) => String(a.student_id).toLowerCase() === String(s.student_id).toLowerCase()).length;
        sTbody.innerHTML += `
          <tr>
            <td><code>${s.student_id}</code></td>
            <td><strong>${s.full_name}</strong></td>
            <td>${s.dob || "-"}</td>
            <td>${s.phone || "-"}${s.email ? `<br><span style="font-size:0.8rem;color:var(--muted);">${s.email}</span>` : ""}</td>
            <td>${attCount}</td>
            <td><span class="badge">${s.active ? "Active" : "Blocked"}</span></td>
            <td>
              <button class="btn btn-primary btn-sm" onclick="window.openStudentProfile('${s.student_id}')">Manage Profile</button>
            </td>
          </tr>`;
      });

    // 2. Exams Table
    const examsTbody = document.getElementById("exams-tbody");
    const qExamSelect = document.getElementById("q-exam-select");
    examsTbody.innerHTML = "";
    qExamSelect.innerHTML = "";
    state.exams.forEach((ex) => {
      qExamSelect.innerHTML += `<option value="${ex.id}">${ex.subject} — Set ${ex.set_number || 1} (${ex.exam_code || ""})</option>`;
      examsTbody.innerHTML += `
        <tr>
          <td><strong>${ex.subject}</strong><br><span style="font-size:0.8rem;color:var(--muted);">Set ${ex.set_number || 1}</span></td>
          <td>${ex.title}</td>
          <td><code>${ex.exam_code || "-"}</code></td>
          <td>${ex.duration_minutes || 30}m • Pass ${ex.pass_percent || 40}%</td>
          <td>${ex.is_active ? "Live" : "Hidden"}</td>
          <td style="display:flex;gap:5px;">
            <button class="btn btn-sm" onclick="window.editExam('${ex.id}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="window.deleteExam('${ex.id}')">Del</button>
          </td>
        </tr>`;
    });

    // 3. Questions Table
    const qTbody = document.getElementById("questions-tbody");
    qTbody.innerHTML = "";
    state.questions.forEach((q, i) => {
      qTbody.innerHTML += `
        <tr>
          <td>${i + 1}</td>
          <td>${q.question_text}</td>
          <td><strong>${q.correct_option}</strong></td>
          <td>${q.chapter || "-"}</td>
          <td><button class="btn btn-danger btn-sm" onclick="window.deleteQuestion('${q.id}')">Del</button></td>
        </tr>`;
    });

    // 4. Attempts Table
    const aTbody = document.getElementById("attempts-tbody");
    aTbody.innerHTML = "";
    state.attempts.forEach((a) => {
      const scoreText = a.score !== undefined ? a.score : `${a.score_num ?? 0} / ${a.total_num ?? 0}`;
      aTbody.innerHTML += `
        <tr>
          <td><input type="checkbox" class="attempt-chk" value="${a.id}" /></td>
          <td>${a.student_id}</td>
          <td>${a.student_name || "-"}</td>
          <td>${a.subject || a.exam_title || "-"}</td>
          <td><strong>${scoreText}</strong></td>
          <td>${a.passed === false ? "FAIL" : "PASS"}</td>
          <td>${String(a.created_at || "").slice(0, 10)}</td>
        </tr>`;
    });

    // 5. Certificates Table
    const cTbody = document.getElementById("certs-tbody");
    cTbody.innerHTML = "";
    state.certificates.forEach((c) => {
      cTbody.innerHTML += `
        <tr>
          <td><code>${c.certificate_no}</code></td>
          <td>${c.student_id}</td>
          <td>${c.student_name}</td>
          <td>${c.subject}</td>
          <td>${c.grade || "-"}</td>
          <td><button class="btn btn-danger btn-sm" onclick="window.revokeCert('${c.certificate_no}')">Revoke</button></td>
        </tr>`;
    });

    // 6. Notices Cards (WITH IMAGE PREVIEW)
    const nGrid = document.getElementById("admin-notices-grid");
    nGrid.innerHTML = "";
    state.notices.forEach((n) => {
      nGrid.innerHTML += `
        <div class="notice-card">
          ${n.image_url ? `<img src="${n.image_url}" alt="Notice attachment" />` : ""}
          <div class="notice-card-body">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span class="badge">${n.category || "General"}</span>
              ${n.pin_ticker ? `<span class="badge">Ticker Pinned</span>` : ""}
            </div>
            <h3 style="margin:8px 0 4px;">${n.title}</h3>
            <p style="margin:0 0 12px;font-size:0.88rem;color:var(--muted);">${n.body}</p>
            <button class="btn btn-danger btn-sm" type="button" onclick="window.deleteNotice('${n.id}')">Delete Notice</button>
          </div>
        </div>`;
    });
  }

  // Student Profile Modal Handlers
  const modal = document.getElementById("student-profile-modal");
  const profileForm = document.getElementById("form-student-profile");

  window.openStudentProfile = (studentId) => {
    const st = state.students.find((s) => String(s.student_id) === String(studentId));
    if (!st) return;
    document.getElementById("modal-student-title").textContent = `Manage Profile — ${st.full_name}`;
    profileForm.is_new.value = "false";
    profileForm.student_id.value = st.student_id;
    profileForm.student_id.readOnly = true;
    profileForm.full_name.value = st.full_name;
    profileForm.dob.value = st.dob || "";
    profileForm.phone.value = st.phone || "";
    profileForm.email.value = st.email || "";
    profileForm.active.value = String(st.active);
    profileForm.address.value = st.address || "";
    document.getElementById("delete-student-btn").classList.remove("hidden");

    const attempts = state.attempts.filter((a) => String(a.student_id).toLowerCase() === String(st.student_id).toLowerCase());
    const certs = state.certificates.filter((c) => String(c.student_id).toLowerCase() === String(st.student_id).toLowerCase());
    document.getElementById("modal-student-history").innerHTML = `
      <p><strong>Exam Attempts (${attempts.length}):</strong> ${attempts.map((a) => `${a.subject || "Exam"} (${a.score ?? `${a.score_num}/${a.total_num}`})`).join(", ") || "None"}</p>
      <p><strong>Certificates (${certs.length}):</strong> ${certs.map((c) => `${c.certificate_no} - ${c.subject}`).join(", ") || "None"}</p>
    `;
    modal.classList.remove("hidden");
  };

  document.getElementById("open-add-student-btn")?.addEventListener("click", () => {
    document.getElementById("modal-student-title").textContent = "Register New Student";
    profileForm.reset();
    profileForm.is_new.value = "true";
    profileForm.student_id.readOnly = false;
    profileForm.student_id.value = "AC2026" + String(state.students.length + 1).padStart(3, "0");
    document.getElementById("delete-student-btn").classList.add("hidden");
    document.getElementById("modal-student-history").innerHTML = "";
    modal.classList.remove("hidden");
  });

  document.getElementById("close-student-modal")?.addEventListener("click", () => modal.classList.add("hidden"));

  profileForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const isNew = fd.get("is_new") === "true";
    const record = {
      student_id: String(fd.get("student_id")).trim(),
      full_name: String(fd.get("full_name")).trim(),
      dob: fd.get("dob"),
      phone: String(fd.get("phone")).trim(),
      email: String(fd.get("email") || "").trim(),
      address: String(fd.get("address") || "").trim(),
      active: fd.get("active") === "true"
    };

    if (sb) {
      const dbRow = {
        student_id: record.student_id,
        full_name: record.full_name,
        dob: record.dob,
        phone: record.phone,
        email: record.email,
        address: record.address,
        is_active: record.active
      };
      const { error } = isNew
        ? await sb.from("ac_student_registry").insert(dbRow)
        : await sb.from("ac_student_registry").update(dbRow).eq("student_id", record.student_id);
      if (error) return alert("Supabase Error: " + error.message);
    }

    if (isNew) {
      state.students.unshift(record);
    } else {
      const idx = state.students.findIndex((s) => s.student_id === record.student_id);
      if (idx >= 0) state.students[idx] = record;
    }
    saveLocal();
    renderAll();
    modal.classList.add("hidden");
  });

  document.getElementById("delete-student-btn")?.addEventListener("click", async () => {
    const sid = profileForm.student_id.value;
    if (!confirm(`Delete student ${sid}?`)) return;
    if (sb) {
      const { error } = await sb.from("ac_student_registry").delete().eq("student_id", sid);
      if (error) return alert("Supabase Error: " + error.message);
    }
    state.students = state.students.filter((s) => s.student_id !== sid);
    saveLocal();
    renderAll();
    modal.classList.add("hidden");
  });

  // Publish Notice WITH Image (File or URL)
  document.getElementById("form-notice-save")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const fileInput = document.getElementById("notice-image-file");
    const file = fileInput?.files?.[0];
    let finalImageUrl = String(fd.get("image_url") || "").trim();

    if (file) {
      finalImageUrl = await readCompressedImage(file);
    }

    const notice = {
      id: "not-" + Date.now(),
      title: String(fd.get("title")).trim(),
      category: fd.get("category"),
      pin_ticker: fd.get("pin_ticker") === "true",
      image_url: finalImageUrl,
      body: String(fd.get("body")).trim(),
      created_at: new Date().toISOString()
    };

    if (sb) {
      const { error } = await sb.from("ac_notices").insert({
        title: notice.title,
        category: notice.category,
        pin_ticker: notice.pin_ticker,
        image_url: notice.image_url,
        body: notice.body
      });
      if (error) alert("Note: Saved locally. Run UNIFIED-EXAM-V5-MIGRATION.sql if ac_notices table is not yet created (" + error.message + ")");
    }

    state.notices.unshift(notice);
    saveLocal();
    e.target.reset();
    renderAll();
  });

  window.deleteNotice = async (id) => {
    if (sb) await sb.from("ac_notices").delete().eq("id", id);
    state.notices = state.notices.filter((n) => String(n.id) !== String(id));
    saveLocal();
    renderAll();
  };

  // Exam Save/Edit/Delete
  window.editExam = (id) => {
    const ex = state.exams.find((x) => String(x.id) === String(id));
    if (!ex) return;
    const f = document.getElementById("form-exam-save");
    f.edit_id.value = ex.id;
    f.title.value = ex.title;
    f.subject.value = ex.subject;
    f.set_number.value = ex.set_number || 1;
    f.exam_code.value = ex.exam_code || "";
    f.duration_minutes.value = ex.duration_minutes || 30;
    f.pass_percent.value = ex.pass_percent || 40;
    f.negative_mark.value = ex.negative_mark || 0;
    f.is_active.value = String(ex.is_active);
    f.instructions.value = ex.instructions || "";
  };

  window.deleteExam = async (id) => {
    if (!confirm("Delete this exam set?")) return;
    if (sb) await sb.from("ac_exams").delete().eq("id", id);
    state.exams = state.exams.filter((x) => String(x.id) !== String(id));
    saveLocal();
    renderAll();
  };

  document.getElementById("form-exam-save")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const editId = fd.get("edit_id");
    const payload = {
      title: fd.get("title"),
      subject: fd.get("subject"),
      set_number: Number(fd.get("set_number") || 1),
      exam_code: fd.get("exam_code"),
      duration_minutes: Number(fd.get("duration_minutes") || 30),
      pass_percent: Number(fd.get("pass_percent") || 40),
      negative_mark: Number(fd.get("negative_mark") || 0),
      is_active: fd.get("is_active") === "true",
      instructions: fd.get("instructions") || ""
    };
    if (sb) {
      if (editId) await sb.from("ac_exams").update(payload).eq("id", editId);
      else await sb.from("ac_exams").insert(payload);
      return loadFromSupabase();
    }
    if (editId) {
      const i = state.exams.findIndex((x) => String(x.id) === String(editId));
      if (i >= 0) state.exams[i] = { ...state.exams[i], ...payload };
    } else {
      state.exams.push({ id: "ex-" + Date.now(), ...payload });
    }
    saveLocal();
    e.target.reset();
    e.target.edit_id.value = "";
    renderAll();
  });

  // Question Save & Bulk Import
  document.getElementById("form-question-save")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      exam_id: fd.get("exam_id"),
      question_text: fd.get("question_text"),
      option_a: fd.get("option_a"),
      option_b: fd.get("option_b"),
      option_c: fd.get("option_c"),
      option_d: fd.get("option_d"),
      correct_option: fd.get("correct_option"),
      chapter: fd.get("chapter"),
      explanation: fd.get("explanation")
    };
    if (sb) {
      await sb.from("ac_exam_questions").insert(payload);
      return loadFromSupabase();
    }
    state.questions.push({ id: "q-" + Date.now(), ...payload });
    saveLocal();
    e.target.reset();
    renderAll();
  });

  window.deleteQuestion = async (id) => {
    if (sb) await sb.from("ac_exam_questions").delete().eq("id", id);
    state.questions = state.questions.filter((q) => String(q.id) !== String(id));
    saveLocal();
    renderAll();
  };

  document.getElementById("bulk-import-btn")?.addEventListener("click", async () => {
    const raw = document.getElementById("bulk-questions-input").value.trim();
    const examId = document.getElementById("q-exam-select").value;
    if (!raw) return;
    const rows = [];
    raw.split(/\r?\n/).forEach((line) => {
      const cols = line.includes("\t") ? line.split("\t") : line.split(",");
      if (cols.length >= 6) {
        rows.push({
          exam_id: examId,
          question_text: cols[0].trim(),
          option_a: cols[1].trim(),
          option_b: cols[2].trim(),
          option_c: cols[3].trim(),
          option_d: cols[4].trim(),
          correct_option: cols[5].trim().toUpperCase(),
          chapter: (cols[6] || "").trim(),
          explanation: (cols[7] || "").trim()
        });
      }
    });
    if (sb && rows.length) {
      await sb.from("ac_exam_questions").insert(rows);
      document.getElementById("bulk-questions-input").value = "";
      return loadFromSupabase();
    }
    rows.forEach((r, idx) => state.questions.push({ id: "q-" + Date.now() + "-" + idx, ...r }));
    document.getElementById("bulk-questions-input").value = "";
    saveLocal();
    renderAll();
  });

  // Erase Selected Attempts
  document.getElementById("select-all-attempts")?.addEventListener("change", (e) => {
    document.querySelectorAll(".attempt-chk").forEach((c) => (c.checked = e.target.checked));
  });

  document.getElementById("erase-selected-btn")?.addEventListener("click", async () => {
    const ids = Array.from(document.querySelectorAll(".attempt-chk:checked")).map((c) => c.value);
    if (!ids.length) return alert("Select at least one attempt.");
    if (!confirm(`Permanently erase ${ids.length} attempt(s)?`)) return;
    if (sb) {
      await sb.functions.invoke("admin-erase-history", { body: { attempt_ids: ids } });
      return loadFromSupabase();
    }
    state.attempts = state.attempts.filter((a) => !ids.includes(String(a.id)));
    saveLocal();
    renderAll();
  });

  // Certificates
  document.getElementById("form-cert-issue")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cert = {
      certificate_no: fd.get("certificate_no"),
      student_id: fd.get("student_id"),
      student_name: fd.get("student_name"),
      subject: fd.get("subject"),
      grade: fd.get("grade")
    };
    if (sb) {
      await sb.from("ac_exam_certificates").insert(cert);
      return loadFromSupabase();
    }
    state.certificates.push(cert);
    saveLocal();
    e.target.reset();
    renderAll();
  });

  window.revokeCert = async (certNo) => {
    if (sb) await sb.from("ac_exam_certificates").delete().eq("certificate_no", certNo);
    state.certificates = state.certificates.filter((c) => c.certificate_no !== certNo);
    saveLocal();
    renderAll();
  };

  // Special Exam Banner
  document.getElementById("form-special-save")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.special = {
      banner_title: fd.get("banner_title"),
      banner_code: fd.get("banner_code"),
      banner_active: fd.get("banner_active") === "true",
      max_tab_switches: Number(fd.get("max_tab_switches") || 3),
      shuffle_questions: fd.get("shuffle_questions") === "true"
    };
    saveLocal();
    alert("Special exam banner & security rules saved.");
  });

  document.getElementById("student-search-input")?.addEventListener("input", renderAll);
  document.getElementById("student-status-filter")?.addEventListener("change", renderAll);

  await loadFromSupabase();
});
