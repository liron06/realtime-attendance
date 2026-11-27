import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/api/auth/demo?role=board");
  await expect(page.getByRole("heading", { name: "Activiteiten" })).toBeVisible();
});

test("uses the same fixture attendance in the overview, detail and export", async ({ page }) => {
  const event = page.locator("article").filter({ hasText: "Schaatsen test" });
  await expect(event).toContainText("16Actief aangemeld");
  await expect(event).toContainText("14Ingecheckt");
  await expect(event).toContainText("81%Aanwezig onder aangemelden");
  await page.getByRole("link", { name: "Schaatsen test openen" }).click();

  const participants = page.getByRole("region", { name: "Deelnemers" });
  await expect(participants.getByRole("row")).toHaveCount(17);
  await expect(participants.getByText("Niet gescand")).toHaveCount(3);
  await expect(participants.getByText("unsubscribed")).toHaveCount(0);
  await expect(page.getByText("Historische check-in")).toBeVisible();
  await expect(page.getByText("Uitzondering", { exact: true })).toBeVisible();
  await expect(page.getByText("Niet van toepassing").first()).toBeVisible();
  await participants.focus();
  await expect(participants).toBeFocused();
  expect(await participants.evaluate(el => getComputedStyle(el).outlineWidth)).toBe("2px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));

  const csv = await page.request.get("/api/events/42/export");
  expect(csv.ok()).toBe(true);
  const rows = (await csv.text()).trim().split("\r\n");
  expect(rows).toHaveLength(15);
  expect(rows.filter(row => row.includes("Geldige aanmelding"))).toHaveLength(12);
  expect(rows.some(row => row.includes("Historisch / niet actief"))).toBe(true);
  expect(rows.some(row => row.includes("Uitzondering") && row.includes("NOT_APPLICABLE"))).toBe(true);

  await page.goto("/bestuur/activiteiten/45");
  const tickets = page.getByRole("region", { name: "Deelnemers" });
  await expect(tickets.getByRole("row")).toHaveCount(4);
  await expect(tickets.getByText("Niet gescand")).toHaveCount(1);
});

test("blocks scanner links and direct camera entry for unknown and closed activities", async ({ page }) => {
  for (const [id, name, title] of [
    [43, "Onbekende deelnamevorm test", "Deelnamevorm onbekend"],
    [44, "Afgesloten test", "Activiteit afgesloten"],
  ] as const) {
    const event = page.locator("article").filter({ hasText: name });
    await expect(event.getByRole("link", { name: "Scanner openen" })).toHaveCount(0);
    await expect(event).toContainText("—Aanwezig onder aangemelden");
    await page.goto(`/bestuur/activiteiten/${id}`);
    await expect(page.getByText("Geen actieve aanmeldingen")).toBeVisible();
    await expect(page.getByRole("link", { name: "Scanner openen" })).toHaveCount(0);
    await page.goto(`/bestuur/activiteiten/${id}/scanner`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("video")).toHaveCount(0);
    await page.goto("/bestuur");
  }
});

test("shows update counts and a support reference for partial sync", async ({ page }) => {
  await page.route("**/api/admin/sync", route => route.fulfill({
    status: 207, json: { ok: false, code: "SYNC_PARTIAL", message: "1 activiteit is bijgewerkt; 1 is mislukt.", requestId: "fixture-207" },
  }));
  await page.getByRole("button", { name: "Synchroniseer Congressus" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Gedeeltelijk gesynchroniseerd" })).toContainText("Gedeeltelijk gesynchroniseerd");
  await expect(page.getByRole("status").filter({ hasText: "Gedeeltelijk gesynchroniseerd" })).toContainText("fixture-207");
  await expect(page.getByRole("heading", { name: "Activiteiten" })).toBeVisible();
});
