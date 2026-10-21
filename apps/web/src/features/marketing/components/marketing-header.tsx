'use client';

import { ArrowUpRight, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { CueMark } from '../../../brand/cue-mark';
import { routes } from '../../../lib/routes/routes';
import { EASE_OUT, gsap, prefersReducedMotion, useGSAP } from '../motion/gsap';
import { Magnetic } from '../motion/magnetic';
import { useLenis } from '../motion/smooth-scroll';
import { PRODUCT_NAME } from '../content/product-claims';

export const MARKETING_NAV = [
  { href: routes.product, label: 'Product' },
  { href: routes.useCases, label: 'Use cases' },
  { href: routes.howItWorks, label: 'How it works' },
  { href: routes.trust, label: 'Trust' },
  { href: routes.faq, label: 'FAQ' },
] as const;

export function MarketingHeader() {
  const pathname = usePathname();
  const lenis = useLenis();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      setHidden(y > 320 && y > last + 4);
      if (y < last - 4) setHidden(false);
      last = y;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (open) lenis?.stop();
    else lenis?.start();
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, lenis]);

  useGSAP(
    () => {
      if (!open || !overlayRef.current || prefersReducedMotion()) return;
      gsap.from(overlayRef.current.querySelectorAll('[data-menu-item]'), {
        yPercent: 120,
        duration: 0.9,
        ease: EASE_OUT,
        stagger: 0.05,
      });
    },
    { dependencies: [open], scope: overlayRef },
  );

  return (
    <header className="mk-header" data-scrolled={scrolled} data-hidden={hidden && !open}>
      <div className="mk-container mk-header__bar flex items-center gap-6">
        <Link href={routes.home} className="mk-logo" aria-label={`${PRODUCT_NAME} home`}>
          <CueMark className="size-8" />
          <span>{PRODUCT_NAME}</span>
        </Link>

        <nav aria-label="Marketing" className="mk-nav hidden lg:flex">
          {MARKETING_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="mk-nav__link"
              aria-current={pathname === item.href ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="relative z-[2] ml-auto flex items-center gap-2">
          <Link href={routes.login} className="mk-link-quiet">
            Sign in
          </Link>
          <Magnetic>
            <Link
              href={routes.register}
              className="mk-btn mk-btn--light mk-btn--sm hidden sm:inline-flex"
            >
              Get started
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </Magnetic>
          <button
            type="button"
            className="mk-icon-btn lg:hidden"
            aria-expanded={open}
            aria-controls="marketing-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <div ref={overlayRef} id="marketing-menu" className="mk-menu lg:hidden">
          <nav aria-label="Marketing mobile" className="mk-container flex flex-col gap-1 pt-28">
            {MARKETING_NAV.map((item, index) => (
              <span key={item.href} className="overflow-hidden">
                <Link href={item.href} className="mk-menu__link" data-menu-item>
                  <span className="mk-menu__index">{String(index + 1).padStart(2, '0')}</span>
                  {item.label}
                </Link>
              </span>
            ))}
            <span className="mt-10 overflow-hidden">
              <Link href={routes.register} className="mk-btn mk-btn--brand" data-menu-item>
                Create your account
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </span>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
