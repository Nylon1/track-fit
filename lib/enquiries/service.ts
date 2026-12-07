import "server-only";
import { createHmac } from "node:crypto";
import { Resend } from "resend";
import sharp from "sharp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { countryName, recipient, sourceLabels, type Contact, type Snapshot } from "./contract";

const bucket = "trackfit-enquiry-photos";
const website = "https://www.curtaintrackfitters.com";
type Database = ReturnType<typeof createSupabaseAdminClient>;
type Photo = { path:string; fileName:string; contentType:string; size:number };
type EncodedPhoto = { mime:"image/jpeg" | "image/png" | "image/webp"; base64:string };
type Source = keyof typeof sourceLabels;
type Event = "started" | "reviewed" | "submitted" | "failed" | "converted";
type RecordRow = {
  id:string; reference_number:string; full_name:string; email:string; phone:string;
  country_code:string; city:string; postcode:string; source:string; source_tool:string;
  customer_type:string; service_requested:string; company_name:string | null;
  customer_notes:string | null; created_at:string; consent_at:string; structured_plan:unknown;
  photo_paths:Photo[]; mail_attempted_at:string | null; mail_status:string;
  internal_mail_id:string | null; acknowledgement_mail_id:string | null; submission_fingerprint:string;
};

export function mac(value: string, secret = process.env.TRACKFIT_ENQUIRY_SECRET) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) throw new Error("TrackFit enquiry signing secret is missing.");
  return createHmac("sha256",secret).update(value).digest("hex");
}

export async function admit(db: Database, key: string, limit: number) {
  const {data,error} = await db.rpc("trackfit_admit_enquiry",{p_bucket:mac(key),p_limit:limit});
  if (error) throw new Error("Enquiry intake rate check unavailable.");
  return data === true;
}

export async function event(db: Database, type: Event, source: Source, tool: string, contact?:{country:string;customerType:string;service:string}) {
  const {error} = await db.rpc("trackfit_count_enquiry_event",{
    p_source:source,p_tool:tool,p_country:contact?.country ?? "",
    p_customer_type:contact?.customerType ?? "",p_service:contact?.service ?? "",p_event:type,
  });
  if (error) console.error("trackfit_enquiry_analytics_failed", { code:error.code, event:type });
}

export function sourceIp(request: Request) {
  return process.env.VERCEL ? (request.headers.get("x-real-ip") ?? request.headers.get("x-vercel-forwarded-for") ?? "unknown").split(",")[0].trim() : "local";
}

export function sameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin || (process.env.VERCEL === "1" && origin === website);
}

export async function readJson(request: Request, maximum: number): Promise<unknown> {
  if (!request.headers.get("content-type")?.includes("application/json")) throw new Error("Expected JSON");
  const stated = Number(request.headers.get("content-length"));
  if (stated > maximum || !request.body) throw new Error("Payload too large");
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > maximum) { await reader.cancel(); throw new Error("Payload too large"); }
    parts.push(chunk.value);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}

async function normalisePhoto(photo: EncodedPhoto) {
  const given = Buffer.from(photo.base64,"base64");
  if (given.length > 1024 * 1024 || given.toString("base64") !== photo.base64) throw new Error("Image size or encoding");
  const image = sharp(given, {limitInputPixels:20000000,failOn:"error"});
  const metadata = await image.metadata();
  if (!metadata.format || "image/" + metadata.format !== photo.mime || (metadata.pages ?? 1) > 1) throw new Error("Image type");
  return image.rotate().resize({width:1800,height:1800,fit:"inside",withoutEnlargement:true}).webp({quality:82}).toBuffer();
}

type Receive = {
  submissionId:string; source:Source; contact:Contact; snapshot?:Snapshot; planConfirmed:boolean;
  photos?:EncodedPhoto[]; previousPhotos?:Photo[];
  attribution?:{ property:string; track:string; quantity:string; preference:"email"|"phone"|"either"; utmSource?:string; utmMedium?:string; utmCampaign?:string };
  admitNew?:()=>Promise<boolean>;
};

