import Link from 'next/link';

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-forest-800/15 bg-mist/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm text-ink-muted sm:flex-row sm:items-end sm:justify-between sm:px-8">
        <div className="space-y-2">
          <p className="font-[family-name:var(--font-fraunces)] text-lg text-ink">WildWindow</p>
          <p>Working name · Beta regions: Scotland &amp; Sindh</p>
          <p>© {year} WildWindow</p>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/no-pin" className="transition-colors hover:text-forest-600">
            No-Pin Promise
          </Link>
          <Link href="/privacy" className="transition-colors hover:text-forest-600">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-forest-600">
            Terms
          </Link>
          <Link href="/attributions" className="transition-colors hover:text-forest-600">
            Attributions
          </Link>
          <Link href="/waitlist" className="transition-colors hover:text-forest-600">
            Waitlist
          </Link>
          <a
            href="https://arsalandev.studio"
            className="transition-colors hover:text-forest-600"
            rel="noopener noreferrer"
          >
            Built by Arsalan Arshad
          </a>
        </div>
      </div>
    </footer>
  );
}
