"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

type Qr = { src: string; deadline: number; lifetime: number };
type Status = "loading" | "ready" | "refreshing" | "error" | "unauthorized";

export function MemberQr() {
  const [qr, setQr] = useState<Qr>();
  const [now, setNow] = useState(0);
  const [status, setStatus] = useState<Status>("loading");
  const retry = useRef<() => void>(() => {});

  useEffect(() => {
    let current: Qr | undefined;
    let request: AbortController | undefined;
    let expires: ReturnType<typeof setTimeout> | undefined;
    let refresh: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    let unauthorized = false;

    async function load() {
      if (disposed || request || unauthorized) return;
      clearTimeout(refresh);
      const controller = new AbortController();
      request = controller;
      setStatus(current && Date.now() < current.deadline ? "refreshing" : "loading");
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch("/api/qr", { cache: "no-store", signal: controller.signal });
        if (disposed) return;
        if (response.status === 401) {
          unauthorized = true;
          current = undefined;
          setQr(undefined);
          setStatus("unauthorized");
          return;
        }
        if (!response.ok) throw new Error("QR unavailable");
        const body = await response.json();
        if (disposed) return;
        if (typeof body?.dataUrl !== "string" || !body.dataUrl || !Number.isFinite(body.expiresIn) || body.expiresIn <= 0) {
          throw new Error("Invalid QR response");
        }
        const receivedAt = Date.now();
        const lifetime = body.expiresIn * 1_000;
        current = { src: body.dataUrl, deadline: receivedAt + lifetime, lifetime };
        setQr(current);
        setNow(receivedAt);
        setStatus("ready");
        clearTimeout(expires);
        expires = setTimeout(tick, lifetime);
        refresh = setTimeout(() => void load(), lifetime - Math.min(5_000, lifetime / 4));
      } catch {
        if (!disposed) setStatus("error");
      } finally {
        clearTimeout(timeout);
        request = undefined;
      }
    }

    function tick() {
      setNow(Date.now());
    }

    function resume() {
      if (document.visibilityState !== "visible") return;
      tick();
      if (!current || Date.now() >= current.deadline) void load();
    }

    retry.current = () => void load();
    const first = setTimeout(retry.current, 0);
    const interval = setInterval(tick, 1_000);
    document.addEventListener("visibilitychange", resume);
    return () => {
      disposed = true;
      request?.abort();
      clearTimeout(first);
      clearTimeout(expires);
      clearTimeout(refresh);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  const left = qr ? Math.max(0, qr.deadline - now) : 0;
  const visible = Boolean(qr && left);
  const failed = status === "error" || status === "unauthorized";
  const message = status === "unauthorized" ? "Log opnieuw in om je QR-code te laden."
    : status === "error" ? "Je QR-code kon niet worden geladen."
      : status === "refreshing" ? "QR-code vernieuwen…"
        : status === "ready" && visible ? "QR-code beschikbaar" : "QR-code laden…";

  return <div className="text-center">
    <div data-testid="member-qr-frame" className="mx-auto grid aspect-square w-[min(86vw,22rem,max(8rem,calc(100dvh-8rem)))] grid-cols-1 grid-rows-1 place-items-center rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:p-4">
      {qr && visible && <Image unoptimized width={512} height={512} className="h-full w-full" alt="Jouw persoonlijke RealTime QR-code" src={qr.src}/>}
      {!visible && !failed && <RefreshCw aria-hidden="true" className="animate-spin text-[var(--brand)] motion-reduce:animate-none"/>}
      {!visible && failed && <p className="text-sm font-semibold text-[var(--danger)]">{message}</p>}
    </div>
    <div className="mx-auto mt-3 w-[min(86vw,22rem)]">
      <p role="status" className={failed && visible ? "text-sm font-semibold text-[var(--danger)]" : "sr-only"}>{message}</p>
      {visible && qr && <>
        <div className="flex justify-between gap-2 text-xs text-[var(--muted)]">
          <span>Vernieuwt automatisch</span><span className="tabular-nums">{Math.ceil(left / 1_000)} sec.</span>
        </div>
        <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
          <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${left / qr.lifetime * 100}%` }}/>
        </div>
      </>}
      {status === "error" && <button type="button" className="button button-secondary mt-2" onClick={() => retry.current()}>Opnieuw proberen</button>}
      {status === "unauthorized" && <Link className="button button-secondary mt-2" href="/">Opnieuw inloggen</Link>}
      {visible && <p className="mt-2 text-sm text-[var(--muted)]">Toon deze code bij de ingang</p>}
    </div>
  </div>;
}
