import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { achievementCardCodes, achievementCardDataUrl, achievementCardUrl } from "../lib/achievement-card.ts";
import { winterAchievements } from "../lib/winter-contest.ts";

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
