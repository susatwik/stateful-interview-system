import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { User, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const ProfilePage = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    display_name: "",
    college: "",
    graduation_year: "",
    target_role: "",
  });

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("display_name, college, graduation_year, target_role")
        .eq("user_id", user.id)
        .single();
      if (data) {
        setForm({
          display_name: data.display_name || "",
          college: data.college || "",
          graduation_year: data.graduation_year ? String(data.graduation_year) : "",
          target_role: data.target_role || "",
        });
      }
      setLoading(false);
    };
    load();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .upsert({
          user_id: user.id,
          display_name: form.display_name || null,
          college: form.college || null,
          graduation_year: form.graduation_year ? parseInt(form.graduation_year) : null,
          target_role: form.target_role || null,
        }, {
          onConflict: "user_id",
        });
      if (error) throw error;
      toast.success("Profile updated!");
    } catch (e: any) {
      toast.error("Failed to update profile.");
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl mx-auto flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold font-display mb-2 flex items-center gap-3">
          <User className="w-7 h-7 text-primary" />
          Profile Settings
        </h1>
        <p className="text-muted-foreground">Update your personal information.</p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="gradient-card rounded-xl border border-border p-6 shadow-card space-y-5"
      >
        <div>
          <label className="text-sm font-medium text-foreground mb-1.5 block">Display Name</label>
          <Input
            value={form.display_name}
            onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            placeholder="Your name"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-foreground mb-1.5 block">College / University</label>
          <Input
            value={form.college}
            onChange={(e) => setForm({ ...form, college: e.target.value })}
            placeholder="e.g. MIT, IIT Delhi"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-foreground mb-1.5 block">Graduation Year</label>
          <Input
            type="number"
            value={form.graduation_year}
            onChange={(e) => setForm({ ...form, graduation_year: e.target.value })}
            placeholder="e.g. 2025"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-foreground mb-1.5 block">Target Role</label>
          <Input
            value={form.target_role}
            onChange={(e) => setForm({ ...form, target_role: e.target.value })}
            placeholder="e.g. Frontend Developer, Data Scientist"
          />
        </div>
        <Button variant="hero" className="w-full" onClick={handleSave} disabled={saving}>
          <Save className="w-4 h-4 mr-2" />
          {saving ? "Saving…" : "Save Changes"}
        </Button>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="gradient-card rounded-xl border border-border p-6 shadow-card"
      >
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Email:</span>{" "}
          {user?.email || "—"}
        </p>
      </motion.div>
    </div>
  );
};

export default ProfilePage;
