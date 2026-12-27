import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type BackupFileDto,
  BackupFileSchema,
  type ImportBackupResponseDto,
  ImportBackupResponseSchema,
  type PreviewBackupImportResponseDto,
  PreviewBackupImportResponseSchema,
} from "@/shared/contracts/backup.contract";
import {
  type AppSettingsDto,
  AppSettingsDtoSchema,
  type LoadDemoDataInput,
  type LoadDemoDataResponseDto,
  LoadDemoDataResponseSchema,
  type ResetAppDataInput,
  type ResetAppDataResponseDto,
  ResetAppDataResponseSchema,
  type UpdateSettingsInput,
} from "@/shared/contracts/settings.contract";
import { apiFetch } from "@/ui/api/http-client";

export const settingsKeys = {
  all: ["settings"] as const,
};

export function useSettings() {
  return useQuery<AppSettingsDto>({
    queryKey: settingsKeys.all,
    queryFn: () => apiFetch("/api/settings", AppSettingsDtoSchema),
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation<AppSettingsDto, Error, UpdateSettingsInput>({
    mutationFn: (input) =>
      apiFetch("/api/settings", AppSettingsDtoSchema, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
    },
  });
}

export function useExportBackup() {
  const queryClient = useQueryClient();

  return useMutation<BackupFileDto, Error, void>({
    mutationFn: () =>
      apiFetch("/api/backup/export", BackupFileSchema, {
        method: "GET",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: settingsKeys.all });
    },
  });
}

export function usePreviewBackupImport() {
  return useMutation<PreviewBackupImportResponseDto, Error, unknown>({
    mutationFn: (rawPayload) =>
      apiFetch("/api/backup/preview", PreviewBackupImportResponseSchema, {
        method: "POST",
        body: JSON.stringify(rawPayload),
      }),
  });
}

export function useImportBackup() {
  const queryClient = useQueryClient();

  return useMutation<ImportBackupResponseDto, Error, unknown>({
    mutationFn: (rawPayload) =>
      apiFetch("/api/backup/import", ImportBackupResponseSchema, {
        method: "POST",
        body: JSON.stringify(rawPayload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
}

export function useLoadDemoData() {
  const queryClient = useQueryClient();

  return useMutation<LoadDemoDataResponseDto, Error, LoadDemoDataInput>({
    mutationFn: (input) =>
      apiFetch("/api/settings/demo-data", LoadDemoDataResponseSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
}

export function useResetAppData() {
  const queryClient = useQueryClient();

  return useMutation<ResetAppDataResponseDto, Error, ResetAppDataInput>({
    mutationFn: (input) =>
      apiFetch("/api/settings/reset", ResetAppDataResponseSchema, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
}
