import { App } from "@modelcontextprotocol/ext-apps";
import type { Result } from "./planner";
import type { Measure } from "./schema";
import type { Snapshot } from "../../lib/enquiries/contract";
import { mountEnquiry, type Receipt } from "../../lib/enquiries/form";

type InputUnit = "mm" | "cm" | "m" | "in" | "ft";
const unitScale = { mm: 0.1, cm: 1, m: 100, in: 2.54, ft: 30.48 };
type Input = Record<string, unknown>;
type Option = readonly [string, string];
type Field = {
  key: string; label: string; format: "length" | "list" | "count" | "choice" | "boolean";
  options?: readonly Option[]; hint?: string; initial?: string; when?: readonly [string, string];
};
const length = (key: string, label: string, hint?: string): Field => ({ key, label, format: "length", hint });
const count = (key: string, label: string): Field => ({ key, label, format: "count" });
const choice = (key: string, label: string, options: readonly Option[], initial?: string): Field => ({ key, label, format: "choice", options, initial });
const list = (key: string, label: string, hint: string): Field => ({ key, label, format: "list", hint });
const check = (key: string, label: string): Field => ({ key, label, format: "boolean" });
const headings = [["pencil","Pencil pleat"],["double-pinch","Double pinch"],["triple-pinch","Triple pinch"],["wave","Wave"],["eyelet","Eyelet"]] as const;
const mounting = [["ceiling","Ceiling mounted"],["wall","Wall mounted"],["unsure","Unsure"]] as const;
const layers = [["single","Single track"],["double","Double track"]] as const;
const shapes = [["straight","Straight track"],["bay","Bay"],["curved","Curved"]] as const;
const verify = [["yes","Confirmed"],["no","Outstanding"],["unsure","Unsure"]] as const;

