import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "ParshAgent Case Study | ParshWebCraft",
  description:
    "Case study of ParshAgent, an autonomous AI voice calling and WhatsApp CRM platform built by ParshWebCraft.",
};

export default function CarbonAICaseStudy() {
  return (
    <main className="max-w-4xl mx-auto px-6 py-24">
      <header className="mb-14">
        <h1 className="text-4xl font-bold mb-4">
          ParshAgent — Autonomous AI Calling & WhatsApp CRM
        </h1>
        <p className="text-slate-400 max-w-2xl">
          An autonomous AI sales engine designed to call leads in 60s in fluid Hindi & English, qualify customer budgets, and automate WhatsApp sales workflows.
        </p>
      </header>

      {/* Overview */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-3">Project Overview</h2>
        <p className="text-slate-400">
          ParshAgent (parshagent.com) was built to solve the challenge of slow lead response times for Indian businesses. By combining conversational voice AI in Hindi, English, and Hinglish with official Meta WhatsApp Cloud API integrations, the platform automatically contacts incoming inquiries within 60 seconds, qualifies their budget, and closes sales appointments without human intervention.
        </p>
      </section>

      {/* What We Built */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-3">Key Features</h2>
        <ul className="list-disc list-inside text-slate-400 space-y-2">
          <li>Automated Voice Calling with natural, customizable AI voices</li>
          <li>Real-time call transcription and user intent detection</li>
          <li>Executive post-call sentiment summaries and analysis</li>
          <li>CRM integration to log call status, duration, and conversion rates</li>
          <li>Telemetry dashboard with charts monitoring active agents and call volume</li>
        </ul>
      </section>

      {/* Tech Stack */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-3">Tech Stack</h2>
        <ul className="list-disc list-inside text-slate-400 space-y-2">
          <li>Next.js & React (App Router)</li>
          <li>Twilio API & WebSockets for audio streaming</li>
          <li>Generative AI & LLM Voice Models</li>
          <li>Tailwind CSS & Chart.js for data visualization</li>
        </ul>
      </section>

      {/* Outcome */}
      <section className="mb-16">
        <h2 className="text-2xl font-semibold mb-3">Outcome</h2>
        <p className="text-slate-400">
          The system enables businesses to handle hundreds of concurrent automated calls with sub-second audio response latency, freeing up support teams and providing managers with deep, structured analytical summaries of customer feedback.
        </p>
      </section>

      {/* Live project link */}
      <div className="mb-12">
        <a
          href="https://www.parshagent.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block px-5 py-2.5 rounded-full bg-amber-400 text-black font-semibold text-sm hover:brightness-95 transition"
        >
          Visit ParshAgent Live (parshagent.com) →
        </a>
      </div>

      {/* Back link */}
      <Link
        href="/case-studies"
        className="text-amber-400 hover:underline"
      >
        ← Back to Case Studies
      </Link>
    </main>
  );
}
