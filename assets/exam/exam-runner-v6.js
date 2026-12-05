document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const storeKey = "ac_portal_v6_shared_state";
  const state = JSON.parse(localStorage.getItem(storeKey) || "{}");
  const session = JSON.parse(sessionStorage.getItem("ac_exam_session") || "null");

  const exam = session?.exam || (state.exams || [])[0] || { id: "demo", title: "Practice Test", subject: "General", set_number: 1, duration_minutes: 15, pass_percent: 40, negative_mark: 0 };
  const student = session?.student || { student_id: "GUEST", full_name: "Practice Candidate" };

  let questions = session?.questions?.length
    ? session.questions
    : (state.questions || []).filter((q) => String(q.exam_id) === String(exam.id));

  if (!questions.length) {
    questions = [
      { question_text: "Which organelle is the powerhouse of the cell?", option_a: "Ribosome", option_b: "Mitochondria", option_c: "Golgi Body", option_d: "Lysosome", correct_option: "B", explanation: "Mitochondria synthesize ATP." },
      { question_text: "Normal arterial blood pH range:", option_a: "6.80 - 7.00", option_b: "7.35 - 7.45", option_c: "7.80 - 8.00", option_d: "6.00 - 6.50", correct_option: "B", explanation: "Normal arterial pH is 7.35 - 7.45." }
    ];
  }

  document.getElementById("exam-title-label").textContent = `${exam.title} (Set ${exam.set_number || 1})`;
  document.getElementById("cand-badge").textContent = `${student.full_name} (${student.student_id})`;

  let idx = 0, sec = (Number(exam.duration_minutes) || 15) * 60, switches = 0;
  const maxSwitches = state.special?.max_tab_switches || 3;
  const ans = {}, rev = new Set();

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      switches++;
      document.getElementById("tab-warning").textContent = `Tab switch warning (${switches}/${maxSwitches})`;
      if (switches >= maxSwitches) finish(true);
    }
  });

  function renderPalette() {
    const grid = document.getElementById("palette-grid");
    grid.innerHTML = "";
    questions.forEach((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "palette-btn" + (ans[i] ? " answered" : "") + (rev.has(i) ? " review" : "") + (i === idx ? " current" : "");
      b.textContent = i + 1;
      b.onclick = () => { idx = i; renderQ(); };
      grid.appendChild(b);
    });
    document.getElementById("stats-summary").textContent = `Answered: ${Object.keys(ans).length} / ${questions.length} • Review: ${rev.size}`;
  }

  function renderQ() {
    const q = questions[idx];
    document.getElementById("q-counter").textContent = `Question ${idx + 1} of ${questions.length}`;
    document.getElementById("q-text").textContent = q.question_text;
    const box = document.getElementById("q-options");
    box.innerHTML = "";
    [
      { key: "A", text: q.option_a },
      { key: "B", text: q.option_b },
      { key: "C", text: q.option_c },
      { key: "D", text: q.option_d }
    ].forEach((o) => {
      const d = document.createElement("div");
      d.className = "option-item" + (ans[idx] === o.key ? " selected" : "");
      d.textContent = `${o.key}. ${o.text}`;
      d.onclick = () => { ans[idx] = o.key; renderQ(); };
      box.appendChild(d);
    });
    renderPalette();
  }

  async function finish(autoLimit = false) {
    clearInterval(timer);
    let correct = 0, wrong = 0;
    questions.forEach((q, i) => {
      if (!ans[i]) return;
      if (ans[i] === q.correct_option) correct++; else wrong++;
    });
    const neg = Number(exam.negative_mark || 0);
    const finalScore = Math.max(0, correct - wrong * neg);
    const pct = Math.round((finalScore / questions.length) * 100);
    const passed = pct >= (Number(exam.pass_percent) || 40);

    if (student.student_id !== "GUEST") {
      if (sb) {
        await sb.functions.invoke("exam-submit", {
          body: { student_id: student.student_id, student_name: student.full_name, exam_id: exam.id, subject: `${exam.subject} Set ${exam.set_number || 1}`, score_num: finalScore, total_num: questions.length, passed }
        });
      }
      state.attempts = state.attempts || [];
      state.attempts.unshift({
        id: "att-" + Date.now(),
        student_id: student.student_id,
        student_name: student.full_name,
        subject: `${exam.subject} Set ${exam.set_number || 1}`,
        score_num: finalScore,
        total_num: questions.length,
        passed,
        created_at: new Date().toISOString().slice(0, 10)
      });
      localStorage.setItem(storeKey, JSON.stringify(state));
    }

    document.getElementById("exam-workspace").classList.add("hidden");
    const r = document.getElementById("result-screen");
    r.classList.remove("hidden");

    const reviewHtml = questions.map((q, i) => `
      <div style="padding:10px;border-bottom:1px solid var(--border);">
        <strong>Q${i + 1}: ${q.question_text}</strong><br>
        <span>Your Answer: <strong>${ans[i] || "Skipped"}</strong> | Correct: <strong style="color:var(--success);">${q.correct_option}</strong></span>
        ${q.explanation ? `<p style="margin:4px 0 0;font-size:0.86rem;color:var(--muted);">Explanation: ${q.explanation}</p>` : ""}
      </div>`).join("");

    r.innerHTML = `
      <h2>${autoLimit ? "Auto-Submitted" : "Examination Completed"}</h2>
      <p><strong>Score:</strong> ${finalScore} / ${questions.length} (${pct}%) — <span style="color:${passed ? "var(--success)" : "var(--danger)"};font-weight:700;">${passed ? "PASSED" : "FAILED"}</span></p>
      <div style="margin:16px 0;background:var(--surface-2);border-radius:12px;padding:10px;">${reviewHtml}</div>
      <a class="btn btn-primary" href="portal.html">Back to Student Portal</a>
    `;
  }

  document.getElementById("prev-btn").onclick = () => { if (idx > 0) { idx--; renderQ(); } };
  document.getElementById("next-btn").onclick = () => { if (idx < questions.length - 1) { idx++; renderQ(); } };
  document.getElementById("review-btn").onclick = () => { rev.has(idx) ? rev.delete(idx) : rev.add(idx); renderPalette(); };
  document.getElementById("clear-btn").onclick = () => { delete ans[idx]; renderQ(); };
  document.getElementById("submit-exam-btn").onclick = () => finish(false);

  const timer = setInterval(() => {
    sec--;
    const t = document.getElementById("exam-timer");
    t.textContent = `${String(Math.floor(Math.max(0, sec) / 60)).padStart(2, "0")}:${String(Math.max(0, sec) % 60).padStart(2, "0")}`;
    if (sec <= 120) t.classList.add("urgent");
    if (sec <= 0) finish(true);
  }, 1000);

  renderQ();
});
