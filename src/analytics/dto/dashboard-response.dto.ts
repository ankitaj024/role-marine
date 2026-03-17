export class StatsDto {
    totalDefects: string;
    openDefects: string;
    closedDefects: string;
    openDefectsPercentage: string;

    // New Metrics
    criticalDefects: string;
    overdueDefects: string;
    avgCloseTime: string;
    rcaActive: string;
}

export class LineChartDataDto {
    date: string;
    value: number;
}

export class SankeyNodeDto {
    name: string;
    value: number;
}

export class SankeyLinkDto {
    source: number;
    target: number;
    value: number;
}

export class SankeyDataDto {
    nodes: SankeyNodeDto[];
    links: SankeyLinkDto[];
}

export class VesselBarDataDto {
    name: string;
    Open: number;
    Closed: number;
}

export class TableDataDto {
    defectCode: string;
    fleet: string;
    vessel: string;
    equipment: string;
    department: string;
    description: string;
    incidentDate: string;
    dateCreated: string;
    status: string;
    nbDays: number;
    aging: string;
    targetClosingDate: string;
}

export class FleetPieDataDto {
    name: string;
    value: number;
    color: string;
}

export class EventCategoryDataDto {
    name: string;
    value: number;
}

export class AgingDataDto {
    name: string;
    value: number;
}

export class DepartmentPieDataDto {
    name: string;
    value: number;
    color: string;
}

export class AnalyticsDashboardDataDto {
    stats: StatsDto;
    lineChartData: LineChartDataDto[];
    sankeyData: SankeyDataDto;
    vesselBarData: VesselBarDataDto[];
    tableData: TableDataDto[];
    fleetPieData: FleetPieDataDto[];
    vesselReportsData: VesselBarDataDto[];
    eventCategoryData: EventCategoryDataDto[];
    agingData: AgingDataDto[];
    departmentPieData: DepartmentPieDataDto[];
}
