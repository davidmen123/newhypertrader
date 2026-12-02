import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { lessons } from './catalog.js';

// Never place core course materials inside a public directory or frontend bundle.
export const materialsRoot = path.resolve(process.cwd(), 'private-courses');
export async function readMaterial(lessonId: string, kind: 'vtt' | 'md') {
  if (!lessons.some(lesson => lesson.id === lessonId && lesson.fileID)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: '课程不存在或尚未更新' });
  }
  const filename = path.join(materialsRoot, `${lessonId}.${kind}`);
  try {
    const info = await stat(filename);
    if (!info.isFile() || info.size > 1024 * 1024) throw new Error('invalid');
    const content = await readFile(filename, 'utf8');
    if (kind === 'vtt' && !content.replace(/^\uFEFF/, '').startsWith('WEBVTT')) throw new Error('invalid');
    return { content, available: true as const };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { content: '', available: false as const };
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: '课件格式或大小不符合要求，请检查文件' });
  }
}
