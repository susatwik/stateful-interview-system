import { LayoutDashboard, Upload, BarChart3, FileEdit, MessageSquare, Mic, TrendingUp, ClipboardCheck, LogOut, User, Sparkles, History, Activity, FileText } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const mainItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Upload Resume", url: "/dashboard/upload", icon: Upload },
  { title: "ATS Analysis", url: "/dashboard/analysis", icon: BarChart3 },
  { title: "Optimization", url: "/dashboard/optimize", icon: FileEdit },
  { title: "Preview Resume", url: "/dashboard/preview", icon: FileText },
];

const interviewItems = [
  { title: "Interview Prep", url: "/dashboard/interview-prep", icon: MessageSquare },
  { title: "Mock Interview", url: "/dashboard/mock-interview", icon: Mic },
  { title: "Feedback", url: "/dashboard/feedback", icon: ClipboardCheck },
  { title: "Interview History", url: "/dashboard/history", icon: History },
  { title: "Progress", url: "/dashboard/progress", icon: TrendingUp },
];

const baseAccountItems = [
  { title: "Profile", url: "/dashboard/profile", icon: User },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const isActive = (path: string) => location.pathname === path;

  const isAdmin = Boolean(
    user?.app_metadata?.is_admin === true ||
    user?.app_metadata?.role === "admin" ||
    user?.user_metadata?.role === "admin" ||
    user?.user_metadata?.is_admin === true
  );

  const accountItems = isAdmin
    ? [...baseAccountItems, { title: "Admin Metrics", url: "/dashboard/admin", icon: Activity }]
    : baseAccountItems;

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const renderItems = (items: typeof mainItems) => (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.title}>
          <SidebarMenuButton asChild>
            <NavLink
              to={item.url}
              end
              className="group rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground transition-all duration-300 ease-out hover:-translate-y-0.5 hover:bg-sidebar-accent/80 hover:text-sidebar-accent-foreground hover:shadow-glow"
              activeClassName="border-l-2 border-l-primary bg-sidebar-primary/10 text-primary shadow-soft ring-1 ring-sidebar-primary/15"
            >
              <item.icon className="mr-2 h-4 w-4 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3" />
              {!collapsed && <span>{item.title}</span>}
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border/80 bg-sidebar/95">
      <SidebarContent>
        <div className="mb-4 px-4 pt-5">
          {!collapsed && (
            <div className="panel-surface premium-card rounded-2xl border-sidebar-border/60 bg-white/80 p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl gradient-primary gradient-shift shadow-glow">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-foreground">PlaceAI</h2>
                  <p className="text-xs text-sidebar-foreground">Placement co-pilot</p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-sidebar-foreground">
                Resume review, ATS scoring, interview prep, and progress tracking in one workspace.
              </p>
            </div>
          )}
        </div>
        <SidebarGroup className="px-2">
          <SidebarGroupLabel className="px-3 text-[11px] uppercase tracking-[0.24em] text-sidebar-foreground/80">Resume</SidebarGroupLabel>
          <SidebarGroupContent>{renderItems(mainItems)}</SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="px-2">
          <SidebarGroupLabel className="px-3 text-[11px] uppercase tracking-[0.24em] text-sidebar-foreground/80">Interview</SidebarGroupLabel>
          <SidebarGroupContent>{renderItems(interviewItems)}</SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="px-2">
          <SidebarGroupLabel className="px-3 text-[11px] uppercase tracking-[0.24em] text-sidebar-foreground/80">Account</SidebarGroupLabel>
          <SidebarGroupContent>{renderItems(accountItems)}</SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="mt-auto px-2 pb-4">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={handleSignOut} className="rounded-xl px-3 py-2.5 text-sidebar-foreground transition-all duration-300 hover:bg-destructive/10 hover:text-destructive hover:shadow-soft">
                  <LogOut className="mr-2 h-4 w-4" />
                  {!collapsed && <span>Sign Out</span>}
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
