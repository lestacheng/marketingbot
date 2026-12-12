"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GearIcon, GridIcon, HomeIcon, LinkIcon, Mark, RadarIcon } from "./icons";
import { modeDetail, modeLabel, useStudio } from "./studio-context";

const links = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/library", label: "Library", icon: GridIcon },
  { href: "/targets", label: "Targets", icon: RadarIcon },
  { href: "/connections", label: "Accounts", icon: LinkIcon },
  { href: "/settings", label: "Settings", icon: GearIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data } = useStudio();
  const mode = data?.mode;

  return (
    <div className="app">
      <header className="topbar">
        <Link href="/" className="brand" aria-label="Lumen home">
          <Mark />
          <div className="brand-text">
            <strong>Lumen</strong>
            <em>Social studio</em>
          </div>
        </Link>
        <nav className="topnav" aria-label="Main">
          {links.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname === link.href || pathname.startsWith(link.href + "/");
            return (
              <Link
                key={link.href}
                href={link.href}
                className={active ? "active" : undefined}
                aria-current={active ? "page" : undefined}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="topbar-status" title={mode ? modeDetail(mode) : undefined}>
          <span className={mode?.generation === "live" || mode?.publishing === "live" ? "pill live" : "pill"}>
            {mode ? modeLabel(mode) : "Loading"}
          </span>
        </div>
      </header>
      <div className="stage">{children}</div>
      <nav className="tabbar" aria-label="Main">
        {links.map((link) => {
          const Icon = link.icon;
          const active = link.href === "/" ? pathname === "/" : pathname === link.href || pathname.startsWith(link.href + "/");
          return (
            <Link key={link.href} href={link.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
              <Icon />
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
