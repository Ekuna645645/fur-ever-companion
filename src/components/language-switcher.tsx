import { Languages } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/context";
import { LANGS } from "@/lib/i18n/types";

/**
 * EN / GE / RU switcher. Writing the cookie in setLang means the choice sticks
 * and the next SSR render is already in the chosen language. Translations live
 * in the bundle, so switching is instant — no reload.
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { lang, setLang } = useT();
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn("rounded-full", className)}
          aria-label="Change language"
        >
          <Languages className="mr-1.5 h-4 w-4" />
          <span aria-hidden>{current.flag}</span>
          <span className="ml-1 hidden sm:inline">{current.code.toUpperCase()}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-2xl">
        {LANGS.map((l) => (
          <DropdownMenuItem
            key={l.code}
            onClick={() => setLang(l.code)}
            className={cn("cursor-pointer gap-2 rounded-xl", l.code === lang && "font-semibold")}
          >
            <span aria-hidden>{l.flag}</span>
            {l.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
