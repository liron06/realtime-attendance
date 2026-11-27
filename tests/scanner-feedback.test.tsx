// @vitest-environment jsdom

import React, { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Scanner } from "@/components/scanner";
import { SCAN_FEEDBACK_DURATION_MS } from "@/components/scanner-feedback";

const zxing = vi.hoisted(() => ({ callback: undefined as ((result?: { getText(): string }) => void) | undefined, rejectCamera: false, stop: vi.fn(), open: vi.fn() }));
vi.mock("@/lib/csrf-client", () => ({ getCsrfToken: vi.fn().mockResolvedValue("csrf-test") }));
vi.mock("@zxing/browser", () => ({
  BrowserQRCodeReader: class {
    decodeFromConstraints(_constraints: unknown, _video: unknown, callback: (result?: { getText(): string }) => void) {
      zxing.open();
      zxing.callback = callback;
      return zxing.rejectCamera ? Promise.reject(new Error("permission denied")) : Promise.resolve({ stop: zxing.stop });
    }
  },
}));

const members = [{ id: "member-1", name: "Mila de Vries", memberNumber: "RT-101" }];

function response(body: object, ok: boolean) {
  return { ok, json: vi.fn().mockResolvedValue(body) } as unknown as Response;
}
function renderScanner(testMembers = members) {
  return render(<Scanner eventId={42} eventName="LAN-party" backHref="/bestuur/activiteiten/42" members={testMembers}/>);
}
async function scanCamera(token = "qr-token") {
  await act(async () => { await Promise.resolve(); zxing.callback?.({ getText: () => token }); await Promise.resolve(); });
}
async function flush() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}

