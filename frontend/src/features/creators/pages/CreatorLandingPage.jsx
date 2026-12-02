import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, Minus } from 'lucide-react';

const FAQS = [
  {
    q: 'Who can join the Amayaar Creator Program?',
    a: 'We welcome fashion creators, streetwear stylists, and UGC video makers. Whether you have 1,000 or 100,000 followers, if your content fits the brand, you can apply.',
  },
  {
    q: 'How much commission will I earn?',
    a: 'Approved creators start at a 10% commission on eligible net sales driven through their referral link or custom discount code.',
  },
  {
    q: 'How do tracking links and cookies work?',
    a: 'When someone clicks your link, a 30-day attribution cookie is stored. Any qualifying order placed within 30 days is credited to your account.',
  },
  {
    q: 'When and how do I receive payouts?',
    a: 'Once your available balance reaches ₹500, you can request a payout directly to your Indian bank account or UPI ID from Creator Studio.',
  },
  {
    q: 'Do creators receive PR packages?',
    a: 'Active Pro and Elite creators receive complimentary PR drops featuring our heavyweight tees, acid-wash pieces, and upcoming collections.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Apply online',
    desc: 'Share your profile, social handles, and content style in under two minutes.',
  },
  {
    step: '02',
    title: 'Team review',
    desc: 'Our partnerships team reviews your application within 24–48 hours.',
  },
  {
    step: '03',
    title: 'Share & tag',
    desc: 'Get your referral link and custom discount code to feature in reels and posts.',
  },
  {
    step: '04',
    title: 'Earn & withdraw',
    desc: 'Track attributed orders in Creator Studio and withdraw via bank or UPI from ₹500.',
  },
];

const TIERS = [
  {
    name: 'Rising Creator',
    range: '10–49 orders/mo',
    orders: 25,
    rate: '10%',
    perks: 'Custom 10% audience code, 10 uses & 30-day tracking',
  },
  {
    name: 'Active Stylist',
    range: '50–99 orders/mo',
    orders: 60,
    rate: '10%',
    perks: 'Priority Creator Studio support & early drop previews',
  },
  {
    name: 'Streetwear Pro',
    range: '100–199 orders/mo',
    orders: 120,
    rate: '10%',
    perks: 'Complimentary PR wardrobe box & IG reposts',
  },
  {
    name: 'Elite Icon',
    range: '200+ orders/mo',
    orders: 220,
    rate: '12%',
    perks: '12% custom commission, VIP gifting & dedicated manager',
  },
];

