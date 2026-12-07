import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin=process.argv[2] ?? "http://localhost:4191";
const tools=[
  "curtain-track-length-calculator","bay-window-calculator","curtain-stack-calculator","curtain-width-calculator",
  "curtain-drop-calculator","curtain-fabric-calculator","curtain-weight-motor-selector","double-curtain-track-spacing-calculator",
  "curtain-track-projection-calculator","curtain-track-type-finder","curtain-track-fixing-finder","bracket-placement-calculator",
  "curtain-track-cutting-planner","healthcare-curtain-track-specification-checker",
];
const browser=await chromium.launch({channel:"chrome"});
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(10000);
  let snapshot, submission, submitCount=0;
  await page.route("**/api/enquiries",async route=>{
    const data=route.request().postDataJSON();
    if (data.action==="prepare") { snapshot=data.snapshot; await route.fulfill({json:{draft:"d".repeat(80)}}); return; }
    submission=data; ++submitCount;
    if (submitCount===1) { await route.abort("connectionreset"); return; }
    await route.fulfill({json:{received:true,reference:"TF-BROWSER-QA",emailAccepted:true}});
  });
  for (const slug of tools) {
    await page.goto(`${origin}/tools/${slug}`);
    if(slug==="bay-window-calculator"){
      await page.getByRole("spinbutton",{name:"Left cm",exact:true}).fill("100");
      await page.getByRole("spinbutton",{name:"Centre cm",exact:true}).fill("210");
      await page.getByRole("spinbutton",{name:"Right cm",exact:true}).fill("120");
      await page.getByRole("spinbutton",{name:"Left extension cm",exact:true}).fill("15");
      await page.getByRole("spinbutton",{name:"Right extension cm",exact:true}).fill("25");
      await page.getByRole("button",{name:"Wave",exact:true}).click();
      await page.getByRole("spinbutton",{name:"Right extension cm",exact:true}).fill("30");
    }
    snapshot=undefined;
    const prepared=page.waitForResponse(r=>r.url().endsWith("/api/enquiries"));
    await page.getByRole("button",{name:"Request a Free Quote",exact:true}).click();
    await prepared;
    const dialog=page.getByRole("dialog",{name:"Request a Free Quote"});
    assert.equal(snapshot.tool,slug);
    assert.ok(snapshot.inputs);
    assert.ok(await dialog.getByRole("heading",{name:"Request a Free Quote",exact:true}).isVisible());
    if(slug==="bay-window-calculator"){
      assert.equal(snapshot.estimates.totalTrackLength,475);
      assert.equal(snapshot.inputs.rightExtension,30);
      assert.equal(snapshot.estimates.flatWidth,950);
      assert.equal(snapshot.estimates.stack.leftStack,65);
      assert.equal(snapshot.estimates.stack.clearOpening,345);
      for (const [key,value] of [["fullName","Synthetic Customer"],["email","synthetic@example.test"],["phone","+97433123456"],["city","Doha"]]) await dialog.locator(`[name="${key}"]`).fill(value);
      await dialog.locator('[name="country"]').selectOption("QA");
      await dialog.locator('[name="customerType"]').selectOption("Architect");
      await dialog.locator('[name="service"]').selectOption("Supply only");
      await dialog.locator('input[type=file]').setInputFiles({
        name:"synthetic-window.png",mimeType:"image/png",
        buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mP4DwABBAEAAGQfRQAAAABJRU5ErkJggg==","base64"),
      });
      await dialog.getByRole("button",{name:"Review enquiry",exact:true}).click();
      await dialog.getByRole("checkbox",{name:/I agree/}).check();
      const first=page.waitForRequest(r=>r.url().endsWith("/api/enquiries")&&r.postDataJSON().action==="submit");
      await dialog.getByRole("button",{name:"Submit Enquiry",exact:true}).click();
      const firstId=(await first).postDataJSON().submissionId;
      await dialog.getByRole("status").filter({hasText:/failed to fetch/i}).waitFor();
      await dialog.getByRole("button",{name:"Submit Enquiry",exact:true}).click();
      await dialog.getByText("Reference: TF-BROWSER-QA",{exact:true}).waitFor();
      assert.equal(submission.submissionId,firstId);
      assert.equal(submission.contact.country,"QA");
      assert.equal(submission.contact.postcode,"");
      assert.equal(submission.photos[0].mime,"image/png");
    }
    await dialog.getByRole("button",{name:"Close enquiry form",exact:true}).click();
    if(slug==="bay-window-calculator") assert.equal(await page.getByRole("spinbutton",{name:"Right extension cm",exact:true}).inputValue(),"30");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    console.log(`${slug}: quotation action, captured plan and responsive layout passed`);
  }
  await page.goto(`${origin}/enquire`);
  await page.getByRole("heading",{name:"Request a Free Quote",exact:true}).waitFor();
  assert.ok(await page.getByRole("link",{name:"Use the existing UK installation quote journey",exact:true}).isVisible());
  console.log("Standalone worldwide form and UK flow link passed");
} finally { await browser.close(); }
