import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Globe, LogOut, User, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/hooks/useLanguage";
import { useAuthStore } from "@/store/auth";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { Tenant } from "@shared/schema";

interface AppHeaderProps {
  adminMode?: boolean;
}

export function AppHeader({ adminMode = false }: AppHeaderProps) {
  const { t } = useTranslation();
  const { language, changeLanguage, languages } = useLanguage();
  const navigate = useNavigate();
  const store = useAuthStore();

  const { data: tenant } = useQuery<Tenant>({
    queryKey: ["/api/tenant"],
    enabled: !adminMode && store.isAuthenticated(),
  });

  const displayName = adminMode ? "Admin" : (tenant?.name ?? store.user?.name ?? "User");
  const initials = displayName.charAt(0).toUpperCase();

  const handleLogout = () => {
    if (adminMode) {
      store.logoutAdmin();
    } else {
      store.logout();
    }
    queryClient.clear();
    navigate(adminMode ? "/admin/login" : "/login", { replace: true });
  };

  const currentLang = languages.find((l) => l.code === language) ?? languages[0];

  return (
    <div className="flex items-center gap-2">
      {/* Language Switcher */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-muted-foreground hover:text-foreground transition-colors duration-200"
            data-testid="button-language-switcher"
          >
            <Globe className="w-4 h-4" />
            <span className="text-sm hidden sm:inline">{currentLang.flag} {currentLang.label}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">Language</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {languages.map((lang) => (
            <DropdownMenuItem
              key={lang.code}
              onClick={() => changeLanguage(lang.code)}
              className={`gap-2 cursor-pointer transition-colors duration-200 ${language === lang.code ? "font-semibold text-primary" : ""}`}
              data-testid={`lang-option-${lang.code}`}
            >
              <span>{lang.flag}</span>
              <span>{lang.label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* User Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="gap-2 transition-colors duration-200"
            data-testid="button-user-menu"
          >
            <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
              <span className="text-xs font-bold text-primary">{initials}</span>
            </div>
            <span className="text-sm font-medium hidden sm:inline max-w-[120px] truncate">{displayName}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel className="font-normal">
            <p className="text-sm font-medium truncate">{displayName}</p>
            {!adminMode && tenant?.email && (
              <p className="text-xs text-muted-foreground truncate mt-0.5">{tenant.email}</p>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {!adminMode && (
            <DropdownMenuItem
              onClick={() => navigate("/profile")}
              className="gap-2 cursor-pointer transition-colors duration-200"
              data-testid="menu-item-profile"
            >
              <User className="w-4 h-4" />
              {t("nav.profile")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={handleLogout}
            className="gap-2 cursor-pointer text-destructive focus:text-destructive transition-colors duration-200"
            data-testid="button-logout"
          >
            <LogOut className="w-4 h-4" />
            {t("auth.logout")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
