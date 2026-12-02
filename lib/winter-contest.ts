export const winterSeason = "2026-12";
export const winterStart = "2026-12-01";
export const winterEnd = "2026-12-31";

export function isDecemberContest(contest?: { startDate: string; endDate: string | null } | null) {
  return contest?.startDate === winterStart && contest.endDate === winterEnd;
}

export const winterActivityTypes = {
  skiing: "Беговые лыжи",
  skating: "Коньки",
  alpineSkiing: "Горные лыжи",
  snowboarding: "Сноуборд",
  walking: "Зимняя прогулка",
} as const;

export function isOutdoorActivity(activityType: string, isOutdoor?: boolean | null) {
  return isOutdoor ?? (
    activityType === winterActivityTypes.skiing ||
    activityType === winterActivityTypes.alpineSkiing ||
    activityType === winterActivityTypes.snowboarding ||
    activityType === winterActivityTypes.walking
  );
}

export const winterAchievements = [
  { code: "winter_skier", name: "Покоритель лыжни", description: "Тренировка на беговых лыжах", emoji: "🎿", target: 1, image: "skier.jpg" },
  { code: "winter_skater", name: "Ледовый мастер", description: "Тренировка на коньках", emoji: "⛸️", target: 1, image: "skater.jpg" },
  { code: "winter_snowman", name: "Снежный человек", description: "Пять разных дней тренировок на улице", emoji: "⛄", target: 5, image: "snowman.jpg" },
  { code: "winter_mountain", name: "Покоритель склонов", description: "Тренировка на горных лыжах или сноуборде", emoji: "🏂", target: 1, image: "mountain_master.jpg" },
  { code: "winter_new_year", name: "Новогодний герой", description: "Активность 31 декабря", emoji: "🎄", target: 1, image: "new_year_hero.jpg" },
  { code: "winter_king", name: "Король зимы", description: "27 разных дней с зачтённой активностью", emoji: "👑", target: 27, image: "winter_king_27.jpg" },
] as const;

export function winterAchievementImage(code: string) {
  const definition = winterAchievements.find((item) => item.code === code);
  return definition ? `/achievements/winter/${definition.image}` : undefined;
}

// Visual variants only: never use this map to determine award eligibility.
export const ordinaryWinterArtwork: Readonly<Record<string, string>> = {
  STREAK_3: "start.jpg", STREAK_7: "stability.jpg", STREAK_14: "discipline.jpg",
  STREAK_21: "unstoppable.jpg", STREAK_31: "31_days.jpg",
  RUNNER: "runner.jpg", WORKOUT: "pullups.jpg", EARLY_START: "early_start.jpg",
  FAMILY: "family.jpg", WITH_FRIEND: "together.jpg", BAD_WEATHER: "weather.jpg",
  RECOVERY: "recovery.jpg", TRY_NEW: "new_activity.jpg", WEEKEND: "weekend.jpg", RETURN: "comeback.jpg",
};

export function seasonalAchievementImage(code: string, contest?: { startDate: string; endDate: string | null } | null): string | undefined {
  if (!isDecemberContest(contest)) return undefined;
  const ordinary = ordinaryWinterArtwork[code];
  return winterAchievementImage(code) ?? (ordinary ? `/achievements/winter/${ordinary}` : undefined);
}
