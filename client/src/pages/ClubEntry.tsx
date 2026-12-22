import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Moon, Sun } from "lucide-react";
import { Link } from "wouter";
import MemberLogin, { memberClient } from "@/components/courses/MemberLogin";
import { useTheme } from "@/contexts/ThemeContext";

export default function ClubEntry({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"loading"|"guest"|"member"|"error">("loading");
  const { theme, toggleTheme } = useTheme();
  const cache = useQueryClient();
  useEffect(() => {
    let active = true;
    let checking = false;
    async function check() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const status = await memberClient.courses.members.status.query();
        if (!active) return;
        if (status.mode !== "email") setState("error");
        else if (status.member) setState("member");
        else {
          setState("guest");
          cache.clear();
        }
      } catch {
        if (active) setState("error");
      } finally {
        checking = false;
      }
    }
    if (state === "loading") void check();
    const timer = state === "member" ? window.setInterval(check, 60000) : undefined;
    if (state === "member" || state === "loading") {
      document.addEventListener("visibilitychange", check);
      window.addEventListener("pageshow", check);
    }
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [state, cache]);
  if (state === "member") return <>{children}</>;
  const dark = theme === "dark";
  return <main className={`min-h-dvh flex flex-col px-6 sm:px-12 lg:px-[7%] ${dark ? "bg-[#101b18] text-[#f5f1e8]" : "bg-[#f5f3eb] text-[#18392f]"}`}>
    <header className="flex items-center justify-between border-b border-current/15 py-5">
      <span className="text-2xl" style={{fontFamily:"Georgia,serif"}}>PnLNote</span>
      <button className="rounded-full border border-current/20 p-2.5" aria-label="切换明暗主题" onClick={toggleTheme}>
        {dark ? <Sun size={16}/> : <Moon size={16}/>}
      </button>
    </header>
    <div className="my-auto mx-auto w-full max-w-5xl grid gap-9 py-10 md:py-20 md:grid-cols-[1.2fr_1fr] md:items-center lg:gap-24">
      <section>
        <p className={`text-xs tracking-[0.22em] ${dark?"text-amber-200":"text-[#90632a]"}`}>PRIVATE INVESTMENT CLUB</p>
        <h1 className="mt-6 font-serif text-[clamp(3rem,7vw,5.75rem)] leading-tight tracking-wide">温格私享</h1>
        <p className="mt-3 font-serif text-2xl tracking-[0.18em]">以交易为生</p>
        <p className="mt-6 text-sm leading-7 opacity-80 sm:text-base">从知道到做到，建立自己的投资交易系统。</p>
        <p className="mt-2 text-xs tracking-[0.25em] opacity-70">风控 · 累积 · 复利</p>
        <Link href="/about" className="mt-7 inline-flex items-center gap-2 border-b border-current/40 pb-1 text-sm">了解社群 <ArrowUpRight size={15}/></Link>
      </section>
      <section className="rounded-2xl border bg-card text-card-foreground p-6 sm:p-10 shadow-[0_16px_60px_rgba(23,47,36,0.08)]">
        {state === "loading" ? <p role="status">正在检查会员身份…</p> :
         state === "error" ? <div role="alert">暂时无法验证会员身份。<button className="underline" onClick={()=>setState("loading")}>重新检查</button></div> :
         <MemberLogin dashboard onLogin={async () => {setState("member")}}/>}
      </section>
    </div>
  </main>;
}
