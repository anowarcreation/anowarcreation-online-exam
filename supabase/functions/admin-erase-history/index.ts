import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile } = await adminClient
      .from("admin_profiles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!profile || !["admin", "exam_manager"].includes(profile.role)) {
      return new Response(JSON.stringify({ error: "Admin permission required" }), { status: 403, headers: corsHeaders });
    }

    const { attempt_ids } = await req.json();
    if (!Array.isArray(attempt_ids) || attempt_ids.length === 0) {
      return new Response(JSON.stringify({ error: "attempt_ids array is required" }), { status: 400, headers: corsHeaders });
    }

    // Delete dependent rows using attempt_id (ac_exam_answers has no `id` column)
    await adminClient.from("ac_exam_answers").delete().in("attempt_id", attempt_ids);
    await adminClient.from("ac_exam_certificates").delete().in("attempt_id", attempt_ids);
    const { error: delErr } = await adminClient.from("ac_exam_attempts").delete().in("id", attempt_ids);

    if (delErr) throw delErr;

    return new Response(JSON.stringify({ ok: true, deleted_attempts: attempt_ids.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
