import { ChevronLeft } from 'lucide-react';
import { Link } from 'wouter';

export function BackToProfile() {
  return (
    <Link href="/profilo" className="-ml-2 inline-flex min-h-11 items-center gap-0.5 pr-3 text-accent">
      <ChevronLeft className="size-6" aria-hidden="true" />
      Profilo
    </Link>
  );
}
