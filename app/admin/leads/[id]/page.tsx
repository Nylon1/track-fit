import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTrackfitAdmin } from "@/lib/supabase/server";
import LeadEditor from "@/components/admin/LeadEditor";
import LeadPhotos from "@/components/admin/LeadPhotos";
import CustomerOutreach from "@/components/admin/CustomerOutreach";
import LeadEmailConversation, {
  type ConversationItem,
} from "@/components/admin/inbox/LeadEmailConversation";
import { fetchMessagesFromSender } from "@/lib/email/ionos-imap";
import type { Activity, TrackfitEnquiry } from "@/types/admin";
const label = (x: string) => x.replaceAll("_", " ");
const date = (x: string | null) =>
  x
    ? new Date(x).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Not set";
export default async function LeadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase } = await requireTrackfitAdmin();
  const [{ data }, { data: activity = [] }, { data: invoices = [] }] =
    await Promise.all([
      supabase
        .from("trackfit_enquiries")
        .select("*")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("trackfit_enquiry_activity")
        .select("*")
        .eq("enquiry_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("trackfit_invoices")
        .select("id,invoice_number,status,total_pence")
        .eq("lead_id", id)
        .order("created_at", { ascending: false }),
    ]);
  if (!data) notFound();
  const lead = data as TrackfitEnquiry;
  const details = [
    ["Reference", lead.reference_number],
    ["Submitted", date(lead.created_at)],
    ["Name", lead.full_name],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Preferred contact", label(lead.preferred_contact)],
    ["Postcode", lead.postcode],
    ["Property", label(lead.property_type)],
    ["Track", label(lead.track_type)],
    ["Quantity", lead.track_quantity],
    ["Source", lead.source],
    ["UTM source", lead.utm_source || "—"],
    ["UTM medium", lead.utm_medium || "—"],
    ["UTM campaign", lead.utm_campaign || "—"],
    ["Landing page", lead.landing_page || "—"],
  ];
  const activities = (activity || []) as Activity[];
  const contactAttempts = activities.filter(
    (item) => item.activity_type === "customer_email",
  ).length;
  let inboundUnavailable = false;
  const inbound = lead.email
    ? await fetchMessagesFromSender(lead.email, 20).catch((error) => {
        inboundUnavailable = true;
        console.error(
          "[TrackFit IMAP] Lead conversation unavailable:",
          error instanceof Error ? error.message : "Unknown error",
        );
        return [];
      })
    : [];
  const outboundConversation: ConversationItem[] = activities
    .filter(
      (item) =>
        item.activity_type === "customer_email" &&
        item.changes?.status === "success",
    )
    .map((item) => ({
      id: item.id,
      direction: "outbound",
      subject: String(item.changes?.subject || "Customer email sent"),
      timestamp: item.created_at,
    }));
  const conversation: ConversationItem[] = [
    ...outboundConversation,
    ...inbound.map((message) => ({
      id: `inbound-${message.uid}`,
      direction: "inbound" as const,
      subject: message.subject,
      timestamp: message.receivedAt,
      inboxUid: message.uid,
    })),
  ].sort(
    (left, right) =>
      new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime(),
  );
  return (
    <>
      <header className="admin-header">
        <div>
          <Link href="/admin/leads" className="back-link">
            ← All leads
          </Link>
          <p className="admin-kicker">{lead.reference_number}</p>
          <h1>{lead.full_name}</h1>
        </div>
        <div>
          <Link
            className="admin-primary"
            href={`/admin/invoices/new?lead=${lead.id}`}
          >
            Create invoice
          </Link>{" "}
          <span className={`status status-${lead.status}`}>
            {label(lead.status)}
          </span>{" "}
          <span className={`priority priority-${lead.priority}`}>
            {lead.priority}
          </span>
        </div>
      </header>
      <div className="detail-grid">
        <div>
          <section className="admin-panel">
            <h2>Enquiry details</h2>
            <dl className="detail-list">
              {details.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {lead.country_code && (
              <dl className="detail-list">
                <div><dt>Country</dt><dd>{new Intl.DisplayNames("en",{type:"region"}).of(lead.country_code)}</dd></div>
                <div><dt>City or town</dt><dd>{lead.city || "Not supplied"}</dd></div>
                <div><dt>Company</dt><dd>{lead.company_name || "Not supplied"}</dd></div>
                <div><dt>Customer type</dt><dd>{lead.customer_type}</dd></div>
                <div><dt>Service</dt><dd>{lead.service_requested}</dd></div>
                <div><dt>Tool</dt><dd>{lead.source_tool}</dd></div>
                <div><dt>Consent recorded</dt><dd>{lead.consent_at ? date(lead.consent_at) : "Not recorded"}</dd></div>
                <div><dt>Notification status</dt><dd>{lead.mail_status || "Legacy record"}</dd></div>
                <div><dt>Regional partner</dt><dd>{lead.regional_partner || "Unassigned"}</dd></div>
              </dl>
            )}
            {lead.structured_plan !== null && lead.structured_plan !== undefined && (
              <details className="customer-notes">
                <summary>Submitted plan, estimates and assumptions</summary>
                <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(lead.structured_plan,null,2)}</pre>
              </details>
            )}
            {lead.customer_notes && (
              <div className="customer-notes">
                <h3>Customer notes</h3>
                <p>{lead.customer_notes}</p>
              </div>
            )}
          </section>
          <CustomerOutreach
            leadId={lead.id}
            lead={lead}
            lastContacted={
              lead.last_contacted_at ? date(lead.last_contacted_at) : null
            }
            contactAttempts={contactAttempts}
          />
          <LeadEmailConversation
            items={conversation}
            unavailable={inboundUnavailable}
          />
          <section className="admin-panel">
            <div className="panel-head">
              <h2>Invoices</h2>
              <Link href={`/admin/invoices/new?lead=${lead.id}`}>
                Create invoice
              </Link>
            </div>
            <div className="latest-list">
              {(invoices || []).map((invoice) => (
                <Link key={invoice.id} href={`/admin/invoices/${invoice.id}`}>
                  <div>
                    <strong>{invoice.invoice_number}</strong>
                    <span>{invoice.status.replaceAll("_", " ")}</span>
                  </div>
                  <strong>
                    {new Intl.NumberFormat("en-GB", {
                      style: "currency",
                      currency: "GBP",
                    }).format(Number(invoice.total_pence) / 100)}
                  </strong>
                </Link>
              ))}
              {!invoices?.length && (
                <p className="admin-empty">No invoices for this lead.</p>
              )}
            </div>
          </section>
          <section className="admin-panel">
            <h2>Submitted photographs</h2>
            <LeadPhotos id={lead.id} photos={lead.photo_paths || []} />
          </section>
          <section className="admin-panel">
            <h2>Activity</h2>
            <div className="timeline">
              {activities.map((a) => (
                <article key={a.id}>
                  <i />
                  <div>
                    <strong>{a.description}</strong>
                    <time>{date(a.created_at)}</time>
                  </div>
                </article>
              ))}
              {!activities.length && (
                <p className="admin-empty">No activity recorded.</p>
              )}
            </div>
          </section>
        </div>
        <aside className="admin-panel editor-panel">
          <h2>Manage enquiry</h2>
          <LeadEditor lead={lead} />
        </aside>
      </div>
    </>
  );
}
