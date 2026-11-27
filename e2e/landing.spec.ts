import { test, expect } from "@playwright/test";

test("Nederlandse landing, merkactie, focus en OAuth-fout passen op smalle schermen", async ({ page, browserName }, info) => {
  const viewport = page.viewportSize()!;
  for (const width of new Set([viewport.width, 320, browserName === "chromium" ? 1440 : 390])) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : viewport.height });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Je persoonlijke QR-code" })).toBeVisible();
    const login = page.getByRole("link", { name: "Inloggen met Congressus" });
    await expect(login).toBeInViewport({ ratio: 1 });
    await expect(login).toHaveAttribute("href", "/api/auth/login");
    await expect(page.getByRole("link", { name: "Demo bekijken" })).toBeVisible();
    if (browserName === "chromium") {
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
    } else await login.focus();
    await expect(login).toBeFocused();
    expect(await login.evaluate(el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).outlineWidth])).toEqual(["rgb(229, 0, 69)", "2px"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`landing-${width}.png`) });
    await page.goto("/?fout=inactief-lid");
    await expect(page.getByRole("alert").filter({ hasText: "Congressus-lidmaatschap" })).toContainText("niet actief");
    await expect(login).toBeInViewport({ ratio: 1 });
  }
});

test("404 biedt een werkende terugweg naar de startpagina", async ({ page }) => {
  const response = await page.goto("/ontbrekende-pagina-test");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Pagina niet gevonden" })).toBeVisible();
  await page.getByRole("link", { name: "Naar de startpagina" }).click();
  await expect(page.getByRole("heading", { name: "Je persoonlijke QR-code" })).toBeVisible();
});

test("uitlogfout blijft inline en de volgende poging werkt", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/api/auth/demo?role=member");
  let requests = 0;
  await page.route("**/api/auth/logout", async route => {
    if (++requests === 1) await route.fulfill({ status: 503 });
    else await route.continue();
  });
  const logout = page.getByRole("button", { name: "Uitloggen" });
  await logout.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Uitloggen is niet gelukt. Probeer het opnieuw.")).toBeVisible();
  await expect(logout).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Je persoonlijke QR-code" })).toBeVisible();
  expect(requests).toBe(2);
});

test("een lid heeft geen toegang tot bestuur of aanwezigheidsexport", async ({ page }) => {
  await page.goto("/api/auth/demo?role=member");
  await page.goto("/bestuur");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "Bestuur" })).toHaveCount(0);
  expect((await page.request.get("/api/events/42/export")).status()).toBe(403);
});
