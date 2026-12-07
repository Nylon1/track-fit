import Link from "next/link";
import { requireTrackfitAdmin } from "@/lib/supabase/server";
import { countryName } from "@/lib/enquiries/contract";

type Total = { country:string; tool:string; source:string; event:string; total:number };

export default async function Overview() {
  const {supabase}=await requireTrackfitAdmin("/admin/enquiry-overview");
  const {data,error}=await supabase.rpc("trackfit_enquiry_overview");
  const totals=(data ?? []) as Total[];
  return <>
    <header className="admin-header"><h1>Enquiry overview</h1><Link href="/admin/leads">View enquiries</Link></header>
    <section className="admin-panel">
      <h2>Last 90 days by country and tool</h2>
      {error && <p role="alert">Enquiry totals are temporarily unavailable.</p>}
      {!error && !totals.length && <p>No enquiry events have been recorded.</p>}
      {!!totals.length && <div style={{overflow:"auto"}}><table style={{width:"100%"}}>
        <thead><tr><th>Country</th><th>Source</th><th>Tool</th><th>Event</th><th>Total</th></tr></thead>
        <tbody>{totals.map(row=><tr key={[row.country,row.tool,row.source,row.event].join("/")}>
          <td>{row.country ? countryName(row.country) : "Unspecified"}</td><td>{row.source === "chatgpt" ? "TrackFit – ChatGPT" : "TrackFit – Website"}</td>
          <td>{row.tool}</td><td>{row.event}</td><td>{row.total}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  </>;
}
