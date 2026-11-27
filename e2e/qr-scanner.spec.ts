import { expect, test } from "@playwright/test";
import QRCode from "qrcode";

test("lid ziet de hele QR direct en kan na een mislukte vernieuwing opnieuw proberen", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install();
  let calls = 0;
  await page.route("**/api/qr", async route => {
    if (++calls === 2) await route.abort("internetdisconnected");
    else await route.continue();
  });
  await page.goto("/api/auth/demo?role=member");
  const qr = page.getByRole("img", { name: "Jouw persoonlijke RealTime QR-code" });
  await expect(qr).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("leden-qr-320.png") });
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(qr).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.fastForward(56_000);
  await expect(page.getByRole("button", { name: "Opnieuw proberen" })).toBeVisible();
  await page.clock.fastForward(5_000);
  await expect(qr).toHaveCount(0);
  await page.getByRole("button", { name: "Opnieuw proberen" }).click();
  await expect(qr).toBeInViewport({ ratio: 1 });
  expect(calls).toBe(3);
});

test("scanner herstelt van camerafout en schermt de uitzonderingsdialoog af", async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => { throw new DOMException("Fixture camera denied", "NotAllowedError"); },
    });
  });
  await page.goto("/api/auth/demo?role=board");
  await page.goto("/bestuur/activiteiten/42/scanner");
  await expect(page.getByText("Camera niet beschikbaar")).toBeVisible();
  await page.getByRole("button", { name: "Camera opnieuw proberen" }).click();
  await expect(page.getByText("Camera niet beschikbaar")).toBeVisible();
  await page.getByRole("button", { name: "Lid zoeken", exact: true }).click();
  await page.getByLabel("Zoek op naam of lidnummer").fill("Testlid 01");
  const member = page.getByRole("button", { name: /Testlid 01/ });
  let writes = 0;
  await page.route("**/api/check-in", async route => {
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ method: "MANUAL", memberId: "member-1", eventId: 42 });
    writes++;
    if (body.allowException) {
      expect(body.reason).toBe("Testreden");
      await route.fulfill({ json: { ok: true, exception: true, syncStatus: "NOT_APPLICABLE", member: { name: "Testlid 01" } } });
    } else await route.fulfill({ status: 409, json: { code: "NOT_REGISTERED" } });
  });
  await member.click();
  const dialog = page.getByRole("dialog");
  const reason = dialog.getByLabel("Reden voor uitzondering");
  await expect(reason).toBeFocused();
  for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest("dialog[open]"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(member).toBeFocused();
  expect(writes).toBe(1);

  await member.click();
  await expect(dialog).toBeVisible();
  const initial = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 280 });
  await expect(dialog.getByRole("button", { name: "Toch inchecken" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("scanner-dialoog-320.png") });
  await dialog.getByRole("button", { name: "Toch inchecken" }).click();
  await expect(dialog.getByRole("alert")).toContainText("minimaal 3 tekens");
  await reason.fill("Testreden");
  await dialog.getByRole("button", { name: "Toch inchecken" }).click();
  await page.setViewportSize(initial);
  await expect(page.getByText("Aanwezig via uitzondering")).toBeVisible();
  expect(writes).toBe(3);
});

test("ZXing leest een QR uit synthetische videoframes en toont serverfeedback", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "De headless WebKit-camera accepteert de synthetische canvasstream niet.");
  const qrToken = "qr-video-fixture";
  const dataUrl = await QRCode.toDataURL(qrToken, { width: 512, margin: 4 });
  await page.addInitScript(url => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 512;
        const image = new Image();
        image.src = url;
        await image.decode();
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        const interval = setInterval(() => ctx.drawImage(image, 0, 0), 50);
        const stream = canvas.captureStream(20);
        addEventListener("pagehide", () => clearInterval(interval), { once: true });
        return stream;
      },
    });
  }, dataUrl);
  await page.route("**/api/check-in", async route => {
    expect(route.request().postDataJSON()).toMatchObject({ eventId: 42, method: "CAMERA", qrToken });
    await route.fulfill({ json: { ok: true, syncStatus: "PENDING", member: { name: "Testlid 01" } } });
  });
  await page.goto("/api/auth/demo?role=board");
  await page.goto("/bestuur/activiteiten/42/scanner");
  await expect(page.getByText("Ingecheckt!")).toBeVisible();
  await expect(page.getByText(/Lokaal geregistreerd/)).toBeVisible();
});
