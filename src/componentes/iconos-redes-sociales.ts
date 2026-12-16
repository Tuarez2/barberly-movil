import { createLucideIcon } from 'lucide-react-native';

export const iconosRedesSociales = {
  instagram: createLucideIcon('Instagram', [
    ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '5', key: 'marco' }],
    ['circle', { cx: '12', cy: '12', r: '4', key: 'lente' }],
    ['path', { d: 'M17.5 6.5h.01', key: 'punto' }],
  ]),
  facebook: createLucideIcon('Facebook', [
    [
      'path',
      {
        d: 'M15 22v-9h3l.5-4H15V7c0-1.1.3-2 2-2h2V1h-3c-3 0-5 2-5 5v3H8v4h3v9z',
        fill: 'currentColor',
        stroke: 'none',
        key: 'marca',
      },
    ],
  ]),
  tiktok: createLucideIcon('TikTok', [
    [
      'path',
      {
        d: 'M14 3h3a5 5 0 0 0 5 5v3a8 8 0 0 1-5-1.7V16a5.5 5.5 0 1 1-5.5-5.5v3a2.5 2.5 0 1 0 2.5 2.5z',
        fill: 'currentColor',
        stroke: 'none',
        key: 'marca',
      },
    ],
  ]),
  youtube: createLucideIcon('YouTube', [
    ['rect', { x: '2', y: '5', width: '20', height: '14', rx: '4', key: 'marco' }],
    ['path', { d: 'm10 9 5 3-5 3z', fill: 'currentColor', stroke: 'none', key: 'play' }],
  ]),
};
