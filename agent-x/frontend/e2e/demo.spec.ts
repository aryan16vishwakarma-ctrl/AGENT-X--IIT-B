import { test, expect } from "@playwright/test";
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus)
    console.log((await page.locator("body").innerText()).slice(-2800));
});
test("operator reads a document, verifies the signed receipt, and inspects the graph", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("quality", "low"));
  await page.goto("/");
  await page.getByRole("button", { name: "Launch Command Center" }).click();
  await page.getByRole("button", { name: "Use local demo wallet" }).click();
  await expect(
    page.getByText("Registered agents", { exact: true }),
  ).toBeVisible();
  if (process.env.AGENT_CAPTURE)
    await page.screenshot({ path: process.env.AGENT_CAPTURE, fullPage: true });
  await page.getByRole("link", { name: "Security Arena" }).click();
  await page
    .getByLabel("Mission grant")
    .selectOption({ label: "#3 · Document Assistant · active" });
  await page.getByRole("button", { name: "Send signed request" }).click();
  await expect(
    page.getByText("Agent X Labs approved the local passport pilot."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Inspect signed receipt" }).click();
  await page.getByRole("button", { name: "Verify integrity" }).click();
  await expect(
    page.getByText("Receipt signature verified").last(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Check modified copy" }).click();
  await expect(page.getByText("Modified copy rejected").last()).toBeVisible();
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page.getByRole("link", { name: "Trust Network" }).click();
  await expect(page.locator(".agent-node")).toHaveCount(5);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Navigation" }).click();
  await page.getByRole("link", { name: "Digital Passport" }).click();
  await expect(page.locator(".passport")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  expect(errors).toEqual([]);
});

test("issue a wallet-signed passport and mission through the operator console", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("quality", "low"));
  await page.goto("/#/agent-registry");
  await page.getByRole("button", { name: "Use local demo wallet" }).click();
  await page.getByRole("link", { name: "Agent Registry" }).click();
  await page
    .getByLabel("Agent name", { exact: true })
    .fill("Browser Test Agent");
  await page.getByLabel("Purpose").fill("Read the synthetic project report");
  await page.getByRole("button", { name: "Issue passport" }).click();
  await expect(page.locator(".passport h2")).toHaveText("Browser Test Agent");
  await page.getByRole("button", { name: "Verify passport" }).click();
  await expect(
    page.getByText("Owner proof and registry verified"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Mission Control" }).click();
  await page
    .locator("select[name=agent]")
    .selectOption({ label: "Browser Test Agent" });
  await page.getByRole("button", { name: "Confirm mission" }).click();
  await page.getByRole("button", { name: /#\d+ · Browser Test Agent/ }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Revoke this grant" }).click();
  await expect(page.getByText(/1 grants invalidated/)).toBeVisible();
});
