import { ArrowLeft, Mail, Clock, Globe } from 'lucide-react';
import { Logo } from './Logo';
import type { PublicPage } from '../lib/types';

export type InfoPageKind = 'terms' | 'privacy' | 'refunds' | 'delivery' | 'contact';

interface LegalPageProps {
  page: InfoPageKind;
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: () => void;
}

const META: Record<InfoPageKind, { title: string; updated: string; summary: string }> = {
  terms: {
    title: 'Terms & Conditions',
    updated: 'Effective December 24, 2026',
    summary:
      'Please read these terms carefully before using Taskora (taskora.in). By creating an account or subscribing to a plan, you agree to these terms.',
  },
  privacy: {
    title: 'Privacy Policy',
    updated: 'Effective December 24, 2026',
    summary:
      'How Taskora (taskora.in) collects, protects, and lets you manage or remove your account details, time records, and payment receipts.',
  },
  refunds: {
    title: 'Cancellation & Refund Policy',
    updated: 'Effective December 24, 2026',
    summary:
      'Clear cancellation terms and Razorpay refund timelines for monthly subscriptions on taskora.in.',
  },
  delivery: {
    title: 'Digital Delivery Policy',
    updated: 'Effective December 24, 2026',
    summary:
      'Taskora is an online software service. Here is how access is delivered after your payment is confirmed — no physical shipping is involved.',
  },
  contact: {
    title: 'Contact Us',
    updated: 'Support hours: Mon–Sat, 10:00 AM – 6:00 PM IST',
    summary:
      'Questions about your account, billing, cancellations, or Razorpay payments on taskora.in? Reach our team directly below.',
  },
};

