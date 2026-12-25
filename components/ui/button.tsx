import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

// Every size is at least 44px tall (spec: tap targets 44px minimum).
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-normal break-words rounded-full text-sm font-medium transition-all duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  {
    variants: {
      variant: {
        // Disabled: a neutral fill with readable text, not a faded accent
        // (faded yellow read as a muddy olive with a hard-to-read label).
        default: "bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        // Secondary actions that sit on a card: a tinted fill and border keep
        // them visible against the dark card, below the solid primary button.
        tonal: "border border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15 [&_svg]:text-primary",
        // Deleting and discarding: red words on a faint red tint. A solid red
        // block shouted louder than the safe choice next to it (Aman, 25 Dec).
        destructive: "bg-destructive/6 font-semibold text-destructive hover:bg-destructive/10",
        outline: "border border-border bg-transparent hover:bg-muted",
        ghost: "bg-transparent hover:bg-muted",
      },
      size: {
        default: "h-auto min-h-11 min-w-0 px-5 py-2",
        lg: "h-auto min-h-12 min-w-0 px-6 py-3 text-base",
        icon: "size-11 shrink-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
