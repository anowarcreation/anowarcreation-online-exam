// Exam Runner v2.0: Timer, Palette, Review Flag, Tab-Switch Alert & Instant Review
const SAMPLE_QUESTIONS = [
  { id: 1, q: "Which organelle is known as the powerhouse of the cell?", options: ["Ribosome", "Mitochondria", "Golgi Body", "Lysosome"], ans: 1 },
  { id: 2, q: "What is the normal pH range of human arterial blood?", options: ["6.80 - 7.00", "7.35 - 7.45", "7.80 - 8.00", "6.00 - 6.50"], ans: 1 },
  { id: 3, q: "Which anticoagulant is commonly used in CBC (Complete Blood Count) vials?", options: ["Sodium Fluoride", "EDTA", "Heparin", "Sodium Citrate"], ans: 1 },
  { id: 4, q: "Gram-positive bacteria retain which primary stain during Gram staining?", options: ["Safranin", "Crystal Violet", "Malachite Green", "Methylene Blue"], ans: 1 },
  { id: 5, q: "Which enzyme amplifies DNA segments in Polymerase Chain Reaction (PCR)?", options: ["DNA Ligase", "Taq Polymerase", "RNA Helicase", "Reverse Transcriptase"], ans: 1 }
];

document.addEventListener("DOMContentLoaded", () => {
  const session = JSON.parse(sessionStorage.getItem("ac_exam_session") || "{}");
  if (session.studentName) {
    document.getElementById("candidate-label").textContent = `${session.studentName} (${session.studentId || ""})`;
  }

  let current = 0;
  let remainingSec = 15 * 60;
  let tabSwitches = 0;
  const answers = {};
  const reviews = new Set();

  const qText = document.getElementById("q-text");
  const qOptions = document.getElementById("q-options");
  const qCounter = document.getElementById("q-counter");
  const paletteGrid = document.getElementById("palette-grid");
  const timerEl = document.getElementById("exam-timer");

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      tabSwitches += 1;
      document.getElementById("tab-warning").textContent = `Tab switch warning (${tabSwitches})`;
    }
  });

  function renderPalette() {
    paletteGrid.innerHTML = "";
    SAMPLE_QUESTIONS.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-btn";
      if (answers[idx] !== undefined) btn.classList.add("answered");
      if (reviews.has(idx)) btn.classList.add("review");
      if (idx === current) btn.classList.add("current");
      btn.textContent = idx + 1;
      btn.onclick = () => { current = idx; renderQuestion(); };
      paletteGrid.appendChild(btn);
    });
    document.getElementById("stats-summary").textContent =
      `Answered: ${Object.keys(answers).length} / ${SAMPLE_QUESTIONS.length} • Review: ${reviews.size}`;
  }

  function renderQuestion() {
    const item = SAMPLE_QUESTIONS[current];
    qCounter.textContent = `Question ${current + 1} of ${SAMPLE_QUESTIONS.length}`;
    qText.textContent = item.q;
    qOptions.innerHTML = "";
    item.options.forEach((opt, i) => {
      const div = document.createElement("div");
      div.className = "option-item" + (answers[current] === i ? " selected" : "");
      div.textContent = `${String.fromCharCode(65 + i)}. ${opt}`;
      div.onclick = () => {
        answers[current] = i;
        renderQuestion();
      };
      qOptions.appendChild(div);
    });
    renderPalette();
  }

  function submitExam() {
    clearInterval(timerId);
    let correct = 0;
    SAMPLE_QUESTIONS.forEach((item, idx) => {
      if (answers[idx] === item.ans) correct += 1;
    });
    document.getElementById("exam-workspace").classList.add("hidden");
    const res = document.getElementById("result-screen");
    res.classList.remove("hidden");
    res.innerHTML = `
      <h2>Examination Submitted</h2>
      <p><strong>Score:</strong> ${correct} / ${SAMPLE_QUESTIONS.length} (${Math.round((correct / SAMPLE_QUESTIONS.length) * 100)}%)</p>
      <p><strong>Tab Switches Recorded:</strong> ${tabSwitches}</p>
      <a class="btn btn-primary" href="portal.html">Back to Student Portal</a>
    `;
  }

  document.getElementById("prev-btn").onclick = () => { if (current > 0) { current--; renderQuestion(); } };
  document.getElementById("next-btn").onclick = () => { if (current < SAMPLE_QUESTIONS.length - 1) { current++; renderQuestion(); } };
  document.getElementById("review-btn").onclick = () => {
    if (reviews.has(current)) reviews.delete(current); else reviews.add(current);
    renderPalette();
  };
  document.getElementById("clear-btn").onclick = () => { delete answers[current]; renderQuestion(); };
  document.getElementById("submit-exam-btn").onclick = submitExam;

  const timerId = setInterval(() => {
    remainingSec -= 1;
    const m = String(Math.floor(Math.max(0, remainingSec) / 60)).padStart(2, "0");
    const s = String(Math.max(0, remainingSec) % 60).padStart(2, "0");
    timerEl.textContent = `${m}:${s}`;
    if (remainingSec <= 120) timerEl.classList.add("urgent");
    if (remainingSec <= 0) submitExam();
  }, 1000);

  renderQuestion();
});
