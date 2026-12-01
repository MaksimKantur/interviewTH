import Link from "next/link";

export function SiteFooter() {
  return (
    <footer data-edit="src/components/site-footer.tsx#footer" className="mt-24 border-t border-black/5">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted sm:flex-row sm:justify-between">
        <p>© Vitamir. Not a medicine. Consult your doctor before use.</p>
        <div className="flex gap-4">
          <Link href="/catalog" className="hover:text-foreground">Catalog</Link>
          <Link href="/plans" className="hover:text-foreground">Plans</Link>
          <Link href="/admin" className="hover:text-foreground">Team sign-in</Link>
        </div>
      </div>
    </footer>
  );
}
