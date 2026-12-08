"use client";

import { useState } from "react";
import Image from "next/image";

export default function LoginPage() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, password }),
    }).catch(() => null);
    if (res?.ok) {
      window.location.href = "/"; // full load so the session cookie applies everywhere
      return;
    }
    const data = await res?.json().catch(() => null);
    setError(data?.error ?? "Could not reach server");
    setBusy(false);
  }

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="text-center">
          <Image src="/fish_icon.svg" alt="Fish Vendor" width={88} height={88} priority unoptimized className="mx-auto rounded-[22px] shadow-md" />
          <p className="mt-3 text-sm text-gray-500">Admin login</p>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Phone number</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="numeric"
            autoComplete="username"
            maxLength={14}
            required
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-blue-800 py-3 font-semibold text-white disabled:opacity-50 active:bg-blue-900"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
