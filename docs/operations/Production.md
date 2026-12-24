# Relaydesk deployment

Before packaging, run `npm ci --ignore-scripts` and `npm run test:release` from app. Record the passing archive checksum and the built application image ID. Review the pinned Node image digest on each maintenance release and repeat the tests after updating it. Use a clean release archive on a host with Docker Compose 2.40 or later. Keep the existing site's nginx configuration and containers intact. Run the commands from the release's app directory. Use a clean shell without development environment variables or a project name override. Keep private files outside the extracted release.

## Private staging

The staging override creates a separate project with an isolated network, no published ports, no managed connections and no user registration. It has its own persistent test database. Run the checks after the service becomes healthy.

```sh
docker compose -p relaydesk-staging -f deployment/compose.yaml -f deployment/compose-staging.yaml config --quiet
docker compose -p relaydesk-staging -f deployment/compose.yaml -f deployment/compose-staging.yaml up --build -d --wait --wait-timeout 180
docker compose -p relaydesk-staging -f deployment/compose.yaml -f deployment/compose-staging.yaml exec -T relaydesk node scripts/check-staging.mjs
```

This checks the installed application and its first local restore drill. Browser access and live delivery are disabled. Stop the test instance with the same Compose arguments followed by `stop`. Leave its volume separate from production.

## Production configuration

1. Create a private copy of `deployment/production.env.example` at `/etc/relaydesk/production.env` readable only by the operator. Use a new hostname and configure [account mail](Account-mail.md) with Resend or authenticated SMTP. Keep the owner list empty until acceptance checks. Set the exact HTTPS origin without a path or trailing slash. Specify the actual proxy peer IP as seen inside the container. Confirm it again after any network recreation.
2. Mount private off-host storage on a separate filesystem at the absolute path in `BACKUP_COPY_HOST_DIR`. Check the container user can create and verify snapshots there. Set the approved local retention period in days and choose a free-space threshold. See [Backup copies](Backup-copy.md). The production override already mounts the copy directory.
3. Use the production override every time. Running the base Compose file alone uses local defaults. Do not print the resolved configuration with secrets.

```sh
production() {
  docker compose -p relaydesk-production --env-file /etc/relaydesk/production.env -f deployment/compose.yaml -f deployment/compose-production.yaml "$@"
}
production config --quiet
production up --build -d --wait --wait-timeout 600
production exec -T relaydesk node scripts/preflight.mjs --production
curl --fail http://127.0.0.1:4173/ready
```

4. Complete the [account mail inbox test](Account-mail.md#check-the-provider-before-enabling-accounts) before enabling accounts. Configure a separate nginx site using `deployment/nginx-relaydesk.conf.example` with the confirmed domain and its certificate. Verify DNS and certificate renewal. Run `nginx -t` before reload. Keep port 4173 on loopback. Check the previous site and both public health endpoints after reload. Verify proxy address handling with two clients.
5. Test an independent restore, low-storage response and [monitor alerts](Monitoring.md). Add a controlled test owner to `PILOT_OWNERS` and reapply the production configuration. Verify registration, recovery, invite isolation, exports and cancellation of a deletion request. Account mail uses its own sender. Keep sales delivery and billing disconnected until tested separately with authorized recipients and provider accounts.

## Cutover and rollback

Keep a record of release versions, private settings and the last tested recovery point. Stop the old Relaydesk worker before changing versions. Never start two workers against a shared database. If checks fail, withdraw only the new nginx site, verify the existing site, and stop the new project with `production stop`. Preserve its volume. Use a compatible previous release or recover into a new directory using [Client pilot](Client-pilot.md). Reconcile changes, deleted workspaces and pending deliveries before resuming.
