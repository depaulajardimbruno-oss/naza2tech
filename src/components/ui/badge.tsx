/**
 * Badge — etiqueta de status.
 * Variantes extras `success` e `warning` são usadas para o status das escalas
 * (verde = confirmado, âmbar = pendente, destructive = recusado).
 * Fundo tingido + texto escuro do mesmo tom (contraste ≥ 4,5:1).
 */
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-medium w-fit whitespace-nowrap gap-1 [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-accent text-accent-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive: "border-transparent bg-danger-tint text-danger-ink",
        outline: "border-input text-foreground",
        success: "border-transparent bg-success-tint text-success-ink",
        warning: "border-transparent bg-warning-tint text-warning-ink",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
