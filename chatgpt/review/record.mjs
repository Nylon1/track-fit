import { chromium } from "playwright";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const token=(await readFile(".env.qa-token","utf8")).trim();
if(!/^[a-f0-9]{64}$/.test(token)) throw new Error("Missing private QA credentials.");
const directory=join(tmpdir(),`trackfit-review-${randomUUID()}`);
const browser=await chromium.launch({channel:"chrome"});
try {
  const context=await browser.newContext({viewport:{width:1000,height:820},recordVideo:{dir:directory,size:{width:1000,height:820}}});
  const page=await context.newPage();
  const video=page.video();
  await page.goto(`https://trackfit-planner-qa.vercel.app/qa/${token}/`);
  await page.getByRole("combobox",{name:"Layout",exact:true}).selectOption("bay");
  await page.getByRole("textbox",{name:"Bay sections",exact:true}).fill("100, 210, 120");
  await page.getByRole("combobox",{name:"Curtain heading",exact:true}).selectOption("wave");
  await page.getByText("Extensions, fabric and clearances",{exact:true}).click();
  await page.getByRole("spinbutton",{name:"Left extension (cm)",exact:true}).fill("15");
  await page.getByRole("spinbutton",{name:"Right extension (cm)",exact:true}).fill("25");
  await page.getByRole("button",{name:"Calculate",exact:true}).click();
  await page.getByText("Estimated track run",{exact:true}).locator("..").getByText("470 cm",{exact:true}).waitFor();
  await page.waitForTimeout(2200);
  await page.getByRole("spinbutton",{name:"Right extension (cm)",exact:true}).fill("30");
  await page.getByRole("button",{name:"Request a Free Quote",exact:true}).click();
  const quote=page.getByRole("region",{name:"TrackFit enquiry",exact:true});
  await quote.getByRole("heading",{name:"Request a Free Quote",exact:true}).waitFor();
  const project=await quote.locator("pre").innerText();
  assert.match(project,/Estimated track run\s+Value: 475 cm/);
  await page.waitForTimeout(2800);
  for(const [key,value] of [["fullName","TrackFit Demonstration"],["email","enquiries@curtainsuk.com"],["phone","+97433123456"],["city","Doha"]]) {
    await quote.locator(`[name="${key}"]`).fill(value);
  }
  await quote.locator('[name="country"]').selectOption("QA");
  await quote.locator('[name="customerType"]').selectOption("Architect");
  await quote.locator('[name="service"]').selectOption("Supply and delivery");
  await quote.getByRole("button",{name:"Review enquiry",exact:true}).click();
  await quote.getByText("Doha, Qatar",{exact:true}).waitFor();
  await page.waitForTimeout(3500);
  await context.close();
  await mkdir("../public/review",{recursive:true});
  await copyFile(await video.path(),"../public/review/trackfit-walkthrough.webm");
  console.log("Recorded the real hosted TrackFit planner and consent review.");
} finally {await browser.close();}
