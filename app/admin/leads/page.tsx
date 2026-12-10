"use client";

import { useEffect, useState } from "react";
import { formatIST } from "@/lib/formatDate";

type Lead = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  plan?: string | null;
  requirement: string;
  message: string | null;
  source?: string | null;
  status: string;
  notification_status?: string | null;
  customer_ack_status?: string | null;
  whatsapp_notify_status?: string | null;
  created_at: string;
};

const LEAD_STATUSES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "qualified", label: "Qualified" },
  { value: "converted", label: "Converted" },
  { value: "lost", label: "Lost" },
] as const;

const LEGACY_STATUS_LABELS: Record<string, string> = {
  closed: "Closed (Legacy)",
  archived: "Archived (Legacy)",
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  useEffect(() => {
    async function loadLeads() {
      setError("");
      try {
        const res = await fetch("/api/leads");
        const data = await res.json();
        if (!res.ok || !Array.isArray(data)) {
          setError(data?.error || "Unable to load leads.");
          setLeads([]);
          return;
        }
        setLeads(data);
      } catch {
        setError("Network error while loading leads.");
        setLeads([]);
      } finally {
        setLoading(false);
      }
    }
    loadLeads();
  }, []);

  async function updateStatus(id: string, nextStatus: string) {
    const previous = leads.find((l) => l.id === id)?.status;
    setError("");

    // Optimistic UI update
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status: nextStatus } : l))
    );

    try {
      const res = await fetch("/api/leads/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Failed to update lead status");
      }
    } catch (err: unknown) {
      if (previous !== undefined) {
        setLeads((prev) =>
          prev.map((l) => (l.id === id ? { ...l, status: previous } : l))
        );
      }
      setError((err as Error)?.message || "Could not update status.");
    }
  }

  const filteredLeads =
    statusFilter === "all"
      ? leads
      : leads.filter((l) => (l.status || "new").toLowerCase() === statusFilter);

  return (
    <div className="p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold">Leads ({leads.length})</h1>
          <p className="text-xs text-slate-400 mt-1">
            All historical and incoming website enquiries
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition ${
              statusFilter === "all"
                ? "bg-[#f3d07a] text-black border-[#f3d07a]"
                : "border-white/10 text-slate-300 hover:bg-white/5"
            }`}
          >
            All ({leads.length})
          </button>
          {LEAD_STATUSES.map((s) => {
            const count = leads.filter(
              (l) => (l.status || "new").toLowerCase() === s.value
            ).length;
            return (
              <button
                key={s.value}
                type="button"
                onClick={() => setStatusFilter(s.value)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition ${
                  statusFilter === s.value
                    ? "bg-[#f3d07a] text-black border-[#f3d07a]"
                    : "border-white/10 text-slate-300 hover:bg-white/5"
                }`}
              >
                {s.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/5 text-left">
            <tr>
              <th className="px-4 py-3">Lead</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Plan &amp; Requirement</th>
              <th className="px-4 py-3">Alerts</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Time (IST)</th>
            </tr>
          </thead>

          <tbody>
            {loading && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-6 text-center text-slate-400"
                >
                  Loading leads…
                </td>
              </tr>
            )}

            {!loading && filteredLeads.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-6 text-center text-slate-400"
                >
                  No leads found for this filter
                </td>
              </tr>
            )}

            {filteredLeads.map((lead) => {
              const currentStatus = (lead.status || "new").toLowerCase();
              const hasLegacyStatus =
                currentStatus in LEGACY_STATUS_LABELS;
              const hasDistinctMessage =
                Boolean(lead.message) && lead.message !== lead.requirement;

              return (
                <tr
                  key={lead.id}
                  className="border-t border-white/10 align-top"
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{lead.name}</div>
                    {lead.source && (
                      <span className="inline-block mt-1 rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">
                        {lead.source}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <div>{lead.email || "—"}</div>
                    {lead.phone && (
                      <div className="text-xs text-slate-400 mt-0.5">
                        {lead.phone}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 max-w-sm text-slate-300">
                    {lead.plan && (
                      <div className="text-xs font-semibold text-[#f3d07a] mb-1">
                        {lead.plan}
                      </div>
                    )}
                    <div className="whitespace-pre-line">
                      {lead.requirement || lead.message || "—"}
                    </div>
                    {hasDistinctMessage && (
                      <div className="mt-1.5 text-xs text-slate-400 border-l-2 border-white/15 pl-2 whitespace-pre-line">
                        Notes: {lead.message}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 text-xs">
                    {lead.notification_status ? (
                      <div className="space-y-1">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-medium ${
                            lead.notification_status === "sent"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : lead.notification_status === "failed"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-white/10 text-slate-300"
                          }`}
                        >
                          Admin: {lead.notification_status}
                        </span>
                        {lead.customer_ack_status && (
                          <div className="text-slate-400">
                            Ack: {lead.customer_ack_status}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <select
                      aria-label={`Lead status for ${lead.name}`}
                      value={currentStatus}
                      onChange={(e) => updateStatus(lead.id, e.target.value)}
                      className="bg-[#0b1220] border border-white/15 rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      {LEAD_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                      {hasLegacyStatus && (
                        <option value={currentStatus}>
                          {LEGACY_STATUS_LABELS[currentStatus]}
                        </option>
                      )}
                    </select>
                  </td>

                  <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                    {formatIST(lead.created_at)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
