import Link from 'next/link';

const services = [
  {
    title: 'Technical Assistance',
    description:
      'Free consultations for landowners experiencing beaver-related challenges. We help you find solutions that work for both you and the beavers.',
    href: '/get-help#technical',
    icon: '🔧',
  },
  {
    title: 'Flow Devices',
    description:
      'Learn about pond levelers and culvert protectors—humane devices that control water levels while allowing beavers to stay.',
    href: '/get-help#flow-devices',
    icon: '🚰',
  },
  {
    title: 'Tree Protection',
    description:
      'Simple, effective methods to protect valuable trees from beaver activity while maintaining healthy beaver populations.',
    href: '/get-help#tree-protection',
    icon: '🌳',
  },
  {
    title: 'Educational Programs',
    description:
      'Presentations and workshops for schools, civic groups, and land management agencies about beaver ecology and coexistence.',
    href: '/resources#education',
    icon: '📚',
  },
];

export default function ServicesSection() {
  return (
    <section className="py-20 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-[var(--forest-green)] sm:text-4xl">
            How We Can Help
          </h2>
          <p className="mt-4 text-lg text-gray-600">
            The Arkansas Beaver Committee provides resources and support for landowners,
            communities, and agencies working to coexist with beavers.
          </p>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2">
          {services.map((service) => (
            <Link
              key={service.title}
              href={service.href}
              className="group block rounded-2xl border-2 border-gray-100 p-8 hover:border-[var(--forest-green)] hover:shadow-lg transition-all"
            >
              <span className="text-4xl">{service.icon}</span>
              <h3 className="mt-4 text-xl font-semibold text-[var(--bark-brown)] group-hover:text-[var(--forest-green)]">
                {service.title}
              </h3>
              <p className="mt-2 text-gray-600">{service.description}</p>
              <span className="mt-4 inline-flex items-center text-[var(--forest-green)] font-medium">
                Learn more
                <svg className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
