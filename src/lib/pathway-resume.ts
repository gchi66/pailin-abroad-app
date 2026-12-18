import { getLessonsIndex } from '@/src/api/lessons';
import { fetchUserCompletedLessons, fetchUserLessonEngagements, fetchUserPathwayLessons } from '@/src/api/user';
import type { PathwayLessonRow } from '@/src/hooks/use-pathway-data';
import type { LessonListItem } from '@/src/types/lesson';

const STAGE_ORDER = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

export const comparePathwayLessons = (left: LessonListItem, right: LessonListItem) => {
  const stageOrder = STAGE_ORDER.indexOf(left.stage ?? 'Beginner') - STAGE_ORDER.indexOf(right.stage ?? 'Beginner');
  if (stageOrder !== 0) return stageOrder;
  const levelOrder = (left.level ?? Number.MAX_SAFE_INTEGER) - (right.level ?? Number.MAX_SAFE_INTEGER);
  if (levelOrder !== 0) return levelOrder;
  return (left.lesson_order ?? Number.MAX_SAFE_INTEGER) - (right.lesson_order ?? Number.MAX_SAFE_INTEGER);
};

export function selectPathwayResumeRow(pathwayRows: PathwayLessonRow[], lessonEngagements: Record<string, string>): PathwayLessonRow | null {
  const pathwayIndexByLessonId = new Map(pathwayRows.map((row, index) => [row.lesson.id, index] as const));
  const recentLessonIds = Object.entries(lessonEngagements)
    .sort((left, right) => Date.parse(right[1]) - Date.parse(left[1]))
    .map(([lessonId]) => lessonId);

  for (const lessonId of recentLessonIds) {
    const rowIndex = pathwayIndexByLessonId.get(lessonId);
    if (rowIndex == null) continue;
    const row = pathwayRows[rowIndex];
    if (!row || row.state === 'locked') continue;
    if (row.state === 'available') return row;
    return pathwayRows.slice(rowIndex + 1).find((candidate) => candidate.state === 'available')
      ?? pathwayRows.find((candidate) => candidate.state === 'available')
      ?? null;
  }

  return pathwayRows.find((row) => row.state === 'available') ?? null;
}

export async function loadPaidResumeLesson(options: { startingLevel?: number; firstTimePreview?: boolean } = {}): Promise<{ lesson: LessonListItem; started: boolean; firstLesson: boolean } | null> {
  const [lessons, progress, engagementRows] = await Promise.all([
    getLessonsIndex().then((rows) => rows.length > 0 ? rows : fetchUserPathwayLessons()).catch(() => fetchUserPathwayLessons()),
    fetchUserCompletedLessons(),
    fetchUserLessonEngagements(),
  ]);
  const completedIds = new Set(progress.map((entry) => entry.lessons?.id).filter((id): id is string => Boolean(id)));
  const engagements = engagementRows.reduce<Record<string, string>>((acc, entry) => {
    const id = entry.lesson_id?.trim();
    const visited = entry.last_visited_at?.trim();
    if (id && visited && !acc[id]) acc[id] = visited;
    return acc;
  }, {});
  const rows: PathwayLessonRow[] = lessons
    .filter((lesson) => typeof lesson.id === 'string' && lesson.id.trim().length > 0)
    .sort(comparePathwayLessons)
    .map((lesson) => ({ lesson, state: completedIds.has(lesson.id) ? 'completed' : 'available' }));
  const firstLesson = options.firstTimePreview === true || (options.startingLevel !== undefined && progress.length === 0 && Object.keys(engagements).length === 0);
  if (firstLesson && options.startingLevel !== undefined) {
    const lesson = rows.find((row) => row.lesson.level === options.startingLevel && row.lesson.lesson_order === 1)?.lesson;
    return lesson ? { lesson, started: false, firstLesson: true } : null;
  }
  const resume = selectPathwayResumeRow(rows, engagements);
  return resume ? { lesson: resume.lesson, started: Boolean(engagements[resume.lesson.id]), firstLesson } : null;
}
