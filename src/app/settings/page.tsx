"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import PageHeader from "@/components/PageHeader";
import { compressImage } from "@/lib/image";
import Loading from "@/components/Loading";

function AccountSection() {
  const [phone, setPhone] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [current, setCurrent] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/credentials").then((r) => r.json()).then((d) => setPhone(d.phone ?? ""));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (newPassword && newPassword !== confirm) return setMsg({ ok: false, text: "Passwords do not match" });
    setBusy(true);
    const res = await fetch("/api/auth/credentials", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPhone, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: data.error ?? "Failed" });
    if (newPhone) setPhone(newPhone.replace(/\D/g, ""));
    setNewPhone(""); setCurrent(""); setNewPassword(""); setConfirm("");
    setMsg({ ok: true, text: "Login details updated" });
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const input = "w-full rounded-lg border border-gray-300 px-3 py-2.5";
  return (
    <div className="mt-4 space-y-4 px-4">
      <form onSubmit={save} className="space-y-3 rounded-xl border border-gray-100 bg-white p-4">
        <div>
          <h2 className="font-semibold text-gray-800">Login details</h2>
          <p className="text-xs text-gray-400">Login phone: {phone || "…"}. Leave a field blank to keep it unchanged.</p>
        </div>
        <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} inputMode="numeric" maxLength={10} placeholder="New phone number (10 digits)" className={input} />
        <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" placeholder="New password (min 8)" className={input} />
        <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" placeholder="Confirm new password" className={input} />
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" placeholder="Current password (required)" className={input} />
        {msg && <p className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-800 py-3 font-semibold text-white disabled:opacity-50">
          {busy ? "Updating…" : "Update login details"}
        </button>
      </form>
      <button onClick={logout} className="w-full rounded-xl border border-red-200 bg-white py-3 font-semibold text-red-600 active:bg-red-50">
        Log out
      </button>
    </div>
  );
}

type Settings = {
  shopName: string;
  upiId: string | null;
  qrImageUrl: string | null;
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [shopName, setShopName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [qrImage, setQrImage] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s: Settings) => {
        setSettings(s);
        setShopName(s.shopName);
        setUpiId(s.upiId ?? "");
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    const form = new FormData();
    form.set("shopName", shopName);
    form.set("upiId", upiId);
    if (qrImage) form.set("qrImage", qrImage);

    const res = await fetch("/api/settings", { method: "PUT", body: form });
    const updated = await res.json();
    setSettings(updated);
    setQrImage(null);
    setQrPreview(null);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!settings) return <Loading />;

  const qrToShow = qrPreview ?? settings.qrImageUrl;

  return (
    <div className="space-y-4 pb-2">
      <PageHeader title="Settings" subtitle="Shop details & UPI" />

      <form onSubmit={handleSave} className="mt-4 space-y-4 px-4">
        <div className="rounded-xl border border-gray-100 bg-white p-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Shop Name</label>
            <input
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
              placeholder="e.g. Ramesh Fish Supply"
            />
            <p className="mt-1 text-xs text-gray-400">Shown on invoices and payment requests you send to vendors.</p>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">UPI ID</label>
            <input
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
              placeholder="yourname@upi"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">UPI QR Code</label>
            {qrToShow ? (
              <div className="relative mb-2 h-40 w-40 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                <Image src={qrToShow} alt="UPI QR" fill sizes="160px" className="object-contain" />
              </div>
            ) : (
              <div className="mb-2 flex h-40 w-40 items-center justify-center rounded-lg border border-dashed border-gray-300 text-xs text-gray-400">
                No QR uploaded
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const raw = e.target.files?.[0];
                e.target.value = "";
                if (!raw) return;
                try {
                  const file = await compressImage(raw, 1024, 0.92); // QR needs to stay sharp
                  setQrImage(file);
                  setQrPreview(URL.createObjectURL(file));
                } catch (err) {
                  alert(err instanceof Error ? err.message : "Invalid image");
                }
              }}
              className="w-full text-sm"
            />
            <p className="mt-1 text-xs text-gray-400">
              Your UPI ID and QR are sent along automatically with every invoice and payment reminder.
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-blue-800 py-3.5 text-base font-semibold text-white disabled:opacity-50 active:bg-blue-900"
        >
          {saving ? "Saving…" : saved ? "Saved" : "Save Settings"}
        </button>
      </form>
      <AccountSection />
    </div>
  );
}
