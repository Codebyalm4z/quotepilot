import Link from "next/link";
import { ArrowRight, ShieldCheck, FileText, Sparkles, Layers } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              QP
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              QuotePilot
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 transition-colors"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <p className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              Multi-tenant B2B SaaS for Indian Wholesalers
            </p>
            <h1 className="mt-5 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              Wholesale quotations, GST pricing, and orders in one workspace.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              Built for Fashion, Industrial, Textile, Electronics, and General
              wholesale suppliers. Turn customer enquiries into accurate,
              supplier-priced quotation drafts with mandatory human approval.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 transition-colors"
              >
                <span>Open Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Create Business Account
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <Layers className="h-5 w-5 text-indigo-600" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900">
                Industry-Ready Catalogue
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Flexible attributes for Fashion (Kurtis, Shirts, Shoes),
                Industrial (Steel, Pipes, Valves, Fittings), Textile, and more.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <FileText className="h-5 w-5 text-indigo-600" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900">
                GST-Compliant Quotations
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Quantity-based wholesale tiers, customer discounts, transparent
                GST calculations, and professional PDF generation.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900">
                AI Enquiry Extraction
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Parse WhatsApp or email enquiries into catalogue-matched draft
                quotations without ever inventing prices or stock.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <h2 className="mt-3 text-sm font-semibold text-slate-900">
                Tenant-Isolated Data
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Row-level security backed by PostgreSQL so each wholesale
                business operates in an isolated workspace.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
