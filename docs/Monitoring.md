# Monitoring and incident response

Run the monitor on an independent host. It needs Node.js 24 and the single file `app/scripts/check-readiness.mjs`. It requires no Relaydesk account, database, dependencies or mail credentials. A monitor on the application server cannot report the loss of that server.

## Configure the check

Set `RELAYDESK_MONITOR_ORIGIN` to the public HTTPS origin with no trailing slash, path or credentials. Run `node check-readiness.mjs` once per minute with no overlapping executions. The check requests `/ready` with a ten-second timeout. It expects HTTP 200 and a small JSON response containing `"ok":true`. Redirects, invalid responses and timeouts fail the check.

By default, the monitor reports only its exit status. To enable notifications, configure both values on the independent host.

- `RELAYDESK_ALERT_WEBHOOK` is a private HTTPS receiver accepting a JSON POST with one `text` field. Keep the URL in the monitor's private environment, outside the application and its release package.
- `RELAYDESK_MONITOR_STATE_DIR` is an absolute path to a private, writable, persistent directory. The monitor records the time of the last accepted failure notification. Use a separate directory per environment.

The first failed check triggers an alert. The monitor sends reminders every six hours while unhealthy and one recovery after a reported failure. A failed POST is retried on the next check if the same condition persists. The receiver must return HTTP 2xx. A lost response or a failed state write may produce duplicate alerts. Acceptance by the receiver does not confirm a person saw the message. Alerts contain the public origin, event and time. They exclude customer data and provider responses.

| Exit | Meaning | Response |
| --- | --- | --- |
| 0 | Ready | Verify that the timer continues to run. |
| 1 | Unhealthy, unreachable or invalid origin | Check the origin, public access, application and backups. |
| 2 | Notification or monitor state failure | Use a separate contact route. Check the receiver, state path and permissions. |

## Linux timer example

The examples in `app/deployment` are for a separate systemd host. Verify the Node executable path and version. Copy the script to `/opt/relaydesk-monitor/check-readiness.mjs`. Place `relaydesk-monitor.service` and `relaydesk-monitor.timer` in `/etc/systemd/system/`. The service creates its own private state directory. Put the origin and optional webhook in a root-readable `/etc/relaydesk-monitor.env` with mode 0600. Use one environment assignment per line.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now relaydesk-monitor.timer
sudo systemctl start relaydesk-monitor.service
sudo systemctl list-timers relaydesk-monitor.timer
sudo journalctl -u relaydesk-monitor.service -n 20
```

Test an outage on an isolated staging instance and confirm that the designated responder receives both failure and recovery notifications. Check that the monitor itself is still running using an independent scheduler or heartbeat service. Rotate the receiver URL if exposed. Monitor external mail, jobs and payment providers separately.

## When an alert arrives

1. Record the start time and assign an incident owner. Confirm the public hostname, DNS, certificate and reverse proxy. Compare `/health` and `/ready` from inside the deployment and externally.
2. If the application responds but readiness fails, inspect the server logs and run `npm run preflight` from the app directory in the same runtime. Check free space, mount identity, write permissions, the last verified backup and [backup retention](Backup-copy.md).
3. Preserve the last known good snapshots and any disputed copy. Investigate the cause before removing files or changing retention. For recovery, follow [Client pilot](Client-pilot.md) and restore to a fresh directory. Keep sending paused until delivery history and opt-outs are reconciled.
4. Verify readiness and a representative client workflow. Confirm alert recovery and record the impact, actions, recovery time and owner for follow-up.
