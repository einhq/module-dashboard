import type { FormField, FormValues } from '@ein/ui/components';
import { shq } from '@ein/ui/lib';
import type { DashboardColor, DashboardLook } from '../lib/api.ts';
import { COLUMN_CHOICES, DEFAULT_COLUMNS } from '../lib/layout.ts';
import { COLOR_NAMES } from './look.ts';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** What is set about a dashboard, in the dialogs that make one and that edit one. */
export const FIELDS: FormField[] = [
  { key: 'title', label: 'Title', type: 'text', required: true, placeholder: 'Kitchen' },
  { key: 'description', label: 'Description', type: 'text', placeholder: 'By the fridge' },
  {
    key: 'color',
    label: 'Colour',
    type: 'select',
    options: (Object.keys(COLOR_NAMES) as DashboardColor[]).map((value) => ({ value, label: COLOR_NAMES[value] })),
    half: true,
  },
  {
    key: 'columns',
    label: 'Columns',
    type: 'select',
    description: 'How finely its cards are sized.',
    options: COLUMN_CHOICES.map((value) => ({ value: String(value), label: `${value} across` })),
    half: true,
  },
  {
    key: 'look',
    label: 'Cards',
    type: 'select',
    options: [
      { value: 'cards', label: 'Apart, with rounded corners' },
      { value: 'hats', label: 'Pieces of the hat tiling, edge to edge' },
    ] satisfies { value: DashboardLook; label: string }[],
  },
  {
    key: 'effects',
    label: 'On the wall',
    type: 'select',
    options: [{ value: 'full', label: 'Glass tiles over the pattern' }, { value: 'light', label: 'Plain tiles, for a slow screen' }],
  },
  { key: 'dimFrom', label: 'Dim from', type: 'text', placeholder: '22:30', description: 'Its wall dims between two times; leave both empty to never dim.', half: true },
  { key: 'dimTo', label: 'until', type: 'text', placeholder: '06:30', half: true },
  { key: 'dimLevel', label: 'Brightness while dimmed', type: 'number', placeholder: '0.35', description: 'From 0.1 to 1.' },
];

/** What a new dashboard starts with. */
export const NEW_VALUES: FormValues = { color: 'mixed', columns: String(DEFAULT_COLUMNS), look: 'cards', effects: 'full' };

/** The command line that sets the dashboard at `path` to `values`. */
export const settingsCommand = (path: string, values: FormValues): string => {
  const from = values.dimFrom?.trim() ?? '';
  const to = values.dimTo?.trim() ?? '';
  if ((from || to) && !(TIME.test(from) && TIME.test(to))) throw new Error('Dimming takes two times as HH:MM, such as 22:30 and 06:30');
  const level = values.dimLevel?.trim() ? Number(values.dimLevel) : undefined;
  if (level !== undefined && !(level >= 0.1 && level <= 1)) throw new Error('The brightness while dimmed is from 0.1 to 1');
  return [
    `dashboard-set ${shq(path)}`,
    `--title ${shq(values.title.trim())}`,
    `--description ${shq(values.description?.trim() ?? '')}`,
    `--color ${shq(values.color)}`,
    `--columns ${shq(values.columns)}`,
    `--look ${shq(values.look)}`,
    `--effects ${shq(values.effects)}`,
    from ? `--dim ${shq(`${from}-${to}${level !== undefined ? `@${level}` : ''}`)}` : '--no-dim',
  ].join(' ');
};
