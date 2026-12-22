import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import AccountMenu from "@/components/AccountMenu";
import { ThemeProvider } from "@/contexts/ThemeContext";

vi.mock("wouter", () => ({ Link: "a", useLocation: () => ["/courses"] }));
// Render the menu inline so the server renderer can inspect portal contents.
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: "div",
  DropdownMenuTrigger: "button",
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => children,
  DropdownMenuItem: ({ children }: { children: React.ReactNode }) => children,
  DropdownMenuSeparator: "hr",
}));

function menu(maskedEmail: string | null, onExitPreview?: () => void, dark = false) {
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client: new QueryClient() },
      createElement(ThemeProvider, {
        defaultTheme: dark ? "dark" : "light",
        children: createElement(AccountMenu, { maskedEmail, onExitPreview }),
      })
    )
  );
}

describe("account menu", () => {
  it("offers account actions and the opposite theme to members", () => {
    const html = menu("w***@example.com");
    expect(html).toContain('href="/account"');
    expect(html).toContain("退出登录");
    expect(html).toContain("切换到暗色");
    expect(html).not.toContain("退出预览");
    expect(menu("w***@example.com", undefined, true)).toContain("切换到浅色");
  });

  it("keeps theme settings available to guests without member actions", () => {
    const html = menu(null);
    expect(html).toContain("切换到暗色");
    expect(html).not.toMatch(/个人中心|退出登录|退出预览/);
  });

  it("offers a separate exit action in preview mode", () => {
    const html = menu(null, vi.fn());
    expect(html).toContain("退出预览");
    expect(html).not.toMatch(/个人中心|退出登录/);
  });
});
