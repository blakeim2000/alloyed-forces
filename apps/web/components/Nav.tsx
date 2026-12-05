import Link from "next/link";

const links = [
  ["/dashboard", "Dashboard"],
  ["/devices", "Devices"],
  ["/onboarding", "Add robot"],
  ["/reports", "Reports"],
  ["/integrations", "Integrations"],
  ["/settings", "Settings"],
] as const;

export function Nav() {
  return (
    <nav className="side">
      <Link href="/" className="brand m-brand">MORPHEUS</Link>
      {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
    </nav>
  );
}
