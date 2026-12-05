import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("EXAM_SUPABASE_KEY")!;
    const admin = createClient(url, service);
    const { certificate_no } = await req.json();
    const { data: cert } = await admin.from("ac_exam_certificates").select("*").eq("certificate_no", certificate_no).maybeSingle();
    if (!cert) return new Response(JSON.stringify({ valid: false, error: "Certificate not found" }), { status: 404, headers: cors });
    return new Response(JSON.stringify({ valid: true, certificate: cert }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});