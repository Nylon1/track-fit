import { timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { prepareSchema, submitSchema } from "@/lib/enquiries/contract";
import { openDraft, sealDraft } from "@/lib/enquiries/draft";
import { admit, event, readJson, receive, sameOrigin, sourceIp } from "@/lib/enquiries/service";

export const runtime = "nodejs";
export const maxDuration = 45;
const response = (body: object,status = 200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});

function isGateway(request: Request) {
  const configured = process.env.TRACKFIT_GATEWAY_KEY ?? "";
  const header = request.headers.get("x-trackfit-gateway") ?? "";
  return /^[a-f0-9]{64}$/i.test(configured) && header.length === configured.length
    && Buffer.byteLength(header) === configured.length && timingSafeEqual(Buffer.from(header),Buffer.from(configured));
}

export async function POST(request:Request) {
  const gateway = isGateway(request);
  if ((request.headers.has("x-trackfit-gateway") && !gateway) || (!gateway && !sameOrigin(request))) return response({error:"Request origin is unsupported."},403);
  let body: unknown;
  try { body = await readJson(request, 3100000); }
  catch { return response({error:"Check the request fields and attachment size."},400); }
  const secret = process.env.TRACKFIT_ENQUIRY_SECRET;
  if (!secret) return response({error:"Enquiry intake is temporarily unavailable."},503);
  const action = body && typeof body === "object" && "action" in body ? body.action : "";
  const source = gateway ? "chatgpt" : "website";
  if (action === "restore") {
    const draft = "draft" in (body as object) ? (body as {draft:unknown}).draft : undefined;
    const restored = typeof draft === "string" ? openDraft(draft,secret) : undefined;
    return restored ? response({snapshot:restored.snapshot ?? null}) : response({error:"The plan handover expired. Return to the planner and request a new link."},410);
  }
  try {
    const db = createSupabaseAdminClient();
    if (action === "prepare") {
      const parsed = prepareSchema.safeParse(body);
      if (!parsed.success) return response({error:"Check the project plan before continuing."},422);
      if (!await admit(db,`prepare:${gateway ? "gateway" : sourceIp(request)}`,gateway ? 300 : 30)) return response({error:"Too many requests. Please try again later."},429);
      const snapshot = parsed.data.snapshot;
      await event(db,"started",source,snapshot?.tool ?? "general-enquiry");
      return response({draft:sealDraft({iat:Date.now(),source,snapshot},secret)});
    }
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) return response({error:parsed.error.issues[0]?.path.join(".") === "consent" ? "Confirm consent before submitting." : "Check your contact details and uploaded photographs."},422);
    const draft = openDraft(parsed.data.draft,secret);
    if (!draft) return response({error:"Your review expired. Open the enquiry again and review your details."},410);
    if (Date.now() - draft.iat < 700) return response({error:"Please review your enquiry before submitting."},429);
    const {contact,submissionId,planConfirmed,photos} = parsed.data;
    const tool = draft.snapshot?.tool ?? "general-enquiry";
    if (!await admit(db,`submit:${gateway ? "gateway" : sourceIp(request)}`,gateway ? 80 : 15)) return response({error:"Too many requests. Please try again later."},429);
    try {
      const result = await receive(db,{
        submissionId,contact,source:draft.source,snapshot:draft.snapshot,planConfirmed:planConfirmed === true,photos,
        admitNew:async()=>{
          if (!await admit(db,`contact:${contact.email.toLowerCase()}`,5)) return false;
          await event(db,"reviewed",draft.source,tool,contact);
          return true;
        },
      });
      if (result.kind === "rate-limited") return response({error:"Too many requests. Please try again later."},429);
      if (result.kind !== "saved") {
        await event(db,"failed",draft.source,tool,contact);
        return response({error:result.kind === "conflict" ? "This submission was already used. Open a new enquiry to make further changes." : "One of the images is unsupported or too large."},result.kind === "conflict" ? 409 : 422);
      }
      return response({received:true,reference:result.reference,emailAccepted:result.mail === "accepted"});
    } catch {
      await event(db,"failed",draft.source,tool,contact);
      return response({error:"Your enquiry could not be recorded. Please try again."},503);
    }
  } catch {
    console.error("trackfit_enquiry_intake_unavailable");
    return response({error:"Enquiry intake is temporarily unavailable. Please try again."},503);
  }
}
