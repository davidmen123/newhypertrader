import { ChevronDown } from "lucide-react";
import { Link } from "wouter";
import { useLang } from "@/contexts/LangContext";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export default function TradingRecordsMenu({ current }: { current: "contract" | "spot" }) {
  const { lang } = useLang();
  const zh = lang === "zh";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex min-h-10 items-center gap-1 border-b-2 border-primary outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {zh ? "投资实录" : "Investment journal"}<ChevronDown size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuItem asChild>
          <Link href="/" aria-current={current === "contract" ? "page" : undefined}>
            {zh ? "合约交易实盘" : "Derivatives trading"}{current === "contract" && " ✓"}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/spot-investments" aria-current={current === "spot" ? "page" : undefined}>
            {zh ? "现货投资实录" : "Spot investments"}{current === "spot" && " ✓"}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
