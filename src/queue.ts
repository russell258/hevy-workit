import PgBoss from "pg-boss";

const WORKOUT_EVENTS = "workout-events";

const DELIVERIES = "deliveries";
const SWEEP = "sweep";
const DAILY = "daily";

type WorkoutJob = { eventId: string };
type DeliveryJob = { userId: string };

export async function startQueue(connectionString: string) {
  const boss = new PgBoss({ connectionString, max: 4 });
  boss.on("error", (err) => console.error("Queue error:", err.message));
  await boss.start();
  const retries = { retryLimit: 6, retryDelay: 15, retryBackoff: true, expireInSeconds: 60 };
  await boss.createQueue(WORKOUT_EVENTS, { name: WORKOUT_EVENTS, ...retries });
  await boss.createQueue(DELIVERIES, { name: DELIVERIES, ...retries, expireInSeconds: 120 });
  await boss.createQueue(SWEEP, { name: SWEEP, retryLimit: 0, expireInSeconds: 50 });
  await boss.schedule(SWEEP, "* * * * *");
  await boss.createQueue(DAILY, { name: DAILY, retryLimit: 2, retryDelay: 600, expireInSeconds: 1800 });
  await boss.schedule(DAILY, "0 3 * * *");

  const enqueueDelivery = (userId: string) => boss.send(DELIVERIES, { userId });

  return {
    enqueueWorkoutEvent: (eventId: string) => boss.send(WORKOUT_EVENTS, { eventId }),
    async onWorkoutEvent(handler: (eventId: string) => Promise<void>) {
      await boss.work<WorkoutJob>(WORKOUT_EVENTS, async (jobs) => {
        for (const job of jobs) await handler(job.data.eventId);
      });
    },
    enqueueDelivery,
    /** One worker handles one job at a time, so a user's Hevy account is never updated twice at once. */
    async onDelivery(handler: (userId: string) => Promise<void>) {
      await boss.work<DeliveryJob>(DELIVERIES, async (jobs) => {
        for (const job of jobs) await handler(job.data.userId);
      });
    },
    async onSweep(findUsersToDeliver: () => Promise<string[]>) {
      await boss.work(SWEEP, async () => {
        for (const userId of await findUsersToDeliver()) await enqueueDelivery(userId);
      });
    },
    async onDaily(handler: () => Promise<void>) {
      await boss.work(DAILY, handler);
    },
    stop: () => boss.stop({ graceful: true, wait: true, timeout: 10_000 }),
  };
}
