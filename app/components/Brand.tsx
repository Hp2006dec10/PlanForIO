import Image from 'next/image';
import Link from 'next/link';

export default function Brand({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <Link href="/" aria-label="Planforio home" className="inline-flex shrink-0 items-center gap-2.5 rounded font-semibold tracking-tight text-foreground">
      <Image src="/planforio.svg" alt="" width={32} height={32} unoptimized />
      {!iconOnly && <span>Planforio</span>}
    </Link>
  );
}
