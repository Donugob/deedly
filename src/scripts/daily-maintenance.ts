import "dotenv/config";
import {
  runDailyExpirySweep,
  runDatabaseHeartbeat,
} from "@/modules/notifications/sweep";

async function main() {
  const heartbeat = await runDatabaseHeartbeat();
  const summary = await runDailyExpirySweep();

  console.log(
    JSON.stringify(
      {
        job: "daily-maintenance",
        heartbeatOk: heartbeat.ok,
        dbTime: heartbeat.dbTime,
        ...summary,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error(
      "[Deedly] Daily maintenance job failed:",
      err instanceof Error ? err.message : String(err),
    );
    process.exit(1);
  });
