import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { snapshotSchema, type Snapshot } from "./contract";

export type Draft = { iat:number; source:"website" | "chatgpt"; snapshot?:Snapshot };
const aad = Buffer.from("trackfit-enquiry-draft-v1");
export const expiresIn = 60 * 60 * 1000;

function key(secret: string) {
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error("TrackFit enquiry signing secret is missing.");
  return createHash("sha256").update(secret).digest();
}

export function sealDraft(draft: Draft, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm",key(secret),iv);
  cipher.setAAD(aad);
  const result = Buffer.concat([cipher.update(JSON.stringify(draft),"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),result]).toString("base64url");
}

export function openDraft(token: string, secret: string, now = Date.now()): Draft | undefined {
  try {
    if (!/^[a-zA-Z0-9_-]{32,36000}$/.test(token)) return;
    const buffer = Buffer.from(token,"base64url");
    const cipher = createDecipheriv("aes-256-gcm",key(secret),buffer.subarray(0,12));
    cipher.setAAD(aad);
    cipher.setAuthTag(buffer.subarray(12,28));
    const draft = JSON.parse(Buffer.concat([cipher.update(buffer.subarray(28)),cipher.final()]).toString("utf8"));
    if (!Number.isSafeInteger(draft.iat) || now - draft.iat > expiresIn || draft.iat - now > 1000) return;
    if (!["website","chatgpt"].includes(draft.source)) return;
    if (draft.snapshot !== undefined && !snapshotSchema.safeParse(draft.snapshot).success) return;
    return draft;
  } catch { return; }
}
