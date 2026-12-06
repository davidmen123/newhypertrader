import { useEffect, useRef, useState } from "react";
import { memberClient } from "./MemberLogin";
import { type TCPlayerInstance, loadTCPlayer } from "@/lib/tcplayer";
import type { AppRouter } from "../../../../server/routers";
import type { inferRouterOutputs } from "@trpc/server";
export type PlaybackGrant =
  inferRouterOutputs<AppRouter>["courses"]["playback"];

export default function CoursePlayer({
  grant,
  subtitles,
  initialPosition,
  onProgress,
  watermark,
  onDuration,
  trackWatch,
}: {
  watermark?: string;
  trackWatch?: boolean;
  onDuration: (lessonId: string, duration: number) => void;
  grant: PlaybackGrant;
  subtitles: string;
  initialPosition: number;
  // eslint-disable-next-line no-unused-vars -- Callback type declaration.
  onProgress: (lessonId: string, position: number, ended: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const initial = useRef(initialPosition);
  useEffect(() => {
    let cancelled = false;
    let player: TCPlayerInstance | undefined;
    let subtitleUrl: string | undefined;
    let lastSave = 0;
    let previousTick = 0;
    let pendingSeconds = 0;
    let watermarkTimer: ReturnType<typeof setInterval> | undefined;
    const container = host.current!;
    const flushWatch = () => {
      const seconds = Math.min(300, Math.floor(pendingSeconds));
      if (!trackWatch || seconds < 1) return;
      pendingSeconds -= seconds;
      void memberClient.courses.members.recordWatch.mutate({ lessonId: grant.lesson.id, seconds }).catch(() => {});
    };
    const save = (ended = false) => {
      if (!player) return;
      const position = player.currentTime();
      if (Number.isFinite(position))
        onProgress(
          grant.lesson.id,
          Math.min(player.duration() || grant.lesson.duration || 86400, Math.max(0, position)),
          ended
        );
    };
    loadTCPlayer()
      .then(factory => {
        if (cancelled) return;
        const video = document.createElement("video");
        video.id = `course-player-${grant.lesson.id}`;
        video.playsInline = true;
        video.style.width = "100%";
        video.style.height = "100%";
        container.appendChild(video);
        player = factory(video.id, {
          appID: grant.appID,
          fileID: grant.fileID,
          psign: grant.psign,
          licenseUrl: grant.licenseUrl,
          controls: true,
          autoplay: false,
          playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
        });
        player.on("ready", () => {
          if (watermark && video.parentElement) {
            const mark = document.createElement("div");
            mark.textContent = watermark;
            Object.assign(mark.style, {
              position: "absolute",
              zIndex: "5",
              pointerEvents: "none",
              color: "rgba(255,255,255,.55)",
              fontSize: "clamp(10px,1.2vw,14px)",
              textShadow: "0 1px 3px #000",
              maxWidth: "85%",
            });
            video.parentElement.appendChild(mark);
            const move = () => {
              mark.style.left = `${5 + Math.random() * 15}%`;
              mark.style.top = `${10 + Math.random() * 55}%`;
            };
            move();
            watermarkTimer = setInterval(move, 20000);
          }
          if (subtitles) {
            subtitleUrl = URL.createObjectURL(
              new Blob([subtitles], { type: "text/vtt" })
            );
            player?.addRemoteTextTrack(
              {
                src: subtitleUrl,
                kind: "subtitles",
                srclang: "zh-CN",
                label: "中文字幕",
                default: true,
              },
              true
            );
          }
        });
        player.on("loadedmetadata", () => {
          const actualDuration = player?.duration() || 0;
          if (Number.isFinite(actualDuration) && actualDuration > 0) onDuration(grant.lesson.id, actualDuration);
          if (
            initial.current > 0 &&
            initial.current < (actualDuration || grant.lesson.duration || Infinity) - 5
          )
            player?.currentTime(initial.current);
        });
        player.on("timeupdate", () => {
          const now = Date.now();
          if (trackWatch && previousTick && now - previousTick < 3000) pendingSeconds += (now - previousTick) / 1000;
          previousTick = now;
          if (trackWatch && pendingSeconds >= 300) flushWatch();
          if (Date.now() - lastSave >= 5000) {
            lastSave = Date.now();
            save();
          }
        });
        player.on("pause", () => { previousTick = 0; flushWatch(); save(); });
        player.on("seeked", () => save());
        player.on("ended", () => { previousTick = 0; flushWatch(); save(true); });
        player.on("error", () =>
          setError(
            "视频暂时无法播放，请重新载入；若仍失败，请检查腾讯云播放配置。"
          )
        );
      })
      .catch(error => {
        if (!cancelled) setError(error.message);
      });
    const pagehide = () => { previousTick = 0; flushWatch(); save(); };
    window.addEventListener("pagehide", pagehide);
    return () => {
      cancelled = true;
      previousTick = 0;
      flushWatch();
      save();
      window.removeEventListener("pagehide", pagehide);
      clearInterval(watermarkTimer);
      player?.dispose();
      container.replaceChildren();
      if (subtitleUrl) URL.revokeObjectURL(subtitleUrl);
    };
  }, [grant, subtitles, onProgress, onDuration, watermark, trackWatch]);
  return (
    <>
      <div
        ref={host}
        className="aspect-video w-full overflow-hidden rounded-xl bg-black"
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-500">
          {error}
        </p>
      )}
    </>
  );
}
