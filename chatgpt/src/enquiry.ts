import { z } from "zod";
import { snapshotSchema, submitSchema, type Snapshot } from "../../lib/enquiries/contract";
import { calculatePlan, quoteUrl } from "./planner";
import { planSchema } from "./schema";

export const showSchema = z.strictObject({
  plan:planSchema.optional(),
  snapshot:snapshotSchema.optional().describe("A structured measurement-only snapshot supplied by the planner UI or a matching earlier tool result. No contact details."),
});
export const submitEnquirySchema = submitSchema.omit({action:true});
export const maxEnquiryBody = 3100000;
type EnquiryResponse = {draft?:string;received?:true;reference?:string;emailAccepted?:boolean;error?:string};
export type EnquiryApi = (input:object) => Promise<EnquiryResponse>;

export function makeEnquiryApi(url = process.env.TRACKFIT_ENQUIRY_API, key = process.env.TRACKFIT_GATEWAY_KEY):EnquiryApi {
  return async input => {
    if (!url || !key || !/^[a-f0-9]{64}$/i.test(key)) return {error:"Native enquiry service is temporarily unavailable."};
    try {
      const result = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json","x-trackfit-gateway":key},
        body:JSON.stringify(input),signal:AbortSignal.timeout(25000),redirect:"error"});
      const response = await result.json() as EnquiryResponse;
      return result.ok ? response : {error:response.error ?? "Unable to record your enquiry."};
    } catch { return {error:"Unable to confirm receipt. Retry with the same enquiry or use the website."}; }
  };
}

export async function prepareEnquiry(api:EnquiryApi, input:z.output<typeof showSchema>) {
  let snapshot = input.snapshot;
  if (input.plan) {
    const plan = calculatePlan(input.plan);
    const tool = input.plan.geometry === "bay" || input.plan.baySections ? "bay-window-calculator"
      : input.plan.layers === "double" ? "double-curtain-track-spacing-calculator"
      : input.plan.fabricWidth !== undefined ? "curtain-fabric-calculator"
      : input.plan.openingWidth !== undefined ? "curtain-track-length-calculator"
      : input.plan.measuredDrop !== undefined ? "curtain-drop-calculator"
      : input.plan.obstruction !== undefined || input.plan.wallClearance !== undefined || input.plan.extraClearance !== undefined ? "curtain-track-projection-calculator"
      : "show_track_plan";
    snapshot = {
      tool:snapshot?.tool && snapshot.tool !== "calculate_track_plan" ? snapshot.tool : tool,
      inputs:input.plan,estimates:plan.sections,
      assumptions:plan.notes.filter(note=>note.startsWith("Planning assumptions")||note.includes("preset")),
      outstanding:plan.notes.filter(note=>!note.startsWith("Planning assumptions")&&!note.includes("preset")),
    };
  }
  const payload = await api({action:"prepare",snapshot});
  const handover = payload.draft ? `${quoteUrl}#draft=${encodeURIComponent(payload.draft)}` : quoteUrl;
  if (payload.error) return {view:"enquiry",snapshot,handover,error:payload.error};
  return {view:"enquiry",snapshot,handover,draft:payload.draft};
}

export function isEnquirySnapshot(value:unknown):value is Snapshot { return snapshotSchema.safeParse(value).success; }
