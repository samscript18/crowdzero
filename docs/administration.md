# Administration

Assign ADMIN through trusted MongoDB administration tools to an existing verified `user` document. All new users default to USER; client registration and profile edits cannot assign roles. Every operator page and API checks the stored role independently.

`/admin` displays real registration counts and provider distribution. `/admin/users` supports email search, cursor pagination, suspension, restoration and session revocation. Actions use the authenticated operator ID and record requested/completed audit entries. Operators cannot suspend themselves through these controls. Credentials and OAuth/session tokens are excluded from user output.

`/admin/sync` reads actual synchronization metadata. Its mutation requires explicit `CENTAUR_SYNC_AUTHORIZED=true`, a nonempty `CENTAUR_DATA_PERMISSION_REFERENCE` recording real permission, and the SYNC confirmation. The existing service lock protects concurrent syncs. Do not configure this gate until source access and any paid operation are authorized.

`/admin/integrations` and `/admin/health` expose sanitized configuration booleans and database reachability, not secret values. `/admin/alerts` provides suppression controls honored by the existing publisher. `/admin/publications` lists sanitized delivery records; raw Telegram destinations are not shown. `/admin/audit-logs` shows recent operator actions. Publishing remains controlled by existing environment gates and source permissions.

Ambiguous delivery needs operator investigation. A retry is available for a definitively failed delivery after the operator confirms provider non-delivery. Sent, sending, and unknown records are retained. Automatic public publishing uses `PUBLISH_ALERTS=true` and the required provider configuration and source permissions. `PUBLICATION_APPROVAL_REQUIRED` remains a legacy compatibility setting.

The Publishing page also supports connecting the platform X account, previewing text and a card for an eligible finding, and explicitly publishing that one post. This action uses the same delivery protections and is separate from automatic publishing. [Publishing and background-job setup](inngest.md#test-one-x-post-from-the-website)
