import {statfs} from 'node:fs/promises';

export function minimumSpace(value) {
  if (value == null || value === '' || value === '0') return 0;
  if (!/^[1-9]\d{0,8}$/.test(value))
    throw Error('Set BACKUP_MIN_FREE_MIB to 0 (disabled) or a positive whole number up to 999999999');
  return Number(value);
}

export async function checkSpace(paths, minMiB, measure = statfs) {
  if (!minMiB) return 'off';
  try {
    for (const path of new Set(paths.filter(Boolean))) {
      const {bavail, bsize} = await measure(path, {bigint:true});
      if (bsize <= 0n || bavail < 0n) return 'unknown';
      if (bavail * bsize < BigInt(minMiB) * 1048576n) return 'low';
    }
    return 'ok';
  } catch {
    return 'unknown';
  }
}

// Keep filesystem calls out of requests. A hung mount must not queue more checks.
export function watchSpace(paths, minMiB) {
  let pending = false, result = 'checking', checked = Date.now();
  async function refresh() {
    if (!minMiB || pending) return;
    pending = true;
    const started = Date.now();
    const next = await checkSpace(paths, minMiB);
    if (next !== result && next === 'low')
      console.error('Storage below BACKUP_MIN_FREE_MIB. Check database and backup volumes.');
    result = next;
    checked = started;
    pending = false;
  }
  if (minMiB) {
    refresh();
    setInterval(refresh, 30000).unref();
  }
  function status() {
    if (!minMiB) return 'off';
    return Date.now() - checked > 90000 ? 'unknown' : result;
  }
  return {status, refresh};
}
