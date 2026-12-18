"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

export function NavLinks({ staff, loggedIn }: { staff: boolean; loggedIn: boolean }) {
  const path = usePathname();
  const links = [
    { href: "/ligas", label: "Ligas" },
    ...(loggedIn ? [{ href: "/creditos", label: "Créditos" }] : []),
    { href: "/catalogo", label: "Catálogo" },
    ...(staff ? [{ href: "/panel", label: "Panel" }] : []),
  ];
  const nav = useRef<HTMLElement>(null);
  const [ind, setInd] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const a = nav.current?.querySelector<HTMLAnchorElement>("a[aria-current]");
    setInd(a ? { left: a.offsetLeft, width: a.offsetWidth } : null);
  }, [path, links.length]);

  return (
    <nav ref={nav}>
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
      {ind && <span id="ind" style={{ left: ind.left, width: ind.width }} />}
    </nav>
  );
}
