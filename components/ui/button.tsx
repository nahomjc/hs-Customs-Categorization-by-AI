import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "outline" | "ghost";
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
          variant === "default" &&
            "bg-[#007bff] px-4 py-2 text-white hover:bg-[#0069d9]",
          variant === "outline" &&
            "border border-slate-200 bg-white px-3 py-2 text-slate-900 hover:bg-slate-50",
          variant === "ghost" &&
            "px-3 py-2 text-slate-700 hover:bg-slate-100",
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";