// Routes every request to the in-memory MeioNovel mock so the repo's own
// live-check harness can exercise the plugin offline.
//
// Usage (from the repo root):
//   node --import ./scripts/meionovel-mocktest/preload.js \
//     scripts/live-check-plugin.js plugins/indonesian/meionovel.ts
import { installMock } from './mock-site.js';

installMock();
