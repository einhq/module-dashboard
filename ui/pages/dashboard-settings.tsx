import { CommandForm, type FormValues, PageLoader } from '@ein/ui/components';
import { useCommand } from '@ein/ui/hooks';
import { shq } from '@ein/ui/lib';
import { useSearchParams } from 'react-router-dom';
import type { Dashboard } from '../../lib/api.ts';
import { dashboardRoute } from '../look.ts';
import { FIELDS, settingsCommand } from '../settings-form.ts';

/** The shell's dialog takes its frame from here; as a page, this is its heading. */
export const handle = { title: 'Edit dashboard', icon: 'pencil', pattern: 'mixed', dialogSize: 'lg', signedIn: true };

/** `/dashboards/settings?path=`, in the dialog from a dashboard's Edit: its title, line, colour, columns and how its cards and its wall look, and who has access to it. */
export default function DashboardSettingsPage() {
  const [params] = useSearchParams();
  const path = params.get('path') ?? '';
  const shown = useCommand<Dashboard>(`dashboard-show ${shq(path)}`);
  const dashboard = shown.data;
  if (!dashboard) return <PageLoader />;
  const initial: FormValues = {
    title: dashboard.name,
    description: dashboard.description ?? '',
    color: dashboard.color,
    columns: String(dashboard.columns),
    look: dashboard.look,
    effects: dashboard.wall.effects ?? 'full',
    dimFrom: dashboard.wall.dim?.from ?? '',
    dimTo: dashboard.wall.dim?.to ?? '',
    dimLevel: dashboard.wall.dim ? String(dashboard.wall.dim.level) : '',
  };
  return (
    <CommandForm
      fields={FIELDS}
      initial={initial}
      build={(values) => ({
        command: settingsCommand(path, values),
        // A new title is a new path.
        path: (answer) => (answer as Dashboard).path,
        navigateTo: (answer) => dashboardRoute((answer as Dashboard).name),
      })}
      submitLabel='Save'
      access={{ path }}
    />
  );
}
