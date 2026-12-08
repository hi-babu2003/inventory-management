"use client";

import { useState } from "react";
import Image from "next/image";
import PageHeader from "@/components/PageHeader";
import Loading from "@/components/Loading";
import { compressImage } from "@/lib/image";
import { usePagedList } from "@/lib/usePagedList";

type Category = "SEA" | "RIVER" | "PRAWNS_CRAB";

type Fish = {
  id: number;
  name: string;
  imageUrl: string | null;
  price: number;
  unit: "KG" | "PIECE";
  category: Category;
  stockQty: number;
  lowStockAt: number;
};

const CATEGORY_LABEL: Record<Category, string> = {
  SEA: "Sea",
  RIVER: "River",
  PRAWNS_CRAB: "Prawns & Crab",
};

const FILTERS: { key: string; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "LOW", label: "Low stock" },
  { key: "SEA", label: "Sea" },
  { key: "RIVER", label: "River" },
  { key: "PRAWNS_CRAB", label: "Prawns & Crab" },
];

export default function InventoryPage() {
  const [filter, setFilter] = useState("ALL");
  const [editing, setEditing] = useState<Fish | "new" | null>(null);

  const {
    items: visible,
    summary,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMore,
    reload: load,
  } = usePagedList<Fish, { totalStock: number; lowStockCount: number }>(
    (offset, limit) => `/api/fish?limit=${limit}&offset=${offset}&category=${filter}`,
    [filter],
  );
  const totalStock = summary?.totalStock ?? 0;
  const lowStockCount = summary?.lowStockCount ?? 0;

  async function handleDelete(id: number) {
    if (!confirm("Remove this fish from inventory?")) return;
    await fetch(`/api/fish/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-4 pb-28">
      <PageHeader title="Inventory" subtitle="Stock on hand, by fish" />

      <div className="mt-4 space-y-4 px-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs text-gray-500">Total stock</p>
          <p className="text-2xl font-bold text-gray-900">{totalStock} kg</p>
        </div>
        <div className="rounded-xl border border-gray-100 bg-white p-4">
          <p className="text-xs text-gray-500">Low stock</p>
          <p className={`text-2xl font-bold ${lowStockCount > 0 ? "text-orange-600" : "text-gray-900"}`}>
            {lowStockCount} items
          </p>
        </div>
      </div>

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

      {loading ? (
        <Loading />
      ) : (
      <div className="space-y-2">
        {visible.map((f) => {
          const low = f.stockQty <= f.lowStockAt;
          const stock = Math.max(0, f.stockQty);
          const pct = Math.min(100, Math.round((stock / Math.max(f.lowStockAt * 3, 1)) * 100));
          return (
            <div
              key={f.id}
              role="button"
              tabIndex={0}
              onClick={() => setEditing(f)}
              className={`flex w-full items-center gap-3 rounded-xl border bg-white p-3 text-left ${
                low ? "border-orange-300" : "border-gray-100"
              }`}
            >
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                {f.imageUrl ? (
                  <Image src={f.imageUrl} alt={f.name} fill sizes="56px" className="object-cover" />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="truncate font-semibold text-gray-900">{f.name}</p>
                  <p className={`shrink-0 text-sm font-bold ${low ? "text-orange-600" : "text-gray-900"}`}>
                    {stock} kg
                  </p>
                </div>
                <p className="text-xs text-gray-500">
                  ₹{f.price} per {f.unit === "KG" ? "kg" : "pc"}
                  {low ? " · Low stock" : ` · ${CATEGORY_LABEL[f.category]}`}
                </p>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full ${low ? "bg-orange-500" : "bg-blue-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(f.id);
                }}
                className="shrink-0 rounded-md p-1.5 text-gray-300 active:bg-red-50 active:text-red-500"
              >
                <TrashIcon />
              </button>
            </div>
          );
        })}
      </div>
      )}

      {!loading && !error && visible.length === 0 && <p className="text-center text-sm text-gray-400">No fish in this view.</p>}
      {error && (
        <button onClick={() => load()} className="w-full rounded-lg bg-white py-2.5 text-sm text-red-600">
          Could not load inventory. Tap to retry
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
          onClick={() => setEditing("new")}
          className="w-full rounded-xl bg-blue-800 py-3.5 text-base font-semibold text-white active:bg-blue-900"
        >
          + Add Product
        </button>
      </div>

      {editing && (
        <FishForm
          fish={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function FishForm({
  fish,
  onClose,
  onSaved,
}: {
  fish: Fish | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(fish?.name ?? "");
  const [price, setPrice] = useState(fish?.price?.toString() ?? "");
  const [unit, setUnit] = useState<"KG" | "PIECE">(fish?.unit ?? "KG");
  const [category, setCategory] = useState<Category>(fish?.category ?? "SEA");
  const [stockQty, setStockQty] = useState(fish?.stockQty?.toString() ?? "0");
  const [lowStockAt, setLowStockAt] = useState(fish?.lowStockAt?.toString() ?? "5");
  const [image, setImage] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const form = new FormData();
    form.set("name", name);
    form.set("price", price);
    form.set("unit", unit);
    form.set("category", category);
    form.set("stockQty", stockQty);
    form.set("lowStockAt", lowStockAt);
    if (image) form.set("image", image);

    const url = fish ? `/api/fish/${fish.id}` : "/api/fish";
    const method = fish ? "PUT" : "POST";
    await fetch(url, { method, body: form });
    setSaving(false);
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40">
      <form
        onSubmit={handleSubmit}
        className="w-full rounded-t-2xl bg-white p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <h2 className="text-lg font-bold text-gray-900">{fish ? "Edit Product" : "Add Product"}</h2>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Fish Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
            placeholder="e.g. Rohu"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Photo{image ? " ✓ ready" : ""}</label>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                setImage(await compressImage(f, 800, 0.82));
              } catch (err) {
                setImage(null);
                alert(err instanceof Error ? err.message : "Invalid image");
              }
            }}
            className="w-full text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Category</label>
          <div className="flex gap-2">
            {(["SEA", "RIVER", "PRAWNS_CRAB"] as Category[]).map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setCategory(c)}
                className={`flex-1 rounded-lg py-2 text-sm font-medium ${
                  category === c ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"
                }`}
              >
                {CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Price (₹)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as "KG" | "PIECE")}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
            >
              <option value="KG">Per Kg</option>
              <option value="PIECE">Per Piece</option>
            </select>
          </div>
        </div>

        <div className="flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Stock in hand (kg)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
            />
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Low stock alert below</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              value={lowStockAt}
              onChange={(e) => setLowStockAt(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
            />
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg bg-gray-100 py-3 font-medium text-gray-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-lg bg-blue-800 py-3 font-semibold text-white active:bg-blue-900 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-9 0 1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
