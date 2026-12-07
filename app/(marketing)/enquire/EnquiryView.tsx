"use client";

import { useEffect, useRef } from "react";
import { snapshotSchema, type Snapshot } from "@/lib/enquiries/contract";
import { mountEnquiry, type Receipt } from "@/lib/enquiries/form";

async function call<T>(payload:object):Promise<T> {
  const res = await fetch("/api/enquiries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "The enquiry service is temporarily unavailable.");
  return data as T;
}

export default function EnquiryView({ tool }:{tool?:string}) {
  const parent = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const root=parent.current;
    if (!root) return;
    const start = async () => {
      let draft:string|undefined;
      let snapshot:Snapshot|undefined;
      const fragment = new URLSearchParams(location.hash.slice(1)).get("draft");
      try {
        const handover = fragment ?? (!tool ? sessionStorage.getItem("trackfit:enquiry-handover") : null);
        if (fragment) {
          sessionStorage.setItem("trackfit:enquiry-handover",fragment);
          history.replaceState(history.state,"",location.pathname+location.search);
        }
        if (handover) {
          const response = await call<{snapshot:Snapshot|null}>({action:"restore",draft:handover});
          draft=handover;
          snapshot=response.snapshot ?? undefined;
        } else if (tool) {
          const local = snapshotSchema.safeParse(JSON.parse(sessionStorage.getItem("trackfit:enquiry-plan") ?? "null"));
          snapshot = local.success && local.data.tool === tool ? local.data : {tool};
        }
      } catch { sessionStorage.removeItem("trackfit:enquiry-handover"); }
      if (!active) return;
      mountEnquiry(root,{
        snapshot,draft,
        prepare: async () => (await call<{draft:string}>({action:"prepare",snapshot})).draft,
        submit: payload => call<Receipt>(payload),
        close:tool || draft ? () => history.back() : undefined,
      });
    };
    void start();
    return () => { active=false; };
  },[tool]);
  return <div ref={parent} className="trackfit-enquiry" aria-label="TrackFit enquiry"><p>Opening the enquiry form…</p></div>;
}
