import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Sidenav } from '../sidenav/sidenav';
import { Transaction, TransactionService } from '../../../services/transaction.service';

export type SortOption = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

@Component({
  imports: [ReactiveFormsModule, Sidenav],
  selector: 'app-transactions',
  styleUrl: './transactions.scss',
  templateUrl: './transactions.html',
})
export class Transactions {
  private readonly txService = inject(TransactionService);
  protected readonly Math = Math;

  protected readonly isSaving = signal(false);
  protected readonly actionError = signal('');
  protected readonly successMessage = signal('');
  protected readonly showAddForm = signal(false);
  protected readonly editingId = signal<number | null>(null);

  protected readonly transactionsResource = rxResource({
    stream: () => this.txService.getTransactions(),
    defaultValue: [] as Transaction[],
  });

  protected readonly transactions = computed(() => this.transactionsResource.value());
  protected readonly isLoading = computed(() => this.transactionsResource.isLoading());
  protected readonly errorMessage = computed(() => {
    const manualErr = this.actionError();
    if (manualErr) return manualErr;
    const resErr = this.transactionsResource.error() as { error?: { message?: string } } | undefined;
    return resErr ? (resErr.error?.message ?? 'Unable to load transactions.') : '';
  });

  protected readonly filterType = signal<'All' | 'Expense' | 'Income'>('All');
  protected readonly filterCategory = signal<string>('All');
  protected readonly filterMonth = signal<string>('All');
  protected readonly sortBy = signal<SortOption>('date-desc');
  protected readonly searchQuery = signal<string>('');

  protected readonly categories = [
    'Food',
    'Travel',
    'Utilities',
    'Shopping',
    'Entertainment',
    'Healthcare',
    'Groceries',
    'Personal',
    'Salary',
    'Freelance',
    'Investments',
    'Other',
  ];

