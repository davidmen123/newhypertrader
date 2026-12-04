import { z } from "zod";
import { router } from "../_core/trpc.js";
import { createTestPlayback } from "../courses/playback.js";
import { lessonSummary, lessons, liveLessons } from "../courses/catalog.js";
import { vodDurations } from '../courses/vod-metadata.js';
import { requireLessonAccess } from "../courses/entitlements.js";
import { readMaterial } from "../courses/materials.js";

import { courseProcedure } from "../courses/procedures.js";
import { courseMembersRouter } from "./course-members.js";

const lessonId = z.string().regex(/^\d{2,6}$/);
export const coursesRouter = router({
  members: courseMembersRouter,
  catalog: courseProcedure.query(async () => {
    const durations = await vodDurations();
    const summary = (lesson: typeof lessons[number]) => ({ ...lessonSummary(lesson), duration: durations.get(lesson.id) ?? lesson.duration });
    return ({
    title: "从混乱到规则：交易决策体系课",
    subtitle: "用概率思维构建交易系统",
    lessons: lessons.map(summary),
    liveLessons: liveLessons.map(summary),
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
