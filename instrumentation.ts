export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { flushReminders } = await import("./app/reminders");
    setInterval(() => {
      void flushReminders().catch(() =>
        console.error("Unable to process scheduled email."),
      );
    }, 15000).unref();
  }
}
