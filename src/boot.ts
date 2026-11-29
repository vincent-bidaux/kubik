// Kubik — entry point.
// First launch on kubik.abpq.cc: bring the user's data over from the old host
// (kallax.abpq.cc, see migrate.ts) BEFORE any app module reads localStorage
// (the store, i18n, seed…), so the imported project shows up directly — no
// empty project swapped afterwards. Then load the app.
import { migrateFromOldHost, MIGRATE_QUERY } from './migrate';

// The migration iframe (…/migrate.html?kubik-migrate=1) landed on the app instead
// (old host redirected without excluding migrate.html): stay inert, never run the
// app inside it (it would write to this origin's storage behind the real tab).
const strayMigrationFrame = window.parent !== window && new URLSearchParams(location.search).has(MIGRATE_QUERY);

if (!strayMigrationFrame) void migrateFromOldHost().finally(() => import('./main'));
