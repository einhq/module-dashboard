import { CommandForm, type FormValues } from '@ein/ui/components';
import { shq } from '@ein/ui/lib';
import { dashboardFile, dashboardRoute } from '../look.ts';
import { FIELDS, NEW_VALUES, settingsCommand } from '../settings-form.ts';

/** The shell's dialog takes its frame from here; as a page, this is its heading. */
export const handle = { title: 'New dashboard', icon: 'layout-dashboard', pattern: 'mixed', dialogSize: 'lg', signedIn: true };

/** Made its maker's alone when another access is `chosen`, which is given to it after. */
const build = (values: FormValues, chosen: boolean) => {
  const title = values.title.trim();
  const path = dashboardFile(title);
  return {
    command: `dashboard-create ${shq(title)} --access ${chosen ? 'private' : 'default'} && ${settingsCommand(path, values)}`,
    path,
    navigateTo: `${dashboardRoute(title)}?edit=1`,
  };
};

/**
 * `/dashboards/new`, in the dialog from the Create menu or the Dashboards page: what a dashboard's
 * Edit dialog has, and who has access to it. It opens the new one ready to arrange.
 */
export default function NewDashboardPage() {
  return <CommandForm fields={FIELDS} initial={NEW_VALUES} build={build} submitLabel='Create dashboard' access={{ type: 'file', folder: '/archive/dashboards' }} />;
}
