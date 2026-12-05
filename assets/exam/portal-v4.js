document.addEventListener("DOMContentLoaded", () => {
  const storeKey = "ac_portal_v4_shared_state";
  const getState = () => JSON.parse(localStorage.getItem(storeKey) || "null") || {
    exams: [{ id: "ex-1", subject: "Biology", set_number: 1, title: "Cell Biology & Genetics Set 1", exam_code: "BIO-SET1", duration_minutes: 20, pass_percent: 40, negative_mark: 0, is_active: true, instructions: "Read each question carefully." }],
    questions: [
      { id: "q-1", exam_id: "ex-1", question_text: "Which organelle is known as the powerhouse of the cell?", option_a: "Ribosome", option_b: "Mitochondria", option_c: "Golgi Body", option_d: "Lysosome", correct_option: "B", chapter: "Cell Biology", explanation: "Mitochondria generate ATP." },
      { id: "q-2", exam_id: "ex-1", question_text: "Normal pH range of human arterial blood:", option_a: "6.80 - 7.00", option_b: "7.35 - 7.45", option_c: "7.80 - 8.00", option_d: "6.00 - 6.50", correct_option: "B", chapter: "Physiology", explanation: "Arterial blood pH is 7.35 - 7.45." }
    ],
    students: [{ student_id: "AC2026001", full_name: "Demo Student", dob: "2005-12-25", phone: "9800000000", active: true }],
    attempts: [{ id: "att-101", student_id: "AC2026001", student_name: "Demo Student", subject: "Biology Set 1", score_num: 18, total_num: 20, passed: true, created_at: "2026-12-05" }],
    certificates: [{ certificate_no: "AC-CERT-2026-001", student_id: "AC2026001", student_name: "Demo Student", subject: "Biology", grade: "A+ (90%)" }],
    notices: [{ id: "n-1", title: "Live Mock Exam Open", category: "Exam Schedule", pin_ticker: true, body: "Use Exam Code BIO-SET1 with Student ID AC2026001 (Demo Student)." }]
  };

  // Load Ticker & Notice Board
  const st = getState();
  const pinned = (st.notices || []).find((n) => n.pin_ticker) || (st.notices || [])[0];
  if (pinned) document.getElementById("ticker-text").textContent = `${pinned.title}: ${pinned.body}`;

  document.getElementById("toggle-notice-board-btn")?.addEventListener("click", () => {
    const nb = document.getElementById("portal-notice-board");
    nb.classList.toggle("hidden");
    const list = document.getElementById("portal-notices-list");
    list.innerHTML = (getState().notices || []).map((n) => `
      <div style="padding:10px 0;border-bottom:1px solid var(--border);">
        <span class="badge">${n.category}</span> <strong>${n.title}</strong>
        <p style="margin:4px 0 0;color:var(--muted);">${n.body}</p>
      </div>`).join("");
  });

  // 5-Card Isolation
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
        document.getElementById(targetId)?.classList.remove("hidden");
      }
    });
  });

  // 1. Enter Exam Validation (Checks Student ID, Name & Exam Code)
  document.getElementById("form-enter")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const sname = String(fd.get("student_name") || "").trim();
    const code = String(fd.get("exam_code") || "").trim();
    const cur = getState();

    const student = cur.students.find((s) => s.student_id.toLowerCase() === sid.toLowerCase());
    if (!student || !student.active) {
      document.getElementById("enter-msg").textContent = "Unregistered or inactive Student ID.";
      return;
    }
    if (student.full_name.trim().toLowerCase() !== sname.toLowerCase()) {
      document.getElementById("enter-msg").textContent = "Registered name does not match this Student ID.";
      return;
    }
    const exam = cur.exams.find((ex) => ex.exam_code.toLowerCase() === code.toLowerCase() && ex.is_active);
    if (!exam) {
      document.getElementById("enter-msg").textContent = "Invalid or inactive Exam Code.";
      return;
    }

    sessionStorage.setItem("ac_exam_session", JSON.stringify({ student, exam }));
    window.location.href = "test.html";
  });

  // 2. Instant Registration
  document.getElementById("form-register")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cur = getState();
    const newId = "AC2026" + String(cur.students.length + 1).padStart(3, "0");
    cur.students.push({
      student_id: newId,
      full_name: String(fd.get("full_name") || "").trim(),
      dob: fd.get("dob"),
      phone: String(fd.get("phone") || "").trim(),
      active: true
    });
    localStorage.setItem(storeKey, JSON.stringify(cur));
    document.getElementById("register-msg").innerHTML = `
      <div style="padding:12px;border-radius:10px;background:rgba(21,128,61,0.12);color:var(--success);font-weight:600;">
        Registration Successful! Your Student ID is: <code>${newId}</code> (Save this ID for login).
      </div>`;
  });

  // 3. Admit Card
  document.getElementById("form-admit")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const dob = fd.get("dob");
    const student = getState().students.find((s) => s.student_id.toLowerCase() === sid.toLowerCase() && s.dob === dob);
    const out = document.getElementById("admit-output");
    if (!student) {
      out.innerHTML = `<p style="color:var(--danger);">No matching candidate found for this Student ID & DOB.</p>`;
      return;
    }
    out.innerHTML = `
      <div style="border:2px solid var(--border);padding:20px;border-radius:14px;">
        <h3 style="margin-top:0;">Anowar Creation — Official Examination Admit Card</h3>
        <p><strong>Candidate Name:</strong> ${student.full_name}</p>
        <p><strong>Student ID:</strong> ${student.student_id} &nbsp;|&nbsp; <strong>DOB:</strong> ${student.dob} &nbsp;|&nbsp; <strong>Phone:</strong> ${student.phone}</p>
        <button class="btn btn-primary no-print" type="button" onclick="window.print()">Print / Save Admit Card</button>
      </div>`;
  });

  // 4. Result History
  document.getElementById("form-result")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = String(fd.get("student_id") || "").trim();
    const dob = fd.get("dob");
    const cur = getState();
    const student = cur.students.find((s) => s.student_id.toLowerCase() === sid.toLowerCase() && s.dob === dob);
    const out = document.getElementById("result-output");
    if (!student) {
      out.innerHTML = `<p style="color:var(--danger);">Invalid Student ID or Date of Birth.</p>`;
      return;
    }
    const list = cur.attempts.filter((a) => a.student_id.toLowerCase() === sid.toLowerCase());
    if (!list.length) {
      out.innerHTML = `<p>No exam attempts found yet for ${student.full_name}.</p>`;
      return;
    }
    out.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Exam</th><th>Score</th><th>Status</th><th>Date</th></tr></thead><tbody>` +
      list.map((a) => `<tr><td>${a.subject}</td><td><strong>${a.score_num} / ${a.total_num}</strong></td><td>${a.passed ? "PASS" : "FAIL"}</td><td>${a.created_at}</td></tr>`).join("") +
      `</tbody></table></div>`;
  });

  // 5. Certificate Validation
  document.getElementById("form-cert")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const certNo = String(fd.get("certificate_no") || "").trim();
    const cert = getState().certificates.find((c) => c.certificate_no.toLowerCase() === certNo.toLowerCase());
    const out = document.getElementById("cert-output");
    if (!cert) {
      out.innerHTML = `<p style="color:var(--danger);font-weight:600;">Certificate Number not found or revoked.</p>`;
      return;
    }
    out.innerHTML = `
      <div class="cert-frame">
        <span class="badge">VERIFIED CERTIFICATE</span>
        <h2 style="margin:10px 0 4px;">Anowar Creation Digital Academy</h2>
        <p>This certifies that <strong>${cert.student_name}</strong> (ID: <code>${cert.student_id}</code>)</p>
        <p>has successfully completed <strong>${cert.subject}</strong> with Grade <strong>${cert.grade}</strong>.</p>
        <p style="font-size:0.85rem;color:var(--muted);">Certificate No: <code>${cert.certificate_no}</code></p>
        <button class="btn btn-primary no-print" type="button" onclick="window.print()">Print Certificate</button>
      </div>`;
  });
});
