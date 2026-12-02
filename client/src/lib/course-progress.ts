export type LessonProgress = { position: number; completed: boolean };
export type CourseProgress = Record<string, LessonProgress>;
export const COURSE_PROGRESS_KEY = 'courses.preview.progress.v1';
export function parseProgress(raw: string | null): CourseProgress {
  try {
    const data: unknown = JSON.parse(raw || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter(([id, value]) =>
      /^\d{2,6}$/.test(id) && value && typeof value === 'object' &&
      typeof value.position === 'number' && Number.isFinite(value.position) && value.position >= 0 &&
      typeof value.completed === 'boolean'
    ).map(([id, value]) => [id, { position: value.position, completed: value.completed }]));
  } catch { return {}; }
}
export function progressPercent(progress: LessonProgress | undefined, duration: number) {
  if (!duration || !progress) return 0;
  return progress.completed ? 100 : Math.min(99, Math.floor(progress.position / duration * 100));
}
