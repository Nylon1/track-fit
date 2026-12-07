import Link from "next/link";
import type { ReactNode } from "react";

export default function ToolLayout({children}:{children:ReactNode}) {
  return <>
    {children}
    <aside className="bg-[#142015] px-5 py-6 text-[#F4F1E8]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <p>Discuss your track measurements, specification or supply requirements with TrackFit.</p>
        <Link href="/enquire" className="rounded-full bg-[#B8F23D] px-5 py-3 font-bold text-[#111511]">Request a Free Quote</Link>
      </div>
    </aside>
  </>;
}
