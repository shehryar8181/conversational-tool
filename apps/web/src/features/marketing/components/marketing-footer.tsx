import Link from 'next/link';

import { CueMark } from '../../../brand/cue-mark';
import { routes } from '../../../lib/routes/routes';
import { PRODUCT_NAME, productDescriptor, productTagline } from '../content/product-claims';

const columns = [
  {
    title: 'Product',
    links: [
      { href: routes.product, label: 'Capabilities' },
      { href: routes.useCases, label: 'Use cases' },
      { href: routes.howItWorks, label: 'How it works' },
    ],
  },
  {
    title: 'Trust',
    links: [
      { href: routes.trust, label: 'Privacy & control' },
      { href: routes.faq, label: 'FAQ' },
    ],
  },
  {
    title: 'Account',
    links: [
      { href: routes.register, label: 'Create account' },
      { href: routes.login, label: 'Sign in' },
    ],
  },
] as const;

export function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <div className="mk-container">
        <div className="grid gap-12 border-b border-white/8 pb-16 md:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div className="max-w-sm">
            <Link href={routes.home} className="mk-logo" aria-label={`${PRODUCT_NAME} home`}>
              <CueMark className="size-8" />
              <span>{PRODUCT_NAME}</span>
            </Link>
            <p className="mt-5 text-[15px] leading-relaxed text-white/55">
              {productDescriptor} for interviews, meetings, client calls, and conversations across
              languages. Suggestions you review, never replies sent for you.
            </p>
          </div>
          {columns.map((column) => (
            <div key={column.title}>
              <p className="mk-kicker">{column.title}</p>
              <ul className="mt-5 grid list-none gap-3 p-0">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="mk-footer__link">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mk-footer__wordmark" aria-hidden="true">
          {productTagline}
        </p>

        <div className="flex flex-col gap-2 border-t border-white/8 py-6 text-xs text-white/40 sm:flex-row sm:justify-between">
          <p>{`© ${new Date().getFullYear()} ${PRODUCT_NAME}. All rights reserved.`}</p>
          <p>No invented customer counts, prices, or compliance badges. Ever.</p>
        </div>
      </div>
    </footer>
  );
}
