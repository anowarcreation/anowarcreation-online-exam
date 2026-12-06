// Anowar Creation Official Navy & Gold Certificate Renderer
window.renderAcCertificateCard = function (opts) {
  var certNo = opts.certificate_no || "AC-CERT-2026-001";
  var studentName = opts.student_name || "Candidate Name";
  var studentId = opts.student_id || "";
  var examName = opts.exam_name || opts.subject || "Online Examination";
  var examCode = opts.exam_code || "AC-EX";
  var scoreText = opts.score_text || opts.grade || "Pass";
  var pctText = opts.percentage_text || opts.grade || "Pass";
  var resultText = opts.result_text || "PASSED";
  var issueDate = opts.issue_date || new Date().toISOString().slice(0, 10);
  var photoUrl = opts.photo_url || "../assets/exam/anowar-creation-logo.svg";
  var qrUrl = window.buildCertQrUrl ? window.buildCertQrUrl(certNo) : "";
  var containerId = "cert-wrap-" + Math.random().toString(36).slice(2, 9);

  setTimeout(function () {
    var btn = document.getElementById(containerId + "-jpg");
    if (btn) {
      btn.onclick = function () {
        window.downloadAcCertificateJpg(opts);
      };
    }
  }, 50);

  return (
    '<div id="' + containerId + '" class="ac-cert-wrapper">' +
      '<div class="ac-cert-stage">' +
        '<img src="../assets/exam/certificate-template.png" alt="Certificate Template" class="ac-cert-bg" />' +
        // Top-Right Certificate ID box
        '<div class="ac-cert-field ac-cert-id">' + certNo + '</div>' +
        // Student Photo placed cleanly on the right-center medallion/watermark area without covering text
        '<div class="ac-cert-photo-box"><img src="' + photoUrl + '" alt="Student Photo" /><span>ID: ' + studentId + '</span></div>' +
        // Presented To Name box
        '<div class="ac-cert-field ac-cert-name">' + studentName + '</div>' +
        // Examination Details 5 boxes
        '<div class="ac-cert-field ac-cert-exname">' + examName + '</div>' +
        '<div class="ac-cert-field ac-cert-excode">' + examCode + '</div>' +
        '<div class="ac-cert-field ac-cert-score">' + scoreText + '</div>' +
        '<div class="ac-cert-field ac-cert-pct">' + pctText + '</div>' +
        '<div class="ac-cert-field ac-cert-res">' + resultText + '</div>' +
        // Bottom-Left QR code box
        '<div class="ac-cert-qr"><img src="' + qrUrl + '" alt="QR" /></div>' +
        // Bottom-Left Issue Date box
        '<div class="ac-cert-field ac-cert-date">' + issueDate + '</div>' +
      '</div>' +
      '<div class="no-print" style="display:flex;gap:10px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap;">' +
        '<button class="btn btn-mint btn-sm" type="button" id="' + containerId + '-jpg">Download Certificate (JPG)</button>' +
        '<button class="btn btn-primary btn-sm" type="button" onclick="window.print()">Print / Save PDF</button>' +
      '</div>' +
    '</div>'
  );
};

window.downloadAcCertificateJpg = function (opts) {
  var certNo = opts.certificate_no || "AC-CERT-2026-001";
  var studentName = opts.student_name || "Candidate Name";
  var studentId = opts.student_id || "";
  var examName = opts.exam_name || opts.subject || "Online Examination";
  var examCode = opts.exam_code || "AC-EX";
  var scoreText = opts.score_text || opts.grade || "Pass";
  var pctText = opts.percentage_text || opts.grade || "Pass";
  var resultText = opts.result_text || "PASSED";
  var issueDate = opts.issue_date || new Date().toISOString().slice(0, 10);
  var photoUrl = opts.photo_url || "";
  var qrUrl = window.buildCertQrUrl ? window.buildCertQrUrl(certNo) : "";

  var bg = new Image();
  bg.crossOrigin = "anonymous";
  bg.onload = function () {
    var W = bg.naturalWidth || 1400;
    var H = bg.naturalHeight || 990;
    var canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext("2d");
    ctx.drawImage(bg, 0, 0, W, H);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Certificate ID (top right box: x~89%, y~11.2%)
    ctx.fillStyle = "#0f172a";
    var idFontSize = certNo.length > 16 ? Math.round(W * 0.0115) : Math.round(W * 0.0145);
    ctx.font = "bold " + idFontSize + "px Inter, sans-serif";
    ctx.fillText(certNo, W * 0.888, H * 0.112);

    // Presented To Name (center box: x~50%, y~43.2%)
    ctx.fillStyle = "#0a1931";
    ctx.font = "bold " + Math.round(W * 0.031) + "px Georgia, serif";
    ctx.fillText(studentName, W * 0.50, H * 0.432);

    // Examination Details row (y~69.8%)
    ctx.font = "bold " + Math.round(W * 0.015) + "px Inter, sans-serif";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(examName, W * 0.233, H * 0.698);
    ctx.fillText(examCode, W * 0.445, H * 0.698);
    ctx.fillText(scoreText, W * 0.582, H * 0.698);
    ctx.fillText(pctText, W * 0.697, H * 0.698);
    ctx.fillStyle = "#059669";
    ctx.fillText(resultText, W * 0.831, H * 0.698);

    // Issue Date (bottom-left box: x~24.2%, y~93.0%)
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold " + Math.round(W * 0.014) + "px Inter, sans-serif";
    ctx.fillText(issueDate, W * 0.242, H * 0.930);

    var finishDownload = function () {
      var a = document.createElement("a");
      a.download = certNo + "-" + studentName.replace(/\s+/g, "_") + ".jpg";
      a.href = canvas.toDataURL("image/jpeg", 0.94);
      a.click();
    };

    var drawQrThenFinish = function () {
      if (!qrUrl) return finishDownload();
      var qrImg = new Image();
      qrImg.crossOrigin = "anonymous";
      qrImg.onload = function () {
        // Bottom-left QR box: x~10.6%, y~75.5%, w~9.8%, h~13.5%
        ctx.drawImage(qrImg, W * 0.106, H * 0.755, W * 0.098, H * 0.135);
        finishDownload();
      };
      qrImg.onerror = finishDownload;
      qrImg.src = qrUrl;
    };

    if (photoUrl) {
      var pImg = new Image();
      pImg.crossOrigin = "anonymous";
      pImg.onload = function () {
        // Student Photo placed neatly on right side over watermark circle (x~78.5%, y~31%, w~11%, h~19%)
        var px = W * 0.785, py = H * 0.31, pw = W * 0.11, ph = H * 0.19;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px - 4, py - 4, pw + 8, ph + 8);
        ctx.drawImage(pImg, px, py, pw, ph);
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 3;
        ctx.strokeRect(px - 4, py - 4, pw + 8, ph + 8);
        drawQrThenFinish();
      };
      pImg.onerror = drawQrThenFinish;
      pImg.src = photoUrl;
    } else {
      drawQrThenFinish();
    }
  };
  bg.src = "../assets/exam/certificate-template.png";
};
