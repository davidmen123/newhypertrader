import { afterEach, expect, it, vi } from 'vitest';
vi.mock('./catalog.js', () => ({ allLessons: [{ id: '105', fileID: '5001834830750038554', duration: 0 }] }));
import { vodDurations } from './vod-metadata.js';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it('retrieves VOD duration without returning file IDs or credentials', async () => {
  vi.stubEnv('TENCENT_VOD_SECRET_ID', 'example-id');
  vi.stubEnv('TENCENT_VOD_SECRET_KEY', 'example-key');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ Response: { MediaInfoSet: [{ FileId: '5001834830750038554', MetaData: { Duration: 321.2 } }] } }) });
  vi.stubGlobal('fetch', fetchMock);
  const result = await vodDurations();
  expect(result.get('105')).toBe(322);
  expect(result.has('5001834830750038554')).toBe(false);
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).Filters).toEqual(['metaData']);
});
