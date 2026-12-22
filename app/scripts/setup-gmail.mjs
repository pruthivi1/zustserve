import { readFileSync, writeFileSync, existsSync, renameSync, unlinkSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';

export function withGmail(source, client) {
  const settings = parseEnv(source.replace(/^\uFEFF/, ''));
  const web = client?.web;
  const origin = settings.ORIGIN || 'http://127.0.0.1:' + (settings.PORT || 4173);
  const redirect = origin + '/oauth/mailbox';
  if (
    !web ||
    !/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(web.client_id) ||
    typeof web.client_secret !== 'string' ||
    !/^[a-zA-Z0-9_-]{10,512}$/.test(web.client_secret)
  )
    throw Error('Select the Google OAuth client JSON for a Web application.');
  if (!Array.isArray(web.redirect_uris) || !web.redirect_uris.includes(redirect))
    throw Error(
      'Add this authorized redirect URI in Google Cloud and download the JSON again. ' + redirect,
    );
  const additions = [];
  for (const [k, v] of [
    ['GOOGLE_CLIENT_ID', web.client_id],
    ['GOOGLE_CLIENT_SECRET', web.client_secret],
  ]) {
    if (settings[k] && settings[k] !== v)
      throw Error('A different Google client is already configured. No changes made.');
    if (!settings[k]) additions.push(k + '=' + v);
  }
  if (!settings.MAILBOX_SECRET) additions.push('MAILBOX_SECRET=' + randomBytes(32).toString('hex'));
  else if (!/^[a-f0-9]{64}$/i.test(settings.MAILBOX_SECRET))
    throw Error('Check your existing MAILBOX_SECRET. It was left unchanged.');
  if (!source.length) additions.push('LOCAL_KEY_SETUP=true');
  return additions.length
    ? source + (source && !source.endsWith('\n') ? '\n' : '') + additions.join('\n') + '\n'
    : source;
}
async function main() {
  const file = fileURLToPath(new URL('../../config/.env', import.meta.url));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const filename = (
      process.argv[2] ||
      (await rl.question('Paste the path to your Google Web client JSON, then press Enter. '))
    )
      .trim()
      .replace(/^["']|["']$/g, '');
    let web;
    try {
      web = JSON.parse(readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      throw Error('Cannot read that file. Select the downloaded JSON file on your computer.');
    }
    const previous = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const next = withGmail(previous, web);
    if (next !== previous) {
      const tmp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
      writeFileSync(tmp, next, { flag: 'wx', mode: 0o600 });
      try {
        renameSync(tmp, file);
      } finally {
        if (existsSync(tmp)) unlinkSync(tmp);
      }
    }
    console.log(
      'Gmail settings are saved locally. Restart Relaydesk. Open Settings, then Mailbox and Connect Gmail. Campaign delivery settings were left unchanged.',
    );
  } finally {
    rl.close();
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(
      e.code
        ? 'Could not save the local configuration. Check the configuration folder.'
        : e.message,
    );
    process.exitCode = 1;
  });
