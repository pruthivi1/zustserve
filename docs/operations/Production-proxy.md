# Production proxy and email delivery

The included nginx example is a starting point for a single host. Choose a public hostname, install and renew a certificate, and replace the example hostname and certificate paths before using it. Test the configuration and verify HTTPS externally. Keep port 4173 bound to the host loopback interface, as in the supplied Compose file. The proxy should be the only network path to the application.

Relaydesk ignores forwarded client addresses unless TRUSTED_PROXIES explicitly lists the network address of the immediate proxy connection. For production use exact, stable proxy peer IP addresses separated by commas. Production rejects CIDR ranges. Docker port forwarding may make that address different from 127.0.0.1. Verify it on the actual host. The proxy must overwrite X-Real-IP with a single verified client address. The included nginx configuration does so for a directly connected client. If another load balancer is in front, configure trusted real-IP handling there first. Do not trust an arbitrary client-supplied header or an unrestricted network. Test separate client addresses and header spoofing before opening signups. An invalid TRUSTED_PROXIES value prevents startup. Only local and nonproduction configurations may leave this empty to use the socket address.

The Compose health check uses /ready. In pilot mode that endpoint reports failure until an initial verified snapshot is available and when the backup becomes stale. An external monitoring service and off-host backups remain necessary.

## Email and MCP

The Relaydesk MCP connector currently has two operations, a queue summary and a suggested clarifying question. It cannot send or approve email. A user opens the suggestion in Inbox, selects Use draft, and queues the response. In Outbox an owner reviews and approves a live message. In simulation it remains inside the application.

For real email, configure an approved sending provider and inbound route, enable live delivery, record the recipient's sales email permission, and complete all checks shown in Settings. Use a consenting test recipient to verify delivery, replies, opt-outs, bounces and uncertain handoffs. Local automated tests use mocked providers and do not prove a message reached a real mailbox. A live MCP send capability would require separate product design around authorization, audit, message review and delivery failures.
