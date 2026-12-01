import type { DetailedHTMLProps, HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "sakuga-track": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { tracked?: string; busy?: string; label?: string };
      "sakuga-status": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { value?: string; busy?: string };
      "sakuga-stepper": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { value?: number; max?: number; busy?: string };
      "sakuga-search": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { placeholder?: string; busy?: string };
    }
  }
}
