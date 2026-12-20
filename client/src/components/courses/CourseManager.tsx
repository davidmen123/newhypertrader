import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { memberClient } from "./MemberLogin";

const api = memberClient.courses.manage;
type Catalog = Awaited<ReturnType<typeof api.list.query>>;
type Row = Catalog["items"][number];
const blank: Row = {
  id: "",
  title: "",
  fileID: "",
  topic: "",
  broadcastDate: "",
  kind: "live",
  duration: 0,
  fps: 0,
  resolution: "",
  published: true,
};
const time = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(x => String(x).padStart(2, "0"))
    .join(":");
export default function CourseManager() {
  const [data, setData] = useState<Catalog>();
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState(blank);
  const [verified, setVerified] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  async function load() {
    setMessage("");
    try {
      setData(await api.list.query());
    } catch {
      setMessage("课程目录读取失败，请重试");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  function edit(row: Row) {
    setDraft(row);
    setError("");
    setVerified(row.fileID);
    setMessage("");
    dialog.current?.showModal();
  }
  async function lookup() {
    setBusy(true);
    setError("");
    try {
      const info = await api.lookup.mutate(draft.fileID);
      setDraft({
        ...draft,
        title: draft.title || info.title.slice(0, 200),
        duration: info.duration,
      });
      setVerified(draft.fileID);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取失败");
    } finally {
      setBusy(false);
    }
  }
  async function save(row: Row) {
    if (!data) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const updated = await api.save.mutate({
        revision: data.revision,
        id: row.id || undefined,
        kind: row.kind,
        title: row.title.trim(),
        fileID: row.fileID,
        topic: row.kind === "live" ? row.topic.trim() : "",
        broadcastDate: row.kind === "live" ? row.broadcastDate : "",
        published: row.published,
      });
      setData(updated);
      dialog.current?.close();
      setMessage(row.title + (row.published ? " · 已保存并上架" : " · 已下架"));
      if (!row.id) setSearch("");
    } catch (e) {
      (dialog.current?.open ? setError : setMessage)(
        e instanceof Error ? e.message : "保存失败"
      );
    } finally {
      setBusy(false);
    }
  }
  const rows = data?.items ?? [];
  const topics = Array.from(
    new Set(rows.filter(x => x.kind === "live").map(x => x.topic))
  );
  const visible = rows
    .filter(x =>
      [
        x.title,
        x.fileID,
        x.topic,
        x.kind === "series" ? "交易决策课" : "内部私享会",
        x.published ? "已上架" : "已下架",
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
    .sort((a, b) =>
      a.kind === b.kind
        ? b.broadcastDate.localeCompare(a.broadcastDate)
        : a.kind === "live"
          ? -1
          : 1
    );
  return (
    <section className="glass-card p-5 mb-6 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">课程管理</h2>
        <Button disabled={!data || busy} onClick={() => edit(blank)}>
          ＋ 新增课程
        </Button>
      </div>
      {message && (
        <p className="my-3 break-all" role="status">
          {message}
        </p>
      )}
      {!data ? (
        message ? (
          <Button onClick={load}>重新加载</Button>
        ) : (
          <p>正在读取课程…</p>
        )
      ) : (
        <details>
          <summary className="cursor-pointer py-2 text-muted-foreground">
            全部课程与直播日期 · 已上架 {rows.filter(x => x.published).length}{" "}
            节 · 已下架 {rows.filter(x => !x.published).length} 节
          </summary>
          <Input
            className="my-3"
            placeholder="搜索课程、专题、上架状态或 File ID"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <div className="max-h-[55vh] overflow-auto">
            {visible.map(row => (
              <div
                key={row.id}
                className="border-t py-3 flex flex-wrap items-center gap-3"
              >
                <div className="min-w-48 flex-1">
                  <p className="break-all">
                    {!row.published && (
                      <span className="mr-2 text-amber-600">已下架</span>
                    )}
                    {row.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {row.kind === "live"
                      ? row.topic + " · " + (row.broadcastDate || "日期未填")
                      : "交易决策课"}{" "}
                    · {time(row.duration)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => edit(row)}
                >
                  编辑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        row.published
                          ? "下架《" +
                              row.title +
                              "》？保留原视频、资料和学习记录。"
                          : "重新上架《" + row.title + "》？"
                      )
                    )
                      void save({ ...row, published: !row.published });
                  }}
                >
                  {row.published ? "下架" : "重新上架"}
                </Button>
              </div>
            ))}
            {!visible.length && <p>没有匹配的课程</p>}
          </div>
        </details>
      )}
      <dialog
        ref={dialog}
        aria-label="课程编辑"
        onCancel={e => {
          if (busy) e.preventDefault();
        }}
        className="m-auto rounded-xl w-[min(92vw,520px)] max-h-[90dvh] overflow-auto bg-background text-foreground border p-6 backdrop:bg-black/40"
      >
        <h3 className="font-serif text-xl mb-5">
          {draft.id ? "编辑课程" : "新增课程"}
        </h3>
        <form
          onSubmit={e => {
            e.preventDefault();
            if (!busy) void save(draft);
          }}
        >
          <fieldset className="space-y-4 min-w-0" disabled={busy}>
            <label className="block">
              课程类型
              <select
                disabled={!!draft.id}
                className="block bg-background border rounded-md w-full p-2 mt-1"
                value={draft.kind}
                onChange={e =>
                  setDraft({ ...draft, kind: e.target.value as Row["kind"] })
                }
              >
                <option value="live">内部私享会</option>
                <option value="series">交易决策课</option>
              </select>
            </label>
            <div>
              <label htmlFor="vod-id">腾讯云 File ID</label>
              <div className="flex gap-2 mt-1">
                <Input
                  id="vod-id"
                  inputMode="numeric"
                  required
                  pattern="[0-9]{6,32}"
                  value={draft.fileID}
                  onChange={e => {
                    setVerified("");
                    setDraft({
                      ...draft,
                      fileID: e.target.value.trim(),
                      duration: 0,
                    });
                  }}
                />
                <Button
                  type="button"
                  disabled={!/^\d{6,32}$/.test(draft.fileID)}
                  variant="outline"
                  onClick={lookup}
                >
                  读取视频
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {verified
                  ? "视频时长 " + time(draft.duration)
                  : "填写 ID 后点击读取视频，自动填入时长和空白标题。"}
              </p>
            </div>
            <label className="block">
              课程名称
              <Input
                required
                maxLength={200}
                className="mt-1"
                value={draft.title}
                onChange={e => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            {draft.kind === "live" ? (
              <>
                <label className="block">
                  所属专题
                  <Input
                    className="mt-1"
                    list="course-topics"
                    required
                    maxLength={60}
                    placeholder="选择已有专题，或输入新专题名称"
                    value={draft.topic}
                    onChange={e =>
                      setDraft({ ...draft, topic: e.target.value })
                    }
                  />
                </label>
                <datalist id="course-topics">
                  {topics.map(topic => (
                    <option key={topic} value={topic} />
                  ))}
                </datalist>
                <label className="block">
                  直播日期
                  <Input
                    className="mt-1"
                    type="date"
                    required={!draft.id}
                    value={draft.broadcastDate}
                    onChange={e =>
                      setDraft({ ...draft, broadcastDate: e.target.value })
                    }
                  />
                </label>
              </>
            ) : (
              !draft.id && <p>新课将追加到交易决策课目录末尾。</p>
            )}
            {error && (
              <p role="alert" className="text-red-500">
                {error}
              </p>
            )}
            <div className="flex gap-2 justify-end pt-3 border-t">
              <Button
                type="button"
                variant="ghost"
                onClick={() => dialog.current?.close()}
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={
                  !verified ||
                  !draft.title.trim() ||
                  (draft.kind === "live" && !draft.topic.trim())
                }
              >
                {busy ? "处理中…" : draft.id ? "保存修改" : "确认上架"}
              </Button>
            </div>
          </fieldset>
        </form>
      </dialog>
    </section>
  );
}
