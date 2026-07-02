export function createEmptyData(user = {}) {
  return {
    user: { name: user.name || 'Minha conta', email: user.email || '', twoFactor: false },
    settings: { theme: 'dark', emergencyMonths: 6, essentialRatio: 55 },
    accounts: [{ id: crypto.randomUUID(), name: 'Conta principal', balance: 0, bank: '' }],
    investments: [],
    assets: [],
    incomes: [],
    expenses: [],
    fixedBills: [],
    cards: [],
    paidInvoices: [],
    goals: [],
    debts: [],
    history: [{ at: new Date().toISOString(), action: 'Conta criada vazia' }]
  };
}
