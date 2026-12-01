"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatPrice, getPlan, getProduct, plans, products } from "@/data/catalog";

export function CheckoutForm() {
  const params = useSearchParams();
  const [planId, setPlanId] = useState(getPlan(params.get("plan") ?? "")?.id ?? "quarter");
  const [selected, setSelected] = useState<string[]>(() => {
    const p = getProduct(params.get("product") ?? "");
    return p ? [p.slug] : ["vitamin-d3", "magnesium"];
  });
  const [done, setDone] = useState(false);

  const plan = getPlan(planId)!;
  const monthly = products.filter((p) => selected.includes(p.slug)).reduce((s, p) => s + p.pricePerMonth, 0);
  const total = monthly * plan.months * (1 - plan.discountPercent / 100);

  if (done) {
    return (
      <div className="mt-10 rounded-3xl bg-card p-10 text-center ring-1 ring-black/5">
        <p className="text-4xl">🎉</p>
        <h2 className="mt-4 text-2xl font-semibold">You’re subscribed!</h2>
        <p className="mt-2 text-muted">Your first box will arrive within 3 days.</p>
      </div>
    );
  }

  const toggle = (slug: string) =>
    setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));

  return (
    <form onSubmit={(e) => { e.preventDefault(); setDone(true); }} className="mt-10 space-y-8">
      <fieldset>
        <legend className="font-semibold">1. Plan</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {plans.map((p) => (
            <label key={p.id} className={`cursor-pointer rounded-2xl p-4 ring-1 ${planId === p.id ? "bg-brand/10 ring-brand" : "bg-card ring-black/10"}`}>
              <input type="radio" name="plan" className="sr-only" checked={planId === p.id} onChange={() => setPlanId(p.id)} />
              <span className="block font-medium">{p.name}</span>
              <span className="text-sm text-muted">{p.discountPercent ? `${p.discountPercent}% off` : "no discount"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold">2. What’s in the box</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {products.map((p) => (
            <label key={p.slug} className="flex cursor-pointer items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-black/10">
              <input type="checkbox" checked={selected.includes(p.slug)} onChange={() => toggle(p.slug)} className="accent-[var(--brand)]" />
              <span className="flex-1">{p.name}</span>
              <span className="text-sm text-muted">{formatPrice(p.pricePerMonth)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-semibold">3. Delivery</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input required placeholder="Name" className="rounded-xl bg-card px-4 py-3 ring-1 ring-black/10 outline-none focus:ring-brand" />
          <input required type="email" placeholder="Email" className="rounded-xl bg-card px-4 py-3 ring-1 ring-black/10 outline-none focus:ring-brand" />
          <input required placeholder="Shipping address" className="rounded-xl bg-card px-4 py-3 ring-1 ring-black/10 outline-none focus:ring-brand sm:col-span-2" />
        </div>
      </fieldset>

      <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-card p-6 ring-1 ring-black/5 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-muted">Total for {plan.months} mo</p>
          <p className="text-3xl font-semibold">{formatPrice(total)}</p>
        </div>
        <button disabled={selected.length === 0} className="rounded-full bg-brand px-8 py-3 font-medium text-white hover:bg-brand-dark disabled:opacity-40">
          Subscribe
        </button>
      </div>
    </form>
  );
}
