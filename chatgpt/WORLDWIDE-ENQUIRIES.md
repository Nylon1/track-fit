# TrackFit worldwide enquiry integration

The TrackFit website and ChatGPT planner use the same enquiry intake. It records submissions in the existing TrackFit CRM, sends an internal notification to enquiries@curtainsuk.com and sends an acknowledgement to the submitted email address. Both are sent from the verified CurtainsUK sending domain. Email provider acceptance and database receipt are distinct.

## Implementation map

| Area | Source |
|---|---|
| Contact schema, encryption, shared form and server-side intake | `lib/enquiries/` and `app/api/enquiries/` |
| Public website and existing UK journey | `app/(marketing)/enquire/`, `components/tools/ToolEnquiry.tsx`, `app/api/quote-enquiry/route.ts`, `app/quote/summary/page.tsx` |
| MCP form and submission | `chatgpt/src/server.ts`, `chatgpt/src/enquiry.ts`, `chatgpt/src/widget.ts` |
| CRM and analytics | `supabase/migrations/20261207124144_trackfit_worldwide_enquiries.sql`, `app/admin/enquiry-overview/`, `app/admin/leads/[id]/`, `components/admin/LeadEditor.tsx` |

`show_enquiry_form` opens the reviewable form and can use the most recent widget measurements. `submit_enquiry` is available to the widget only and requires confirmation. `capture_motorised_track_requirements` collects track, power and control requirements for specialist review.

## Operations

- The website uses `TRACKFIT_ENQUIRY_SECRET`, `TRACKFIT_GATEWAY_KEY`, `RESEND_API_KEY`, `CRON_SECRET` and the existing Supabase configuration. `TRACKFIT_ENQUIRY_FROM` optionally selects a verified address on `curtainsuk.com`.
- The gateway uses `TRACKFIT_ENQUIRY_API` and the matching `TRACKFIT_GATEWAY_KEY`. Existing private QA connections retain their token path. A public review endpoint requires an explicit `TRACKFIT_PUBLIC_MCP=1` setting and, when requested, the OpenAI domain challenge.
- Close or reassign enquiries from the existing CRM. Partner assignment is an internal field. The service does not send customer information to the partner automatically.
- Internal email links lead to the authenticated admin record. The project photograph bucket remains private. The new upload path validates file contents and re-encodes images to remove metadata. Aggregate counters contain no contact information and expire after one year. The data controller handles deletion requests and applies the website retention policy.
- Resend IDs and notification states are visible on the record. Resend send requests use an idempotency key per enquiry and message type. The retry job retries pending sends inside the provider's deduplication window. Old pending sends move to manual review. Check Vercel function logs and confirmed Resend events when investigating delivery.
- The public website maintains a handover link to the existing UK fitting journey. International availability and any supplier or installation commitments are confirmed by staff.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` from the website root. Run `npm test` from `chatgpt` for the MCP and widget tests. With a built website running, run `node tests/website-e2e.mjs http://localhost:4191` from `chatgpt`.

The synthetic country fixtures cover the United Kingdom, United States, Canada, Netherlands, Germany, UAE, Saudi Arabia, Qatar, Australia, Pakistan, India, Japan, South Africa and Brazil. The browser suite exercises all 14 listed public tools, the Wave bay revision, attachment selection, a lost network response and retry with the same submission ID. Hosted delivery verification is performed separately with the designated CurtainsUK mailbox.

## Production verification

| Check | Result |
|---|---|
| Automated verification | 105 website tests, 10 gateway tests, TypeScript and production builds passed. Lint produced five warnings in existing files and zero errors. The production dependency audit reported zero known vulnerabilities. |
| Website coverage | 14 individual tool journeys at a 390 px viewport. The UK postcode journey remained reachable. |
| Qatar private photo | `TF-2026-000070` recorded the revised plan with a private photograph and no postcode. The same submission ID returned the same receipt. |
| Desktop native ChatGPT | `TF-2026-000071` recorded a Wave bay after the right extension changed from 25 cm to 30 cm in the widget. The CRM recorded 475 cm track run, 950 cm flat width, 65 cm stack-back on each side and 345 cm clear track. |
| Japan handover | `TF-2026-000072` restored the native plan on the website and recorded Tokyo as `東京`, retaining the ChatGPT source. |
| Updated photo runtime | `TF-2026-000073` stored a private synthetic photograph after the image dependency upgrade. The retry regression covers a saved receipt at the contact limit and differently ordered plan fields. |
| Existing UK installation quote | `TF-2026-000074` verified the live UK intake, accepted a national telephone format and returned the original reference on an identical retry. |
| Verified sender and mail | Resend recorded delivery of all ten QA messages across five enquiries. Each pair comprised the internal notification and customer acknowledgement, both using the designated CurtainsUK mailbox. |

The native form was verified on desktop ChatGPT. At mobile width, the embedded widget and public website were tested in a browser. Physical iOS and Android ChatGPT clients still need testing. Forms use English labels and support Unicode and right-to-left customer text. The 14 country fixtures validate form rules. Live mail was tested using controlled synthetic Qatar, Japan and UK journeys.

## Live entry points and recovery

- [Enquiry form](https://www.curtaintrackfitters.com/enquire)
- [Production MCP](https://www.curtaintrackfitters.com/mcp) using Streamable HTTP
- [Existing UK fitting quote](https://www.curtaintrackfitters.com/quote/postcode)
- [Administration overview](https://www.curtaintrackfitters.com/admin/enquiry-overview)
- [OpenAI Platform public review record](https://platform.openai.com/plugins/manage/plugin_asdk_app_6b16b1b582548191ade25c3225bc67cc)
- [Private ChatGPT desktop QA conversation](https://chatgpt.com/c/6b16af44-7fd4-83ed-b308-be47aa87ad31)

Website deployment `dpl_5Z3eDpaLdQCoe9t7pPtDZk2Cj95b` and MCP gateway deployment `dpl_Emxk311Qc1Z9PCc6hPRReNT3LwZs` serve the production integration. If rollback is needed, promote the previously healthy website deployment `dpl_5V1c1jtweKrwSVNiFDSDLqJQZCh6` or gateway deployment `dpl_8oQaNZuKj8PHUHgYaEdua94r7Gxo` independently. Preserve recorded enquiries and the additive database migration. Recheck the branded MCP and website before resuming review.
