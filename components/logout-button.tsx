"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { clearCsrfTokenCache, getCsrfToken } from "@/lib/csrf-client";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  async function logout() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const csrf = await getCsrfToken();
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "x-csrf-token": csrf } });
      if (!response.ok) throw new Error("LOGOUT_FAILED");
      clearCsrfTokenCache();
      router.replace("/");
      router.refresh();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return <>
    <button type="button" aria-disabled={busy} className="button button-secondary text-sm aria-disabled:opacity-60" onClick={logout}>
      {busy ? "Uitloggen…" : "Uitloggen"}
    </button>
    <p role="status" className={failed ? "basis-full text-right text-sm font-semibold text-[var(--danger)]" : "sr-only"}>
      {failed ? "Uitloggen is niet gelukt. Probeer het opnieuw." : ""}
    </p>
  </>;
}
