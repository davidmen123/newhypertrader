import { useEffect, useState, useRef } from "react";
import { Paperclip, ExternalLink, Download } from "lucide-react";
import { memberClient } from "./MemberLogin";
import { Button } from "@/components/ui/button";

const api = memberClient.courses.resources;
type List = Awaited<ReturnType<typeof api.list.query>>;
type Item = List["items"][number];
type Extension = Extract<Item["source"], { kind: "file" }>["ext"];
const formats: Extension[] = [
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "html",
  "htm",
  "xlsx",
  "xls",
  "txt",
  "md",
];
const field =
  "w-full min-w-0 bg-background rounded-md border px-3 py-2 text-sm";
export default function LessonResources({
  lessonId,
  admin,
}: {
  lessonId: string;
  admin: boolean;
}) {
  const [list, setList] = useState<List>();
  const [draft, setDraft] = useState<Item[]>([]);
  const [files, setFiles] = useState<Record<string, File>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    setError("");
    api.list
      .query({ lessonId })
      .then(data => {
        if (active) setList(data);
      })
      .catch(() => {
        if (active) setError("课程资料加载失败");
      });
    return () => {
      active = false;
    };
  }, [lessonId, reload]);
  function edit() {
    setError("");
    setFiles({});
    setDraft(list!.items);
    dialog.current?.showModal();
  }
  function addFile(file: File) {
    const ext = file.name.split(".").pop()?.toLowerCase() as Extension;
    if (!formats.includes(ext) || !file.size || file.size > 30 * 1024 * 1024) {
      setError("请选择支持的非空文件，最大 30 MB");
      return;
    }
    const id = crypto.randomUUID();
    setError("");
    setFiles(prev => ({ ...prev, [id]: file }));
    setDraft(prev => [
      ...prev,
      {
        id,
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 150),
        source: { kind: "file", ext },
      },
    ]);
  }
  async function save() {
    const items = draft.map(i => ({ ...i, title: i.title.trim() }));
    if (
      items.some(
        i => !i.title || (i.source.kind === "link" && !valid(i.source.url))
      )
    ) {
      setError("请填写资料名称和完整的 http 或 https 网址");
      return;
    }
    setBusy(true);
    setError("");
    try {
      for (const item of items) {
        const file = files[item.id];
        if (!file || item.source.kind !== "file") continue;
        const { url, id } = await api.upload.mutate({
          lessonId,
          ext: item.source.ext,
        });
        const body = new FormData();
        body.append("cacheControl", "0");
        body.append("", file, "document." + item.source.ext);
        const response = await fetch(url, {
          method: "PUT",
          body,
          signal: AbortSignal.timeout(180000),
        });
        if (!response.ok)
          throw Error("文件上传失败，请检查文件大小或网络后重试");
        item.id = id;
        setDraft([...items]);
      }
      setList(
        await api.save.mutate({ lessonId, revision: list!.revision, items })
      );
      dialog.current?.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  async function download(id: string) {
    setError("");
    setBusy(true);
    try {
      window.location.assign(await api.download.mutate({ lessonId, id }));
    } catch {
      setError("下载失败，请刷新后重试");
    } finally {
      setBusy(false);
    }
  }
  if (!list)
    return error ? (
      <button
        className="text-sm underline"
        onClick={() => setReload(n => n + 1)}
      >
        {error}，点击重试
      </button>
    ) : null;
  if (!admin && !list.items.length) return null;
  return (
    <section className="glass-card p-4 sm:p-6 text-sm">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-medium">
          <Paperclip size={16} />
          随课资料
        </h3>
        {admin && (
          <Button variant="outline" size="sm" disabled={busy} onClick={edit}>
            编辑资料
          </Button>
        )}
      </div>
      {!list.items.length && (
        <p className="text-muted-foreground mt-3">
          添加讲义、演示文稿或参考网站，保存后学员即可查看。
        </p>
      )}
      <ul className="divide-y">
        {list.items.map(({ id, title, source }) => (
          <li key={id} className="flex items-center gap-3 pt-4 pb-2">
            <span className="text-xs text-muted-foreground">
              {source.kind === "link" ? "网页" : source.ext.toUpperCase()}
            </span>
            <span className="flex-1 break-all">{title}</span>
            {source.kind === "link" ? (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex gap-1 items-center"
              >
                打开 <ExternalLink size={14} />
              </a>
            ) : (
              <button
                disabled={busy}
                onClick={() => download(id)}
                className="flex gap-1 items-center"
              >
                下载 <Download size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && !dialog.current?.open && <p role="alert">{error}</p>}
      {admin && (
        <dialog
          ref={dialog}
          onCancel={e => {
            if (busy) e.preventDefault();
            else setError("");
          }}
          className="m-auto w-[min(92vw,560px)] max-h-[85dvh] rounded-xl bg-background text-foreground border p-6 backdrop:bg-black/40"
          aria-label="编辑随课资料"
        >
          <h3 className="text-lg font-medium">编辑随课资料</h3>
          <p className="mt-2 mb-4 text-xs text-muted-foreground leading-5">
            支持 PDF、Word、PPT、Excel、HTML、TXT 和 Markdown，单个文件最大 30
            MB。移除资料会取消展示，保留存储中的原文件。
          </p>
          <fieldset disabled={busy} className="space-y-3 min-w-0">
            {draft.map(({ id, title, source }, idx) => (
              <div key={id} className="p-3 border rounded-lg space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span>
                    {idx + 1} ·{" "}
                    {source.kind === "link" ? "网页" : source.ext.toUpperCase()}
                  </span>
                  <button
                    onClick={() => setDraft(draft.filter(i => i.id !== id))}
                    className="text-red-500 p-1"
                  >
                    移除
                  </button>
                </div>
                <input
                  className={field}
                  aria-label="资料名称"
                  placeholder="资料名称"
                  maxLength={150}
                  value={title}
                  onChange={e =>
                    setDraft(
                      draft.map(i =>
                        i.id === id ? { ...i, title: e.target.value } : i
                      )
                    )
                  }
                />
                {source.kind === "link" && (
                  <input
                    className={field}
                    aria-label="网页地址"
                    placeholder="https://"
                    maxLength={2048}
                    value={source.url}
                    onChange={e =>
                      setDraft(
                        draft.map(i =>
                          i.id === id
                            ? {
                                ...i,
                                source: { kind: "link", url: e.target.value },
                              }
                            : i
                        )
                      )
                    }
                  />
                )}
              </div>
            ))}
            <div className="flex gap-3">
              <label className="cursor-pointer rounded-md border px-3 py-2 focus-within:ring-2">
                ＋ 选择文件
                <input
                  className="sr-only"
                  type="file"
                  accept={formats.map(f => "." + f).join(",")}
                  disabled={draft.length >= 50}
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) addFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <Button
                variant="outline"
                disabled={draft.length >= 50}
                onClick={() =>
                  setDraft([
                    ...draft,
                    {
                      id: crypto.randomUUID(),
                      title: "",
                      source: { kind: "link", url: "" },
                    },
                  ])
                }
              >
                ＋ 添加网址
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-red-500 break-all">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button
                variant="ghost"
                onClick={() => {
                  setError("");
                  dialog.current?.close();
                }}
              >
                取消
              </Button>
              <Button onClick={save}>
                {busy ? "正在保存…" : "保存并发布"}
              </Button>
            </div>
          </fieldset>
        </dialog>
      )}
    </section>
  );
}
function valid(url: string) {
  try {
    return /^https?:\/\//i.test(url.trim()) && Boolean(new URL(url).hostname);
  } catch {
    return false;
  }
}