export default function CreatorLandingPage() {
  const [ordersReferred, setOrdersReferred] = useState(60);
  const [openFaq, setOpenFaq] = useState(0);

  const avgOrderValue = 1900;
  const currentTier =
    ordersReferred >= 200
      ? TIERS[3]
      : ordersReferred >= 100
      ? TIERS[2]
      : ordersReferred >= 50
      ? TIERS[1]
      : TIERS[0];
  const commissionPct = ordersReferred >= 200 ? 0.12 : 0.1;
  const estimatedSales = ordersReferred * avgOrderValue;
  const estimatedEarnings = Math.round(estimatedSales * commissionPct);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white selection:bg-white selection:text-black">
      {/* Hero */}
      <section className="border-b border-neutral-800/80 py-10 sm:py-14 lg:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-400">
                AMA YAAR · Creator Program
              </p>

              <h1 className="text-3xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-white leading-[1.04]">
                Your style.
                <br />
                <span className="text-neutral-400">Your audience.</span>
                <br />
                Your earnings.
              </h1>

              <p className="text-sm text-neutral-400 max-w-lg leading-relaxed">
                Partner with Amayaar. Share our oversized streetwear fits, give your audience an exclusive discount code, and earn{' '}
                <span className="text-white font-medium">10% commission</span> on every qualifying order.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Link
                  to="/pages/creator-application"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black px-6 py-3 text-xs font-bold hover:bg-neutral-200 transition"
                >
                  Apply as a Creator
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/creator/login"
                  className="inline-flex items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 px-6 py-3 text-xs font-semibold text-neutral-200 hover:border-neutral-700 hover:text-white transition"
                >
                  Creator Sign In
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-neutral-800/80">
                <div>
                  <p className="text-lg sm:text-xl font-bold text-white">10%</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Starting commission</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-bold text-white">30 days</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Cookie window</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-bold text-white">₹500</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Min payout</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-bold text-white">₹0</p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Joining fee</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative rounded-xl overflow-hidden bg-neutral-900 aspect-[4/5] max-w-md mx-auto lg:ml-auto">
                <img
                  src="/Streetwear Model in Oversized Hoodie.png"
                  alt="Amayaar Streetwear Lookbook"
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs">
                  <span className="font-medium text-white">Heavyweight &amp; Oversized Drops</span>
                  <span className="text-neutral-300">2026 Roster</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Creator Tiers & Earnings */}
      <section className="border-b border-neutral-800/80 py-14 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* Section header — editorial, left-aligned */}
          <div className="mb-10 max-w-xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-600 mb-2">
              Tiers &amp; Earnings
            </p>
            <h2 className="text-2xl sm:text-[32px] font-bold tracking-tight text-white leading-tight">
              Grow your income with every drop.
            </h2>
            <p className="text-xs text-neutral-500 mt-2 leading-relaxed">
              Slide to any volume and see what you take home — paid to your bank or UPI once you hit ₹500.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border border-neutral-800/80 rounded-xl overflow-hidden">

            {/* LEFT — Tier list */}
            <div className="lg:col-span-7 divide-y divide-neutral-800/60 bg-[#0f0f0f]">
              {TIERS.map((tier) => {
                const isActive = currentTier.name === tier.name;
                return (
                  <button
                    key={tier.name}
                    type="button"
                    onClick={() => setOrdersReferred(tier.orders)}
                    className={`w-full text-left px-6 py-5 flex items-start sm:items-center justify-between gap-4 transition-colors cursor-pointer group ${
                      isActive ? 'bg-white/[0.045]' : 'hover:bg-white/[0.018]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Active indicator bar */}
                      <span
                        className={`mt-1.5 h-3 w-[3px] rounded-full shrink-0 transition-colors ${
                          isActive ? 'bg-amber-400' : 'bg-neutral-800 group-hover:bg-neutral-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-white">{tier.name}</span>
                          <span className="text-[11px] text-neutral-500 font-mono">{tier.range}</span>
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">{tier.perks}</p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={`text-base font-bold tabular-nums ${
                          isActive ? 'text-amber-400' : 'text-neutral-600 group-hover:text-neutral-400'
                        }`}
                      >
                        {tier.rate}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* RIGHT — Estimator (flush, no card border) */}
            <div className="lg:col-span-5 bg-[#111] border-t lg:border-t-0 lg:border-l border-neutral-800/60 flex flex-col p-6 sm:p-7 gap-6">

              {/* Slider block */}
              <div>
                <div className="flex items-end justify-between mb-4">
                  <p className="text-[11px] text-neutral-500 uppercase tracking-widest">Orders / month</p>
                  <p className="text-3xl font-bold text-white tabular-nums leading-none">{ordersReferred}</p>
                </div>

                {/* Custom styled range slider */}
                <div className="relative">
                  <input
                    type="range"
                    min="10"
                    max="300"
                    step="5"
                    value={ordersReferred}
                    onChange={(e) => setOrdersReferred(Number(e.target.value))}
                    className="w-full h-[3px] bg-neutral-800 rounded-full appearance-none cursor-pointer accent-amber-400"
                    style={{ accentColor: '#f59e0b' }}
                  />
                  <div className="flex justify-between text-[10px] text-neutral-700 mt-2 tabular-nums">
                    <span>10</span>
                    <span>100</span>
                    <span>200</span>
                    <span>300+</span>
                  </div>
                </div>
              </div>

              {/* Computed stats — 3 stacked rows */}
              <div className="flex-1 space-y-0 divide-y divide-neutral-800/60">
                <div className="py-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] text-neutral-600 uppercase tracking-wider">Your tier</p>
                    <p className="text-sm font-semibold text-white mt-0.5">{currentTier.name}</p>
                  </div>
                  <span className="text-xs text-neutral-500">{currentTier.range}</span>
                </div>
                <div className="py-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] text-neutral-600 uppercase tracking-wider">Attributed sales</p>
                    <p className="text-sm font-semibold text-white mt-0.5">₹{estimatedSales.toLocaleString('en-IN')}</p>
                  </div>
                  <span className="text-[10px] text-neutral-600">avg ₹1,900/order</span>
                </div>
                <div className="py-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] text-neutral-600 uppercase tracking-wider">Monthly payout</p>
                    <p className="text-[28px] font-bold text-amber-400 tabular-nums leading-none mt-0.5">
                      ₹{estimatedEarnings.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <span className="text-[10px] text-neutral-600">{currentTier.rate} cut</span>
                </div>
              </div>

              {/* CTA */}
              <Link
                to="/pages/creator-application"
                className="w-full inline-flex items-center justify-center gap-2 bg-white text-black rounded-lg px-5 py-3 text-xs font-bold hover:bg-neutral-200 transition"
              >
                Apply as {currentTier.name}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

          </div>

          {/* Footer note */}
          <p className="text-[11px] text-neutral-700 mt-4">
            Estimates based on ₹1,900 average order value. Actual earnings vary. Paid direct to bank / UPI.
          </p>

        </div>
      </section>

      {/* How It Works */}
      <section className="border-b border-neutral-800/80 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
              How it works
            </p>
            <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-white mt-1">
              From application to payout
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="border-t border-neutral-800 pt-4 space-y-1.5">
                <span className="text-[11px] font-mono text-neutral-500">{item.step}</span>
                <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ + Bottom CTA */}
      <section className="py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
              FAQ
            </p>
            <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-white mt-1">
              Common questions
            </h2>
          </div>

          <div className="divide-y divide-neutral-800/80 border-y border-neutral-800/80">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-white">{faq.q}</span>
                    {isOpen ? (
                      <Minus className="h-4 w-4 text-neutral-400 shrink-0" />
                    ) : (
                      <Plus className="h-4 w-4 text-neutral-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="text-xs text-neutral-400 mt-2.5 leading-relaxed pr-6">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-10 rounded-xl border border-neutral-800/80 bg-[#111] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-white">Ready to collaborate?</h3>
              <p className="text-xs text-neutral-400 mt-1">
                Submit your profile in under two minutes — no joining fee.
              </p>
            </div>
            <Link
              to="/pages/creator-application"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-white text-black px-5 py-2.5 text-xs font-bold hover:bg-neutral-200 transition shrink-0"
            >
              Apply Now
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
