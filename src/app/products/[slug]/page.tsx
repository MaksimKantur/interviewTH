import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { categories, formatPrice, getProduct, products } from "@/data/catalog";
import { Capsule } from "@/components/product-card";

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(props: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  return { title: getProduct(slug)?.name ?? "Product" };
}

export default async function ProductPage(props: PageProps<"/products/[slug]">) {
  const { slug } = await props.params;
  const product = getProduct(slug);
  if (!product) notFound();

  return (
    <section data-edit="src/app/products/[slug]/page.tsx#product" className="mx-auto grid max-w-6xl gap-12 px-4 py-16 md:grid-cols-2">
      <div className="flex h-96 items-center justify-center rounded-[2.5rem]" style={{ background: `${product.color}33` }}>
        <Capsule color={product.color} className="scale-150" />
      </div>
      <div>
        <Link href="/catalog" className="text-sm text-muted hover:text-foreground">← Catalog</Link>
        <p className="mt-6 text-xs uppercase tracking-wide text-muted">{categories[product.category]}</p>
        <h1 className="mt-1 font-display text-4xl font-semibold">{product.name}</h1>
        <p className="mt-2 text-lg text-brand">{product.tagline}</p>
        <p className="mt-6 text-muted">{product.description}</p>
        <ul className="mt-6 space-y-2">
          {product.benefits.map((b) => (
            <li key={b} className="flex items-center gap-2"><span className="text-brand">✓</span>{b}</li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted">How to take: {product.dose}</p>
        <div className="mt-8 flex items-center gap-4">
          <span className="text-2xl font-semibold">{formatPrice(product.pricePerMonth)} / mo</span>
          <Link href={`/checkout?product=${product.slug}`} className="rounded-full bg-brand px-6 py-3 font-medium text-white hover:bg-brand-dark">
            Add to subscription
          </Link>
        </div>
      </div>
    </section>
  );
}
