/**
 * Upload local `private-courses/` materials to the private Supabase Storage
 * bucket `course-materials` under `lessons/{lessonId}.{vtt,md}`.
 *
 * Safe by default: it never overwrites an existing object unless it differs
 * from the local file AND `--force` is passed. `--dry-run` only reports what
 * would change. Integrity is checked by comparing the local MD5 with the
 * object's etag (single-shot uploads use the content MD5 as etag).
 *
 * Usage:
 *   node --import tsx scripts/upload-courses.ts
 *   node --import tsx scripts/upload-courses.ts --dry-run
 *   node --import tsx scripts/upload-courses.ts --force
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { elevatedAuthHeaders } from "../server/courses/supabase.js";

const DEFAULT_BUCKET = "course-materials";
const ROOT = path.resolve(process.cwd(), "private-courses");
const FILE_PATTERN = /^\d{2,6}\.(vtt|md)$/;

type Options = {
  dryRun: boolean;
  force: boolean;
  bucket: string;
  lessons: string[];
};

function parseArgs(argv: string[]): Options {
  const options: Options = {
    dryRun: false,
    force: false,
    bucket: DEFAULT_BUCKET,
    lessons: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--force") options.force = true;
    else if (arg === "--bucket" && argv[i + 1]) {
      options.bucket = argv[++i];
    } else if (arg === "--lesson" && argv[i + 1]) {
      options.lessons.push(argv[++i]);
    }
  }
  return options;
}

function md5(buffer: Buffer) {
  return createHash("md5").update(buffer).digest("hex");
}

function serviceHeaders() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) {
    throw Error("缺少 SUPABASE_SECRET_KEY（服务端密钥，请勿打印）");
  }
  return { apikey: secret, ...elevatedAuthHeaders(secret) };
}

function baseUrl() {
  const url = process.env.SUPABASE_URL;
  if (!url || !/^https:\/\/[a-z0-9.-]+\.supabase\.co$/.test(url)) {
    throw Error("SUPABASE_URL 缺失或格式无效（应为 https://<ref>.supabase.co）");
  }
  return url;
}

async function listBuckets(url: string): Promise<string[]> {
  const response = await fetch(`${url}/storage/v1/bucket`, {
    headers: serviceHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw Error(`无法列出 Storage bucket（HTTP ${response.status}）`);
  }
  const rows = (await response.json()) as { name: string }[];
  return rows.map(row => row.name);
}

type RemoteInfo = { size: number; etag: string | null };

async function remoteInfo(
  url: string,
  bucket: string,
  key: string
): Promise<RemoteInfo | null> {
  const response = await fetch(
    `${url}/storage/v1/object/info/${bucket}/${key}`,
    {
      headers: serviceHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    if (response.status === 400 && /not\s+found|not\s+exist/i.test(text)) {
      return null;
    }
    throw Error(`读取远端对象信息失败（HTTP ${response.status}）`);
  }
  const data = (await response.json()) as {
    size?: number;
    etag?: string;
  };
  return { size: data.size ?? 0, etag: data.etag ?? null };
}

async function uploadObject(
  url: string,
  bucket: string,
  key: string,
  buffer: Buffer,
  contentType: string,
  upsert: boolean
): Promise<void> {
  const response = await fetch(`${url}/storage/v1/object/${bucket}/${key}`, {
    method: "POST",
    headers: {
      ...serviceHeaders(),
      "Content-Type": contentType,
      "x-upsert": upsert ? "true" : "false",
    },
    body: buffer,
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw Error(`上传失败（HTTP ${response.status}）：${text.slice(0, 200)}`);
  }
}

function normalizeEtag(etag: string | null) {
  return String(etag ?? "").replace(/^"|"$/g, "").toLowerCase();
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const url = baseUrl();

  const buckets = await listBuckets(url);
  if (!buckets.includes(options.bucket)) {
    console.error(
      `Bucket「${options.bucket}」不存在。请先在 Supabase 控制台创建私有 bucket（取消 public 勾选），再运行本脚本。`
    );
    process.exitCode = 1;
    return;
  }

  let entries: string[];
  try {
    entries = (await readdir(ROOT)).filter(name => FILE_PATTERN.test(name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      console.error(`未找到目录 ${ROOT}，请先放入课程文件（如 01.vtt、01.md）。`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  entries.sort();

  let uploaded = 0;
  let skipped = 0;
  let unchanged = 0;
  let dry = 0;

  for (const name of entries) {
    const lessonId = name.slice(0, -4);
    if (options.lessons.length && !options.lessons.includes(lessonId)) continue;
    const kind = name.endsWith(".vtt") ? "vtt" : "md";
    const key = `lessons/${name}`;
    const buffer = await readFile(path.join(ROOT, name));
    const localMd5 = md5(buffer);
    const remote = await remoteInfo(url, options.bucket, key);

    if (remote && normalizeEtag(remote.etag) === localMd5) {
      console.log(`跳过（内容一致）  ${key}`);
      unchanged++;
      continue;
    }

    if (remote && !options.force) {
      console.log(
        `跳过（远端已存在且与本地不同，加 --force 才覆盖）  ${key}`
      );
      skipped++;
      continue;
    }

    if (options.dryRun) {
      console.log(`[dry-run] 将上传  ${key}  (${buffer.length} 字节)`);
      dry++;
      continue;
    }

    const contentType =
      kind === "vtt" ? "text/vtt" : "text/markdown; charset=utf-8";
    await uploadObject(
      url,
      options.bucket,
      key,
      buffer,
      contentType,
      Boolean(remote) // only upsert when an older object exists
    );
    const verify = await remoteInfo(url, options.bucket, key);
    if (!verify || normalizeEtag(verify.etag) !== localMd5) {
      console.error(`完整性校验未通过  ${key}`);
      process.exitCode = 1;
    } else {
      console.log(`已上传  ${key}`);
      uploaded++;
    }
  }

  console.log(
    `完成：上传 ${uploaded}，跳过(需 --force) ${skipped}，内容一致 ${unchanged}` +
      (options.dryRun ? `，dry-run 将上传 ${dry}` : "")
  );
}

main().catch(error => {
  console.error(String(error instanceof Error ? error.message : error));
  process.exitCode = 1;
});
