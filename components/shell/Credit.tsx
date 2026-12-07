import { SITE } from '@/config/site';
import { cn } from '@/lib/utils';

/** The maker's credit, shown at the foot of every screen. */
export function Credit({ className }: { className?: string }) {
  return (
    <p className={cn('font-mono text-[10.5px] uppercase tracking-[0.22em] text-dim', className)}>
      Made by <span className="text-ink">{SITE.author}</span>
    </p>
  );
}
