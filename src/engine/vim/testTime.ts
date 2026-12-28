/**
 * For tests only: how long some work kept the processor busy, in milliseconds. A clock on the wall would also count the
 * time in which another program had the processor.
 */
export function workOf<T>(work: () => T): { result: T; ms: number } {
  const before = process.threadCpuUsage();
  const result = work();
  const { user, system } = process.threadCpuUsage(before);
  return { result, ms: (user + system) / 1000 };
}
