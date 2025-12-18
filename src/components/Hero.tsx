import Link from 'next/link';

export default function Hero() {
  return (
    <section className="relative bg-[var(--teal)] text-white overflow-hidden">
      {/* Background pattern */}
      <div className="absolute inset-0 opacity-10">
        <svg className="h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <pattern id="waves" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M0 10 Q5 5, 10 10 T20 10" fill="none" stroke="currentColor" strokeWidth="0.5" />
          </pattern>
          <rect x="0" y="0" width="100%" height="100%" fill="url(#waves)" />
        </svg>
      </div>

      <div className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32 lg:px-8">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            Restoring Arkansas&apos;s Waterways with Nature&apos;s Engineers
          </h1>
          <p className="mt-6 text-xl text-white/90 leading-relaxed">
            Beavers are keystone species that create vital wetland habitats, improve water quality,
            and help communities become more resilient to drought and flooding. The Arkansas Beaver
            Committee works to promote beaver conservation and help landowners coexist with these
            remarkable ecosystem engineers.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4">
            <Link
              href="/about-beavers"
              className="rounded-full bg-[var(--golden)] px-8 py-4 text-center text-lg font-semibold text-[var(--bark-brown)] shadow-lg hover:bg-[var(--golden-dark)] transition-colors"
            >
              Why Beavers Matter
            </Link>
            <Link
              href="/get-help"
              className="rounded-full bg-white/10 px-8 py-4 text-center text-lg font-semibold text-white border-2 border-white/30 hover:bg-white/20 transition-colors"
            >
              Get Help With Beavers
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
