import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Sidenav } from '../sidenav/sidenav';
import { Budget, BudgetService } from '../../../services/budget.service';

@Component({
  imports: [ReactiveFormsModule, Sidenav],
  selector: 'app-budgets',
  styleUrl: './budgets.scss',
  templateUrl: './budgets.html',
})
export class Budgets {
  private readonly budgetService = inject(BudgetService);

  protected readonly isSaving = signal(false);
  protected readonly actionError = signal('');
  protected readonly showSetForm = signal(false);

  protected readonly budgetsResource = rxResource({
    stream: () => this.budgetService.getBudgets(),
    defaultValue: [] as Budget[],
  });

  protected readonly budgets = computed(() => this.budgetsResource.value());
  protected readonly isLoading = computed(() => this.budgetsResource.isLoading());
  protected readonly errorMessage = computed(() => {
    const manualErr = this.actionError();
    if (manualErr) return manualErr;
    const resErr = this.budgetsResource.error() as { error?: { message?: string } } | undefined;
    return resErr ? (resErr.error?.message ?? 'Unable to load budgets.') : '';
  });

  protected readonly categories = [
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

  protected readonly budgetForm = new FormGroup({
    category: new FormControl('Food', { nonNullable: true, validators: [Validators.required] }),
    monthly_limit: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(100)] }),
  });

  protected readonly totalBudget = computed(() =>
    this.budgets().reduce((acc, b) => acc + Number(b.monthly_limit), 0)
  );

  protected readonly totalSpent = computed(() =>
    this.budgets().reduce((acc, b) => acc + Number(b.spent), 0)
  );

  protected readonly totalRemaining = computed(() =>
    Math.max(0, this.totalBudget() - this.totalSpent())
  );

  protected readonly overallPercentage = computed(() => {
    const total = this.totalBudget();
    if (total <= 0) return 0;
    return Math.min(100, Math.round((this.totalSpent() / total) * 100));
  });

  protected readonly remainingDaysInMonth = computed(() => {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Math.max(1, lastDay - now.getDate() + 1);
  });

  protected readonly dailySafeSpend = computed(() => {
    return Math.round(this.totalRemaining() / this.remainingDaysInMonth());
  });

  protected readonly alertBudgets = computed(() => {
    return this.budgets().filter((b) => b.percentage >= 85);
  });

  protected readonly unbudgetedCategories = computed(() => {
    const existing = new Set(this.budgets().map((b) => b.category.toLowerCase()));
    return this.categories.filter((c) => !existing.has(c.toLowerCase()));
  });

  constructor() {}

  loadBudgets(): void {
    this.actionError.set('');
    this.budgetsResource.reload();
  }

  toggleSetForm(existing?: Budget, presetCategory?: string): void {
    if (this.showSetForm() && !existing && !presetCategory) {
      this.showSetForm.set(false);
      return;
    }

    if (existing) {
      this.budgetForm.reset({
        category: existing.category,
        monthly_limit: existing.monthly_limit,
      });
    } else {
      this.budgetForm.reset({
        category: presetCategory ?? 'Food',
        monthly_limit: null,
      });
    }
    this.showSetForm.set(true);
  }

  saveBudget(): void {
    if (this.budgetForm.invalid) {
      this.budgetForm.markAllAsTouched();
      return;
    }

    const val = this.budgetForm.getRawValue();
    if (!val.monthly_limit || val.monthly_limit <= 0) return;

    this.isSaving.set(true);
    this.actionError.set('');

    this.budgetService
      .saveBudget({
        category: val.category,
        monthly_limit: val.monthly_limit,
      })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.showSetForm.set(false);
          this.loadBudgets();
        },
        error: (err: { error?: { message?: string } }) => {
          this.actionError.set(err.error?.message ?? 'Unable to save budget.');
          this.isSaving.set(false);
        },
      });
  }

  deleteBudget(budget: Budget): void {
    if (!confirm(`Remove budget for ${budget.category}?`)) return;

    this.budgetService.deleteBudget(budget.id).subscribe({
      next: () => {
        this.budgetsResource.update((prev) => prev.filter((b) => b.id !== budget.id));
      },
      error: (err: { error?: { message?: string } }) => {
        this.actionError.set(err.error?.message ?? 'Unable to delete budget.');
      },
    });
  }

  getStatusClass(pct: number): string {
    if (pct >= 100) return 'danger';
    if (pct >= 75) return 'warning';
    return 'safe';
  }
}
