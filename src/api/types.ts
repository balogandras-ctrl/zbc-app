import type { AccessDecision } from '../lib/catalog';

export type Role = 'USER' | 'ADMIN';
/** Membership tier: decides the stripe on the card (FREE none, PAID blue, ZBC gold). Set by admins only. */
export type Tier = 'FREE' | 'PAID' | 'ZBC';
export type CardPreset = 'navy' | 'ocean' | 'forest' | 'plum' | 'graphite' | 'sand' | 'gold';
export type Badge = 'member' | 'founder';

/** Own profile (SQL function me). Never shown to other members as-is. */
export interface Member {
  id: string;
  email: string;
  role: Role;
  isAdmin: boolean;
  emailVerified: boolean;
  passwordChanged: boolean;
  profileComplete: boolean;
  membershipTier: Tier;
  tags: string[];
  badges: Badge[];
  cardBackgroundPreset: CardPreset | null;
  cardBackgroundUrl: string | null;
  fullName: string | null;
  /** Greeting name; its own field, never derived from fullName (Hungarian order puts the surname first). */
  firstName: string | null;
  companyName: string | null;
  bio: string | null;
  photoUrl: string | null;
  contactEmail: string | null;
  phone: string | null;
  showContactEmail: boolean;
  showPhone: boolean;
  jobTitle?: string | null;
  mainSpecialization?: string | null;
  website?: string | null;
  linkedin?: string | null;
  ketiScore: number;
  ketiGivenCards: number;
  ketiReceivedCards: number;
  ketiReceivedValue: number;
}

/** Member directory entry (search, leaderboards). */
export interface MemberSummary {
  id: string;
  fullName: string | null;
  companyName?: string | null;
  jobTitle?: string | null;
  mainSpecialization?: string | null;
  photoUrl?: string | null;
  tier?: Tier;
  email?: string;
  ketiScore: number;
  ketiGivenCards: number;
  ketiReceivedCards: number;
  ketiReceivedValue: number;
}

/** A business card as others see it: the only shape that leaves the owner's account. */
export interface Card {
  id: string;
  fullName: string | null;
  companyName: string | null;
  jobTitle: string | null;
  bio: string | null;
  photoUrl: string | null;
  tier: Tier;
  badges: Badge[];                     // 'member' = ZBC tier check, 'founder' = admin tag "alapító"
  backgroundPreset: CardPreset | null; // null = the tier's default background
  backgroundUrl: string | null;        // custom uploaded image (wins over the preset)
  contactEmail: string | null; // only when the owner enabled it
  phone: string | null;        // only when the owner enabled it
}

export interface ContactListItem {
  id: string;
  fullName: string | null;
  companyName: string | null;
  photoUrl: string | null;
  tier: Tier;
  badges: Badge[];
  addedAt: string;
}
export interface ContactPage { items: ContactListItem[]; nextCursor: string | null }
export interface ContactDetail extends Card { addedAt: string }

export interface QrIssued { token: string; url: string; expiresAt: string; ttlMinutes: number }
export type QrStatus = 'ok' | 'invalid' | 'expired' | 'revoked' | 'used' | 'self' | 'pending_approval' | 'declined' | 'already_redeemed';

/** The QR owner's view of their current code (GET /qr/mine). */
export type QrMine =
  | { status: 'none' }
  | { status: 'open'; expiresAt: string }
  | { status: 'expired'; expiresAt: string }
  | { status: 'requested'; expiresAt: string; requestedAt: string; requester: Card | null }
  | { status: 'redeemed'; contact: Card; redeemedAt: string };
export interface QrPreview {
  status: QrStatus;
  message: string | null;
  expiresAt: string | null;
  issuer: Card | null;
  me: Card;
  profileComplete: boolean;
}

export interface GratitudeCard {
  id: string;
  senderId: string;
  recipientId: string;
  message: string;
  valuePoints: number; // 1..5
  createdAt: string;
}

