import { useCallback, useEffect, useRef, useState } from "react";
import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import superjson from "superjson";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  ListVideo,
  LockKeyhole,
  PlayCircle,
  RotateCcw,
  Subtitles,
} from "lucide-react";
import type { AppRouter } from "../../../server/routers";
import PageShell from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CoursePlayer, {
  type PlaybackGrant,
} from "@/components/courses/CoursePlayer";
import CourseMarkdown from "@/components/courses/CourseMarkdown";
import {
  COURSE_PROGRESS_KEY,
  type CourseProgress,
  parseProgress,
  progressPercent,
} from "@/lib/course-progress";

type Catalog = inferRouterOutputs<AppRouter>["courses"]["catalog"];
type CourseClient = ReturnType<typeof createTRPCProxyClient<AppRouter>>;
import MemberLogin, {
  type MemberIdentity,
  memberClient,
} from "@/components/courses/MemberLogin";
import MemberAdmin from "@/components/courses/MemberAdmin";
const GOLD = "rgb(185 151 77)";
function duration(seconds: number) {
  return `${Math.floor(seconds / 3600)
    .toString()
    .padStart(2, "0")}:${Math.floor((seconds % 3600) / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}
function loadProgress() {
  try {
    const progress = parseProgress(localStorage.getItem(COURSE_PROGRESS_KEY));
    const legacy = Number(localStorage.getItem("course-test:01"));
    if (!progress["01"] && Number.isFinite(legacy) && legacy > 0)
      progress["01"] = { position: legacy, completed: false };
    return progress;
  } catch {
    return {};
  }
}

export default function Courses() {
  const [mode, setMode] = useState<"loading" | "preview" | "email">("loading");
  const [member, setMember] = useState<MemberIdentity>();
  const memberRef = useRef<MemberIdentity | undefined>(undefined);
  const [syncError, setSyncError] = useState("");
  const [key, setKey] = useState("");
  const [catalog, setCatalog] = useState<Catalog>();
  const [client, setClient] = useState<CourseClient>();
  const [selected, setSelected] = useState("01");
  const [grant, setGrant] = useState<PlaybackGrant>();
  const [subtitles, setSubtitles] = useState("");
  const [transcript, setTranscript] = useState("");
  const [materialsError, setMaterialsError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [progress, setProgress] = useState<CourseProgress>(loadProgress);
  const currentProgress = useRef(progress);
  const loginAttempt = useRef(0);
  const saveProgress = useCallback(
    (lessonId: string, position: number, ended: boolean) => {
      if (memberRef.current?.id !== member?.id) return;
      const next = {
        ...currentProgress.current,
        [lessonId]: {
          position,
          completed:
            ended || Boolean(currentProgress.current[lessonId]?.completed),
        },
      };
      currentProgress.current = next;
      setProgress(next);
      if (memberRef.current) {
        void memberClient.courses.members.saveProgress
          .mutate({ lessonId, ...next[lessonId] })
          .then(() => setSyncError(""))
          .catch(() => setSyncError("学习记录同步失败，请检查网络。"));
      }
      try {
        localStorage.setItem(
          memberRef.current
            ? `${COURSE_PROGRESS_KEY}:${memberRef.current.id}`
            : COURSE_PROGRESS_KEY,
          JSON.stringify(next)
        );
      } catch {
        /* Playback still works without persistence. */
      }
    },
    [member?.id]
  );
  const lesson = catalog?.lessons.find(item => item.id === selected);
  const available = catalog?.lessons.filter(item => item.available) ?? [];
  const completed = available.filter(
    item => progress[item.id]?.completed
  ).length;
  const percentage = available.length
    ? Math.round(
        available.reduce(
          (sum, item) =>
            sum + progressPercent(progress[item.id], item.duration),
          0
        ) / available.length
      )
    : 0;
  const index = catalog?.lessons.findIndex(item => item.id === selected) ?? 0;

  useEffect(() => {
    if (!client || !lesson?.available) {
      setGrant(undefined);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    setMaterialsError("");
    setGrant(undefined);
    setSubtitles("");
    setTranscript("");
    async function load() {
      const results = await Promise.allSettled([
        client!.courses.playback.mutate({ lessonId: selected }),
        client!.courses.material.mutate({ lessonId: selected, kind: "vtt" }),
        client!.courses.material.mutate({ lessonId: selected, kind: "md" }),
      ]);
      if (cancelled) return;
      const [playback, vtt, md] = results;
      if (playback.status === "fulfilled") setGrant(playback.value);
      else
        setError(
          playback.reason instanceof Error
            ? playback.reason.message
            : "视频加载失败"
        );
      if (vtt.status === "fulfilled") setSubtitles(vtt.value.content);
      if (md.status === "fulfilled") setTranscript(md.value.content);
      if (vtt.status === "rejected" || md.status === "rejected")
        setMaterialsError("部分课件暂时无法载入，请重新载入后再试。");
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, selected, lesson?.available, reload]);

  async function enterMember(identity: MemberIdentity) {
    const attempt = ++loginAttempt.current;
    const [result, records] = await Promise.all([
      memberClient.courses.catalog.query(),
      memberClient.courses.members.progress.query(),
    ]);
    if (attempt !== loginAttempt.current) return;
    memberRef.current = identity;
    setMember(identity);
    currentProgress.current = records;
    setProgress(records);
    setCatalog(result);
    setClient(() => memberClient);
  }
  useEffect(() => {
    let active = true;
    void memberClient.courses.members.status
      .query()
      .then(async status => {
        if (!active) return;
        setMode(status.mode);
        if (status.member) await enterMember(status.member);
      })
      .catch(e => {
        if (active)
          setError(
            e instanceof Error ? e.message : "登录服务加载失败，请刷新重试"
          );
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!member) return;
    const timer = setInterval(() => {
      void memberClient.courses.members.status
        .query()
        .then(status => {
          if (!status.member) {
            memberRef.current = undefined;
            setMember(undefined);
            setGrant(undefined);
            setClient(undefined);
            setCatalog(undefined);
            setSubtitles("");
            setTranscript("");
            setError("登录已过期或授权已撤销，请重新登录。");
          }
        })
        .catch(() => {
          setGrant(undefined);
          setError("暂时无法验证会员权限，请重新载入。");
        });
    }, 60000);
    return () => clearInterval(timer);
  }, [member]);
  async function login(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const attempt = ++loginAttempt.current;
    const nextClient = createTRPCProxyClient<AppRouter>({
      links: [
        httpBatchLink({
          url: "/api/trpc",
          transformer: superjson,
          headers: { "x-admin-key": key },
        }),
      ],
    });
    try {
      const result = await nextClient.courses.catalog.query();
      if (attempt !== loginAttempt.current) return;
      setCatalog(result);
      setClient(() => nextClient);
      setKey("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "验证失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  function toggleCompleted() {
    const next = {
      ...currentProgress.current,
      [selected]: {
        position: currentProgress.current[selected]?.position ?? 0,
        completed: !currentProgress.current[selected]?.completed,
      },
    };
    currentProgress.current = next;
    setProgress(next);
    if (member)
      void memberClient.courses.members.saveProgress
        .mutate({ lessonId: selected, ...next[selected] })
        .catch(() => setSyncError("学习记录同步失败，请检查网络。"));
    try {
      localStorage.setItem(
        member ? `${COURSE_PROGRESS_KEY}:${member.id}` : COURSE_PROGRESS_KEY,
        JSON.stringify(next)
      );
    } catch {
      /* Optional persistence. */
    }
  }
  async function logout() {
    if (member) {
      try {
        await memberClient.courses.members.logout.mutate();
      } catch (e) {
        setError(e instanceof Error ? e.message : "退出失败，请重试");
        return;
      }
    }
    memberRef.current = undefined;
    setMember(undefined);
    currentProgress.current = {};
    setProgress({});
    loginAttempt.current++;
    setGrant(undefined);
    setClient(undefined);
    setCatalog(undefined);
    setSubtitles("");
    setTranscript("");
    setKey("");
    setError("");
  }
  return (
    <PageShell
      wide
      title="课程中心"
      subtitle="温格私享 VIP · 从认知到行动，建立自己的交易体系。"
    >
      {!catalog ? (
        <section className="glass-card p-6 sm:p-9 grid gap-8 md:grid-cols-2">
          <div>
            <div
              className="flex items-center gap-2 text-xs tracking-widest mb-5"
              style={{ color: GOLD }}
            >
              <BookOpen size={15} /> 会员学习空间
            </div>
            <h2 className="text-2xl font-light leading-relaxed mb-4">
              交易认知与实战
            </h2>
            <p className="text-sm text-muted-foreground leading-8">
              从第一节开始，按自己的节奏学习。视频课程、配套文字稿与学习记录，集中在这里。
            </p>
            <div className="mt-6 flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>10 节课程规划</span>
              <span>1080P 高清</span>
              <span>支持倍速与续播</span>
            </div>
          </div>
          <div className="border-t pt-6 md:border-t-0 md:border-l md:pl-8 md:pt-0">
            {mode === "loading" ? (
              <p role="status" className="text-sm">
                {error || "正在检查登录服务…"}
              </p>
            ) : mode === "email" ? (
              <MemberLogin onLogin={enterMember} />
            ) : (
              <form
                onSubmit={login}
                className="space-y-4 border-t pt-6 md:border-t-0 md:border-l md:pl-8 md:pt-0"
              >
                <div className="flex items-center gap-2 text-sm">
                  <LockKeyhole size={16} /> 管理员预览
                </div>
                <p className="text-xs text-muted-foreground leading-6">
                  课程正在准备中，暂未向学员开放。
                </p>
                <label htmlFor="course-admin-key" className="block text-sm">
                  管理口令
                </label>
                <Input
                  id="course-admin-key"
                  type="password"
                  autoComplete="off"
                  value={key}
                  onChange={e => setKey(e.target.value)}
                  required
                />
                <Button
                  disabled={busy || !key}
                  type="submit"
                  className="w-full"
                >
                  {busy ? "验证中…" : "进入课程中心"}
                </Button>
                {error && (
                  <p role="alert" className="text-sm text-red-500">
                    {error}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      ) : (
        <>
          {member?.role === "admin" && <MemberAdmin />}
          <section className="glass-card p-5 sm:p-6 mb-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div
                className="text-xs tracking-widest mb-2"
                style={{ color: GOLD }}
              >
                温格私享 VIP
              </div>
              <h2 className="text-xl font-light">{catalog.title}</h2>
              <p className="text-xs text-muted-foreground mt-2">
                已更新 {available.length} / {catalog.lessons.length} 节 ·
                持续更新
              </p>
            </div>
            <div className="sm:w-64 space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>当前学习进度</span>
                <span>{percentage}%</span>
              </div>
              <Progress value={percentage} aria-label="当前学习进度" />
              <div className="flex justify-between items-center text-xs text-muted-foreground">
                <span>
                  已完成 {completed} / {available.length} 节已更新课程
                </span>
                <button
                  onClick={logout}
                  className="underline underline-offset-4"
                >
                  {member ? "退出登录" : "退出预览"}
                </button>
              </div>
            </div>
          </section>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
            <section className="min-w-0 space-y-5" aria-label="课程内容">
              <div className="glass-card p-4 sm:p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span style={{ color: GOLD }}>第 {selected} 节</span>
                  <span>／</span>
                  <span>
                    {lesson?.available ? duration(lesson.duration) : "待更新"}
                  </span>
                  {lesson?.available && <span>· 1080P</span>}
                </div>
                <h2 className="text-lg sm:text-xl font-light leading-relaxed">
                  {lesson?.title}
                </h2>
                {loading ? (
                  <div
                    role="status"
                    className="aspect-video rounded-xl bg-muted flex items-center justify-center text-sm text-muted-foreground"
                  >
                    正在准备视频与课件…
                  </div>
                ) : grant && lesson?.available ? (
                  <CoursePlayer
                    key={`${grant.lesson.id}:${grant.psign}`}
                    grant={grant}
                    watermark={
                      member
                        ? `${member.maskedEmail} · ${member.memberNumber}`
                        : undefined
                    }
                    subtitles={subtitles}
                    initialPosition={progress[selected]?.position ?? 0}
                    onProgress={saveProgress}
                  />
                ) : (
                  <div className="aspect-video rounded-xl bg-muted flex flex-col items-center justify-center gap-3 text-muted-foreground">
                    <ListVideo size={28} strokeWidth={1} />
                    <p className="text-sm">
                      {lesson?.available
                        ? "视频暂时无法载入"
                        : "本节课程正在准备中"}
                    </p>
                    <p className="text-xs">
                      {lesson?.available
                        ? "请重新载入后再试"
                        : "更新后即可在这里继续学习"}
                    </p>
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-red-500">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    {lesson?.available
                      ? `本节进度 ${progressPercent(progress[selected], lesson.duration)}% · ${member ? "云端同步" : "本机自动保存"}`
                      : "课程更新后开放学习"}
                  </span>
                  <div className="flex gap-2">
                    {lesson?.available && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={loading}
                          onClick={() => setReload(n => n + 1)}
                        >
                          <RotateCcw size={13} />
                          重新载入
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={toggleCompleted}
                        >
                          <Check size={13} />
                          {progress[selected]?.completed
                            ? "标记未学完"
                            : "标记学完"}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex justify-between gap-3 border-t pt-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={index <= 0}
                    onClick={() => setSelected(catalog.lessons[index - 1].id)}
                  >
                    <ArrowLeft size={14} />
                    上一节
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={index >= catalog.lessons.length - 1}
                    onClick={() => setSelected(catalog.lessons[index + 1].id)}
                  >
                    下一节
                    <ArrowRight size={14} />
                  </Button>
                </div>
              </div>
              <section className="glass-card p-4 sm:p-6">
                <Tabs defaultValue="overview">
                  <TabsList className="max-w-full">
                    <TabsTrigger value="overview">课程说明</TabsTrigger>
                    <TabsTrigger value="transcript">
                      <FileText size={13} />
                      文字稿
                    </TabsTrigger>
                    <TabsTrigger value="subtitles">
                      <Subtitles size={13} />
                      字幕
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent
                    value="overview"
                    className="pt-4 space-y-3 text-sm text-muted-foreground leading-7"
                  >
                    <p>
                      {lesson?.available
                        ? "观看视频时可使用播放器内的倍速、音量、进度条与全屏控制。学习记录会自动保存。"
                        : "本节视频和配套内容将在准备完成后更新。"}
                    </p>
                    <p className="text-xs">
                      {subtitles
                        ? "中文字幕已加载，可在播放器中切换。"
                        : "中文字幕待补充。"}
                      {transcript ? "课程文字稿已就绪。" : "课程文字稿待补充。"}
                    </p>
                    <p className="text-xs">
                      {member
                        ? "会员学习记录已启用跨设备同步。"
                        : "当前为管理员预览。跨设备学习记录将在会员登录接入后开放。"}
                    </p>
                  </TabsContent>
                  <TabsContent value="transcript" className="pt-4">
                    {loading ? (
                      <p className="text-sm text-muted-foreground">正在载入…</p>
                    ) : transcript ? (
                      <CourseMarkdown content={transcript} />
                    ) : (
                      <div className="py-8 text-center text-muted-foreground">
                        <FileText
                          className="mx-auto mb-3"
                          size={24}
                          strokeWidth={1}
                        />
                        <p className="text-sm">文字稿待更新</p>
                        <p className="mt-2 text-xs">
                          课程更新后可在此阅读配套讲解。
                        </p>
                      </div>
                    )}
                  </TabsContent>
                  <TabsContent
                    value="subtitles"
                    className="pt-4 text-sm text-muted-foreground leading-7"
                  >
                    <p>
                      {subtitles
                        ? "中文字幕已载入。请在播放器字幕菜单中选择「中文字幕」。"
                        : "中文字幕待更新，视频仍可正常观看。"}
                    </p>
                  </TabsContent>
                </Tabs>
                {syncError && (
                  <p role="alert" className="text-xs text-red-500">
                    {syncError}
                  </p>
                )}
                {materialsError && (
                  <p role="alert" className="mt-3 text-xs text-red-500">
                    {materialsError}
                  </p>
                )}
              </section>
            </section>
            <aside
              className="glass-card p-4 sm:p-5 lg:sticky lg:top-5"
              aria-label="课程目录"
            >
              <div className="flex justify-between items-center pb-4 border-b">
                <h2 className="text-sm flex gap-2 items-center">
                  <ListVideo size={16} />
                  课程目录
                </h2>
                <span className="text-xs text-muted-foreground">
                  {catalog.lessons.length} 节
                </span>
              </div>
              <ol className="mt-3 space-y-2">
                {catalog.lessons.map(item => (
                  <li key={item.id}>
                    <button
                      aria-current={selected === item.id ? "step" : undefined}
                      onClick={() => setSelected(item.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${selected === item.id ? "bg-primary/5 border-primary/25" : "border-transparent hover:bg-muted/60"}`}
                    >
                      <div className="flex gap-3">
                        <span
                          className="text-xs font-mono pt-1"
                          style={{
                            color: selected === item.id ? GOLD : undefined,
                          }}
                        >
                          {item.id}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="text-sm leading-6 block">
                            {item.title}
                          </span>
                          <span className="text-xs mt-1.5 text-muted-foreground flex items-center gap-1.5">
                            {progress[item.id]?.completed ? (
                              <>
                                <CheckCircle2 size={12} />
                                已学完
                              </>
                            ) : item.available ? (
                              <>
                                <PlayCircle size={12} />
                                {duration(item.duration)} ·{" "}
                                {progressPercent(
                                  progress[item.id],
                                  item.duration
                                )}
                                %
                              </>
                            ) : (
                              <>
                                <Clock3 size={12} />
                                待更新
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </>
      )}
    </PageShell>
  );
}
