import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("EXAM_SUPABASE_KEY")!;
    const admin = createClient(url, service);
    const { student_id, student_name, exam_code } = await req.json();
    const { data: student } = await admin.from("ac_student_registry").select("*").eq("student_id", student_id).maybeSingle();
    if (!student || student.is_active === false || String(student.full_name).trim().toLowerCase() !== String(student_name).trim().toLowerCase()) {
      return new Response(JSON.stringify({ error: "Invalid Student ID, inactive account, or Name mismatch" }), { status: 400, headers: cors });
    }
    const { data: exam } = await admin.from("ac_exams").select("*").eq("exam_code", exam_code).eq("is_active", true).maybeSingle();
    if (!exam) return new Response(JSON.stringify({ error: "Invalid or inactive Exam Code" }), { status: 404, headers: cors });
    const { data: questions } = await admin.from("ac_exam_questions").select("*").eq("exam_id", exam.id);
    return new Response(JSON.stringify({ ok: true, exam, student, questions: questions || [] }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});