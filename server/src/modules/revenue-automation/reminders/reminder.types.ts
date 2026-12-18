// server/src/modules/revenue-automation/reminders/reminder.types.ts
export interface ReminderJobData {
  invoiceId:      string;
  organizationId: string;
  ruleId:         string;
}

export interface ReminderEligibleInvoice {
  id:             string;
  organizationId: string;
  invoiceNumber:  string;
  status:         string;
  dueDate:        Date;
  balanceDue:     number;
  total:          number;
  currency:       string;
  clientEmail?:   string;
  clientName?:    string;
  fromName?:      string;
  publicToken?:   string;
  paymentLink?:   string;
}