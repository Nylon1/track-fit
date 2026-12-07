import { describe, expect, test } from "vitest";
import { contactSchema, snapshotSchema, submitSchema } from "./contract";
import { expiresIn, openDraft, sealDraft } from "./draft";
import { calculateBayRun, calculateCurtainWidth, calculateStack } from "@/lib/tools/planning";

const countryCases = [
  ["GB","+44 20 7946 0123","SW1A 1AA"],["US","+1 202 555 0104","20001"],["CA","+1 416 555 0125","M5V 3L9"],
  ["NL","+31 20 555 0100","1012 AB"],["DE","+49 30 555 0100","10115"],["AE","+971 50 555 0100",""],
  ["SA","+966 50 555 0100","11564"],["QA","+974 3312 3456",""],["AU","+61 2 5550 0100","2000"],
  ["PK","+92 300 5550100","54000"],["IN","+91 98765 01000","110001"],["JP","+81 3 5550 0100","100-0001"],
  ["ZA","+27 21 555 0100","8001"],["BR","+55 11 95550 0100","01000-000"],
];
const contact = { fullName:"森 瑠璃 / زینب",email:"synthetic@example.test",phone:"+44 20 7946 0123",country:"GB",city:"Test city",customerType:"Residential",service:"Supply and delivery",requirements:"نافذة جديدة · cortina" };
const secret = "a".repeat(64);
const at = 1796640000000;
const id = "8cecab48-58b0-4fa3-8ab0-89fa4dc999a6";

describe("worldwide enquiry contract",()=>{
  test.each(countryCases)("accepts %s with its international telephone and optional postcode",(country,phone,postcode)=>{
    const result=contactSchema.parse({...contact,country,phone,postcode});
    expect(result.phone).toMatch(/^\+[1-9]\d{6,14}$/);
    expect(result.fullName).toBe(contact.fullName);
    expect(result.postcode).toBe(postcode);
  });
  test("accepts a project without measurements and rejects missing consent or malformed details",()=>{
    const base={action:"submit",draft:sealDraft({iat:at,source:"website"},secret),submissionId:id,contact,consent:true};
    expect(submitSchema.safeParse(base).success).toBe(true);
    expect(submitSchema.safeParse({...base,consent:false}).success).toBe(false);
    expect(submitSchema.safeParse({...base,honeypot:"filled"}).success).toBe(false);
    for(const overrides of [{email:"not-an-email"},{phone:"020 12345"},{country:"XX"},{fullName:"Synthetic\ncontact"}]) {
      expect(contactSchema.safeParse({...contact,...overrides}).success).toBe(false);
    }
  });
  test("expires, authenticates and preserves the plan across a website handover",()=>{
    const snapshot={tool:"bay-window-calculator",inputs:{heading:"wave",baySections:[100,210,120],leftExtension:15,rightExtension:30}};
    const token=sealDraft({iat:at,source:"chatgpt",snapshot},secret);
    expect(openDraft(token,secret,at+1000)?.snapshot).toEqual(snapshot);
    expect(openDraft(token,"b".repeat(64),at+1000)).toBeUndefined();
    expect(openDraft(token,secret,at+expiresIn+1)).toBeUndefined();
    expect(openDraft(token.slice(0,40)+(token[40]==="a" ? "b" : "a")+token.slice(41),secret,at+1000)).toBeUndefined();
  });
  test("keeps the customer revision and separates estimates",()=>{
    const sections=[100,210,120];
    const initial=calculateBayRun(sections,15,25);
    const revised=calculateBayRun(sections,15,30);
    const width=calculateCurtainWidth(revised.totalTrackLength,2,"pair");
    const stack=calculateStack(revised.totalTrackLength,"wave","medium","pair");
    expect(initial.totalTrackLength).toBe(470);
    expect(revised.totalTrackLength).toBe(475);
    expect(width.totalFinishedWidth).toBe(950);
    expect([stack.leftStack,stack.rightStack,stack.clearOpening]).toEqual([65,65,345]);
    expect(snapshotSchema.safeParse({tool:"bay-window-calculator",inputs:{heading:"wave",rightExtension:30},estimates:{width,stack},assumptions:["2× fullness"]}).success).toBe(true);
  });
});
