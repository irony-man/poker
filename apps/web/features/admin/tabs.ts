import { adminBasePath } from '@/lib/adminHost';

export type AdminTab =
  | 'users'
  | 'content'
  | 'home'
  | 'looks'
  | 'chat'
  | 'legal'
  | 'bots'
  | 'economy'
  | 'sounds'
  | 'cards'
  | 'games'
  | 'hands'
  | 'trophies';

export const ADMIN_TABS: AdminTab[] = [
  'users',
  'content',
  'home',
  'looks',
  'chat',
  'legal',
  'bots',
  'economy',
  'sounds',
  'cards',
  'games',
  'hands',
  'trophies',
];

export const TABS: { id: AdminTab; label: string }[] = [
  { id: 'users', label: 'Users' },
  { id: 'content', label: 'Banner' },
  { id: 'home', label: 'Home page' },
  { id: 'looks', label: 'App looks' },
  { id: 'chat', label: 'Bot chat' },
  { id: 'legal', label: 'Legal' },
  { id: 'bots', label: 'Bot groups' },
  { id: 'economy', label: 'Economy' },
  { id: 'sounds', label: 'Sounds' },
  { id: 'cards', label: 'Cards' },
  { id: 'games', label: 'Live games' },
  { id: 'hands', label: 'Hands' },
  { id: 'trophies', label: 'Trophies' },
];

export const ADMIN_NAV: { label: string; items: { id: AdminTab; label: string }[] }[] = [
  {
    label: 'Players',
    items: [
      { id: 'users', label: 'Users' },
      { id: 'hands', label: 'Hands' },
      { id: 'trophies', label: 'Trophies' },
    ],
  },
  {
    label: 'Site',
    items: [
      { id: 'content', label: 'Banner' },
      { id: 'home', label: 'Home page' },
      { id: 'looks', label: 'App looks' },
      { id: 'chat', label: 'Bot chat' },
      { id: 'legal', label: 'Legal' },
      { id: 'sounds', label: 'Sounds' },
      { id: 'cards', label: 'Cards' },
    ],
  },
  {
    label: 'Tables',
    items: [
      { id: 'bots', label: 'Bot groups' },
      { id: 'economy', label: 'Economy' },
      { id: 'games', label: 'Live games' },
    ],
  },
];

export function parseAdminTab(raw: string | null): AdminTab {
  if (raw && (ADMIN_TABS as string[]).includes(raw)) return raw as AdminTab;
  return 'users';
}

export function adminTabHref(tab: AdminTab): string {
  const base = adminBasePath();
  return tab === 'users' ? base : `${base}?tab=${tab}`;
}

export const MAX_HOME_BLOCKS = 12;