describe("scannerfeedback", () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    Object.defineProperty(window, "localStorage", { configurable: true, value: {
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      key: () => null,
      get length() { return values.size; },
    } satisfies Storage });
    if (!HTMLDialogElement.prototype.showModal) {
      Object.defineProperties(HTMLDialogElement.prototype, {
        showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
        close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
      });
    }
    zxing.callback = undefined;
    zxing.rejectCamera = false;
    zxing.stop.mockClear();
    zxing.open.mockClear();
    vi.stubGlobal("fetch", vi.fn());
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vi.fn() });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("toont een bevestigde lokale camera-check-in als succesfeedback", async () => {
    vi.mocked(fetch).mockResolvedValue(response({ member: { name: "Mila de Vries" }, syncStatus: "PENDING" }, true));
    renderScanner();
    await flush();
    await scanCamera();
    expect(await screen.findByText("Ingecheckt!")).toBeTruthy();
    expect(screen.getByText("Mila de Vries")).toBeTruthy();
    expect(screen.getByText(/Lokaal geregistreerd/)).toBeTruthy();
  });

  it("onderscheidt een dubbele scan met naam en oorspronkelijke tijd", async () => {
    vi.mocked(fetch).mockResolvedValue(response({ code: "ALREADY_CHECKED_IN", message: "Mila de Vries is al ingecheckt om 20:14." }, false));
    renderScanner();
    await flush();
    await scanCamera();
    expect(await screen.findByText("Al ingecheckt")).toBeTruthy();
    expect(screen.getByText("Mila de Vries is al ingecheckt om 20:14.")).toBeTruthy();
    expect(navigator.vibrate).toHaveBeenCalledWith([80, 70, 80]);
  });

  it("toont een veilige fout bij een ongeldige QR-code", async () => {
    vi.mocked(fetch).mockResolvedValue(response({ code: "INVALID_QR", message: "Deze QR-code is ongeldig of verlopen." }, false));
    renderScanner();
    await flush();
    await scanCamera();
    expect(await screen.findByText("Inchecken geweigerd")).toBeTruthy();
    expect(screen.getByText("Deze QR-code is ongeldig of verlopen.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Toch inchecken" })).toBeNull();
  });

  it("vraagt expliciet om een reden en registreert daarna dezelfde QR als uitzondering", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ code: "NOT_REGISTERED", message: "Dit lid is niet aangemeld voor deze activiteit." }, false))
      .mockResolvedValueOnce(response({ member: { name: "Mila de Vries" }, syncStatus: "NOT_APPLICABLE", exception: true }, true));
    renderScanner();
    await flush();
    await scanCamera("verified-qr-token");
    expect(await screen.findByRole("heading", { name: "Dit lid is niet aangemeld" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Toch inchecken" }));
    expect(screen.getByText(/minimaal 3 tekens/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Reden voor uitzondering"), { target: { value: "Afgestemd met organisatie" } });
    fireEvent.click(screen.getByRole("button", { name: "Toch inchecken" }));

    expect(await screen.findByText("Aanwezig via uitzondering")).toBeTruthy();
    expect(screen.getByText(/niet naar Congressus gesynchroniseerd/)).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(2);
    const retry = vi.mocked(fetch).mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(retry.body))).toMatchObject({
      eventId: 42,
      method: "CAMERA",
      qrToken: "verified-qr-token",
      allowException: true,
      reason: "Afgestemd met organisatie",
    });
  });

  it("houdt nieuwe scans tegen zolang de uitzondering niet is bevestigd of geannuleerd", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ code: "NOT_REGISTERED", message: "Dit lid is niet aangemeld." }, false))
      .mockResolvedValueOnce(response({ member: { name: "Noah" }, syncStatus: "PENDING" }, true));
    renderScanner();
    await flush();
    await scanCamera("token-mila");
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await scanCamera("token-noah");
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));
    await scanCamera("token-noah");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("blokkeert gelijktijdige scans en accepteert daarna een ander lid", async () => {
    vi.useFakeTimers();
    let resolveFirst!: (value: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; })).mockResolvedValueOnce(response({ member: { name: "Noah Jansen" }, syncStatus: "PENDING" }, true));
    renderScanner();
    await flush();
    await scanCamera("token-mila");
    await scanCamera("token-noah");
    expect(fetch).toHaveBeenCalledTimes(1);
    resolveFirst(response({ member: { name: "Mila de Vries" }, syncStatus: "PENDING" }, true));
    await flush();
    await act(async () => { vi.advanceTimersByTime(SCAN_FEEDBACK_DURATION_MS); });
    await scanCamera("token-mila");
    expect(fetch).toHaveBeenCalledTimes(1);
    await scanCamera("token-noah");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("valt zonder Web Audio veilig terug", async () => {
    vi.mocked(fetch).mockResolvedValue(response({ member: { name: "Mila" }, syncStatus: "PENDING" }, true));
    renderScanner();
    fireEvent.click(screen.getByRole("button", { name: "Geluid aanzetten" }));
    await flush();
    expect(screen.getByText(/Geluid niet beschikbaar/)).toBeTruthy();
    await scanCamera();
    expect(await screen.findByText("Ingecheckt!")).toBeTruthy();
  });

  it("verwijdert de overlay automatisch na 1,5 seconde", async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockResolvedValue(response({ member: { name: "Mila" }, syncStatus: "PENDING" }, true));
    renderScanner();
    await flush();
    await scanCamera();
    expect(screen.getByText("Ingecheckt!")).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(SCAN_FEEDBACK_DURATION_MS); });
    expect(screen.queryByText("Ingecheckt!")).toBeNull();
  });

  it("biedt alleen Camera en Zoeken en gebruikt handmatig zoeken als fallback", async () => {
    vi.mocked(fetch).mockResolvedValue(response({ member: { name: "Mila de Vries" }, syncStatus: "PENDING" }, true));
    renderScanner();
    expect(screen.queryByText("USB")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lid handmatig zoeken" }));
    fireEvent.change(screen.getByPlaceholderText("Bijvoorbeeld Mila of RT-101"), { target: { value: "RT-101" } });
    fireEvent.click(screen.getByRole("button", { name: /Mila de Vries/ }));
    expect(await screen.findByText("Ingecheckt!")).toBeTruthy();
    const request = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({ eventId: 42, method: "MANUAL", memberId: "member-1" });
  });

  it("houdt een camerafout zichtbaar en herstart na een expliciete retry", async () => {
    zxing.rejectCamera = true;
    renderScanner();
    expect(await screen.findByText("Camera niet beschikbaar")).toBeTruthy();
    expect(screen.queryByText("Richt de camera op de QR-code")).toBeNull();
    zxing.rejectCamera = false;
    fireEvent.click(screen.getByRole("button", { name: "Camera opnieuw proberen" }));
    expect(await screen.findByText("Richt de camera op de QR-code")).toBeTruthy();
    expect(screen.queryByText("Camera niet beschikbaar")).toBeNull();
  });

  it("benoemt lege en afgekorte zoekresultaten", async () => {
    renderScanner(Array.from({ length: 31 }, (_, i) => ({ id: String(i), name: `Testlid ${i}`, memberNumber: "" })));
    fireEvent.click(screen.getByRole("button", { name: "Lid handmatig zoeken" }));
    expect(screen.getByText(/Eerste 30 resultaten/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Testlid/ })).toHaveLength(30);
    fireEvent.change(screen.getByLabelText("Zoek op naam of lidnummer"), { target: { value: "onbekend" } });
    expect(screen.getByText("Geen leden gevonden")).toBeTruthy();
    await flush();
  });

  it("zet focus in de uitzonderingsdialoog en herstelt die op annuleren", async () => {
    vi.mocked(fetch).mockResolvedValue(response({ code: "NOT_REGISTERED" }, false));
    renderScanner();
    fireEvent.click(screen.getByRole("button", { name: "Lid handmatig zoeken" }));
    const member = screen.getByRole("button", { name: /Mila de Vries/ });
    fireEvent.click(member);
    const dialog = await screen.findByRole("dialog");
    expect(document.activeElement).toBe(screen.getByLabelText("Reden voor uitzondering"));
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(member);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("meldt een netwerkfout zonder een check-in te bevestigen", async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError("offline"));
    renderScanner();
    await scanCamera();
    expect(await screen.findByText("Verbindingsfout")).toBeTruthy();
    expect(screen.queryByText("Ingecheckt!")).toBeNull();
  });

  it("opent de camera slechts één keer onder Strict Mode", async () => {
    render(<StrictMode><Scanner eventId={42} eventName="LAN-party" backHref="/bestuur/activiteiten/42" members={members}/></StrictMode>);
    await screen.findByText("Richt de camera op de QR-code");
    expect(zxing.open).toHaveBeenCalledTimes(1);
  });

  it("toont cameratoestemmingsfouten en stopt cameraresources bij navigatie", async () => {
    zxing.rejectCamera = true;
    const denied = renderScanner();
    expect(await screen.findByText("Camera niet beschikbaar")).toBeTruthy();
    denied.unmount();
    zxing.rejectCamera = false;
    const active = renderScanner();
    await flush();
    active.unmount();
    expect(zxing.stop).toHaveBeenCalled();
  });
});
