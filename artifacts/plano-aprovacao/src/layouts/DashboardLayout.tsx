import React from "react";
import { Link, useLocation } from "wouter";
import { useClerk } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  Home, 
  BookOpen, 
  Target, 
  PenTool, 
  TrendingUp, 
  Award, 
  Flame, 
  Trophy,
  LogOut,
  ShieldAlert,
  Menu,
  X,
  Map
} from "lucide-react";
import { useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const isAdminKeyMode = !!localStorage.getItem("admin_key") && location.startsWith("/admin");

  const navItems = isAdminKeyMode
    ? [{ href: "/admin", label: "Painel Admin", icon: ShieldAlert }]
    : [
        { href: "/dashboard", label: "Início", icon: Home },
        { href: "/rooms", label: "Salas de Estudo", icon: BookOpen },
        { href: "/simulation", label: "Simulados", icon: Target },
        { href: "/redacao", label: "Redação", icon: PenTool },
        { href: "/progresso", label: "Meu Progresso", icon: TrendingUp },
        { href: "/mapa-aprovacao", label: "Mapa de Aprovação", icon: Map },
        { href: "/conquistas", label: "Conquistas", icon: Award },
        { href: "/ranking", label: "Ranking", icon: Trophy },
        { href: "/desafio", label: "Desafio Diário", icon: Flame },
      ];

  if (!isAdminKeyMode && me?.isAdmin) {
    navItems.push({ href: "/admin", label: "Painel Admin", icon: ShieldAlert });
  }

  function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    queryClient.clear();
    if (isAdminKeyMode) {
      localStorage.removeItem("admin_key");
      setLocation("/");
    } else {
      void signOut({ redirectUrl: "/" });
    }
  }

  const NavContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-6 flex items-center gap-3">
        <img src="/logo.svg" alt="Logo" className="w-8 h-8" />
        <span className="font-bold text-xl text-primary">Plano Aprovação</span>
      </div>
      <div className="flex-1 px-4 py-2 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location === item.href || location.startsWith(`${item.href}/`);
          return (
            <Link key={item.href} href={item.href} onClick={() => setIsMobileMenuOpen(false)}>
              <div className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-all cursor-pointer font-medium ${isActive ? "bg-primary text-primary-foreground shadow-md" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
                <item.icon className="w-5 h-5" />
                {item.label}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="p-4 mt-auto border-t">
        <div className="flex items-center gap-3 mb-4 px-2">
          {me?.avatarUrl ? (
            <img src={me.avatarUrl} alt={me.name} className="w-10 h-10 rounded-full border border-border" />
          ) : (
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
              {isAdminKeyMode ? "A" : (me?.name?.charAt(0) || "U")}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{isAdminKeyMode ? "Administrador" : me?.name}</p>
            <p className="text-xs text-muted-foreground truncate">{isAdminKeyMode ? "Acesso por chave" : (me?.level || "Sem Nível")}</p>
          </div>
        </div>
        <Button 
          variant="ghost" 
          className="w-full justify-start text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          onClick={handleSignOut}
        >
          <LogOut className="w-5 h-5 mr-3" />
          Sair
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] bg-secondary/30 overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-72 flex-col bg-card border-r border-border h-full">
        <NavContent />
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-card border-b border-border z-30 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="Logo" className="w-6 h-6" />
          <span className="font-bold text-lg text-primary">Plano Aprovação</span>
        </div>
        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon">
              <Menu className="w-6 h-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0 border-r-0">
            <NavContent />
          </SheetContent>
        </Sheet>
      </div>

      {/* Main Content */}
      <main className="flex-1 h-full overflow-y-auto pt-16 md:pt-0">
        <div className="p-3 md:p-8 max-w-6xl mx-auto pb-20 md:pb-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Nav (Quick links) */}
      {!isAdminKeyMode && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-card border-t border-border z-30 flex items-center justify-around px-2 pb-safe">
          {[navItems[0], navItems[1], navItems[2], navItems[4]].filter(Boolean).map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.href} href={item.href} className="w-full h-full flex items-center justify-center">
                <div className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                  <item.icon className="w-6 h-6" />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}