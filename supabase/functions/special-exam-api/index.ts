import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("EXAM_SUPABASE_KEY")!;
    const admin = createClient(url, service);
    const body = await req.json();

    if (body.action === "list_active") {
      const { data } = await admin.from("ac_special_exams").select("id, title, subject, duration_minutes, show_banner, is_active").eq("is_active", true);
      return new Response(JSON.stringify({ special_exams: data || [] }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "start") {
      const { data: student } = await admin.from("ac_student_registry").select("*").eq("student_id", body.student_id).maybeSingle();
      if (!student || student.is_active === false || String(student.full_name).trim().toLowerCase() !== String(body.student_name).trim().toLowerCase()) {
        return new Response(JSON.stringify({ error: "Invalid Student ID or Name mismatch" }), { status: 400, headers: cors });
      }
      const { data: exam } = await admin.from("ac_special_exams").select("*").eq("exam_code", body.exam_code).eq("is_active", true).maybeSingle();
      if (!exam) return new Response(JSON.stringify({ error: "Invalid or inactive Special Exam Code" }), { status: 404, headers: cors });
      return new Response(JSON.stringify({ ok: true, exam, student, questions: [] }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Unsupported action" }), { status: 400, headers: cors });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
