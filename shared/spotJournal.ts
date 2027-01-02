import { z } from "zod";

const short = z.string().trim().max(160);
const long = z.string().trim().max(5000);
const numberText = z.string().trim().max(32).refine(v => v === "" || /^\d+(\.\d{1,8})?$/.test(v), "请输入非负数字");
const signedNumberText = z.string().trim().max(32).refine(v => v === "" || /^-?\d+(\.\d{1,8})?$/.test(v), "请输入有效数字");
const holding = z.object({
  kind: z.literal("holding"),
  symbol: short.min(1), name: short, market: short.min(1), currency: short.min(1),
  average: numberText.refine(v => v !== "" && Number(v) > 0, "请输入大于零的均价"),
  allocation: numberText.refine(v => v === "" || Number(v) <= 100, "仓位不能超过 100%"),
  allocationBasis: short, thesis: long, status: z.enum(["open", "closed"]),
}).refine(v => !v.allocation || !!v.allocationBasis, { message: "填写仓位时请说明统计口径", path: ["allocationBasis"] });
const operation = z.object({
  kind: z.literal("operation"), symbol: short.min(1), market: short.min(1),
  action: z.enum(["建仓", "加仓", "减仓", "清仓"]), occurredAt: z.string().datetime({ offset: true }),
  currency: short.min(1), price: numberText.refine(v => v !== "" && Number(v) > 0, "请输入大于零的价格"),
  quantity: numberText, adjustment: short, reason: long, reflection: long,
  imageKey: z.string().regex(/^spot-journal\/[0-9a-f-]{36}\.(jpg|png|webp)$/).optional(),
});
const review = z.object({
  kind: z.literal("review"), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  returnRate: signedNumberText, scope: short.min(1), notes: long,
});
const image = z.object({
  kind: z.literal("image"), title: short.min(1), notes: long,
  imageKey: z.string().regex(/^spot-journal\/[0-9a-f-]{36}\.(jpg|png|webp)$/),
});
export const spotEntryData = z.union([holding, operation, review, image]);
export type SpotEntryData = z.infer<typeof spotEntryData>;
export const spotSaveInput = z.object({ id: z.string().uuid().optional(), published: z.boolean(), data: spotEntryData });
export type SpotRecord = { id: string; kind: SpotEntryData["kind"]; data: SpotEntryData; published: boolean; created_at: string; updated_at: string };
