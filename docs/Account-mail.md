# Account email and password recovery

Relaydesk sends signup and reset codes through a dedicated account sender. This does not enable sales delivery, approve Outbox messages or give an MCP client permission to send. See [Mailbox setup](Mailbox-setup.md) for sales mail.

## Configure the server

Use the private environment file in [Production](Production.md). Keep credentials out of source control, chat and screenshots. Set AUTH_FROM to one authorised plain email address without a display name. Keep VERIFY_SIGNUPS=true in production. Registration can remain invitation-only.

Choose one provider and leave the other credentials empty.

| Provider | Private settings |
| --- | --- |
| Resend (default) | Set AUTH_MAIL_PROVIDER=resend and AUTH_MAIL_KEY to a dedicated sending key for the verified sender. |
| SMTP | Set AUTH_MAIL_PROVIDER=smtp, AUTH_SMTP_HOST to the server hostname, AUTH_SMTP_USER and AUTH_SMTP_PASS to dedicated credentials, and AUTH_SMTP_PORT to 587 for STARTTLS or 465 for implicit TLS. Certificate validation is required. |

Recreate the service with the updated environment. Check readiness and startup logs. Startup checks the configuration format. It cannot establish that the provider will accept a message. Isolated staging has no outbound network access.

## Check the provider before enabling accounts

From the app directory, use the `production` shell function in [Production](Production.md). Run the first command to check settings without sending a message.

```sh
production exec -T relaydesk node scripts/check-account-mail.mjs
```

SMTP checks the encrypted connection and login. Exit 0 confirms those two checks only. With Resend, exit 2 means the settings passed local validation and the key remains untested. Exit 1 indicates an error. Neither provider has proved mailbox receipt at this point.

For an authorised test, run this second command in an interactive terminal.

```sh
production exec relaydesk node scripts/check-account-mail.mjs --inbox
```

Enter a test mailbox you control. Check the displayed address and type SEND to submit one message. Enter the eight-digit delivery test code within five minutes. Each run allows one guess. A match returns exit 0. The code stays separate from account recovery and cannot change any password. If submission is uncertain, check provider activity before retrying.

Record the result and time without copying the code or credentials. A successful test proves access to that message, including if it landed in spam. Test the actual recovery flow separately.

## Test with a mailbox you control

1. On a network-enabled instance, use an authorised test account with a password. Leave one session open. In a private browser window, enter the same address and choose password recovery.
2. Request a code once. The generic notice protects account privacy. Check the provider activity, inbox and spam folder for “Reset your Relaydesk password”. Provider acceptance alone does not prove inbox delivery.
3. Enter the eight-digit code within ten minutes and set a password of 10–128 characters. Each code allows five attempts. A successful resend replaces the previous code. A failed submission preserves the previous code with its original expiry and remaining attempts.
4. Reload the first session and confirm it requires sign-in. Verify the old password fails and the new one works. A used code cannot be reused.
5. If delivery fails, check the sender authorisation, outbound network access, TLS settings and provider logs. Avoid repeated requests while investigating. Never share a reset code with support.

## Repeat the local browser check

With Playwright, Chrome and OpenSSL installed, run `node tests/check-account-mail.mjs` from the app directory with port 43596 available. This optional test runs a local authenticated SMTP server and a temporary database. It checks signup and mobile recovery without sending external messages.
