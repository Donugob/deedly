import { schedules } from "@trigger.dev/sdk";
import { runDailyExpirySweep } from "@/modules/notifications/sweep";

export const dailyExpirySweepTask = schedules.task({
  id: "daily-expiry-sweep",
  cron: {
    pattern: "0 6 * * *",
    timezone: "Africa/Lagos",
  },
  run: async () => {
    const summary = await runDailyExpirySweep();
    return summary;
  },
});
