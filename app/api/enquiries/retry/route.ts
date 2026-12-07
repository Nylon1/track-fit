import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { retryEnquiries } from "@/lib/enquiries/service";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request:Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual,expected)) return new Response(null,{status:404});
  try { return Response.json(await retryEnquiries(createSupabaseAdminClient())); }
  catch { console.error("trackfit_enquiry_retry_failed"); return Response.json({error:"Retry queue unavailable."},{status:503}); }
}
