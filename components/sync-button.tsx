"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { clearCsrfTokenCache, getCsrfToken } from "@/lib/csrf-client";

type SyncResponse = { ok?: boolean; code?: string; message?: string; requestId?: string };
type Notice = { kind: "success" | "partial" | "error"; text: string; reference?: string } | null;

export function SyncButton() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const router = useRouter();
  useEffect(() => { void getCsrfToken().catch(() => undefined); }, []);

  async function synchronize() {
    setBusy(true);
    setNotice(null);
    try {
      const csrf = await getCsrfToken();
      const response = await fetch("/api/admin/sync", { method: "POST", credentials: "same-origin", headers: { "x-csrf-token": csrf } });
      const body = await response.json().catch(() => ({})) as SyncResponse;
      const reference = [body.code && `Foutcode: ${body.code}`, body.requestId && `referentie: ${body.requestId}`].filter(Boolean).join(" · ");
      if (response.status === 207 && body.code === "SYNC_PARTIAL") {
        setNotice({ kind: "partial", text: body.message ?? "Een deel van de activiteiten is bijgewerkt.", reference });
        router.refresh();
        return;
      }
      if (!response.ok || body.ok === false) {
        if (body.code === "SYNC_CSRF_INVALID") clearCsrfTokenCache();
        setNotice({ kind: "error", text: body.message ?? "Synchronisatie is niet gelukt.", reference });
        return;
      }
      setNotice({ kind: "success", text: body.message ?? "Synchronisatie voltooid." });
      router.refresh();
    } catch {
      setNotice({ kind: "error", text: "De synchronisatieservice is niet bereikbaar. Controleer je verbinding en probeer opnieuw." });
    } finally {
      setBusy(false);
    }
  }

  return <div className="w-full max-w-xl sm:w-auto">
    <button disabled={busy} className="button w-full sm:w-auto" onClick={synchronize}><RefreshCw className={busy ? "animate-spin" : ""} size={18}/>{busy ? "Synchroniseren…" : "Synchroniseer Congressus"}</button>
    <div role="status" aria-atomic="true">
      {notice && <div className="mt-2 max-w-md wrap-anywhere text-sm">
        {notice.kind === "partial" && <p className="badge badge-warning">Gedeeltelijk gesynchroniseerd</p>}
        <p className={`font-semibold ${notice.kind === "error" ? "text-[var(--danger)]" : notice.kind === "success" ? "text-[var(--success)]" : "text-[var(--ink)]"}`}>{notice.text}</p>
        {notice.reference && <p className="mt-1 text-[var(--muted)]">{notice.reference}</p>}
      </div>}
    </div>
  </div>;
}
