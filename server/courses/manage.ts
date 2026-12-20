import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../_core/trpc.js";
import { courseAdminProcedure } from "./procedures.js";
import { fields, fileId, library, persist, type Entry } from "./library.js";
import { createTestPlayback } from "./playback.js";

async function lookup(fileID: string) {
  const { appID, psign } = createTestPlayback(process.env, undefined, "00", [
    { id: "00", title: "", duration: 0, resolution: "", fps: 0, fileID },
  ]);
  try {
    const res = await fetch(
      "https://playvideo.qcloud.com/getplayinfo/v4/" +
        appID +
        "/" +
        fileID +
        "?psign=" +
        psign,
      { signal: AbortSignal.timeout(10000), cache: "no-store" }
    );
    const data = await res.json();
    const info = data.media?.basicInfo;
    if (res.ok && data.code === 0 && Number(info?.duration) > 0)
      return {
        title: String(info.name ?? ""),
        duration: Math.ceil(Number(info.duration)),
      };
  } catch {
    /* Do not log signed playback URLs. */
  }
  throw new TRPCError({
    code: "BAD_REQUEST",
    message: "无法读取视频，请确认 File ID 属于当前应用且已处理完成，再重试",
  });
}
export const manageRouter = router({
  list: courseAdminProcedure.query(() => library(true)),
  lookup: courseAdminProcedure
    .input(fileId)
    .mutation(({ input }) => lookup(input)),
  save: courseAdminProcedure
    .input(fields.extend({ id: z.string().optional(), revision: z.string() }))
    .mutation(async ({ input }) => {
      const { id, revision, ...values } = input;
      const current = await library(true);
      if (current.revision !== revision)
        throw new TRPCError({
          code: "CONFLICT",
          message: "目录已变化，请刷新后再编辑",
        });
      const old = current.items.find(x => x.id === id);
      if (id !== undefined && (!old || old.kind !== values.kind))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "课程不存在或课程类型已变更",
        });
      if (current.items.some(x => x.id !== id && x.fileID === values.fileID))
        throw new TRPCError({
          code: "CONFLICT",
          message: "该视频已在目录中，请编辑原课程或重新上架",
        });
      if (
        values.kind === "live" &&
        (!values.topic || (!old && !values.broadcastDate))
      )
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "请填写专题和直播日期",
        });
      const same = old?.fileID === values.fileID;
      const duration = same
        ? old.duration
        : (await lookup(values.fileID)).duration;
      const next: Entry = {
        ...values,
        id:
          old?.id ??
          String(Math.max(999, ...current.items.map(x => Number(x.id))) + 1),
        duration,
        resolution: same ? old.resolution : "",
        fps: same ? old.fps : 0,
      };
      if (old) Object.assign(old, next);
      else current.items.push(next);
      return persist(current);
    }),
});