export async function receive(db: Database, input:Receive) {
  const {contact,source,snapshot,submissionId} = input;
  const sourceTool = snapshot?.tool ?? (source === "uk" ? "uk-installation-quote" : "general-enquiry");
  let images:Buffer[];
  try { images = await Promise.all((input.photos ?? []).map(normalisePhoto)); }
  catch { return { kind:"invalid-image" as const }; }
  const submission = {contact,snapshot,input:input.planConfirmed,photos:images.map(b => mac(b.toString("base64"))),previous:input.previousPhotos ?? []};
  const fingerprint = mac(JSON.stringify(submission,(_key,value)=>{
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]));
  }));
  const fingerprints = [fingerprint,mac(JSON.stringify(submission))];
  const window = Math.floor(Date.now() / 600000);
  const [dedupeKey,previousDedupeKey] = fingerprints.map(hash=>mac(`${window}:${hash}`));
  const lookup = () => db.from("trackfit_enquiries").select("*").or(`client_submission_id.eq.${submissionId},dedupe_key.in.(${dedupeKey},${previousDedupeKey})`).limit(1).maybeSingle();
  const existing = await lookup();
  if (existing.error) throw new Error("Cannot check enquiry duplicate.");
  if (existing.data) return duplicate(db, existing.data as RecordRow, fingerprints);
  if (input.admitNew && !await input.admitNew()) {
    const concurrent = await lookup();
    if (concurrent.error) throw new Error("Cannot check enquiry duplicate.");
    if (concurrent.data) return duplicate(db,concurrent.data as RecordRow,fingerprints);
    return {kind:"rate-limited" as const};
  }
  const photoPaths:Photo[] = [...(input.previousPhotos ?? [])];
  for (const [index,image] of images.entries()) {
    const fileName = `Project photograph ${index+1}.webp`;
    const path = `worldwide/${submissionId}/${mac(image.toString("base64"))}.webp`;
    const {error} = await db.storage.from(bucket).upload(path,image,{contentType:"image/webp",upsert:true});
    if (error) throw new Error("Project photograph could not be stored.");
    photoPaths.push({path,fileName,contentType:"image/webp",size:image.length});
  }
  const row = {
    client_submission_id:submissionId, submission_fingerprint:fingerprint,dedupe_key:dedupeKey,
    full_name:contact.fullName,email:contact.email,phone:contact.phone,country_code:contact.country,city:contact.city,
    postcode:contact.postcode ?? "",company_name:contact.companyName || null,customer_type:contact.customerType,
    service_requested:contact.service,customer_notes:contact.requirements || null,
    property_type:input.attribution?.property || contact.customerType,
    track_type:input.attribution?.track || sourceTool,track_quantity:input.attribution?.quantity || "unspecified",
    preferred_contact:input.attribution?.preference ?? "either",
    source:sourceLabels[source],source_tool:sourceTool,photo_paths:photoPaths,consent_at:new Date().toISOString(),
    structured_plan:snapshot ? { ...snapshot, measurementsStatus:input.planConfirmed ? "customer-confirmed" : "unconfirmed", calculatedValuesStatus:"planning-estimate" } : null,
    utm_source:input.attribution?.utmSource ?? null,utm_medium:input.attribution?.utmMedium ?? null,utm_campaign:input.attribution?.utmCampaign ?? null,
    mail_status:"pending",
  };
  const stored = await db.from("trackfit_enquiries").insert(row).select("*").single();
  if (stored.error) {
    if (stored.error.code === "23505") {
      const concurrent = await lookup();
      if (concurrent.data) return duplicate(db,concurrent.data as RecordRow,fingerprints);
    }
    console.error("trackfit_enquiry_save_failed",{code:stored.error.code});
    throw new Error("The enquiry could not be recorded.");
  }
  const saved = stored.data as RecordRow;
  await Promise.allSettled([
    event(db,"submitted",source,sourceTool,contact),
    db.from("trackfit_enquiry_activity").insert({enquiry_id:saved.id,activity_type:"created",description:"Enquiry recorded",changes:{source:sourceLabels[source],tool:sourceTool}}),
  ]);
  const mail = await deliver(db,saved).catch(() => "pending" as const);
  return {kind:"saved" as const,id:saved.id,reference:saved.reference_number,mail};
}

async function duplicate(db:Database, record:RecordRow, fingerprints:string[]) {
  if (!fingerprints.includes(record.submission_fingerprint)) return {kind:"conflict" as const};
  const mail = record.mail_status === "accepted" ? "accepted" : await deliver(db,record).catch(() => "pending" as const);
  return {kind:"saved" as const,id:record.id,reference:record.reference_number,mail,duplicate:true};
}

