import { api } from "./client";

export type AdminEmailLog = {
  id: string;
  userId?: string | null;
  orgId?: string | null;
  toEmail: string;
  subject: string;
  kind: string;
  status: string;
  messageId?: string | null;
  smtpResponse?: string | null;
  error?: string | null;
  sentAt: string;
};

export type AdminUserInfo = {
  id: string;
  name: string;
  email: string;
  role: "OWNER" | "MANAGER" | "EMPLOYEE";
  orgId?: string;
  orgName: string;
  tariffId?: string | null;
  trialEndsAt?: string | null;
  tariffExpiresAt?: string | null;
  createdAt: string;
};

export const adminApi = {
  getDatabase: async (): Promise<AdminUserInfo[]> => {
    const { data } = await api.get<AdminUserInfo[]>("/admin/db-info");
    return data;
  },
  getEmailLogs: async (userId: string, limit = 100): Promise<AdminEmailLog[]> => {
    const { data } = await api.get<AdminEmailLog[]>(`/admin/users/${userId}/email-logs`, {
      params: { limit },
    });
    return data;
  },
  deleteUsers: async (userIds: string[]) => {
    const { data } = await api.delete("/admin/users", { data: { userIds } });
    return data;
  }
};
