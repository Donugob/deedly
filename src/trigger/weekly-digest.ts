import { schedules } from "@trigger.dev/sdk";
import { runWeeklyDigest } from "@/modules/notifications/sweep";

export const weeklyDigestTask = schedules.task({
  id: "weekly-monday-digest",
  cron: {
    pattern: "30 7 * * 1",
    timezone: "Africa/Lagos",
  },
  run: async () => {
    const summary = await runWeeklyDigest();
    return summary;
  },
});
