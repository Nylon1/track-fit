import express from "express";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { z } from "zod";
import { assessFixing, calculatePlan, chooseType, motorUrl, planBrackets, planCuts, planHealthcare, quoteUrl, summary, toolsUrl, type Result } from "./planner";
import { bracketSchema, cutSchema, fixingSchema, healthcareSchema, planSchema, typeSchema } from "./schema";

export const resourceUri = "ui://trackfit/curtain-track-plan-v1.html";
const widget = readFileSync(new URL("./widget.html", import.meta.url), "utf8");
const allowedOrigin = new Set(["https://chatgpt.com", "https://chat.openai.com"]);
const destination = new URL(quoteUrl).origin;
const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true };

function tool<S extends z.ZodType>(title: string, description: string, schema: S, calculate: (input: z.output<S>) => Result) {
  return { title, description, schema, run: (input: unknown) => {
    const value = schema.safeParse(input);
    if (!value.success) return { status: "needs-input", title: "Check the measurements", sections: [], notes: value.error.issues.map(i => `${i.path.join(".") || "Input"}: ${i.message}`) } satisfies Result;
    return calculate(value.data);
  } };
}

export const catalogue = {
  calculate_track_plan: tool("Calculate a curtain track plan", "Calculate planning estimates for straight or bay run, stack-back, curtain width/drop, fabric, projection and double-track spacing from customer measurements. For revisions pass the full previous plan and change only specified values. Use the existing track length if known. Do not guess missing measurements or infer fitting dimensions from images.", planSchema, calculatePlan),
  show_track_plan: tool("Open the interactive TrackFit planner", "Open an editable TrackFit plan and measuring diagram for straight tracks, bays and layered curtains. Pass any confirmed measurements and let customers fill the rest. Supports a blank planner. Specialist tools are also available in the interactive planner.", planSchema, calculatePlan),
  choose_track_type: tool("Choose a track family", "Suggest a brand-independent manual track or pole family for a standard opening, doors, bay, corner or room divider.", typeSchema, chooseType),
  assess_track_fixing: tool("Review a track fixing approach", "Identify a preliminary fixing approach or request a site check. Only mark structural support confirmed when the user has explicitly confirmed the substrate at the fixing line.", fixingSchema, assessFixing),
  plan_track_brackets: tool("Plan straight-track bracket positions", "Draft bracket positions from the exact manufacturer's spacing and end-offset guidance provided by the user. Refer joined, curved and bay tracks to TrackFit. Do not assume limits.", bracketSchema, planBrackets),
  plan_track_cuts: tool("Plan cuts from straight track stock", "Preview stock allocation for straight unbent components using the stated lengths, quantities and cutting allowance. Refer bend, join or machining details to a fitter.", cutSchema, planCuts),
  prepare_healthcare_track_brief: tool("Prepare a healthcare track brief", "Estimate screening track geometry and list checks for the project team. No patient or contact information. Technical, fire and infection-control review belongs to the project team.", healthcareSchema, planHealthcare),
};

type ToolName = keyof typeof catalogue;

function mcpServer() {
  const server = new McpServer({ name: "trackfit-curtain-track-planner", version: "0.1.0" });
  registerAppResource(server, "TrackFit curtain track planner", resourceUri, {}, async () => ({
    contents: [{
      uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: widget,
      _meta: { ui: { prefersBorder: true, csp: {}, permissions: {} },
        "openai/widgetCSP": { redirect_domains: [destination] },
        "openai/ui": { availableDisplayModes: ["inline", "fullscreen"] } },
    }],
  }));
  for (const name of Object.keys(catalogue) as ToolName[]) {
    const entry = catalogue[name];
    registerAppTool(server, name, {
      title: entry.title, description: entry.description, annotations,
      inputSchema: entry.schema as z.ZodType<Record<string, unknown>>,
      _meta: { ui: { visibility: ["model", "app"], ...(name === "show_track_plan" ? { resourceUri } : {}) } },
    }, async input => {
      const result = entry.run(input);
      return {
        content: [{ type: "text", text: summary(result) }],
        structuredContent: { ...result, links: { quote: quoteUrl, motorised: motorUrl, tools: toolsUrl } },
      };
    });
  }
  return server;
}

