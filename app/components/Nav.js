'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Nav({ links, label, className = '' }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className={`flex flex-wrap ${className}`}>
      {links.map(([href, text]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}
          className="whitespace-nowrap border-b-3 border-transparent px-2 py-1 text-sm sm:px-3 sm:py-2 sm:text-[length:inherit] hover:border-white/50 aria-[current=page]:border-white">
          {text}
        </Link>
      ))}
    </nav>
  );
}
