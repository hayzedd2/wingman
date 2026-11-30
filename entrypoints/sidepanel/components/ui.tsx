import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ className, children, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'border border-line bg-card p-4 shadow-[0_1px_0_rgba(23,32,30,0.03)]',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{children}</p>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'border border-accent bg-accent text-white hover:border-accent-dark hover:bg-accent-dark disabled:border-line disabled:bg-line disabled:text-muted',
  secondary:
    'border border-line bg-card text-ink hover:border-accent/50 hover:bg-white disabled:text-muted',
  ghost: 'border border-transparent text-muted hover:bg-black/5 hover:text-ink disabled:text-line',
  danger:
    'border border-warm/30 bg-warm/5 text-warm hover:bg-warm/10 disabled:border-line disabled:text-muted',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-2.5 text-xs',
  md: 'h-10 gap-2 px-4 text-sm',
  icon: 'h-8 w-8 justify-center',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/40 disabled:cursor-not-allowed',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Pill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'warm';
}) {
  const tones = {
    neutral: 'border-line bg-paper text-muted',
    accent: 'border-accent/20 bg-accent/10 text-accent-dark',
    warm: 'border-warm/25 bg-warm/10 text-warm',
  } as const;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-medium',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
      {label ? <span>{label}</span> : <span className="sr-only">Working</span>}
    </span>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 border border-warm/25 bg-warm/5 px-3 py-2 text-xs leading-relaxed text-warm">
      {children}
    </p>
  );
}
