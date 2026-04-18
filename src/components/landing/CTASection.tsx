import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const CTASection = () => {
  return (
    <section className="py-24 relative">
      <div className="container px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="relative gradient-card rounded-2xl border border-primary/20 p-12 md:p-16 text-center overflow-hidden"
        >
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[400px] h-[200px] bg-primary/10 blur-[100px] rounded-full" />
          <div className="relative z-10">
            <h2 className="text-3xl md:text-5xl font-bold font-display mb-4">
              Ready to Become <span className="text-gradient">Hire-Ready</span>?
            </h2>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto mb-8">
              Join thousands of students who improved their ATS scores and aced interviews with AI-powered preparation.
            </p>
            <Button variant="hero" size="lg" className="text-base px-10 py-6" asChild>
              <Link to="/auth">
                Start Your Journey
                <ArrowRight className="w-5 h-5 ml-1" />
              </Link>
            </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default CTASection;
