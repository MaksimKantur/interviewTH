import type { Metadata } from "next";
import { products } from "@/data/catalog";
import { ProductCard } from "@/components/product-card";

export const metadata: Metadata = { title: "Catalog" };

export default function CatalogPage() {
  return (
    <section data-edit="src/app/catalog/page.tsx#catalog" className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="font-display text-4xl font-semibold">Catalog</h1>
      <p className="mt-2 text-muted">Add anything you like to your monthly box.</p>
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => <ProductCard key={p.slug} product={p} />)}
      </div>
    </section>
  );
}
