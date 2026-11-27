// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SyncButton } from "@/components/sync-button";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/csrf-client", () => ({ getCsrfToken: async () => "test", clearCsrfTokenCache: vi.fn() }));

afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.unstubAllGlobals();
});

it.each([
  [200, { ok: true, message: "16 activiteiten zijn bijgewerkt." }, "16 activiteiten", 1],
  [207, { ok: false, code: "SYNC_PARTIAL", message: "1 bijgewerkt; 1 mislukt.", requestId: "test-207" }, "Gedeeltelijk gesynchroniseerd", 1],
  [403, { ok: false, code: "SYNC_FORBIDDEN", message: "Je hebt geen bestuursrechten.", requestId: "test-403" }, "geen bestuursrechten", 0],
  [0, {}, "Controleer je verbinding", 0],
] as const)("presents response %i and refreshes only if data changed", async (status, body, message, count) => {
  const fetchSync = status ? vi.fn().mockResolvedValue(Response.json(body, { status })) : vi.fn().mockRejectedValue(new TypeError("offline"));
  vi.stubGlobal("fetch", fetchSync);
  render(<SyncButton/>);
  fireEvent.click(screen.getByRole("button", { name: "Synchroniseer Congressus" }));
  await screen.findByText(new RegExp(message));
  if ("requestId" in body) expect(screen.getByRole("status").textContent).toContain(body.requestId);
  expect(refresh).toHaveBeenCalledTimes(count);
  expect(fetchSync.mock.calls[0][1].headers["x-csrf-token"]).toBe("test");
});
