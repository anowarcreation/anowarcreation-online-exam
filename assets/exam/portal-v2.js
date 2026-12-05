// Portal v2.0 Interaction Logic
document.addEventListener("DOMContentLoaded", () => {
  const cards = document.querySelectorAll(".portal-card");
  const panels = document.querySelectorAll(".panel-box");

  function resetAllPanels() {
    panels.forEach((panel) => {
      panel.classList.add("hidden");
      panel.querySelectorAll("form").forEach((f) => f.reset());
      panel.querySelectorAll("[id$='-msg'], [id$='-output']").forEach((el) => (el.innerHTML = ""));
    });
    cards.forEach((c) => c.classList.remove("active"));
  }

  cards.forEach((card) => {
    card.addEventListener("click", () => {
      const targetId = card.getAttribute("data-target");
      const alreadyActive = card.classList.contains("active");
      resetAllPanels();
      if (!alreadyActive) {
        card.classList.add("active");
        const target = document.getElementById(targetId);
        if (target) target.classList.remove("hidden");
      }
    });
  });

  // Enter Exam validation
  document.getElementById("form-enter")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const studentId = String(fd.get("student_id") || "").trim();
    const studentName = String(fd.get("student_name") || "").trim();
    const examCode = String(fd.get("exam_code") || "").trim();
    const msg = document.getElementById("enter-msg");

    if (!studentId || !studentName || !examCode) {
      msg.textContent = "All fields are required.";
      return;
    }
    sessionStorage.setItem("ac_exam_session", JSON.stringify({ studentId, studentName, examCode }));
    window.location.href = "test.html";
  });

  // Admit Card print-only helper
  document.getElementById("form-admit")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = fd.get("student_id");
    const dob = fd.get("dob");
    document.getElementById("admit-output").innerHTML = `
      <div style="border:1px solid var(--border);padding:18px;border-radius:12px;">
        <h3>Anowar Creation — Official Admit Card</h3>
        <p><strong>Student ID:</strong> ${sid} | <strong>DOB:</strong> ${dob}</p>
        <button class="btn btn-primary no-print" type="button" onclick="window.print()">Print / Save Admit Card</button>
      </div>`;
  });
});
