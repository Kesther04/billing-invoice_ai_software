// server/src/modules/revenue-intelligence/ledger/ledger.types.ts
//
// The ledger is the one normalised view of an organization's receivables
// that analytics, forecasting and cash-shortage detection all read, so the
// three can never disagree about what is owed, paid, or when.
//
// Every money field is already converted into the ledger's reporting
// currency. Drafts (never sent) and cancelled invoices are excluded: they
// were never money owed.

export interface LedgerPayment {
  amount:    number;   // reporting currency
  paidAt:    Date;
  /** true when no Payment row exists (invoice marked paid by hand) and the
   *  date is the invoice's last update, so treat it as approximate. */
  estimated: boolean;
}

export interface LedgerInvoice {
  id:             string;
  invoiceNumber:  string;
  clientId:       string | null;
  clientName:     string;
  status:         string;
  currency:       string;   // the invoice's own (original) currency
  total:          number;   // reporting currency
  amountPaid:     number;   // reporting currency
  balanceDue:     number;   // reporting currency; 0 once settled
  issueDate:      Date;
  dueDate:        Date;
  /** Confirmed money received, oldest first. Sums to amountPaid. */
  payments:       LedgerPayment[];
}

/** An active recurring schedule: future invoices not yet created. */
export interface LedgerSchedule {
  id:               string;
  clientId:         string | null;
  clientName:       string;
  nextRunDate:      Date;
  frequency:        "weekly" | "monthly" | "quarterly" | "yearly";
  interval:         number;
  dayOfMonth:       number | null;
  endDate:          Date | null;
  maxOccurrences:   number | null;
  occurrencesCount: number;
  total:            number;   // reporting currency, per generated invoice
  dueInDays:        number;
}

export interface CashFlowSettingsInput {
  currency:          string;
  currentBalance:    number;
  balanceAsOf:       Date;
  monthlyExpenses:   number;
  expenseDayOfMonth: number | null;
  minimumBuffer:     number;
}

export interface Ledger {
  organizationId:    string;
  reportingCurrency: string;
  asOf:              Date;
  invoices:          LedgerInvoice[];
  schedules:         LedgerSchedule[];
  /** Every currency seen; more than one means amounts were converted
   *  with the app's static rate table. */
  currencies:        string[];
  settings:          CashFlowSettingsInput | null;
}
