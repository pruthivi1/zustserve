import { generateKeyPairSync } from 'node:crypto';
import { dkimSign } from 'mailauth/lib/dkim/sign';
import { writeFileSync } from 'node:fs';
export function fixture(path) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const record =
    'v=DKIM1; k=rsa; p=' + publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  writeFileSync(
    path,
    `import {Resolver} from 'node:dns/promises';
 Resolver.prototype.resolveMx=async()=>[{exchange:'mail.example.org',priority:0}];
 Resolver.prototype.resolve4=async()=>['1.1.1.1'];
 Resolver.prototype.resolve6=async()=>[];
 Resolver.prototype.resolveTxt=async name=>{
  if(name!=='demo._domainkey.example.org')throw Error('Unexpected lookup');
  return [[${JSON.stringify(record)}]];
 };`,
  );
  async function sign({
    ref,
    email = 'member@example.org',
    sender = 'studio@gmail.com',
    text,
    domain = 'example.org',
    extra = [],
    headerList,
  }) {
    const raw = [
      'From: Member <' + email + '>',
      'To: ' + sender,
      'Subject: Re: Relaydesk mailbox check ' + ref,
      'Date: ' + new Date().toUTCString(),
      'Message-ID: <demo@example.org>',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      ...extra,
      '',
      text || 'Confirmed ' + ref,
      '',
      'Private reply marker',
      '',
    ].join('\r\n');
    const { signatures, errors } = await dkimSign(raw, {
      headerList,
      signatureData: [
        {
          signingDomain: domain,
          selector: 'demo',
          privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
        },
      ],
    });
    if (!signatures) throw errors[0].err;
    return Buffer.from(signatures + raw);
  }
  return { sign, record };
}
