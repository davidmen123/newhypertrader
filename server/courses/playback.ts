import { createHmac, randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';

import { lessons, allLessons, lessonSummary } from './catalog.js';

export const firstLesson = lessonSummary(lessons[0]);

export function requireCourseTest(env: NodeJS.ProcessEnv = process.env) {
  if (env.COURSES_TEST_ENABLED !== 'true') {
    throw new TRPCError({ code: 'FORBIDDEN', message: '课程播放测试尚未启用' });
  }
}

// This module is server-only. Never import it into the SPA.
export function createTestPlayback(env: NodeJS.ProcessEnv = process.env, now = Math.floor(Date.now() / 1000), lessonId = '01', catalog = allLessons) {
  requireCourseTest(env);
  const lesson = catalog.find(item => item.id === lessonId);
  if (!lesson?.fileID) throw new TRPCError({ code: 'NOT_FOUND', message: '本节课程尚未更新' });
  const key = env.TENCENT_VOD_PLAYBACK_KEY;
  const licenseUrl = env.TENCENT_PLAYER_LICENSE_URL;
  const domain = env.TENCENT_VOD_PLAYBACK_DOMAIN;
  if (!key || !licenseUrl || !domain) {
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: '请先配置播放器 License、播放密钥和防盗链域名' });
  }
  if (!licenseUrl.startsWith('https://') || !/^[a-z0-9.-]+$/i.test(domain)) {
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: '播放器配置格式无效' });
  }
  // Short grant acquisition window; media URL covers the slowest supported rate (0.5x).
  const mediaExpiresAt = now + Math.ceil((lesson.duration || 21600) / 0.5) + 600;
  const expiresAt = now + 300;
  const appID = '1548479203';
  const fileID = lesson.fileID;
  const payload = {
    appId: Number(appID), fileId: fileID,
    contentInfo: { audioVideoType: 'Original' },
    currentTimeStamp: now, expireTimeStamp: expiresAt,
    urlAccessInfo: { t: mediaExpiresAt.toString(16), us: randomUUID().replaceAll('-', ''), domain, scheme: 'HTTPS' },
  };
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}`;
  const psign = `${data}.${createHmac('sha256', key).update(data).digest('base64url')}`;
  return { lesson: { ...lessonSummary(lesson), broadcastDate: null }, appID, fileID, licenseUrl, psign, expiresAt };
}
