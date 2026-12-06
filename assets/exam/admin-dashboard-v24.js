document.addEventListener("DOMContentLoaded", async function () {
  var sb = window.getAcSupabase ? window.getAcSupabase() : null;
  var badge = document.getElementById("db-mode-badge");
  var topTabs = document.getElementById("admin-top-tabs");
  var loginBox = document.getElementById("admin-login-box");
  var workspace = document.getElementById("admin-main-workspace");
  var loginMsg = document.getElementById("admin-login-msg");
  var storeKey = "ac_portal_v24_shared_state";
  var tickerKey = "ac_custom_running_ticker";
  var isUnlocked = false;

  window.switchAdminTab = function (tabId) {
    document.querySelectorAll(".side-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    document.querySelectorAll("#admin-top-tabs .menu-link").forEach(function (b) {
      var oc = b.getAttribute("onclick") || "";
      b.classList.toggle("active", oc.indexOf(tabId) !== -1);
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
    try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (_) {}
  }

  function lockAdmin(msgText) {
    isUnlocked = false;
    workspace.classList.add("hidden");
    if (topTabs) topTabs.classList.add("hidden");
    loginBox.classList.remove("hidden");
    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) logoutBtn.classList.add("hidden");
    badge.textContent = "Locked";
    if (msgText) loginMsg.textContent = msgText;
  }

  function unlockAdmin(roleLabel) {
    isUnlocked = true;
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
      lockAdmin("Supabase configuration missing.");
      return false;
    }
    var sessRes = await sb.auth.getSession();
    var session = sessRes && sessRes.data ? sessRes.data.session : null;
    if (!session || !session.user) {
      lockAdmin("");
      return false;
    }
    if (isUnlocked) return true;

    var role = "admin";
    try {
      var profRes = await sb.from("admin_profiles").select("role").eq("user_id", session.user.id).maybeSingle();
      if (profRes && profRes.data && profRes.data.role) {
        role = profRes.data.role;
      } else {
        var insRes = await sb.from("admin_profiles").upsert({ user_id: session.user.id, role: "admin" }, { onConflict: "user_id" });
        if (insRes && insRes.error) {
          lockAdmin("Account not authorized in admin_profiles. Run the SQL query for your User UUID.");
          return false;
        }
      }
    } catch (_) {
      role = "admin";
    }

    if (["admin", "exam_manager"].indexOf(role) === -1) {
      await sb.auth.signOut();
      lockAdmin("Access denied.");
      return false;
    }
    unlockAdmin(role);
    return true;
  }

  document.getElementById("admin-login-form")?.addEventListener("submit", async function (e) {
    e.preventDefault();
    loginMsg.style.color = "var(--primary)";
    loginMsg.textContent = "Signing in...";
    sb = window.getAcSupabase ? window.getAcSupabase() : null;
    if (!sb) { lockAdmin("Supabase not ready."); return; }
    var fd = new FormData(e.target);
    var signRes = await sb.auth.signInWithPassword({
      email: String(fd.get("email") || "").trim(),
      password: String(fd.get("password") || "")
    });
    if (signRes.error) {
      loginMsg.style.color = "var(--danger)";
      lockAdmin(signRes.error.message || "Invalid email or password.");
      return;
    }
    await loadAllAdminData();
  });

  document.getElementById("admin-logout-btn")?.addEventListener("click", async function () {
    if (sb) await sb.auth.signOut();
    lockAdmin("Signed out.");
  });

  function readCompressedImage(file, maxW) {
    maxW = maxW || 720;
    return new Promise(function (resolve) {
      if (!file) return resolve("");
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, maxW / img.width);
          var canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.onerror = function () { resolve(""); };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function readVideoFile(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve("");
      if (file.size > 12 * 1024 * 1024) {
        alert("Video size is large (" + (file.size / (1024 * 1024)).toFixed(1) + " MB). For fastest speed, videos under 10 MB or Video URLs are recommended.");
      }
      var reader = new FileReader();
      reader.onload = function (ev) { resolve(ev.target.result); };
      reader.onerror = function () { resolve(""); };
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
    if (!isUnlocked) return;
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
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">' +
            '<button class="btn btn-warm btn-sm" type="button" data-action="warn-proctor" data-key="' + s.session_key + '" data-count="' + (s.warning_count || 0) + '">Send Warning</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-action="term-proctor" data-key="' + s.session_key + '">Terminate</button>' +
            '</div></div></div>';
        }).join("")
      : '<p style="color:var(--muted);">No active Special Exam camera feeds right now.</p>';
  }

  document.getElementById("live-proctor-wall")?.addEventListener("click", async function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) return;
    var act = btn.dataset.action, key = btn.dataset.key;
    if (act === "warn-proctor") {
      var msg = prompt("Enter warning message for the student:", "Warning: Keep your face visible inside the camera frame and stay on the exam tab!");
      if (!msg) return;
      var nextCount = Number(btn.dataset.count || 0) + 1, wid = "warn-" + Date.now();
      var localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
      if (localMap[key]) { localMap[key].latest_warning = msg; localMap[key].warning_count = nextCount; localMap[key].warning_id = wid; localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(localMap)); }
      if (sb) await sb.from("ac_proctor_sessions").update({ latest_warning: msg, warning_count: nextCount, warning_id: wid }).eq("session_key", key);
      loadProctorSessions();
    } else if (act === "term-proctor") {
      if (!confirm("Force-submit and terminate this exam?")) return;
      var localMap = JSON.parse(localStorage.getItem("ac_live_proctor_sessions") || "{}");
      if (localMap[key]) { localMap[key].force_submit = true; localMap[key].status = "TERMINATED"; localStorage.setItem("ac_live_proctor_sessions", JSON.stringify(localMap)); }
      if (sb) await sb.from("ac_proctor_sessions").update({ force_submit: true, status: "TERMINATED" }).eq("session_key", key);
      loadProctorSessions();
    }
  });

  async function loadAllAdminData() {
    if (!(await verifyAdminAccess())) return;

    // Render cached data IMMEDIATELY for zero lag
    var tickerInput = document.getElementById("custom-ticker-input");
    if (tickerInput) tickerInput.value = localStorage.getItem(tickerKey) || "";
    var certInput = document.getElementById("admin-cert-no-input");
    if (certInput) certInput.value = "AC-CERT-2026-" + String((state.certificates || []).length + 1).padStart(3, "0");
    var dateInput = document.getElementById("cert-date-input");
    if (dateInput && !dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
    renderAll();

    // Fetch live DB updates in parallel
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

  document.getElementById("sync-db-btn")?.addEventListener("click", loadAllAdminData);
  document.getElementById("refresh-proctor-btn")?.addEventListener("click", loadProctorSessions);

  function renderAll() {
    document.getElementById("stat-exams").textContent = String(state.exams.length);
    document.getElementById("stat-questions").textContent = String(state.questions.length);
    document.getElementById("stat-students").textContent = String(state.students.length);
    document.getElementById("stat-special").textContent = String((state.special_exams || []).length);
    document.getElementById("stat-attempts").textContent = String(state.attempts.length);
    document.getElementById("stat-certs").textContent = String(state.certificates.length);

    // 1. Students
    var term = (document.getElementById("student-search-input")?.value || "").toLowerCase();
    var filter = document.getElementById("student-status-filter")?.value || "all";
    var sTbody = document.getElementById("students-tbody");
    sTbody.innerHTML = state.students
      .filter(function (s) {
        return (filter === "active" ? s.active : filter === "blocked" ? !s.active : true) &&
          (!term || String(s.student_id).toLowerCase().indexOf(term) !== -1 || String(s.full_name).toLowerCase().indexOf(term) !== -1 || String(s.phone).indexOf(term) !== -1);
      })
      .map(function (s) {
        var cnt = state.attempts.filter(function (a) { return String(a.student_id).toLowerCase() === String(s.student_id).toLowerCase(); }).length;
        var ph = s.photo_data || "../assets/exam/anowar-creation-logo.svg";
        return '<tr>' +
          '<td><img src="' + ph + '" style="width:40px;height:44px;border-radius:6px;object-fit:cover;border:1px solid var(--border);" /></td>' +
          '<td><code>' + s.student_id + '</code></td>' +
          '<td><strong>' + s.full_name + '</strong></td>' +
          '<td>' + (s.dob || "-") + '</td>' +
          '<td>' + (s.phone || "-") + '</td>' +
          '<td>' + cnt + '</td>' +
          '<td><span class="badge">' + (s.active ? "Active" : "Blocked") + '</span></td>' +
          '<td><button class="btn btn-primary btn-sm" type="button" data-action="edit-student" data-id="' + s.student_id + '">Edit / Photo</button></td>' +
          '</tr>';
      }).join("");

    // 2. Subjects & Exam Sets
    var examsTbody = document.getElementById("exams-tbody");
    var qExamSelect = document.getElementById("q-exam-select");
    var filterQExam = document.getElementById("filter-q-exam");
    var prevFilterVal = filterQExam ? filterQExam.value : "all";
    var examLabelMap = {};
    var optsHtml = "";
    examsTbody.innerHTML = state.exams.map(function (ex) {
      var lbl = ex.subject + " — Set " + (ex.set_number || 1) + " (" + ex.title + ")";
      examLabelMap[String(ex.id)] = ex.subject + " • Set " + (ex.set_number || 1);
      optsHtml += '<option value="' + ex.id + '">' + lbl + '</option>';
      return '<tr>' +
        '<td><strong>' + ex.subject + '</strong> • Set ' + (ex.set_number || 1) + '</td>' +
        '<td>' + ex.title + '</td>' +
        '<td><code>' + (ex.exam_code || "-") + '</code></td>' +
        '<td>' + (ex.duration_minutes || 30) + 'm / ' + (ex.pass_percent || 40) + '%</td>' +
        '<td><span class="badge">' + (ex.is_active ? "Published" : "Draft") + '</span></td>' +
        '<td style="white-space:nowrap;">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="edit-exam" data-id="' + ex.id + '">Edit</button> ' +
        '<button class="btn btn-mint btn-sm" type="button" data-action="clone-exam" data-id="' + ex.id + '">Clone Set</button> ' +
        '<button class="btn btn-danger btn-sm" type="button" data-action="del-exam" data-id="' + ex.id + '">Delete</button>' +
        '</td></tr>';
    }).join("");
    qExamSelect.innerHTML = optsHtml;
    if (filterQExam) {
      filterQExam.innerHTML = '<option value="all">All Subjects &amp; Sets</option>' + optsHtml;
      filterQExam.value = prevFilterVal || "all";
    }

    // 3. Questions
    var qFilterId = filterQExam ? filterQExam.value : "all";
    var qSearchTerm = (document.getElementById("search-q-input")?.value || "").toLowerCase();
    var qTbody = document.getElementById("questions-tbody");
    qTbody.innerHTML = state.questions
      .filter(function (q) {
        return (qFilterId === "all" || String(q.exam_id) === String(qFilterId)) &&
          (!qSearchTerm || String(q.question_text || "").toLowerCase().indexOf(qSearchTerm) !== -1 || String(q.chapter || "").toLowerCase().indexOf(qSearchTerm) !== -1);
      })
      .map(function (q, i) {
        var subjTag = examLabelMap[String(q.exam_id)] || "General";
        return '<tr>' +
          '<td><input type="checkbox" class="q-chk" value="' + q.id + '" /></td>' +
          '<td>' + (i + 1) + '</td>' +
          '<td><span class="badge">' + subjTag + '</span></td>' +
          '<td>' + q.question_text + '</td>' +
          '<td><strong>' + q.correct_option + '</strong></td>' +
          '<td style="white-space:nowrap;">' +
          '<button class="btn btn-primary btn-sm" type="button" data-action="edit-q" data-id="' + q.id + '">Edit</button> ' +
          '<button class="btn btn-danger btn-sm" type="button" data-action="del-q" data-id="' + q.id + '">Delete</button>' +
          '</td></tr>';
      }).join("");

    // 4. Special Exams
    var spTbody = document.getElementById("special-exams-tbody");
    spTbody.innerHTML = (state.special_exams || []).map(function (sx) {
      return '<tr>' +
        '<td><strong>' + sx.title + '</strong></td>' +
        '<td>' + sx.subject + '</td>' +
        '<td><code>' + sx.exam_code + '</code></td>' +
        '<td>' + sx.duration_minutes + 'm</td>' +
        '<td style="white-space:nowrap;">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="edit-sp" data-id="' + sx.id + '">Edit</button> ' +
        '<button class="btn btn-danger btn-sm" type="button" data-action="del-sp" data-id="' + sx.id + '">Delete</button>' +
        '</td></tr>';
    }).join("");

    // 5. Notices
    var nList = document.getElementById("admin-notices-list");
    nList.innerHTML = state.notices.map(function (n) {
      return '<div class="notice-media-card">' +
        '<span class="badge">' + (n.category || "Notice") + '</span>' +
        (n.title ? '<h4 style="margin:6px 0 4px;">' + n.title + '</h4>' : '') +
        (n.body ? '<p style="margin:4px 0 8px;font-size:0.85rem;color:var(--muted);">' + n.body + '</p>' : '') +
        (n.image_url ? '<img src="' + n.image_url + '" />' : '') +
        (n.video_url ? '<video src="' + n.video_url + '" controls></video>' : '') +
        '<div style="margin-top:8px;display:flex;gap:6px;">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="edit-not" data-id="' + n.id + '">Edit</button>' +
        '<button class="btn btn-danger btn-sm" type="button" data-action="del-not" data-id="' + n.id + '">Delete</button>' +
        '</div></div>';
    }).join("");

    // 6. Certificates
    var cTbody = document.getElementById("certs-tbody");
    cTbody.innerHTML = state.certificates.map(function (c) {
      return '<tr>' +
        '<td><code>' + c.certificate_no + '</code></td>' +
        '<td>' + c.student_name + ' (' + c.student_id + ')</td>' +
        '<td>' + c.subject + '</td>' +
        '<td><code>' + (c.exam_code || "AC-2026") + '</code></td>' +
        '<td>' + (c.score_text || "-") + ' (' + (c.grade || "-") + ')</td>' +
        '<td style="white-space:nowrap;">' +
        '<button class="btn btn-mint btn-sm" type="button" data-action="view-cert" data-id="' + c.certificate_no + '">View / JPG</button> ' +
        '<button class="btn btn-danger btn-sm" type="button" data-action="del-cert" data-id="' + c.certificate_no + '">Delete</button>' +
        '</td></tr>';
    }).join("");

    // 7. Results
    var aTbody = document.getElementById("attempts-tbody");
    aTbody.innerHTML = state.attempts.map(function (a, idx) {
      var passed = a.passed !== false;
      var sc = a.score || ((a.score_num || 0) + "/" + (a.total_num || 0));
      var certAction = passed
        ? '<button class="btn btn-mint btn-sm" type="button" data-action="gen-cert-att" data-idx="' + idx + '">Generate Cert</button>'
        : '<span style="color:var(--muted);font-size:0.8rem;">Not Passed</span>';
      return '<tr>' +
        '<td><input type="checkbox" class="attempt-chk" value="' + a.id + '" /></td>' +
        '<td>' + a.student_id + '</td>' +
        '<td>' + (a.student_name || "-") + '</td>' +
        '<td>' + (a.subject || "-") + '</td>' +
        '<td><strong>' + sc + '</strong></td>' +
        '<td>' + (passed ? "PASS" : "FAIL") + '</td>' +
        '<td>' + String(a.created_at || "").slice(0, 10) + '</td>' +
        '<td>' + certAction + '</td>' +
        '</tr>';
    }).join("");
  }

  // Event Delegation for ALL Edit / Delete / Clone / View buttons!
  document.addEventListener("click", async function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) return;
    var act = btn.dataset.action;
    var id = btn.dataset.id;

    if (act === "edit-student") {
      openStudentModal(id);
    } else if (act === "edit-exam") {
      var ex = state.exams.find(function (x) { return String(x.id) === String(id); });
      if (!ex) return;
      var f = document.getElementById("form-exam-save");
      document.getElementById("exam-form-heading").textContent = "Edit Subject / Set — " + ex.subject + " (Set " + (ex.set_number || 1) + ")";
      document.getElementById("edit-exam-id").value = ex.id;
      f.subject.value = ex.subject || "";
      f.title.value = ex.title || "";
      f.set_number.value = ex.set_number || 1;
      f.exam_code.value = ex.exam_code || "";
      f.duration_minutes.value = ex.duration_minutes || 30;
      f.pass_percent.value = ex.pass_percent || 40;
      f.negative_mark.value = ex.negative_mark || 0;
      f.is_active.value = String(ex.is_active !== false);
      f.instructions.value = ex.instructions || "";
      document.getElementById("exam-save-btn").textContent = "Update Subject Exam";
      document.getElementById("cancel-exam-edit-btn").classList.remove("hidden");
      f.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (act === "clone-exam") {
      if (!(await verifyAdminAccess())) return;
      var orig = state.exams.find(function (x) { return String(x.id) === String(id); });
      if (!orig) return;
      var nextSet = Number(orig.set_number || 1) + 1;
      var insEx = await sb.from("ac_exams").insert({
        subject: orig.subject,
        title: orig.title,
        set_number: nextSet,
        exam_code: (orig.exam_code || "EX") + "-S" + nextSet,
        duration_minutes: orig.duration_minutes || 30,
        pass_percent: orig.pass_percent || 40,
        negative_mark: orig.negative_mark || 0,
        is_active: orig.is_active !== false,
        instructions: orig.instructions || ""
      }).select().single();
      if (insEx && insEx.data) {
        var origQs = state.questions.filter(function (q) { return String(q.exam_id) === String(orig.id); });
        if (origQs.length) {
          var clonedQs = origQs.map(function (q) {
            return {
              exam_id: insEx.data.id,
              question_text: q.question_text,
              option_a: q.option_a,
              option_b: q.option_b,
              option_c: q.option_c,
              option_d: q.option_d,
              correct_option: q.correct_option,
              chapter: q.chapter || "",
              explanation: q.explanation || ""
            };
          });
          await sb.from("ac_exam_questions").insert(clonedQs);
        }
      }
      await loadAllAdminData();
    } else if (act === "del-exam") {
      if (!(await verifyAdminAccess())) return;
      if (!confirm("Delete this Subject / Exam Set?")) return;
      await sb.from("ac_exams").delete().eq("id", id);
      await loadAllAdminData();
    } else if (act === "edit-q") {
      var q = state.questions.find(function (x) { return String(x.id) === String(id); });
      if (!q) return;
      var qf = document.getElementById("form-question-save");
      document.getElementById("q-form-heading").textContent = "Edit Question";
      document.getElementById("edit-q-id").value = q.id;
      qf.exam_id.value = q.exam_id || "";
      qf.chapter.value = q.chapter || "";
      qf.correct_option.value = q.correct_option || "A";
      qf.question_text.value = q.question_text || "";
      qf.option_a.value = q.option_a || "";
      qf.option_b.value = q.option_b || "";
      qf.option_c.value = q.option_c || "";
      qf.option_d.value = q.option_d || "";
      qf.explanation.value = q.explanation || "";
      document.getElementById("q-save-btn").textContent = "Update Question";
      document.getElementById("cancel-q-edit-btn").classList.remove("hidden");
      qf.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (act === "del-q") {
      if (!(await verifyAdminAccess())) return;
      if (!confirm("Delete this question?")) return;
      await sb.from("ac_exam_questions").delete().eq("id", id);
      await loadAllAdminData();
    } else if (act === "edit-sp") {
      var sx = (state.special_exams || []).find(function (x) { return String(x.id) === String(id); });
      if (!sx) return;
      var sf = document.getElementById("form-special-create");
      document.getElementById("edit-sp-id").value = sx.id;
      sf.title.value = sx.title || "";
      sf.subject.value = sx.subject || "";
      sf.exam_code.value = sx.exam_code || "";
      sf.duration_minutes.value = sx.duration_minutes || 45;
      sf.show_banner.value = String(sx.show_banner !== false);
      document.getElementById("sp-save-btn").textContent = "Update Special Exam";
      document.getElementById("cancel-sp-edit-btn").classList.remove("hidden");
      sf.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (act === "del-sp") {
      if (!(await verifyAdminAccess())) return;
      if (!confirm("Delete this special exam?")) return;
      await sb.from("ac_special_exams").delete().eq("id", id);
      await loadAllAdminData();
    } else if (act === "edit-not") {
      var n = state.notices.find(function (x) { return String(x.id) === String(id); });
      if (!n) return;
      var nf = document.getElementById("form-notice-save");
      document.getElementById("notice-form-heading").textContent = "Edit Notice";
      document.getElementById("edit-not-id").value = n.id;
      nf.title.value = n.title || "";
      nf.category.value = n.category || "Exam Routine";
      nf.image_url.value = n.image_url || "";
      nf.video_url.value = n.video_url || "";
      nf.body.value = n.body || "";
      document.getElementById("not-save-btn").textContent = "Update Notice";
      document.getElementById("cancel-not-edit-btn").classList.remove("hidden");
      nf.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (act === "del-not") {
      if (!(await verifyAdminAccess())) return;
      if (!confirm("Delete this notice?")) return;
      await sb.from("ac_notices").delete().eq("id", id);
      await loadAllAdminData();
    } else if (act === "view-cert") {
      previewIssuedCert(id);
    } else if (act === "del-cert") {
      if (!(await verifyAdminAccess())) return;
      if (!confirm("Delete certificate " + id + "?")) return;
      await sb.from("ac_exam_certificates").delete().eq("certificate_no", id);
      await loadAllAdminData();
    } else if (act === "gen-cert-att") {
      prepareCertFromAttempt(Number(btn.dataset.idx));
    }
  });

  // Student Modal (Add + Change + Reset Photo)
  var modal = document.getElementById("student-profile-modal");
  var profileForm = document.getElementById("form-student-profile");
  var modalPhotoPreview = document.getElementById("modal-stu-photo-preview");
  var modalPhotoHidden = document.getElementById("modal-stu-photo-data");

  function openStudentModal(studentId) {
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
    modalPhotoHidden.value = st.photo_data || "";
    modalPhotoPreview.src = st.photo_data || "../assets/exam/anowar-creation-logo.svg";
    document.getElementById("delete-student-btn").classList.remove("hidden");
    modal.classList.remove("hidden");
  }

  document.getElementById("open-add-student-btn")?.addEventListener("click", function () {
    document.getElementById("modal-student-title").textContent = "Add New Student";
    profileForm.reset();
    profileForm.is_new.value = "true";
    profileForm.student_id.readOnly = false;
    profileForm.student_id.value = "AC2026" + String(state.students.length + 1).padStart(3, "0");
    modalPhotoHidden.value = "";
    modalPhotoPreview.src = "../assets/exam/anowar-creation-logo.svg";
    document.getElementById("delete-student-btn").classList.add("hidden");
    modal.classList.remove("hidden");
  });

  document.getElementById("modal-stu-photo-file")?.addEventListener("change", async function (e) {
    var file = e.target.files?.[0];
    if (!file) return;
    var compressed = await readCompressedImage(file, 480);
    if (compressed) {
      modalPhotoHidden.value = compressed;
      modalPhotoPreview.src = compressed;
    }
  });

  document.getElementById("reset-stu-photo-btn")?.addEventListener("click", function () {
    modalPhotoHidden.value = "";
    modalPhotoPreview.src = "../assets/exam/anowar-creation-logo.svg";
    var fIn = document.getElementById("modal-stu-photo-file");
    if (fIn) fIn.value = "";
  });

  document.getElementById("close-student-modal")?.addEventListener("click", function () { modal.classList.add("hidden"); });

  profileForm?.addEventListener("submit", async function (e) {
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
      photo_data: modalPhotoHidden.value || null,
      is_active: fd.get("active") === "true"
    };
    var res = isNew ? await sb.from("ac_student_registry").insert(row) : await sb.from("ac_student_registry").update(row).eq("student_id", row.student_id);
    if (res && res.error) return alert(res.error.message);
    modal.classList.add("hidden");
    await loadAllAdminData();
  });

  document.getElementById("delete-student-btn")?.addEventListener("click", async function () {
    if (!(await verifyAdminAccess())) return;
    var sid = profileForm.student_id.value;
    if (!confirm("Delete student " + sid + "?")) return;
    await sb.from("ac_student_registry").delete().eq("student_id", sid);
    modal.classList.add("hidden");
    await loadAllAdminData();
  });

  // Exam Save / Update
  var examSaveForm = document.getElementById("form-exam-save");
  function resetExamForm() {
    examSaveForm.reset();
    document.getElementById("edit-exam-id").value = "";
    document.getElementById("exam-form-heading").textContent = "Create / Edit Subject & Exam Set";
    document.getElementById("exam-save-btn").textContent = "Save Subject Exam";
    document.getElementById("cancel-exam-edit-btn").classList.add("hidden");
  }
  document.getElementById("cancel-exam-edit-btn")?.addEventListener("click", resetExamForm);
  examSaveForm?.addEventListener("submit", async function (e) {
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
    var res = editId ? await sb.from("ac_exams").update(payload).eq("id", editId) : await sb.from("ac_exams").insert(payload);
    if (res && res.error) return alert(res.error.message);
    resetExamForm();
    await loadAllAdminData();
  });

  // Question Save / Update / Bulk Delete
  var qSaveForm = document.getElementById("form-question-save");
  function resetQuestionForm() {
    var keepExamId = qSaveForm.exam_id.value;
    qSaveForm.reset();
    qSaveForm.exam_id.value = keepExamId;
    document.getElementById("edit-q-id").value = "";
    document.getElementById("q-form-heading").textContent = "Add / Edit Question";
    document.getElementById("q-save-btn").textContent = "Add Question";
    document.getElementById("cancel-q-edit-btn").classList.add("hidden");
  }
  document.getElementById("cancel-q-edit-btn")?.addEventListener("click", resetQuestionForm);
  qSaveForm?.addEventListener("submit", async function (e) {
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
    var res = editQId ? await sb.from("ac_exam_questions").update(payload).eq("id", editQId) : await sb.from("ac_exam_questions").insert(payload);
    if (res && res.error) return alert(res.error.message);
    resetQuestionForm();
    await loadAllAdminData();
  });

  document.getElementById("select-all-q")?.addEventListener("change", function (e) {
    document.querySelectorAll(".q-chk").forEach(function (c) { c.checked = e.target.checked; });
  });
  document.getElementById("bulk-del-q-btn")?.addEventListener("click", async function () {
    if (!(await verifyAdminAccess())) return;
    var ids = Array.from(document.querySelectorAll(".q-chk:checked")).map(function (c) { return c.value; });
    if (!ids.length || !confirm("Delete " + ids.length + " selected question(s)?")) return;
    await sb.from("ac_exam_questions").delete().in("id", ids);
    await loadAllAdminData();
  });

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
      rawText.replace(//g, "").split("
").forEach(function (line) {
        if (!line.trim()) return;
        var cols = line.indexOf("	") !== -1 ? line.split("	") : line.split(",");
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
    if (raw) { importQuestionLines(raw, raw.startsWith("[")); document.getElementById("bulk-questions-input").value = ""; }
  });

  // Special Exam Save / Update
  var spForm = document.getElementById("form-special-create");
  document.getElementById("cancel-sp-edit-btn")?.addEventListener("click", function () {
    spForm.reset();
    document.getElementById("edit-sp-id").value = "";
    document.getElementById("sp-save-btn").textContent = "Publish Special Exam";
    document.getElementById("cancel-sp-edit-btn").classList.add("hidden");
  });
  spForm?.addEventListener("submit", async function (e) {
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

  // Running Ticker Editor
  document.getElementById("form-ticker-save")?.addEventListener("submit", async function (e) {
    e.preventDefault();
    var val = String(document.getElementById("custom-ticker-input").value || "").trim();
    localStorage.setItem(tickerKey, val);
    alert("Running ticker text updated!");
  });
  document.getElementById("reset-ticker-btn")?.addEventListener("click", function () {
    localStorage.removeItem(tickerKey);
    document.getElementById("custom-ticker-input").value = "";
    alert("Running ticker reset to automatic notices.");
  });

  // Notice Save / Update (Title & Description OPTIONAL when Photo or Video is provided!)
  var notForm = document.getElementById("form-notice-save");
  document.getElementById("cancel-not-edit-btn")?.addEventListener("click", function () {
    notForm.reset();
    document.getElementById("notice-form-heading").textContent = "Notice Board — Upload Photo, Video or Text Notice";
    document.getElementById("edit-not-id").value = "";
    document.getElementById("not-save-btn").textContent = "Publish Notice";
    document.getElementById("cancel-not-edit-btn").classList.add("hidden");
  });
  notForm?.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!(await verifyAdminAccess())) return;
    var fd = new FormData(e.target);
    var editNotId = String(fd.get("edit_not_id") || "").trim();
    var titleVal = String(fd.get("title") || "").trim();
    var bodyVal = String(fd.get("body") || "").trim();
    var image_url = String(fd.get("image_url") || "").trim();
    var video_url = String(fd.get("video_url") || "").trim();
    var photoFile = document.getElementById("notice-photo-file")?.files?.[0];
    var videoFile = document.getElementById("notice-video-file")?.files?.[0];
    if (photoFile) image_url = await readCompressedImage(photoFile, 960);
    if (videoFile) video_url = await readVideoFile(videoFile);

    if (!titleVal && !bodyVal && !image_url && !video_url) {
      return alert("Please enter a Notice Title/Description OR upload a Photo/Video.");
    }

    var payload = {
      title: titleVal,
      category: fd.get("category") || "General",
      body: bodyVal,
      image_url: image_url || null,
      video_url: video_url || null
    };
    var res = editNotId ? await sb.from("ac_notices").update(payload).eq("id", editNotId) : await sb.from("ac_notices").insert(payload);
    if (res && res.error) return alert(res.error.message);
    notForm.reset();
    document.getElementById("notice-form-heading").textContent = "Notice Board — Upload Photo, Video or Text Notice";
    document.getElementById("edit-not-id").value = "";
    document.getElementById("not-save-btn").textContent = "Publish Notice";
    document.getElementById("cancel-not-edit-btn").classList.add("hidden");
    await loadAllAdminData();
  });

  // Certificates & Auto-Issue
  function prepareCertFromAttempt(idx) {
    var att = state.attempts[idx];
    if (!att) return;
    window.switchAdminTab("tab-certificates");
    document.getElementById("admin-cert-no-input").value = "AC-CERT-2026-" + String((state.certificates || []).length + 1).padStart(3, "0");
    document.getElementById("cert-stu-id-input").value = att.student_id || "";
    document.getElementById("cert-stu-name-input").value = att.student_name || "";
    document.getElementById("cert-subj-input").value = att.subject || "";
    var matchedEx = state.exams.find(function (x) { return String(x.id) === String(att.exam_id); });
    document.getElementById("cert-code-input").value = matchedEx?.exam_code || "AC-2026";
    var num = Number(att.score_num || 0), tot = Number(att.total_num || 1);
    document.getElementById("cert-score-input").value = att.score || (num + "/" + tot);
    document.getElementById("cert-pct-input").value = Math.round((num / Math.max(1, tot)) * 100) + "%";
    document.getElementById("cert-date-input").value = String(att.created_at || new Date().toISOString()).slice(0, 10);
  }

  function previewIssuedCert(certNo) {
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
  }

  document.getElementById("form-cert-issue")?.addEventListener("submit", async function (e) {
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
    var idx = state.certificates.findIndex(function (x) { return x.certificate_no === certNo; });
    if (idx !== -1) {
      state.certificates[idx].exam_code = exCode;
      state.certificates[idx].score_text = scText;
      state.certificates[idx].created_at = issDate;
      saveLocal();
      renderAll();
    }
    previewIssuedCert(certNo);
  });

  document.getElementById("auto-issue-all-passed-btn")?.addEventListener("click", async function () {
    if (!(await verifyAdminAccess())) return;
    var passedAtts = state.attempts.filter(function (a) { return a.passed !== false; });
    if (!passedAtts.length) return alert("No passed attempts found.");
    var added = 0;
    for (var i = 0; i < passedAtts.length; i++) {
      var att = passedAtts[i];
      var exists = state.certificates.some(function (c) {
        return String(c.student_id).toLowerCase() === String(att.student_id).toLowerCase() &&
          String(c.subject || "").toLowerCase() === String(att.subject || "").toLowerCase();
      });
      if (!exists) {
        added++;
        var cNo = "AC-CERT-2026-" + String(state.certificates.length + added).padStart(3, "0");
        var num = Number(att.score_num || 0), tot = Number(att.total_num || 1);
        var pct = Math.round((num / Math.max(1, tot)) * 100) + "%";
        await sb.from("ac_exam_certificates").insert({
          certificate_no: cNo,
          student_id: att.student_id,
          student_name: att.student_name || att.student_id,
          subject: att.subject || "Online Exam",
          grade: pct
        });
      }
    }
    await loadAllAdminData();
    alert(added ? ("Issued " + added + " new certificate(s)!") : "All passed students already have certificates.");
  });

  // Results CSV & Erase
  document.getElementById("select-all-attempts")?.addEventListener("change", function (e) {
    document.querySelectorAll(".attempt-chk").forEach(function (c) { c.checked = e.target.checked; });
  });
  document.getElementById("erase-selected-btn")?.addEventListener("click", async function () {
    if (!(await verifyAdminAccess())) return;
    var ids = Array.from(document.querySelectorAll(".attempt-chk:checked")).map(function (c) { return c.value; });
    if (!ids.length || !confirm("Erase " + ids.length + " attempt(s)?")) return;
    await sb.functions.invoke("admin-erase-history", { body: { attempt_ids: ids } });
    await loadAllAdminData();
  });

  // Power Tools: CSV Exports, Full JSON Backup & Restore, Cache Reset
  function downloadBlob(filename, content, mime) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    a.click();
  }
  document.getElementById("export-students-csv-btn")?.addEventListener("click", function () {
    var csv = "Student ID,Full Name,DOB,Phone,Email,Status
" +
      state.students.map(function (s) {
        return [s.student_id, s.full_name, s.dob, s.phone, s.email, s.active ? "Active" : "Blocked"].map(function (v) { return '"' + String(v || "").replace(/"/g, '""') + '"'; }).join(",");
      }).join("
");
    downloadBlob("AnowarCreation-Students.csv", csv, "text/csv");
  });
  document.getElementById("export-results-csv-btn")?.addEventListener("click", function () {
    var csv = "Student ID,Name,Subject,Score,Status,Date
" +
      state.attempts.map(function (a) {
        var sc = a.score || ((a.score_num || 0) + "/" + (a.total_num || 0));
        return [a.student_id, a.student_name, a.subject, sc, a.passed === false ? "FAIL" : "PASS", String(a.created_at || "").slice(0, 10)].map(function (v) { return '"' + String(v || "").replace(/"/g, '""') + '"'; }).join(",");
      }).join("
");
    downloadBlob("AnowarCreation-Results.csv", csv, "text/csv");
  });
  document.getElementById("export-full-backup-btn")?.addEventListener("click", function () {
    downloadBlob("AnowarCreation-Full-Backup-" + new Date().toISOString().slice(0, 10) + ".json", JSON.stringify(state, null, 2), "application/json");
  });
  document.getElementById("import-full-backup-btn")?.addEventListener("click", function () {
    var f = document.getElementById("import-backup-file")?.files?.[0];
    if (!f) return alert("Select a backup .json file first.");
    var r = new FileReader();
    r.onload = function (ev) {
      try {
        var parsed = JSON.parse(ev.target.result);
        if (parsed && typeof parsed === "object") {
          state = Object.assign(state, parsed);
          saveLocal();
          renderAll();
          alert("Backup restored into local state!");
        }
      } catch (err) { alert("Invalid JSON backup file."); }
    };
    r.readAsText(f);
  });
  document.getElementById("clear-cache-sync-btn")?.addEventListener("click", async function () {
    localStorage.removeItem(storeKey);
    state = { exams: [], questions: [], students: [], attempts: [], certificates: [], notices: [], special_exams: [] };
    await loadAllAdminData();
    alert("Cache cleared and re-synced!");
  });

  document.getElementById("student-search-input")?.addEventListener("input", renderAll);
  document.getElementById("student-status-filter")?.addEventListener("change", renderAll);
  document.getElementById("filter-q-exam")?.addEventListener("change", renderAll);
  document.getElementById("search-q-input")?.addEventListener("input", renderAll);

  setInterval(loadProctorSessions, 6000);
  await loadAllAdminData();
});
