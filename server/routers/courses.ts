import { z } from 'zod';
import { ownerProcedure, router } from '../_core/trpc.js';
import { createTestPlayback, requireCourseTest } from '../courses/playback.js';
import { lessons, lessonSummary } from '../courses/catalog.js';
import { readMaterial } from '../courses/materials.js';

const courseProcedure = ownerProcedure.use(({ ctx, next }) => {
  requireCourseTest();
  ctx.res.setHeader('Cache-Control', 'private, no-store');
  return next({ ctx });
});
const lessonId = z.string().regex(/^\d{2,6}$/);
export const coursesRouter = router({
  catalog: courseProcedure.query(() => ({
    title: '交易认知与实战', subtitle: '建立概率思维，形成自己的交易体系。',
    lessons: lessons.map(lessonSummary),
  })),
  testPlayback: courseProcedure.mutation(() => createTestPlayback()),
  playback: courseProcedure.input(z.object({ lessonId })).mutation(({ input }) => createTestPlayback(process.env, undefined, input.lessonId)),
  material: courseProcedure.input(z.object({ lessonId, kind: z.enum(['vtt', 'md']) }))
    .mutation(({ input }) => readMaterial(input.lessonId, input.kind)),
});
