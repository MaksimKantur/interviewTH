import Link from "next/link";
import { products } from "@/data/catalog";
import { ProductCard } from "@/components/product-card";

const steps = [
  { title: "Take the quiz", text: "5 questions about your lifestyle — 2 minutes." },
  { title: "Get your pack", text: "We assemble personal daily sachets for you." },
  { title: "Take them, forget the rest", text: "A new box arrives on its own every month." },
];

export default function HomePage() {
  return (
    <>
      <section data-edit="src/app/page.tsx#hero" className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 md:grid-cols-2">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-brand">Vitamins by subscription</p>
          <h1 className="mt-4 font-display text-5xl leading-tight font-semibold md:text-6xl">
            Your vitamins.<br />Every month.<br />No hassle.
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted">
            We’ll build a pack around your goals and deliver it to your door. Pause or cancel in one click.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/plans" className="rounded-full bg-[#FFF44F] px-6 py-3 font-medium text-[#1a1a1a] hover:bg-[#F5E50A]">
              Start subscription
            </Link>
            <Link href="/catalog" className="rounded-full px-6 py-3 font-medium ring-1 ring-foreground/20 hover:ring-foreground/40">
              Browse catalog
            </Link>
          </div>
        </div>
        <div className="relative h-80 rounded-[2.5rem] bg-gradient-to-br from-accent/40 via-brand/10 to-transparent">
          {products.slice(0, 4).map((p, i) => (
            <div
              key={p.slug}
              className="absolute h-12 w-28 rounded-full shadow-lg"
              style={{
                background: `linear-gradient(90deg, ${p.color} 50%, #fff 50%)`,
                top: `${18 + i * 18}%`,
                left: `${12 + ((i * 23) % 55)}%`,
                transform: `rotate(${-25 + i * 17}deg)`,
              }}
            />
          ))}
        </div>
      </section>

      <section data-edit="src/app/page.tsx#how-it-works" className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="font-display text-3xl font-semibold">How it works</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="rounded-3xl bg-card p-6 ring-1 ring-black/5">
              <span className="font-display text-3xl text-brand">{i + 1}</span>
              <h3 className="mt-2 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section data-edit="src/app/page.tsx#bestsellers" className="mx-auto max-w-6xl px-4 py-12">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-3xl font-semibold">Bestsellers</h2>
          <Link href="/catalog" className="text-sm text-brand hover:underline">Full catalog →</Link>
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.slice(0, 3).map((p) => <ProductCard key={p.slug} product={p} />)}
        </div>
      </section>
    </>
  );
}
