import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emailAddress, internationalPhone } from "@/lib/enquiries/contract";
import { admit, readJson, receive, sameOrigin, sourceIp } from "@/lib/enquiries/service";

export const runtime = "nodejs";
export const maxDuration = 45;
const imagePath = /^\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpe?g|png|webp)$/i;
const label = z.string().trim().min(1).max(120);
const schema = z.object({
  clientSubmissionId:z.uuid(), consent:z.literal(true), postcode:label,
  property:label, trackType:label, quantity:label,
  contact:z.object({
    fullName:label.refine(value => !/[\p{Cc}\u2028\u2029]/u.test(value)),
    email:emailAddress,
    phone:z.string().trim().transform(phone => /^0/.test(phone) ? "+44"+phone.slice(1) : phone.replace(/^00/,"+")).pipe(internationalPhone),
    preferredContact:z.enum(["phone","email","either"]), contactWindow:label.optional(), notes:z.string().max(3000).optional(),
  }),
  photos:z.array(z.object({ path:z.string().regex(imagePath), fileName:label, contentType:z.enum(["image/jpeg","image/png","image/webp"]),size:z.number().min(0).max(6291456) })).max(8).optional(),
  utmSource:z.string().max(200).optional(),utmMedium:z.string().max(200).optional(),utmCampaign:z.string().max(200).optional(),
});

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({success:false,error:"Request origin is unsupported."},{status:403});
  let body:unknown;
  try { body = await readJson(request,32000); }
  catch { return Response.json({success:false,error:"Check the enquiry details."},{status:400}); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({success:false,error:"Check contact details and confirm permission before submitting."},{status:422});
  const input = parsed.data;
  const type = input.property === "commercial" ? "Commercial" : input.property === "hotel" ? "Hospitality" : "Residential";
  try {
    const db = createSupabaseAdminClient();
    if (!await admit(db,`legacy:${sourceIp(request)}`,15)) return Response.json({success:false,error:"Too many requests. Try again later."},{status:429});
    const result = await receive(db,{
      submissionId:input.clientSubmissionId,source:"uk",planConfirmed:false,previousPhotos:input.photos,
      contact:{fullName:input.contact.fullName,email:input.contact.email,phone:input.contact.phone,country:"GB",city:"",
        postcode:input.postcode.toUpperCase(),customerType:type,service:"Supply and installation",
        requirements:[input.contact.contactWindow ? `Preferred contact window: ${input.contact.contactWindow}` : "",input.contact.notes].filter(Boolean).join("\n")},
      snapshot:{tool:"uk-installation-quote",inputs:{trackType:input.trackType,trackQuantity:input.quantity,property:input.property}},
      attribution:{property:input.property,track:input.trackType,quantity:input.quantity,preference:input.contact.preferredContact,
        utmSource:input.utmSource,utmMedium:input.utmMedium,utmCampaign:input.utmCampaign},
    });
    if (result.kind !== "saved") return Response.json({success:false,error:"This request needs a new submission."},{status:409});
    return Response.json({success:true,enquiryId:result.id,referenceNumber:result.reference,emailSent:result.mail === "accepted"});
  } catch {
    return Response.json({success:false,error:"Your enquiry could not be saved. Please try again."},{status:503});
  }
}
