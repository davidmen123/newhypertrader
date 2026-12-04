import { createHash, createHmac } from 'node:crypto';
import { allLessons } from './catalog.js';

const cache = new Map<string, { duration: number; expires: number }>();
let pending: Promise<void> | undefined;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest();

async function refresh() {
  const id = process.env.TENCENT_VOD_SECRET_ID;
  const key = process.env.TENCENT_VOD_SECRET_KEY;
  if (!id || !key) return;
  const ids = allLessons.filter(x => x.fileID && !x.duration && (cache.get(x.id)?.expires ?? 0) < Date.now());
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    const payload = JSON.stringify({ FileIds: batch.map(x => x.fileID), Filters: ['metaData'], SubAppId: 1548479203 });
    const timestamp = Math.floor(Date.now() / 1000);
    const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
    const canonical = `POST\n/\n\ncontent-type:application/json; charset=utf-8\nhost:vod.tencentcloudapi.com\n\ncontent-type;host\n${hash(payload)}`;
    const scope = `${date}/vod/tc3_request`;
    const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${scope}\n${hash(canonical)}`;
    const signature = createHmac('sha256', hmac(hmac(hmac(`TC3${key}`, date), 'vod'), 'tc3_request')).update(stringToSign).digest('hex');
    try {
      const res = await fetch('https://vod.tencentcloudapi.com/', { method: 'POST', signal: AbortSignal.timeout(5000), headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-TC-Action': 'DescribeMediaInfos', 'X-TC-Version': '2018-07-17', 'X-TC-Timestamp': String(timestamp), Authorization: `TC3-HMAC-SHA256 Credential=${id}/${scope}, SignedHeaders=content-type;host, Signature=${signature}` }, body: payload });
      if (!res.ok) throw new Error(`VOD HTTP ${res.status}`);
      const data = await res.json() as { Response?: { Error?: { Code?: string }; MediaInfoSet?: Array<{ FileId: string; MetaData?: { Duration?: number } }> } };
      if (data.Response?.Error) throw new Error(`VOD ${data.Response.Error.Code}`);
      for (const item of data.Response?.MediaInfoSet ?? []) {
        const lesson = batch.find(x => x.fileID === item.FileId);
        const duration = item.MetaData?.Duration;
        if (lesson && typeof duration === 'number' && Number.isFinite(duration) && duration > 0) cache.set(lesson.id, { duration: Math.ceil(duration), expires: Date.now() + 3600000 });
      }
    } catch (error) { console.error('VOD metadata lookup failed:', error instanceof Error ? error.message : 'unknown error'); }
  }
}
export async function vodDurations() {
  pending ??= refresh().finally(() => { pending = undefined; });
  await pending;
  return new Map(Array.from(cache).map(([id, value]) => [id, value.duration]));
}
