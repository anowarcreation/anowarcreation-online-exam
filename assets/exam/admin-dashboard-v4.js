// Anowar Creation Admin Control Suite v4.0
document.addEventListener("DOMContentLoaded", () => {
  const cfg = window.AC_CONFIG || {};
  const hasSupabase = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR_SUPABASE");
  const sb = hasSupabase && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  // Sidebar Navigation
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

  const storeKey = "ac_portal_v4_shared_state";
  const state = JSON.parse(localStorage.getItem(storeKey) || "null") || {
    exams: [
      { id: "ex-1", subject: "Biology", set_number: 1, title: "Cell Biology & Genetics Set 1", exam_code: "BIO-SET1", duration_minutes: 20, pass_percent: 40, negative_mark: 0, is_active: true, instructions: "Read each question carefully before selecting an option." },
      { id: "ex-2", subject: "Biochemistry", set_number: 1, title: "Clinical Biochemistry Set 1", exam_code: "BIOCHEM-S1", duration_minutes: 25, pass_percent: 50, negative_mark: 0.25, is_active: true, instructions: "Negative marking of 0.25 applies per wrong answer." }
    ],
    questions: [
      { id: "q-1", exam_id: "ex-1", question_text: "Which organelle is known as the powerhouse of the cell?", option_a: "Ribosome", option_b: "Mitochondria", option_c: "Golgi Body", option_d: "Lysosome", correct_option: "B", chapter: "Cell Biology", explanation: "Mitochondria generate most of the cell's ATP via oxidative phosphorylation." },
      { id: "q-2", exam_id: "ex-1", question_text: "What is the normal pH range of human arterial blood?", option_a: "6.80 - 7.00", option_b: "7.35 - 7.45", option_c: "7.80 - 8.00", option_d: "6.00 - 6.50", correct_option: "B", chapter: "Physiology", explanation: "Arterial blood pH is tightly regulated between 7.35 and 7.45." },
      { id: "q-3", exam_id: "ex-1", question_text: "Which anticoagulant is used in routine CBC vials?", option_a: "Sodium Fluoride", option_b: "EDTA", option_c: "Heparin", option_d: "Sodium Citrate", correct_option: "B", chapter: "Hematology", explanation: "K2/K3 EDTA chelates calcium and preserves blood cell morphology." }
    ],
    students: [
      { student_id: "AC2026001", full_name: "Demo Student", dob: "2005-12-25", phone: "9800000000", active: true }
    ],
    attempts: [
      { id: "att-101", student_id: "AC2026001", student_name: "Demo Student", subject: "Biology Set 1", score_num: 18, total_num: 20, passed: true, created_at: "2026-12-05" }
    ],
    certificates: [
      { certificate_no: "AC-CERT-2026-001", student_id: "AC2026001", student_name: "Demo Student", subject: "Biology", grade: "A+ (90%)" }
    ],
    notices: [
      { id: "n-1", title: "Live Mock Exam Open", category: "Exam Schedule", pin_ticker: true, body: "Use Exam Code BIO-SET1 with Student ID AC2026001 (Demo Student) to test the upgraded portal!" }
    ],
    rules: { max_tab_switches: 3, shuffle_questions: true, show_explanations: true }
  };

  function persist() {
    localStorage.setItem(storeKey, JSON.stringify(state));
    renderAll();
  }

  function downloadCsv(filename, rows) {
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderAll() {
    document.getElementById("stat-exams").textContent = state.exams.length;
    document.getElementById("stat-questions").textContent = state.questions.length;
    document.getElementById("stat-students").textContent = state.students.length;
    document.getElementById("stat-attempts").textContent = state.attempts.length;
    document.getElementById("stat-certs").textContent = state.certificates.length;

    const passedCount = state.attempts.filter((a) => a.passed).length;
    const passRate = state.attempts.length ? Math.round((passedCount / state.attempts.length) * 100) : 0;
    document.getElementById("stat-passrate").textContent = passRate + "%";

    // 1. Exams Table
    const examsTbody = document.getElementById("exams-tbody");
    const qExamSelect = document.getElementById("q-exam-select");
    examsTbody.innerHTML = "";
    qExamSelect.innerHTML = "";
    state.exams.forEach((ex, i) => {
      qExamSelect.innerHTML += `<option value="${ex.id}">${ex.subject} — Set ${ex.set_number} (${ex.exam_code})</option>`;
      examsTbody.innerHTML += `
        <tr>
          <td><strong>${ex.subject}</strong><br><span style="font-size:0.8rem;color:var(--muted);">Set ${ex.set_number}</span></td>
          <td>${ex.title}</td>
          <td><code>${ex.exam_code}</code></td>
          <td>${ex.duration_minutes}m • Pass ${ex.pass_percent}%</td>
          <td>${ex.is_active ? "Live" : "Hidden"}</td>
          <td style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="btn btn-sm" onclick="window.editExam(${i})">Edit</button>
            <button class="btn btn-sm" onclick="window.cloneExam(${i})">Clone</button>
            <button class="btn btn-sm" onclick="window.toggleExam(${i})">Toggle</button>
            <button class="btn btn-danger btn-sm" onclick="window.deleteExam(${i})">Del</button>
          </td>
        </tr>`;
    });

    // 2. Questions Table
    const qTbody = document.getElementById("questions-tbody");
    qTbody.innerHTML = "";
    state.questions.forEach((q, i) => {
      qTbody.innerHTML += `
        <tr>
          <td>${i + 1}</td>
          <td>${q.question_text}</td>
          <td><strong>${q.correct_option}</strong></td>
          <td>${q.chapter || "-"}</td>
          <td style="display:flex;gap:5px;">
            <button class="btn btn-sm" onclick="window.editQuestion(${i})">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="window.deleteQuestion(${i})">Del</button>
          </td>
        </tr>`;
    });

    // 3. Students Table
    const term = (document.getElementById("student-search-input")?.value || "").toLowerCase();
    const sTbody = document.getElementById("students-tbody");
    sTbody.innerHTML = "";
    state.students
      .filter((s) => !term || s.student_id.toLowerCase().includes(term) || s.full_name.toLowerCase().includes(term) || s.phone.includes(term))
      .forEach((s, i) => {
        sTbody.innerHTML += `
          <tr>
            <td><code>${s.student_id}</code></td>
            <td>${s.full_name}</td>
            <td>${s.dob}</td>
            <td>${s.phone}</td>
            <td>${s.active ? "Active" : "Blocked"}</td>
            <td><button class="btn btn-sm" onclick="window.toggleStudent(${i})">${s.active ? "Block" : "Unblock"}</button></td>
          </tr>`;
      });

    // 4. Attempts + Analytics Bars
    const aTbody = document.getElementById("attempts-tbody");
    aTbody.innerHTML = "";
    state.attempts.forEach((a) => {
      aTbody.innerHTML += `
        <tr>
          <td><input type="checkbox" class="attempt-chk" value="${a.id}" /></td>
          <td>${a.student_id}</td>
          <td>${a.student_name}</td>
          <td>${a.subject}</td>
          <td><strong>${a.score_num} / ${a.total_num}</strong></td>
          <td>${a.passed ? "PASS" : "FAIL"}</td>
          <td>${a.created_at}</td>
        </tr>`;
    });
    document.getElementById("analytics-bars").innerHTML = `
      <strong>Overall Pass Rate (${passRate}%)</strong>
      <div class="bar-track"><div class="bar-fill" style="width:${passRate}%"></div></div>
    `;

    // 5. Certificates
    const cTbody = document.getElementById("certs-tbody");
    cTbody.innerHTML = "";
    state.certificates.forEach((c, i) => {
      cTbody.innerHTML += `
        <tr>
          <td><code>${c.certificate_no}</code></td>
          <td>${c.student_id}</td>
          <td>${c.student_name}</td>
          <td>${c.subject}</td>
          <td>${c.grade}</td>
          <td><button class="btn btn-danger btn-sm" onclick="window.revokeCert(${i})">Revoke</button></td>
        </tr>`;
    });

    // 6. Notices
    const nTbody = document.getElementById("notices-tbody");
    nTbody.innerHTML = "";
    state.notices.forEach((n, i) => {
      nTbody.innerHTML += `
        <tr>
          <td><strong>${n.title}</strong></td>
          <td>${n.category}</td>
          <td>${n.pin_ticker ? "Pinned" : "Standard"}</td>
          <td>${n.body}</td>
          <td><button class="btn btn-danger btn-sm" onclick="window.deleteNotice(${i})">Remove</button></td>
        </tr>`;
    });
  }

  // Exam Edit, Clone, Toggle, Delete
  window.editExam = (i) => {
    const ex = state.exams[i];
    const f = document.getElementById("form-exam-save");
    f.edit_index.value = i;
    f.title.value = ex.title;
    f.subject.value = ex.subject;
    f.set_number.value = ex.set_number;
    f.exam_code.value = ex.exam_code;
    f.duration_minutes.value = ex.duration_minutes;
    f.pass_percent.value = ex.pass_percent || 40;
    f.negative_mark.value = ex.negative_mark || 0;
    f.is_active.value = String(ex.is_active);
    f.instructions.value = ex.instructions || "";
    document.getElementById("exam-save-btn").textContent = "Update Exam Set";
  };

  window.cloneExam = (i) => {
    const src = state.exams[i];
    const nextSet = Number(src.set_number) + 1;
    state.exams.push({
      ...src,
      id: "ex-" + Date.now(),
      set_number: nextSet,
      title: `${src.subject} Set ${nextSet}`,
      exam_code: `${src.exam_code}-S${nextSet}`
    });
    persist();
  };

  window.toggleExam = (i) => { state.exams[i].is_active = !state.exams[i].is_active; persist(); };
  window.deleteExam = (i) => { state.exams.splice(i, 1); persist(); };

  window.editQuestion = (i) => {
    const q = state.questions[i];
    const f = document.getElementById("form-question-save");
    f.edit_index.value = i;
    f.exam_id.value = q.exam_id;
    f.chapter.value = q.chapter || "";
    f.correct_option.value = q.correct_option;
    f.question_text.value = q.question_text;
    f.option_a.value = q.option_a;
    f.option_b.value = q.option_b;
    f.option_c.value = q.option_c;
    f.option_d.value = q.option_d;
    f.explanation.value = q.explanation || "";
    document.getElementById("q-save-btn").textContent = "Update Question";
  };

  window.deleteQuestion = (i) => { state.questions.splice(i, 1); persist(); };
  window.toggleStudent = (i) => { state.students[i].active = !state.students[i].active; persist(); };
  window.revokeCert = (i) => { state.certificates.splice(i, 1); persist(); };
  window.deleteNotice = (i) => { state.notices.splice(i, 1); persist(); };

  // Save / Update Exam Form
  document.getElementById("form-exam-save")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const idx = Number(fd.get("edit_index"));
    const item = {
      id: idx >= 0 ? state.exams[idx].id : "ex-" + Date.now(),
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
    if (idx >= 0) state.exams[idx] = item; else state.exams.push(item);
    e.target.reset();
    e.target.edit_index.value = -1;
    document.getElementById("exam-save-btn").textContent = "Save Exam Set";
    persist();
  });

  // Save / Update Question Form
  document.getElementById("form-question-save")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const idx = Number(fd.get("edit_index"));
    const item = {
      id: idx >= 0 ? state.questions[idx].id : "q-" + Date.now(),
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
    if (idx >= 0) state.questions[idx] = item; else state.questions.push(item);
    e.target.reset();
    e.target.edit_index.value = -1;
    document.getElementById("q-save-btn").textContent = "Save Question";
    persist();
  });

  // Bulk Question Import
  document.getElementById("bulk-import-btn")?.addEventListener("click", () => {
    const raw = document.getElementById("bulk-questions-input").value.trim();
    const examId = document.getElementById("q-exam-select").value;
    if (!raw) return;
    let count = 0;
    raw.split(/\r?\n/).forEach((line) => {
      const cols = line.includes("\t") ? line.split("\t") : line.split(",");
      if (cols.length >= 6) {
        state.questions.push({
          id: "q-" + Date.now() + "-" + count,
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
        count++;
      }
    });
    document.getElementById("bulk-questions-input").value = "";
    alert(`Imported ${count} questions.`);
    persist();
  });

  // CSV Exports
  document.getElementById("export-students-csv")?.addEventListener("click", () => {
    const rows = [["Student ID", "Full Name", "DOB", "Phone", "Status"], ...state.students.map((s) => [s.student_id, s.full_name, s.dob, s.phone, s.active ? "Active" : "Blocked"])];
    downloadCsv("anowar-creation-students.csv", rows);
  });

  document.getElementById("export-results-csv")?.addEventListener("click", () => {
    const rows = [["Attempt ID", "Student ID", "Student Name", "Subject", "Score", "Total", "Result", "Date"], ...state.attempts.map((a) => [a.id, a.student_id, a.student_name, a.subject, a.score_num, a.total_num, a.passed ? "PASS" : "FAIL", a.created_at])];
    downloadCsv("anowar-creation-results.csv", rows);
  });

  document.getElementById("student-search-input")?.addEventListener("input", renderAll);
  document.getElementById("select-all-attempts")?.addEventListener("change", (e) => {
    document.querySelectorAll(".attempt-chk").forEach((c) => (c.checked = e.target.checked));
  });

  document.getElementById("erase-selected-btn")?.addEventListener("click", async () => {
    const ids = Array.from(document.querySelectorAll(".attempt-chk:checked")).map((c) => c.value);
    if (!ids.length) return alert("Select at least one attempt.");
    if (!confirm(`Erase ${ids.length} selected attempt(s)?`)) return;
    if (sb) await sb.functions.invoke("admin-erase-history", { body: { attempt_ids: ids } });
    state.attempts = state.attempts.filter((a) => !ids.includes(a.id));
    persist();
  });

  document.getElementById("form-cert-issue")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.certificates.push({
      certificate_no: fd.get("certificate_no"),
      student_id: fd.get("student_id"),
      student_name: fd.get("student_name"),
      subject: fd.get("subject"),
      grade: fd.get("grade")
    });
    e.target.reset();
    persist();
  });

  document.getElementById("form-notice-save")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.notices.unshift({
      id: "n-" + Date.now(),
      title: fd.get("title"),
      category: fd.get("category"),
      pin_ticker: fd.get("pin_ticker") === "true",
      body: fd.get("body")
    });
    e.target.reset();
    persist();
  });

  document.getElementById("form-special-save")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.rules = {
      max_tab_switches: Number(fd.get("max_tab_switches") || 3),
      shuffle_questions: fd.get("shuffle_questions") === "true",
      show_explanations: fd.get("show_explanations") === "true"
    };
    persist();
    alert("Security & exam rules updated.");
  });

  renderAll();
});
