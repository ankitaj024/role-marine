export class VesselStatsDto {
    totalDefects: string;
    openDefects: string;
    closedDefects: string;
    openDefectsPercentage: string;

    // New Metrics
    criticalDefects: string;
    overdueDefects: string;
    avgCloseTime: string;
    rcaActive: string;
    resolutionRate: string;
}
