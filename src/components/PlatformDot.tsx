import { PLATFORM_BY_ID, platformColor } from "@/lib/platforms/meta";
import type { PlatformId } from "@/lib/types";

export function PlatformDot({ id, size = 8 }: { id: PlatformId; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: platformColor(id) }} />;
}

export function PlatformName({ id }: { id: PlatformId }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <PlatformDot id={id} />
      {PLATFORM_BY_ID[id].name}
    </span>
  );
}
