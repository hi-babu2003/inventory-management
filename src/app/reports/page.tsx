"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/PageHeader";
import Loading from "@/components/Loading";
import Avatar from "@/components/Avatar";

type Rate = { name: string; amount: number; qty: number; unit: string; avgRate: number; minRate: number; maxRate: number };
type ReportData = {
  totalSales: number;
  moneyReceived: number;
  billToReceive: number;
  pending: { overdue: number; notDue: number; noDate: number };
  salesCount: number;
  creditGiven: number;
  rates: Rate[];
  weekly: { weekOf: string; sales: number; received: number; count: number }[];
  topVendors: { id: number; name: string; amount: number; count: number }[];
};
type VendorRow = {
  id: number;
  name: string;
  phone: string;
  photoUrl: string | null;
  isFavorite: boolean;
  sales: number;
  salesCount: number;
  received: number;
  outstanding: number;
  overdue: number;
  overdueDays: number;
};
type BillItem = { name: string; qty: number; unit: string; rate: number; amount: number };
type Status = "PAID" | "PARTIAL" | "CREDIT";
type Bill = { id: number; date: string; dueDate: string | null; total: number; paid: number; due: number; status: Status; items: BillItem[] };
type VendorDetail = {
  vendor: { id: number; name: string; phone: string; photoUrl: string | null };
  totalSales: number;
  salesCount: number;
  received: number;
  outstanding: number;
  overdue: number;
  fish: { name: string; qty: number; amount: number; unit: string }[];
  sales: Bill[];
};
type SalesReport = {
  count: number;
  total: number;
  paid: number;
  pending: number;
  sales: (Bill & { vendorId: number; vendor: string })[];
};
type Dues = {
  aging: { overdue1to7: number; overdue8to15: number; overdue16plus: number; dueNext7: number; dueLater: number; noDate: number };
  upcoming: { date: string; amount: number }[];
  overdueVendors: { id: number; name: string; phone: string; overdue: number; oldestDays: number; bills: number }[];
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const qtyLabel = (q: number, u: string) => `${q}${u === "KG" ? "kg" : "pc"}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const PAGE = 30;

const RANGES = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "custom", label: "Custom" },
];
const TABS = [
  { key: "overall", label: "Overall" },
  { key: "sales", label: "Sales" },
  { key: "vendors", label: "Vendors" },
  { key: "dues", label: "Dues" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const STATUS_STYLE: Record<Status, string> = {
  PAID: "bg-green-100 text-green-700",
  PARTIAL: "bg-amber-100 text-amber-700",
  CREDIT: "bg-red-100 text-red-700",
};
const STATUS_LABEL: Record<Status, string> = { PAID: "Paid", PARTIAL: "Partial", CREDIT: "Credit" };

function waLink(phone: string, text: string) {
  return `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
}

