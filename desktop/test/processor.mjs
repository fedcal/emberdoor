/**
 * The time that the processor worked since `started`, a `process.cpuUsage()`, in milliseconds. For tests of how long our
 * own code takes: a busy machine makes nothing slower here. What waits for another program needs the clock.
 */
export function processorMs(started) {
  const { user, system } = process.cpuUsage(started);
  return (user + system) / 1000;
}
