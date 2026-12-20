import { z } from "zod";
import { router } from "../_core/trpc.js";
import { createTestPlayback } from "../courses/playback.js";
import { lessonSummary } from "../courses/catalog.js";
import { vodDurations } from "../courses/vod-metadata.js";
import { requireLessonAccess } from "../courses/entitlements.js";
import { readMaterial } from "../courses/materials.js";

import { library } from "../courses/library.js";
import { manageRouter } from "../courses/manage.js";
import { courseProcedure } from "../courses/procedures.js";
import { courseMembersRouter } from "./course-members.js";
import { resourcesRouter } from "../courses/resources.js";

const lessonId = z.string().regex(/^\d{2,6}$/);
export const coursesRouter = router({
  manage: manageRouter,
  resources: resourcesRouter,
  members: courseMembersRouter,
  catalog: courseProcedure.query(async () => {
    const durations = await vodDurations();
    const active = (await library(true)).items.filter(item => item.published);
    const lessons = active.filter(item => item.kind === "series");
    const orderedLive = active
      .filter(item => item.kind === "live")
      .sort((a, b) => b.broadcastDate.localeCompare(a.broadcastDate));
    const summary = (lesson: (typeof lessons)[number]) => ({
      ...lessonSummary(lesson),
      duration: durations.get(lesson.id) ?? lesson.duration,
    });
    return {
      title: "从混乱到规则：交易决策体系课",
      subtitle: "用概率思维构建交易系统",
      lessons: lessons.map(summary),
      liveLessons: orderedLive.map(item => ({
        ...summary(item),
        broadcastDate: null,
      })),
    };
  }),
  testPlayback: courseProcedure.mutation(async ({ ctx }) => {
    const item = await requireLessonAccess(ctx.courseMember, "01");
    return createTestPlayback(process.env, undefined, "01", [item]);
  }),
  playback: courseProcedure
    .input(z.object({ lessonId }))
    .mutation(async ({ input, ctx }) => {
      const item = await requireLessonAccess(ctx.courseMember, input.lessonId);
      return createTestPlayback(process.env, undefined, input.lessonId, [item]);
    }),
  material: courseProcedure
    .input(z.object({ lessonId, kind: z.enum(["vtt", "md"]) }))
    .mutation(async ({ input, ctx }) => {
      const item = await requireLessonAccess(ctx.courseMember, input.lessonId);
      return readMaterial(input.lessonId, input.kind, [item]);
    }),
});
