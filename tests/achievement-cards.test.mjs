import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { achievementCardCodes, achievementCardDataUrl, achievementCardUrl } from "../lib/achievement-card.ts";
import { ordinaryWinterArtwork, winterAchievements } from "../lib/winter-contest.ts";

const codes = [
  "STREAK_3", "STREAK_7", "STREAK_14", "STREAK_21", "STREAK_31",
  "FIRST_SUP", "RUNNER", "WORKOUT", "EARLY_START", "FAMILY",
  "WITH_FRIEND", "BAD_WEATHER", "RECOVERY", "TRY_NEW", "WEEKEND", "RETURN",
];

test("all achievement JPEG cards are present", () => {
  for (const code of codes) {
    assert.equal(existsSync(`public/achievements/${code}.jpg`), true, `${code}.jpg is missing`);
  }
});

test("all six winter cards resolve to the season artwork and load as JPEG", async () => {
  assert.equal(winterAchievements.length, 6);
  for (const { code, image } of winterAchievements) {
    const url = `/achievements/winter/${image}`;
    assert.ok(achievementCardCodes.includes(code));
    assert.equal(achievementCardUrl(code), url);
    const jpeg = await readFile(`public${url}`);
    assert.equal(jpeg.readUInt16BE(0), 0xffd8);
    assert.equal(await achievementCardDataUrl(code), `data:image/jpeg;base64,${jpeg.toString("base64")}`);
  }
});


test("ordinary cards use winter variants only for December and cache by artwork", async () => {
  const december = { startDate: "2026-12-01", endDate: "2026-12-31" };
  const november = { startDate: "2026-11-01", endDate: "2026-11-27" };
  assert.equal(Object.keys(ordinaryWinterArtwork).length, 15);
  for (const [code, image] of Object.entries(ordinaryWinterArtwork)) {
    assert.ok(codes.includes(code));
    const winter = `/achievements/winter/${image}`;
    const normal = `/achievements/${code}.jpg`;
    assert.equal(achievementCardUrl(code, december), winter);
    assert.equal(achievementCardUrl(code, november), normal);
    assert.equal(achievementCardUrl(code), normal);
    for (const [contest, url] of [[december, winter], [november, normal], [december, winter]]) {
      const jpeg = await readFile(`public${url}`);
      assert.equal(jpeg.readUInt16BE(0), 0xffd8);
      assert.equal(await achievementCardDataUrl(code, contest), `data:image/jpeg;base64,${jpeg.toString("base64")}`);
    }
  }
  assert.equal(achievementCardUrl("FIRST_SUP", december), "/achievements/FIRST_SUP.jpg");
});
