import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
    AnalyticsDashboardDataDto,
    StatsDto,
    LineChartDataDto,
    SankeyDataDto,
    VesselBarDataDto,
    TableDataDto,
    FleetPieDataDto,
    EventCategoryDataDto,
    AgingDataDto,
    DepartmentPieDataDto,
} from './dto/dashboard-response.dto';
import { DefectStatus, DefectSeverity, EquipmentCategory, WorkflowStatus } from '@prisma/client';

@Injectable()
export class AnalyticsService {
    constructor(private readonly prisma: PrismaService) { }

    async getDashboardData(
        companyId: string,
        vesselIds?: string | string[],
        fleetIds?: string | string[],
        statuses?: string | string[],
        severities?: string | string[],
        categories?: string | string[],
        workflowStatuses?: string | string[],
        fromDate?: string,
        toDate?: string,
    ): Promise<AnalyticsDashboardDataDto> {
        // 1. Fetch all relevant defects for aggregation (lightweight selection)
        const whereClause: any = {
            companyId,
            isDeleted: false,
        };

        const parseList = (val?: string | string[]) => {
            if (!val) return undefined;
            if (Array.isArray(val)) return val.map(item => item.trim()).filter(Boolean);

            const trimmed = val.trim();
            if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed)) return parsed.map(item => String(item).trim()).filter(Boolean);
                } catch (e) { /* fallback to split */ }
            }
            return trimmed.split(',').map(item => item.trim()).filter(Boolean);
        };

        const parseEnumList = (val?: string | string[]) => {
            if (!val) return undefined;
            if (Array.isArray(val)) return val.map(item => item.trim().toUpperCase()).filter(Boolean);

            const trimmed = val.trim();
            if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed)) return parsed.map(item => String(item).trim().toUpperCase()).filter(Boolean);
                } catch (e) { /* fallback to split */ }
            }
            return trimmed.split(',').map(item => item.trim().toUpperCase()).filter(Boolean);
        };

        const parsedVesselIds = parseList(vesselIds);
        if (parsedVesselIds && parsedVesselIds.length > 0) {
            whereClause.vesselId = { in: parsedVesselIds };
        }

        const parsedFleetIds = parseList(fleetIds);
        if (parsedFleetIds && parsedFleetIds.length > 0) {
            whereClause.fleetId = { in: parsedFleetIds };
        }

        const parsedStatuses = parseEnumList(statuses);
        if (parsedStatuses && parsedStatuses.length > 0) {
            whereClause.status = { in: parsedStatuses as any[] };
        }

        const parsedSeverities = parseEnumList(severities);
        if (parsedSeverities && parsedSeverities.length > 0) {
            whereClause.severity = { in: parsedSeverities as any[] };
        }

        const parsedCategories = parseEnumList(categories);
        if (parsedCategories && parsedCategories.length > 0) {
            whereClause.equipmentCategory = { in: parsedCategories as any[] };
        }

        const parsedWorkflowStatuses = parseEnumList(workflowStatuses);
        if (parsedWorkflowStatuses && parsedWorkflowStatuses.length > 0) {
            whereClause.workflowStatus = { in: parsedWorkflowStatuses as any[] };
        }

        if (fromDate || toDate) {
            whereClause.reportedAt = {};
            if (fromDate) {
                whereClause.reportedAt.gte = new Date(fromDate);
            }
            if (toDate) {
                const to = new Date(toDate);
                to.setHours(23, 59, 59, 999);
                whereClause.reportedAt.lte = to;
            }
        }

        const allDefects = await this.prisma.defect.findMany({
            where: whereClause,
            select: {
                id: true,
                status: true,
                severity: true,
                createdAt: true,
                reportedAt: true,
                targetCloseDate: true,
                actualCloseDate: true,
                defectCategory: true,
                department: true,
                rootCauseAnalysis: true,
                vessel: {
                    select: {
                        id: true,
                        vesselName: true,
                    },
                },
                fleet: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
            },
        });

        const stats = this.calculateStats(allDefects);
        const lineChartData = this.calculateLineChartData(allDefects);
        const sankeyData = this.calculateSankeyData(stats);
        const vesselBarData = this.calculateVesselBarData(allDefects);
        const fleetPieData = this.calculateFleetPieData(allDefects);
        const eventCategoryData = this.calculateEventCategoryData(allDefects);
        const agingData = this.calculateAgingData(allDefects);
        const departmentPieData = this.calculateDepartmentPieData(allDefects);

        // Fetch Table Data separately to get details
        const tableData = await this.fetchTableData(whereClause);

        return {
            stats,
            lineChartData,
            sankeyData,
            vesselBarData,
            fleetPieData,
            vesselReportsData: vesselBarData, // Re-using vesselBarData as per mock structure similarity
            eventCategoryData,
            agingData,
            departmentPieData,
            tableData,
        };
    }

    private calculateStats(defects: any[]): StatsDto {
        const totalDefects = defects.length;
        const closedDefects = defects.filter((d) => d.status === DefectStatus.CLOSED).length;
        const openDefects = totalDefects - closedDefects;
        const openDefectsPercentage = totalDefects > 0
            ? ((openDefects / totalDefects) * 100).toFixed(2) + '%'
            : '0%';

        // 1. Critical Defects Count
        const criticalDefects = defects.filter((d) => d.severity === DefectSeverity.CRITICAL).length;

        // 2. Overdue Defects Count (Deadline passed & not closed)
        const now = new Date();
        const overdueDefects = defects.filter((d) =>
            d.status !== DefectStatus.CLOSED &&
            d.targetCloseDate &&
            new Date(d.targetCloseDate) < now
        ).length;

        // 3. Average Close Time Math
        const closedDefectsList = defects.filter((d) => d.status === DefectStatus.CLOSED && d.actualCloseDate && d.createdAt);
        const totalCloseTime = closedDefectsList.reduce((sum, d) => {
            const closed = new Date(d.actualCloseDate).getTime();
            const created = new Date(d.createdAt).getTime();
            return sum + (closed - created);
        }, 0);
        const avgCloseTimeMs = closedDefectsList.length > 0 ? totalCloseTime / closedDefectsList.length : 0;
        const avgCloseTimeDays = (avgCloseTimeMs / (1000 * 60 * 60 * 24)).toFixed(1);

        // 4. RCA Active Count
        const rcaActive = defects.filter((d) =>
            d.rootCauseAnalysis &&
            d.rootCauseAnalysis.trim().length > 0 &&
            d.status !== DefectStatus.CLOSED
        ).length;

        return {
            totalDefects: totalDefects.toLocaleString(),
            openDefects: openDefects.toLocaleString(),
            closedDefects: closedDefects.toLocaleString(),
            openDefectsPercentage,
            criticalDefects: criticalDefects.toLocaleString(),
            overdueDefects: overdueDefects.toLocaleString(),
            avgCloseTime: avgCloseTimeDays,
            rcaActive: rcaActive.toLocaleString(),
        };
    }

    private calculateLineChartData(defects: any[]): LineChartDataDto[] {
        // Group by Month-Year (e.g., "Jan 2024") or just Month if range is small, 
        // but mock shows hybrid "YYYY" then "Mon". 
        // Let's implement a standard "Mon YYYY" grouping for simplicity and robustness.
        const grouped = defects.reduce((acc, curr) => {
            const date = new Date(curr.createdAt);
            const key = date.toLocaleString('default', { month: 'short', year: 'numeric' }); // e.g., "Jan 2024"
            acc[key] = (acc[key] || 0) + 1;
            return acc;
        }, {});

        // Sort by date (parsing keys)
        return Object.entries(grouped)
            .map(([date, value]) => ({ date, value: Number(value) }))
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }

    private calculateSankeyData(stats: StatsDto): SankeyDataDto {
        // Basic Sankey based on Stats
        // Parsing strings back to numbers (removing commas and %)
        const total = parseFloat(stats.totalDefects.replace(/,/g, ''));
        const closed = parseFloat(stats.closedDefects.replace(/,/g, ''));
        const open = parseFloat(stats.openDefects.replace(/,/g, ''));

        const closedPct = total > 0 ? (closed / total) * 100 : 0;
        const openPct = total > 0 ? (open / total) * 100 : 0;

        return {
            nodes: [
                { name: 'Total Defects %', value: 100 },
                { name: 'Closed', value: parseFloat(closedPct.toFixed(2)) },
                { name: 'Open', value: parseFloat(openPct.toFixed(2)) },
            ],
            links: [
                { source: 0, target: 1, value: parseFloat(closedPct.toFixed(2)) },
                { source: 0, target: 2, value: parseFloat(openPct.toFixed(2)) },
            ],
        };
    }

    private calculateVesselBarData(defects: any[]): VesselBarDataDto[] {
        const grouped = defects.reduce((acc, curr) => {
            const name = curr.vessel?.vesselName || 'Unknown Vessel';
            if (!acc[name]) {
                acc[name] = { name, Open: 0, Closed: 0 };
            }
            if (curr.status === DefectStatus.CLOSED) {
                acc[name].Closed++;
            } else {
                acc[name].Open++;
            }
            return acc;
        }, {});

        return Object.values(grouped);
    }

    private calculateFleetPieData(defects: any[]): FleetPieDataDto[] {
        const grouped = defects.reduce((acc, curr) => {
            const name = curr.fleet?.name || 'Unassigned';
            acc[name] = (acc[name] || 0) + 1;
            return acc;
        }, {});

        // Predefined colors or generate them
        const colors = ['#7C3AED', '#F97316', '#2DD4BF', '#FDE68A', '#1E3A8A', '#3B82F6'];

        return Object.entries(grouped).map(([name, value], index) => ({
            name,
            value: Number(value),
            color: colors[index % colors.length],
        }));
    }

    private calculateEventCategoryData(defects: any[]): EventCategoryDataDto[] {
        const grouped = defects.reduce((acc, curr) => {
            const name = curr.defectCategory || 'Uncategorized';
            acc[name] = (acc[name] || 0) + 1;
            return acc;
        }, {});

        return Object.entries(grouped)
            .map(([name, value]) => ({ name, value: Number(value) }))
            .sort((a, b) => b.value - a.value); // Sort desc
    }

    private calculateDepartmentPieData(defects: any[]): DepartmentPieDataDto[] {
        const grouped = defects.reduce((acc, curr) => {
            const name = curr.department || 'Unassigned';
            acc[name] = (acc[name] || 0) + 1;
            return acc;
        }, {});

        const colors = ['#7C3AED', '#F97316', '#1E3A8A', '#3B82F6', '#2DD4BF', '#172554'];

        return Object.entries(grouped)
            .map(([name, value], index) => ({
                name,
                value: Number(value),
                color: colors[index % colors.length]
            }));
    }

    private calculateAgingData(defects: any[]): AgingDataDto[] {
        const now = new Date();
        const buckets = {
            '0-90': 0,
            '90-180': 0,
            '180-365': 0,
            '>365': 0,
        };

        defects.forEach((d) => {
            // Only count OPEN defects for aging (usually)
            if (d.status !== DefectStatus.CLOSED && d.reportedAt) {
                const reported = new Date(d.reportedAt);
                const diffTime = Math.abs(now.getTime() - reported.getTime());
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                if (diffDays <= 90) buckets['0-90']++;
                else if (diffDays <= 180) buckets['90-180']++;
                else if (diffDays <= 365) buckets['180-365']++;
                else buckets['>365']++;
            }
        });

        return [
            { name: '>365', value: buckets['>365'] },
            { name: '180-365', value: buckets['180-365'] },
            { name: '90-180', value: buckets['90-180'] },
            { name: '0-90', value: buckets['0-90'] },
        ];
    }

    private async fetchTableData(whereClause: any): Promise<TableDataDto[]> {
        const defects = await this.prisma.defect.findMany({
            where: whereClause,
            take: 10, // Top 10 most recent
            orderBy: { createdAt: 'desc' },
            include: {
                vessel: true,
                fleet: true,
            },
        });

        return defects.map((d) => {
            const now = new Date();
            const reported = new Date(d.reportedAt || d.createdAt);
            const diffTime = Math.abs(now.getTime() - reported.getTime());
            const nbDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            let aging = '0-90';
            if (nbDays > 365) aging = '>365';
            else if (nbDays > 180) aging = '180-365';
            else if (nbDays > 90) aging = '90-180';

            return {
                defectCode: d.defectNumber,
                fleet: d.fleet?.name || 'N/A',
                vessel: d.vessel?.vesselName || 'N/A',
                equipment: d.equipmentSubcatagory ? `${d.equipmentCategory} - ${d.equipmentSubcatagory}` : d.equipmentCategory,
                department: d.department || 'N/A',
                description: d.descriptionOfDefect || '',
                incidentDate: d.reportedAt ? new Date(d.reportedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-') : '',
                dateCreated: new Date(d.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-'),
                status: d.status,
                nbDays,
                aging,
                targetClosingDate: d.targetCloseDate ? new Date(d.targetCloseDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }).replace(/ /g, '-') : '',
            };
        });
    }
}
