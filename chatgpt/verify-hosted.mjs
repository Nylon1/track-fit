import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const origin = new URL(process.argv[2]);
assert.equal(origin.protocol,"https:");
assert.equal(origin.pathname,"/");
assert.equal(origin.search,"");
const token = (await readFile(".env.qa-token","utf8")).trim();
assert.match(token,/^[a-f0-9]{64}$/);
const preview = new URL(`/qa/${token}/`,origin);
const endpoint = new URL("mcp",preview);
const health = await fetch(new URL("/healthz",origin));
assert.equal(health.status,200);
const state = await health.json();
assert.equal(state.app,"trackfit-planner");
if (state.state === "review-candidate") {
  const publicEndpoint = process.argv[3] ? new URL(process.argv[3]) : new URL("/mcp",origin);
  assert.equal(publicEndpoint.protocol,"https:");
  const publicClient = new Client({ name:"trackfit-review-qa",version:"0.1.0" });
  await publicClient.connect(new StreamableHTTPClientTransport(publicEndpoint));
  try {
    const { tools } = await publicClient.listTools();
    assert.equal(tools.length,10);
    assert.deepEqual(tools.find(tool => tool.name === "submit_enquiry")._meta.ui.visibility,["app"]);
    console.log(`Verified public tool discovery at ${publicEndpoint.href}`);
  } finally { await publicClient.close(); }
} else {
  assert.equal((await fetch(new URL("/mcp",origin),{ method:"POST" })).status,404);
}
assert.equal((await fetch(new URL("/qa/invalid/",origin))).status,404);
const html = await fetch(preview);
assert.equal(html.status,200);
assert.match(await html.text(),/Curtain track planner/);

const client = new Client({ name:"trackfit-hosted-qa",version:"0.1.0" });
await client.connect(new StreamableHTTPClientTransport(endpoint));
try {
  const { tools } = await client.listTools();
  assert.equal(tools.length,10);
  const uri = tools.find(t => t.name === "show_track_plan")._meta.ui.resourceUri;
  const resource = await client.readResource({ uri });
  assert.match(resource.contents[0].text,/Motorised systems on TrackFit/);
  const cases = [
    ["show_track_plan",{ baySections:[100,200,120],leftExtension:15,rightExtension:25 },"460 cm"],
    ["calculate_track_plan",{ layers:"double",heading:"wave",obstruction:8 },"35.5 cm"],
    ["choose_track_type",{ opening:"bay-window",heading:"wave" },"compatible wave system"],
    ["assess_track_fixing",{ surface:"unknown",mounting:"wall",shape:"straight",load:"heavy" },"Confirm the fixing surface"],
    ["plan_track_brackets",{ trackLength:300,shape:"straight",manufacturerLimitsChecked:true,endOffset:10,maxSpacing:60 },"Bracket count: 6"],
    ["plan_track_cuts",{ stockLength:300,straightUnbent:true,cutAllowance:0.3,pieces:[{length:120,quantity:2}] },"59.7 cm"],
    ["prepare_healthcare_track_brief",{ layout:"connected-cubicles",lengthA:200,lengthB:150,quantity:3 },"13.2 m"],
    ["capture_motorised_track_requirements",{trackLength:350,power:"battery"},"350 cm"],
    ["show_enquiry_form",{plan:{baySections:[100,210,120],heading:"wave",leftExtension:15,rightExtension:30}},"Review and submit"],
  ];
  for (const [name, args, expected] of cases) {
    const start = performance.now();
    const result = await client.callTool({ name,arguments:args });
    assert.equal(result.isError ?? false,false,`${name} returned an error`);
    assert.ok(result.content.some(content => content.text?.includes(expected)),`${name} returned unexpected figures`);
    console.log(`${name}: pass (${Math.round(performance.now() - start)} ms)`);
  }
} finally { await client.close(); }

await mkdir("private", { recursive:true });
await writeFile("private/CONNECT.md", `# TrackFit Curtain Track Planner · Private QA

- [Open the protected web preview](${preview.href})
- Private MCP URL: \`${endpoint.href}\`
- Connection type: Streamable HTTP
- Authentication in the ChatGPT setup form: No authentication

The URL itself is the QA credential. Share this note only with approved testers.

In [ChatGPT Plugins](https://chatgpt.com/plugins), select **+ → Add custom MCP server**. Use **TrackFit Curtain Track Planner** as the name. Paste the private MCP URL, then create and install the private plugin. Select it with \`@\` in a new chat. Start with: “Open a TrackFit plan for a bay with 100 cm, 200 cm and 120 cm sections, plus 15 cm on the left and 25 cm on the right.”
`);
console.log(`Verified ten-tool discovery, nine read-only hosted calls, protected preview and rejected invalid access at ${origin.origin}`);
