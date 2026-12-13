import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Sidenav } from '../sidenav/sidenav';
import { TransactionService } from '../../../services/transaction.service';
import { ReportService, ReportsSummary } from '../../../services/report.service';
import { BudgetService, Budget } from '../../../services/budget.service';
import { AuthService } from '../../../services/auth.service';

export interface DashboardTransactionItem {
  id: number;
  title: string;
  amount: number;
  type: 'Expense' | 'Income';
  category: string;
  date: string;
}

@Component({
  imports: [CommonModule, ReactiveFormsModule, RouterLink, Sidenav],
  selector: 'app-dashboard',
  styleUrl: './dashboard.scss',
  templateUrl: './dashboard.html',
})
export class Dashboard {
  private readonly txService = inject(TransactionService);
  private readonly reportService = inject(ReportService);
  private readonly budgetService = inject(BudgetService);
  private readonly authService = inject(AuthService);

  protected readonly showAddModal = signal(false);
  protected readonly isSavingExpense = signal(false);
  protected readonly expenseError = signal('');
  protected readonly expenseSuccess = signal('');

  protected readonly reportResource = rxResource({
    stream: () => this.reportService.getSummary('all'),
  });

  protected readonly budgetsResource = rxResource({
    stream: () => this.budgetService.getBudgets(),
    defaultValue: [] as Budget[],
  });

  protected readonly isLoading = computed(() => this.reportResource.isLoading());
  protected readonly reportData = computed<ReportsSummary | null>(() => this.reportResource.value() ?? null);
  protected readonly budgets = computed(() => this.budgetsResource.value());

  protected readonly expenseCategories = [
    'Food',
    'Travel',
    'Utilities',
    'Shopping',
    'Entertainment',
    'Healthcare',
    'Groceries',
    'Personal',
    'Other',
  ];

  protected readonly incomeCategories = ['Salary', 'Freelance', 'Investments', 'Refund', 'Gift', 'Other'];

