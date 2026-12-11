import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

const variants = cva(
  "inline-flex items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 disabled:cursor-wait",
  {
    variants: {
      variant: { default: "", primary: "primary", danger: "danger" },
    },
    defaultVariants: { variant: "default" },
  },
);
interface Props
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof variants> {
  asChild?: boolean;
}
export const Button = React.forwardRef<HTMLButtonElement, Props>(
  ({ asChild = false, variant, className, ...props }, ref) => {
    const Component = asChild ? Slot : "button";
    return (
      <Component
        ref={ref}
        className={twMerge(clsx(variants({ variant }), className))}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
