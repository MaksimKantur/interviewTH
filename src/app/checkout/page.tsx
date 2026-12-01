import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <section data-edit="src/app/checkout/page.tsx#checkout" className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="font-display text-4xl font-semibold">Checkout</h1>
      <p className="mt-2 text-muted">Demo version: no payment is charged.</p>
      <Suspense fallback={<div className="mt-10 h-96 animate-pulse rounded-3xl bg-card" />}>
        <CheckoutForm />
      </Suspense>
    </section>
  );
}
