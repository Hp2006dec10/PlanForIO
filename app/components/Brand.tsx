import Link from 'next/link';
import { ListChecks } from 'lucide-react';

export default function Brand({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <Link href="/" aria-label="Planforio home" className="inline-flex shrink-0 items-center gap-2.5 rounded font-semibold tracking-tight text-foreground">
      <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-muted text-foreground">
        <ListChecks aria-hidden="true" className="size-[18px]" />
      </span>
      <span>Planforio</span>
    </Link>
  );
}
