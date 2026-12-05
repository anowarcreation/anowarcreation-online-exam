document.addEventListener("DOMContentLoaded", async () => {
  var sb = window.getAcSupabase ? window.getAcSupabase() : null;
  var badge = document.getElementById("db-mode-badge");
  var loginBox = document.getElementById("admin-login-box");
  var workspace = document.getElementById("admin-main-workspace");
  var loginMsg = document.getElementById("admin-login-msg");
  var storeKey = "ac_portal_v18_shared_state";

  window.switchAdminTab = function (tabId) {
    document.querySelectorAll(".side-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === tabId);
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
    loginBox.classList.remove("hidden");
    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) logoutBtn.classList.add("hidden");
    badge.textContent = "Locked • Password Required";
    if (msgText) loginMsg.textContent = msgText;
  }

  function unlockAdmin(roleLabel) {
    loginBox.classList.add("hidden");
    workspace.classList.remove("hidden");
    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) logoutBtn.classList.remove("hidden");
    badge.textContent = "Authenticated (" + (roleLabel || "admin") + ")";
    loginMsg.textContent = "";
  }

  async function verifyAdminAccess() {
    sb = window.getAcSupabase ? window.getAcSupabase() : null;
    if (!sb) {
      lockAdmin("Supabase client could not initialize. Check SUPABASE_URL and SUPABASE_ANON_KEY in config-v16.js.");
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
        // Attempt to register current signed-in user in admin_profiles if missing
        var insRes = await sb.from("admin_profiles").upsert({ user_id: session.user.id, role: "admin" }, { onConflict: "user_id" });
        if (insRes && insRes.error) {
          lockAdmin("Signed in, but account is not in admin_profiles. Run SQL to add user_id: " + session.user.id);
          return false;
        }
      }
    } catch (err) {
      // If admin_profiles query fails due to missing table, still allow signed-in user in local/session mode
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
        lockAdmin("Supabase not ready. Check config-v16.js.");
        return;
      }
      var fd = new FormData(e.target);
      var email = String(fd.get("email") || "").trim();
      var password = String(fd.get("password") || "");
      var signRes = await sb.auth.signInWithPassword({ email: email, password: password });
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
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;"><button class="btn btn-warm btn-sm" type="button" onclick="window.sendProctorWarning(\'' + s.session_key + '\', ' + (s.warning_count || 0) + ')">Send Warning</button><button class="btn btn-danger btn-sm" type="button" onclick="window.forceSubmitStudent(\'' + s.session_key + '\')">Terminate Exam</button></div></div></div>';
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
    if (certInput) {
      certInput.value = "AC-CERT-2026-" + String((state.certificates || []).length + 1).padStart(3, "0");
    }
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
        sTbody.innerHTML += '<tr><td><code>' + s.student_id + '</code></td><td><strong>' + s.full_name + '</strong></td><td>' + (s.dob || "-") + '</td><td>' + (s.phone || "-") + '</td><td>' + cnt + '</td><td><span class="badge">' + (s.active ? "Active" : "Blocked") + '</span></td><td><button class="btn btn-primary btn-sm" onclick="window.openStudentProfile(\'' + s.student_id + '\')">Manage</button></td></tr>';
      });

    var examsTbody = document.getElementById("exams-tbody");
    var qExamSelect = document.getElementById("q-exam-select");
    examsTbody.innerHTML = "";
    qExamSelect.innerHTML = "";
    state.exams.forEach(function (ex) {
      qExamSelect.innerHTML += '<option value="' + ex.id + '">' + ex.subject + ' — Set ' + (ex.set_number || 1) + '</option>';
      examsTbody.innerHTML += '<tr><td><strong>' + ex.subject + '</strong> • Set ' + (ex.set_number || 1) + '</td><td>' + ex.title + '</td><td><code>' + (ex.exam_code || "-") + '</code></td><td>' + (ex.duration_minutes || 30) + 'm / ' + (ex.pass_percent || 40) + '%</td><td>' + (ex.is_active ? "Live" : "Draft") + '</td><td><button class="btn btn-danger btn-sm" onclick="window.deleteExam(\'' + ex.id + '\')">Del</button></td></tr>';
    });

    var qTbody = document.getElementById("questions-tbody");
    qTbody.innerHTML = "";
    state.questions.forEach(function (q, i) {
      qTbody.innerHTML += '<tr><td>' + (i + 1) + '</td><td>' + q.question_text + '</td><td><strong>' + q.correct_option + '</strong></td><td>' + (q.chapter || "-") + '</td><td><button class="btn btn-danger btn-sm" onclick="window.deleteQuestion(\'' + q.id + '\')">Del</button></td></tr>';
    });

    var spTbody = document.getElementById("special-exams-tbody");
    spTbody.innerHTML = "";
    (state.special_exams || []).forEach(function (sx) {
      spTbody.innerHTML += '<tr><td><strong>' + sx.title + '</strong></td><td>' + sx.subject + '</td><td><code>' + sx.exam_code + '</code></td><td>' + sx.duration_minutes + 'm</td><td><button class="btn btn-danger btn-sm" onclick="window.deleteSpecialExam(\'' + sx.id + '\')">Del</button></td></tr>';
    });

    var nList = document.getElementById("admin-notices-list");
    nList.innerHTML = "";
    state.notices.forEach(function (n) {
      nList.innerHTML += '<div class="notice-media-card"><span class="badge">' + (n.category || "Notice") + '</span><h4 style="margin:6px 0 4px;">' + n.title + '</h4><p style="margin:0 0 8px;font-size:0.85rem;color:var(--muted);">' + n.body + '</p>' + (n.image_url ? '<img src="' + n.image_url + '" />' : "") + (n.video_url ? '<video src="' + n.video_url + '" controls></video>' : "") + '<div style="margin-top:8px;"><button class="btn btn-danger btn-sm" onclick="window.deleteNotice(\'' + n.id + '\')">Delete</button></div></div>';
    });

    var cTbody = document.getElementById("certs-tbody");
    cTbody.innerHTML = "";
    state.certificates.forEach(function (c) {
      cTbody.innerHTML += '<tr><td><img src="' + window.buildCertQrUrl(c.certificate_no) + '" style="width:46px;height:46px;border-radius:6px;" /></td><td><code>' + c.certificate_no + '</code></td><td>' + c.student_name + ' (' + c.student_id + ')</td><td>' + c.subject + '</td><td>' + (c.grade || "-") + '</td><td><button class="btn btn-danger btn-sm" onclick="window.revokeCert(\'' + c.certificate_no + '\')">Revoke</button></td></tr>';
    });

    var aTbody = document.getElementById("attempts-tbody");
    aTbody.innerHTML = "";
    state.attempts.forEach(function (a) {
      aTbody.innerHTML += '<tr><td><input type="checkbox" class="attempt-chk" value="' + a.id + '" /></td><td>' + a.student_id + '</td><td>' + (a.student_name || "-") + '</td><td>' + (a.subject || "-") + '</td><td><strong>' + (a.score || ((a.score_num || 0) + "/" + (a.total_num || 0))) + '</strong></td><td>' + (a.passed === false ? "FAIL" : "PASS") + '</td><td>' + String(a.created_at || "").slice(0, 10) + '</td></tr>';
    });
  }

  var modal = document.getElementById("student-profile-modal");
  var profileForm = document.getElementById("form-student-profile");
  window.openStudentProfile = function (studentId) {
    var st = state.students.find(function (s) { return String(s.student_id) === String(studentId); });
    if (!st) return;
    document.getElementById("modal-student-title").textContent = "Manage Profile — " + st.full_name;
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
      if (!confirm("Delete " + sid + "?")) return;
      await sb.from("ac_student_registry").delete().eq("student_id", sid);
      modal.classList.add("hidden");
      await loadAllAdminData();
    });
  }

  var examSaveForm = document.getElementById("form-exam-save");
  if (examSaveForm) {
    examSaveForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      await sb.from("ac_exams").insert({
        subject: fd.get("subject"),
        title: fd.get("title"),
        set_number: Number(fd.get("set_number") || 1),
        exam_code: fd.get("exam_code"),
        duration_minutes: Number(fd.get("duration_minutes") || 30),
        pass_percent: Number(fd.get("pass_percent") || 40),
        negative_mark: Number(fd.get("negative_mark") || 0),
        is_active: fd.get("is_active") === "true",
        instructions: fd.get("instructions") || ""
      });
      e.target.reset();
      await loadAllAdminData();
    });
  }
  window.deleteExam = async function (id) {
    if (!(await verifyAdminAccess())) return;
    await sb.from("ac_exams").delete().eq("id", id);
    await loadAllAdminData();
  };

  var qSaveForm = document.getElementById("form-question-save");
  if (qSaveForm) {
    qSaveForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      await sb.from("ac_exam_questions").insert({
        exam_id: fd.get("exam_id"),
        question_text: fd.get("question_text"),
        option_a: fd.get("option_a"),
        option_b: fd.get("option_b"),
        option_c: fd.get("option_c"),
        option_d: fd.get("option_d"),
        correct_option: fd.get("correct_option"),
        chapter: fd.get("chapter"),
        explanation: fd.get("explanation")
      });
      e.target.reset();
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

  var upQBtn = document.getElementById("upload-q-file-btn");
  if (upQBtn) {
    upQBtn.addEventListener("click", function () {
      var file = document.getElementById("question-file-upload") && document.getElementById("question-file-upload").files ? document.getElementById("question-file-upload").files[0] : null;
      if (!file) return alert("Select a file first.");
      var reader = new FileReader();
      reader.onload = function (ev) { importQuestionLines(ev.target.result, file.name.toLowerCase().endsWith(".json")); };
      reader.readAsText(file);
    });
  }
  var bulkBtn = document.getElementById("bulk-import-btn");
  if (bulkBtn) {
    bulkBtn.addEventListener("click", function () {
      var raw = document.getElementById("bulk-questions-input").value.trim();
      if (raw) {
        importQuestionLines(raw, raw.startsWith("["));
        document.getElementById("bulk-questions-input").value = "";
      }
    });
  }
  window.deleteQuestion = async function (id) {
    if (!(await verifyAdminAccess())) return;
    await sb.from("ac_exam_questions").delete().eq("id", id);
    await loadAllAdminData();
  };

  var spForm = document.getElementById("form-special-create");
  if (spForm) {
    spForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      await sb.from("ac_special_exams").insert({
        title: fd.get("title"),
        subject: fd.get("subject"),
        exam_code: fd.get("exam_code"),
        duration_minutes: Number(fd.get("duration_minutes") || 30),
        show_banner: fd.get("show_banner") === "true",
        is_active: true
      });
      e.target.reset();
      await loadAllAdminData();
    });
  }
  window.deleteSpecialExam = async function (id) {
    if (!(await verifyAdminAccess())) return;
    await sb.from("ac_special_exams").delete().eq("id", id);
    await loadAllAdminData();
  };

  var notForm = document.getElementById("form-notice-save");
  if (notForm) {
    notForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      var image_url = String(fd.get("image_url") || "").trim();
      var video_url = String(fd.get("video_url") || "").trim();
      var photoFile = document.getElementById("notice-photo-file") && document.getElementById("notice-photo-file").files ? document.getElementById("notice-photo-file").files[0] : null;
      var videoFile = document.getElementById("notice-video-file") && document.getElementById("notice-video-file").files ? document.getElementById("notice-video-file").files[0] : null;
      if (photoFile) image_url = await readCompressedImage(photoFile);
      if (videoFile) video_url = await readVideoFile(videoFile);
      await sb.from("ac_notices").insert({ title: fd.get("title"), category: fd.get("category"), body: fd.get("body"), image_url: image_url, video_url: video_url });
      e.target.reset();
      await loadAllAdminData();
    });
  }
  window.deleteNotice = async function (id) {
    if (!(await verifyAdminAccess())) return;
    await sb.from("ac_notices").delete().eq("id", id);
    await loadAllAdminData();
  };

  var certForm = document.getElementById("form-cert-issue");
  if (certForm) {
    certForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!(await verifyAdminAccess())) return;
      var fd = new FormData(e.target);
      await sb.from("ac_exam_certificates").insert({
        certificate_no: fd.get("certificate_no"),
        student_id: fd.get("student_id"),
        student_name: fd.get("student_name"),
        subject: fd.get("subject"),
        grade: fd.get("grade")
      });
      e.target.reset();
      await loadAllAdminData();
    });
  }
  window.revokeCert = async function (certNo) {
    if (!(await verifyAdminAccess())) return;
    await sb.from("ac_exam_certificates").delete().eq("certificate_no", certNo);
    await loadAllAdminData();
  };

  var selAllAtt = document.getElementById("select-all-attempts");
  if (selAllAtt) {
    selAllAtt.addEventListener("change", function (e) {
      document.querySelectorAll(".attempt-chk").forEach(function (c) { c.checked = e.target.checked; });
    });
  }
  var eraseBtn = document.getElementById("erase-selected-btn");
  if (eraseBtn) {
    eraseBtn.addEventListener("click", async function () {
      if (!(await verifyAdminAccess())) return;
      var ids = Array.from(document.querySelectorAll(".attempt-chk:checked")).map(function (c) { return c.value; });
      if (!ids.length || !confirm("Erase " + ids.length + " attempt(s)?")) return;
      await sb.functions.invoke("admin-erase-history", { body: { attempt_ids: ids } });
      await loadAllAdminData();
    });
  }

  var stuSearch = document.getElementById("student-search-input");
  if (stuSearch) stuSearch.addEventListener("input", renderAll);
  var stuFilter = document.getElementById("student-status-filter");
  if (stuFilter) stuFilter.addEventListener("change", renderAll);

  setInterval(loadProctorSessions, 4000);
  await loadAllAdminData();
});
