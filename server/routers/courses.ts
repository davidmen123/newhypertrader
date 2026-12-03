import { z } from "zod";
import { router } from "../_core/trpc.js";
import { createTestPlayback } from "../courses/playback.js";
import { lessonSummary, lessons } from "../courses/catalog.js";
import { readMaterial } from "../courses/materials.js";

import { courseProcedure } from "../courses/procedures.js";
import { courseMembersRouter } from "./course-members.js";

const lessonId = z.string().regex(/^\d{2,6}$/);
export const coursesRouter = router({
  members: courseMembersRouter,
  catalog: courseProcedure.query(() => ({
    title: "从混乱到规则的交易概率体系课",
    subtitle: "建立概率思维，形成自己的交易体系。",
    lessons: lessons.map(lessonSummary),
  })),
  testPlayback: courseProcedure.mutation(() => createTestPlayback()),
  playback: courseProcedure
    .input(z.object({ lessonId }))
    .mutation(({ input }) =>
      createTestPlayback(process.env, undefined, input.lessonId)
    ),
  material: courseProcedure
    .input(z.object({ lessonId, kind: z.enum(["vtt", "md"]) }))
    .mutation(({ input }) => readMaterial(input.lessonId, input.kind)),
});
