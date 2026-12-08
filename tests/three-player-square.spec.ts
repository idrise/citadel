import { expect, test } from "./fixtures";
import {
  choosePlayers,
  configureGame,
  finishIntroduction,
  moveMouse,
  openGame,
  play,
  saveLevel,
} from "./helpers";

test("holds the square after the first elimination and starts the morph at two survivors", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 640, height: 480 });
  await openGame(page);
  await play(page);
  await finishIntroduction(page);

  const survivors = page.getByLabel("Survivors", { exact: true });
  const transition = page.getByLabel("Arena transition", { exact: true });
  let sawThree = false;
  for (let elapsed = 0; elapsed < 180; elapsed += 0.5) {
    await page.clock.runFor(500);
    const count = await survivors.textContent();
    if (count === "3") {
      sawThree = true;
      await expect(transition).toHaveText("settled");
    }
    if (count === "2") {
      expect(sawThree).toBe(true);
      await expect(transition).toHaveText("moving");
      return;
    }
  }
  throw new Error("The seeded match did not reach two survivors");
});

test("level 33 uses the four-seat arena at three survivors and the rectangle at two", async ({
  page,
}, testInfo) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 640, height: 480 });
  await saveLevel(page, 33, 9);
  await page.clock.install();
  // This rally leaves time to observe the settled square and rectangle between eliminations.
  await page.goto("./?seed=9");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await expect(page.getByLabel("Round level", { exact: true })).toHaveText("33");
  await expect(page.getByLabel("Player count", { exact: true })).toHaveText("9");
  await configureGame(page, { reducedEffects: true, music: false, effectsVolume: 0 });
  await play(page);
  await finishIntroduction(page);

  const survivors = page.getByLabel("Survivors", { exact: true });
  const board = page.getByLabel("Arena players", { exact: true });
  const transition = page.getByLabel("Arena transition", { exact: true });
  let sawSettledSquare = false;
  let step = 500;
  for (let elapsed = 0; elapsed < 180_000;) {
    await page.clock.runFor(step);
    elapsed += step;
    const remaining = await survivors.textContent();
    const capacity = await board.textContent();
    expect(capacity).not.toBe("3");
    if (Number(remaining) <= 3) step = 150;
    if (remaining === "3" && (await transition.textContent()) === "settled") {
      expect(capacity).toBe("4");
      if (!sawSettledSquare)
        await page.screenshot({ path: testInfo.outputPath("level-33-three-survivors.png") });
      sawSettledSquare = true;
    }
    if (remaining === "2" && capacity === "2" && (await transition.textContent()) === "settled") {
      expect(sawSettledSquare).toBe(true);
      await page.screenshot({ path: testInfo.outputPath("level-33-two-survivors.png") });
      return;
    }
  }
  throw new Error("The seeded level 33 round did not reach a settled two-player arena");
});

for (const touch of [false, true]) {
  test.describe(touch ? "three-player touch" : "three-player mouse", () => {
    test.use({
      hasTouch: touch,
      isMobile: touch,
      viewport: touch ? { width: 390, height: 844 } : { width: 800, height: 600 },
    });
    test("uses the same square bat limits with three or four players", async ({ page }) => {
      await openGame(page);
      const batLimits = async () => ({
        low: Number(await page.getByLabel("Bat minimum angle", { exact: true }).textContent()),
        high: Number(await page.getByLabel("Bat maximum angle", { exact: true }).textContent()),
      });
      const squareLimits = await batLimits();
      await choosePlayers(page, 3);
      const start = page.getByRole("button", { name: "Start", exact: true });
      if (touch) await start.tap();
      else await start.click();
      await finishIntroduction(page);
      const { low, high } = await batLimits();
      expect({ low, high }).toEqual(squareLimits);
      await expect(page.getByLabel("Survivors", { exact: true })).toHaveText("3");
      if (touch)
        await page.evaluate(() => {
          window.__citadelTestInput.touch("pointerdown", 60, 700);
          window.__citadelTestInput.touch("pointermove", 330, 700);
        });
      else await moveMouse(page, 10000, 300);
      await page.clock.runFor(450);
      expect(Number(await page.getByLabel("Bat angle", { exact: true }).textContent())).toBeCloseTo(
        high,
        1,
      );
      if (touch) await page.evaluate(() => window.__citadelTestInput.touch("pointermove", 10, 700));
      else await moveMouse(page, -10000, 300);
      await page.clock.runFor(650);
      expect(Number(await page.getByLabel("Bat angle", { exact: true }).textContent())).toBeCloseTo(
        low,
        1,
      );
      if (touch) await page.evaluate(() => window.__citadelTestInput.touch("pointerup", 10, 700));
    });
  });
}
