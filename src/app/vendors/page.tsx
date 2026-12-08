"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Loading from "@/components/Loading";
import Avatar from "@/components/Avatar";
import VendorForm from "@/components/VendorForm";
import { usePagedList } from "@/lib/usePagedList";

type Vendor = {
  id: number;
  name: string;
  phone: string;
  photoUrl: string | null;
  isFavorite: boolean;
  address: string | null;
  outstanding: number;
  overdue: boolean;
  dueDate: string | null;
};

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "CLEARED", label: "Cleared" },
];

export default function VendorsPage() {
  const [adding, setAdding] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  // wait for a pause in typing before asking the server
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const {
    items: vendors,
    setItems: setVendors,
    total,
    summary,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMore,
    reload: load,
  } = usePagedList<Vendor, { totalPending: number; vendorCount: number }>(
    (offset, limit) =>
      `/api/vendors?limit=${limit}&offset=${offset}&status=${filter}&q=${encodeURIComponent(search)}`,
    [search, filter],
  );

  async function toggleFav(v: Vendor) {
    setVendors((prev) =>
      prev
        .map((x) => (x.id === v.id ? { ...x, isFavorite: !x.isFavorite } : x))
        .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.name.localeCompare(b.name)),
    );
    const res = await fetch(`/api/vendors/${v.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: !v.isFavorite }),
    });
    if (!res.ok) load();
  }

  const visible = vendors;

  return (
    <div className="space-y-4 pb-28">
      <PageHeader title="Vendors" subtitle="Who you sell to, and who owes what" />

      <div className="mt-4 space-y-4 px-4">
      <input
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
        placeholder="Search vendor or shop name"
        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5"
      />

      <div className="flex justify-end">
        <Link href="/vendors/statement" className="text-sm font-medium text-blue-700">
          All statements →
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs text-gray-500">Total pending</p>
          <p className="text-2xl font-bold text-orange-600">{summary ? `₹${summary.totalPending.toLocaleString("en-IN")}` : "—"}</p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs text-gray-500">Vendors</p>
          <p className="text-2xl font-bold text-gray-900">{summary ? summary.vendorCount : "—"}</p>
        </div>
      </div>

      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              filter === f.key ? "bg-blue-800 text-white" : "bg-white text-gray-600 border border-gray-200"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Loading />
      ) : (
      <ul className="space-y-2">
        {visible.map((v) => (
          <li key={v.id} className="relative">
            <Link
              href={`/vendors/${v.id}`}
              className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 pl-11"
            >
              <Avatar name={v.name} photoUrl={v.photoUrl} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-gray-900">{v.name}</p>
                <p className="text-sm text-gray-500">{v.phone}</p>
              </div>
              <div className="shrink-0 text-right">
                {v.outstanding > 0 ? (
                  <>
                    <p className="font-bold text-orange-600">₹{v.outstanding.toLocaleString("en-IN")}</p>
                    {v.overdue ? (
                      <span className="inline-block rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">
                        Overdue
                      </span>
                    ) : v.dueDate ? (
                      <span className="inline-block rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                        Pays {new Date(v.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="font-bold text-green-700">₹0</p>
                    <span className="inline-block rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                      Paid
                    </span>
                  </>
                )}
              </div>
            </Link>
            <button
              onClick={() => toggleFav(v)}
              aria-label={v.isFavorite ? "Unpin vendor" : "Pin vendor"}
              className="absolute left-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center"
            >
              <StarIcon filled={v.isFavorite} />
            </button>
          </li>
        ))}
      </ul>
      )}

      {!loading && !error && visible.length === 0 && <p className="text-center text-sm text-gray-400">No vendors in this view.</p>}
      {error && (
        <button onClick={() => load()} className="w-full rounded-lg bg-white py-2.5 text-sm text-red-600">
          Could not load vendors. Tap to retry
        </button>
      )}
      {hasMore && !loading && (
        <button
          onClick={loadMore}
          disabled={loadingMore}
          className="w-full rounded-xl border border-gray-200 bg-white py-3 text-sm font-medium text-blue-700 disabled:opacity-50"
        >
          {loadingMore ? "Loading…" : `Load more (${visible.length} of ${total})`}
        </button>
      )}
      </div>

      <div className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] left-0 right-0 z-30 border-t border-gray-200 bg-white p-4">
        <button
          onClick={() => setAdding(true)}
          className="w-full rounded-xl bg-blue-800 py-3.5 text-base font-semibold text-white active:bg-blue-900"
        >
          + Add Vendor
        </button>
      </div>

      {adding && (
        <VendorForm
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-5 w-5 ${filled ? "fill-amber-400 text-amber-400" : "fill-none text-gray-300"}`} stroke="currentColor" strokeWidth="1.8">
      <path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8L12 3Z" strokeLinejoin="round" />
    </svg>
  );
}
