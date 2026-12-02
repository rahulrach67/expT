import { Component, computed, inject, signal } from '@angular/core';
import { Sidenav } from '../sidenav/sidenav';
import { ReportPeriod, ReportService, ReportsSummary } from '../../../services/report.service';

export type UiPeriod = 'This Month' | 'Last 3 Months' | 'All Time';

@Component({
  imports: [Sidenav],
  selector: 'app-reports',
  styleUrl: './reports.css',
  templateUrl: './reports.html',
})
export class Reports {
  private readonly reportService = inject(ReportService);

  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly reportData = signal<ReportsSummary | null>(null);
  protected readonly selectedPeriod = signal<UiPeriod>('All Time');

  private readonly palette = [
    '#176b4d',
    '#2ea577',
    '#e49738',
    '#3b82a6',
    '#8b5cf6',
    '#d9534f',
    '#ec4899',
    '#64748b',
  ];

  protected readonly maxTrendAmount = computed(() => {
    const data = this.reportData();
    if (!data || data.monthlyTrends.length === 0) return 10000;
    const maxVal = Math.max(
      ...data.monthlyTrends.map((t) => Math.max(Number(t.payments), Number(t.receipts)))
    );
    return Math.max(maxVal, 1000);
  });

  protected readonly donutSegments = computed(() => {
    const breakdown = this.reportData()?.categoryBreakdown ?? [];
    if (breakdown.length === 0) return [];

    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return breakdown.map((item, idx) => {
      const pct = Math.max(0, Math.min(100, item.percentage));
      const dashLength = (pct / 100) * circumference;
      const segment = {
        category: item.category,
        total: item.total,
        percentage: item.percentage,
        color: this.palette[idx % this.palette.length],
        dashArray: `${dashLength} ${circumference}`,
        dashOffset: -offset,
      };
      offset += dashLength;
      return segment;
    });
  });

  constructor() {
    this.loadReport();
  }

  selectPeriod(period: UiPeriod): void {
    if (this.selectedPeriod() === period) return;
    this.selectedPeriod.set(period);
    this.loadReport();
  }

  loadReport(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    const periodMap: Record<UiPeriod, ReportPeriod> = {
      'This Month': 'month',
      'Last 3 Months': '3months',
      'All Time': 'all',
    };

    this.reportService.getSummary(periodMap[this.selectedPeriod()]).subscribe({
      next: (res) => {
        this.reportData.set(res);
        this.isLoading.set(false);
      },
      error: (err: { error?: { message?: string } }) => {
        this.errorMessage.set(err.error?.message ?? 'Unable to load financial reports.');
        this.isLoading.set(false);
      },
    });
  }

  getBarHeight(amount: number): number {
    const max = this.maxTrendAmount();
    if (max <= 0 || amount <= 0) return 0;
    return Math.min(100, Math.max(4, Math.round((amount / max) * 100)));
  }

  getCategoryColor(index: number): string {
    return this.palette[index % this.palette.length];
  }

  printReport(): void {
    window.print();
  }
}
