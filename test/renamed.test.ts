/**
 * What a renamed home, and any other node that is moved, changes on dashboards: the paths their cards
 * are set to, alone and in a list, on everyone's dashboards; text that only says such a path, a home
 * of a longer name, a path that still leads somewhere, and what a file has that is no card are kept.
 */
import { assertEquals, assertStringIncludes } from '@std/assert';
import { createTestContext, PATIENCE_MS, type ShellClient } from '@ein/testing';
import type { Dashboard, DashboardsRenamed, ShownCard } from '@dashboard/api';

const testCtx = createTestContext({ modules: ['dashboard'], boot: true });

const CARDS = [
  {
    name: 'list',
    label: 'List',
    route: '/cards/demo/list',
    size: [3, 2],
    params: { type: 'object', properties: { list: { type: 'string', format: 'path' }, note: { type: 'string' } } },
  },
  {
    name: 'folders',
    label: 'Folders',
    route: '/cards/demo/folders',
    size: [3, 2],
    params: { type: 'object', properties: { of: { type: 'array', items: { type: 'string' }, format: 'path' } } },
  },
];

Deno.test({ name: 'dashboards after a rename', sanitizeResources: false, sanitizeOps: false }, async (t) => {
  await testCtx.setup();
  const admin = await testCtx.server.createShellClient();
  const clients: ShellClient[] = [admin];

  try {
    await admin.execString(`mkdir -p /etc/dashboard.d/demo && echo '${JSON.stringify(CARDS)}' > /etc/dashboard.d/demo/cards.json`);
    for (const name of ['anna', 'bo']) await admin.execString(`user-create ${name} && user-passwd ${name} --new-password hunter2`);
    await admin.execString('group-create family --home && group-add-member family anna');
    const signIn = async (username: string): Promise<ShellClient> => {
      const client = await testCtx.server.createShellClient({ username, password: 'hunter2' });
      clients.push(client);
      return client;
    };
    const anna = await signIn('anna');
    const bo = await signIn('bo');
    const add = async (client: ShellClient, dashboard: string, card: string, ...values: string[]) =>
      (await client.execJson<ShownCard>(`dashboard-card-add ${dashboard} ${card} ${values.map((value) => `--with '${value}'`).join(' ')}`)).id;
    const withOf = async (dashboard: string) => (await admin.execJson<Dashboard>(`dashboard-show ${dashboard}`)).cards.map((card) => card.with);

    await anna.execString('dashboard-create Kitchen');
    await add(anna, 'Kitchen', 'demo.list', 'list=/groups/family/todos/Chores', 'note=/groups/family/todos/Chores');
    await add(anna, 'Kitchen', 'demo.folders', 'of=/home/anna,/home/anna/Photos,/home/annabel/Photos,/shared');
    await bo.execString('dashboard-create Den --access private');
    await add(bo, 'Den', 'demo.list', 'list=/groups/family/todos/Chores');
    await bo.execString('dashboard-create Plain --access private');
    await add(bo, 'Plain', 'dashboard.note', 'text=See /groups/family');

    await t.step("group-rename sets the paths under the group's home, on everyone's dashboards, and no other text", async () => {
      const plain = await bo.execString('cat /archive/dashboards/Plain.yaml');
      assertEquals((await admin.execJson<{ followed: string[] }>('group-rename family bergs')).followed, ['dashboard']);
      assertEquals(await withOf('Kitchen'), [
        { list: '/groups/bergs/todos/Chores', note: '/groups/family/todos/Chores' },
        { of: ['/home/anna', '/home/anna/Photos', '/home/annabel/Photos', '/shared'] },
      ]);
      assertEquals(await withOf('Den'), [{ list: '/groups/bergs/todos/Chores' }]);
      assertEquals(await bo.execString('cat /archive/dashboards/Plain.yaml'), plain);
      // Still theirs alone.
      assertEquals((await anna.exec('dashboard-show Den')).success, false);
      assertEquals((await bo.execJson<Dashboard>('dashboard-show Den')).canEdit, true);
    });

    await t.step("user-rename sets those under the account's home, and what is no card stays in the file", async () => {
      await admin.execString(
        `printf 'cards:\\n  - nonsense\\n  - id: a1\\n    card: demo.list\\n    size: [3, 2]\\n    with: { list: /home/anna/todos/Trip }\\n  - id: a2\\n    card: gone.thing\\n    size: [2, 2]\\nkept: yes\\n' > /archive/dashboards/Hall.yaml`,
      );
      assertEquals((await admin.execJson<{ followed: string[] }>('user-rename anna anna.berg')).followed, ['dashboard']);
      assertEquals((await withOf('Kitchen'))[1], { of: ['/home/anna.berg', '/home/anna.berg/Photos', '/home/annabel/Photos', '/shared'] });
      const hall = await admin.execString('cat /archive/dashboards/Hall.yaml');
      for (const kept of ['nonsense', '/home/anna.berg/todos/Trip', 'gone.thing', 'kept:']) assertStringIncludes(hall, kept);
    });

    await t.step('run again it finds nothing, and only the administrator runs it', async () => {
      assertEquals(await admin.execJson<DashboardsRenamed>('renamed-dashboard user anna anna.berg'), { dashboards: [] });
      assertEquals((await bo.exec('renamed-dashboard group bergs family')).success, false);
      assertStringIncludes((await admin.exec('renamed-dashboard user anna')).error ?? '', 'the old name and the new one');
    });

    await t.step('an album that gets another path is followed by the cards that show it or a picture in it, whoever moved it', async () => {
      await admin.execString('mkdir -p /shared/One/files /shared/One_More && echo a > /shared/One/files/a.jpg && chmod -R 777 /shared');
      await bo.execString('dashboard-create Album --access private');
      await add(bo, 'Album', 'demo.list', 'list=/shared/One/files/a.jpg', 'note=/shared/One');
      await add(bo, 'Album', 'demo.folders', 'of=/shared/One,/shared/One_More');
      await (await signIn('anna.berg')).execString('mv /shared/One /shared/Two');
      for (const end = Date.now() + PATIENCE_MS; Date.now() < end;) {
        if ((await withOf('Album'))[0]?.list !== '/shared/One/files/a.jpg') break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      assertEquals(await withOf('Album'), [{ list: '/shared/Two/files/a.jpg', note: '/shared/One' }, { of: ['/shared/Two', '/shared/One_More'] }]);
    });

    await t.step('moved-dashboard follows a move by hand, leaves a path that leads somewhere, and is the administrator’s', async () => {
      assertEquals(await admin.execJson<DashboardsRenamed>('moved-dashboard /shared/Two /shared/Three'), { dashboards: [] });
      await admin.execString('mv /shared/Two /shared/Three');
      await admin.execString('moved-dashboard /shared/Two /shared/Three');
      assertEquals((await withOf('Album'))[1], { of: ['/shared/Three', '/shared/One_More'] });
      assertEquals((await bo.exec('moved-dashboard /shared/Three /shared/Four')).success, false);
      assertStringIncludes((await admin.exec('moved-dashboard /shared/Three')).error ?? '', 'the old path and the new one');
    });
  } finally {
    for (const client of clients) client.close();
  }
});