export interface MyStats {
  me: MemberSummary;
  memberCount: number;
  totalCards: number;
  totalCardValue: number;
  givenCards: number;
  givenValue: number;
  receivedCards: number;
  receivedValue: number;
  rank: number;
  topGiven: MemberSummary[];
  topReceived: MemberSummary[];
  topReceivedValue: MemberSummary[];
  topKeti: MemberSummary[];
}

export type ProfilePatch = Partial<Pick<Member, 'fullName' | 'firstName' | 'companyName' | 'jobTitle' | 'bio' | 'contactEmail' | 'phone' | 'showContactEmail' | 'showPhone' | 'website' | 'linkedin' | 'cardBackgroundPreset'>>;

/** Server-resolved access snapshot for the home catalog (GET /home). */
export interface HomeAccessSnapshot {
  userId: string;
  evaluatedAt: string;
  decisions: Record<string, AccessDecision>;
  canPurchaseMatcha: boolean;
  canRegisterForMatchaEvent: boolean;
}
export interface HomeData { firstName: string | null; access: HomeAccessSnapshot }

export class ApiError extends Error {
  constructor(message: string, public code: string, public status: number) { super(message); }
}

/** Kapcsolatkereső (directory search + connection requests with two-sided consent). */
export type Relation = 'none' | 'contact' | 'pending_out' | 'pending_in';
export interface ConnectionHit extends MemberSummary { relation: Relation; requestId: string | null }
export interface ConnectionRequests {
  incoming: { id: string; from: Card; createdAt: string }[];
  outgoing: { id: string; to: MemberSummary; createdAt: string }[];
}
export type NotificationItem =
  | { type: 'connection_request' | 'qr_request'; id: string; from: Card; createdAt: string }
  | { type: 'gratitude_card'; id: string; from: Card; createdAt: string; valuePoints: number; message: string }
  | { type: 'message'; id: string; from: Card; createdAt: string; count: number };   // id = the sender (opens the thread)
export interface Notifications { items: NotificationItem[]; unread: number; unreadMessages: number }
/** A card in the Kapott / Küldött lists. */
export interface GratitudeCardItem { id: string; valuePoints: number; message: string; createdAt: string; seenAt: string | null; sender: CardParty; recipient: CardParty }
export interface CardParty { id: string; fullName: string | null; companyName: string | null; photoUrl: string | null; tier: Tier }

/** Direct messages between mutual contacts (text and/or one image); history kept per pair. */
export interface Message { id: string; senderId: string; recipientId: string; body: string | null; imageUrl: string | null; createdAt: string; readAt: string | null; editedAt: string | null; deletedAt: string | null }
export interface MessagePeer { id: string; fullName: string | null; companyName: string | null; photoUrl: string | null; tier: Tier; deleted: boolean }
export interface Conversation { peer: MessagePeer; last: Message; unread: number }
export interface ThreadPage { peer: MessagePeer; canWrite: boolean; items: Message[]; nextBefore: string | null }

/** Audience designation; separate from attendee tracking and future registration permissions. */
export type EventAudience = 'OPEN' | 'ZBC_ONLY';

/** Club calendar event (admin-managed) with the attached members. */
export interface ClubEvent {
  id: string; title: string; description: string | null; location: string | null; startsAt: string; endsAt: string | null; audience: EventAudience;
  attendees: { id: string; fullName: string | null; companyName: string | null; photoUrl: string | null }[];
  attending: boolean;
}
/** The member's own Google Calendar entry (week / day view only). */
export interface GoogleEvent { id: string; title: string; location: string | null; startsAt: string; endsAt: string | null; allDay: boolean }
export interface GoogleStatus { available: boolean; connected: boolean; email: string | null; lastSyncAt: string | null; lastError: string | null }
export type ConnectionAnswer = { status: 'accepted'; contact: Card } | { status: 'pending'; id: string } | { status: 'declined' };
