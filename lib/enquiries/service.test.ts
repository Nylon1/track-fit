import { afterEach, expect, test, vi } from "vitest";
import { contactSchema } from "./contract";
import { receive } from "./service";

vi.mock("server-only",()=>({}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:()=>({})}));
afterEach(()=>vi.unstubAllEnvs());

test("replaying a saved enquiry with reordered plan data keeps its receipt and skips the contact quota",async()=>{
  vi.stubEnv("TRACKFIT_ENQUIRY_SECRET","a".repeat(64));
  const contact = contactSchema.parse({fullName:"Test planner",email:"planner@example.test",phone:"+97433123456",country:"QA",city:"Doha",customerType:"Residential",service:"Supply only"});
  const input = {submissionId:"8cecab48-58b0-4fa3-8ab0-89fa4dc999a6",source:"website" as const,contact,planConfirmed:true};
  let saved: Record<string,unknown> | null = null;
  const db = {from:vi.fn(()=>({
    select:()=>({or:()=>({limit:()=>({maybeSingle:async()=>({data:saved})})})}),
    insert:(row:Record<string,unknown>)=>({select:()=>({single:async()=>{
      saved = {...row,id:"test-id",reference_number:"TEST-RECEIPT",mail_status:"accepted"};
      return {data:saved};
    }})}),
    update:()=>({eq:()=>({in:()=>({or:()=>({select:()=>({maybeSingle:async()=>({data:null})})})})})}),
  })),rpc:vi.fn(async()=>({}))} as unknown as Parameters<typeof receive>[0];
  const plan = {tool:"bay-window-calculator",inputs:{heading:"wave",rightExtension:30}};
  await expect(receive(db,{...input,snapshot:plan})).resolves.toMatchObject({kind:"saved",reference:"TEST-RECEIPT"});
  const admitNew = vi.fn(async()=>false);
  const reordered = {tool:plan.tool,inputs:{rightExtension:30,heading:"wave"}};
  await expect(receive(db,{...input,snapshot:reordered,admitNew})).resolves.toMatchObject({kind:"saved",reference:"TEST-RECEIPT",duplicate:true});
  expect(admitNew).not.toHaveBeenCalled();
  await expect(receive(db,{...input,snapshot:{...plan,inputs:{...plan.inputs,rightExtension:25}},admitNew})).resolves.toEqual({kind:"conflict"});
});
