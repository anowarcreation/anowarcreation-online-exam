import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("EXAM_SUPABASE_KEY")!;
    const admin = createClient(url, service);
    const body = await req.json();

    if (body.action === "register") {
      const student_id = "AC2026" + Math.floor(1000 + Math.random() * 9000);
      const { error } = await admin.from("ac_student_registry").insert({
        student_id,
        full_name: body.full_name,
        dob: body.dob,
        phone: body.phone,
        email: body.email || null,
        is_active: true
      });
      if (error) throw error;
      return new Response(JSON.stringify({ ok: true, student_id }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "find_id") {
      const { data } = await admin.from("ac_student_registry").select("student_id, full_name").eq("dob", body.dob).eq("phone", body.phone);
      const match = (data || []).find((s) => String(s.full_name).trim().toLowerCase() === String(body.full_name).trim().toLowerCase());
      return new Response(JSON.stringify({ student_id: match?.student_id || null }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "admit_card") {
      const { data: student } = await admin.from("ac_student_registry").select("*").eq("student_id", body.student_id).eq("dob", body.dob).maybeSingle();
      return new Response(JSON.stringify({ student }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    if (body.action === "results") {
      const { data: student } = await admin.from("ac_student_registry").select("student_id").eq("student_id", body.student_id).eq("dob", body.dob).maybeSingle();
      if (!student) return new Response(JSON.stringify({ attempts: [] }), { headers: { ...cors, "Content-Type": "application/json" } });
      const { data: attempts } = await admin.from("ac_exam_attempts").select("*").eq("student_id", body.student_id).order("created_at", { ascending: false });
      return new Response(JSON.stringify({ attempts: attempts || [] }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), { status: 400, headers: cors });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});