import React from 'react';
import {
  BookOpen,
  Brain,
  Code2,
  Dumbbell,
  Flame,
  Heart,
  Music,
  PenTool,
  Sun,
  Target,
  Terminal,
  Zap,
} from 'lucide-react';
import { DEFAULT_HABIT_ICON } from '../../domain/constants';

const HABIT_ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  Code2,
  Terminal,
  BookOpen,
  Dumbbell,
  Brain,
  PenTool,
  Heart,
  Flame,
  Target,
  Music,
  Sun,
  Zap,
};

export function HabitIcon({
  name,
  className = 'h-4 w-4',
}: {
  name?: string;
  className?: string;
}) {
  const Icon =
    HABIT_ICON_COMPONENTS[name ?? DEFAULT_HABIT_ICON] ??
    HABIT_ICON_COMPONENTS[DEFAULT_HABIT_ICON];
  return <Icon className={className} />;
}
