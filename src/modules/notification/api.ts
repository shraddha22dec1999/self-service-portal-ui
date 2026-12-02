import { request } from "../../core/http";
import type { Notification } from "./types";

/** notification-service, through the BFF. */
export const notificationApi = {
  markRead: (user: string, id: number) =>
    request<Notification>(user, `/api/v1/notifications/${id}/read`, { method: "POST" }),
};
