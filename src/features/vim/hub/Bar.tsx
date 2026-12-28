/** One command: as many pieces as it has lights, filled from below. */
export function Bar({ on, of, met }: { on: number; of: number; met: boolean }) {
  return (
    <span aria-hidden className="flex h-6 w-1.5 flex-col-reverse gap-px sm:w-2">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={`flex-1 rounded-[2px] ${i < on ? "bg-main" : met ? "bg-main/25" : "bg-surface-2"}`} />
      ))}
    </span>
  );
}
