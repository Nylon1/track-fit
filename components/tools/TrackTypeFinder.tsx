"use client";

import Link from "next/link";
import { ToolEnquiry } from "@/components/tools/ToolEnquiry";
import { findTrackType, type Opening, type Mounting, type Heading, type CurtainLoad, type TrackNeed } from "@/lib/tools/track-type";
import { useMemo, useState } from "react";

import { ToolResultActions } from "@/components/tools/ToolResultActions";

const openingLabels: Record<Opening, string> = {
  "standard-window": "Standard window",
  "patio-doors": "Patio or sliding doors",
  "bifold-doors": "Bifold doors",
  "bay-window": "Bay window",
  "corner-window": "Corner window",
  "room-divider": "Room divider",
};

const headingLabels: Record<Heading, string> = {
  pencil: "Pencil pleat",
  pinch: "Pinch pleat",
  wave: "Wave",
  unsure: "Not sure",
};

const loadLabels: Record<CurtainLoad, string> = {
  light: "Light",
  standard: "Standard",
  heavy: "Heavy",
};

export function TrackTypeFinder() {
  const [opening, setOpening] =
    useState<Opening>("standard-window");
  const [mounting, setMounting] =
    useState<Mounting>("unsure");
  const [heading, setHeading] =
    useState<Heading>("unsure");
  const [curtainLoad, setCurtainLoad] =
    useState<CurtainLoad>("standard");
  const [trackNeed, setTrackNeed] =
    useState<TrackNeed>("single");

  const recommendation = useMemo(
    () =>
      findTrackType(
        opening,
        mounting,
        heading,
        curtainLoad,
        trackNeed,
      ),
    [curtainLoad, heading, mounting, opening, trackNeed],
  );

  const optionClass = (selected: boolean) =>
    [
      "rounded-[22px] border p-5 text-left transition",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8F23D]",
      selected
        ? "border-[#B8F23D] bg-[#B8F23D]/10"
        : "border-white/10 bg-[#080A09] hover:border-white/25 hover:bg-white/[0.025]",
    ].join(" ");

  return (
    <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_430px]">
      <ToolEnquiry snapshot={{ tool:"curtain-track-type-finder", inputs:{opening, mounting, heading, curtainLoad, trackNeed}, estimates:recommendation, outstanding:recommendation.cautions }} />
      <div className="space-y-8">
        <section className="rounded-[30px] border border-white/10 bg-white/[0.035] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#B8F23D]">
            Step 1
          </p>

          <h2 className="mt-3 text-3xl font-semibold">
            What are you fitting?
          </h2>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {(
              [
                "standard-window",
                "patio-doors",
                "bifold-doors",
                "bay-window",
                "corner-window",
                "room-divider",
              ] as const
            ).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={opening === value}
                onClick={() => setOpening(value)}
                className={optionClass(opening === value)}
              >
                <span className="block font-semibold">
                  {openingLabels[value]}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-[30px] border border-white/10 bg-white/[0.035] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#B8F23D]">
            Step 2
          </p>

          <h2 className="mt-3 text-3xl font-semibold">
            Where could the track be mounted?
          </h2>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["ceiling", "Ceiling"],
                ["wall", "Wall"],
                ["unsure", "Not sure"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mounting === value}
                onClick={() => setMounting(value)}
                className={optionClass(mounting === value)}
              >
                <span className="block font-semibold">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-[30px] border border-white/10 bg-white/[0.035] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#B8F23D]">
            Step 3
          </p>

          <h2 className="mt-3 text-3xl font-semibold">
            Choose the curtain heading
          </h2>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {(
              [
                ["pencil", "Pencil pleat"],
                ["pinch", "Pinch pleat"],
                ["wave", "Wave"],
                ["unsure", "Not sure"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={heading === value}
                onClick={() => setHeading(value)}
                className={optionClass(heading === value)}
              >
                <span className="block font-semibold">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-[30px] border border-white/10 bg-white/[0.035] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#B8F23D]">
            Step 4
          </p>

          <h2 className="mt-3 text-3xl font-semibold">
            Choose the curtain load
          </h2>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {(["light", "standard", "heavy"] as const).map(
              (value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={curtainLoad === value}
                  onClick={() => setCurtainLoad(value)}
                  className={optionClass(
                    curtainLoad === value,
                  )}
                >
                  <span className="block font-semibold">
                    {loadLabels[value]}
                  </span>
                </button>
              ),
            )}
          </div>
        </section>

        <section className="rounded-[30px] border border-white/10 bg-white/[0.035] p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#B8F23D]">
            Step 5
          </p>

          <h2 className="mt-3 text-3xl font-semibold">
            Single or double track?
          </h2>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["single", "Single track"],
                ["double", "Double track"],
                ["unsure", "Not sure"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={trackNeed === value}
                onClick={() => setTrackNeed(value)}
                className={optionClass(trackNeed === value)}
              >
                <span className="block font-semibold">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <aside className="mx-auto w-full max-w-3xl xl:max-w-none">
        <div className="space-y-6 xl:sticky xl:top-24">
          <section className="tool-result-card overflow-hidden rounded-[32px] border border-[#B8F23D]/35 bg-[#B8F23D] text-[#080A09]">
            <div className="p-7 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.24em]">
                Recommended track type
              </p>

              <h2 className="mt-5 text-4xl font-semibold leading-tight tracking-[-0.04em]">
                {recommendation.title}
              </h2>

              <p className="mt-5 text-base leading-7 text-[#1C211A]">
                {recommendation.summary}
              </p>
            </div>

            <div className="border-t border-[#080A09]/15 p-5 sm:p-6">
              <div className="rounded-[24px] border border-[#080A09]/15 bg-[#F4F1E8]/65 p-5">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#080A09]/65">
                  Track visual
                </p>

                <div className="mt-7">
                  <div className="relative h-28 rounded-[20px] border border-[#080A09]/20 bg-white/75 p-5">
                    <div className="absolute inset-x-5 top-6 h-3 rounded-full bg-[#080A09]" />

                    {trackNeed === "double" && (
                      <div className="absolute inset-x-5 top-12 h-3 rounded-full bg-[#080A09]/55" />
                    )}

                    <div
                      className={[
                        "absolute inset-x-12 bottom-5 h-14 border-2 border-[#080A09]/25 bg-[#D8D7CF]/70",
                        opening === "bay-window"
                          ? "rounded-b-[50%]"
                          : opening === "corner-window"
                            ? "rounded-br-[50%]"
                            : "",
                      ].join(" ")}
                    />

                    <div className="absolute inset-x-0 bottom-2 text-center text-xs font-bold uppercase tracking-[0.14em] text-[#080A09]/55">
                      {openingLabels[opening]}
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-[18px] bg-[#080A09]/8 p-4 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#080A09]/60">
                        Mounting
                      </p>
                      <p className="mt-1 text-lg font-semibold capitalize">
                        {mounting}
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-[#080A09]/8 p-4 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#080A09]/60">
                        Heading
                      </p>
                      <p className="mt-1 text-lg font-semibold">
                        {headingLabels[heading]}
                      </p>
                    </div>

                    <div className="rounded-[18px] bg-[#080A09]/8 p-4 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#080A09]/60">
                        Layers
                      </p>
                      <p className="mt-1 text-lg font-semibold capitalize">
                        {trackNeed}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-[#080A09]/15 px-7 py-6 sm:px-8">
              <p className="font-semibold">
                Why this suits the project
              </p>

              <div className="mt-5 space-y-3">
                {recommendation.reasons.map((reason) => (
                  <div
                    key={reason}
                    className="flex items-start gap-3 rounded-[18px] bg-[#080A09]/8 p-4"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#080A09] text-sm font-bold text-[#B8F23D]">
                      âœ“
                    </span>
                    <p className="text-sm leading-6">
                      {reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <ToolResultActions
            toolName="Curtain Track Type Finder"
            resultTitle="Recommended track type"
            resultValue={recommendation.title}
            rows={[
              {
                label: "Opening",
                value: openingLabels[opening],
              },
              {
                label: "Mounting",
                value: mounting,
              },
              {
                label: "Heading",
                value: headingLabels[heading],
              },
              {
                label: "Curtain load",
                value: loadLabels[curtainLoad],
              },
              {
                label: "Track layers",
                value: trackNeed,
              },
            ]}
            notes={[
              recommendation.summary,
              ...recommendation.reasons,
              ...recommendation.cautions,
            ]}
            sharePath="/tools/curtain-track-type-finder"
          />

          <section className="rounded-[28px] border border-amber-300/25 bg-amber-200/8 p-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">
              Check before ordering
            </p>

            <div className="mt-4 space-y-2 text-sm leading-6 text-amber-50">
              {recommendation.cautions.map((caution) => (
                <p key={caution}>â€¢ {caution}</p>
              ))}
            </div>
          </section>

          <section className="rounded-[28px] border border-[#B8F23D]/25 bg-white/[0.035] p-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B8F23D]">
              Professional installation
            </p>

            <h2 className="mt-3 text-2xl font-semibold">
              Want the final track checked?
            </h2>

            <p className="mt-3 text-sm leading-6 text-[#AAACA4]">
              Send photos and basic measurements. TrackFit can review
              the track type, fixing surface and installation route.
            </p>

            <Link
              href="/quote/postcode"
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#B8F23D] px-5 font-semibold text-[#080A09]"
            >
              Get my installation quote
            </Link>
          </section>
        </div>
      </aside>
    </div>
  );
}
