import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { catalogue, createGateway, resourceUri } from "../dist/app.mjs";

const run = (tool, input) => catalogue[tool].run(input);
const plan = input => run("calculate_track_plan", input);
const value = (result, key) => result.sections.flatMap(s => s.rows).find(r => r.label === key)?.value;
const token = "b".repeat(64);
const draft = "s".repeat(80);
const submitted = [];
let server, origin, mcp;
before(async () => {
  server = createGateway({ token, enquiry:async input=>{
    if (input.action==="prepare") { submitted.push(input.snapshot); return {draft}; }
    if (input.draft!==draft || input.consent!==true) return {error:"Missing consent"};
    return {received:true,reference:"TF-QA-UNIT",emailAccepted:false};
  } }).listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening",resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  mcp = new Client({ name:"trackfit-qa",version:"0.1.0" });
  await mcp.connect(new StreamableHTTPClientTransport(new URL(`${origin}/qa/${token}/mcp`)));
});
after(async () => {
  await mcp?.close();
  await new Promise(resolve => server?.close(resolve));
});

test("calculates all eight planning capabilities against the website baseline", () => {
  const straight = plan({ openingWidth:300,extensions:"better",heading:"pencil",measuredDrop:235,fabricWidth:137,obstruction:15 });
  assert.equal(value(straight,"Estimated track length"),"360 cm");
  assert.equal(value(straight,"Left stack"),"35 cm");
  assert.equal(value(straight,"Total planning width"),"720 cm");
  assert.equal(value(straight,"Finished drop estimate"),"234 cm");
  assert.equal(value(straight,"Fabric estimate"),"15.6 m");
  assert.equal(value(straight,"Recommended track line"),"27 cm");
  const bay = plan({ baySections:[100,200,120],leftExtension:15,rightExtension:25,layers:"double",heading:"wave",obstruction:8 });
  assert.equal(value(bay,"Estimated track run"),"460 cm");
  assert.equal(value(bay,"Centre-to-centre spacing"),"17 cm");
  assert.equal(value(bay,"Total projection"),"35.5 cm");
  assert.equal(bay.status,"fitter-review");
});

test("mixed measurement units are equivalent and explicit existing track takes precedence", () => {
  const input = { openingWidth:{value:3,unit:"m"},leftExtension:{value:300,unit:"mm"},rightExtension:{value:30,unit:"cm"},
    existingTrack:{value:100,unit:"in"},measuredDrop:{value:8,unit:"ft"},finish:"hover-15",heading:"wave",opening:"single-left" };
  const result = plan(input);
  assert.equal(value(result,"Estimated track length"),"360 cm");
  assert.equal(value(result,"Working track length"),"254 cm");
  assert.equal(value(result,"Right stack"),"0 cm");
  assert.equal(value(result,"Finished drop estimate"),"242.5 cm");
  assert.deepEqual(result.inputs,input);
  const corrected = plan({...result.inputs,leftExtension:15});
  assert.equal(value(corrected,"Estimated track length"),"345 cm");
  assert.equal(value(corrected,"Working track length"),"254 cm");
});

test("missing, zero, malformed, oversized and negative values are handled", () => {
  for (const input of [{ openingWidth:0 },{ openingWidth:-1 },{ measuredDrop:"2m" },{ fabricWidth:0 },{ unknown:1 },
    { baySections:[1] },{ existingTrack:{value:20,unit:"ft"}, measuredDrop:{value:10,unit:"yards"} },{ existingTrack:{value:30,unit:"m"} }]) {
    assert.equal(plan(input).status,"needs-input");
    assert.equal(plan(input).sections.length,0);
  }
  assert.equal(plan({ geometry:"bay",openingWidth:180 }).status,"needs-input");
  assert.equal(plan({ openingWidth:200,extensions:"custom",leftExtension:0 }).status,"needs-input");
  assert.equal(value(plan({ openingWidth:200,extensions:"custom",leftExtension:0,rightExtension:0 }),"Estimated track length"),"200 cm");
  assert.equal(value(plan({ measuredDrop:20,finish:"custom",dropAdjustment:-50 }),"Finished drop estimate"),undefined);
  assert.equal(value(plan({ existingTrack:200,heading:"eyelet",layers:"double" }),"Centre-to-centre spacing"),undefined);
});

