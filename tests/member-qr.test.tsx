// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemberQr } from "@/components/member-qr";

const qr = (name = "first") => Response.json({ dataUrl: `data:image/png;base64,${name}`, expiresIn: 60 });
const fetchQr = vi.fn();
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchQr.mockReset());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("houdt de QR binnen de dynamische mobiele viewport en toont de geldigheid", async () => {
  fetchQr.mockResolvedValueOnce(qr());
  render(<MemberQr/>);
  await advance(0);
  const frame = screen.getByTestId("member-qr-frame");
  expect(frame.className).toContain("100dvh");
  expect(frame.className).toContain("bg-[var(--surface)]");
  expect(screen.getByAltText("Jouw persoonlijke RealTime QR-code")).toBeTruthy();
  expect(screen.getByText("60 sec.")).toBeTruthy();
});

it("keeps the old code only until its refresh deadline when a new response is delayed", async () => {
  let resolve: (response: Response) => void = () => {};
  fetchQr.mockResolvedValueOnce(qr()).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  render(<MemberQr/>);
  await advance(0);
  expect(screen.getByRole("status").textContent).toBe("QR-code beschikbaar");
  await advance(55_000);
  expect(screen.getByRole("img")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("QR-code vernieuwen…");
  await advance(5_000);
  expect(screen.queryByRole("img")).toBeNull();
  expect(fetchQr).toHaveBeenCalledTimes(2);
  await act(async () => resolve(qr("second")));
  expect(screen.getByRole("img").getAttribute("src")).toContain("second");
  expect(screen.getByText("60 sec.")).toBeTruthy();
});

it("expires the previous code after a 500, catches offline and allows retry", async () => {
  fetchQr.mockResolvedValueOnce(qr()).mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockRejectedValueOnce(new TypeError("Offline")).mockResolvedValueOnce(qr("second"));
  render(<MemberQr/>);
  await advance(60_000);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("kon niet worden geladen");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Opnieuw proberen" })));
  expect(screen.getByRole("status").textContent).toContain("kon niet worden geladen");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Opnieuw proberen" })));
  expect(screen.getByRole("img").getAttribute("src")).toContain("second");
});

it("shows the login action on 401", async () => {
  fetchQr.mockResolvedValue(new Response(null, { status: 401 }));
  render(<MemberQr/>);
  await advance(0);
  expect(screen.getByRole("link", { name: "Opnieuw inloggen" }).getAttribute("href")).toBe("/");
  expect(screen.queryByRole("img")).toBeNull();
});

it("revalidates a stale code on tab return without starting duplicate requests", async () => {
  fetchQr.mockResolvedValueOnce(qr()).mockImplementationOnce(() => new Promise(() => {}));
  render(<MemberQr/>);
  await advance(0);
  vi.setSystemTime(Date.now() + 70_000);
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(screen.queryByRole("img")).toBeNull();
  expect(fetchQr).toHaveBeenCalledTimes(2);
});
