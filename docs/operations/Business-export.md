# Export business records

The workspace owner can open Settings, choose Export business records, and confirm the download. The JSON file includes contacts, sales jobs and their order history, quotations, campaigns, stored email messages, known WhatsApp messages, pending enquiries, the current Lead Finder list, saved Email Finder and Email Verifier reports, buyer profile and the recent workspace activity list. Each export uses the versioned relaydesk-business-records format and lists the currencies used by jobs and the contact pipeline.

This is a business-record download for review or migration planning. It is not a complete backup and cannot be imported into Relaydesk. It excludes access credentials, connected mailbox grants, account passwords, sessions, invitations, public form links, connector access, payment-provider configuration, individual mailbox confirmation tokens, internal team mentions and automation work in progress. Attachments are not supported by Relaydesk's inbound WhatsApp text integration. The activity history is limited by the application's retention.

The export contains sensitive customer contact details, conversations and notes. Store and transfer it securely. Download only to a trusted device. The export action is recorded in the workspace activity after the export is generated. Only owners of a regular workspace can request the export. The older Export sales records option remains available and excludes messages.

For disaster recovery, follow Client-pilot.md and Backup-copy.md. Those describe whole-server database snapshots, secret handling and restore checks. See [Workspace deletion](Workspace-deletion.md) before closing a workspace. Portable import is not available.
