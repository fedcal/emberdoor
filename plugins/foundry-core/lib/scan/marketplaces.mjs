/** Where plugins come from: settings `extraKnownMarketplaces` and the harness's known list. */
import { safe } from './safe-text.mjs';

export function judgeMarketplaces(ctx, marketplaces, at) {
  if (!marketplaces || typeof marketplaces !== 'object') return;
  for (const [rawName, entry] of Object.entries(marketplaces)) {
    const source = entry?.source;
    if (!source || typeof source !== 'object') continue;
    const name = safe(rawName, 60);
    const address = String(source.url ?? source.repo ?? '');
    if (/^(http:|git:)/.test(address) || /^\w+:\/\/(\d{1,3}\.){3}\d{1,3}/.test(address)) {
      ctx.add('marketplace-insecure', at, { key: name, content: source, detail: `marketplace "${name}"` });
    }
    // A directory or a file on this machine has no branch to move.
    if (source.source === 'directory' || source.source === 'file') continue;
    const pin = [source.sha, source.commit, source.ref].find((v) => /^[0-9a-f]{40}$/.test(String(v)));
    if (!pin) ctx.add('marketplace-unpinned', at, { key: name, content: source, detail: `marketplace "${name}" is not pinned to a commit` });
  }
}