function StatusTag({ s }: { s: Status }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[s]}`}>{STATUS_LABEL[s]}</span>;
}

/** Due-date hint for a bill that still has a balance. */
function dueHint(iso: string | null) {
  if (!iso) return null;
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: `Overdue ${-days}d`, cls: "text-red-600" };
  if (days === 0) return { text: "Due today", cls: "text-orange-600" };
  return { text: `Due in ${days}d`, cls: "text-gray-500" };
}

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>("overall");
  const [range, setRange] = useState("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [rows, setRows] = useState<VendorRow[]>([]);
  const [detail, setDetail] = useState<VendorDetail | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [dues, setDues] = useState<Dues | null>(null);
  const [vSearch, setVSearch] = useState("");
  const [vFilter, setVFilter] = useState<"all" | "pending" | "overdue">("all");
  const [vSort, setVSort] = useState<"pending" | "sales" | "name">("pending");
  const [sSearch, setSSearch] = useState("");
  const [sQ, setSQ] = useState(""); // debounced
  const [sStatus, setSStatus] = useState<"all" | "paid" | "partial" | "credit">("all");
  const [salesData, setSalesData] = useState<SalesReport | null>(null);
  const [salesLoadingMore, setSalesLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const qs = `range=${range}${range === "custom" ? `&from=${from}&to=${to}` : ""}`;
  const badRange = range === "custom" && from > to;
  const usesRange = tab !== "dues";

  useEffect(() => {
    const t = setTimeout(() => setSQ(sSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [sSearch]);

  useEffect(() => {
    if (badRange && usesRange) return;
    let cancelled = false;
    setLoading(true);
    let url: string;
    if (tab === "overall") url = `/api/reports?${qs}`;
    else if (tab === "sales") url = `/api/reports/sales?${qs}&status=${sStatus}&q=${encodeURIComponent(sQ)}&limit=${PAGE}&offset=0`;
    else if (tab === "dues") url = "/api/reports/dues";
    else url = detailId ? `/api/reports/vendors/${detailId}?${qs}` : `/api/reports/vendors?${qs}`;
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (tab === "overall") setData(d);
        else if (tab === "sales") setSalesData(d);
        else if (tab === "dues") setDues(d);
        else if (detailId) setDetail(d);
        else setRows(d);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, qs, detailId, badRange, usesRange, sStatus, sQ]);

  async function loadMoreSales() {
    if (!salesData) return;
    setSalesLoadingMore(true);
    const r = await fetch(
      `/api/reports/sales?${qs}&status=${sStatus}&q=${encodeURIComponent(sQ)}&limit=${PAGE}&offset=${salesData.sales.length}`,
    );
    const more: SalesReport = await r.json();
    setSalesData({ ...salesData, sales: [...salesData.sales, ...more.sales] });
    setSalesLoadingMore(false);
  }

  const maxAmount = data?.rates[0]?.amount || 1;
  const vq = vSearch.trim().toLowerCase();
  const visibleRows = rows
    .filter((r) => !vq || r.name.toLowerCase().includes(vq))
    .filter((r) => (vFilter === "pending" ? r.outstanding > 0 : vFilter === "overdue" ? r.overdue > 0 : true))
    .sort((a, b) =>
      vSort === "name" ? a.name.localeCompare(b.name) : vSort === "sales" ? b.sales - a.sales : b.outstanding - a.outstanding,
    );

  const periodLabel = `${RANGES.find((r) => r.key === range)?.label}${range === "custom" ? ` (${from} to ${to})` : ""}`;

  async function handleDownload() {
    if (!data) return;
    setGenerating(true);
    try {
      const { default: jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const margin = 40;
      let y = margin;
      const rs = (n: number) => `Rs.${n.toLocaleString("en-IN")}`;
      const line = (left: string, right?: string, bold = false) => {
        if (y > 790) {
          doc.addPage();
          y = margin;
        }
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.text(left, margin, y);
        if (right) doc.text(right, 555, y, { align: "right" });
        y += 18;
      };

      doc.setFontSize(16);
      doc.text(`Report - ${periodLabel}`, margin, y);
      y += 26;
      doc.setFontSize(11);
      line("Total sales", rs(data.totalSales));
      line("Bills", String(data.salesCount));
      line("Money received", rs(data.moneyReceived));
      line("Bill to receive (total pending)", rs(data.billToReceive));
      line("   Overdue", rs(data.pending.overdue));
      line("   Not yet due", rs(data.pending.notDue));
      line("   No due date / opening balance", rs(data.pending.noDate));
      y += 12;

      line("Fish sold: kg, average rate, amount", undefined, true);
      for (const f of data.rates) line(`${f.name}  ${qtyLabel(f.qty, f.unit)} @ ${rs(f.avgRate)}`, rs(f.amount));
      y += 12;

      if (data.weekly.length > 1) {
        line("Week-wise (week starting)", undefined, true);
        for (const w of data.weekly) line(`${w.weekOf}  ${w.count} bills, received ${rs(w.received)}`, rs(w.sales));
        y += 12;
      }
      line("Top vendors", undefined, true);
      for (const v of data.topVendors) line(`${v.name} (${v.count} bills)`, rs(v.amount));

      doc.save(`report-${range}.pdf`);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <PageHeader title="Reports" subtitle="Sales performance at a glance" />

      <div className="mt-4 space-y-4 px-4">
        {!(tab === "vendors" && detailId) && (
          <div className="flex rounded-xl bg-gray-100 p-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex-1 rounded-lg py-2 text-[13px] font-semibold ${
                  tab === t.key ? "bg-white text-blue-800 shadow-sm" : "text-gray-500"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {usesRange && (
          <>
            <div className="flex gap-1.5">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  onClick={() => {
                    if (r.key === "custom" && !from) {
                      setFrom(todayStr());
                      setTo(todayStr());
                    }
                    setRange(r.key);
                  }}
                  className={`min-w-0 flex-1 rounded-full py-2 text-[13px] font-semibold ${
                    range === r.key ? "bg-blue-800 text-white" : "bg-white text-gray-600 border border-gray-200"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {range === "custom" && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={from}
                  max={to}
                  onChange={(e) => setFrom(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm"
                />
                <span className="text-gray-400">to</span>
                <input
                  type="date"
                  value={to}
                  min={from}
                  onChange={(e) => setTo(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-2 text-sm"
                />
              </div>
            )}
            {badRange && <p className="text-sm text-red-600">From date must be on or before To date.</p>}
          </>
        )}

        {tab === "sales" && (
          <div className="space-y-2">
            <input
              value={sSearch}
              onChange={(e) => setSSearch(e.target.value)}
              placeholder="Search vendor or fish"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5"
            />
            <Chips
              value={sStatus}
              onChange={setSStatus}
              options={[
                ["all", "All"],
                ["paid", "Paid"],
                ["partial", "Partial"],
                ["credit", "Credit"],
              ]}
            />
          </div>
        )}

        {loading && !(badRange && usesRange) ? (
          <Loading />
        ) : badRange && usesRange ? null : tab === "dues" ? (
          <DuesView dues={dues} />
        ) : tab === "sales" ? (
          <SalesView
            data={salesData}
            onMore={loadMoreSales}
            loadingMore={salesLoadingMore}
          />
        ) : tab === "vendors" ? (
          detailId ? (
            <VendorDetailView
              detail={detail}
              periodLabel={periodLabel}
              onBack={() => {
                setDetailId(null);
                setDetail(null);
              }}
            />
          ) : (
            <>
              <input
                value={vSearch}
                onChange={(e) => setVSearch(e.target.value)}
                placeholder="Search vendor"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5"
              />
              <Chips
                value={vFilter}
                onChange={setVFilter}
                options={[
                  ["all", "All"],
                  ["pending", "Has pending"],
                  ["overdue", "Overdue"],
                ]}
              />
              <div className="flex items-center gap-2 text-xs text-gray-500">
                Sort by
                <Chips
                  small
                  value={vSort}
                  onChange={setVSort}
                  options={[
                    ["pending", "Pending"],
                    ["sales", "Sales"],
                    ["name", "Name"],
                  ]}
                />
              </div>
              <ul className="space-y-2">
                {visibleRows.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => {
                        setDetail(null);
                        setDetailId(r.id);
                      }}
                      className="w-full rounded-xl border border-gray-100 bg-white p-3 text-left active:bg-blue-50"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={r.name} photoUrl={r.photoUrl} size={40} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-gray-900">{r.name}</p>
                          <p className="text-xs text-gray-500">
                            {r.salesCount} sale{r.salesCount === 1 ? "" : "s"} in period
                          </p>
                        </div>
                        <p className="font-bold text-gray-900">{inr(r.sales)}</p>
                      </div>
                      <div className="mt-2 flex justify-between border-t border-gray-100 pt-2 text-xs text-gray-500">
                        <span>
                          Received <b className="text-green-700">{inr(r.received)}</b>
                        </span>
                        <span>
                          Pending <b className="text-orange-600">{inr(r.outstanding)}</b>
                        </span>
                      </div>
                      {r.overdue > 0 && (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          {inr(r.overdue)} overdue · {r.overdueDays}d late
                        </p>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              {visibleRows.length === 0 && <p className="text-center text-sm text-gray-400">No vendors found.</p>}
            </>
          )
        ) : (
          <OverallView data={data} maxAmount={maxAmount} />
        )}

        {tab === "overall" && (
          <button
            onClick={handleDownload}
            disabled={generating || !data}
            className="w-full rounded-xl bg-blue-800 py-3.5 text-base font-semibold text-white disabled:opacity-50 active:bg-blue-900"
          >
            {generating ? "Preparing…" : "Download Report"}
          </button>
        )}
      </div>
    </div>
  );
}

function Chips<T extends string>({
  value,
  onChange,
  options,
  small,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
  small?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([k, label]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={`rounded-full font-semibold ${small ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-[13px]"} ${
            value === k ? "bg-blue-800 text-white" : "border border-gray-200 bg-white text-gray-600"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function OverallView({ data, maxAmount }: { data: ReportData | null; maxAmount: number }) {
  const weekLabel = (iso: string) => shortDate(`${iso}T00:00:00`);
  return (
    <>
      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <p className="text-xs text-gray-500">Total sales</p>
        <p className="text-2xl font-bold text-gray-900">₹{data?.totalSales.toLocaleString("en-IN") ?? "—"}</p>
        <p className="text-xs text-gray-400">
          {data?.salesCount ?? 0} sale{data?.salesCount === 1 ? "" : "s"} · credit given {inr(data?.creditGiven ?? 0)}
        </p>
        <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2 text-sm">
          <span className="text-gray-500">
            Money received <span className="font-semibold text-green-700">₹{data?.moneyReceived.toLocaleString("en-IN") ?? "—"}</span>
          </span>
          <span className="text-gray-500">
            Bill to receive <span className="font-semibold text-orange-600">₹{data?.billToReceive.toLocaleString("en-IN") ?? "—"}</span>
          </span>
        </div>
      </div>

      {data && data.billToReceive > 0 && (
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <h2 className="mb-2 font-semibold text-gray-900">Pending money</h2>
          <div className="space-y-1.5 text-sm">
            <p className="flex justify-between">
              <span className="text-red-600">Overdue (past due date)</span>
              <b className="text-red-600">{inr(data.pending.overdue)}</b>
            </p>
            <p className="flex justify-between">
              <span className="text-gray-600">Not yet due</span>
              <b className="text-gray-900">{inr(data.pending.notDue)}</b>
            </p>
            <p className="flex justify-between">
              <span className="text-gray-600">No due date / opening balance</span>
              <b className="text-gray-900">{inr(data.pending.noDate)}</b>
            </p>
          </div>
        </div>
      )}

      {data && data.weekly.length > 1 && (
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <h2 className="mb-2 font-semibold text-gray-900">Week by week</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400">
                <th className="pb-1 font-medium">Week of</th>
                <th className="pb-1 text-right font-medium">Sales</th>
                <th className="pb-1 text-right font-medium">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.weekly.map((w) => (
                <tr key={w.weekOf}>
                  <td className="py-1.5 text-gray-700">
                    {weekLabel(w.weekOf)} <span className="text-xs text-gray-400">· {w.count}</span>
                  </td>
                  <td className="py-1.5 text-right font-semibold text-gray-900">{inr(w.sales)}</td>
                  <td className="py-1.5 text-right font-semibold text-green-700">{inr(w.received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <h2 className="mb-3 font-semibold text-gray-900">Sales &amp; rates by fish</h2>
        {!data || data.rates.length === 0 ? (
          <p className="text-sm text-gray-400">No sales in this period yet.</p>
        ) : (
          <ul className="space-y-3">
            {data.rates.map((f) => (
              <li key={f.name}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-800">
                    {f.name} <span className="text-xs text-gray-400">{qtyLabel(f.qty, f.unit)}</span>
                  </span>
                  <span className="font-semibold text-gray-900">₹{f.amount.toLocaleString("en-IN")}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${Math.max(4, Math.round((f.amount / maxAmount) * 100))}%` }}
                  />
                </div>
                <p className="mt-0.5 text-xs text-gray-400">
                  Avg {inr(f.avgRate)}/{f.unit === "KG" ? "kg" : "pc"}
                  {f.minRate !== f.maxRate && ` · low ${inr(f.minRate)} · high ${inr(f.maxRate)}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <h2 className="mb-3 font-semibold text-gray-900">Top vendors</h2>
        {!data || data.topVendors.length === 0 ? (
          <p className="text-sm text-gray-400">No sales in this period yet.</p>
        ) : (
          <ul className="space-y-2">
            {data.topVendors.map((v) => (
              <li key={v.id} className="flex items-center justify-between text-sm">
                <span className="font-medium text-gray-800">
                  {v.name} <span className="text-xs text-gray-400">{v.count} sale{v.count === 1 ? "" : "s"}</span>
                </span>
                <span className="font-semibold text-gray-900">{inr(v.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function BillCard({ bill, title }: { bill: Bill; title: React.ReactNode }) {
  const hint = bill.due > 0 ? dueHint(bill.dueDate) : null;
  return (
    <li className="rounded-xl border border-gray-100 bg-white p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{title}</p>
          <p className="text-xs text-gray-400">
            #{bill.id} · {shortDate(bill.date)}
          </p>
        </div>
        <StatusTag s={bill.status} />
      </div>
      <ul className="mt-2 space-y-0.5 text-xs text-gray-600">
        {bill.items.map((it, i) => (
          <li key={i} className="flex justify-between">
            <span>
              {it.name} · {qtyLabel(it.qty, it.unit)} × {inr(it.rate)}
            </span>
            <span>{inr(it.amount)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2 text-xs">
        <span className="text-gray-500">
          Total <b className="text-gray-900">{inr(bill.total)}</b>
        </span>
        <span className="text-gray-500">
          Paid <b className="text-green-700">{inr(bill.paid)}</b>
        </span>
        <span className="text-gray-500">
          Due <b className="text-orange-600">{inr(bill.due)}</b>
        </span>
      </div>
      {hint && <p className={`mt-1 text-xs font-medium ${hint.cls}`}>{hint.text}</p>}
    </li>
  );
}

function SalesView({ data, onMore, loadingMore }: { data: SalesReport | null; onMore: () => void; loadingMore: boolean }) {
  if (!data) return <Loading />;
  const rate = data.total > 0 ? Math.round((data.paid / data.total) * 100) : 0;
  return (
    <>
      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xs text-gray-500">Sales</p>
            <p className="font-bold text-gray-900">{inr(data.total)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Received</p>
            <p className="font-bold text-green-700">{inr(data.paid)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Pending</p>
            <p className="font-bold text-orange-600">{inr(data.pending)}</p>
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-green-600" style={{ width: `${rate}%` }} />
        </div>
        <p className="mt-1 text-xs text-gray-400">
          {rate}% collected · {data.count} bill{data.count === 1 ? "" : "s"}
        </p>
      </div>
      <ul className="space-y-2">
        {data.sales.map((b) => (
          <BillCard key={b.id} bill={b} title={b.vendor} />
        ))}
      </ul>
      {data.sales.length === 0 && <p className="text-center text-sm text-gray-400">No bills found.</p>}
      {data.sales.length < data.count && (
        <button
          onClick={onMore}
          disabled={loadingMore}
          className="w-full rounded-xl border border-blue-200 bg-white py-3 text-sm font-semibold text-blue-800 disabled:opacity-50"
        >
          {loadingMore ? "Loading…" : `Load more (${data.count - data.sales.length} left)`}
        </button>
      )}
    </>
  );
}

function DuesView({ dues }: { dues: Dues | null }) {
  if (!dues) return <Loading />;
  const a = dues.aging;
  const buckets: [string, number, string][] = [
    ["Overdue 1–7 days", a.overdue1to7, "text-orange-600"],
    ["Overdue 8–15 days", a.overdue8to15, "text-red-500"],
    ["Overdue 16+ days", a.overdue16plus, "text-red-700"],
    ["Due in next 7 days", a.dueNext7, "text-blue-700"],
    ["Due later", a.dueLater, "text-gray-700"],
    ["No due date / opening balance", a.noDate, "text-gray-700"],
  ];
  return (
    <>
      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <h2 className="mb-2 font-semibold text-gray-900">Pending by age</h2>
        <ul className="space-y-1.5 text-sm">
          {buckets.map(([label, amount, cls]) => (
            <li key={label} className="flex justify-between">
              <span className="text-gray-600">{label}</span>
              <b className={cls}>{inr(amount)}</b>
            </li>
          ))}
        </ul>
      </div>

      {dues.upcoming.length > 0 && (
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <h2 className="mb-2 font-semibold text-gray-900">Expected in next 7 days</h2>
          <ul className="space-y-1.5 text-sm">
            {dues.upcoming.map((u) => (
              <li key={u.date} className="flex justify-between">
                <span className="text-gray-600">{shortDate(`${u.date}T00:00:00`)}</span>
                <b className="text-gray-900">{inr(u.amount)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <h2 className="mb-2 font-semibold text-gray-900">Overdue vendors</h2>
        {dues.overdueVendors.length === 0 ? (
          <p className="text-sm text-gray-400">Nobody is overdue.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {dues.overdueVendors.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900">{v.name}</p>
                  <p className="text-xs text-red-600">
                    {inr(v.overdue)} · {v.bills} bill{v.bills === 1 ? "" : "s"} · {v.oldestDays}d late
                  </p>
                </div>
                <a
                  href={waLink(
                    v.phone,
                    `Hello ${v.name}, a gentle reminder: ${inr(v.overdue)} is pending for your fish purchases (oldest ${v.oldestDays} days past due). Please pay at your earliest. Thank you.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white active:bg-green-700"
                >
                  Remind
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function VendorDetailView({ detail, onBack, periodLabel }: { detail: VendorDetail | null; onBack: () => void; periodLabel: string }) {
  if (!detail) return <Loading />;
  const maxF = detail.fish[0]?.amount || 1;
  const kg = detail.fish.reduce((s, f) => s + (f.unit === "KG" ? f.qty : 0), 0);
  const lastBuy = detail.sales[0]?.date;
  const statement = `Hello ${detail.vendor.name}, your statement (${periodLabel}): purchases ${inr(detail.totalSales)} in ${detail.salesCount} bill${
    detail.salesCount === 1 ? "" : "s"
  }, paid ${inr(detail.received)}. Total pending balance: ${inr(detail.outstanding)}${
    detail.overdue > 0 ? ` (overdue ${inr(detail.overdue)})` : ""
  }. Thank you.`;
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm font-medium text-blue-700">
        ← All vendors
      </button>
      <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3">
        <Avatar name={detail.vendor.name} photoUrl={detail.vendor.photoUrl} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-gray-900">{detail.vendor.name}</p>
          <p className="text-sm text-gray-500">{detail.vendor.phone}</p>
        </div>
        <a
          href={waLink(detail.vendor.phone, statement)}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white active:bg-green-700"
        >
          Send statement
        </a>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-100 bg-white p-3">
          <p className="text-xs text-gray-500">Purchases ({detail.salesCount})</p>
          <p className="text-lg font-bold text-gray-900">{inr(detail.totalSales)}</p>
          <p className="text-xs text-gray-400">{Math.round(kg * 100) / 100} kg{lastBuy ? ` · last ${shortDate(lastBuy)}` : ""}</p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-3">
          <p className="text-xs text-gray-500">Paid in period</p>
          <p className="text-lg font-bold text-green-700">{inr(detail.received)}</p>
        </div>
        <div className="col-span-2 rounded-xl border border-gray-100 bg-white p-3">
          <p className="text-xs text-gray-500">Total pending balance</p>
          <p className="text-lg font-bold text-orange-600">{inr(detail.outstanding)}</p>
          {detail.overdue > 0 && <p className="text-xs font-medium text-red-600">{inr(detail.overdue)} of this is overdue</p>}
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-4">
        <h2 className="mb-3 font-semibold text-gray-900">Fish bought</h2>
        {detail.fish.length === 0 ? (
          <p className="text-sm text-gray-400">No purchases in this period.</p>
        ) : (
          <ul className="space-y-3">
            {detail.fish.map((f) => (
              <li key={f.name}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-800">
                    {f.name} <span className="text-xs text-gray-400">{qtyLabel(f.qty, f.unit)}</span>
                  </span>
                  <span className="font-semibold text-gray-900">{inr(f.amount)}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.max(4, Math.round((f.amount / maxF) * 100))}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h2 className="mb-2 font-semibold text-gray-900">Purchase history</h2>
        {detail.sales.length === 0 ? (
          <p className="text-sm text-gray-400">No purchases in this period.</p>
        ) : (
          <ul className="space-y-2">
            {detail.sales.map((s) => (
              <BillCard key={s.id} bill={s} title={shortDate(s.date)} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
