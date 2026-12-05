document.addEventListener("DOMContentLoaded", () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const storeKey = "ac_portal_v16_shared_state";
  const state = JSON.parse(localStorage.getItem(storeKey) || "{}");
  const session = JSON.parse(sessionStorage.getItem("ac_exam_session") || "null");

  const exam = session?.exam || { id: "demo", title: "Online Examination", subject: "General", set_number: 1, duration_minutes: 15, pass_percent: 40 };
  const student = session?.student || { student_id: "GUEST", full_name: "Candidate" };
  let questions = (state.questions || []).filter((q) => String(q.exam_id) === String(exam.id));
  if (!questions.length) {
    questions = [
      { question_text: "Which organelle is known as the powerhouse of the cell?", option_a: "Ribosome", option_b: "Mitochondria", option_c: "Golgi Body", option_d: "Lysosome", correct_option: "B", explanation: "Mitochondria generate ATP." },
      { question_text: "Normal human blood pH is approximately:", option_a: "6.8", option_b: "7.4", option_c: "8.2", option_d: "5.5", correct_option: "B", explanation: "Normal arterial blood pH is around 7.35 - 7.45." }
    ];
  }

  document.getElementById("ex-title").textContent = `${exam.subject || exam.title} (Set ${exam.set_number || 1})`;
  document.getElementById("ex-student").textContent = `${student.full_name} (${student.student_id})`;

  let idx = 0, sec = (Number(exam.duration_minutes) || 15) * 60;
  const ans = {}, rev = new Set();

  function paintPalette() {
    const p = document.getElementById("ex-palette"); p.innerHTML = "";
    questions.forEach((_, i) => {
      const b = document.createElement("button"); b.type = "button";
      b.className = "p-btn" + (ans[i] ? " ans" : "") + (rev.has(i) ? " rev" : "");
      b.textContent = String(i + 1);
      b.onclick = () => { idx = i; renderQ(); };
      p.appendChild(b);
    });
  }

  function renderQ() {
    const q = questions[idx];
    document.getElementById("ex-q-num").textContent = `Question ${idx + 1} of ${questions.length}`;
    document.getElementById("ex-q-text").textContent = q.question_text;
    const box = document.getElementById("ex-opts"); box.innerHTML = "";
    [["A", q.option_a], ["B", q.option_b], ["C", q.option_c], ["D", q.option_d]].forEach(([k, txt]) => {
      const d = document.createElement("div"); d.className = "opt-row" + (ans[idx] === k ? " selected" : "");
      d.textContent = `${k}. ${txt}`;
      d.onclick = () => { ans[idx] = k; renderQ(); };
      box.appendChild(d);
    });
    paintPalette();
  }

  async function finishExam() {
    clearInterval(t);
    let right = 0;
    const sheet = questions.map((q, i) => {
      const chosen = ans[i] || "Skipped";
      if (chosen === q.correct_option) right++;
      return { question_text: q.question_text, correct_option: q.correct_option, selected_option: chosen, explanation: q.explanation || "" };
    });
    const pct = Math.round((right / questions.length) * 100);
    const passed = pct >= (Number(exam.pass_percent) || 40);
    const certNo = passed ? `AC-CERT-${student.student_id}-${Date.now().toString().slice(-4)}` : "";

    if (student.student_id !== "GUEST") {
      if (sb) {
        try { await sb.functions.invoke("exam-submit", { body: { student_id: student.student_id, student_name: student.full_name, exam_id: exam.id, subject: `${exam.subject} Set ${exam.set_number || 1}`, score_num: right, total_num: questions.length, passed } }); } catch (_) {}
      }
      state.attempts = state.attempts || [];
      state.attempts.unshift({ id: "att-" + Date.now(), student_id: student.student_id, student_name: student.full_name, exam_id: exam.id, subject: `${exam.subject || exam.title} Set ${exam.set_number || 1}`, score_num: right, total_num: questions.length, passed, certificate_no: certNo, answers: sheet, created_at: new Date().toISOString().slice(0, 10) });
      if (passed && certNo) {
        state.certificates = state.certificates || [];
        state.certificates.unshift({ certificate_no: certNo, student_id: student.student_id, student_name: student.full_name, subject: `${exam.subject || exam.title} Set ${exam.set_number || 1}`, grade: `${pct}%` });
      }
      localStorage.setItem(storeKey, JSON.stringify(state));
    }

    document.getElementById("ex-main").classList.add("hidden");
    const resBox = document.getElementById("ex-result"); resBox.classList.remove("hidden");
    resBox.innerHTML = `<h2 style="margin-top:0;">Exam Submitted</h2><p><strong>Marks:</strong> ${right} / ${questions.length} (${pct}%) • <strong>Status:</strong> ${passed ? "PASS" : "FAIL"}${certNo ? ` • <strong>Certificate No:</strong> <code>${certNo}</code>` : ""}</p><a class="btn btn-primary" href="student-profile.html">Back to Student Profile</a>`;
  }

  document.getElementById("ex-prev").onclick = () => { if (idx > 0) { idx--; renderQ(); } };
  document.getElementById("ex-next").onclick = () => { if (idx < questions.length - 1) { idx++; renderQ(); } };
  document.getElementById("ex-rev").onclick = () => { rev.has(idx) ? rev.delete(idx) : rev.add(idx); paintPalette(); };
  document.getElementById("ex-submit-btn").onclick = finishExam;

  const t = setInterval(() => {
    sec--;
    document.getElementById("ex-timer").textContent = `${String(Math.floor(Math.max(0, sec) / 60)).padStart(2, "0")}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`;
    if (sec <= 0) finishExam();
  }, 1000);

  renderQ();
});