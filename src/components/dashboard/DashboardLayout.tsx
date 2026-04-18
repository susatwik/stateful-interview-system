import { motion } from "framer-motion";
import { Bell, Search, Sparkles } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { Outlet, useLocation } from "react-router-dom";

const titleMap: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Overview", subtitle: "Track your placement workflow and stay on top of every next step." },
  "/dashboard/upload": { title: "Resume Input", subtitle: "Upload, paste, or refine your resume before analysis." },
  "/dashboard/analysis": { title: "ATS Analysis", subtitle: "See how your resume aligns with the target job description." },
  "/dashboard/optimize": { title: "Resume Optimization", subtitle: "Refine weak sections and turn suggestions into stronger bullets." },
  "/dashboard/preview": { title: "Resume Preview", subtitle: "Review the final ATS-friendly version before exporting PDF or DOCX." },
  "/dashboard/interview-prep": { title: "Interview Prep", subtitle: "Practice tailored questions with clearer structure and model answers." },
  "/dashboard/mock-interview": { title: "Mock Interview", subtitle: "Run a guided session and prepare stronger spoken answers." },
  "/dashboard/feedback": { title: "Interview Feedback", subtitle: "Review strengths, gaps, and improvement areas from your mock session." },
  "/dashboard/history": { title: "Interview History", subtitle: "Replay past mock interviews, inspect signals, and see where your answers improved." },
  "/dashboard/progress": { title: "Progress", subtitle: "Measure how your resume and interview readiness are improving over time." },
  "/dashboard/admin": { title: "Admin Metrics", subtitle: "Monitor funnels, failures, usage, and cost signals after launch." },
  "/dashboard/profile": { title: "Profile", subtitle: "Keep your professional details and targets up to date." },
};

const DashboardLayout = () => {
  const location = useLocation();
  const header = titleMap[location.pathname] || titleMap["/dashboard"];

  return (
    <SidebarProvider>
      <div className="soft-grid min-h-screen flex w-full bg-background">
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <motion.div
            className="animated-orb absolute left-[8%] top-24 h-72 w-72 rounded-full bg-primary/16 blur-3xl"
            animate={{ opacity: [0.35, 0.55, 0.35] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="animated-orb-delayed absolute right-[10%] top-36 h-80 w-80 rounded-full bg-fuchsia-500/12 blur-3xl"
            animate={{ opacity: [0.25, 0.45, 0.25] }}
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
        <AppSidebar />
        <div className="flex min-h-screen h-auto flex-1 flex-col">
          <header className="glass-header sticky top-0 z-30">
            <div className="flex h-20 items-center gap-4 px-4 sm:px-6 lg:px-8">
              <SidebarTrigger className="rounded-xl border border-border/70 bg-card/70 p-2 text-muted-foreground shadow-soft hover:bg-card hover:text-foreground" />
              <div className="min-w-0 flex-1">
                <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-primary/90">
                  <Sparkles className="h-3.5 w-3.5" />
                  PlaceAI Workspace
                </p>
                <div className="min-w-0">
                  <h1 className="truncate font-display text-2xl font-semibold text-foreground">{header.title}</h1>
                  <p className="hidden truncate text-sm text-muted-foreground md:block">{header.subtitle}</p>
                </div>
              </div>
              <div className="hidden items-center gap-3 lg:flex">
                <div className="group flex items-center gap-2 rounded-2xl border border-white/70 bg-white/75 px-4 py-2 text-sm text-muted-foreground shadow-soft transition-all duration-300 focus-within:border-primary/40 focus-within:shadow-glow hover:border-primary/20">
                  <Search className="h-4 w-4" />
                  <span className="transition-colors duration-300 group-hover:text-foreground">Search your workflow</span>
                </div>
                <button className="rounded-xl border border-white/70 bg-white/75 p-3 text-muted-foreground shadow-soft transition-all duration-300 hover:scale-[1.03] hover:text-foreground hover:shadow-glow">
                  <Bell className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="page-shell"
            >
              <Outlet />
            </motion.div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default DashboardLayout;
