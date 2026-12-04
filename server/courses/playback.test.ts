import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { createTestPlayback } from './playback';
import { coursesRouter } from '../routers/courses';
import type { TrpcContext } from '../_core/context';

const config = {
  COURSES_TEST_ENABLED: 'true', TENCENT_VOD_PLAYBACK_KEY: 'test-only-secret',
  TENCENT_PLAYER_LICENSE_URL: 'https://license.example.test/license',
  TENCENT_VOD_PLAYBACK_DOMAIN: 'vod.example.test',
};
afterEach(() => vi.unstubAllEnvs());
describe('private phase-one course playback', () => {
  it('fails closed when test access is off or configuration is incomplete', () => {
    expect(() => createTestPlayback({})).toThrow('尚未启用');
    expect(() => createTestPlayback({ COURSES_TEST_ENABLED: 'true' })).toThrow('请先配置');
    expect(() => createTestPlayback({ ...config, TENCENT_PLAYER_LICENSE_URL: 'http://bad' })).toThrow('格式无效');
  });
  it('signs the exact FileID with bounded grants and a unique hotlink identifier', () => {
    const result = createTestPlayback(config, 1800000000);
    const [header, body, signature] = result.psign.split('.');
    expect(signature).toBe(createHmac('sha256', config.TENCENT_VOD_PLAYBACK_KEY).update(`${header}.${body}`).digest('base64url'));
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    expect(payload).toMatchObject({
      appId: 1548479203, fileId: '5001834830723748139',
      contentInfo: { audioVideoType: 'Original' },
      currentTimeStamp: 1800000000, expireTimeStamp: 1800000300,
      urlAccessInfo: { t: (1800000000 + 4396 * 2 + 600).toString(16), domain: 'vod.example.test', scheme: 'HTTPS' },
    });
    expect(createTestPlayback(config, 1800000000).psign).not.toBe(result.psign);
    expect(JSON.stringify(result)).not.toContain(config.TENCENT_VOD_PLAYBACK_KEY);
  });
  it('signs the second lesson and covers its full duration at 0.5x speed', () => {
    const result = createTestPlayback(config, 1800000000, '02');
    const payload = JSON.parse(Buffer.from(result.psign.split('.')[1], 'base64url').toString());
    expect(result.lesson).toMatchObject({ id: '02', duration: 5671, available: true });
    expect(payload.fileId).toBe('5001834830723754760');
    expect(payload.expireTimeStamp).toBe(1800000300);
    expect(parseInt(payload.urlAccessInfo.t, 16)).toBe(1800000000 + 5671 * 2 + 600);
  });
  it('signs the newest topic replay using its own duration', () => {
    const result = createTestPlayback(config, 1800000000, '101');
    const payload = JSON.parse(Buffer.from(result.psign.split('.')[1], 'base64url').toString());
    expect(result.lesson.id).toBe('101');
    expect(payload.fileId).toBe('5001834830750024734');
    expect(parseInt(payload.urlAccessInfo.t, 16)).toBe(1800000000 + 4360 * 2 + 600);
  });
  it('rejects anonymous API callers even with complete server configuration', async () => {
    Object.entries(config).forEach(([key, value]) => vi.stubEnv(key, value));
    const caller = coursesRouter.createCaller({ isAdmin: false } as TrpcContext);
    await expect(caller.testPlayback()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
  it('only grants an authorized owner and prevents response caching', async () => {
    Object.entries(config).forEach(([key, value]) => vi.stubEnv(key, value));
    const setHeader = vi.fn();
    const caller = coursesRouter.createCaller({ isAdmin: true, res: { setHeader } } as unknown as TrpcContext);
    expect((await caller.testPlayback()).fileID).toBe('5001834830723748139');
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });
});
