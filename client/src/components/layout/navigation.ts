import {
  CalendarClock,
  FileBarChart2,
  IndianRupee,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { GymFeatureFlags, GymFeatureKey } from '@fitledger/shared';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  section: 'core' | 'system';
  feature?: GymFeatureKey;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, section: 'core' },
  { label: 'Members', to: '/members', icon: Users, section: 'core', feature: 'members' },
  { label: 'Expiries', to: '/expiries', icon: CalendarClock, section: 'core', feature: 'expiries' },
  { label: 'Plans', to: '/plans', icon: Layers, section: 'core', feature: 'plans' },
  { label: 'Payments', to: '/payments', icon: IndianRupee, section: 'core', feature: 'payments' },
  { label: 'Reports', to: '/reports', icon: FileBarChart2, section: 'core', feature: 'reports' },
  { label: 'WhatsApp', to: '/whatsapp', icon: MessageSquare, section: 'core', feature: 'whatsapp' },
  { label: 'Settings', to: '/settings', icon: Settings, section: 'system' },
  { label: 'Audit Logs', to: '/audit-logs', icon: ShieldCheck, section: 'system', feature: 'auditLogs' },
];

export function filterEnabledNavItems(
  items: NavItem[],
  enabledFeatures?: GymFeatureFlags | null,
): NavItem[] {
  return items.filter((item) => {
    if (!item.feature) return true;
    return enabledFeatures?.[item.feature] !== false;
  });
}
