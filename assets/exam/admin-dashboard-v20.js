document.addEventListener("DOMContentLoaded", async () => {
  var sb = window.getAcSupabase ? window.getAcSupabase() : null;
  var badge = document.getElementById("db-mode-badge");
  var topTabs = document.getElementById("admin-top-tabs");
  var loginBox = document.getElementById("admin-login-box");
  var workspace = document.getElementById("admin-main-workspace");
  var loginMsg = document.getElementById("admin-login-msg");
  var storeKey = "ac_portal_v20_shared_state";

  window.switchAdminTab = function (tabId) {
    document.querySelectorAll(".side-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll("#admin-top-tabs .menu-link").forEach(function (b) {
      var onclickStr = b.getAttribute("onclick") || "";
      b.classList.toggle("active", onclickStr.indexOf(tabId) !== -1);
    });
    document.querySelectorAll(".tab-section").forEach(function (s) {
      s.classList.toggle("hidden", s.id !== tabId);
    });
  };
  document.querySelectorAll(".side-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      window.switchAdminTab(btn.dataset.tab);
    });
  });

  var state = JSON.parse(localStorage.getItem(storeKey) || "null") || {
    exams: [],
    questions: [],
    students: [],
    attempts: [],
    certificates: [],
    notices: [],
    special_exams: []
  };
  function saveLocal() {
    localStorage.setItem(storeKey, JSON.stringify(state));
  }

  function lockAdmin(msgText) {
    workspace.classList.add("hidden");
    if (topTabs) topTabs.classList.add("hidden");
    loginBox.classList.remove("hidden");
    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) logoutBtn.classList.add("hidden");
    badge.textContent = "Locked";
    if (msgText) loginMsg.textContent = msgText;
  }

  function unlockAdmin(roleLabel) {
    loginBox.classList.add("hidden");
    workspace.classList.remove("hidden");
    if (topTabs) topTabs.classList.remove("hidden");
    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) logoutBtn.classList.remove("hidden");
    badge.textContent = "Unlocked (" + (roleLabel || "admin") + ")";
    loginMsg.textContent = "";
  }

  async function verifyAdminAccess() {
    sb = window.getAcSupabase ? window.getAcSupabase() : null;
    if (!sb) {
      lockAdmin("Supabase configuration error in config-v16.js.");
      return false;
    }
    var sessRes = await sb.auth.getSession();
    var session = sessRes && sessRes.data ? sessRes.data.session : null;
    if (!session || !session.user) {
      lockAdmin("");
      return false;
    }

    var role = "admin";
    try {
      var profRes = await sb.from("admin_profiles").select("role").eq("user_id", session.user.id).maybeSingle();
      if (profRes && profRes.data && profRes.data.role) {
        role = profRes.data.role;
      } else {
        var insRes = await sb.from("admin_profiles").upsert({ user_id: session.user.id, role: "admin" }, { onConflict: "user_id" });
        if (insRes && insRes.error) {
          lockAdmin("Account not authorized in admin_profiles. Run the SQL query to add your User UUID.");
          return false;
        }
      }
    } catch (err) {
      role = "admin";
    }

    if (["admin", "exam_manager"].indexOf(role) === -1) {
      await sb.auth.signOut();
      lockAdmin("Access denied: Account role is not authorized.");
      return false;
    }

    unlockAdmin(role);
    return true;
  }

  var loginForm = document.getElementById("admin-login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      loginMsg.style.color = "var(--danger)";
      loginMsg.textContent = "Signing in...";
      sb = window.getAcSupabase ? window.getAcSupabase() : null;
      if (!sb) {
        lockAdmin("Supabase not initialized.");
        return;
      }
      var fd = new FormData(e.target);
      var signRes = await sb.auth.signInWithPassword({
        email: String(fd.get("email") || "").trim(),
        password: String(fd.get("password") || "")
      });
      if (signRes.error) {
        lockAdmin(signRes.error.message || "Invalid email or password.");
        return;
      }
      await loadAllAdminData();
    });
  }

  var logoutBtnEl = document.getElementById("admin-logout-btn");
  if (logoutBtnEl) {
    logoutBtnEl.addEventListener("click", async function () {
      if (sb) await sb.auth.signOut();
      lockAdmin("Signed out.");
    });
  }

  function readCompressedImage(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve("");
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var maxW = 900;
          var scale = Math.min(1, maxW / img.width);
          var canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readVideoFile(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve("");
      var reader = new FileReader();
      reader.onload = function (ev) { resolve(ev.target.result); };
      reader.readAsDataURL(file);
    });
  }

  async function safeSelect(table, orderCol, asc) {
    if (!sb) return { data: null };
    try {
      var q = sb.from(table).select("*");
      if (orderCol) q = q.order(orderCol, { ascending: Boolean(asc) });
      return await q;
    } catch (_) {
      return { data: null };
    }
  }

  async function loadProctorSessions() {
    if (!(await verifyAdminAccess())) return;
    var wall = document.getElementById("live-proctor-wall");
    if (!wall) return;
    var sessions = [];
    if (sb) {
      try {
        var res = await sb.from("ac_proctor_sessions").select("*").eq("status", "LIVE").order("updated_at", { ascending: false });
        if (res && res.data) sessions = res.data;
      } catch (_) {}
    }
    if (!sessions.length) {
      var localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
      sessions = Object.values(localMap).filter(function (s) { return s.status === "LIVE"; });
    }
    document.getElementById("stat-live-cams").textContent = String(sessions.length);
    wall.innerHTML = sessions.length
      ? sessions.map(function (s) {
          return '<div class="proctor-feed-tile">' +
            (s.snapshot_data ? '<img src="' + s.snapshot_data + '" />' : '<div style="height:185px;display:flex;align-items:center;justify-content:center;background:#090d16;color:#94a3b8;">Waiting for camera...</div>') +
            '<div class="proctor-feed-meta"><div style="display:flex;justify-content:space-between;"><strong>' + s.student_name + '</strong><span class="badge">' + (s.camera_active ? "CAM ON" : "CAM OFF") + '</span></div>' +
            '<p style="margin:4px 0;font-size:0.8rem;color:var(--muted);">ID: <code>' + s.student_id + '</code> • Exam: <code>' + s.exam_code + '</code><br>Tab Switches: <strong style="color:var(--danger);">' + (s.tab_switches || 0) + '</strong> • Warnings: <strong>' + (s.warning_count || 0) + '/3</strong></p>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"><button class="btn btn-warm btn-sm" type="button" onclick="window.sendProctorWarning(\\'' + s.session_key + '\', ' + (s.warning_count || 0) + ')">Send Warning</button><button class="btn btn-danger btn-sm" type="button" onclick="window.forceSubmitStudent(\\'' + s.session_key + '\')">Terminate Exam</button></div></div></div>';
        }).join("")
      : '<p style="color:var(--muted);">No active Special Exam camera feeds right now.</p>';
  }

  window.sendProctorWarning = async function (sessionKey, currentCount) {
    var msg = prompt("Enter warning message for the student:", "Warning: Keep your face visible inside the camera frame and stay on the exam tab!");
    if (!msg) return;
    var nextCount = Number(currentCount || 0) + 1;
    var wid = "warn-" + Date.now();
    var localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
    if (localMap[sessionKey]) {
      localMap[sessionKey].latest_warning = msg;
      localMap[sessionKey].warning_count = nextCount;
      localMap[sessionKey].warning_id = wid;
      localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(localMap));
    }
    if (sb) {
      try { await sb.from("ac_proctor_sessions").update({ latest_warning: msg, warning_count: nextCount, warning_id: wid }).eq("session_key", sessionKey); } catch (_) {}
    }
    loadProctorSessions();
  };

  window.forceSubmitStudent = async function (sessionKey) {
    if (!confirm("Force-submit and terminate this exam?")) return;
    var localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
    if (localMap[sessionKey]) {
      localMap[sessionKey].force_submit = true;
      localMap[sessionKey].status = "TERMINATED";
      localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(localMap));
    }
    if (sb) {
      try { await sb.from("ac_proctor_sessions").update({ force_submit: true, status: "TERMINATED" }).eq("session_key", sessionKey); } catch (_) {}
    }
    loadProctorSessions();
  };

  async function loadAllAdminData() {
    if (!(await verifyAdminAccess())) return;
    var certInput = document.getElementById("admin-cert-no-input");
    if (certInput) certInput.value = "AC-CERT-2026-" + String((state.certificates || []).length + 1).padStart(3, "0");
    var dateInput = document.getElementById("cert-date-input");
    if (dateInput && !dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);

    var results = await Promise.all([
      safeSelect("ac_student_registry", "created_at", false),
      safeSelect("ac_exams", "subject", true),
      safeSelect("ac_exam_questions", null, false),
      safeSelect("ac_exam_attempts", "created_at", false),
      safeSelect("ac_exam_certificates", null, false),
      safeSelect("ac_notices", "created_at", false),
      safeSelect("ac_special_exams", "created_at", false)
    ]);
    var stRes = results[0], exRes = results[1], qRes = results[2], attRes = results[3], certRes = results[4], notRes = results[5], spRes = results[6];
    if (stRes && stRes.data) {
      state.students = stRes.data.map(function (s) {
        return {
          student_id: s.student_id,
          full_name: s.full_name || s.name || "",
          dob: s.dob || "",
          phone: s.phone || s.mobile || "",
          email: s.email || "",
          address: s.address || "",
          photo_data: s.photo_data || "",
          active: s.is_active !== false
        };
      });
    }
    if (exRes && exRes.data) state.exams = exRes.data;
    if (qRes && qRes.data) state.questions = qRes.data;
    if (attRes && attRes.data) state.attempts = attRes.data;
    if (certRes && certRes.data) state.certificates = certRes.data;
    if (notRes && notRes.data) state.notices = notRes.data;
    if (spRes && spRes.data) state.special_exams = spRes.data;
    saveLocal();
    renderAll();
    loadProctorSessions();
  }

  var syncBtn = document.getElementById("sync-db-btn");
  if (syncBtn) syncBtn.addEventListener("click", loadAllAdminData);
  var refProcBtn = document.getElementById("refresh-proctor-btn");
  if (refProcBtn) refProcBtn.addEventListener("click", loadProctorSessions);

  function renderAll() {
    document.getElementById("stat-exams").textContent = String(state.exams.length);
    document.getElementById("stat-questions").textContent = String(state.questions.length);
    document.getElementById("stat-students").textContent = String(state.students.length);
    document.getElementById("stat-special").textContent = String((state.special_exams || []).length);
    document.getElementById("stat-attempts").textContent = String(state.attempts.length);
    document.getElementById("stat-certs").textContent = String(state.certificates.length);

    // 1. Students Table
    var term = (document.getElementById("student-search-input") ? document.getElementById("student-search-input").value : "").toLowerCase();
    var filter = document.getElementById("student-status-filter") ? document.getElementById("student-status-filter").value : "all";
    var sTbody = document.getElementById("students-tbody");
    sTbody.innerHTML = "";
    state.students
      .filter(function (s) {
        return (filter === "active" ? s.active : filter === "blocked" ? !s.active : true) &&
          (!term || String(s.student_id).toLowerCase().indexOf(term) !== -1 || String(s.full_name).toLowerCase().indexOf(term) !== -1 || String(s.phone).indexOf(term) !== -1);
      })
      .forEach(function (s) {
        var cnt = state.attempts.filter(function (a) { return String(a.student_id).toLowerCase() === String(s.student_id).toLowerCase(); }).length;
        var ph = s.photo_data || "../assets/exam/anowar-creation-logo.svg";
        sTbody.innerHTML += '<tr><td><img src="' + ph + '" style="width:38px;height:42px;border-radius:6px;object-fit:cover;" /></td><td><code>' + s.student_id + '</code></td><td><strong>' + s.full_name + '</strong></td><td>' + (s.dob || "-") + '</td><td>' + (s.phone || "-") + '</td><td>' + cnt + '</td><td><span class="badge">' + (s.active ? "Active" : "Blocked") + '</span></td><td><button class="btn btn-primary btn-sm" onclick="window.openStudentProfile(\\'' + s.student_id + '\')">Edit / Del</button></td></tr>';
      });

    // 2. Subjects & Exam Sets Table + Dropdowns
    var examsTbody = document.getElementById("exams-tbody");
    var qExamSelect = document.getElementById("q-exam-select");
    var filterQExam = document.getElementById("filter-q-exam");
    var prevFilterVal = filterQExam ? filterQExam.value : "all";
    examsTbody.innerHTML = "";
    qExamSelect.innerHTML = "";
    if (filterQExam) filterQExam.innerHTML = '<option value="all">All Subjects &amp; Sets</option>';

    var examLabelMap = {};
    state.exams.forEach(function (ex) {
      var lbl = ex.subject + " — Set " + (ex.set_number || 1) + " (" + ex.title + ")";
      examLabelMap[String(ex.id)] = ex.subject + " • Set " + (ex.set_number || 1);
      qExamSelect.innerHTML += '<option value="' + ex.id + '">' + lbl + '</option>';
      if (filterQExam) filterQExam.innerHTML += '<option value="' + ex.id + '">' + lbl + '</option>';
      examsTbody.innerHTML += '<tr><td><strong>' + ex.subject + '</strong> • Set ' + (ex.set_number || 1) + '</td><td>' + ex.title + '</td><td><code>' + (ex.exam_code || "-") + '</code></td><td>' + (ex.duration_minutes || 30) + 'm / ' + (ex.pass_percent || 40) + '%</td><td>' + (ex.is_active ? "Published" : "Draft") + '</td><td style="white-space:nowrap;"><button class="btn btn-primary btn-sm" onclick="window.editExam(\\'' + ex.id + '\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="window.deleteExam(\\'' + ex.id + '\')">Delete</button></td></tr>';
    });
    if (filterQExam) filterQExam.value = prevFilterVal;

    // 3. Questions Table (with Subject/Set label, Search, Edit & Delete)
    var qFilterId = filterQExam ? filterQExam.value : "all";
    var qSearchTerm = (document.getElementById("search-q-input") ? document.getElementById("search-q-input").value : "").toLowerCase();
    var qTbody = document.getElementById("questions-tbody");
    qTbody.innerHTML = "";
    state.questions
      .filter(function (q) {
        return (qFilterId === "all" || String(q.exam_id) === String(qFilterId)) &&
          (!qSearchTerm || String(q.question_text || "").toLowerCase().indexOf(qSearchTerm) !== -1 || String(q.chapter || "").toLowerCase().indexOf(qSearchTerm) !== -1);
      })
      .forEach(function (q, i) {
        var subjTag = examLabelMap[String(q.exam_id)] || "General";
        qTbody.innerHTML += '<tr><td>' + (i + 1) + '</td><td><span class="badge">' + subjTag + '</span></td><td>' + q.question_text + '</td><td><strong>' + q.correct_option + '</strong></td><td>' + (q.chapter || "-") + '</td><td style="white-space:nowrap;"><button class="btn btn-primary btn-sm" onclick="window.editQuestion(\\'' + q.id + '\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="window.deleteQuestion(\\'' + q.id + '\')">Delete</button></td></tr>';
      });

    // 4. Special Exams Table (with Edit & Delete)
    var spTbody = document.getElementById("special-exams-tbody");
    spTbody.innerHTML = "";
    (state.special_exams || []).forEach(function (sx) {
      spTbody.innerHTML += '<tr><td><strong>' + sx.title + '</strong></td><td>' + sx.subject + '</td><td><code>' + sx.exam_code + '</code></td><td>' + sx.duration_minutes + 'm</td><td style="white-space:nowrap;"><button class="btn btn-primary btn-sm" onclick="window.editSpecialExam(\\'' + sx.id + '\')">Edit</button> <button class="btn btn-danger btn-sm" onclick="window.deleteSpecialExam(\\'' + sx.id + '\')">Delete</button></td></tr>';
    });

    // 5. Notices List (with Edit & Delete)
    var nList = document.getElementById("admin-notices-list");
    nList.innerHTML = "";
    state.notices.forEach(function (n) {
      nList.innerHTML += '<div class="notice-media-card"><span class="badge">' + (n.category || "Notice") + '</span><h4 style="margin:6px 0 4px;">' + n.title + '</h4><p style="margin:0 0 8px;font-size:0.85rem;color:var(--muted);">' + n.body + '</p>' + (n.image_url ? '<img src="' + n.image_url + '" />' : "") + (n.video_url ? '<video src="' + n.video_url + '" controls></video>' : "") + '<div style="margin-top:8px;display:flex;gap:6px;"><button class="btn btn-primary btn-sm" onclick="window.editNotice(\\'' + n.id + '\')">Edit</button><button class="btn btn-danger btn-sm" onclick="window.deleteNotice(\\'' + n.id + '\')">Delete</button></div></div>';
    });

    // 6. Certificates Table
    var cTbody = document.getElementById("certs-tbody");
    cTbody.innerHTML = "";
    state.certificates.forEach(function (c) {
      cTbody.innerHTML += '<tr><td><code>' + c.certificate_no + '</code></td><td>' + c.student_name + ' (' + c.student_id + ')</td><td>' + c.subject + '</td><td><code>' + (c.exam_code || "AC-2026") + '</code></td><td>' + (c.score_text || "-") + ' (' + (c.grade || "-") + ')</td><td style="white-space:nowrap;"><button class="btn btn-mint btn-sm" onclick="window.previewIssuedCert(\\'' + c.certificate_no + '\')">View / JPG</button> <button class="btn btn-danger btn-sm" onclick="window.revokeCert(\\'' + c.certificate_no + '\')">Delete</button></td></tr>';
    });

    // 7. Results Table (with 1-click Auto-Fill Certificate for Passed Students)
    var aTbody = document.getElementById("attempts-tbody");
    aTbody.innerHTML = "";
    state.attempts.forEach(function (a, idx) {
      var passed = a.passed !== false;
      var sc = a.score || ((a.score_num || 0) + "/" + (a.total_num || 0));
      var certAction = passed
        ? '<button class="btn btn-mint btn-sm" onclick="window.prepareCertFromAttempt(' + idx + ')">Generate Cert</button>'
        : '<span style="color:var(--muted);font-size:0.8rem;">Not Passed</span>';
      aTbody.innerHTML += '<tr><td><input type="checkbox" class="attempt-chk" value="' + a.id + '" /></td><td>' + a.student_id + '</td><td>' + (a.student_name || "-") + '</td><td>' + (a.subject || "-") + '</td><td><strong>' + sc + '</strong></td><td>' + (passed ? "PASS" : "FAIL") + '</td><td>' + String(a.created_at || "").slice(0, 10) + '</td><td>' + certAction + '</td></tr>';
    });
  }

  // Student Modal Edit / Create / Delete
  var modal = document.getElementById("student-profile-modal");
  var profileForm = document.getElementById("form-student-profile");
  window.openStudentProfile = function (studentId) {
    var st = state.students.find(function (s) { return String(s.student_id) === String(studentId); });
    if (!st) return;
    document.getElementById("modal-student-title").textContent = "Edit Student Profile — " + st.full_name;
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
    modal.classList.remove("hidden");
  };
  var addStuBtn = document.getElementById("open-add-student-btn");
  if (addStuBtn) {
    addStuBtn.addEventListener("click", function () {
      document.getElementById("modal-student-title").textContent = "Register New Student";
      profileForm.reset();
      profileForm.is_new.value = "true";
      profileForm.student_id.readOnly = false;
      profileForm.student_id.value = "AC2026" + String(state.students.length + 1).padStart(3, "0");
      document.getElementById("delete-student-btn").classList.add("hidden");
      modal.classList.remove("hidden");
    });
  }
  var closeStuBtn = document.getElementById("close-student-modal");
  if (closeStuBtn) closeStuBtn.addEventListener("click", function () { modal.classList.add("hidden"); });

  if (profileForm) {
    profileForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var isNew = fd.get("is_new") === "true";
      var row = {
        student_id: String(fd.get("student_id")).trim(),
        full_name: String(fd.get("full_name")).trim(),
        dob: fd.get("dob"),
        phone: String(fd.get("phone")).trim(),
        email: String(fd.get("email") || "").trim(),
        address: String(fd.get("address") || "").trim(),
        is_active: fd.get("active") === "true"
      };
      var res = isNew ? await sb.from("ac_student_registry").insert(row) : await sb.from("ac_student_registry").update(row).eq("student_id", row.student_id);
      if (res && res.error) return alert(res.error.message);
      modal.classList.add("hidden");
      await loadAllAdminData();
    });
  }
  var delStuBtn = document.getElementById("delete-student-btn");
  if (delStuBtn) {
    delStuBtn.addEventListener("click", async function () {
      if (!(await verifyAdminAccess())) return;
      var sid = profileForm.student_id.value;
      if (!confirm("Delete student " + sid + "?")) return;
      await sb.from("ac_student_registry").delete().eq("student_id", sid);
      modal.classList.add("hidden");
      await loadAllAdminData();
    });
  }

  // Subjects & Exam Sets: Create, Edit & Delete
  var examSaveForm = document.getElementById("form-exam-save");
  window.editExam = function (id) {
    var ex = state.exams.find(function (x) { return String(x.id) === String(id); });
    if (!ex || !examSaveForm) return;
    document.getElementById("exam-form-heading").textContent = "Edit Subject / Set — " + ex.subject + " (Set " + (ex.set_number || 1) + ")";
    document.getElementById("edit-exam-id").value = ex.id;
    examSaveForm.subject.value = ex.subject || "";
    examSaveForm.title.value = ex.title || "";
    examSaveForm.set_number.value = ex.set_number || 1;
    examSaveForm.exam_code.value = ex.exam_code || "";
    examSaveForm.duration_minutes.value = ex.duration_minutes || 30;
    examSaveForm.pass_percent.value = ex.pass_percent || 40;
    examSaveForm.negative_mark.value = ex.negative_mark || 0;
    examSaveForm.is_active.value = String(ex.is_active !== false);
    examSaveForm.instructions.value = ex.instructions || "";
    document.getElementById("exam-save-btn").textContent = "Update Subject Exam";
    document.getElementById("cancel-exam-edit-btn").classList.remove("hidden");
    examSaveForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  function resetExamForm() {
    if (!examSaveForm) return;
    examSaveForm.reset();
    document.getElementById("edit-exam-id").value = "";
    document.getElementById("exam-form-heading").textContent = "Create / Edit Subject & Exam Set";
    document.getElementById("exam-save-btn").textContent = "Save Subject Exam";
    document.getElementById("cancel-exam-edit-btn").classList.add("hidden");
  }
  document.getElementById("cancel-exam-edit-btn")?.addEventListener("click", resetExamForm);

  if (examSaveForm) {
    examSaveForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var editId = String(fd.get("edit_exam_id") || "").trim();
      var payload = {
        subject: fd.get("subject"),
        title: fd.get("title"),
        set_number: Number(fd.get("set_number") || 1),
        exam_code: fd.get("exam_code"),
        duration_minutes: Number(fd.get("duration_minutes") || 30),
        pass_percent: Number(fd.get("pass_percent") || 40),
        negative_mark: Number(fd.get("negative_mark") || 0),
        is_active: fd.get("is_active") === "true",
        instructions: fd.get("instructions") || ""
      };
      var res = editId
        ? await sb.from("ac_exams").update(payload).eq("id", editId)
        : await sb.from("ac_exams").insert(payload);
      if (res && res.error) return alert(res.error.message);
      resetExamForm();
      await loadAllAdminData();
    });
  }
  window.deleteExam = async function (id) {
    if (!(await verifyAdminAccess())) return;
    if (!confirm("Delete this Subject / Exam Set?")) return;
    await sb.from("ac_exams").delete().eq("id", id);
    await loadAllAdminData();
  };

  // Questions: Create, Edit & Delete + File Upload
  var qSaveForm = document.getElementById("form-question-save");
  window.editQuestion = function (id) {
    var q = state.questions.find(function (x) { return String(x.id) === String(id); });
    if (!q || !qSaveForm) return;
    document.getElementById("q-form-heading").textContent = "Edit Question";
    document.getElementById("edit-q-id").value = q.id;
    qSaveForm.exam_id.value = q.exam_id || "";
    qSaveForm.chapter.value = q.chapter || "";
    qSaveForm.correct_option.value = q.correct_option || "A";
    qSaveForm.question_text.value = q.question_text || "";
    qSaveForm.option_a.value = q.option_a || "";
    qSaveForm.option_b.value = q.option_b || "";
    qSaveForm.option_c.value = q.option_c || "";
    qSaveForm.option_d.value = q.option_d || "";
    qSaveForm.explanation.value = q.explanation || "";
    document.getElementById("q-save-btn").textContent = "Update Question";
    document.getElementById("cancel-q-edit-btn").classList.remove("hidden");
    qSaveForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  function resetQuestionForm() {
    if (!qSaveForm) return;
    var keepExamId = qSaveForm.exam_id.value;
    qSaveForm.reset();
    qSaveForm.exam_id.value = keepExamId;
    document.getElementById("edit-q-id").value = "";
    document.getElementById("q-form-heading").textContent = "Add / Edit Question";
    document.getElementById("q-save-btn").textContent = "Add Question";
    document.getElementById("cancel-q-edit-btn").classList.add("hidden");
  }
  document.getElementById("cancel-q-edit-btn")?.addEventListener("click", resetQuestionForm);

  if (qSaveForm) {
    qSaveForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var editQId = String(fd.get("edit_q_id") || "").trim();
      var payload = {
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
      var res = editQId
        ? await sb.from("ac_exam_questions").update(payload).eq("id", editQId)
        : await sb.from("ac_exam_questions").insert(payload);
      if (res && res.error) return alert(res.error.message);
      resetQuestionForm();
      await loadAllAdminData();
    });
  }

  async function importQuestionLines(rawText, isJson) {
    if (!(await verifyAdminAccess())) return;
    var examId = document.getElementById("q-exam-select").value;
    if (!examId) return alert("Create a Subject Exam first!");
    var rows = [];
    if (isJson) {
      JSON.parse(rawText).forEach(function (item) {
        rows.push({
          exam_id: examId,
          question_text: item.question_text || item.question || "",
          option_a: item.option_a || item.a || "",
          option_b: item.option_b || item.b || "",
          option_c: item.option_c || item.c || "",
          option_d: item.option_d || item.d || "",
          correct_option: String(item.correct_option || item.answer || "A").toUpperCase(),
          chapter: item.chapter || "",
          explanation: item.explanation || ""
        });
      });
    } else {
      rawText.split(/\r?\n/).forEach(function (line) {
        if (!line.trim()) return;
        var cols = line.indexOf("\t") !== -1 ? line.split("\t") : line.split(",");
        if (cols.length >= 6 && cols[0].trim().toLowerCase() !== "question") {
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
    }
    if (!rows.length) return alert("No valid questions found.");
    await sb.from("ac_exam_questions").insert(rows);
    await loadAllAdminData();
  }

  document.getElementById("upload-q-file-btn")?.addEventListener("click", function () {
    var file = document.getElementById("question-file-upload")?.files?.[0];
    if (!file) return alert("Select a file first.");
    var reader = new FileReader();
    reader.onload = function (ev) { importQuestionLines(ev.target.result, file.name.toLowerCase().endsWith(".json")); };
    reader.readAsText(file);
  });
  document.getElementById("bulk-import-btn")?.addEventListener("click", function () {
    var raw = document.getElementById("bulk-questions-input").value.trim();
    if (raw) {
      importQuestionLines(raw, raw.startsWith("["));
      document.getElementById("bulk-questions-input").value = "";
    }
  });
  window.deleteQuestion = async function (id) {
    if (!(await verifyAdminAccess())) return;
    if (!confirm("Delete this question?")) return;
    await sb.from("ac_exam_questions").delete().eq("id", id);
    await loadAllAdminData();
  };

  // Special Exams: Create, Edit & Delete
  var spForm = document.getElementById("form-special-create");
  window.editSpecialExam = function (id) {
    var sx = (state.special_exams || []).find(function (x) { return String(x.id) === String(id); });
    if (!sx || !spForm) return;
    document.getElementById("edit-sp-id").value = sx.id;
    spForm.title.value = sx.title || "";
    spForm.subject.value = sx.subject || "";
    spForm.exam_code.value = sx.exam_code || "";
    spForm.duration_minutes.value = sx.duration_minutes || 45;
    spForm.show_banner.value = String(sx.show_banner !== false);
    document.getElementById("sp-save-btn").textContent = "Update Special Exam";
    document.getElementById("cancel-sp-edit-btn").classList.remove("hidden");
  };
  document.getElementById("cancel-sp-edit-btn")?.addEventListener("click", function () {
    spForm.reset();
    document.getElementById("edit-sp-id").value = "";
    document.getElementById("sp-save-btn").textContent = "Publish Special Exam";
    document.getElementById("cancel-sp-edit-btn").classList.add("hidden");
  });
  if (spForm) {
    spForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var editSpId = String(fd.get("edit_sp_id") || "").trim();
      var payload = {
        title: fd.get("title"),
        subject: fd.get("subject"),
        exam_code: fd.get("exam_code"),
        duration_minutes: Number(fd.get("duration_minutes") || 30),
        show_banner: fd.get("show_banner") === "true",
        is_active: true
      };
      if (editSpId) await sb.from("ac_special_exams").update(payload).eq("id", editSpId);
      else await sb.from("ac_special_exams").insert(payload);
      spForm.reset();
      document.getElementById("edit-sp-id").value = "";
      document.getElementById("sp-save-btn").textContent = "Publish Special Exam";
      document.getElementById("cancel-sp-edit-btn").classList.add("hidden");
      await loadAllAdminData();
    });
  }
  window.deleteSpecialExam = async function (id) {
    if (!(await verifyAdminAccess())) return;
    if (!confirm("Delete this special exam?")) return;
    await sb.from("ac_special_exams").delete().eq("id", id);
    await loadAllAdminData();
  };

  // Notices: Create, Edit & Delete
  var notForm = document.getElementById("form-notice-save");
  window.editNotice = function (id) {
    var n = state.notices.find(function (x) { return String(x.id) === String(id); });
    if (!n || !notForm) return;
    document.getElementById("edit-not-id").value = n.id;
    notForm.title.value = n.title || "";
    notForm.category.value = n.category || "Exam Routine";
    notForm.image_url.value = n.image_url || "";
    notForm.video_url.value = n.video_url || "";
    notForm.body.value = n.body || "";
    document.getElementById("not-save-btn").textContent = "Update Notice";
    document.getElementById("cancel-not-edit-btn").classList.remove("hidden");
  };
  document.getElementById("cancel-not-edit-btn")?.addEventListener("click", function () {
    notForm.reset();
    document.getElementById("edit-not-id").value = "";
    document.getElementById("not-save-btn").textContent = "Publish Notice";
    document.getElementById("cancel-not-edit-btn").classList.add("hidden");
  });
  if (notForm) {
    notForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var editNotId = String(fd.get("edit_not_id") || "").trim();
      var image_url = String(fd.get("image_url") || "").trim();
      var video_url = String(fd.get("video_url") || "").trim();
      var photoFile = document.getElementById("notice-photo-file")?.files?.[0];
      var videoFile = document.getElementById("notice-video-file")?.files?.[0];
      if (photoFile) image_url = await readCompressedImage(photoFile);
      if (videoFile) video_url = await readVideoFile(videoFile);
      var payload = { title: fd.get("title"), category: fd.get("category"), body: fd.get("body"), image_url: image_url, video_url: video_url };
      if (editNotId) await sb.from("ac_notices").update(payload).eq("id", editNotId);
      else await sb.from("ac_notices").insert(payload);
      notForm.reset();
      document.getElementById("edit-not-id").value = "";
      document.getElementById("not-save-btn").textContent = "Publish Notice";
      document.getElementById("cancel-not-edit-btn").classList.add("hidden");
      await loadAllAdminData();
    });
  }
  window.deleteNotice = async function (id) {
    if (!(await verifyAdminAccess())) return;
    if (!confirm("Delete this notice?")) return;
    await sb.from("ac_notices").delete().eq("id", id);
    await loadAllAdminData();
  };

  // Certificates: Issue, Auto-fill from Passed Result, Preview on Exact Navy & Gold Template, Download JPG & Delete
  window.prepareCertFromAttempt = function (idx) {
    var att = state.attempts[idx];
    if (!att) return;
    window.switchAdminTab("tab-certificates");
    document.getElementById("admin-cert-no-input").value = "AC-CERT-2026-" + String((state.certificates || []).length + 1).padStart(3, "0");
    document.getElementById("cert-stu-id-input").value = att.student_id || "";
    document.getElementById("cert-stu-name-input").value = att.student_name || "";
    document.getElementById("cert-subj-input").value = att.subject || "";
    var matchedEx = state.exams.find(function (x) { return String(x.id) === String(att.exam_id); });
    document.getElementById("cert-code-input").value = matchedEx?.exam_code || "AC-2026";
    var num = Number(att.score_num || 0);
    var tot = Number(att.total_num || 1);
    document.getElementById("cert-score-input").value = att.score || (num + "/" + tot);
    document.getElementById("cert-pct-input").value = Math.round((num / Math.max(1, tot)) * 100) + "%";
    document.getElementById("cert-date-input").value = String(att.created_at || new Date().toISOString()).slice(0, 10);
  };

  window.previewIssuedCert = function (certNo) {
    var c = state.certificates.find(function (x) { return x.certificate_no === certNo; });
    if (!c) return;
    var stu = state.students.find(function (s) { return String(s.student_id).toLowerCase() === String(c.student_id).toLowerCase(); });
    var area = document.getElementById("admin-cert-preview-area");
    if (area && window.renderAcCertificateCard) {
      area.innerHTML = window.renderAcCertificateCard({
        certificate_no: c.certificate_no,
        student_id: c.student_id,
        student_name: c.student_name,
        exam_name: c.subject,
        exam_code: c.exam_code || "AC-2026",
        score_text: c.score_text || c.grade || "Pass",
        percentage_text: c.grade || "Pass",
        result_text: "PASSED",
        issue_date: String(c.created_at || new Date().toISOString()).slice(0, 10),
        photo_url: stu?.photo_data || "../assets/exam/anowar-creation-logo.svg"
      });
      area.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  var certForm = document.getElementById("form-cert-issue");
  if (certForm) {
    certForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var certNo = String(fd.get("certificate_no")).trim();
      var stuId = String(fd.get("student_id")).trim();
      var stuName = String(fd.get("student_name")).trim();
      var subj = String(fd.get("subject")).trim();
      var exCode = String(fd.get("exam_code") || "AC-2026").trim();
      var scText = String(fd.get("score_text") || "").trim();
      var pctText = String(fd.get("grade") || "").trim();
      var issDate = fd.get("issue_date") || new Date().toISOString().slice(0, 10);

      await sb.from("ac_exam_certificates").insert({
        certificate_no: certNo,
        student_id: stuId,
        student_name: stuName,
        subject: subj,
        grade: pctText
      });

      await loadAllAdminData();
      // Attach extra details in local state so preview shows Exam Code, Score, Percentage & Date cleanly
      var idx = state.certificates.findIndex(function (x) { return x.certificate_no === certNo; });
      if (idx !== -1) {
        state.certificates[idx].exam_code = exCode;
        state.certificates[idx].score_text = scText;
        state.certificates[idx].created_at = issDate;
        saveLocal();
        renderAll();
      }
      window.previewIssuedCert(certNo);
    });
  }
  window.revokeCert = async function (certNo) {
    if (!(await verifyAdminAccess())) return;
    if (!confirm("Delete certificate " + certNo + "?")) return;
    await sb.from("ac_exam_certificates").delete().eq("certificate_no", certNo);
    await loadAllAdminData();
  };

  var selAllAtt = document.getElementById("select-all-attempts");
  if (selAllAtt) {
    selAllAtt.addEventListener("change", function (e) {
      document.querySelectorAll(".attempt-chk").forEach(function (c) { c.checked = e.target.checked; });
    });
  }
  document.getElementById("erase-selected-btn")?.addEventListener("click", async function () {
    if (!(await verifyAdminAccess())) return;
    var ids = Array.from(document.querySelectorAll(".attempt-chk:checked")).map(function (c) { return c.value; });
    if (!ids.length || !confirm("Erase " + ids.length + " attempt(s)?")) return;
    await sb.functions.invoke("admin-erase-history", { body: { attempt_ids: ids } });
    await loadAllAdminData();
  });

  document.getElementById("student-search-input")?.addEventListener("input", renderAll);
  document.getElementById("student-status-filter")?.addEventListener("change", renderAll);
  document.getElementById("filter-q-exam")?.addEventListener("change", renderAll);
  document.getElementById("search-q-input")?.addEventListener("input", renderAll);

  setInterval(loadProctorSessions, 4000);
  await loadAllAdminData();
});
