import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { allLessons } from './catalog.js';
import {
  MAX_MATERIAL_BYTES,
  downloadMaterial,
  useStorageBackend,
} from './storage.js';

// Never place core course materials inside a public directory or frontend bundle.
export const materialsRoot = path.resolve(process.cwd(), 'private-courses');

const invalid = () =>
  new TRPCError({
    code: 'PRECONDITION_FAILED',
    message: '课件格式或大小不符合要求，请检查文件',
  });

function validateVtt(content: string) {
  if (!content.replace(/^\uFEFF/, '').startsWith('WEBVTT')) throw invalid();
}

async function readLocal(
  lessonId: string,
  kind: 'vtt' | 'md'
): Promise<{ content: string; byteLength: number } | null> {
  const filename = path.join(materialsRoot, `${lessonId}.${kind}`);
  try {
    const info = await stat(filename);
    if (!info.isFile() || info.size > MAX_MATERIAL_BYTES) throw invalid();
    const content = await readFile(filename, 'utf8');
    return { content, byteLength: Buffer.byteLength(content) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    if (error instanceof TRPCError) throw error;
    throw invalid();
  }
}

export async function readMaterial(lessonId: string, kind: 'vtt' | 'md', catalog = allLessons) {
  if (!catalog.some(lesson => lesson.id === lessonId && lesson.fileID)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: '课程不存在或尚未更新' });
  }
  const result = useStorageBackend()
    ? await downloadMaterial(lessonId, kind)
    : await readLocal(lessonId, kind);
  if (result === null) return { content: '', available: false as const };
  if (result.byteLength > MAX_MATERIAL_BYTES) throw invalid();
  if (kind === 'vtt') validateVtt(result.content);
  return { content: result.content, available: true as const };
}
