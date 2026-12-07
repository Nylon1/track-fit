"use client";

import { useRef } from "react";
import type { Snapshot } from "@/lib/enquiries/contract";
import { mountEnquiry, type Receipt } from "@/lib/enquiries/form";
import "@/lib/enquiries/styles.css";

async function post<T>(body:object):Promise<T> {
  const response=await fetch("/api/enquiries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await response.json();
  if (!response.ok) throw new Error(data.error || "Enquiry intake is temporarily unavailable.");
  return data as T;
}

export function ToolEnquiry({ snapshot }: {snapshot:Snapshot}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const surface=useRef<HTMLDivElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  return (
    <>
    <button ref={opener} type="button" className="col-span-full mb-5 inline-flex min-h-12 items-center justify-self-start rounded-full bg-[#B8F23D] px-6 py-3 font-bold text-[#111511] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
      onClick={() => {
        if (!dialog.current || !surface.current) return;
        const plan = {...snapshot,assumptions:["Website calculator inputs may include displayed defaults. Confirm only values you have measured or selected.",...(snapshot.assumptions ?? [])]};
        dialog.current.showModal();
        mountEnquiry(surface.current,{
          snapshot:plan,
          prepare:async ()=>(await post<{draft:string}>({action:"prepare",snapshot:plan})).draft,
          submit:payload=>post<Receipt>(payload),
          close:()=>dialog.current?.close(),
        });
      }}>Request a Free Quote</button>
    <dialog ref={dialog} aria-label="Request a Free Quote" onClose={()=>opener.current?.focus()}
      className="m-auto max-h-[92dvh] w-[min(95vw,760px)] overflow-auto rounded-2xl border-0 bg-[#111812] p-0 text-[#F4F1E8] backdrop:bg-black/70">
      <button type="button" aria-label="Close enquiry form" onClick={()=>dialog.current?.close()} className="sticky right-0 top-0 z-10 ml-auto block rounded-bl-lg bg-[#243829] px-4 py-2 text-white">Close</button>
      <div ref={surface} className="trackfit-enquiry" />
    </dialog>
    </>
  );
}
