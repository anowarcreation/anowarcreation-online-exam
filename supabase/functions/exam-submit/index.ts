import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("EXAM_SUPABASE_KEY")!;
    const admin = createClient(url, service);
    const payload = await req.json();
    const { error } = await admin.from("ac_exam_attempts").insert({
      student_id: payload.student_id,
      student_name: payload.student_name,
      exam_id: payload.exam_id,
      subject: payload.subject,
      score_num: payload.score_num,
      total_num: payload.total_num,
      passed: payload.passed
    });
    if (error) throw error;
    return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});