function safeHtml(text: string) {
  return text.replace(/[&<>"']/g,c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c] ?? c));
}

export function formatMail(row:RecordRow) {
  const heading = `New TrackFit Enquiry – ${row.reference_number} – ${countryName(row.country_code)} – ${row.full_name.replace(/[\r\n\u2028\u2029]/g,"")}`;
  const summary = `${row.service_requested} · ${row.customer_type}\n${[row.city,row.postcode,countryName(row.country_code)].filter(Boolean).join(", ")}`;
  const project = row.structured_plan ? JSON.stringify(row.structured_plan,null,2) : "No confirmed project measurements were provided.";
  const adminUrl = `${website}/admin/leads/${row.id}`;
  const internal = [
    heading,`Received: ${row.created_at}`,`Submission consent: ${row.consent_at}`,`Customer: ${row.full_name}`,
    `Email: ${row.email}`,`Phone: ${row.phone}`,row.company_name ? `Company: ${row.company_name}` : "",
    summary,`Source: ${row.source}`,`Original tool: ${row.source_tool}`,
    "Project plan and outstanding checks",project,
    "Additional requirements",row.customer_notes || "None supplied",
    `Photographs: ${row.photo_paths.length} · Open the protected admin record to view them: ${adminUrl}`,
  ].filter(Boolean).join("\n\n");
  const customer = [
    `Hello ${row.full_name},`,`We received your TrackFit enquiry. Your reference is ${row.reference_number}.`,
    summary,"Our team will review your project and contact you about the next steps.",
    `Contact TrackFit: ${recipient} · +44 800 772 0367\n${website}`,
  ].join("\n\n");
  const html = (text:string) => `<div style="font-family:Arial,sans-serif;max-width:720px;margin:auto;line-height:1.55"><h1>TrackFit</h1><div dir="auto" style="white-space:pre-wrap;overflow-wrap:anywhere">${safeHtml(text)}</div></div>`;
  return { heading, internal, customer, internalHtml:html(internal), customerHtml:html(customer) };
}

type Delivery = "accepted" | "pending" | "retry" | "manual_review";
async function deliver(db:Database, row:RecordRow):Promise<Delivery> {
  if (row.mail_status === "accepted") return "accepted";
  const sender = process.env.TRACKFIT_ENQUIRY_FROM || "TrackFit <notifications@curtainsuk.com>";
  const key = process.env.RESEND_API_KEY;
  if (!key || !/^[^\r\n]*<[^\s<>@]+@curtainsuk\.com>$/.test(sender)) {
    console.error("trackfit_enquiry_sender_unavailable");
    return "pending";
  }
  const now = Date.now();
  if (now - Date.parse(row.created_at) >= 23 * 60 * 60 * 1000) {
    await db.from("trackfit_enquiries").update({mail_status:"manual_review"}).eq("id",row.id).neq("mail_status","accepted");
    return "manual_review";
  }
  const lease = new Date(now).toISOString();
  const claimed = await db.from("trackfit_enquiries").update({mail_attempted_at:lease}).eq("id",row.id)
    .in("mail_status",["pending","retry"]).or(`mail_attempted_at.is.null,mail_attempted_at.lt.${new Date(now-120000).toISOString()}`).select("*").maybeSingle();
  if (claimed.error || !claimed.data) return "pending";
  const locked = claimed.data as RecordRow;
  const resend = new Resend(key);
  const content = formatMail(locked);
  const send = async (kind:"internal"|"acknowledgement", to:string, subject:string, text:string, html:string, replyTo:string) => {
    for (let attempt=0; attempt<2; attempt++) {
      try {
        const {data,error} = await resend.emails.send({from:sender,to,subject,text,html,replyTo}, {idempotencyKey:`trackfit/${row.id}/${kind}`});
        if (data?.id) return data.id;
        console.error("trackfit_enquiry_mail_failed",{kind,reason:error?.name ?? "missing-id"});
        if (error?.name === "validation_error") return null;
      } catch { console.error("trackfit_enquiry_mail_transport_failed",{kind}); }
    }
    return null;
  };
  const [internal,acknowledgement] = await Promise.all([
    locked.internal_mail_id ?? send("internal",recipient,content.heading,content.internal,content.internalHtml,locked.email),
    locked.acknowledgement_mail_id ?? send("acknowledgement",locked.email,`TrackFit received your enquiry – ${locked.reference_number}`,content.customer,content.customerHtml,recipient),
  ]);
  const state = internal && acknowledgement ? "accepted" : "retry";
  const {error} = await db.from("trackfit_enquiries").update({internal_mail_id:internal,acknowledgement_mail_id:acknowledgement,mail_status:state})
    .eq("id",row.id).eq("mail_attempted_at",lease);
  if (error) { console.error("trackfit_enquiry_mail_status_failed"); return "pending"; }
  return state;
}

export async function retryEnquiries(db:Database) {
  const result = await db.from("trackfit_enquiries").select("*").in("mail_status",["pending","retry"])
    .or(`mail_attempted_at.is.null,mail_attempted_at.lt.${new Date(Date.now()-120000).toISOString()}`).order("created_at").limit(15);
  if (result.error) throw new Error("TrackFit retry queue unavailable.");
  const deliveries = await Promise.allSettled((result.data as RecordRow[]).map(row => deliver(db,row)));
  await Promise.allSettled([
    db.from("trackfit_enquiry_rate").delete().lt("starts_at",new Date(Date.now()-172800000).toISOString()),
    db.from("trackfit_enquiry_events").delete().lt("event_date",new Date(Date.now()-366*86400000).toISOString().slice(0,10)),
  ]);
  return { processed:deliveries.length, retried:deliveries.filter(v=>v.status==="fulfilled"&&v.value==="accepted").length };
}
