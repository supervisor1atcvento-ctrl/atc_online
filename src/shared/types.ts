export type ZoneId =
  | 'OPERATIVA'
  | 'COORDINADOR'
  | 'SALA_JUNTAS'
  | 'COMEDOR'
  | 'BANOS'
  | 'SHOWROOM';

export type AdherenceStatus =
  | 'WORKING'
  | 'OUT_OF_STATION'
  | 'MEETING'
  | 'BREAK'
  | 'RESTROOM'
  | 'SHOWROOM'
  | 'AFK';

export type UserRole =
  | 'ASESOR'
  | 'SUPERVISOR'
  | 'ANALISTA'
  | 'CAPTURISTA'
  | 'COORDINADOR';

export function isAdminRole(role: UserRole | string | undefined | null): boolean {
  return role === 'SUPERVISOR' || role === 'COORDINADOR';
}

export function canViewHeadcount(role: UserRole | string | undefined | null): boolean {
  return role === 'SUPERVISOR' || role === 'COORDINADOR' || role === 'ANALISTA';
}

export type FacingDir = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface AvatarConfig {
  skinColor: string;
  shirtColor: string;
  hairColor: string;
  hairStyle: 'short' | 'parted' | 'cap';
  hasHeadset: boolean;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  fullName: string;
  birthday: string;
  phone: string;
  role: UserRole;
  ventoCoins: number;
  assignedStation: string | null;
  avatar: AvatarConfig;
}

export interface HeadcountRow {
  id: string;
  email: string;
  displayName: string;
  fullName: string;
  birthday: string;
  phone: string;
  role: UserRole;
  assignedStation: string | null;
  ventoCoins: number;
  isActivated: boolean;
}

export interface OnlineAvatar {
  userId: string;
  socketId: string;
  email: string;
  displayName: string;
  role: UserRole;
  avatar: AvatarConfig;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facing: FacingDir;
  zone: ZoneId;
  status: AdherenceStatus;
  stationCode: string | null;
  assignedStation: string | null;
  ventoCoins: number;
  isMicEnabled: boolean;
  isSpeaking: boolean;
  lastActivityAt: number;
}

export interface StationAssignment {
  stationCode: string;
  cellGroup: 'CELULA_1' | 'CELULA_2' | 'COORDINADOR' | 'STAFF_ATC';
  seatRole: UserRole;
  x: number;
  y: number;
  userId: string | null;
  email: string | null;
  displayName: string | null;
}

export type RewardCategory = 'PERMISO' | 'MUSICA' | 'BENEFICIO' | 'ESPECIAL';

export interface RewardItem {
  id: string;
  name: string;
  description: string;
  category: RewardCategory;
  cost: number;
  isActive: boolean;
  createdAt: string;
}

export type RedemptionStatus = 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';

export interface RewardRedemption {
  id: string;
  rewardId: string;
  rewardName: string;
  category: RewardCategory;
  cost: number;
  userId: string;
  userName: string;
  userEmail: string;
  note: string;
  status: RedemptionStatus;
  handledBy: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string | null;
  recipientName: string | null;
  content: string;
  type: 'global' | 'private';
  createdAt: string;
}

export interface AdherenceSummaryRow {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  ventoCoins: number;
  assignedStation: string | null;
  currentZone: ZoneId | 'OFFLINE';
  currentStatus: AdherenceStatus | 'OFFLINE';
  workingSec: number;
  outOfStationSec: number;
  meetingSec: number;
  breakSec: number;
  restroomSec: number;
  showroomSec: number;
  afkSec: number;
  isOnline: boolean;
}

export interface YouTubeTrack {
  videoId: string;
  url: string;
  title: string;
  addedBy: string;
}

export interface YouTubeMusicState {
  status: 'playing' | 'paused' | 'stopped';
  videoId: string | null;
  title: string;
  baseTimeSec: number;
  updatedAt: number;
  updatedBy: string;
  queue: YouTubeTrack[];
}

export interface GmailAlertItem {
  id: string;
  subject: string;
  from: string;
  snippet: string;
  date: string;
}

export interface CalendarAlertEvent {
  id: string;
  summary: string;
  startIso: string;
  endIso: string;
  location?: string;
  hangoutLink?: string;
}