export function LegalPage({ page, onNavigate, onOpenAuth }: LegalPageProps) {
  const info = META[page];

  const navItems: { id: InfoPageKind; label: string }[] = [
    { id: 'terms', label: 'Terms' },
    { id: 'privacy', label: 'Privacy' },
    { id: 'refunds', label: 'Refunds' },
    { id: 'delivery', label: 'Delivery' },
    { id: 'contact', label: 'Contact' },
  ];

  return (
    <div className="min-h-screen bg-white text-[#14161D] flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6E7EE]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="cursor-pointer whitespace-nowrap shrink-0 flex items-center"
            aria-label="Taskora Home"
          >
            <Logo size="md" />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#525766]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`hover:text-[#14161D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  page === item.id
                    ? 'text-[#14161D] underline underline-offset-8 decoration-[#5B3FF6] decoration-2'
                    : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2 text-sm font-medium text-white bg-[#14161D] rounded-lg hover:bg-[#262936] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open workspace
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-12 md:py-16">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-2 text-sm text-[#525766] hover:text-[#14161D] mb-8 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to taskora.in
        </button>

        <p className="text-xs font-medium text-[#6E7485] mb-3">
          {page === 'contact' ? 'Support' : 'Legal'} · {info.updated}
        </p>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#14161D] mb-4">
          {info.title}
        </h1>
        <p className="text-base text-[#525766] leading-relaxed pb-8 border-b border-[#E6E7EE]">
          {info.summary}
        </p>

        {page === 'terms' && (
          <div className="space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Acceptance of Terms</h2>
              <p>
                Taskora (accessible at <strong>taskora.in</strong>) provides an online focus timer, time-tracking,
                Focus Debt tracking, and freelancer earnings workspace. By creating an account or purchasing a plan,
                you agree to these Terms &amp; Conditions.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. Your Account</h2>
              <p>
                You may sign in using your Google account or your email address and password. Please keep your login
                details private and verify your email address before saving personal workspace records.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Plans &amp; Razorpay Payments</h2>
              <p>
                Taskora offers simple monthly subscriptions priced in Indian Rupees (INR):{' '}
                <strong>Starter (₹50/month)</strong> and <strong>Pro (₹99/month)</strong>. All payments on{' '}
                <strong>taskora.in</strong> are processed securely through <strong>Razorpay</strong> using UPI,
                credit or debit cards, netbanking, or supported wallets. Taskora does not see or store your card
                number, CVV, UPI PIN, or banking password.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">4. Ownership &amp; Acceptable Use</h2>
              <p>
                Everything you enter in Taskora — including projects, notes, work sessions, and hourly rates — belongs
                to you. You agree to use the service lawfully and not attempt to access another customer&apos;s
                account or disrupt the service.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">5. Earnings Estimates</h2>
              <p>
                Project totals and earnings shown inside Taskora help freelancers plan and review billable work. They
                are not formal tax or accounting advice; please confirm final invoices with your accountant.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">6. Governing Law &amp; Contact</h2>
              <p>
                These terms are governed by the laws of India. Questions may be emailed to{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">
                  support@taskora.in
                </a>
                .
              </p>
            </section>
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Information We Collect</h2>
              <p>We collect only the details needed to run your Taskora workspace:</p>
              <ul className="list-disc pl-5 space-y-1.5 text-[#525766]">
                <li>Your name and email address when you create or sign into your account.</li>
                <li>The projects, hourly rates, currency preference (default INR), Focus Debt totals, and work sessions you save.</li>
                <li>Basic payment confirmation details from Razorpay (such as receipt number, plan name, payment status, and billing date) — never your card number, CVV, or bank password.</li>
              </ul>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. Private &amp; Personal Workspace</h2>
              <p>
                Your profile, email address, projects, and logged hours are private to your account. Other Taskora
                users cannot view or access your records.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Smooth Timer Continuity</h2>
              <p>
                We store minimal timer preferences in your browser so your active focus countdown stays accurate even
                if you close or refresh a tab. We do not sell your information or run third-party advertising trackers.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">4. Payment Security via Razorpay</h2>
              <p>
                Payments on <strong>taskora.in</strong> are handled by <strong>Razorpay</strong> under strict
                industry security standards and applicable Reserve Bank of India guidelines.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">5. Download or Delete Your Data</h2>
              <p>
                You can download your work history anytime from Settings. To permanently delete your account and saved
                data, write to{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">
                  support@taskora.in
                </a>{' '}
                from your registered email address.
              </p>
            </section>
          </div>
        )}

        {page === 'refunds' && (
          <div className="space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Subscription Cancellations</h2>
              <p>
                You may cancel your <strong>Starter (₹50/month)</strong> or <strong>Pro (₹99/month)</strong>{' '}
                subscription on <strong>taskora.in</strong> at any time before the next renewal date. You keep full
                access through the end of the period you already paid for, and you will not be charged again.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. 7-Day Refund Window</h2>
              <p>
                First-time subscribers on <strong>taskora.in</strong> are eligible for a full refund if requested
                within <strong>7 calendar days</strong> of the initial payment. Accidental duplicate payments are
                always refunded in full once verified.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Razorpay Refund Timeline</h2>
              <p>
                Approved refunds for payments completed through <strong>Razorpay</strong> (UPI, credit/debit cards,
                netbanking, or wallets) are sent directly back to the <strong>original payment method</strong>.
                Settlement normally takes <strong>5 to 7 business days</strong>, depending on your bank or UPI
                provider.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">4. How to Request a Cancellation or Refund</h2>
              <p>
                Email{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">
                  support@taskora.in
                </a>{' '}
                with your registered Taskora email address and your Razorpay payment receipt reference. We reply
                within 2 business days and share your refund confirmation once initiated.
              </p>
            </section>
          </div>
        )}

        {page === 'delivery' && (
          <div className="space-y-8 pt-8 text-[15px] leading-relaxed text-[#383C47]">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">1. Digital Service Only</h2>
              <p>
                Taskora (<strong>taskora.in</strong>) is an online software application. No physical goods are shipped
                and there are no shipping or courier charges.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">2. Instant Access After Payment</h2>
              <p>
                As soon as Razorpay confirms your payment for the Starter (₹50/month) or Pro (₹99/month) plan, your
                Taskora account reflects your subscription immediately — typically within seconds — and a receipt is
                emailed to your registered address.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-[#14161D]">3. Delayed Bank or UPI Confirmations</h2>
              <p>
                If a bank or UPI payment takes longer than usual to confirm, your order shows as processing until the
                payment settles. If access is not active within 24 hours of a completed debit, write to{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">
                  support@taskora.in
                </a>{' '}
                with your payment receipt and we will resolve it promptly.
              </p>
            </section>
          </div>
        )}

        {page === 'contact' && (
          <div className="space-y-8 pt-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#F8F8FA] border border-[#E6E7EE] rounded-2xl p-6">
                <Mail className="w-5 h-5 text-[#5B3FF6] mb-3" />
                <h2 className="text-sm font-semibold text-[#14161D] mb-1">Email support</h2>
                <a
                  href="mailto:support@taskora.in"
                  className="text-sm text-[#5B3FF6] hover:underline break-all"
                >
                  support@taskora.in
                </a>
              </div>

              <div className="bg-[#F8F8FA] border border-[#E6E7EE] rounded-2xl p-6">
                <Clock className="w-5 h-5 text-[#5B3FF6] mb-3" />
                <h2 className="text-sm font-semibold text-[#14161D] mb-1">Response time</h2>
                <p className="text-sm text-[#525766]">Within 1–2 business days (Mon–Sat, IST)</p>
              </div>

              <div className="bg-[#F8F8FA] border border-[#E6E7EE] rounded-2xl p-6">
                <Globe className="w-5 h-5 text-[#5B3FF6] mb-3" />
                <h2 className="text-sm font-semibold text-[#14161D] mb-1">Website</h2>
                <p className="text-sm text-[#525766]">taskora.in · India</p>
              </div>
            </div>

            <div className="bg-white border border-[#E6E7EE] rounded-2xl p-6 sm:p-8 space-y-3 text-[15px] text-[#383C47] leading-relaxed">
              <h2 className="text-lg font-semibold text-[#14161D]">Billing &amp; Refund Inquiries</h2>
              <p>
                For help with a payment, cancellation, or refund on <strong>taskora.in</strong>, please email{' '}
                <a href="mailto:support@taskora.in" className="text-[#5B3FF6] underline underline-offset-4">
                  support@taskora.in
                </a>{' '}
                and include your registered email address along with the Razorpay payment reference from your receipt.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-3 text-xs text-[#525766]">
                <button
                  type="button"
                  onClick={() => onNavigate('refunds')}
                  className="text-[#5B3FF6] hover:underline cursor-pointer"
                >
                  Cancellation &amp; Refund Policy
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('delivery')}
                  className="text-[#5B3FF6] hover:underline cursor-pointer"
                >
                  Digital Delivery Policy
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('terms')}
                  className="text-[#5B3FF6] hover:underline cursor-pointer"
                >
                  Terms &amp; Conditions
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-[#E6E7EE] bg-[#F8F8FA]">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6E7485]">
          <span>© 2026 Taskora · taskora.in</span>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#14161D] cursor-pointer">
              Terms &amp; Conditions
            </button>
            <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#14161D] cursor-pointer">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigate('refunds')} className="hover:text-[#14161D] cursor-pointer">
              Cancellation &amp; Refund
            </button>
            <button type="button" onClick={() => onNavigate('delivery')} className="hover:text-[#14161D] cursor-pointer">
              Digital Delivery
            </button>
            <button type="button" onClick={() => onNavigate('contact')} className="hover:text-[#14161D] cursor-pointer">
              Contact Us
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
