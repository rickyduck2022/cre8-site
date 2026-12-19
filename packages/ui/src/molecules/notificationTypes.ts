export type NotificationType = "success" | "error" | "info";

export interface NotificationMessage {
  id: string;
  message: string;
  type: NotificationType;
  createdAt: string;
  read: boolean;
  conversationId?: string;
}

export interface UploadProgressState {
  phase: "uploading" | "publishing";
  fileName: string;
  progress: number;
}

export interface UploadResult {
  domain?: string;
  destination?: string;
  skipped?: boolean;
  progress?: number;
  /** Set when the media was saved but a later delivery failed. Renders the saved-privately label. */
  saved?: boolean;
  id: string;
  message: string;
  type: "success" | "error";
}
