import { createContext, useEffect, useState, type ReactNode } from "react";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import MemberLogin, { memberClient } from "@/components/courses/MemberLogin";
import { useLang } from "@/contexts/LangContext";
import { useTheme } from "@/contexts/ThemeContext";

// Keep the owner marker outside the query cache so its GC timer cannot evict it.
const owners = new WeakMap<QueryClient, string>();

export const MaskedEmailContext = createContext("");

export default function ClubEntry({ children }: { children: ReactNode }) {
  const [maskedEmail, setMaskedEmail] = useState("");
  const [memberId, setMemberId] = useState("");
  const [state, setState] = useState<"loading"|"guest"|"member"|"error">("loading");
  const { theme } = useTheme();
  const { lang } = useLang();
  const zh = lang === "zh";
  const cache = useQueryClient();
  useEffect(() => {
    let active = true;
    let checking = false;
    let lastCheck = -Infinity;
    async function check() {
      if (checking || document.hidden || !active) return;
      if (performance.now() - lastCheck < 1500) return;
      lastCheck = performance.now();
      checking = true;
      try {
        const status = await memberClient.courses.members.status.query();
        if (!active) return;
        if (status.mode !== "email") setState("error");
        else if (status.member) {
          const previous = owners.get(cache);
          if (previous !== status.member.id) {
            cache.clear();
            owners.set(cache, status.member.id);
          }
          setMaskedEmail(status.member.maskedEmail);
          setMemberId(status.member.id);
          setState("member");
        } else {
          owners.delete(cache);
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
  if (state === "member") return <MaskedEmailContext.Provider key={memberId} value={maskedEmail}>{children}</MaskedEmailContext.Provider>;
  const dark = theme === "dark";
  const gold = dark ? "text-[#ceb27b]" : "text-[#906f36]";
  const song = '"Noto Serif SC", "Songti SC", STSong, serif';
  return (
    <main className={`relative isolate flex min-h-dvh flex-col overflow-hidden px-[5.6%] ${dark ? "bg-background text-[#eeeade]" : "bg-[#f7f5ee] text-[#173b31]"}`}>
      <header className="flex h-16 items-center justify-between border-b border-current/15 md:h-20">
        <span className="text-[23px] tracking-tight md:text-[25px]" style={{fontFamily:"Georgia,serif"}}>PnLNote</span>
        <nav className="text-xs">
          <Link href="/about" className="flex items-center gap-1 py-3 hover:underline">
            {zh ? "关于社群" : "About"} <ArrowUpRight size={14}/>
          </Link>
        </nav>
      </header>
      <div className="mx-auto grid w-full max-w-[1280px] flex-1 content-center items-center justify-between gap-y-12 px-[3%] py-12 md:grid-cols-[55%_36%] md:px-[4%] md:py-20">
        <section style={{fontFamily:song}}>
          <p className={`font-mono text-[11px] tracking-[.18em] ${gold}`}>PRIVATE INVESTMENT CLUB</p>
          <h1 style={{fontFamily:song}} className="my-5 whitespace-nowrap text-[11.5vw] leading-[1.28] font-semibold tracking-[.04em] md:text-[min(6.65vw,96px)]">
            温格私享<em className={`ml-[.26em] text-[.62em] font-medium tracking-tight ${gold}`} style={{fontFamily:'"Cormorant Garamond", Georgia, serif'}}>VIP</em>
          </h1>
          <p className="text-[clamp(16px,1.85vw,23px)] leading-[1.92] tracking-[.035em]">
            {zh ? "从知道到做到，" : "Put knowledge into practice."}<br/>
            {zh ? "建立自己的投资交易系统。" : "Build your own trading system."}
          </p>
          <div className={`mt-6 mb-4 w-10 border-t md:mt-10 ${gold}`}/>
          <p className="font-sans text-xs tracking-[.17em] opacity-75">{zh ? "风控　·　累积　·　复利" : "Risk · Discipline · Growth"}</p>
        </section>
        <section className="min-w-0 md:[&_h3]:text-[26px]" style={{ "--club-serif":song } as React.CSSProperties}>
          {state === "loading" ? <p role="status">{zh ? "正在检查会员身份…" : "Checking membership…"}</p> :
           state === "error" ? <div role="alert">{zh ? "暂时无法验证会员身份。" : "Unable to verify membership. "}<button className="underline" onClick={()=>setState("loading")}>{zh ? "重新检查" : "Retry"}</button></div> :
           <MemberLogin dashboard english={!zh} onLogin={async member => {
           cache.clear();
           owners.set(cache, member.id);
           setMaskedEmail(member.maskedEmail);
           setMemberId(member.id);
           setState("member");
         }}/>}
        </section>
      </div>
      <svg aria-hidden="true" className={`pointer-events-none absolute bottom-9 -left-[4%] -z-10 w-[66%] opacity-25 max-md:w-full ${gold}`} viewBox="0 0 640 160" fill="none" stroke="currentColor" strokeWidth=".52">
        {Array.from({length:28},(_,i)=>(
          <path key={i} d={`M0 ${65+i*2.5} C155 ${164-i*2} 198 ${43+i*4} 320 ${91+i*1.45} S492 ${150-i*4.6} 638 ${82+i*2}`}/>
        ))}
      </svg>
      <footer className="border-t border-current/15 py-6 font-mono text-[11px] tracking-wider">
        © {new Date().getFullYear()} PnLNote
      </footer>
    </main>
  );
}
