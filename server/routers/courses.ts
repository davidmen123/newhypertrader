import { z } from "zod";
import { router } from "../_core/trpc.js";
import { createTestPlayback } from "../courses/playback.js";
import { lessonSummary, lessons, liveLessons } from "../courses/catalog.js";
import { vodDurations } from '../courses/vod-metadata.js';
import { requireLessonAccess } from "../courses/entitlements.js";
import { readMaterial } from "../courses/materials.js";

import { memberAuthEnabled, restPath, supabaseRequest } from "../courses/supabase.js";
import { courseProcedure } from "../courses/procedures.js";
import { courseMembersRouter } from "./course-members.js";
import { resourcesRouter } from "../courses/resources.js";

const lessonId = z.string().regex(/^\d{2,6}$/);
export const coursesRouter = router({
  resources: resourcesRouter,
  members: courseMembersRouter,
  catalog: courseProcedure.query(async () => {
    const durations = await vodDurations();
    const dateRows = memberAuthEnabled() ? await supabaseRequest<{ lesson_id: string; broadcast_date: string | null }[]>(restPath("course_replay_dates", { select: "lesson_id,broadcast_date", limit: "1000" }), { admin: true }) : [];
    const dates = new Map(dateRows.map(row => [row.lesson_id, row.broadcast_date]));
    const orderedLive = liveLessons.slice().sort((a, b) => (dates.get(b.id) ?? (dates.has(b.id) ? "" : b.broadcastDate)).localeCompare(dates.get(a.id) ?? (dates.has(a.id) ? "" : a.broadcastDate)));
    const summary = (lesson: typeof lessons[number]) => ({ ...lessonSummary(lesson), duration: durations.get(lesson.id) ?? lesson.duration });
    return ({
    title: "从混乱到规则：交易决策体系课",
    subtitle: "用概率思维构建交易系统",
    lessons: lessons.map(summary),
    liveLessons: orderedLive.map(item => ({ ...summary(item), broadcastDate: null })),
  });
  }),
  testPlayback: courseProcedure.mutation(({ ctx }) => { requireLessonAccess(ctx.courseMember, "01"); return createTestPlayback(); }),
  playback: courseProcedure
    .input(z.object({ lessonId }))
    .mutation(({ input, ctx }) => {
      requireLessonAccess(ctx.courseMember, input.lessonId);
      return createTestPlayback(process.env, undefined, input.lessonId);
    }),
  material: courseProcedure
    .input(z.object({ lessonId, kind: z.enum(["vtt", "md"]) }))
    .mutation(({ input, ctx }) => { requireLessonAccess(ctx.courseMember, input.lessonId); return readMaterial(input.lessonId, input.kind); }),
});
