import { expect, test } from "./fixtures";
import { choosePlayers, configureGame, finishIntroduction, openGame, pause, play } from "./helpers";

test("power drops recur after a full cycle and pause freezes their playing-time schedule", async ({
  page,
}, testInfo) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 480, height: 360 });
  await openGame(page, true, 1);
  await choosePlayers(page, 6);
  await configureGame(page, { music: false, effectsVolume: 0 });
  await play(page);
  const powers = page.getByLabel("Power pickups in the arena", { exact: true });
  const healthSupplies = page.getByLabel("Supply containers", { exact: true });
  await expect(powers).toBeEmpty();
  await finishIntroduction(page);
  await page.clock.runFor(6500);
  await expect(powers).toBeEmpty();
  await pause(page);
  await page.clock.runFor(4000);
  await expect(powers).toBeEmpty();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await page.clock.runFor(1600);
  const order = [];
  for (let drop = 0; drop < 4; drop++) {
    if (drop > 0) await page.clock.runFor(20_000);
    await expect(powers).toHaveText(/^(Multiball|Shield|Gravity Warp!)$/);
    order.push(await powers.textContent());
  }
  expect(new Set(order.slice(0, 3)).size).toBe(3);
  expect(order[3]).toBe(order[0]);
  await expect(healthSupplies).toHaveText("0");
  await page.screenshot({ path: testInfo.outputPath("power-returns-after-one-minute.png") });
});
