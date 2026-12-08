"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/PageHeader";
import Loading from "@/components/Loading";
import Avatar from "@/components/Avatar";

type Vendor = {
  id: number;
  name: string;
  phone: string;
  photoUrl: string | null;
  isFavorite: boolean;
  outstanding: number;
};
type Category = "SEA" | "RIVER" | "PRAWNS_CRAB";
type Fish = {
  id: number;
  name: string;
  imageUrl: string | null;
  price: number;
  unit: "KG" | "PIECE";
  category: Category;
};
type CartItem = { fish: Fish; quantity: number };

const FILTERS: { key: string; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "SEA", label: "Sea" },
  { key: "RIVER", label: "River" },
  { key: "PRAWNS_CRAB", label: "Prawns & Crab" },
];

export default function NewSalePage() {
  const router = useRouter();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [vendorSearch, setVendorSearch] = useState("");
  const [zoomFish, setZoomFish] = useState<Fish | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [fishList, setFishList] = useState<Fish[]>([]);
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const [paidAmount, setPaidAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "UPI">("CASH");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  function resetAll() {
    setStep(0);
    setVendorSearch("");
    setZoomFish(null);
    setVendor(null);
    setCart({});
    setSearch("");
    setFilter("ALL");
    setPaidAmount("");
    setPaymentMethod("CASH");
    setSubmitting(false);
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setDueDate(d.toISOString().slice(0, 10));
  }

  // Runs on mount AND whenever the page is re-shown (cacheComponents keeps state alive), so every visit starts fresh.
  useEffect(() => {
    resetAll();
    setLoading(true);
    let active = true;
    Promise.all([
      fetch("/api/vendors")
        .then((r) => r.json())
        .then((v: Vendor[]) => active && setVendors(v)),
      fetch("/api/fish").then((r) => r.json()).then((f) => active && setFishList(f)),
    ]).then(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const cartItems: CartItem[] = useMemo(
    () =>
      fishList
        .filter((f) => cart[f.id] > 0)
        .map((f) => ({ fish: f, quantity: cart[f.id] })),
    [fishList, cart],
  );

  const total = useMemo(
    () => Math.round(cartItems.reduce((s, c) => s + c.quantity * c.fish.price, 0) * 100) / 100,
    [cartItems],
  );
  const paid = Math.max(0, parseFloat(paidAmount) || 0);
  const credit = Math.max(0, Math.round((total - paid) * 100) / 100);
  const overpaid = paid > total;

  function setQty(fishId: number, qty: number) {
    const clean = Math.max(0, Math.round(qty * 100) / 100);
    setCart((prev) => ({ ...prev, [fishId]: clean }));
  }

  const visibleFish = fishList.filter((f) => {
    if (filter !== "ALL" && f.category !== filter) return false;
    if (search && !f.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  async function handleSubmit() {
    if (!vendor || cartItems.length === 0 || submitting) return;
    if (paid < 0 || paid > total) return;
    setSubmitting(true);
    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vendorId: vendor.id,
        items: cartItems.map((c) => ({ fishId: c.fish.id, quantity: c.quantity, unitPrice: c.fish.price })),
        paidAmount: paid,
        paymentMethod,
        dueDate: credit > 0 ? dueDate : null,
      }),
    });
    if (res.ok) {
      const sale = await res.json();
      resetAll();
      router.push(`/sale/${sale.id}/invoice`);
    } else {
      setSubmitting(false);
      alert("Failed to save sale");
    }
  }

  if (step === 0) {
    const q = vendorSearch.trim().toLowerCase();
    const list = vendors.filter((v) => !q || v.name.toLowerCase().includes(q) || v.phone.includes(q));
    return (
      <div className="pb-6">
        <PageHeader title="New Sale" subtitle="Step 1: choose the vendor" />
        <div className="mt-4 space-y-3 px-4">
          <input
            value={vendorSearch}
            onChange={(e) => setVendorSearch(e.target.value)}
            placeholder="Search vendor by name or phone"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5"
          />
          {loading ? (
            <Loading />
          ) : (
            <ul className="space-y-2">
              {list.map((v) => (
                <li key={v.id}>
                  <button
                    onClick={() => {
                      setVendor(v);
                      setStep(1);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl border bg-white p-3 text-left active:bg-blue-50 ${
                      vendor?.id === v.id ? "border-blue-500" : "border-gray-100"
                    }`}
                  >
                    <Avatar name={v.name} photoUrl={v.photoUrl} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 font-semibold text-gray-900">
                        {v.isFavorite && <span className="shrink-0 text-amber-400">★</span>}
                        <span className="truncate">{v.name}</span>
                      </p>
                      <p className="text-sm text-gray-500">{v.phone}</p>
                    </div>
                    {v.outstanding > 0 && (
                      <p className="shrink-0 text-sm font-medium text-orange-600">₹{v.outstanding.toLocaleString("en-IN")}</p>
                    )}
                  </button>
                </li>
              ))}
              {list.length === 0 && (
                <p className="text-center text-sm text-gray-400">
                  {vendors.length === 0 ? "No vendors yet. Add one from the Vendors tab." : "No vendor found."}
                </p>
              )}
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="space-y-4 pb-2">
        <PageHeader title="Payment" subtitle={vendor?.name} />
        <div className="mt-4 space-y-4 px-4">
        <button onClick={() => setStep(1)} className="text-sm font-medium text-blue-700">
          ← Back
        </button>

        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-sm text-gray-500">Vendor</p>
          <p className="font-semibold text-gray-900">{vendor?.name}</p>
          <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
            {cartItems.map((c) => (
              <li key={c.fish.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-gray-900">{c.fish.name}</p>
                  <p className="text-xs text-gray-500">
                    {c.quantity} {c.fish.unit === "KG" ? "kg" : "pc"} × ₹{c.fish.price.toLocaleString("en-IN")}
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-gray-900">
                  ₹{(Math.round(c.quantity * c.fish.price * 100) / 100).toLocaleString("en-IN")}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-2">
            <span className="text-gray-700">Total Amount</span>
            <span className="text-xl font-bold text-gray-900">₹{total.toLocaleString("en-IN")}</span>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Amount Paid Now (₹)</label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={paidAmount}
            min="0"
            max={total}
            onKeyDown={(e) => {
              if (e.key === "-" || e.key === "+" || e.key === "e" || e.key === "E") e.preventDefault();
            }}
            onChange={(e) => {
              const v = e.target.value.replace(/-/g, "");
              setPaidAmount(v);
            }}
            placeholder="0"
            className="w-full rounded-lg border border-gray-300 px-3 py-3 text-lg"
          />
          {overpaid && <p className="mt-1 text-sm text-red-600">Paid amount cannot exceed total ₹{total.toLocaleString("en-IN")}</p>}
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => setPaidAmount(total.toString())}
              className="rounded-md bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700"
            >
              Full Payment
            </button>
            <button
              onClick={() => setPaidAmount("0")}
              className="rounded-md bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-700"
            >
              All Credit
            </button>
          </div>
        </div>

        {paid > 0 && (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Paid Via</label>
            <div className="flex gap-2">
              {(["CASH", "UPI"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`flex-1 rounded-lg py-2.5 text-sm font-medium ${
                    paymentMethod === m ? "bg-blue-800 text-white" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {m === "CASH" ? "Cash" : "UPI"}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl bg-gray-100 p-4">
          <div className="flex items-center justify-between">
            <span className="text-gray-700">Credit (Due)</span>
            <span className={`text-lg font-bold ${credit > 0 ? "text-orange-600" : "text-green-600"}`}>
              ₹{credit.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        {credit > 0 && (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Credit Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
            />
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={submitting || overpaid}
          className="w-full rounded-xl bg-blue-800 py-4 text-lg font-semibold text-white disabled:opacity-50 active:bg-blue-900"
        >
          {submitting ? "Saving…" : "Complete Sale"}
        </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-28">
      <PageHeader title="New Sale" subtitle="Step 2: add fish & quantity" />
      <div className="mt-4 space-y-3 px-4">
        <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-3">
          {vendor && <Avatar name={vendor.name} photoUrl={vendor.photoUrl} size={44} />}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-gray-500">Selling to</p>
            <p className="truncate font-semibold text-gray-900">{vendor?.name}</p>
          </div>
          <button onClick={() => setStep(0)} className="text-sm font-medium text-blue-600">
            Change
          </button>
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search fish"
          className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
        />

        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium ${
                filter === f.key ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : (
      <div className="space-y-2 px-4">
        {visibleFish.map((f) => {
          const qty = cart[f.id] || 0;
          return (
            <div
              key={f.id}
              className={`flex items-center gap-3 rounded-xl border bg-white p-3 ${
                qty > 0 ? "border-blue-400" : "border-gray-200"
              }`}
            >
              <button
                type="button"
                onClick={() => f.imageUrl && setZoomFish(f)}
                aria-label={`View ${f.name}`}
                className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100"
              >
                {f.imageUrl ? (
                  <Image src={f.imageUrl} alt={f.name} fill sizes="48px" className="object-cover" />
                ) : null}
              </button>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-semibold leading-tight text-gray-900">{f.name}</p>
                <p className="text-xs text-gray-500">
                  ₹{f.price}/{f.unit === "KG" ? "kg" : "pc"}
                </p>
              </div>
              <QtyControl fish={f} qty={qty} onChange={(n) => setQty(f.id, n)} />
            </div>
          );
        })}
        {visibleFish.length === 0 && <p className="text-center text-sm text-gray-400">No fish found.</p>}
      </div>
      )}

      {cartItems.length > 0 && (
        <div className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] left-0 right-0 z-30 border-t border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500">
                {cartItems.length} item{cartItems.length > 1 ? "s" : ""}
              </p>
              <p className="text-lg font-bold text-gray-900">₹{total.toLocaleString("en-IN")}</p>
            </div>
            <button
              onClick={() => setStep(2)}
              className="rounded-xl bg-blue-800 px-6 py-3 font-semibold text-white active:bg-blue-900"
            >
              Review &amp; Invoice
            </button>
          </div>
        </div>
      )}

      {zoomFish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setZoomFish(null)}
        >
          {zoomFish.imageUrl && (
            <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-2xl bg-white">
              <Image src={zoomFish.imageUrl} alt={zoomFish.name} fill sizes="400px" className="object-cover" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QtyControl({ fish, qty, onChange }: { fish: Fish; qty: number; onChange: (n: number) => void }) {
  const isKg = fish.unit === "KG";
  const step = isKg ? 5 : 1;
  const unit = isKg ? "kg" : "pc";
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  function commit() {
    const n = parseFloat(text);
    if (!isNaN(n) && n >= 0) onChange(isKg ? n : Math.round(n));
    setEditing(false);
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <button
        onClick={() => onChange(qty - step)}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-lg font-bold text-gray-600"
      >
        −
      </button>
      {editing ? (
        <input
          autoFocus
          type="number"
          inputMode="decimal"
          step={isKg ? "0.01" : "1"}
          min="0"
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            if (/^\d*\.?\d{0,2}$/.test(v)) setText(v);
          }}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="w-16 rounded-md border border-blue-400 px-1 py-1 text-center text-sm font-semibold text-gray-900"
        />
      ) : (
        <button
          onClick={() => {
            setText(qty > 0 ? String(qty) : "");
            setEditing(true);
          }}
          aria-label="Enter quantity manually"
          className="w-16 rounded-md border border-dashed border-gray-300 py-1 text-center text-sm font-semibold text-gray-900"
        >
          {qty > 0 ? `${qty}${unit}` : "0"}
        </button>
      )}
      <button
        onClick={() => onChange(qty + step)}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-lg font-bold text-blue-600"
      >
        +
      </button>
    </div>
  );
}
