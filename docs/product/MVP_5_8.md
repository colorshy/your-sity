# MVP 5.8 — Private messaging safety

**Decision brief · All policy choices remain open.** Priority indicates decision order. No implementation, schema change or beta approval is implied.

Today, visible, onboarded residents of the same city can message without friendship or a follow. The write Firewall, bilateral blocking and mute visibility apply. There are no dedicated messaging quotas, recipient opt-in or private message reports. Existing post and comment moderation grants no authority to read chats.

## P0 — Define who can reach a recipient

1. **Recipient opt-in · Product and Privacy.** Choose between open delivery with recipient controls, explicit opt-in and approval per sender. Open delivery reduces friction. Requests limit unsolicited contact but create a second inbox to manage. Decide defaults for new and existing accounts, treatment of existing chats, what appears before acceptance, and what decline, revocation and unblock permit.
   - **Verify** with a new and an existing chat. Race a stale send against revocation and blocking. Recheck eligibility on every retry. A denied send creates no message or notification. Check request visibility and receipts against the chosen rules.
2. **Quotas · Product and Engineering.** Choose what counts (requests, new conversations, messages or attempts), scope (sender, sender–recipient pair or recipient), limits, reset windows and recovery feedback. Sender limits curb mass outreach. Recipient caps can let attackers exhaust someone else's inbox. Decide how pending requests and replies count.
   - **Verify** the last available slot with concurrent sends, then test exhaustion and reset. An unchanged retry must never double-charge a committed send. Check rollback and confirm that failures reveal no private recipient settings.

## P1 — Define how reports reach a reviewer

3. **Reporting · Product and Privacy.** Decide who can report, whether reports remain available after blocking, and whether evidence includes a single message or selected context. Choose references or a preserved copy, weighing evidence loss after deletion against extra private data. Define disclosure before submission, retention, deletion and reporter feedback.
   - **Verify** that the server verifies the reporter is a participant and the message belongs to that dialog. Reject forged references. Retry submission without duplicating a case. Test evidence availability after blocking, deletion and expiry against the approved rules.
4. **Moderation · Safety and Operations.** Assign queue ownership and coverage. Decide which reviewers can see which evidence, triage urgency, response targets, escalation, available actions, notices and appeals. Wider context may clarify abuse while exposing unrelated conversation.
   - **Verify** that ordinary users and unauthorized moderators cannot access cases. Exercise concurrent reviews, record the reviewer and outcome without logging message text, and confirm each approved action affects only its intended target.

## Before implementation

Record the selected options, accountable owners and unresolved risks. Review storage and access changes together for preferences, requests, counters, evidence and review history. Keep notifications content-free. Specify Kazakh and Russian mobile states for each outcome. Add the checks above to the [MVP 5.8 acceptance plan](../progress.md#mvp-58--live-integration-and-beta-readiness) and distinguish local fixture results from hosted verification.
