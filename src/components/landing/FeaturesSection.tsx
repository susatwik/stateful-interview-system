import { motion } from "framer-motion";
import { FileText, BarChart3, Brain, Mic2, TrendingUp, Shield } from "lucide-react";

const features = [
  {
    icon: FileText,
    title: "Smart Resume Parsing",
    description: "Upload your resume and JD — our AI extracts skills, experience, and keywords automatically.",
  },
  {
    icon: BarChart3,
    title: "ATS Score Analysis",
    description: "Get a detailed score with keyword matches, missing skills, and section-by-section feedback.",
  },
  {
    icon: Brain,
    title: "AI Resume Optimization",
    description: "Side-by-side comparison of original vs optimized resume, aligned perfectly with the JD.",
  },
  {
    icon: Mic2,
    title: "Voice Mock Interviews",
    description: "Practice with an AI interviewer via voice or text with dynamic question generation.",
  },
  {
    icon: TrendingUp,
    title: "Progress Tracking",
    description: "Track score trends, resume versions, and interview attempts on your personal dashboard.",
  },
  {
    icon: Shield,
    title: "Skill Gap Analysis",
    description: "Identify gaps between your profile and job requirements with actionable learning suggestions.",
  },
];

const FeaturesSection = () => {
  return (
    <section id="features" className="py-24 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-16"
        >
          <h2 className="text-3xl md:text-5xl font-bold font-display mb-4">
            Everything You Need to Get <span className="text-gradient">Hired</span>
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            A complete placement toolkit — from resume optimization to interview mastery.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {features.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              className="group gradient-card rounded-xl border border-border p-8 shadow-card hover:border-primary/30 hover:shadow-glow transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-lg gradient-primary flex items-center justify-center mb-5">
                <feature.icon className="w-6 h-6 text-primary-foreground" />
              </div>
              <h3 className="font-display font-semibold text-lg text-foreground mb-2">{feature.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{feature.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;
