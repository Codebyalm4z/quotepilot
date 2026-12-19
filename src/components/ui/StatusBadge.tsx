import React from "react";

const STATUS_STYLES: Record<string, string> = {
  Draft: "bg-slate-100 text-slate-700 border-slate-200",
  "Pending Approval": "bg-amber-50 text-amber-800 border-amber-200",
  Approved: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Sent: "bg-sky-50 text-sky-700 border-sky-200",
  Accepted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 border-rose-200",
  Expired: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  Confirmed: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Processing: "bg-sky-50 text-sky-700 border-sky-200",
  Dispatched: "bg-violet-50 text-violet-700 border-violet-200",
  Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Cancelled: "bg-rose-50 text-rose-700 border-rose-200",
  Normal: "bg-slate-100 text-slate-700 border-slate-200",
  High: "bg-amber-50 text-amber-800 border-amber-200",
  Urgent: "bg-rose-50 text-rose-700 border-rose-200",
  Received: "bg-slate-100 text-slate-700 border-slate-200",
  "Needs Information": "bg-amber-50 text-amber-800 border-amber-200",
  "Ready for Review": "bg-indigo-50 text-indigo-700 border-indigo-200",
  Converted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Failed: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusBadge({ status }: { status: string }) {
  const style =
    STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      {status}
    </span>
  );
}
