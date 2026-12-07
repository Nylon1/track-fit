import { contactSchema, countryCodes, countryName, customerTypes, services, worldwide, type Contact, type Snapshot } from "./contract";

export type Receipt = { received:true; reference:string; emailAccepted:boolean };
export type Photo = { mime:string; base64:string };
type Payload = { action:"submit"; draft:string; submissionId:string; contact:Contact; planConfirmed:boolean; consent:true; honeypot:string; photos:Photo[] };
type Options = {
  snapshot?:Snapshot;
  draft?:string;
  prepare: () => Promise<string>;
  submit: (payload:Payload) => Promise<Receipt>;
  close?: () => void;
  fallback?: (draft:string) => void;
};

const el = <K extends keyof HTMLElementTagNameMap>(tag:K,text?:string) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
};

export function mountEnquiry(root:HTMLElement, options:Options) {
  const submissionId = crypto.randomUUID();
  let draft = options.draft ?? "";
  let reviewed: Contact | undefined;
  let photos:Photo[] = [];
  const heading = el("h2","Request a Free Quote");
  heading.tabIndex = -1;
  const intro = el("p",worldwide);
  const form = el("form");
  form.className = "enquiry-fields";
  const details = el("div");
  details.className = "enquiry-grid";
  const notice = el("p");
  notice.setAttribute("role","status");
  const review = el("section");
  review.hidden = true;
  review.className = "enquiry-review";
  const plan = el("section");
  plan.className = "enquiry-plan";
  const actions = el("div");
  actions.className = "enquiry-actions";
  const editPlan = el("button","Edit plan");
  editPlan.type = "button";
  editPlan.onclick = () => options.close?.();
  editPlan.hidden = !options.close;
  const savePlan = el("button","Save plan");
  savePlan.type = "button";
  savePlan.onclick = () => {
    if (!options.snapshot) { notice.textContent = "Add measurements in the planner to save a plan."; return; }
    const link = el("a");
    const url = URL.createObjectURL(new Blob([JSON.stringify(options.snapshot,null,2)],{type:"application/json"}));
    link.href = url; link.download = "trackfit-plan.json"; link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  savePlan.hidden = !options.snapshot;
  const continueOnline = el("button","Continue on TrackFit website");
  continueOnline.type = "button";
  continueOnline.hidden = !options.fallback;
  const continueToReview = el("button","Review enquiry");
  continueToReview.type = "submit";
  continueToReview.className = "enquiry-primary";
  actions.append(editPlan,savePlan,continueOnline,continueToReview);
  const downloadFields = [
    ["fullName","Full name","text","name"],["email","Email address","email","email"],
    ["phone","International telephone","tel","tel"],["city","City or town","text","address-level2"],
    ["postcode","Postcode or ZIP, if applicable","text","postal-code"],["companyName","Company name (optional)","text","organization"],
  ] as const;
  for (const [name,label,type,autocomplete] of downloadFields) {
    const container = el("label",label);
    const field = el("input");
    field.name=name; field.type=type; field.autocomplete=autocomplete;
    field.required = !["postcode","companyName"].includes(name);
    field.maxLength = name === "email" ? 254 : name === "phone" ? 40 : name === "postcode" ? 25 : 120;
    field.dir = "auto";
    if (name === "phone") field.placeholder = "+ international dialling code";
    container.append(field);
    details.append(container);
  }
  function select(name:string,label:string,entries: [string,string][]) {
    const container = el("label",label);
    const input = el("select"); input.name=name; input.required=true;
    input.append(new Option("Choose…",""),...entries.map(([value,title]) => new Option(title,value)));
    container.append(input); details.append(container);
  }
  select("country","Country",[...countryCodes].map(code => [code,countryName(code)] as [string,string]).sort((a,b)=>a[1].localeCompare(b[1])));
  select("customerType","Customer type",customerTypes.map(value => [value,value]));
  select("service","Service required",services.map(value => [value,value]));
  const terms = el("label","Additional requirements (optional)");
  const requirements = el("textarea");
  requirements.name = "requirements"; requirements.dir = "auto"; requirements.maxLength=3000; requirements.rows=4;
  terms.append(requirements);
  const attachments = el("label","Project photographs (optional)");
  const files = el("input"); files.type="file"; files.multiple=true; files.accept="image/jpeg,image/png,image/webp";
  attachments.append(files,el("small","Up to two JPG, PNG or WebP images, 1 MB each. Keep people and identifying details out of photos."));
  const trap = el("label","Leave this field blank");
  const honey = el("input"); honey.name="addressWebsite"; honey.tabIndex=-1; honey.autocomplete="off";
  trap.hidden=true; trap.append(honey);
  const check = el("label","My entered measurements and selections are correct for planning.");
  const confirmPlan = el("input"); confirmPlan.type="checkbox"; check.prepend(confirmPlan);
  const consentLabel = el("label","I agree that TrackFit and CurtainsUK can use the information I submit to review and reply to this enquiry.");
  const consent = el("input"); consent.type="checkbox"; consentLabel.prepend(consent);
  const privacy = el("a","Privacy policy");
  privacy.href="https://www.curtaintrackfitters.com/privacy"; privacy.target="_blank"; privacy.rel="noreferrer";
  const photoNotice = el("p","Healthcare projects should contain building and curtain details only. Do not include patient information.");

  const planTitle = el("h3","Project plan");
  plan.append(planTitle);
  if (options.snapshot) {
    const position = el("p","Entered measurements are listed separately from estimated results and assumptions.");
    const planData = el("details");
    planData.open = true;
    const readable = (key:string) => key.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[_-]/g," ").replace(/^./,x=>x.toUpperCase());
    const render = (value:unknown):string => {
      if (Array.isArray(value)) return value.map(render).join(", ");
      if (value && typeof value === "object" && "value" in value && "unit" in value) return `${value.value} ${value.unit}`;
      if (value && typeof value === "object") return Object.entries(value).map(([k,v]) => `${readable(k)}: ${render(v)}`).join("\n");
      return String(value ?? "Unknown");
    };
    planData.append(el("summary","Measurements and results"),el("pre",[
      "Provided measurements and choices",render(options.snapshot.inputs ?? {}),"Planning estimates",render(options.snapshot.estimates ?? {}),
      "Assumptions and fitting checks",...(options.snapshot.assumptions ?? []),...(options.snapshot.outstanding ?? []),
    ].join("\n")));
    plan.append(position,planData,check);
  } else plan.append(el("p","Measurements are optional. Our team can discuss what is needed."));

  const editContact = el("button","Edit details");
  editContact.type="button";
  const send = el("button","Submit Enquiry");
  send.type="button"; send.className="enquiry-primary";
  const preview = el("dl");
  const reviewHeading = el("h3","Review your enquiry");
  reviewHeading.tabIndex = -1;
  const secondary = el("div"); secondary.className="enquiry-actions"; secondary.append(editContact,send);
  review.append(reviewHeading,preview,consentLabel,privacy,secondary);
  form.append(details,terms,photosSection(attachments,photoNotice),trap,actions);
  root.replaceChildren(heading,intro,plan,form,review,notice);
  heading.focus({preventScroll:true});

  async function ensureDraft() {
    if (!draft) draft = await options.prepare();
    return draft;
  }

  continueOnline.onclick = async () => {
    try { options.fallback?.(await ensureDraft()); }
    catch { notice.textContent="The website handover could not open. Please try again."; }
  };
  void ensureDraft().catch(() => { notice.textContent="The enquiry service is temporarily unavailable. Try the website handover or try again."; });

  form.onsubmit = async event => {
    event.preventDefault();
    const entries = Object.fromEntries(new FormData(form).entries());
    delete entries.addressWebsite;
    const parsed = contactSchema.safeParse(entries);
    if (!parsed.success) {
      notice.textContent=parsed.error.issues[0]?.message ?? "Check the contact fields.";
      return;
    }
    if (honey.value) return;
    const list = Array.from(files.files ?? []);
    if (list.length > 2 || list.some(file => file.size > 1048576 || !["image/jpeg","image/png","image/webp"].includes(file.type))) {
      notice.textContent="Choose up to two supported photographs of 1 MB each.";
      return;
    }
    continueToReview.disabled = true;
    try {
      photos = await Promise.all(list.map(file => new Promise<Photo>((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve({mime:file.type,base64:String(reader.result).split(",")[1] ?? ""});
        reader.onerror = reject; reader.readAsDataURL(file);
      })));
      reviewed = parsed.data;
      const labels = [["Name",reviewed.fullName],["Email",reviewed.email],["Telephone",reviewed.phone],["Location",[reviewed.city,reviewed.postcode,countryName(reviewed.country)].filter(Boolean).join(", ")],["Type",reviewed.customerType],["Service",reviewed.service],["Company",reviewed.companyName],["Notes",reviewed.requirements],["Photographs",String(photos.length)]];
      preview.replaceChildren(...labels.filter(([,value])=>value).flatMap(([label,value])=>{
        const description=el("dd",value); description.dir="auto"; return [el("dt",label),description];
      }));
      form.hidden=true; review.hidden=false; consent.checked=false; notice.textContent="";
      reviewHeading.focus();
    } catch { notice.textContent="The photographs could not be read."; }
    finally { continueToReview.disabled=false; }
  };
  editContact.onclick = () => {
    form.hidden=false; review.hidden=true; notice.textContent="";
    (form.elements.namedItem("fullName") as HTMLInputElement | null)?.focus();
  };
  send.onclick = async () => {
    if (!consent.checked || !reviewed) { notice.textContent="Confirm permission before submitting."; consent.focus(); return; }
    send.disabled=true; editContact.disabled=true; notice.textContent="Recording your enquiry…";
    try {
      const receipt = await options.submit({action:"submit",draft:await ensureDraft(),submissionId,
        contact:reviewed,consent:true,planConfirmed:confirmPlan.checked,honeypot:honey.value,photos});
      if (!receipt.received) throw new Error("The enquiry could not be recorded.");
      const success=el("h2","Enquiry received"); success.tabIndex=-1;
      root.replaceChildren(success,el("p",`Reference: ${receipt.reference}`),
        el("p",receipt.emailAccepted ? "Your enquiry is recorded and the acknowledgement was accepted for delivery." : "Your enquiry is recorded. Email delivery is pending."),editPlan);
      success.focus();
    } catch (error) {
      notice.textContent=error instanceof Error ? error.message : "Unable to record this enquiry. Try again.";
      if (options.fallback) { secondary.append(continueOnline); continueOnline.hidden=false; }
    } finally { send.disabled=false; editContact.disabled=false; }
  };
}

function photosSection(label:HTMLElement, notice:HTMLElement) {
  const block=el("div"); block.append(label,notice); return block;
}
