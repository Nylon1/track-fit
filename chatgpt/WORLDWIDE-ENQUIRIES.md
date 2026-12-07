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
