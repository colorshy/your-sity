import type { EventCategory, EventStatus } from "../events";
export type Base = { id: string; created_at: string };
export type Profile = Base & {
  social_version?: string | null;
  user_id: string;
  display_name: string;
  city_id: string;
  locale: string;
  onboarded: boolean;
};
export type City = Base & { name_kk: string; name_ru: string };
export type Community = City & {
  category?: string;
  city_id: string;
  description_kk: string;
  description_ru: string;
};
export type Membership = Base & { user_id: string; community_id: string };
export type Post = Base & {
  author_id: string;
  community_id: string;
  body: string;
  status: string;
};
export type Comment = Base & {
  parent_id?: string | null;
  author_id: string;
  post_id: string;
  body: string;
  status: string;
};
export type Report = Base & {
  comment_id?: string | null;
  reporter_id: string;
  post_id: string;
  reason: string;
  status: string;
};
export type PostInteraction = Base & { user_id: string; post_id: string };
export type PostMedia = Base & {
  post_id: string;
  file_id: string;
  owner_id: string;
  position: number;
  mime: string;
  bytes: number;
  ready: boolean;
};
export type Connection = Base & {
  user_id: string;
  target_id: string;
  kind: "follow" | "mute" | "block";
};
export type Friendship = Base & {
  requester_id: string;
  recipient_id: string;
  request_id: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
};
export type FriendOperation =
  "send" | "accept" | "decline" | "cancel" | "remove";
export type DmPolicy = "everyone" | "friends" | "nobody";
export type MessageReportCategory =
  | "spam"
  | "harassment"
  | "threats"
  | "scam"
  | "other";
export type MessageReportStatus = "open" | "under_review" | "resolved";
export type ModerationOutcome =
  | "claimed"
  | "hide"
  | "dismiss"
  | "warn"
  | "uphold";
export type ModerationReportType = "post" | "comment" | "message";
export type UserPreference = Base & {
  user_id: string;
  dm_policy: DmPolicy;
  read_receipts: boolean;
};
export type MessageReport = Base & {
  dialog_id: string;
  message_id: string;
  reporter_id: string;
  reported_user_id: string;
  category: MessageReportCategory;
  description?: string | null;
  evidence_excerpt: string;
  evidence_created_at: string;
  status: MessageReportStatus;
  reviewer_id?: string | null;
};
export type ModerationDecision = Base & {
  report_type: ModerationReportType;
  report_id: string;
  reviewer_id: string;
  from_status: string;
  to_status: string;
  outcome: ModerationOutcome;
  reason: string;
};
export type Dialog = Base & {
  left_id: string;
  right_id: string;
  left_sent: number;
  right_sent: number;
  left_read: number;
  right_read: number;
  last_message_at: string;
};
export type Message = Base & {
  dialog_id: string;
  sender_id: string;
  sequence: number;
  body: string;
  reply_to_id?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
};
export type MessageAttachment = Base & {
  dialog_id: string;
  message_id: string;
  file_id: string;
  owner_id: string;
  file_name: string;
  mime: string;
  bytes: number;
  position: number;
  ready: boolean;
};
export type CityEvent = Base & {
  city_id: string;
  organizer_id: string;
  title: string;
  description: string;
  category: EventCategory;
  starts_at: string;
  ends_at: string;
  location: string;
  venue: string;
  capacity?: number | null;
  cover_file_id?: string | null;
  cover_mime?: string | null;
  status: EventStatus;
};
export type EventAttendee = Base & {
  event_id: string;
  user_id: string;
  status: "going";
};
export type Notification = Base & {
  recipient_id: string;
  actor_id: string;
  kind:
    | "like"
    | "comment"
    | "reply"
    | "follow"
    | "repost"
    | "friend_request"
    | "friend_accepted"
    | "direct_message"
    | "event_updated"
    | "event_cancelled";
  post_id?: string | null;
  comment_id?: string | null;
  is_read: boolean;
};
export type Rows = {
  post_likes: PostInteraction;
  post_reposts: PostInteraction;
  post_media: PostMedia;
  bookmarks: PostInteraction;
  connections: Connection;
  notifications: Notification;
  cities: City;
  profiles: Profile;
  communities: Community;
  community_memberships: Membership;
  posts: Post;
  comments: Comment;
  reports: Report;
  friendships: Friendship;
  dialogs: Dialog;
  messages: Message;
  message_attachments: MessageAttachment;
  user_preferences: UserPreference;
  message_reports: MessageReport;
  moderation_decisions: ModerationDecision;
  city_events: CityEvent;
  event_attendees: EventAttendee;
};
export type Table = keyof Rows;
export type Filter = {
  field: string;
  value: string | string[] | number | number[] | boolean;
};
export type Page = {
  limit?: number;
  offset?: number;
  after?: string;
  desc?: boolean;
};
export interface Repository {
  readonly supportsFriendships?: boolean;
  readonly supportsMessages?: boolean;
  readonly supportsMessageAttachments?: boolean;
  readonly supportsPreferences?: boolean;
  readonly supportsMessageReports?: boolean;
  readonly supportsModerationHistory?: boolean;
  readonly supportsEvents?: boolean;
  get<K extends Table>(table: K, id: string): Promise<Rows[K] | null>;
  list<K extends Table>(
    table: K,
    filters?: Filter[],
    page?: Page,
  ): Promise<Rows[K][]>;
  create<K extends Table>(
    table: K,
    id: string,
    data: Omit<Rows[K], keyof Base>,
  ): Promise<Rows[K]>;
  update<K extends Table>(
    table: K,
    id: string,
    data: Partial<Omit<Rows[K], keyof Base>>,
  ): Promise<Rows[K]>;
  delete(table: Table, id: string): Promise<void>;
  transaction<T>(work: (repo: Repository) => Promise<T>): Promise<T>;
}
export type Actor = { id: string; name: string };
