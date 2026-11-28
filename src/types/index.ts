export type PaymentMethodCategory =
  | 'CASH'
  | 'CARD'
  | 'VOUCHER'
  | 'PIX'
  | 'OTHER';

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentMethodCategory;
  sortOrder: number;
  active: boolean;
}

export interface StoreUserSession {
  id: string;
  email: string;
  name: string;
  role: 'OWNER' | 'OPERATOR';
  mustChangePassword?: boolean;
  impersonatedByAdminEmail?: string | null;
}

export interface StoreSubscriptionBanner {
  planName: string;
  monthlyFeeCents: number;
  monthlyFeeBrl: number;
  status: 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'BLOCKED';
  expiresAt: string;
  gracePeriodDays: number;
  daysUntilExpiry: number;
  inGracePeriod: boolean;
  showExpiryWarning: boolean;
}

export interface StoreContextData {
  company: {
    name: string;
    cnpj: string;
    activeYear: number;
    availableYears: number[];
    initialBalanceCents: number;
    initialBalanceBrl: number;
  };
  user: StoreUserSession;
  subscription: StoreSubscriptionBanner;
}

export interface SpreadsheetDayRow {
  date: string;
  day: number;
  weekdayLabel: string;
  initialBalanceCents: number;
  hasInitialOverride: boolean;
  payments: Record<string, number>; // paymentMethodId -> cents
  totalCashCents: number;
  totalCardsCents: number;
  totalSalesCents: number;
  cashEntryCents: number;
  reductionZCents: number;
  cashDifferenceCents: number;
  totalCmvCents: number;
  totalDivCents: number;
  totalExpensesCents: number;
  finalBalanceCents: number;
  notes: string;
  updatedByName: string | null;
}

export interface SpreadsheetMonthData {
  month: number;
  monthCode: string;
  monthName: string;
  daysInMonth: number;
  activeSalesDays: number;
  initialBalanceCents: number;
  totalSalesCents: number;
  totalCashCents: number;
  totalCardsCents: number;
  totalCashEntryCents: number;
  totalReductionZCents: number;
  cashDifferenceCents: number;
  totalCmvCents: number;
  totalDivCents: number;
  totalExpensesCents: number;
  cmvPct: number;
  divPct: number;
  dailyAverageCents: number;
  salesExpectationCents: number;
  finalBalanceCents: number;
  paymentsByMethod: Array<{
    paymentMethodId: string;
    method: string;
    type: string;
    amountCents: number;
    amountBrl: number;
    percentage: number;
  }>;
  days: SpreadsheetDayRow[];
}

export interface ExpenseItem {
  id: string;
  date: string;
  day: number;
  supplier: string;
  invoiceNumber: string;
  invoiceDate: string;
  category: 'CMV' | 'DIV';
  amountCents: number;
  amountBrl: number;
  createdByName?: string | null;
}

export interface SpreadsheetMonthResponse {
  companyName: string;
  year: number;
  paymentMethods: PaymentMethod[];
  month: SpreadsheetMonthData;
  expenses: ExpenseItem[];
}

export interface AnnualReportsResponse {
  company: {
    name: string;
    year: number;
    initialBalanceCents: number;
    initialBalanceBrl: number;
  };
  summary: {
    totalSalesCents: number;
    totalSalesBrl: number;
    totalCashCents: number;
    totalCashBrl: number;
    totalCardsCents: number;
    totalCardsBrl: number;
    totalExpensesCents: number;
    totalExpensesBrl: number;
    totalCmvCents: number;
    totalCmvBrl: number;
    totalDivCents: number;
    totalDivBrl: number;
    yearEndBalanceCents: number;
    yearEndBalanceBrl: number;
    cashPct: number;
    cardsPct: number;
    expensesPct: number;
    cmvPct: number;
    divPct: number;
    avgCmvH1: number;
    avgCmvH2: number;
    avgCmvAnnual: number;
  };
  monthlyReports: Array<{
    month: string;
    monthNumber: number;
    monthName: string;
    activeSalesDays: number;
    initialBalanceCents: number;
    initialBalanceBrl: number;
    totalSalesCents: number;
    totalSalesBrl: number;
    totalCashCents: number;
    totalCashBrl: number;
    totalCardsCents: number;
    totalCardsBrl: number;
    totalCashEntryCents: number;
    totalCashEntryBrl: number;
    totalReductionZCents: number;
    totalReductionZBrl: number;
    cashDifferenceCents: number;
    cashDifferenceBrl: number;
    totalExpensesCents: number;
    totalExpensesBrl: number;
    totalCmvCents: number;
    totalCmvBrl: number;
    totalDivCents: number;
    totalDivBrl: number;
    cmvPct: number;
    divPct: number;
    dailyAverageCents: number;
    dailyAverageBrl: number;
    salesExpectationCents: number;
    salesExpectationBrl: number;
    finalBalanceCents: number;
    finalBalanceBrl: number;
    payments: Array<{
      paymentMethodId: string;
      method: string;
      type: string;
      amountCents: number;
      amountBrl: number;
      percentage: number;
    }>;
  }>;
}

export interface AuditLogItem {
  id: string;
  createdAt: string;
  userIdentifier: string;
  userName: string;
  userRole: string;
  action: string;
  entity: string;
  entityId?: string | null;
  details: string;
  justification?: string | null;
  previousValue?: string | null;
  newValue?: string | null;
}

export interface AdminUserSession {
  id: string;
  email: string;
  name: string;
  mustChangePassword: boolean;
}

export interface AdminStoreItem {
  id: string;
  slug: string;
  companyName: string;
  tradeName: string | null;
  cnpj: string;
  cnpjFormatted: string;
  email: string;
  phone: string | null;
  planName: string;
  monthlyFeeCents: number;
  monthlyFeeBrl: number;
  status: 'ACTIVE' | 'TRIAL' | 'EXPIRED' | 'BLOCKED' | 'DELETED';
  effectiveStatus: string;
  accessAllowed: boolean;
  inGracePeriod: boolean;
  daysUntilExpiry: number;
  expiresAt: string;
  gracePeriodDays: number;
  dbName: string;
  dbUser: string;
  notes: string | null;
  lastLoginAt: string | null;
  deletedAt: string | null;
  finalBackupPath: string | null;
  purgeBackupAfterAt: string | null;
  createdAt: string;
}
