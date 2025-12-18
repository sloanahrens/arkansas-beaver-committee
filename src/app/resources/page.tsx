import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Resources | Arkansas Beaver Committee",
  description:
    "Educational materials, research, and resources about beaver conservation and coexistence in Arkansas.",
};

const resources = [
  {
    category: "Educational Materials",
    items: [
      {
        title: "Beaver Ecology Basics",
        description: "An introduction to beaver biology, behavior, and ecological role.",
        type: "PDF Guide",
      },
      {
        title: "Living With Beavers Handbook",
        description:
          "Comprehensive guide for landowners on coexistence strategies and solutions.",
        type: "PDF Guide",
      },
      {
        title: "Flow Device Installation Guide",
        description: "Step-by-step instructions for installing pond levelers and culvert protectors.",
        type: "Technical Guide",
      },
    ],
  },
  {
    category: "For Educators",
    items: [
      {
        title: "Beaver Classroom Kit",
        description:
          "Lesson plans and activities for teaching K-12 students about beavers and wetland ecology.",
        type: "Curriculum",
      },
      {
        title: "Beaver Presentation Slides",
        description: "Ready-to-use presentation for community groups and classrooms.",
        type: "Presentation",
      },
    ],
  },
];

const externalLinks = [
  {
    title: "The Beaver Institute",
    url: "https://www.beaverinstitute.org",
    description:
      "National nonprofit promoting beaver conservation and providing technical assistance.",
  },
  {
    title: "Arkansas Game & Fish Commission",
    url: "https://www.agfc.com",
    description: "State wildlife agency with information on Arkansas beaver populations.",
  },
  {
    title: "Beaver Solutions",
    url: "https://www.beaversolutions.com",
    description: "Resources on humane beaver management and flow device installation.",
  },
];

export default function ResourcesPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--forest-green)] text-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl font-bold sm:text-5xl">Resources</h1>
          <p className="mt-4 text-xl text-white/80 max-w-3xl">
            Educational materials, guides, and links to help you learn about and
            coexist with beavers.
          </p>
        </div>
      </section>

      {/* Educational Materials */}
      <section id="education" className="py-16 bg-white scroll-mt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)]">
            Educational Materials
          </h2>
          <p className="mt-4 text-lg text-gray-600">
            Download free guides and educational resources.
          </p>

          <div className="mt-12 space-y-12">
            {resources.map((section) => (
              <div key={section.category}>
                <h3 className="text-xl font-semibold text-[var(--bark-brown)]">
                  {section.category}
                </h3>
                <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {section.items.map((item) => (
                    <div
                      key={item.title}
                      className="border-2 border-gray-100 rounded-xl p-6 hover:border-[var(--forest-green)] transition-colors"
                    >
                      <span className="inline-block px-3 py-1 text-xs font-medium bg-[var(--cream)] text-[var(--forest-green)] rounded-full">
                        {item.type}
                      </span>
                      <h4 className="mt-4 text-lg font-semibold text-[var(--bark-brown)]">
                        {item.title}
                      </h4>
                      <p className="mt-2 text-gray-600 text-sm">{item.description}</p>
                      <button className="mt-4 text-[var(--forest-green)] font-medium text-sm hover:underline">
                        Coming Soon
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Success Stories */}
      <section id="stories" className="py-16 bg-[var(--cream)] scroll-mt-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)]">
            Success Stories
          </h2>
          <p className="mt-4 text-lg text-gray-600">
            Real examples of successful beaver coexistence in Arkansas.
          </p>

          <div className="mt-12 bg-white rounded-2xl p-8 shadow-sm">
            <p className="text-lg text-gray-600 italic">
              We&apos;re currently collecting success stories from Arkansas
              landowners who have found ways to coexist with beavers. If you have
              a story to share, please{" "}
              <Link href="/contact" className="text-[var(--forest-green)] hover:underline">
                contact us
              </Link>
              !
            </p>
          </div>
        </div>
      </section>

      {/* External Links */}
      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-[var(--forest-green)]">
            Helpful Links
          </h2>
          <p className="mt-4 text-lg text-gray-600">
            Other organizations and resources for beaver information.
          </p>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {externalLinks.map((link) => (
              <a
                key={link.title}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block border-2 border-gray-100 rounded-xl p-6 hover:border-[var(--forest-green)] hover:shadow-lg transition-all"
              >
                <h3 className="text-lg font-semibold text-[var(--bark-brown)] group-hover:text-[var(--forest-green)]">
                  {link.title}
                </h3>
                <p className="mt-2 text-gray-600 text-sm">{link.description}</p>
                <span className="mt-4 inline-flex items-center text-[var(--forest-green)] text-sm font-medium">
                  Visit site
                  <svg
                    className="ml-1 h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                  </svg>
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
