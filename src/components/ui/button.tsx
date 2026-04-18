import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl text-sm font-medium ring-offset-background transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 after:pointer-events-none after:absolute after:inset-0 after:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.2),transparent_60%)] after:opacity-0 after:transition-opacity after:duration-300 hover:after:opacity-100",
  {
    variants: {
      variant: {
        default: "gradient-primary gradient-shift text-primary-foreground shadow-soft hover:scale-[1.02] hover:shadow-glow",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-border/80 bg-transparent text-foreground hover:scale-[1.02] hover:bg-secondary/70",
        secondary: "bg-secondary text-secondary-foreground hover:scale-[1.02] hover:bg-secondary/90",
        ghost: "text-muted-foreground hover:scale-[1.02] hover:bg-secondary/70 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        hero: "pulse-cta gradient-primary gradient-shift text-primary-foreground shadow-glow hover:scale-[1.05] hover:brightness-110 font-semibold",
        "hero-outline": "border border-primary/40 bg-primary/10 text-primary-foreground hover:scale-[1.02] hover:bg-primary/20 transition-colors",
      },
      size: {
        default: "h-11 px-5 py-2.5",
        sm: "h-9 rounded-xl px-3.5",
        lg: "h-12 rounded-2xl px-8",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
