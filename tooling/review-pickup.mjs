import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { installVirtualBrowserControls } from "../tests/virtual-input.ts";
const gravityOnly = process.argv.includes("--gravity");
const directory = gravityOnly
    ? "artifacts/reviews/m09/gravity-warp"
    : "artifacts/reviews/m09/pickup",
  origin = process.argv[2] ?? "http://localhost:5177",
  variants = gravityOnly
    ? ["gravity-warp"]
    : process.argv.includes("--powers")
      ? ["multiball", "shield", "gravity-warp"]
      : [null],
  layouts = gravityOnly ? [2, 4, 6, 16] : [2, 4, 6];
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chromium" }),
  samples = [],
  errors = [];
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    await page.addInitScript(installVirtualBrowserControls);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.route(
      (url) => url.pathname === "/src/main.tsx",
      (route) => route.fulfill({ contentType: "application/javascript", body: "" }),
    );
    await page.goto(origin);
    await page.addStyleTag({ url: `${origin}/src/app/styles.css?direct` });
    await page.evaluate(() => {
      document.getElementById("root").id = "review";
    });
    for (const [count, kind] of layouts.flatMap((count) => variants.map((kind) => [count, kind]))) {
      await page.evaluate(
        async ({ path, count, size, kind }) => {
          window.pickupView?.dispose();
          const { renderPickupReview } = await import(`/@fs${path}`);
          window.pickupView = renderPickupReview(
            document.getElementById("review"),
            count,
            size.width,
            size.height,
            kind ?? undefined,
          );
        },
        {
          path: fileURLToPath(new URL("./pickup-review.ts", import.meta.url)),
          count,
          size: page.viewportSize(),
          kind,
        },
      );
      assert.equal(await page.locator("canvas").count(), 1);
      for (const time of kind === "gravity-warp" ? [0, 0.22, 0.35, 0.95] : [0, 0.35, 0.95]) {
        const summary = await page.evaluate((time) => window.pickupView.frame(time), time);
        assert.equal(summary.collisionCaps, 0);
        if (time > 0 && kind) {
          assert.equal(summary.activation, kind);
          assert.equal(summary.health, 3);
          assert.equal(summary.balls, kind === "multiball" ? 7 : 1);
          assert.equal(summary.shield, kind === "shield");
          assert.equal(summary.gravity, kind === "gravity-warp");
          if (kind === "gravity-warp") {
            const minimum = time >= 0.95 ? Math.PI / 2 : Math.PI / 4;
            assert.ok(
              summary.peakTurn > minimum,
              `The collecting ball turned ${summary.peakTurn} radians in the ${count}-seat arena`,
            );
            assert.ok(
              summary.peakSpin > 1,
              `The collecting ball gained ${summary.peakSpin} rad/s of spin`,
            );
            if (time >= 0.95) assert.ok(summary.peakTurnAfterReturn > Math.PI / 2);
          }
        } else if (time > 0) {
          assert.equal(summary.collections, 1);
          assert.equal(summary.health, 4);
        }
        samples.push({ mobile, kind, ...summary });
        await page.screenshot({
          path: `${directory}/${mobile ? "phone" : "desktop"}-${count}${kind ? `-${kind}` : ""}-${time}.png`,
        });
      }
    }
    await page.evaluate(() => window.pickupView.dispose());
    await page.close();
  }
  assert.deepEqual(errors, []);
  await writeFile(
    `${directory}/${!gravityOnly && variants[0] ? "powerups-" : ""}report.json`,
    JSON.stringify(
      {
        kind: gravityOnly
          ? "The opening ball collects Gravity Warp at normal level-one speed. Turn from a straight rebound and turn after the bank are in radians. Spin is in radians per second. All measurements stop at the next contact."
          : "Actual swept pickup impact, rebound, transfer and arrival through fixed-step play and real renderer",
        samples,
        errors,
      },
      null,
      2,
    ) + "\n",
  );
  console.log({ samples: samples.length, errors });
} finally {
  await browser.close();
}
