export interface AppSettings {
  readonly userId: string;
  readonly currency: string;
  readonly anomalyThresholdPct: number;
  readonly anomalyAlertsEnabled: boolean;
  readonly lastBackupAt: string | null;
  readonly updatedAt: string;
}
