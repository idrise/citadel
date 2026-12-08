import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { installVirtualBrowserControls } from "../tests/virtual-input.ts";
const origin = process.argv[2] ?? "http://localhost:5177",
  directory = "artifacts/reviews/arena-rally";
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
    errors = [],
    poses = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(installVirtualBrowserControls);
  await page.route("**/__arena-rally", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<link rel="stylesheet" href="/src/app/styles.css?direct"><div id="review"></div>',
    }),
  );
  await page.goto(`${origin}/__arena-rally`);
  const fixture = fileURLToPath(new URL("./arena-rally-review.ts", import.meta.url));
  for (const count of [2, 3, 4, 6]) {
    await page.evaluate(
      async ({ path, count }) => {
        window.arenaReview?.dispose();
        const { batClearanceReview } = await import(`/@fs${path}`);
        window.arenaReview = batClearanceReview(document.getElementById("review"), count);
      },
      { path: fixture, count },
    );
    poses.push(await page.evaluate(() => window.arenaReview.summary()));
    for (const side of [0, 1]) {
      await page.evaluate((side) => window.arenaReview.render(side), side);
      await page.screenshot({ path: `${directory}/${count}-${side}.png` });
    }
  }
  await page.evaluate(async (path) => {
    window.arenaReview?.dispose();
    const { naturalRallyReview } = await import(`/@fs${path}`);
    window.arenaReview = naturalRallyReview(document.getElementById("review"));
  }, fixture);
  const samples = [],
    scores = [];
  let maximum = 0;
  for (let second = 1; second <= 80; second++) {
    const result = await page.evaluate((second) => window.arenaReview.advance(second), second);
    samples.push(result.sample);
    scores.push(...result.scores);
    maximum = Math.max(maximum, ...result.sample.balls.map((b) => b.speed));
    if (second === 18) await page.screenshot({ path: `${directory}/natural-rally.png` });
    if (result.sample.phase === "finished") break;
  }
  assert.ok(maximum > 14, "natural play should demonstrate a rally speed increase");
  assert.ok(scores.length > 0, "natural play should score");
  assert.ok(scores.every((s) => s.collisionCaps === 0));
  assert.ok(
    scores.every(
      (s) =>
        s.phase === "finished" ||
        s.balls.some((b) => b.phase === "ready" && b.rallyTime === 0 && b.speed === 0),
    ),
  );
  await page.evaluate(async (path) => {
    window.arenaReview.dispose();
    const { naturalRallyReview } = await import(`/@fs${path}`);
    window.arenaReview = naturalRallyReview(document.getElementById("review"));
    window.arenaReview.advance(14);
  }, fixture);
  const movie = await page.evaluate(async () => {
    const recorder = new MediaRecorder(document.querySelector("canvas").captureStream(30), {
        mimeType: "video/webm;codecs=vp9",
        videoBitsPerSecond: 2000000,
      }),
      chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.start();
    for (let frame = 0; frame <= 240; frame++) {
      window.arenaReview.advance(14 + frame / 30);
      await new Promise((resolve) => setTimeout(resolve, 1000 / 30));
    }
    await new Promise((resolve) => {
      recorder.onstop = resolve;
      recorder.stop();
    });
    const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let binary = "";
    for (let index = 0; index < bytes.length; index += 16384)
      binary += String.fromCharCode(...bytes.subarray(index, index + 16384));
    return btoa(binary);
  });
  await writeFile(`${directory}/natural-rally.webm`, Buffer.from(movie, "base64"));
  await page.evaluate(() => window.arenaReview.dispose());
  await writeFile(
    `${directory}/report.json`,
    JSON.stringify({ poses, samples, scores, maximum, errors }, null, 2) + "\n",
  );
  assert.deepEqual(errors, []);
  console.log({ maximum, scores: scores.length, errors });
} finally {
  await browser.close();
}
