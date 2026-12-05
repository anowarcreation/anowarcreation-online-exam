import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
    const admin = createClient(url, service);
    const { data: prof } = await admin.from("admin_profiles").select("role").eq("user_id", user.id).maybeSingle();
    if (!prof || !["admin", "exam_manager"].includes(prof.role)) {
      return new Response(JSON.stringify({ error: "Admin permission required" }), { status: 403, headers: cors });
    }
    const { attempt_ids } = await req.json();
    await admin.from("ac_exam_answers").delete().in("attempt_id", attempt_ids);
    await admin.from("ac_exam_certificates").delete().in("attempt_id", attempt_ids);
    const { error } = await admin.from("ac_exam_attempts").delete().in("id", attempt_ids);
    if (error) throw error;
    return new Response(JSON.stringify({ ok: true, deleted: attempt_ids.length }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});