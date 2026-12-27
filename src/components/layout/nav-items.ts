import {
  ChartNoAxesColumn,
  FileText,
  House,
  MessageCircle,
  PackageOpen,
  Settings,
  Truck,
  Undo2,
  type LucideIcon,
} from "lucide-react";

import type { PlainMessage } from "@/i18n/translate";

export type NavItem = { href: string; label: PlainMessage; icon: LucideIcon };
export const NAV: NavItem[] = [
  { href: "/overview", label: "Overview", icon: House },
  { href: "/orders", label: "Orders", icon: PackageOpen },
  { href: "/tracking", label: "Deliveries", icon: Truck },
  { href: "/returns", label: "Returns", icon: Undo2 },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/spending", label: "Spending", icon: ChartNoAxesColumn },
  { href: "/assistant", label: "Ask OWNLY AI", icon: MessageCircle },
];
export const SETTINGS: NavItem = { href: "/settings", label: "Settings", icon: Settings };
export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
