# MVP 6.0 — Messaging safety and closed beta

Proposal for review. The implementation baseline is MVP 5.9 at `02b24d4ca445970b1fe9b1726c27c20edd75f9d2`. Visible onboarded residents of the same city can currently message without friendship. Private histories, content-free notifications and explicit read receipts remain the starting contract.

## 1. Recipient preferences

Propose three choices in account settings for who may initiate a conversation: eligible residents, accepted friends, or nobody. Show the current selection, save feedback and recovery from a failed save in Russian and Kazakh. Product must choose the default for existing and new residents and decide how preference changes affect replies in existing dialogs. Review whether approval per sender belongs in a later release.

Enforce the approved rule on the server in the same transaction as sending. Recheck city, membership where required, visibility, blocks and the recipient's preference on conflict retries. The directory and profile should offer consistent actions. A stale open form must yield a generic refusal and preserve its draft. Verify that denial leaves messages, notifications and sequence counters unchanged. Test preference revocation and friendship removal racing with sends. Scope any quota to an approved policy and ensure idempotent retries consume at most one allowance.

## 2. Reporting a private message

A participant selects a message, picks a reason, sees which evidence will be shared and explicitly submits. Return an acknowledgement that survives a retry. Offer blocking separately. Product and Privacy must decide whether a participant can report after blocking and what evidence survives deletion. Approve evidence scope, retention, expiry and disclosure before implementing storage.

Derive reporter identity from the verified session. Verify the referenced message and dialog together. Capture only the approved evidence server-side. Keep message bodies out of logs, notifications and queue previews. Acceptance covers a legitimate report, repeated submission, a foreign message reference, a removed participant's access under the approved rules, and evidence expiry.

## 3. Moderation

Proposed case states are open, under review and resolved. A designated reviewer claims a case, views the submitted evidence and records a decision and reason. Limit case access to the assigned role. A case must never grant general access to either participant's inbox. Record reviewer, transition, time and outcome in a restricted audit history. Check concurrent decisions, revoked reviewer access and reopening or appeal under the approved policy.

Safety and Operations must name a queue owner and backup, define escalation and response targets, and approve sanctions, notices and appeal handling. Prepare RU/KK reporting and resolution copy. Obtain separate review of storage, permissions, cleanup and rollback before any schema operation.

## 4. Closed beta release decision

| Owner | Evidence required before inviting residents |
| --- | --- |
| Engineering | Passing local privacy, preference, reporting, moderation and concurrency regressions plus desktop, tablet and 320px mobile flows. Validate the bounded resident search against the intended cohort size. |
| Release | Verify the exact Git SHA on the protected Preview, branch-scoped configuration, Firewall and isolated project binding. Require authorized HTTP 200 and the ready JSON response from /api/ready. |
| QA | Verify independent synthetic sessions on that Preview. Cover same-city messaging, cross-city and blocked denial, report visibility, idempotency, read receipts, concurrent sends and real conflict handling. Verify anonymous and ordinary session denial on private resources. |
| Safety and Operations | Approve participant guidance, reporting contact, reviewer coverage, incident owner and a procedure to pause invitations and handle existing cases. Record a go or hold decision with the evidence and outstanding issues. |

The legacy direct-access checks in `live-tests/permissions.spec.ts` currently specify the original Appwrite project. Before running the hosted suite, bind every direct request to the verified isolated project and test the guard locally. Stop hosted acceptance if identity or isolation cannot be established. Record sanitized evidence against the tested revision. Require separate authorization for publishing code, deployment or cloud changes.
