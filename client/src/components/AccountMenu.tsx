import React, { useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, CircleUserRound, LogOut, Moon, Sun, UserRound } from "lucide-react";
import { Link, useLocation } from "wouter";
import { memberClient } from "@/components/courses/MemberLogin";
import { useLang } from "@/contexts/LangContext";
import { useTheme } from "@/contexts/ThemeContext";
import { MaskedEmailContext } from "@/pages/ClubEntry";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Props = {
  // Public pages look up membership. Pass null when the page knows there's no member.
  maskedEmail?: string | null;
  onExitPreview?: () => void;
};

export default function AccountMenu({ maskedEmail, onExitPreview }: Props) {
  const contextEmail = useContext(MaskedEmailContext);
  const [publicEmail, setPublicEmail] = useState("");
  const [leaving, setLeaving] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { lang } = useLang();
  const [path] = useLocation();
  const cache = useQueryClient();
  const zh = lang === "zh";
  const dark = theme === "dark";
  const email = maskedEmail === undefined ? contextEmail || publicEmail : maskedEmail;

  useEffect(() => {
    if (maskedEmail !== undefined || contextEmail) return;
    let active = true;
    memberClient.courses.members.status.query().then(status => {
      if (active) setPublicEmail(status.member?.maskedEmail ?? "");
    }).catch(() => {
      if (active) setPublicEmail("");
    });
    return () => { active = false; };
  }, [maskedEmail, contextEmail]);

  async function signOut() {
    setLeaving(true);
    try {
      await memberClient.courses.members.logout.mutate();
      cache.clear();
      window.location.replace("/");
    } catch {
      setLeaving(false);
      window.alert(zh ? "退出失败，请稍后重试" : "Sign out failed. Please retry.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={leaving}
        aria-label={zh ? "个人账户" : "My account"}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 text-sm hover:bg-muted hover:text-foreground">
        <UserRound size={16} />
        {email && <span className="hidden max-w-40 truncate sm:block">{email}</span>}
        <ChevronDown size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-48">
        {email && path !== "/account" && (
          <DropdownMenuItem asChild className="min-h-11">
            <Link href="/account"><CircleUserRound />{zh ? "个人中心" : "Personal center"}</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={toggleTheme} className="min-h-11">
          {dark ? <Sun /> : <Moon />}
          {zh ? (dark ? "切换到浅色" : "切换到暗色") : (dark ? "Light mode" : "Dark mode")}
        </DropdownMenuItem>
        {(!!email || !!onExitPreview) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={leaving} className="min-h-11" onSelect={onExitPreview ?? signOut}>
              <LogOut />{onExitPreview ? (zh ? "退出预览" : "Exit preview") : (zh ? "退出登录" : "Sign out")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
