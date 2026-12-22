import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import LessonResources from "@/components/courses/LessonResources";
import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import superjson from "superjson";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  ListVideo,
  LockKeyhole,
  PlayCircle,
  RotateCcw,
} from "lucide-react";
import type { AppRouter } from "../../../server/routers";
import PageShell from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import CoursePlayer, {
  type PlaybackGrant,
} from "@/components/courses/CoursePlayer";
import {
  COURSE_PROGRESS_KEY,
  type CourseProgress,
  parseProgress,
  progressPercent,
} from "@/lib/course-progress";

type Catalog = inferRouterOutputs<AppRouter>["courses"]["catalog"];
type CourseClient = ReturnType<typeof createTRPCProxyClient<AppRouter>>;
import {
  type MemberIdentity,
  memberClient,
} from "@/components/courses/MemberLogin";
import { Link, Redirect } from "wouter";
const GOLD = "rgb(185 151 77)";
function duration(seconds: number) {
  if (!seconds) return "时长待补充";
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
  const cache = useQueryClient();
  const [mode, setMode] = useState<"loading" | "preview" | "redirect">("loading");
  const [member, setMember] = useState<MemberIdentity>();
  const memberRef = useRef<MemberIdentity | undefined>(undefined);
  const [syncError, setSyncError] = useState("");
  const [key, setKey] = useState("");
  const [catalog, setCatalog] = useState<Catalog>();
  const [client, setClient] = useState<CourseClient>();
  const [selected, setSelected] = useState("01");
  const [accessMessage, setAccessMessage] = useState<"live" | "series" | "">("");
  const [courseView, setCourseView] = useState<"library" | "live" | "series">("library");
  const [liveScreen, setLiveScreen] = useState<"browse" | "player">("browse");
  const [liveBrowse, setLiveBrowse] = useState<"time" | "topics">("time");
  const [liveTopic, setLiveTopic] = useState<string>();
  const [grant, setGrant] = useState<PlaybackGrant>();
  const [subtitles, setSubtitles] = useState("");
  const [materialsError, setMaterialsError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [progress, setProgress] = useState<CourseProgress>(loadProgress);
  const currentProgress = useRef(progress);
  const [playerDurations, setPlayerDurations] = useState<Record<string, number>>({});
  const onDuration = useCallback((id: string, seconds: number) => setPlayerDurations(prev => prev[id] === seconds ? prev : { ...prev, [id]: seconds }), []);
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
  // The server returns replay order without exposing private dates.
  const sortedLiveLessons = catalog?.liveLessons;
  const topicCounts = new Map<string, number>();
  for (const item of sortedLiveLessons ?? []) {
    const topic = item.topic || "投资洞察";
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }
  const displayTopic = (topic: string | null) => {
    const name = topic || "投资洞察";
    return ["投资与复利", "市场与产业"].includes(name) && (topicCounts.get(name) ?? 0) < 2 ? "投资洞察" : name;
  };
  const topicLessons = liveTopic ? sortedLiveLessons?.filter(item => displayTopic(item.topic) === liveTopic).reverse() : undefined;
  // Keep the guest MEME and grid sessions at the end of investment insights.
  if (liveTopic === "投资洞察" && topicLessons) {
    const tailIds = ["125", "124"];
    const tail = tailIds.flatMap(id => topicLessons.filter(item => item.id === id));
    topicLessons.splice(0, topicLessons.length, ...topicLessons.filter(item => !tailIds.includes(item.id)), ...tail);
    const adjacentIds = ["123", "126"];
    const adjacent = adjacentIds.flatMap(id => topicLessons.filter(item => item.id === id));
    const rest = topicLessons.filter(item => !adjacentIds.includes(item.id));
    const anchor = rest.findIndex(item => item.id === "106");
    if (anchor >= 0) rest.splice(anchor + 1, 0, ...adjacent);
    else rest.push(...adjacent);
    topicLessons.splice(0, topicLessons.length, ...rest);
  }
  // The VCP lesson is the fourth installment of this topic, independently of broadcast date.
  if (liveTopic === "以交易为生" && topicLessons) {
    const vcpIndex = topicLessons.findIndex(item => item.id === "112");
    if (vcpIndex >= 0) topicLessons.splice(3, 0, topicLessons.splice(vcpIndex, 1)[0]);
  }
  const currentLessons = courseView === "live" ? (topicLessons ?? sortedLiveLessons) : catalog?.lessons;
  const lesson = currentLessons?.find(item => item.id === selected);
  const lessonDuration = lesson ? (playerDurations[lesson.id] || lesson.duration) : 0;
  const available = currentLessons?.filter(item => item.available) ?? [];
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
  const index = currentLessons?.findIndex(item => item.id === selected) ?? 0;

  useEffect(() => {
    if (!client || !lesson?.available || (courseView === "live" && liveScreen === "browse")) {
      setGrant(undefined);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    setMaterialsError("");
    setGrant(undefined);
    setSubtitles("");
    async function load() {
      const results = await Promise.allSettled([
        client!.courses.playback.mutate({ lessonId: selected }),
        client!.courses.material.mutate({ lessonId: selected, kind: "vtt" }),
      ]);
      if (cancelled) return;
      const [playback, vtt] = results;
      if (playback.status === "fulfilled") setGrant(playback.value);
      else
        setError(
          playback.reason instanceof Error
            ? playback.reason.message
            : "视频加载失败"
        );
      if (vtt.status === "fulfilled") setSubtitles(vtt.value.content);
      if (vtt.status === "rejected")
        setMaterialsError("字幕暂时无法载入，请重新载入后再试。");
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, selected, lesson?.available, reload, courseView, liveScreen]);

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
        if (status.member) await enterMember(status.member);
        else setMode(status.mode === "preview" ? "preview" : "redirect");
      })
      .catch(e => {
        if (!active) return;
        if (e?.data?.code === "UNAUTHORIZED") setMode("redirect");
        else setError("暂时无法加载课程，请稍后重试。");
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
          if (status.member) {
            memberRef.current = status.member;
            setMember(status.member);
          } else {
            memberRef.current = undefined;
            setMember(undefined);
            setGrant(undefined);
            setClient(undefined);
            setCatalog(undefined);
            setSubtitles("");
            setMode("redirect");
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
        cache.clear();
        setMode("redirect");
      } catch (e) {
        setError(e instanceof Error ? e.message : "退出失败，请重试");
        return;
      }
    }
    memberRef.current = undefined;
    setMember(undefined);
    setCourseView("library");
    currentProgress.current = {};
    setProgress({});
    loginAttempt.current++;
    setGrant(undefined);
    setClient(undefined);
    setCatalog(undefined);
    setSubtitles("");
    setKey("");
    setError("");
  }
  if (mode === "redirect") return <Redirect to="/" replace />;
  return (
    <PageShell
      wide
      title="课程中心"
      subtitle="从知道到做到，建立自己的投资交易系统。"
    >
      {!catalog && mode === "loading" ? (
        error ? (
          <div role="alert" className="flex items-center gap-4 py-8 text-sm">
            {error}
            <Button variant="outline" onClick={() => window.location.reload()}>重新加载</Button>
          </div>
        ) : (
          <div role="status" className="border-t motion-safe:animate-pulse">
            <span className="sr-only">正在加载课程和学习进度…</span>
            {[0, 1].map(index => (
              <div key={index} aria-hidden="true" className="grid grid-cols-[100px_minmax(0,1fr)] sm:grid-cols-[185px_minmax(0,1fr)] gap-5 sm:gap-9 items-center py-7 sm:py-9 border-b">
                <div className="h-36 sm:h-56 bg-muted" />
                <div className="space-y-4">
                  <div className="h-3 w-16 rounded bg-muted" />
                  <div className="h-6 w-4/5 max-w-sm rounded bg-muted" />
                  <div className="h-4 w-2/3 max-w-xs rounded bg-muted" />
                  <div className="h-4 w-24 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        )
      ) : !catalog ? (
        <section className="glass-card mx-auto max-w-md p-6 sm:p-9">
          <form
            onSubmit={login}
            className="space-y-4"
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
        </section>
      ) : (
        <>
          {member?.role === "admin" && <div className="flex justify-end mb-5"><Link href="/courses/admin" className="inline-flex min-h-11 items-center rounded-md border px-4 text-sm hover:bg-muted">管理后台 →</Link></div>}
          {courseView === "library" ? (
            <div className="space-y-0 border-t">
              {[
                { id: "live" as const, label: "直播课程", title: "「温格私享VIP」内部专题课", subtitle: "专题课程、市场观察、直播答疑", meta: "每月两期 · 往期回放", cover: "内部\n私享会", color: "#33445a", english: "LIVE / COMMUNITY", button: "查看课程" },
                { id: "series" as const, label: "交易体系课", title: catalog.title, subtitle: `——${catalog.subtitle}`, meta: (catalog.lessons.length === 9 && catalog.lessons.at(-1)?.id === "09" ? "8 讲体系课程 + 1 讲总结答疑" : catalog.lessons.length + " 节课程") + " · 按自己的节奏学习", cover: "交易\n决策课", color: "#315d47", english: "TRADING / SERIES", button: "进入体系课" },
              ].map(book => (
                <section key={book.id} className="grid grid-cols-[100px_minmax(0,1fr)] sm:grid-cols-[185px_minmax(0,1fr)] gap-5 sm:gap-9 items-center py-7 sm:py-9 border-b">
                  <div className="h-36 sm:h-56 p-3 sm:p-5 flex flex-col justify-between text-white shadow-md" style={{ background: book.color }} aria-hidden="true">
                    <span className="text-[10px] tracking-widest opacity-80">{book.english}</span>
                    <span className="whitespace-pre-line font-serif text-xl sm:text-2xl leading-relaxed">{book.cover}</span>
                    <span className="text-xs opacity-80">{book.id === "live" ? "3年视频课程精选" : catalog.lessons.length === 9 && catalog.lessons.at(-1)?.id === "09" ? "8 讲体系课 + 总结答疑" : catalog.lessons.length + " 节体系课"}</span>
                  </div>
                  <div>
                    <div className="text-xs tracking-widest" style={{ color: GOLD }}>{book.label}</div>
                    <h2 className="mt-3 text-xl sm:text-2xl font-serif leading-relaxed">{book.title}</h2>
                    <p className="mt-2 text-sm text-muted-foreground">{book.subtitle}</p>
                    <p className="mt-4 text-xs text-muted-foreground">{book.meta}</p>
                    <button disabled={book.id === "series" && !catalog.lessons.length} onClick={() => { if (member && !(book.id === "live" ? member.accessLive : member.accessSeries)) { setAccessMessage(book.id); return; } setAccessMessage(""); setSelected(book.id === "live" ? "101" : catalog.lessons[0].id); setCourseView(book.id); setLiveScreen("browse"); setLiveBrowse("time"); setLiveTopic(undefined); }} className="mt-4 min-h-11 text-sm underline underline-offset-4">{book.id === "series" && !catalog.lessons.length ? "暂无课程" : book.button + " ›"}</button>
                    {accessMessage === book.id && <p role="alert" className="mt-2 text-sm text-muted-foreground">您暂无此课程权限，请联系管理员或社群助理。</p>}
                  </div>
                </section>
              ))}
              {accessMessage && <p role="alert" className="mt-5 text-sm text-muted-foreground">{accessMessage}</p>}
              <button onClick={logout} className="mt-6 text-sm underline underline-offset-4">{member ? "退出登录" : "退出预览"}</button>
            </div>
          ) : courseView === "live" && liveScreen === "browse" ? (
            <section>
              <button onClick={() => setCourseView("library")} className="mb-5 min-h-11 text-sm flex items-center gap-2"><ArrowLeft size={15} /> 返回课程中心</button>
              <h2 className="text-2xl font-serif">内部私享会</h2>
              <p className="mt-2 text-sm text-muted-foreground">专题课程、市场观察、直播答疑</p>
              <div className="mt-7 grid grid-cols-2 gap-3 sm:flex" role="tablist" aria-label="课程浏览方式">
                {([ ["time", "按时间浏览", Clock3], ["topics", "按专题浏览", ListVideo] ] as const).map(([value, label, Icon]) => <button key={value} type="button" role="tab" aria-selected={liveBrowse === value} onClick={() => { setLiveBrowse(value); setLiveTopic(undefined); }} className={`min-h-12 sm:min-w-40 rounded-lg border px-4 py-3 text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${liveBrowse === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}><Icon size={16} aria-hidden="true" />{label}</button>)}
              </div>
              {liveBrowse === "topics" && !liveTopic ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mt-6">
                  {Array.from(new Set(catalog.liveLessons.map(item => displayTopic(item.topic)))).map((topic, i) => <button key={topic} onClick={() => setLiveTopic(topic)} className="glass-card text-left p-6 hover:bg-muted/40 transition-colors"><span className="text-xs text-muted-foreground tracking-widest">{String(i + 1).padStart(2, "0")} / 专题</span><span className="block mt-4 text-xl font-serif">{topic}</span><span className="block mt-3 text-xs text-muted-foreground">{catalog.liveLessons.filter(item => displayTopic(item.topic) === topic).length} 节课程　→</span></button>)}
                </div>
              ) : (
                <div className="mt-6">
                  {liveTopic ? <button onClick={() => setLiveTopic(undefined)} className="text-sm mb-3 flex items-center gap-2"><ArrowLeft size={14} /> 全部专题 / {liveTopic}</button> : <p className="text-xs tracking-widest text-muted-foreground mb-2">已收录 {catalog.liveLessons.filter(item => item.available).length} 期 · 持续更新</p>}
                  {(topicLessons ?? sortedLiveLessons!).map((item, topicIndex) => <button key={item.id} onClick={() => { setSelected(item.id); setLiveScreen("player"); }} className="w-full text-left flex gap-4 items-center py-5 border-b hover:bg-muted/30"><span className="w-20 shrink-0 text-xs text-muted-foreground">{liveTopic ? `第 ${topicIndex + 1} 期` : <PlayCircle size={18} strokeWidth={1.5} aria-hidden="true" />}</span><span className="flex-1 min-w-0"><span className="block text-sm sm:text-base leading-7">{item.title}{liveBrowse === "time" && topicIndex === 0 && <span className="ml-2 inline-block rounded border border-amber-600/40 px-1.5 py-0.5 align-middle text-[10px] font-semibold leading-none tracking-wider text-amber-700 dark:text-amber-300">NEW</span>}</span><span className="block mt-1 text-xs text-muted-foreground">{displayTopic(item.topic)} · {duration(playerDurations[item.id] || item.duration)}</span></span><span className="text-xs text-muted-foreground">播放 →</span></button>)}
                  {liveBrowse === "time" && Array.from({ length: 3 }, (_, index) => (
                    <div key={index} className="flex gap-4 items-center py-5 border-b text-muted-foreground">
                      <span className="w-20 shrink-0 text-xs">待更新</span>
                      <span className="text-sm sm:text-base">持续上传中，敬请等待</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
          <>
          <button onClick={() => courseView === "live" ? setLiveScreen("browse") : setCourseView("library")} className="mb-5 min-h-11 text-sm flex items-center gap-2"><ArrowLeft size={15} /> {courseView === "live" ? "返回专题列表" : "返回课程中心"}</button>
          <section className="glass-card p-5 sm:p-6 mb-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-light">{courseView === "live" ? "内部私享会" : catalog.title}</h2>
              {courseView === "series" && <p className="mt-2 text-sm text-muted-foreground">——{catalog.subtitle}</p>}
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
                  <span style={{ color: GOLD }}>{courseView === "live" ? "专题回放" : `第 ${index + 1} 节`}</span>
                  <span>／</span>
                  <span>
                    {lesson?.available ? duration(lessonDuration) : "待更新"}
                  </span>
                  {lesson?.resolution && <span>· {lesson.resolution}</span>}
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
                    subtitles={subtitles}
                    initialPosition={progress[selected]?.position ?? 0}
                    onProgress={saveProgress}
                    onDuration={onDuration}
                    trackWatch={Boolean(member && member.role !== "admin")}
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
                      ? `本节进度 ${progressPercent(progress[selected], lessonDuration)}% · ${member ? "云端同步" : "本机自动保存"}`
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
                    onClick={() => setSelected(currentLessons![index - 1].id)}
                  >
                    <ArrowLeft size={14} />
                    上一节
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={index >= currentLessons!.length - 1}
                    onClick={() => setSelected(currentLessons![index + 1].id)}
                  >
                    下一节
                    <ArrowRight size={14} />
                  </Button>
                </div>
              </div>
              {member && lesson?.available && <LessonResources key={selected} lessonId={selected} admin={member.role === "admin"} />}
              <section className="glass-card p-4 sm:p-6">
                <h3 className="text-sm font-medium">课程说明</h3>
                <div className="pt-4 space-y-3 text-sm text-muted-foreground leading-7">
                  <p>
                    {lesson?.available
                      ? "观看视频时可使用播放器内的倍速、音量、进度条与全屏控制。学习记录会自动保存。"
                      : "本节视频和配套内容将在准备完成后更新。"}
                  </p>
                  <p className="text-xs">
                    {member
                      ? "会员学习记录已启用跨设备同步。"
                      : "当前为管理员预览。跨设备学习记录将在会员登录接入后开放。"}
                  </p>
                </div>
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
                  {currentLessons!.length} 节
                </span>
              </div>
              <ol className="mt-3 space-y-2">
                {currentLessons!.map((item, position) => (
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
                          {courseView === "live" ? (liveTopic ? `第 ${currentLessons!.findIndex(entry => entry.id === item.id) + 1} 期` : "回放") : String(position + 1).padStart(2,"0")}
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
                                {duration(playerDurations[item.id] || item.duration)} ·{" "}
                                {progressPercent(
                                  progress[item.id],
                                  playerDurations[item.id] || item.duration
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
        </>
      )}
    </PageShell>
  );
}
