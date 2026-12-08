import { Award, BookOpenCheck, Flame, Layers, Sparkles, Sunrise, type LucideIcon } from "lucide-react";
import type { AchievementGroup } from "@/lib/gamification";

export const GROUP_ICON: Record<AchievementGroup, LucideIcon> = {
  solve: Sparkles,
  streak: Flame,
  volume: Layers,
  skill: Award,
  review: BookOpenCheck,
  habit: Sunrise,
};

/** Unlocked: accent disc. Locked: quiet outline, so state never depends on colour alone (the list also says "Locked"). */
export function AchievementIcon({ group, unlocked, size = 36 }: { group: AchievementGroup; unlocked: boolean; size?: number }) {
  const Icon = GROUP_ICON[group];
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full ${unlocked ? "bg-accent-soft text-accent" : "border border-line text-ink-3"}`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.47)} />
    </span>
  );
}
