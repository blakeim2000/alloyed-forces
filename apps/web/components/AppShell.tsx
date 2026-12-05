"use client";
/**
 * Chooses the page chrome. Morpheus full-bleed pages (the landing page) render
 * without the side nav; everything else keeps the existing shell.
 */
import { usePathname } from "next/navigation";
import { Nav } from "@/components/Nav";

const FULL_BLEED = new Set(["/"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (FULL_BLEED.has(path)) return <>{children}</>;
  return <div className="shell"><Nav /><main>{children}</main></div>;
}
