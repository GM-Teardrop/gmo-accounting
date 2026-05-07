"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, List, ShoppingCart, Package, Settings, Database, FileBarChart, CalendarRange, Map, Percent, Banknote, UserX, StickyNote, Users } from "lucide-react";

interface NavLink {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}

interface NavSection {
  title?: string;
  links: NavLink[];
}

const sections: NavSection[] = [
  {
    links: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    title: "Data Sources",
    links: [
      { href: "/transactions", label: "Payment Gateway", icon: List },
      { href: "/retohub-api", label: "Retohub API", icon: ShoppingCart },
      { href: "/retohub-withdraws", label: "Retohub Withdraws", icon: Banknote },
      { href: "/retohub-vendor", label: "Retohub Vendor", icon: Package },
      { href: "/memos", label: "Memos", icon: StickyNote },
    ],
  },
  {
    title: "Reports",
    links: [
      { href: "/reports/sales-breakdown", label: "Reto Sale Breakdown", icon: FileBarChart },
      { href: "/reports/monthly-summary", label: "Monthly Summary", icon: CalendarRange },
    ],
  },
  {
    title: "Settings",
    links: [
      { href: "/settings/project-mappings", label: "Project Mappings", icon: Map },
      { href: "/settings/partner-shares", label: "Partner Shares", icon: Percent },
      { href: "/settings/partner-mappings", label: "Partner Mappings", icon: Users },
      { href: "/settings/vendor-exclude-partners", label: "Vendor Excludes", icon: UserX },
      { href: "/settings", label: "Connection", icon: Settings },
    ],
  },
];

export function Nav() {
  const pathname = usePathname();

  if (pathname === "/setup") return null;

  return (
    <aside className="fixed inset-y-0 left-0 w-56 bg-gray-900 border-r border-gray-800 flex flex-col">
      <div className="p-4 border-b border-gray-800">
        <h1 className="text-lg font-bold text-white">GMO Accounting</h1>
        <p className="text-xs text-gray-500 mt-0.5">Payment Reports</p>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {sections.map((section, i) => (
          <div key={i}>
            {section.title && (
              <div className="px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-600">
                {section.title}
              </div>
            )}
            {section.links.length === 0 && section.title && (
              <div className="px-3 py-1.5 text-xs text-gray-700 italic">No reports yet</div>
            )}
            {section.links.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                    active
                      ? "bg-blue-600/20 text-blue-400"
                      : "text-gray-400 hover:text-gray-200 hover:bg-gray-800"
                  }`}
                >
                  <Icon size={18} />
                  {label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}
