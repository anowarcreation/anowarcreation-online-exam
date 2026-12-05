document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.getAcSupabase ? window.getAcSupabase() : null;
  const storeKey = "ac_portal_v9_shared_state";
  const state = JSON.parse(localStorage.getItem(storeKey) || "{}");
  const session = JSON.parse(sessionStorage.getItem("ac_exam_session") || "null");

  const exam = session?.exam || (state.exams || [])[0] || { id: "demo", title: "Practice Test", subject: "General", set_number: 1, duration_minutes: 15, pass_percent: 40, negative_mark: 0 };
  const student = session?.student || { student_id: "GUEST", full_name: "Practice Candidate" };
  const isSpecialProctored = Boolean(exam.is_special || exam.proctor_camera);

  let questions = session?.questions?.length ? session.questions : (state.questions || []).filter((q) => String(q.exam_id) === String(exam.id));
  if (!questions.length) {
    questions = [
      { question_text: "Which organelle is the powerhouse of the cell?", option_a: "Ribosome", option_b: "Mitochondria", option_c: "Golgi Body", option_d: "Lysosome", correct_option: "B", explanation: "Mitochondria synthesize ATP." },
      { question_text: "Normal arterial blood pH range:", option_a: "6.80 - 7.00", option_b: "7.35 - 7.45", option_c: "7.80 - 8.00", option_d: "6.00 - 6.50", correct_option: "B", explanation: "Normal arterial pH is 7.35 - 7.45." }
    ];
  }

  document.getElementById("exam-title-label").textContent = `${exam.title}${exam.set_number ? ` (Set ${exam.set_number})` : ""}`;
  document.getElementById("cand-badge").textContent = `${student.full_name} (${student.student_id})`;

  let idx = 0, sec = (Number(exam.duration_minutes) || 15) * 60, switches = 0, adminWarnings = 0;
  const maxSwitches = state.special?.max_tab_switches || 3;
  const ans = {}, rev = new Set();
  let proctorInterval = null, camStream = null, lastWarningId = null;

  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("copy", (e) => e.preventDefault());
  document.getElementById("fullscreen-btn")?.addEventListener("click", () => document.documentElement.requestFullscreen?.().catch(() => {}));

  function playAlertBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (_) {}
  }

  function showAdminWarning(message, count) {
    adminWarnings = count;
    playAlertBeep();
    document.getElementById("warning-strike-count").textContent = String(adminWarnings);
    document.getElementById("admin-warning-message-text").textContent = message;
    document.getElementById("admin-live-warning-banner").classList.remove("hidden");
    if (adminWarnings >= 3) {
      setTimeout(() => finish(true, "Terminated after 3 Invigilator Warnings"), 1500);
    }
  }

  async function startLiveProctoring() {
    if (!isSpecialProctored) return;
    document.getElementById("proctor-sidebar-widget").classList.remove("hidden");
    const videoEl = document.getElementById("student-proctor-video");
    const statusEl = document.getElementById("proctor-cam-status");

    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: "user" }, audio: false });
      videoEl.srcObject = camStream;
    } catch (err) {
      statusEl.style.color = "var(--danger)";
      statusEl.textContent = "Camera Blocked! Enable camera immediately.";
      switches++;
    }

    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");

    async function pushProctorFrame() {
      let snapshot = "";
      if (videoEl && videoEl.readyState >= 2) {
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        snapshot = canvas.toDataURL("image/jpeg", 0.55);
      }
      const heartbeat = {
        session_key: `${student.student_id}::${exam.exam_code || exam.id}`,
        student_id: student.student_id,
        student_name: student.full_name,
        exam_code: exam.exam_code || String(exam.id),
        exam_title: exam.title,
        snapshot_data: snapshot,
        tab_switches: switches,
        camera_active: Boolean(camStream && camStream.active),
        status: "LIVE",
        updated_at: new Date().toISOString()
      };

      const liveMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
      const existingLocal = liveMap[heartbeat.session_key];
      if (existingLocal?.latest_warning && existingLocal.warning_id !== lastWarningId) {
        lastWarningId = existingLocal.warning_id;
        showAdminWarning(existingLocal.latest_warning, existingLocal.warning_count || 1);
      }
      if (existingLocal?.force_submit) return finish(true, "Force-Submitted by Admin Invigilator");
      liveMap[heartbeat.session_key] = { ...existingLocal, ...heartbeat };
      localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(liveMap));

      if (sb) {
        await sb.from("ac_proctor_sessions").upsert(heartbeat, { onConflict: "session_key" });
        const { data: srv } = await sb.from("ac_proctor_sessions").select("latest_warning, warning_count, warning_id, force_submit").eq("session_key", heartbeat.session_key).maybeSingle();
        if (srv?.latest_warning && srv.warning_id && srv.warning_id !== lastWarningId) {
          lastWarningId = srv.warning_id;
          showAdminWarning(srv.latest_warning, srv.warning_count || 1);
        }
        if (srv?.force_submit) finish(true, "Force-Submitted by Admin Invigilator");
      }
    }

    pushProctorFrame();
    proctorInterval = setInterval(pushProctorFrame, 4000);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      switches++;
      document.getElementById("tab-warning").textContent = `Tab switch warning (${switches}/${maxSwitches})`;
      if (switches >= maxSwitches) finish(true, "Auto-Submitted (Tab Switch Limit Exceeded)");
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
    [{ key: "A", text: q.option_a }, { key: "B", text: q.option_b }, { key: "C", text: q.option_c }, { key: "D", text: q.option_d }].forEach((o) => {
      const d = document.createElement("div");
      d.className = "option-item" + (ans[idx] === o.key ? " selected" : "");
      d.textContent = `${o.key}. ${o.text}`;
      d.onclick = () => { ans[idx] = o.key; renderQ(); };
      box.appendChild(d);
    });
    renderPalette();
  }

  async function finish(autoLimit = false, reasonText = "") {
    clearInterval(timer);
    if (proctorInterval) clearInterval(proctorInterval);
    if (camStream) camStream.getTracks().forEach((t) => t.stop());

    if (isSpecialProctored) {
      const sk = `${student.student_id}::${exam.exam_code || exam.id}`;
      const liveMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
      if (liveMap[sk]) { liveMap[sk].status = "SUBMITTED"; liveMap[sk].camera_active = false; localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(liveMap)); }
      if (sb) await sb.from("ac_proctor_sessions").update({ status: "SUBMITTED", camera_active: false }).eq("session_key", sk);
    }

    let correct = 0, wrong = 0;
    questions.forEach((q, i) => { if (!ans[i]) return; if (ans[i] === q.correct_option) correct++; else wrong++; });
    const neg = Number(exam.negative_mark || 0);
    const finalScore = Math.max(0, correct - wrong * neg);
    const pct = Math.round((finalScore / questions.length) * 100);
    const passed = pct >= (Number(exam.pass_percent) || 40);

    if (student.student_id !== "GUEST") {
      if (sb) await sb.functions.invoke("exam-submit", { body: { student_id: student.student_id, student_name: student.full_name, exam_id: exam.id, subject: `${exam.subject}${exam.set_number ? ` Set ${exam.set_number}` : ""}`, score_num: finalScore, total_num: questions.length, passed } });
      state.attempts = state.attempts || [];
      state.attempts.unshift({ id: "att-" + Date.now(), student_id: student.student_id, student_name: student.full_name, subject: `${exam.subject}${exam.set_number ? ` Set ${exam.set_number}` : ""}`, score_num: finalScore, total_num: questions.length, passed, created_at: new Date().toISOString().slice(0, 10) });
      localStorage.setItem(storeKey, JSON.stringify(state));
    }

    document.getElementById("exam-workspace").classList.add("hidden");
    const r = document.getElementById("result-screen");
    r.classList.remove("hidden");
    const reviewHtml = questions.map((q, i) => `<div style="padding:10px;border-bottom:1px solid var(--border);"><strong>Q${i + 1}: ${q.question_text}</strong><br><span>Your Answer: <strong>${ans[i] || "Skipped"}</strong> | Correct: <strong style="color:var(--emerald);">${q.correct_option}</strong></span>${q.explanation ? `<p style="margin:4px 0 0;font-size:0.86rem;color:var(--muted);">Explanation: ${q.explanation}</p>` : ""}</div>`).join("");
    r.innerHTML = `<h2>${reasonText || (autoLimit ? "Auto-Submitted" : "Examination Completed")}</h2><p><strong>Score:</strong> ${finalScore} / ${questions.length} (${pct}%) — <span style="color:${passed ? "var(--emerald)" : "var(--danger)"};font-weight:700;">${passed ? "PASSED" : "FAILED"}</span></p><div style="margin:16px 0;background:var(--surface-2);border-radius:12px;padding:10px;">${reviewHtml}</div><a class="btn btn-primary" href="portal.html">Back to Student Portal</a>`;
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

  startLiveProctoring();
  renderQ();
});