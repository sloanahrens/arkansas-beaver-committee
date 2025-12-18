import Link from 'next/link';

export default function CTASection() {
  return (
    <section className="py-20 bg-[var(--deep-blue)] text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold sm:text-4xl">
            Help Us Protect Arkansas&apos;s Beavers
          </h2>
          <p className="mt-4 text-lg text-white/80">
            Whether you&apos;re a landowner dealing with beaver activity, a conservation enthusiast,
            or simply someone who cares about Arkansas&apos;s natural heritage, there are many ways
            to get involved with the Arkansas Beaver Committee.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/donate"
              className="rounded-full bg-[var(--golden)] px-8 py-4 text-lg font-semibold text-[var(--bark-brown)] shadow-lg hover:bg-[var(--golden-dark)] transition-colors"
            >
              Make a Donation
            </Link>
            <Link
              href="/contact#volunteer"
              className="rounded-full bg-white/10 px-8 py-4 text-lg font-semibold text-white border-2 border-white/30 hover:bg-white/20 transition-colors"
            >
              Volunteer With Us
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
