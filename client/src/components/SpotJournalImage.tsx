import { useEffect, useState } from "react";
import { memberClient } from "@/components/courses/MemberLogin";

export default function SpotJournalImage({ id, title }: { id: string; title: string }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    memberClient.spotJournal.imageUrl.mutate({ id }).then(result => {
      if (active) setUrl(result.url);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, attempt]);
  if (failed) return <button type="button" onClick={() => setAttempt(value => value + 1)} className="py-5 text-sm underline">图片加载失败，点击重试</button>;
  if (!url) return <p className="py-5 text-sm text-muted-foreground" role="status">正在加载图片…</p>;
  return <img src={url} alt={title} loading="lazy" onError={() => { setUrl(""); setFailed(true); }} className="h-auto max-h-[640px] w-full rounded-md object-contain" />;
}
