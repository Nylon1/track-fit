import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/site/SiteHeader";
import EnquiryView from "./EnquiryView";
import "@/lib/enquiries/styles.css";

export const metadata:Metadata = { title:"Request a Free Quote | TrackFit",description:"Send a worldwide curtain track enquiry." };

export default async function Enquire({searchParams}:{searchParams:Promise<{tool?:string}>}) {
  const {tool} = await searchParams;
  return <>
    <SiteHeader />
    <main className="min-h-screen bg-[#080A09] px-4 py-12 text-[#F4F1E8]">
      <div className="mx-auto max-w-3xl">
        <EnquiryView tool={tool && /^[a-z][a-z0-9_-]{1,79}$/.test(tool) ? tool : undefined} />
        <p className="mt-5"><Link href="/quote/postcode" className="underline">Use the existing UK installation quote journey</Link></p>
      </div>
    </main>
  </>;
}
