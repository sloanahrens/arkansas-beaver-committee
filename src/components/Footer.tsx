import Link from 'next/link';

const footerLinks = {
  learnMore: [
    { name: 'Why Beavers Matter', href: '/about-beavers' },
    { name: 'Beaver Ecology', href: '/about-beavers#ecology' },
    { name: 'Success Stories', href: '/resources#stories' },
  ],
  getInvolved: [
    { name: 'Volunteer', href: '/contact#volunteer' },
    { name: 'Donate', href: '/donate' },
    { name: 'Partner With Us', href: '/contact#partner' },
  ],
  resources: [
    { name: 'Landowner Guide', href: '/get-help' },
    { name: 'Educational Materials', href: '/resources' },
    { name: 'Contact Us', href: '/contact' },
  ],
};

export default function Footer() {
  return (
    <footer className="bg-[var(--bark-brown)] text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="col-span-1">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-3xl">🦫</span>
              <span className="text-lg font-bold">Arkansas Beaver Committee</span>
            </Link>
            <p className="mt-4 text-sm text-white/70">
              Working to restore ecological balance across Arkansas through beaver conservation and coexistence.
            </p>
          </div>

          {/* Learn More */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--golden)]">
              Learn More
            </h3>
            <ul className="mt-4 space-y-2">
              {footerLinks.learnMore.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Get Involved */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--golden)]">
              Get Involved
            </h3>
            <ul className="mt-4 space-y-2">
              {footerLinks.getInvolved.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--golden)]">
              Resources
            </h3>
            <ul className="mt-4 space-y-2">
              {footerLinks.resources.map((link) => (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-12 border-t border-white/10 pt-8">
          <p className="text-center text-sm text-white/50">
            &copy; {new Date().getFullYear()} Arkansas Beaver Committee. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