  protected readonly expenseForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    amount: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1)] }),
    type: new FormControl<'Expense' | 'Income'>('Expense', { nonNullable: true, validators: [Validators.required] }),
    category: new FormControl('Food', { nonNullable: true, validators: [Validators.required] }),
    date: new FormControl(new Date().toISOString().split('T')[0], { nonNullable: true, validators: [Validators.required] }),
    notes: new FormControl('', { nonNullable: true }),
  });

  protected readonly availableCategories = computed(() => {
    return this.expenseForm.controls.type.value === 'Income' ? this.incomeCategories : this.expenseCategories;
  });

  protected readonly username = computed(() => {
    return this.authService.getUsername() ?? 'Rahul';
  });

  protected readonly greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  });

  protected readonly formattedDate = computed(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  });

  protected readonly totalIncome = computed(() => this.reportData()?.summary?.totalIncome ?? 0);
  protected readonly totalExpenses = computed(() => this.reportData()?.summary?.totalExpenses ?? 0);
  protected readonly netBalance = computed(() => this.reportData()?.summary?.netSavings ?? 0);
  protected readonly savingsRate = computed(() => this.reportData()?.summary?.savingsRate ?? 0);
  protected readonly totalTransactions = computed(() => this.reportData()?.summary?.totalTransactions ?? 0);

  protected readonly recentTransactions = computed<DashboardTransactionItem[]>(() => {
    return this.reportData()?.recentTransactions ?? [];
  });

  protected readonly topCategories = computed(() => {
    return (this.reportData()?.categoryBreakdown ?? []).slice(0, 4);
  });

  protected readonly totalBudget = computed(() => {
    return this.budgets().reduce((acc, b) => acc + Number(b.monthly_limit), 0);
  });

  protected readonly totalSpent = computed(() => {
    return this.budgets().reduce((acc, b) => acc + Number(b.spent), 0);
  });

  protected readonly budgetPercentage = computed(() => {
    const total = this.totalBudget();
    if (total <= 0) return 0;
    return Math.min(100, Math.round((this.totalSpent() / total) * 100));
  });

  protected readonly chartMaxVal = computed(() => {
    const trends = this.reportData()?.monthlyTrends;
    if (!trends || trends.length === 0) return 1000;
    return Math.max(...trends.map((t) => Math.max(Number(t.payments), Number(t.receipts))), 100);
  });

  protected readonly yAxisTicks = computed(() => {
    const max = this.chartMaxVal();
    return [max, Math.round(max * 0.75), Math.round(max * 0.5), Math.round(max * 0.25), 0].map((v) =>
      v >= 1000 ? `₹${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : `₹${v}`
    );
  });

  protected readonly chartData = computed(() => {
    const trends = this.reportData()?.monthlyTrends;
    if (trends && trends.length > 0) {
      const maxVal = this.chartMaxVal();
      return trends.map((t) => ({
        month: t.month,
        paymentsRaw: Number(t.payments),
        receiptsRaw: Number(t.receipts),
        payments: Math.min(100, Math.max(Number(t.payments) > 0 ? 4 : 0, Math.round((Number(t.payments) / maxVal) * 100))),
        receipts: Math.min(100, Math.max(Number(t.receipts) > 0 ? 4 : 0, Math.round((Number(t.receipts) / maxVal) * 100))),
      }));
    }
    return [];
  });

  constructor() {}

  loadDashboardData(): void {
    this.reportResource.reload();
    this.budgetsResource.reload();
  }

  setModalType(type: 'Expense' | 'Income'): void {
    this.expenseForm.patchValue({
      type,
      category: type === 'Income' ? 'Salary' : 'Food',
    });
  }

  openAddExpense(defaultType: 'Expense' | 'Income' = 'Expense'): void {
    this.expenseError.set('');
    this.expenseSuccess.set('');
    this.expenseForm.reset({
      title: '',
      amount: null,
      type: defaultType,
      category: defaultType === 'Income' ? 'Salary' : 'Food',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
    this.showAddModal.set(true);
  }

  closeAddExpense(): void {
    this.showAddModal.set(false);
    this.expenseError.set('');
  }

  @HostListener('document:keydown.escape')
  onEscapePress(): void {
    if (this.showAddModal()) {
      this.closeAddExpense();
    }
  }

  saveExpense(): void {
    if (this.expenseForm.invalid) {
      this.expenseForm.markAllAsTouched();
      return;
    }

    const val = this.expenseForm.getRawValue();
    if (!val.amount || val.amount <= 0) {
      this.expenseError.set('Please enter a valid amount.');
      return;
    }

    this.isSavingExpense.set(true);
    this.expenseError.set('');

    this.txService
      .createTransaction({
        title: val.title.trim(),
        amount: val.amount,
        type: val.type,
        category: val.category,
        date: val.date,
        notes: val.notes.trim() || undefined,
      })
      .subscribe({
        next: (created) => {
          this.isSavingExpense.set(false);
          this.showAddModal.set(false);
          this.expenseSuccess.set(
            `${created.type} "${created.title}" of ₹${Number(created.amount).toLocaleString('en-IN')} added successfully!`
          );
          this.loadDashboardData();
          setTimeout(() => {
            this.expenseSuccess.set('');
          }, 4500);
        },
        error: (err: { error?: { message?: string } }) => {
          this.isSavingExpense.set(false);
          this.expenseError.set(err.error?.message ?? 'Unable to save transaction. Please try again.');
        },
      });
  }

  getCategoryClass(category: string): string {
    const key = category?.toLowerCase() || '';
    if (key.includes('food')) return 'food';
    if (key.includes('travel')) return 'travel';
    if (key.includes('util')) return 'utilities';
    if (key.includes('shop')) return 'shopping';
    if (key.includes('entertain')) return 'entertainment';
    if (key.includes('health')) return 'healthcare';
    if (key.includes('groc')) return 'groceries';
    if (key.includes('person')) return 'personal';
    if (key.includes('salary') || key.includes('free') || key.includes('invest')) return 'income-cat';
    return 'other';
  }

  getCategoryInitial(category: string): string {
    return (category || 'E').charAt(0).toUpperCase();
  }

  formatTxDate(dateStr: string): string {
    if (!dateStr) return '';
    if (dateStr.includes('Today') || dateStr.includes('Yesterday')) return dateStr;
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(d);
    } catch {
      return dateStr;
    }
  }
}
