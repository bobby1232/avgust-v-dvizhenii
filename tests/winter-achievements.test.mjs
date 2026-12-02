import assert from "node:assert/strict";
import test from "node:test";
import { winterAchievementProgress } from "../lib/achievement-rules.ts";
import { winterActivityTypes } from "../lib/winter-contest.ts";

const december = { startDate: "2026-12-01", endDate: "2026-12-31" };
const november = { startDate: "2026-11-01", endDate: "2026-11-27" };

function activity(day, activityType = "Бег", isOutdoor = null) {
  return { activityDate: `2026-12-${String(day).padStart(2, "0")}`, activityType, isOutdoor };
}

function progress(rows, earnedCodes) {
  return Object.fromEntries(winterAchievementProgress(december, rows, earnedCodes)
    .map((item) => [item.code, item]));
}

test("skiing, skating, slopes and New Year's Eve qualify independently", () => {
  const cases = [
    ["winter_skier", activity(1, winterActivityTypes.skiing)],
    ["winter_skater", activity(4, winterActivityTypes.skating)],
    ["winter_mountain", activity(5, winterActivityTypes.alpineSkiing)],
    ["winter_mountain", activity(6, winterActivityTypes.snowboarding)],
    ["winter_new_year", activity(31)],
  ];
  for (const [code, row] of cases) {
    const item = progress([row], new Set([code]))[code];
    assert.equal(item.current, 1);
    assert.equal(item.target, 1);
    assert.equal(item.progressPercent, 100);
    assert.equal(item.earned, true);
    assert.equal(item.season, "2026-12");
    assert.match(item.imageUrl, /\/achievements\/winter\/.+\.jpg$/);
  }
  assert.equal(progress([activity(30)]).winter_new_year.current, 0);
});

test("Snowman counts distinct outdoor days and honors explicit indoor status", () => {
  const rows = [
    activity(1, winterActivityTypes.skiing),
    activity(1, "Бег", true),
    activity(2, winterActivityTypes.skating),
    activity(3, winterActivityTypes.walking, false),
    activity(4, "Бег", true),
    activity(5, winterActivityTypes.snowboarding),
  ];
  const partial = progress(rows).winter_snowman;
  assert.deepEqual([partial.current, partial.target, partial.progressPercent, partial.earned], [3, 5, 60, false]);
  rows.push(activity(7, "Бег", true), activity(8, winterActivityTypes.walking));
  assert.equal(progress(rows).winter_snowman.current, 5);
});

test("Winter King credits 27 distinct December days, including nonconsecutive days", () => {
  const days = Array.from({ length: 26 }, (_, index) => activity(index + 1));
  assert.equal(progress([...days, activity(1)]).winter_king.current, 26);
  const completed = progress([...days, activity(29)], new Set(["winter_king"])).winter_king;
  assert.deepEqual([completed.current, completed.target, completed.progressPercent, completed.earned], [27, 27, 100, true]);
  assert.match(completed.imageUrl, /winter_king_27\.jpg$/);
});

test("the collection is December 2026 only and excludes out-of-range days", () => {
  assert.deepEqual(winterAchievementProgress(november, [activity(31)]), []);
  assert.deepEqual(winterAchievementProgress({ startDate: "2027-12-01", endDate: "2027-12-31" }, []), []);
  const rows = [
    { ...activity(1, winterActivityTypes.skiing), activityDate: "2026-11-30" },
    { ...activity(1, winterActivityTypes.skating), activityDate: "2027-01-01" },
  ];
  assert.ok(Object.values(progress(rows)).every(({ current }) => current === 0));
});