  protected readonly txForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    amount: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1)] }),
    type: new FormControl<'Expense' | 'Income'>('Expense', { nonNullable: true, validators: [Validators.required] }),
    category: new FormControl('Food', { nonNullable: true, validators: [Validators.required] }),
    date: new FormControl(new Date().toISOString().split('T')[0], { nonNullable: true, validators: [Validators.required] }),
    notes: new FormControl('', { nonNullable: true }),
  });

  protected readonly availableMonths = computed(() => {
    const months = new Set<string>();
    for (const tx of this.transactions()) {
      if (tx.date && tx.date.length >= 7) {
        months.add(tx.date.slice(0, 7));
      }
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  });

  protected readonly totalIncome = computed(() =>
    this.transactions()
      .filter((t) => t.type === 'Income')
      .reduce((sum, t) => sum + Number(t.amount), 0)
  );

  protected readonly totalExpenses = computed(() =>
    this.transactions()
      .filter((t) => t.type === 'Expense')
      .reduce((sum, t) => sum + Number(t.amount), 0)
  );

  protected readonly netBalance = computed(() => this.totalIncome() - this.totalExpenses());

  protected readonly filteredTransactions = computed(() => {
    let list = [...this.transactions()];
    const type = this.filterType();
    const cat = this.filterCategory();
    const month = this.filterMonth();
    const sort = this.sortBy();
    const query = this.searchQuery().toLowerCase().trim();

    if (type !== 'All') {
      list = list.filter((t) => t.type === type);
    }
    if (cat !== 'All') {
      list = list.filter((t) => t.category.toLowerCase() === cat.toLowerCase());
    }
    if (month !== 'All') {
      list = list.filter((t) => t.date && t.date.startsWith(month));
    }
    if (query) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          t.category.toLowerCase().includes(query) ||
          (t.notes && t.notes.toLowerCase().includes(query))
      );
    }

    list.sort((a, b) => {
      if (sort === 'date-desc') return b.date.localeCompare(a.date) || b.id - a.id;
      if (sort === 'date-asc') return a.date.localeCompare(b.date) || a.id - b.id;
      if (sort === 'amount-desc') return Number(b.amount) - Number(a.amount);
      return Number(a.amount) - Number(b.amount);
    });

    return list;
  });

  protected readonly filteredNet = computed(() =>
    this.filteredTransactions().reduce(
      (sum, t) => sum + (t.type === 'Income' ? Number(t.amount) : -Number(t.amount)),
      0
    )
  );

  constructor() {}

  loadTransactions(): void {
    this.actionError.set('');
    this.transactionsResource.reload();
  }

  toggleAddForm(): void {
    if (this.showAddForm() && !this.editingId()) {
      this.showAddForm.set(false);
      return;
    }
    this.editingId.set(null);
    this.txForm.reset({
      title: '',
      amount: null,
      type: 'Expense',
      category: 'Food',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
    this.showAddForm.set(true);
  }

  startEdit(tx: Transaction): void {
    this.editingId.set(tx.id);
    this.actionError.set('');
    this.txForm.reset({
      title: tx.title,
      amount: tx.amount,
      type: tx.type,
      category: tx.category,
      date: tx.date,
      notes: tx.notes ?? '',
    });
    this.showAddForm.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelForm(): void {
    this.showAddForm.set(false);
    this.editingId.set(null);
  }

  saveTransaction(): void {
    if (this.txForm.invalid) {
      this.txForm.markAllAsTouched();
      return;
    }

    const val = this.txForm.getRawValue();
    if (!val.amount || val.amount <= 0) return;

    this.isSaving.set(true);
    this.actionError.set('');

    const payload = {
      title: val.title.trim(),
      amount: val.amount,
      type: val.type,
      category: val.category,
      date: val.date,
      notes: val.notes.trim(),
    };

    const currentEditId = this.editingId();
    if (currentEditId !== null) {
      this.txService.updateTransaction(currentEditId, payload).subscribe({
        next: (updated) => {
          this.transactionsResource.update((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          this.isSaving.set(false);
          this.showAddForm.set(false);
          this.editingId.set(null);
          this.flashSuccess(`Updated "${updated.title}".`);
        },
        error: (err: { error?: { message?: string } }) => {
          this.actionError.set(err.error?.message ?? 'Unable to update transaction.');
          this.isSaving.set(false);
        },
      });
    } else {
      this.txService.createTransaction(payload).subscribe({
        next: (created) => {
          this.transactionsResource.update((prev) => [created, ...prev]);
          this.isSaving.set(false);
          this.showAddForm.set(false);
          this.flashSuccess(`Added "${created.title}".`);
        },
        error: (err: { error?: { message?: string } }) => {
          this.actionError.set(err.error?.message ?? 'Unable to save transaction.');
          this.isSaving.set(false);
        },
      });
    }
  }

  deleteTransaction(tx: Transaction): void {
    if (!confirm(`Delete transaction "${tx.title}"?`)) return;

    this.txService.deleteTransaction(tx.id).subscribe({
      next: () => {
        this.transactionsResource.update((prev) => prev.filter((t) => t.id !== tx.id));
        if (this.editingId() === tx.id) {
          this.cancelForm();
        }
        this.flashSuccess(`Deleted "${tx.title}".`);
      },
      error: (err: { error?: { message?: string } }) => {
        this.actionError.set(err.error?.message ?? 'Unable to delete transaction.');
      },
    });
  }

  exportCsv(): void {
    const rows = this.filteredTransactions();
    if (rows.length === 0) return;

    const escapeCsv = (val: string | number | undefined | null): string => {
      const str = String(val ?? '');
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = ['Date', 'Title', 'Type', 'Category', 'Amount (INR)', 'Notes'];
    const csvLines = [
      header.join(','),
      ...rows.map((t) =>
        [
          escapeCsv(t.date),
          escapeCsv(t.title),
          escapeCsv(t.type),
          escapeCsv(t.category),
          escapeCsv(t.amount),
          escapeCsv(t.notes ?? ''),
        ].join(',')
      ),
    ];

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transactions-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  formatMonthLabel(ym: string): string {
    const [year, month] = ym.split('-').map(Number);
    if (!year || !month) return ym;
    return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(new Date(year, month - 1, 1));
  }

  private flashSuccess(msg: string): void {
    this.successMessage.set(msg);
    setTimeout(() => {
      this.successMessage.set('');
    }, 3500);
  }
}
