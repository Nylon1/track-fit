# TrackFit Curtain Track Planner

The private QA app uses TrackFit's shared calculations. Its web preview and MCP gateway run independently of the TrackFit website and CurtainsUK Design Studio. The existing tools remain available on [TrackFit](https://www.curtaintrackfitters.com/tools).

## Run locally

Run from this directory with Node.js 22 or newer.

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4183/ for the browser preview. The local MCP endpoint is http://127.0.0.1:4183/mcp. The server binds to loopback. Set `TRACKFIT_QA_PORT` only if you need a different port.

## Connect in ChatGPT

On desktop web, open ChatGPT Plugins, choose the plus button and select **Add custom MCP server**. Enter **TrackFit Curtain Track Planner** as the name. Paste the exact private HTTPS URL that ends in `/mcp` and select **No authentication**. The high-entropy segment of the URL is the gateway access credential. Share it only with QA testers. Select **Create as a plugin** and install it. In a new chat, type `@`, select TrackFit Curtain Track Planner and try one of the prompts below. Account and workspace policies control access to custom MCP servers. [OpenAI connection guidance](https://developers.openai.com/plugins/deploy/connect-chatgpt)

For an isolated deployment, run `npm run build` then `node stage.mjs`. Deploy only `dist/hosting` with the dedicated QA project. Set `TRACKFIT_QA_TOKEN` to a randomly generated 64-character hexadecimal secret. A missing hosted secret prevents startup. The hosted path is `/qa/<token>/mcp`, with a browser preview at `/qa/<token>/`. Rotate by setting a new token and redeploying the isolated build. A health check is available at `/healthz`.

## Capabilities and proposed review prompts

| Journey | Try in ChatGPT |
|---|---|
| Straight track and curtain width | “Open TrackFit for a 300 cm patio opening. Try 30 cm extension each side and show the curtain widths for a centre-opening pair at 2× fullness.” |
| Bay and conversational revision | “Show a TrackFit plan for a 100 cm, 2 m, 120 cm bay, with 15 cm on the left and 25 cm on the right. Now change only the centre section to 210 cm.” |
| Stack-back | “On a 3.6 m track, how much room do heavy wave curtains need if they stack to the left?” |
| Drop and fabric quantity | “Estimate the fabric on a 300 cm existing track, a measured 235 cm drop, 10 mm clearance, a 137 cm fabric width, 32 cm repeat and 25 cm per cut.” |
| Projection | “For pencil pleat curtains, I have a 15 cm radiator, 3 cm wall clearance and 2 cm extra allowance. What is the estimated track line?” |
| Double track | “Show a wave front curtain with voile behind. The obstruction is 8 cm, wall clearance is 5 cm and extra layer clearance is 2 cm.” |
| Manual track family | “What manual track family should I consider for wave curtains on a ceiling-mounted bay?” |
| Fixing approach | “Plan a wall-mounted track for heavy curtains. I know it is plasterboard but cannot confirm the support behind it.” |
| Brackets | “Draft a bracket layout for a straight 300 cm track. I checked the exact product instructions. The end brackets go 10 cm in and the maximum spacing is 60 cm.” |
| Cutting | “Plan two straight 120 cm pieces from 300 cm stock, using 3 mm per cut.” |
| Healthcare | “Estimate track for three connected cubicles, each 2 m across with 1.5 m dividers, and show what the project team needs to confirm.” |
| Motorised handover | “Where can I look into a motorised track for these measurements?” |

## MCP tools

| Tool | Inputs | Result |
|---|---|---|
| `calculate_track_plan` | Opening, existing track or bay sections; optional extensions, heading, opening style, bulk, fullness, drop and hem finish, fabric width/repeat/allowance, mounting, layer and clearance details | Track measurement and curtain estimates, clearance figures, assumptions, input corrections and fitting guidance |
| `show_track_plan` | Same inputs, including an empty object | Same plan with an editable MCP Apps component |
| `choose_track_type` | Opening type, optional mounting, heading, load and layers | Manual track family and checks |
| `assess_track_fixing` | Substrate, mounting, load, track shape and whether structural support is confirmed | Preliminary approach or required site check |
| `plan_track_brackets` | Track length and shape, confirmed manufacturer spacing and end offset, optional joins | Draft positions for a straight unjoined run or fitter review |
| `plan_track_cuts` | Stock length, measured cutting allowance, list of lengths and quantities, straight-stock confirmation | Stock allocation, excess pieces and unused stock |
| `prepare_healthcare_track_brief` | Layout, measured sections, unit count and project review flags | Indicative quantity and outstanding project checks |

Measurements accept centimetres or an explicit `{ "value": 3, "unit": "m" }` object. Units are mm, cm, m, in and ft. Each tool returns text and structured results with a status, measurement breakdown, notes and website destinations. All tools are read-only.

## Privacy and QA scope

The gateway handles dimensions, layout and specification choices. It has no accounts, storage, analytics, file or photo uploads, lead submission, checkout, inventory actions or access to the website's admin tools. A customer may copy a summary and choose to open TrackFit. TrackFit supplies a fixed destination without plan measurements or contact information. During native QA, the ChatGPT host attached a return-to-chat URL to the handover. The current TrackFit postcode flow determines fitting coverage. The published areas guide documents England. The QA gate returns 404 for missing or invalid access and rate-limits requests. Standard hosting and ChatGPT platform handling still applies to access and conversations.

Bay run figures require final fixing-line and bend measurements. Cutting and bracket output is advisory and requires the exact track and site checks. Healthcare output is a planning brief for the project team. Motor, controls and brand-specific performance remain on the TrackFit website.

## Private QA evidence

- Website regression suite passed 81 tests. The standalone planner passed nine automated cases, including all 13 capabilities, malformed inputs, mixed units, private access checks and Chromium layouts at 1,100 px and 390 px.
- The isolated TrackFit QA deployment responded over HTTPS and passed all seven MCP tool smoke tests. Run `node verify-hosted.mjs https://trackfit-planner-qa.vercel.app/` from this directory with the ignored QA token file to repeat the checks and generate the private connection note.
- On ChatGPT desktop web, a mixed-unit bay returned 460 cm. Editing the centre section in the widget gave 470 cm. A follow-up in chat changed the right extension and returned 475 cm with the centre measurement retained. The fitting review button opened TrackFit's postcode page. Native ChatGPT mobile is pending.