export function createGateway(options: { token?: string; localOnly?: boolean } = {}) {
  const { token, localOnly = false } = options;
  if (!localOnly && !/^[a-f0-9]{48,96}$/.test(token ?? "")) throw new Error("Configure a private TrackFit QA token.");
  const gateway = express();
  gateway.disable("x-powered-by");
  gateway.use((_req, res, next) => {
    res.set({
      "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow, noarchive", "X-Frame-Options": "DENY",
      "Permissions-Policy": "geolocation=(), camera=(), microphone=()",
    });
    next();
  });
  gateway.get("/healthz", (_req, res) => res.json({ app: "trackfit-planner", state: "private-qa", version: "0.1.0" }));
  const router = express.Router();
  if (!localOnly) {
    gateway.use("/qa/:access", (req, res, next) => {
      const access = req.params.access;
      if (typeof access !== "string") { res.sendStatus(404); return; }
      const userToken = Buffer.from(access);
      const expected = Buffer.from(token!);
      if (userToken.length !== expected.length || !timingSafeEqual(userToken, expected)) { res.sendStatus(404); return; }
      next();
    }, router);
  } else gateway.use(router);
  const buckets = new Map<string, number>();
  let minute = 0;
  router.use((req, res, next) => {
    const origin = req.get("origin");
    const current = Math.floor(Date.now() / 60000);
    if (current !== minute) { minute = current; buckets.clear(); }
    const protocol = process.env.VERCEL ? "https" : req.protocol;
    if (origin && !allowedOrigin.has(origin) && origin !== `${protocol}://${req.get("host")}`) {
      res.sendStatus(403); return;
    }
    const client = req.socket.remoteAddress ?? "unknown";
    const key = process.env.VERCEL ? "private" : client;
    const hits = (buckets.get(key) ?? 0) + 1;
    if (hits > 180) { res.set("Retry-After", "60").sendStatus(429); return; }
    buckets.set(key, hits);
    next();
  });
  const json = express.json({ limit: "16kb" });
  router.post("/mcp", json, async (req, res) => {
    const server = mcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { void Promise.allSettled([transport.close(), server.close()]); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      if (!res.headersSent) res.status(503).json({ jsonrpc: "2.0", error: { code: -32603, message: "TrackFit is temporarily unavailable." }, id: null });
    }
  });
  router.get("/mcp", (_req, res) => res.set("Allow", "POST").sendStatus(405));
  router.get("/", (_req, res) => {
    res.set("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    res.type("html").send(widget.replace("<head>", '<head><meta name="trackfit-browser-preview" content="true">'));
  });
  router.post("/calculate", json, (req, res) => {
    const name = req.body?.tool;
    if (typeof name !== "string" || !Object.hasOwn(catalogue, name)) { res.status(400).json({ error: "Unknown TrackFit tool." }); return; }
    res.json(catalogue[name as ToolName].run(req.body.input));
  });
  gateway.use((_req, res) => res.sendStatus(404));
  gateway.use((error: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (!res.headersSent) res.status(error.status === 413 ? 413 : 400).json({ error: "The request is invalid or too large." });
  });
  return gateway;
}

const isLocal = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const config = { token: process.env.TRACKFIT_QA_TOKEN };
const app = isLocal ? createGateway({ ...config, localOnly: !config.token }) : process.env.VERCEL ? createGateway(config) : undefined;
if (isLocal) {
  const port = Number(process.env.TRACKFIT_QA_PORT ?? 4183);
  app!.listen(port, "127.0.0.1", () => console.log(`TrackFit QA listening on http://127.0.0.1:${port}`));
}
export default app;
