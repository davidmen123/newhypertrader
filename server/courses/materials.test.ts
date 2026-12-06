import { afterEach, describe, expect, it, vi } from 'vitest';
import { coursesRouter } from '../routers/courses';
import type { TrpcContext } from '../_core/context';
import { readMaterial } from './materials';
import { readFile, stat } from 'node:fs/promises';
vi.mock('node:fs/promises', () => ({ readFile: vi.fn(), stat: vi.fn() }));
const context = (owner: boolean) => ({ isAdmin: owner, res: { setHeader: vi.fn() } }) as unknown as TrpcContext;
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });
describe('course catalog and private materials', () => {
  it('requires server authorization for catalog, transcripts, subtitles and playback', async () => {
    vi.stubEnv('COURSES_TEST_ENABLED', 'true');
    const caller = coursesRouter.createCaller(context(false));
    await expect(caller.catalog()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller.material({ lessonId: '01', kind: 'md' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller.material({ lessonId: '01', kind: 'vtt' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller.playback({ lessonId: '01' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller.playback({ lessonId: '02' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(readFile).not.toHaveBeenCalled();
  });
  it('keeps the entire course API closed when testing is disabled', async () => {
    vi.stubEnv('COURSES_TEST_ENABLED', 'false');
    const caller = coursesRouter.createCaller(context(true));
    await expect(caller.catalog()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(caller.material({ lessonId: '01', kind: 'md' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(caller.playback({ lessonId: '01' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('returns an extensible catalog without exposing video identifiers', async () => {
    vi.stubEnv('COURSES_TEST_ENABLED', 'true');
    const result = await coursesRouter.createCaller(context(true)).catalog();
    expect(result.lessons).toHaveLength(9);
    expect(result.lessons.filter(item => item.available)).toHaveLength(9);
    expect(JSON.stringify(result)).not.toContain('5001834830723748139');
    expect(JSON.stringify(result)).not.toContain('5001834830723754760');
    await expect(coursesRouter.createCaller(context(true)).playback({ lessonId: '99' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('rejects path traversal and does not read nonexistent course assets', async () => {
    vi.stubEnv('COURSES_TEST_ENABLED', 'true');
    await expect(coursesRouter.createCaller(context(true)).material({ lessonId: '../../.env', kind: 'md' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(readMaterial('99', 'md')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(stat).not.toHaveBeenCalled();
  });
  it('handles missing materials honestly and validates VTT before returning it', async () => {
    vi.mocked(stat).mockRejectedValueOnce(Object.assign(new Error(), { code: 'ENOENT' }));
    expect(await readMaterial('01', 'md')).toEqual({ available: false, content: '' });
    vi.mocked(stat).mockResolvedValue({ size: 100, isFile: () => true } as any);
    vi.mocked(readFile).mockResolvedValueOnce('<html>invalid subtitles</html>');
    await expect(readMaterial('01', 'vtt')).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    vi.mocked(readFile).mockResolvedValueOnce('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n字幕');
    expect((await readMaterial('01', 'vtt')).available).toBe(true);
  });
});
