import Link from "next/link";

const nav = [
  { href: "/catalog", label: "Catalog" },
  { href: "/plans", label: "Plans" },
];

export function SiteHeader() {
  return (
    <header data-edit="src/components/site-header.tsx#header" className="border-b border-black/5 bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
        <Link href="/" className="font-display text-2xl font-semibold text-brand">
          Vitamir
        </Link>
        <nav className="flex items-center gap-4 text-sm sm:gap-6">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="hidden text-foreground/80 hover:text-foreground sm:inline">
              {item.label}
            </Link>
          ))}
          <Link href="/plans" className="rounded-full bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark">
            Subscribe
          </Link>
        </nav>
      </div>
    </header>
  );
}
