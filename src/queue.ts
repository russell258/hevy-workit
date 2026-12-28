import PgBoss from "pg-boss";

const WORKOUT_EVENTS = "workout-events";

type WorkoutJob = { eventId: string };

export async function startQueue(connectionString: string) {
  const boss = new PgBoss({ connectionString, max: 4 });
  boss.on("error", (err) => console.error("Queue error:", err.message));
  await boss.start();
  await boss.createQueue(WORKOUT_EVENTS, {
    name: WORKOUT_EVENTS,
    retryLimit: 6,
    retryDelay: 15,
    retryBackoff: true,
    expireInSeconds: 60,
  });

  return {
    enqueueWorkoutEvent: (eventId: string) => boss.send(WORKOUT_EVENTS, { eventId }),
    async onWorkoutEvent(handler: (eventId: string) => Promise<void>) {
      await boss.work<WorkoutJob>(WORKOUT_EVENTS, async (jobs) => {
        for (const job of jobs) await handler(job.data.eventId);
      });
    },
    stop: () => boss.stop({ graceful: true, wait: true, timeout: 10_000 }),
  };
}