test("track type and fixing use manual guidance and require confirmation", () => {
  assert.match(run("choose_track_type",{ opening:"bay-window",heading:"wave" }).title,/wave system/i);
  assert.match(run("choose_track_type",{ opening:"standard-window",heading:"eyelet" }).notes[0],/pole/);
  const fixing = { surface:"concrete",mounting:"ceiling",load:"medium",shape:"straight" };
  assert.match(run("assess_track_fixing",fixing).title,/confirm/i);
  assert.match(run("assess_track_fixing",{...fixing,supportConfirmed:true}).title,/concrete/i);
  assert.match(run("assess_track_fixing",{...fixing,load:"unknown",supportConfirmed:true}).title,/confirm/i);
});

test("bracket geometry only returns positions with confirmed limits on a straight unjoined run", () => {
  const input = { trackLength:300,shape:"straight",endOffset:10,maxSpacing:60,manufacturerLimitsChecked:true };
  assert.equal(value(run("plan_track_brackets",input),"Bracket positions"),"10 cm, 66 cm, 122 cm, 178 cm, 234 cm, 290 cm");
  for (const changes of [{ shape:"bay" },{ joinPositions:[150] },{ manufacturerLimitsChecked:false },{ endOffset:160 }]) {
    assert.equal(run("plan_track_brackets",{...input,...changes}).sections.length,0);
  }
});

test("cut list allocates straight pieces and exposes oversized stock", () => {
  const input = { stockLength:300,cutAllowance:0.3,pieces:[{length:120,quantity:2},{length:301,quantity:1}],straightUnbent:true };
  const result = run("plan_track_cuts",input);
  assert.equal(value(result,"Stock bar 1"),"Piece 1 1: 120 cm, Piece 1 2: 120 cm");
  assert.equal(value(result,"Pieces that exceed stock length"),"Piece 2: 301 cm");
  assert.equal(value(result,"Estimated unused stock"),"59.7 cm");
  assert.equal(run("plan_track_cuts",{...input,straightUnbent:false}).sections.length,0);
});

test("healthcare brief handles shared cubicles and incomplete review", () => {
  const input = { layout:"connected-cubicles",lengthA:200,lengthB:150,quantity:3 };
  const result = run("prepare_healthcare_track_brief",input);
  assert.equal(value(result,"Measured track run"),"12 m");
  assert.equal(value(result,"Budgeting run including 10% allowance"),"13.2 m");
  assert.match(result.notes.join(" "),/infection-control review/);
  assert.equal(run("prepare_healthcare_track_brief",{ layout:"u-shape",lengthA:200,lengthB:100 }).sections.length,0);
});

test("MCP discovery, UI resource, structured results and HTTP access controls", async () => {
  const { tools } = await mcp.listTools();
  assert.equal(tools.length,10);
  assert.ok(tools.filter(t=>t.name!=="submit_enquiry").every(t => t.annotations?.readOnlyHint === true));
  assert.deepEqual(tools.find(t=>t.name==="submit_enquiry")._meta.ui.visibility,["app"]);
  assert.equal(tools.find(t => t.name === "show_track_plan")._meta.ui.resourceUri,resourceUri);
  assert.ok(tools.some(t => /motorised_track_requirements/.test(t.name)));
  const { contents } = await mcp.readResource({ uri:resourceUri });
  assert.match(contents[0].mimeType,/profile=mcp-app/);
  assert.match(contents[0].text,/Curtain track planner/);
  const result = await mcp.callTool({ name:"calculate_track_plan",arguments:{ openingWidth:300,extensions:"better" } });
  assert.equal(value(result.structuredContent,"Estimated track length"),"360 cm");
  assert.match(result.content[0].text,/360 cm/);
  const invalid = await mcp.callTool({ name:"calculate_track_plan",arguments:{ openingWidth:0 } });
  assert.ok(invalid.isError || invalid.structuredContent?.status === "needs-input");
  const hidden = await fetch(origin + "/mcp", { method:"POST" });
  assert.equal(hidden.status,404);
  assert.equal((await fetch(origin + "/qa/wrong/mcp",{ method:"POST" })).status,404);
  assert.equal((await fetch(`${origin}/qa/${token}/mcp`,{ method:"POST",headers:{ Origin:"https://another.example" } })).status,403);
  const tooLarge = await fetch(`${origin}/qa/${token}/calculate`,{ method:"POST",headers:{ "Content-Type":"application/json" },body:JSON.stringify({value:"a".repeat(3100001)}) });
  assert.equal(tooLarge.status,413);
});