const modes = {
  plan: {
    label: "Measure & plan", title: "Your measurements", tool: "calculate_track_plan",
    main: [
      choice("geometry","Layout",[["straight","Straight"],["bay","Bay window"]],"straight"),
      { ...length("openingWidth","Window or door opening"), when: ["geometry","straight"] },
      { ...list("baySections","Bay sections","Enter 2 to 9 lengths in order, separated by commas. Measure along the intended fixing line."), when: ["geometry","bay"] },
      length("existingTrack","Existing track or pole","Enter the full installed run if known."),
      choice("heading","Curtain heading",headings), choice("layers","Track arrangement",layers),
      length("measuredDrop","Measured drop","Measure to the floor or sill before allowing for the finished hem."),
    ],
    advanced: [
      choice("window","Opening type",[["standard","Standard"],["patio","Patio or sliding doors"],["bifold","Bifold doors"],["corner","Corner"],["unsure","Unsure"]]),
      choice("extensions","Extension preset",[["standard","Standard"],["better","More stack-back"],["maximum","Maximum coverage"],["custom","Custom"]]),
      length("leftExtension","Left extension"), length("rightExtension","Right extension"),
      choice("mounting","Mounting position",mounting),
      choice("opening","Curtain opening",[["pair","Centre-opening pair"],["single-left","Single curtain, stacks left"],["single-right","Single curtain, stacks right"]]),
      choice("bulk","Fabric bulk",[["light","Light"],["medium","Medium"],["heavy","Heavy"]]), count("fullness","Fullness multiplier"),
      choice("measuringFrom","Measure drop from",[["ceiling","Ceiling"],["ceiling-track","Ceiling track"],["wall-track","Wall track"],["pole","Pole"]]),
      choice("finish","Hem finish",[["touch-floor","Touch the floor"],["hover-10","10 mm above floor"],["hover-15","15 mm above floor"],["break","Break on the floor"],["sill","At the sill"],["below-sill","Below sill"],["custom","Custom adjustment"]]),
      { ...length("dropAdjustment","Signed hem adjustment","Use a negative value to shorten the drop."), when: ["finish","custom"] },
      length("fabricWidth","Usable fabric width"), length("repeat","Vertical pattern repeat"), length("hemAllowance","Fabric allowance per cut"),
      length("obstruction","Obstruction depth","Measure the furthest projection of a handle, sill or radiator."),
      length("wallClearance","Wall clearance"), length("extraClearance","Extra clearance"),
      { ...choice("rearLayer","Rear curtain layer",[["voile","Voile or sheer"],["light-curtain","Light curtain"],["blackout-lining","Separate blackout"]]), when: ["layers","double"] },
    ],
  },
  type: {
    label: "Track type", title: "Find a track family", tool: "choose_track_type",
    main: [
      choice("opening","Opening",[["standard-window","Standard window"],["patio-doors","Patio doors"],["bifold-doors","Bifold doors"],["bay-window","Bay"],["corner-window","Corner"],["room-divider","Room divider"]],"standard-window"),
      choice("mounting","Mounting",mounting), choice("heading","Heading",headings),
      choice("load","Curtain load",[["light","Light"],["standard","Standard"],["heavy","Heavy"]]), choice("layers","Track arrangement",layers),
    ],
  },
  fixing: {
    label: "Fixings", title: "Assess the fixing surface", tool: "assess_track_fixing",
    main: [
      choice("surface","Structural surface",[["unknown","Unknown"],["solid-masonry","Brick or block"],["timber","Timber"],["plasterboard-stud","Plasterboard with timber"],["plasterboard-hollow","Hollow plasterboard"],["concrete","Concrete"]],"unknown"),
      choice("mounting","Mounting",mounting,"unsure"), choice("shape","Track shape",shapes,"straight"),
      choice("load","Curtain load",[["unknown","Unknown"],["light","Light"],["medium","Standard"],["heavy","Heavy"]],"unknown"),
      check("supportConfirmed","I have confirmed the structural surface at the intended fixing line."),
    ],
  },
  brackets: {
    label: "Brackets", title: "Draft bracket positions", tool: "plan_track_brackets",
    main: [
      choice("shape","Track shape",shapes,"straight"), length("trackLength","Full track length"),
      length("endOffset","End offset"), length("maxSpacing","Maximum bracket spacing"),
      list("joinPositions","Joins from the left end","Leave blank for continuous stock. Separate multiple measurements with commas."),
      check("manufacturerLimitsChecked","I have checked spacing and end offsets against the exact track specification."),
    ],
  },
  cuts: {
    label: "Cutting", title: "Plan straight stock cuts", tool: "plan_track_cuts",
    main: [
      length("stockLength","Stock length"), length("cutAllowance","Cutting allowance"),
      list("pieces","Required lengths × quantity","One entry per line, for example 120 x 2. Use the selected units for lengths."),
      check("straightUnbent","The pieces use straight, unbent stock."),
    ],
  },
  healthcare: {
    label: "Healthcare", title: "Prepare a screening brief", tool: "prepare_healthcare_track_brief",
    main: [
      choice("layout","Layout",[["straight","Straight"],["l-shape","L-shaped"],["u-shape","U-shaped"],["connected-cubicles","Connected cubicles"],["custom","Three-section custom"]],"straight"),
      count("quantity","Number of rooms or cubicles"), length("lengthA","Section A"), length("lengthB","Section B"), length("lengthC","Section C"),
    ],
    advanced: [
      choice("ceilingKnown","Ceiling construction",verify), choice("supportConfirmed","Structural support",verify),
      choice("suspensionKnown","Direct fixing or suspension",verify), choice("loadKnown","Curtain weight or specification",verify),
      choice("fireEvidence","Fire evidence",verify), choice("infectionControl","Infection-control review",verify), choice("drawingsAvailable","Current drawings",verify),
    ],
  },
  motor: {
    label:"Motorised",title:"Record motorised requirements",tool:"capture_motorised_track_requirements",
    main:[
      length("trackLength","Full track run"),choice("shape","Track shape",shapes),choice("mounting","Mounting",mounting),
      choice("heading","Heading",headings),choice("layers","Track arrangement",layers),count("bends","Number of bends"),
      count("curtainWeightKg","Moving curtain weight (kg)"),
      choice("power","Power preference",[["mains","Mains"],["battery","Battery"],["unsure","Unsure"]]),
      choice("control","Control preference",[["remote","Remote"],["app","App"],["automation","Building automation"],["unsure","Unsure"]]),
    ],
  },
} satisfies Record<string,{label:string; title:string; tool:string; main:Field[]; advanced?:Field[]}>;

