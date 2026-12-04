import { TRPCError } from '@trpc/server';
import { lessons, liveLessons } from './catalog.js';
import type { CourseMember } from './members.js';

export function canAccessCourse(member: CourseMember | undefined, course: 'live' | 'series') {
  if (!member || member.role === 'admin') return true; // Undefined is the separately authenticated admin preview.
  // Existing installations retain their existing access until the migration is applied.
  return course === 'live' ? member.access_live !== false : member.access_series !== false;
}
export function requireLessonAccess(member: CourseMember | undefined, id: string) {
  const course = liveLessons.some(item => item.id === id) ? 'live' : lessons.some(item => item.id === id) ? 'series' : undefined;
  if (!course) throw new TRPCError({ code: 'NOT_FOUND', message: '课程不存在' });
  if (!canAccessCourse(member, course)) throw new TRPCError({ code: 'FORBIDDEN', message: '您暂无此课程权限，请联系管理员或社群助理。' });
}
