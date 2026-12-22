export interface Notification {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  read: boolean;
  requestId: string | null;
  approvalRequired: boolean;
}
