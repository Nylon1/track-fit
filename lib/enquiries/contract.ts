import { z } from "zod";

export const recipient = "enquiries@curtainsuk.com";
export const worldwide = "TrackFit supports curtain track planning worldwide. Through our international supplier and partner network, we can explore local supply and delivery solutions for your project, subject to regional availability.";
export const customerTypes = ["Residential", "Interior designer", "Architect", "Commercial", "Hospitality", "Healthcare", "Curtain retailer", "Trade professional", "Distributor"] as const;
export const services = ["Supply only", "Supply and delivery", "Supply and installation", "Professional measuring", "Technical advice", "Commercial project quotation", "Trade supply", "Distributor partnership"] as const;
export const sourceLabels = { website: "TrackFit – Website", chatgpt: "TrackFit – ChatGPT", uk: "TrackFit – Website" } as const;
const iso = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW";
export const countryCodes = new Set(iso.split(" "));
const englishCountries = new Intl.DisplayNames("en", { type:"region" });
export const countryName = (code: string) => englishCountries.of(code) ?? code;

const singleLine = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[\p{Cc}\u2028\u2029]/u.test(v), "Use a single line.");
const optionalLine = (max: number) => z.union([singleLine(max), z.literal("")]).optional();
export const emailAddress = z.string().trim().max(254).pipe(z.email());
export const internationalPhone = z.string().trim().max(40).regex(/^\+[0-9 ().-]+$/, "Include + and the international dialling code.").transform(value => "+" + value.replace(/\D/g,"")).pipe(z.string().regex(/^\+[1-9][0-9]{6,14}$/, "Enter a valid international telephone number."));
const planValue = z.unknown();
const planFields = z.record(z.string().min(1).max(90),planValue);
export const snapshotSchema = z.strictObject({
  tool: z.string().regex(/^[a-z][a-z0-9_-]{1,79}$/),
  inputs: planFields.optional(),
  estimates: planValue.optional(),
  assumptions: z.array(z.string().max(400)).max(30).optional(),
  outstanding: z.array(z.string().max(400)).max(30).optional(),
}).superRefine((value, ctx) => {
  if (JSON.stringify(value).length > 18000 || !bounded(value,0)) ctx.addIssue({ code:"custom", message:"The project plan exceeds the supported limit." });
});

function bounded(value: unknown, depth: number): boolean {
  if (depth > 7) return false;
  if (value === null || value === undefined || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.length <= 1500;
  if (Array.isArray(value)) return value.length <= 100 && value.every(item => bounded(item,depth+1));
  if (typeof value === "object") return Object.entries(value).length <= 80 && Object.entries(value).every(([key,item]) =>
    key.length <= 90 && !["__proto__","constructor","prototype"].includes(key) && bounded(item,depth+1));
  return false;
}

export const contactSchema = z.strictObject({
  fullName: singleLine(120),
  email: emailAddress,
  phone: internationalPhone,
  country: z.string().regex(/^[A-Z]{2}$/).refine(code => countryCodes.has(code),"Choose a country."),
  city: singleLine(120),
  postcode: optionalLine(25),
  customerType: z.enum(customerTypes),
  service: z.enum(services),
  companyName: optionalLine(160),
  requirements: z.string().trim().max(3000).optional(),
});

export const prepareSchema = z.strictObject({ action:z.literal("prepare"), snapshot:snapshotSchema.optional() });
export const submitSchema = z.strictObject({
  action:z.literal("submit"), draft:z.string().min(32).max(36000),
  submissionId:z.uuid(), contact:contactSchema,
  consent:z.literal(true),
  planConfirmed:z.boolean().optional(),
  honeypot:z.literal("").optional(),
  photos:z.array(z.strictObject({mime:z.enum(["image/jpeg","image/png","image/webp"]),base64:z.string().max(1450000).regex(/^[a-zA-Z0-9+/]+={0,2}$/)})).max(2).optional(),
});
export type Snapshot = z.output<typeof snapshotSchema>;
export type Contact = z.output<typeof contactSchema>;
export type Submission = z.output<typeof submitSchema>;