type Mode = keyof typeof modes;
const form = document.querySelector<HTMLFormElement>("#planner")!;
const modeList = document.querySelector<HTMLElement>("#mode-list")!;
const fields = document.querySelector<HTMLElement>("#fields")!;
const results = document.querySelector<HTMLElement>("#results")!;
const status = document.querySelector<HTMLElement>("#status")!;
const units = document.querySelector<HTMLSelectElement>("#units")!;
const calculate = document.querySelector<HTMLButtonElement>("#calculate")!;
const expand = document.querySelector<HTMLButtonElement>("#expand")!;
const quote = "https://www.curtaintrackfitters.com/enquire";
const motor = "https://www.curtaintrackfitters.com/motorised-curtain-tracks";
const browserPreview = Boolean(document.querySelector('meta[name="trackfit-browser-preview"]'));
const app = browserPreview ? undefined : new App({ name: "TrackFit Curtain Track Planner", version: "0.1.0" });
const values = new Map<Mode, Input>();
const outcomes = new Map<Mode, Result>();
let active: Mode = "plan";
let unit: InputUnit = "cm";
let display: "inline" | "fullscreen" = "inline";
let advancedOpen = false;
let revision = 0;
let dirty = false;
let contextTimer: number;
const enquiryPanel=document.querySelector<HTMLElement>("#enquiry-panel")!;
const plannerPanel=document.querySelector<HTMLElement>("#planner-panel")!;
type EnquiryState = {view:"enquiry";snapshot?:Snapshot;draft?:string;handover?:string;error?:string};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = "") {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function measureText(value: unknown) {
  if (typeof value === "number") return displayNumber(value / unitScale[unit]);
  if (!value || typeof value !== "object") return "";
  const measure = value as Exclude<Measure, number>;
  return displayNumber(measure.value * unitScale[measure.unit] / unitScale[unit]);
}
function displayNumber(value: number) { return Number(value.toFixed(6)).toString(); }

function config() {
  return modes[active] as { label:string; title:string; tool:string; main:Field[]; advanced?:Field[] };
}
function fieldControl(field: Field, prior: Input) {
  const label = element("label", "", field.format === "boolean" ? "check wide" : `field${field.format === "list" ? " wide" : ""}`);
  label.dataset.field = field.key;
  const current = prior[field.key];
  let node: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  if (field.format === "choice") {
    node = element("select");
    if (!field.initial) node.add(new Option("Select if known", ""));
    field.options?.forEach(([value, text]) => (node as HTMLSelectElement).add(new Option(text, value)));
    node.value = String(current ?? field.initial ?? "");
  } else if (field.format === "list") {
    node = element("textarea");
    node.rows = 2;
    if (Array.isArray(current)) node.value = field.key === "pieces"
      ? current.map(p => `${measureText(p.length)} x ${p.quantity}`).join("\n")
      : current.map(measureText).join(", ");
  } else {
    node = element("input");
    node.type = field.format === "boolean" ? "checkbox" : "number";
    if (field.format === "boolean") node.checked = current === true;
    else {
      node.step = "any";
      node.inputMode = "decimal";
      node.value = field.format === "length" ? measureText(current) : String(current ?? "");
    }
  }
  const title = element("span", field.label + (field.format === "length" ? ` (${unit})` : ""));
  title.id = `label-${field.key}`;
  node.setAttribute("aria-labelledby",title.id);
  node.name = field.key;
  if (field.format === "boolean") label.append(node,title); else label.append(title,node);
  if (field.hint) {
    const hint = element("small",field.hint);
    hint.id = `hint-${field.key}`;
    node.setAttribute("aria-describedby",hint.id);
    label.append(hint);
  }
  return label;
}

function toggleFields() {
  const all = [...config().main, ...(config().advanced ?? [])];
  for (const field of all) {
    if (!field.when) continue;
    const control = form.elements.namedItem(field.when[0]) as HTMLSelectElement;
    const wrapper = fields.querySelector<HTMLElement>(`[data-field="${field.key}"]`)!;
    wrapper.hidden = control.value !== field.when[1];
  }
}

function renderForm() {
  const { title, main, advanced } = config();
  document.querySelector("#form-title")!.textContent = title;
  document.querySelector<HTMLElement>("#units-label")!.hidden = ["type","fixing"].includes(active);
  units.value = unit;
  const prior = values.get(active) ?? {};
  const grid = element("div","","field-grid");
  grid.append(...main.map(f => fieldControl(f, prior)));
  fields.replaceChildren(grid);
  if (advanced) {
    const more = element("details");
    more.open = active === "plan" ? advancedOpen : false;
    more.addEventListener("toggle", () => { if (active === "plan" && more.isConnected) advancedOpen = more.open; });
    const extra = element("div","","field-grid");
    extra.append(...advanced.map(f => fieldControl(f, prior)));
    more.append(element("summary", active === "healthcare" ? "Project requirements" : "Extensions, fabric and clearances"), extra);
    fields.append(more);
  }
  for (const button of modeList.querySelectorAll<HTMLButtonElement>("button")) button.setAttribute("aria-pressed", String(button.dataset.mode === active));
  toggleFields();
}

function input(includeHidden = false): Input {
  const all = [...config().main, ...(config().advanced ?? [])];
  const payload: Input = {};
  for (const field of all) {
    const control = form.elements.namedItem(field.key) as HTMLInputElement;
    if (!includeHidden && control.closest<HTMLElement>("[data-field]")?.hidden) continue;
    const value = control.value.trim();
    if (control.validity.badInput) throw new Error(`Check ${field.label.toLowerCase()}.`);
    if (field.format === "boolean") { payload[field.key] = control.checked; continue; }
    if (!value) continue;
    const measure = (part: string) => {
      const amount = Number(part.trim());
      if (!part.trim() || !Number.isFinite(amount)) throw new Error(`Enter a number for ${field.label.toLowerCase()}.`);
      return { value: amount, unit };
    };
    if (field.format === "length") payload[field.key] = measure(value);
    if (field.format === "count") payload[field.key] = measure(value).value;
    if (field.format === "choice") payload[field.key] = value;
    if (field.format === "list") payload[field.key] = field.key === "pieces"
      ? value.split(/[,\n]/).map(part => {
        const [item, quantity = "1", extra] = part.split(/[x×]/i);
        if (extra !== undefined) throw new Error("Use one length and quantity per cut-list entry.");
        return { length: measure(item), quantity: measure(quantity).value };
      })
      : value.split(/[,\n]/).map(measure);
  }
  return payload;
}

function diagram(spec: NonNullable<Result["diagram"]>) {
  const figure = element("figure", "", "diagram");
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 340 96");
  svg.setAttribute("aria-hidden","true");
  const paths = {
    straight: ["M18 40H322 M18 30V50 M322 30V50", "M70 50V76H270V50"],
    bay: ["M18 70H53L100 27H240L287 70H322", "M53 78L100 39H240L287 78"],
    double: ["M45 32H295 M45 62H295 M30 32V62", "M58 20H282 M58 74H282"],
  };
  paths[spec.kind].forEach((shape, index) => {
    const path = document.createElementNS(svg.namespaceURI,"path");
    path.setAttribute("d",shape); path.setAttribute("fill","none");
    path.setAttribute("stroke","currentColor"); path.setAttribute("stroke-width",index ? "2" : "4");
    path.setAttribute("stroke-linecap","round"); path.setAttribute("stroke-linejoin","round");
    if (index) path.setAttribute("opacity",".55");
    svg.append(path);
  });
  figure.append(svg,element("figcaption",`${spec.label} · ${spec.segments.join(" / ")} · Schematic`));
  return figure;
}

function renderResult(result?: Result) {
  results.replaceChildren();
  if (!result) {
    results.append(element("h2","Your plan"), element("p", "Add the measurements you know. You can change them and recalculate at any time.", "empty"));
    return;
  }
  const header = element("div", "", "result-header");
  header.append(element("h2", result.title),element("span", { estimate:"Planning estimate", "fitter-review":"Fitter review", "needs-input":"Check inputs" }[result.status], "status-badge"));
  results.append(header);
  if (result.diagram) results.append(diagram(result.diagram));
  for (const section of result.sections) {
    const block = element("div","","result-section");
    const list = element("dl");
    for (const item of section.rows) {
      const row = element("div");
      row.append(element("dt",item.label),element("dd",item.value));
      list.append(row);
    }
    block.append(element("h3",section.title),list);
    results.append(block);
  }
  if (result.notes.length) {
    const notes = element("ul");
    notes.append(...result.notes.map(text => element("li",text)));
    results.append(notes);
  }
  if (result.sections.length || result.status === "fitter-review") {
    const copy = element("button","Copy plan","secondary");
    copy.type = "button"; copy.id = "copy";
    copy.onclick = async () => {
      const text = [result.title, ...result.sections.flatMap(section => [section.title, ...section.rows.map(row => `${row.label}: ${row.value}`)]), ...result.notes].join("\n");
      try { await navigator.clipboard.writeText(text); copy.textContent = "Plan copied"; }
      catch {
        const fallback = element("textarea");
        fallback.value = text; fallback.readOnly = true;
        fallback.setAttribute("aria-label","Copyable plan summary");
        results.append(fallback); fallback.select();
      }
    };
    results.append(copy);
  }
}

for (const [mode, item] of Object.entries(modes)) {
  const button = element("button",item.label,"tab");
  button.dataset.mode = mode; button.type = "button";
  button.onclick = () => {
    if (mode === active) return;
    try { values.set(active,input(true)); } catch (error) { status.textContent = (error as Error).message; return; }
    active = mode as Mode;
    revision++; dirty = false; calculate.disabled = false; status.textContent = "";
    renderForm(); renderResult(outcomes.get(active));
  };
  modeList.append(button);
}
renderForm();
renderResult();
units.onchange = () => {
  try {
    values.set(active,input(true));
    unit = units.value as InputUnit;
    renderForm();
  } catch (error) {
    units.value = unit;
    status.textContent = (error as Error).message;
  }
};
fields.oninput = () => {
  dirty = true;
  if (outcomes.has(active)) status.textContent = "Measurements changed. Recalculate to update the plan.";
  toggleFields();
  if (app && active === "plan") {
    clearTimeout(contextTimer);
    contextTimer=window.setTimeout(()=>{
      if (active !== "plan") return;
      try { void app.updateModelContext({structuredContent:{trackfitPlan:input(),state:"Latest edited planner measurements, not yet confirmed for manufacture"}}).catch(()=>{}); }
      catch {}
    },350);
  }
};
form.onsubmit = async event => {
  event.preventDefault();
  const mode = active;
  const request = ++revision;
  try {
    const payload = input();
    values.set(mode,input(true));
    calculate.disabled = true;
    dirty = false;
    status.textContent = "Calculating…";
    const tool = config().tool;
    let result: Result;
    if (app) {
      const response = await app.callServerTool({ name:tool, arguments:payload });
      if (response.isError || !response.structuredContent) throw new Error("Check the measurements and try again.");
      result = response.structuredContent as Result;
    } else {
      const base = location.pathname.endsWith("/") ? location.pathname : location.pathname + "/";
      const response = await fetch(base + "calculate", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ tool,input:payload }) });
      if (!response.ok) throw new Error("TrackFit is temporarily unavailable. Try again.");
      result = await response.json();
    }
    if (request !== revision) return;
    outcomes.set(mode,result);
    renderResult(result);
    status.textContent = dirty ? "Measurements changed. Recalculate to update the plan." : "";
    if (mode === "plan" && app && !dirty) void app.updateModelContext({
      structuredContent:{ trackfitPlan:payload, trackfitResult:result },
    }).catch(() => {});
  } catch (error) {
    if (request === revision) status.textContent = (error as Error).message;
  } finally {
    if (request === revision) calculate.disabled = false;
  }
};
const open = (url: string) => {
  if (app) void app.openLink({ url }).then(result => {
    if (result.isError) status.textContent = `Visit ${url}`;
  }).catch(() => { status.textContent = `Visit ${url}`; });
  else window.open(url,"_blank","noopener,noreferrer");
};
async function requestTool<T>(tool:string, payload:Input):Promise<T> {
  if (app) {
    const result=await app.callServerTool({name:tool,arguments:payload});
    const data=result.structuredContent as T & {error?:string;view?:string;draft?:string};
    if (!data || result.isError) throw new Error(data?.error || "The request could not be confirmed.");
    if (data.view === "enquiry" && typeof result._meta?.draft === "string") data.draft=result._meta.draft;
    return data;
  }
  const base=location.pathname.endsWith("/") ? location.pathname : location.pathname+"/";
  const response=await fetch(base+"calculate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tool,input:payload})});
  const value=await response.json();
  if (!response.ok || (!value.view && value.error)) throw new Error(value.error || "The request could not be confirmed.");
  return value;
}

function displayEnquiry(state:EnquiryState, fresh:() => Promise<EnquiryState>) {
  plannerPanel.hidden=true;
  enquiryPanel.hidden=false;
  mountEnquiry(enquiryPanel,{
    snapshot:state.snapshot,draft:state.draft ?? draftFromLink(state.handover),
    prepare:async ()=>{
      const result=await fresh();
      const draft=result.draft ?? draftFromLink(result.handover);
      if (!draft) throw new Error(result.error || "The enquiry draft could not be prepared.");
      return draft;
    },
    submit:({draft,submissionId,contact,planConfirmed,consent,honeypot,photos})=>
      requestTool<Receipt>("submit_enquiry",{draft,submissionId,contact,planConfirmed,consent,honeypot,photos}),
    fallback:draft=>open(quote+"#draft="+encodeURIComponent(draft)),
    close:()=>{enquiryPanel.hidden=true; plannerPanel.hidden=false; document.querySelector<HTMLButtonElement>("#quote")?.focus();},
  });
}

function draftFromLink(link?:string) {
  if (!link) return;
  return new URLSearchParams(new URL(link,quote).hash.slice(1)).get("draft") ?? undefined;
}

document.querySelector<HTMLButtonElement>("#quote")!.onclick=async () => {
  const button=document.querySelector<HTMLButtonElement>("#quote")!;
  try {
    button.disabled=true;
    const latest=input();
    const tool=config().tool;
    const planMode=active === "plan";
    let snapshot:Snapshot;
    if (planMode) snapshot={tool,inputs:latest};
    else {
      const computed=await requestTool<Result>(tool,latest);
      snapshot={tool,inputs:latest,estimates:computed.sections,outstanding:computed.notes};
    }
    const request=()=>requestTool<EnquiryState>("show_enquiry_form",planMode ? {snapshot,plan:latest} : {snapshot});
    const state=await request();
    displayEnquiry(state,request);
  } catch (error) { status.textContent=(error as Error).message; }
  finally {button.disabled=false;}
};
document.querySelector<HTMLButtonElement>("#motorised")!.onclick = () => open(motor);

if (app) {
  app.ontoolresult = response => {
    const detail=response.structuredContent as EnquiryState|undefined;
    if (detail?.view === "enquiry") {
      displayEnquiry({...detail,draft:typeof response._meta?.draft === "string" ? response._meta.draft : undefined},
        ()=>requestTool<EnquiryState>("show_enquiry_form",{snapshot:detail.snapshot}));
      return;
    }
    const result = response.structuredContent as Result | undefined;
    if (!result?.inputs) return;
    const data = { ...result.inputs } as Input;
    if (!data.geometry && data.baySections) data.geometry = "bay";
    values.set("plan",data); outcomes.set("plan",result);
    if (active === "plan") { renderForm(); renderResult(result); }
  };
  function setHost(context: ReturnType<App["getHostContext"]>) {
    if (!context) return;
    if (context.theme) document.documentElement.dataset.theme = context.theme;
    if (context.displayMode === "inline" || context.displayMode === "fullscreen") display = context.displayMode;
    if (context.availableDisplayModes) expand.hidden = !context.availableDisplayModes.includes("fullscreen");
    expand.textContent = display === "inline" ? "Expand plan" : "Return to chat";
  }
  app.onhostcontextchanged = setHost;
  void app.connect().then(() => setHost(app.getHostContext())).catch(() => { status.textContent = "TrackFit could not connect to this host."; });
  expand.onclick = async () => {
    try {
      const next = await app.requestDisplayMode({ mode:display === "inline" ? "fullscreen" : "inline" });
      if (next.mode !== "pip") setHost({ displayMode:next.mode });
    } catch { status.textContent = "This host does not support changing the plan size."; }
  };
}
