import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { sealDraft } from "@/lib/enquiries/draft";

const mocked = vi.hoisted(()=>({receive:vi.fn(), event:vi.fn(), admit:vi.fn()}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:()=>({})}));
vi.mock("@/lib/enquiries/service",()=>({
  ...mocked,
  sourceIp:()=>"test-client",
  sameOrigin:(request:Request)=>request.headers.get("origin")==="http://localhost",
  readJson:(request:Request)=>request.json(),
}));
import { POST } from "./route";

const secret="a".repeat(64);
const plan={tool:"bay-window-calculator",inputs:{rightExtension:30,heading:"wave"},estimates:{trackLength:475},assumptions:["2× fullness"]};
const request=(input:object,origin="http://localhost")=>new Request("http://localhost/api/enquiries",{method:"POST",headers:{origin,"Content-Type":"application/json"},body:JSON.stringify(input)});
const makeSubmission=()=>({
  action:"submit",submissionId:"4c5129ac-1c66-4b98-9777-0e6158fe354a",draft:sealDraft({iat:Date.now()-2000,source:"chatgpt",snapshot:plan},secret),
  contact:{fullName:"Synthetic Customer",email:"test@example.test",phone:"+97433123456",country:"QA",city:"Doha",customerType:"Residential",service:"Supply only"},
  consent:true,planConfirmed:true,
});
beforeEach(()=>{
  vi.resetAllMocks();
  vi.stubEnv("TRACKFIT_ENQUIRY_SECRET",secret);
  mocked.admit.mockResolvedValue(true);
  mocked.event.mockResolvedValue(undefined);
});
afterEach(()=>vi.unstubAllEnvs());

describe("POST /api/enquiries",()=>{
  test("restores a website handover without exposing contact data",async ()=>{
    const response=await POST(request({action:"restore",draft:makeSubmission().draft}));
    expect(await response.json()).toEqual({snapshot:plan});
  });
  test("forwards the revised input, stores consent and reports email pending distinctly",async ()=>{
    mocked.receive.mockResolvedValue({kind:"saved",id:"internal-only",reference:"TF-QA-TEST",mail:"retry"});
    const response=await POST(request(makeSubmission()));
    expect(await response.json()).toEqual({received:true,reference:"TF-QA-TEST",emailAccepted:false});
    expect(mocked.receive.mock.calls[0][1]).toMatchObject({source:"chatgpt",snapshot:plan,planConfirmed:true,contact:{country:"QA"}});
  });
  test("retains the same idempotency ID after a lost response",async ()=>{
    const payload=makeSubmission();
    mocked.receive.mockResolvedValue({kind:"saved",reference:"TF-QA-TEST",mail:"accepted",duplicate:true});
    for(let i=0;i<2;i++) expect((await POST(request(payload))).ok).toBe(true);
    expect(mocked.receive.mock.calls.every(([,data])=>data.submissionId===payload.submissionId)).toBe(true);
    expect(mocked.admit.mock.calls.map(([,key])=>key)).toEqual(["submit:test-client","submit:test-client"]);
  });
  test("applies the per-contact limit only when creating an enquiry",async ()=>{
    mocked.admit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    mocked.receive.mockImplementation(async (_db,{admitNew})=>({kind:await admitNew() ? "saved" : "rate-limited"}));
    expect((await POST(request(makeSubmission()))).status).toBe(429);
    expect(mocked.admit.mock.calls.map(([,key])=>key)).toEqual(["submit:test-client","contact:test@example.test"]);
  });
  test("fails closed when persistence fails and never sends a success",async ()=>{
    mocked.receive.mockRejectedValue(new Error("Database unavailable"));
    const response=await POST(request(makeSubmission()));
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("received");
  });
  test("rejects cross-origin submission, invalid email, missing consent and spam",async ()=>{
    expect((await POST(request(makeSubmission(),"https://another.example"))).status).toBe(403);
    const submission=makeSubmission();
    expect((await POST(request({...submission,contact:{...submission.contact,email:"invalid"}}))).status).toBe(422);
    expect((await POST(request({...submission,consent:false}))).status).toBe(422);
    expect((await POST(request({...submission,honeypot:"filled"}))).status).toBe(422);
    mocked.admit.mockResolvedValue(false);
    expect((await POST(request(submission))).status).toBe(429);
    expect(mocked.receive).not.toHaveBeenCalled();
  });
});