test("the quote form captures the latest revised bay with pending delivery distinct from receipt", async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage({viewport:{width:390,height:850}});
    page.setDefaultTimeout(7500);
    await page.goto(`${origin}/qa/${token}/`);
    await page.getByRole("combobox",{name:"Layout",exact:true}).selectOption("bay");
    await page.getByRole("textbox",{name:"Bay sections",exact:true}).fill("100, 210, 120");
    await page.getByRole("combobox",{name:"Curtain heading",exact:true}).selectOption("wave");
    await page.getByText("Extensions, fabric and clearances",{exact:true}).click();
    await page.getByRole("spinbutton",{name:"Left extension (cm)",exact:true}).fill("15");
    await page.getByRole("spinbutton",{name:"Right extension (cm)",exact:true}).fill("25");
    await page.getByRole("button",{name:"Calculate",exact:true}).click();
    await page.getByText("Estimated track run",{exact:true}).locator("..").getByText("470 cm",{exact:true}).waitFor();
    await page.getByRole("spinbutton",{name:"Right extension (cm)",exact:true}).fill("30");
    await page.getByRole("button",{name:"Request a Free Quote",exact:true}).click();
    const quote=page.getByRole("region",{name:"TrackFit enquiry"});
    await quote.getByRole("heading",{name:"Request a Free Quote",exact:true}).waitFor();
    assert.equal(submitted.at(-1).inputs.rightExtension.value,30);
    assert.equal(submitted.at(-1).inputs.heading,"wave");
    assert.match(JSON.stringify(submitted.at(-1).estimates),/475 cm/);
    assert.match(JSON.stringify(submitted.at(-1).estimates),/950 cm/);
    assert.match(JSON.stringify(submitted.at(-1).estimates),/65 cm/);
    assert.match(JSON.stringify(submitted.at(-1).estimates),/345 cm/);
    for(const [label,value] of [["Full name","Synthetic QA"],["Email address","synthetic@example.test"],["International telephone","+971 50 555 0100"],["City or town","دبي"]]) await quote.getByRole("textbox",{name:label,exact:true}).fill(value);
    await quote.getByRole("combobox",{name:"Country",exact:true}).selectOption("AE");
    await quote.getByRole("combobox",{name:"Customer type",exact:true}).selectOption("Residential");
    await quote.getByRole("combobox",{name:"Service required",exact:true}).selectOption("Supply and delivery");
    await quote.getByRole("button",{name:"Review enquiry",exact:true}).click();
    await quote.getByRole("button",{name:"Submit Enquiry",exact:true}).click();
    await quote.getByText("Confirm permission before submitting.",{exact:true}).waitFor();
    await quote.getByRole("checkbox",{name:/I agree/}).check();
    await quote.getByRole("button",{name:"Submit Enquiry",exact:true}).click();
    await quote.getByText("Reference: TF-QA-UNIT",{exact:true}).waitFor();
    assert.ok(await quote.getByText("Your enquiry is recorded. Email delivery is pending.",{exact:true}).isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  } finally { await browser.close(); }
});

test("browser preview edits, switches units, retains values across tools and fits on mobile", async () => {
  const browser = await chromium.launch({ channel:"chrome" });
  try {
    for (const viewport of [{ width:1100,height:900 },{ width:390,height:810 }]) {
      const page = await browser.newPage({ viewport });
      page.setDefaultTimeout(7000);
      await page.goto(`${origin}/qa/${token}/`);
      const entry = page.getByRole("spinbutton",{ name:"Window or door opening (cm)",exact:true });
      await entry.fill("300");
      await page.getByRole("button",{ name:"Calculate",exact:true }).click();
      await page.getByText("Estimated track length",{exact:true}).locator("..").getByText("340 cm",{exact:true}).waitFor();
      await page.getByLabel("Input units").selectOption("m");
      assert.equal(await page.getByRole("spinbutton",{name:"Window or door opening (m)",exact:true}).inputValue(),"3");
      await page.getByRole("button",{ name:"Brackets",exact:true }).click();
      await page.getByRole("spinbutton",{ name:"Full track length (m)",exact:true }).fill("3");
      await page.getByRole("button",{ name:"Calculate",exact:true }).click();
      await page.getByText("Bracket spacing needs a track specification",{exact:true}).waitFor();
      await page.getByRole("button",{ name:"Measure & plan",exact:true }).click();
      assert.equal(await page.getByRole("spinbutton",{name:"Window or door opening (m)",exact:true}).inputValue(),"3");
      await page.getByRole("combobox",{name:"Layout",exact:true}).selectOption("bay");
      await page.getByRole("textbox",{name:"Bay sections"}).fill("1, 2, 1.2");
      await page.getByRole("button",{ name:"Calculate",exact:true }).click();
      await page.getByText("Estimated track run",{exact:true}).locator("..").getByText("460 cm",{exact:true}).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.close();
    }
  } finally { await browser.close(); }
});
