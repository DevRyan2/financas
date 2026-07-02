import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BadgeDollarSign,
  Banknote,
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  Gauge,
  Home,
  Landmark,
  LineChart,
  Lock,
  Moon,
  PiggyBank,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Upload,
  Wallet,
  X
} from 'lucide-react';
import './styles.css';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const today = new Date();
const ym = (date = today) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const iso = (date) => date.toISOString().slice(0, 10);
const addMonths = (date, months) => new Date(date.getFullYear(), date.getMonth() + months, date.getDate());
const monthName = (date) => date.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');

function createEmptyData(user = {}) {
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

const authKey = 'finance-os-users';
const sessionKey = 'finance-os-session';
const dataKeyFor = (email) => `finance-os-data:${email.toLowerCase()}`;

function getUsers() {
  try {
    return JSON.parse(localStorage.getItem(authKey) || '{}');
  } catch {
    return {};
  }
}

function saveUsers(users) {
  localStorage.setItem(authKey, JSON.stringify(users));
}

async function hashPassword(password, salt) {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    const error = new Error(payload?.error || 'Backend indisponível.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

function useLocalState(key, initialValue) {
  const [state, setState] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      setState(saved ? JSON.parse(saved) : initialValue);
    } catch {
      setState(initialValue);
    }
  }, [key]);

  const update = (next) => {
    setState((previous) => {
      const value = typeof next === 'function' ? next(previous) : next;
      localStorage.setItem(key, JSON.stringify(value));
      return value;
    });
  };
  return [state, update];
}

function valueOf(item) {
  return Number(item.value || item.remaining || item.saved || 0);
}

function sameMonth(date, month) {
  return String(date).startsWith(month);
}

function monthDate(month) {
  return new Date(`${month}-02T12:00:00`);
}

function parseLocalDate(date) {
  if (date instanceof Date) return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const [year, month, day] = String(date).slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function daysInMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function dateWithDay(date, day) {
  return new Date(date.getFullYear(), date.getMonth(), Math.min(Number(day), daysInMonth(date)));
}

function invoiceMonthForPurchase(date, closingDay) {
  const purchaseDate = parseLocalDate(date);
  return ym(purchaseDate.getDate() <= Number(closingDay) ? addMonths(purchaseDate, -1) : purchaseDate);
}

function invoiceDates(invoiceMonth, card) {
  const reference = monthDate(invoiceMonth);
  const previous = addMonths(reference, -1);
  const periodStart = new Date(previous.getFullYear(), previous.getMonth(), Math.min(Number(card.closingDay), daysInMonth(previous)) + 1);
  const closingDate = dateWithDay(reference, card.closingDay);
  const dueReference = addMonths(reference, 1);
  const dueDate = dateWithDay(dueReference, card.dueDay);
  return {
    periodStart: iso(periodStart),
    periodEnd: iso(closingDate),
    closingDate: iso(closingDate),
    dueDate: iso(dueDate),
    dueMonth: ym(dueDate)
  };
}

function paidInvoiceKey(cardName, invoiceMonth) {
  return `${cardName}::${invoiceMonth}`;
}

function isInvoicePaid(data, cardName, invoiceMonth) {
  return (data.paidInvoices || []).some((invoice) => paidInvoiceKey(invoice.card, invoice.invoiceMonth) === paidInvoiceKey(cardName, invoiceMonth));
}

function cardPurchaseInfo(purchase, card) {
  const installments = Math.max(1, Number(purchase.totalInstallments || purchase.installments || 1));
  const paidInstallments = Math.max(0, Math.min(installments, Number(purchase.paidInstallments || 0)));
  const installmentValue = Number(purchase.installmentValue || (Number(purchase.value || 0) / installments));
  const firstInvoiceMonth = purchase.firstDueMonth && paidInstallments > 0
    ? ym(addMonths(monthDate(purchase.firstDueMonth), -1))
    : invoiceMonthForPurchase(purchase.date || today, card.closingDay);
  const stopMonth = ym(addMonths(monthDate(firstInvoiceMonth), Math.max(0, installments - paidInstallments - 1)));
  return { installments, paidInstallments, installmentValue, firstInvoiceMonth, stopMonth, remainingInstallments: Math.max(0, installments - paidInstallments) };
}

function getCardInstallments(cards, baseDate = today, horizon = 12, data = {}) {
  const rows = [];
  cards.forEach((card) => {
    (card.purchases || []).forEach((purchase) => {
      const info = cardPurchaseInfo(purchase, card);
      for (let index = info.paidInstallments; index < info.installments; index += 1) {
        const invoiceMonth = ym(addMonths(monthDate(info.firstInvoiceMonth), index - info.paidInstallments));
        const dates = invoiceDates(invoiceMonth, card);
        const due = new Date(`${dates.dueDate}T12:00:00`);
        const paid = isInvoicePaid(data, card.name, invoiceMonth);
        if (due >= new Date(baseDate.getFullYear(), baseDate.getMonth() - 2, 1) && rows.length < 500) {
          rows.push({
            id: `${purchase.id}-${index}`,
            purchaseId: purchase.id,
            card: card.name,
            description: purchase.description,
            value: info.installmentValue,
            date: dates.dueDate,
            month: dates.dueMonth,
            invoiceMonth,
            periodStart: dates.periodStart,
            periodEnd: dates.periodEnd,
            closingDate: dates.closingDate,
            dueDate: dates.dueDate,
            paid,
            installment: index + 1,
            installments: info.installments,
            category: purchase.category
          });
        }
      }
    });
  });
  return rows.filter((row) => row.month <= ym(addMonths(baseDate, horizon)));
}

function fixedBillsForMonth(fixedBills, date) {
  return fixedBills.map((bill) => ({
    ...bill,
    date: iso(new Date(date.getFullYear(), date.getMonth(), Math.min(bill.dueDay, 28))),
    method: 'Recorrente',
    status: bill.status
  }));
}

function calculate(data, selectedMonth) {
  const selectedDate = new Date(`${selectedMonth}-02T12:00:00`);
  const todayIso = iso(today);
  const cardInstallments = getCardInstallments(data.cards, selectedDate, 18, data);
  const monthIncomes = data.incomes.filter((item) => sameMonth(item.date, selectedMonth));
  const monthExpenses = data.expenses.filter((item) => sameMonth(item.date, selectedMonth));
  const monthBills = fixedBillsForMonth(data.fixedBills, selectedDate);
  const monthCards = cardInstallments.filter((item) => item.month === selectedMonth && !item.paid);
  const receivedIncomes = data.incomes.filter((i) => i.status === 'recebido' || i.date <= todayIso);
  const futureIncomes = data.incomes.filter((i) => i.status !== 'recebido' && i.date > todayIso);
  const received = monthIncomes.filter((i) => i.status === 'recebido' || i.date <= todayIso).reduce((sum, i) => sum + valueOf(i), 0);
  const pendingIncome = monthIncomes.filter((i) => i.status !== 'recebido' && i.date > todayIso).reduce((sum, i) => sum + valueOf(i), 0);
  const paidExpenses = data.expenses.filter((e) => e.status === 'pago');
  const paid = monthExpenses.filter((e) => e.status === 'pago').reduce((sum, e) => sum + valueOf(e), 0);
  const pendingExpenses = monthExpenses.filter((e) => e.status !== 'pago').reduce((sum, e) => sum + valueOf(e), 0) + monthBills.reduce((sum, e) => sum + valueOf(e), 0) + monthCards.reduce((sum, e) => sum + valueOf(e), 0);
  const manualBalance = data.accounts.reduce((sum, account) => sum + Number(account.balance), 0);
  const paidInvoiceTotal = (data.paidInvoices || []).filter((invoice) => invoice.affectsBalance !== false).reduce((sum, invoice) => sum + Number(invoice.value || 0), 0);
  const balance = manualBalance + receivedIncomes.reduce((sum, i) => sum + valueOf(i), 0) - paidExpenses.reduce((sum, e) => sum + valueOf(e), 0) - paidInvoiceTotal;
  const invested = data.investments.reduce((sum, inv) => sum + Number(inv.value), 0);
  const debt = data.debts.reduce((sum, d) => sum + Number(d.remaining), 0);
  const totalIn = monthIncomes.reduce((sum, i) => sum + valueOf(i), 0);
  const totalOut = monthExpenses.reduce((sum, e) => sum + valueOf(e), 0) + monthBills.reduce((sum, e) => sum + valueOf(e), 0) + monthCards.reduce((sum, e) => sum + valueOf(e), 0);
  const finalMonth = balance + totalIn - totalOut;
  const saved = data.goals.reduce((sum, g) => sum + Number(g.saved), 0);
  const available = balance + pendingIncome - pendingExpenses;
  const essential = [...monthExpenses, ...monthBills].filter((e) => e.essential || ['Aluguel', 'Mercado', 'Energia', 'Água', 'Internet'].includes(e.category)).reduce((sum, e) => sum + valueOf(e), 0);
  const score = Math.max(10, Math.min(99, Math.round(72 + (totalIn - totalOut) / Math.max(totalIn, 1) * 25 - debt / 15000 * 10)));
  return { cardInstallments, monthIncomes, monthExpenses, monthBills, monthCards, received, pendingIncome, futureIncomes, paid, pendingExpenses, balance, invested, debt, totalIn, totalOut, finalMonth, saved, available, essential, score };
}

function projections(data, selectedMonth) {
  const base = new Date(`${selectedMonth}-02T12:00:00`);
  const rows = [];
  let rolling = calculate(data, selectedMonth).balance;
  for (let index = 0; index < 12; index += 1) {
    const date = addMonths(base, index);
    const month = ym(date);
    const calc = calculate(data, month);
    rolling += calc.totalIn - calc.totalOut;
    rows.push({ month, label: monthName(date), in: calc.totalIn, out: calc.totalOut, leftover: calc.totalIn - calc.totalOut, balance: rolling });
  }
  return rows;
}

function categoryTotals(calc) {
  const map = {};
  [...calc.monthExpenses, ...calc.monthBills, ...calc.monthCards].forEach((item) => {
    const category = item.category || item.name || 'Outros';
    map[category] = (map[category] || 0) + valueOf(item);
  });
  return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

function App() {
  const [session, setSession] = useState(() => ({ email: localStorage.getItem(sessionKey) || '', remote: false, loading: true }));
  const [loginTheme, setLoginTheme] = useState('dark');
  const [remoteData, setRemoteData] = useState(null);
  const currentUser = session.email ? getUsers()[session.email.toLowerCase()] : null;
  const [localData, setLocalData] = useLocalState(session.email ? dataKeyFor(session.email) : 'finance-os-data:guest', createEmptyData(currentUser || { email: session.email }));
  const [view, setView] = useState('dashboard');
  const [selectedMonth, setSelectedMonth] = useState(ym());
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [scenario, setScenario] = useState({ save: 300, extraIncome: 0, cutExpense: 0, debtPayoff: 0 });
  const data = remoteData || localData;
  const calc = useMemo(() => calculate(data, selectedMonth), [data, selectedMonth]);
  const forecast = useMemo(() => projections(data, selectedMonth), [data, selectedMonth]);
  const categories = useMemo(() => categoryTotals(calc), [calc]);
  const theme = data.settings.theme;

  useEffect(() => {
    apiRequest('/api/me')
      .then((payload) => {
        localStorage.setItem(sessionKey, payload.user.email);
        setRemoteData(payload.data);
        setSession({ email: payload.user.email, remote: true, loading: false });
      })
      .catch(() => {
        setSession((current) => ({ ...current, loading: false }));
      });
  }, []);

  const authenticate = ({ email, data: accountData, remote = false }) => {
    const normalized = email.toLowerCase();
    localStorage.setItem(sessionKey, normalized);
    setRemoteData(remote ? accountData : null);
    setSession({ email: normalized, remote, loading: false });
  };

  const logout = () => {
    localStorage.removeItem(sessionKey);
    if (session.remote) apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setSession({ email: '', remote: false, loading: false });
    setRemoteData(null);
    setView('dashboard');
  };

  const updateData = (updater, label) => {
    const nextBase = typeof updater === 'function' ? updater(data) : updater;
    const next = { ...nextBase, history: [{ at: new Date().toISOString(), action: label }, ...(nextBase.history || data.history || [])].slice(0, 30) };
    if (session.remote) {
      setRemoteData(next);
      apiRequest('/api/data', { method: 'PUT', body: JSON.stringify({ data: next }) }).catch((error) => {
        alert(`Não consegui salvar no banco agora: ${error.message}`);
      });
      return;
    }
    setLocalData(next);
  };

  const toggleTheme = () => updateData((current) => ({ ...current, settings: { ...current.settings, theme: current.settings.theme === 'dark' ? 'light' : 'dark' } }), 'Tema alternado');

  useEffect(() => {
    if (!session.email) return;
    const todayIso = iso(today);
    const hasReceivableDue = data.incomes.some((income) => income.status !== 'recebido' && income.date <= todayIso);
    if (!hasReceivableDue) return;
    updateData((current) => ({
      ...current,
      incomes: current.incomes.map((income) => income.status !== 'recebido' && income.date <= todayIso ? { ...income, status: 'recebido' } : income)
    }), 'Recebimentos futuros confirmados automaticamente');
  }, [session.email, data.incomes]);

  if (session.loading && !session.email) {
    return <div className={`login ${loginTheme}`}><section className="login-panel"><p className="eyebrow">Finance OS</p><h1>Carregando sua sessão...</h1></section></div>;
  }

  if (!session.email) {
    return <Login onAuthenticated={authenticate} theme={loginTheme} toggleTheme={() => setLoginTheme((value) => value === 'dark' ? 'light' : 'dark')} />;
  }

  return (
    <div className={`app ${theme}`}>
      <Sidebar view={view} setView={setView} user={data.user} remote={session.remote} />
      <main className="shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Planejamento financeiro</p>
            <h1>{titleFor(view)}</h1>
          </div>
          <div className="top-actions">
            <label className="search">
              <Search size={18} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar transações, tags, cartões..." />
            </label>
            <input className="month" type="month" value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)} />
            <button className="icon" onClick={toggleTheme} title="Alternar tema">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="primary" onClick={() => setModal('quick')}><Plus size={18} /> Novo</button>
          </div>
        </header>

        {view === 'dashboard' && <Dashboard data={data} calc={calc} forecast={forecast} categories={categories} setView={setView} />}
        {view === 'entries' && <Transactions type="incomes" title="Entradas" rows={data.incomes} query={query} onAdd={() => setModal('income')} onUpdate={(rows) => updateData((d) => ({ ...d, incomes: rows }), 'Entrada atualizada')} />}
        {view === 'expenses' && <Transactions type="expenses" title="Saídas" rows={data.expenses} query={query} onAdd={() => setModal('expense')} onUpdate={(rows) => updateData((d) => ({ ...d, expenses: rows }), 'Gasto atualizado')} />}
        {view === 'fixed' && <FixedBills rows={data.fixedBills} onAdd={() => setModal('bill')} onUpdate={(rows) => updateData((d) => ({ ...d, fixedBills: rows }), 'Conta fixa atualizada')} />}
        {view === 'cards' && <Cards data={data} cards={data.cards} installments={calc.cardInstallments} onAdd={() => setModal('card')} onPurchase={() => setModal('purchase')} onPaidInvoice={() => setModal('paidInvoice')} updateData={updateData} onUpdate={(cards) => updateData((d) => ({ ...d, cards }), 'Cartão atualizado')} />}
        {view === 'planning' && <Planning calc={calc} forecast={forecast} data={data} scenario={scenario} setScenario={setScenario} />}
        {view === 'reports' && <Reports calc={calc} forecast={forecast} categories={categories} data={data} selectedMonth={selectedMonth} />}
        {view === 'goals' && <Goals data={data} calc={calc} onAdd={() => setModal('goal')} onUpdate={(goals) => updateData((d) => ({ ...d, goals }), 'Meta atualizada')} />}
        {view === 'debts' && <Debts debts={data.debts} available={calc.available} onAdd={() => setModal('debt')} onUpdate={(debts) => updateData((d) => ({ ...d, debts }), 'Dívida atualizada')} />}
        {view === 'calendar' && <CalendarView calc={calc} selectedMonth={selectedMonth} />}
        {view === 'assets' && <Assets data={data} onAdd={() => setModal('asset')} onUpdate={(assets) => updateData((d) => ({ ...d, assets }), 'Patrimônio atualizado')} />}
        {view === 'settings' && <SettingsView data={data} updateData={updateData} onLogout={logout} remote={session.remote} />}
      </main>
      {modal && <FinanceModal modal={modal} data={data} close={() => setModal(null)} updateData={updateData} />}
    </div>
  );
}

function Login({ onAuthenticated, theme, toggleTheme }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    const normalized = email.trim().toLowerCase();
    if (!normalized || !password) {
      setError('Informe e-mail e senha.');
      return;
    }
    if (mode === 'register' && password.length < 4) {
      setError('Use uma senha com pelo menos 4 caracteres.');
      return;
    }
    setBusy(true);

    try {
      const payload = await apiRequest(`/api/auth/${mode === 'login' ? 'login' : 'register'}`, {
        method: 'POST',
        body: JSON.stringify({ name, email: normalized, password })
      });
      setBusy(false);
      onAuthenticated({ email: payload.user.email, data: payload.data, remote: true });
      return;
    } catch (error) {
      const canUseLocalFallback = error.status === 404 || error.message === 'Failed to fetch' || error.message === 'Backend indisponível.';
      if (!canUseLocalFallback) {
        setBusy(false);
        setError(error.message);
        return;
      }
    }

    const users = getUsers();
    const existing = users[normalized];
    if (mode === 'login') {
      if (!existing) {
        setBusy(false);
        setError('Conta não encontrada. Cadastre-se primeiro.');
        return;
      }
      const passwordHash = await hashPassword(password, existing.salt);
      if (passwordHash !== existing.passwordHash) {
        setBusy(false);
        setError('Senha incorreta.');
        return;
      }
      setBusy(false);
      onAuthenticated({ email: normalized, data: JSON.parse(localStorage.getItem(dataKeyFor(normalized)) || 'null'), remote: false });
      return;
    }
    if (existing) {
      setBusy(false);
      setError('Já existe uma conta com esse e-mail.');
      return;
    }
    const salt = crypto.randomUUID();
    const user = {
      name: name.trim() || 'Minha conta',
      email: normalized,
      salt,
      passwordHash: await hashPassword(password, salt),
      createdAt: new Date().toISOString()
    };
    users[normalized] = user;
    saveUsers(users);
    localStorage.setItem(dataKeyFor(normalized), JSON.stringify(createEmptyData(user)));
    setBusy(false);
    onAuthenticated({ email: normalized, data: null, remote: false });
  };

  return (
    <div className={`login ${theme}`}>
      <form className="login-panel" onSubmit={submit}>
        <div className="brand-mark"><BadgeDollarSign size={28} /></div>
        <p className="eyebrow">Finance OS</p>
        <h1>{mode === 'login' ? 'Entre na sua conta financeira.' : 'Crie sua conta financeira.'}</h1>
        <p>No deploy, seus dados ficam no banco Postgres com sessão segura. Em teste local sem API, o app usa armazenamento do navegador.</p>
        <div className="login-form">
          {mode === 'register' && <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Seu nome" aria-label="Nome" />}
          <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-mail" aria-label="Email" type="email" autoComplete="email" />
          <input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Senha" type="password" aria-label="Senha" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          <label className="check"><input type="checkbox" disabled /> 2FA pronto para integração com backend</label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary wide" type="submit" disabled={busy}><Lock size={18} /> {busy ? 'Validando...' : mode === 'login' ? 'Entrar' : 'Cadastrar'}</button>
          <button className="ghost wide" type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Criar nova conta' : 'Já tenho conta'}
          </button>
          <button className="ghost wide" type="button" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />} Alternar tema</button>
        </div>
      </form>
    </div>
  );
}

function Sidebar({ view, setView, user, remote }) {
  const items = [
    ['dashboard', Home, 'Dashboard'], ['entries', ArrowDownCircle, 'Entradas'], ['expenses', ArrowUpCircle, 'Saídas'], ['fixed', Bell, 'Fixas'],
    ['cards', CreditCard, 'Cartões'], ['planning', LineChart, 'Planejamento'], ['reports', FileSpreadsheet, 'Relatórios'], ['goals', Target, 'Metas'],
    ['debts', Landmark, 'Dívidas'], ['calendar', CalendarDays, 'Calendário'], ['assets', PiggyBank, 'Patrimônio'], ['settings', Settings, 'Segurança']
  ];
  return (
    <aside className="sidebar">
      <div className="logo"><BadgeDollarSign /><span>Finance OS</span></div>
      <nav>{items.map(([id, Icon, label]) => <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}><Icon size={18} />{label}</button>)}</nav>
      <div className="userbox"><ShieldCheck size={18} /><div><strong>{user.name}</strong><span>{remote ? 'Banco Postgres ativo' : 'Modo local ativo'}</span></div></div>
    </aside>
  );
}

function titleFor(view) {
  return ({ dashboard: 'Dashboard', entries: 'Entradas', expenses: 'Saídas', fixed: 'Despesas fixas', cards: 'Cartões de crédito', planning: 'Planejamento financeiro', reports: 'Relatórios e exportações', goals: 'Metas e reserva', debts: 'Planejamento de dívidas', calendar: 'Calendário financeiro', assets: 'Investimentos e patrimônio', settings: 'Segurança e preferências' })[view];
}

function Dashboard({ data, calc, forecast, categories, setView }) {
  const stats = [
    ['Saldo atual', calc.balance, Wallet], ['Dinheiro disponível', calc.available, Banknote], ['Entradas do mês', calc.totalIn, ArrowDownCircle], ['Saídas do mês', calc.totalOut, ArrowUpCircle],
    ['Ainda vai entrar', calc.pendingIncome, CalendarDays], ['Falta pagar', calc.pendingExpenses, Bell], ['Sobra prevista', calc.finalMonth, PiggyBank], ['Guardado', calc.saved, Target],
    ['Investido', calc.invested, LineChart], ['Dívidas restantes', calc.debt, Landmark]
  ];
  return (
    <div className="grid-page">
      <section className="score-strip">
        <div>
          <p className="eyebrow">Saúde financeira</p>
          <h2>{calc.score}%</h2>
          <span>Score próprio baseado em caixa, dívidas, economia e previsibilidade.</span>
        </div>
        <GaugeChart value={calc.score} />
        <div className="insight"><Sparkles size={18} /> {buildInsight(calc, categories, forecast)}</div>
      </section>
      <section className="stats-grid">{stats.map(([label, value, Icon]) => <Stat key={label} label={label} value={value} Icon={Icon} />)}</section>
      <section className="two-col">
        <Panel title="Entradas x saídas projetadas" action={<button onClick={() => setView('planning')}>Ver projeções <ChevronRight size={16} /></button>}>
          <Bars rows={forecast.slice(0, 6)} />
        </Panel>
        <Panel title="Gastos por categoria" action={<button onClick={() => setView('reports')}>Relatório <ChevronRight size={16} /></button>}>
          <Donut rows={categories} />
        </Panel>
      </section>
      <section className="three-col">
        <Panel title="Alertas inteligentes"><Alerts calc={calc} categories={categories} data={data} /></Panel>
        <Panel title="Recebimentos Futuros"><FutureReceivables rows={calc.futureIncomes} /></Panel>
        <Panel title="Próximas metas"><MiniGoals goals={data.goals} /></Panel>
        <Panel title="Faturas futuras"><FutureCards rows={calc.cardInstallments.slice(0, 6)} /></Panel>
      </section>
    </div>
  );
}

function Stat({ label, value, Icon }) {
  return <div className="stat"><Icon size={20} /><span>{label}</span><strong>{brl.format(value)}</strong></div>;
}

function Panel({ title, action, children }) {
  return <section className="panel"><div className="panel-head"><h2>{title}</h2>{action}</div>{children}</section>;
}

function GaugeChart({ value }) {
  return <div className="gauge" style={{ '--value': `${value * 3.6}deg` }}><span>{value}</span></div>;
}

function Bars({ rows }) {
  const max = Math.max(...rows.map((r) => Math.max(r.in, r.out, Math.abs(r.balance))), 1);
  return <div className="bars">{rows.map((row) => <div className="bar-row" key={row.month}><span>{row.label}</span><div><i className="income" style={{ width: `${row.in / max * 100}%` }} /><i className="expense" style={{ width: `${row.out / max * 100}%` }} /></div><strong>{brl.format(row.leftover)}</strong></div>)}</div>;
}

function Donut({ rows }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0) || 1;
  let acc = 0;
  const gradient = rows.map((row, index) => {
    const start = acc;
    acc += row.value / total * 100;
    return `var(--chart-${(index % 6) + 1}) ${start}% ${acc}%`;
  }).join(', ');
  return <div className="donut-wrap"><div className="donut" style={{ background: `conic-gradient(${gradient})` }}><span>{brl.format(total)}</span></div><div className="legend">{rows.slice(0, 6).map((row, index) => <p key={row.name}><i style={{ background: `var(--chart-${(index % 6) + 1})` }} />{row.name}<strong>{brl.format(row.value)}</strong></p>)}</div></div>;
}

function buildInsight(calc, categories, forecast) {
  const top = categories[0];
  if (calc.finalMonth < 0) return `Seu padrão atual indica risco de faltar ${brl.format(Math.abs(calc.finalMonth))} até o fim do mês.`;
  if (top && top.value > calc.totalIn * 0.28) return `Você gastou ${Math.round(top.value / Math.max(calc.totalIn, 1) * 100)}% da renda em ${top.name}.`;
  if (forecast[2]?.balance > calc.balance) return `Mantendo o ritmo, seu saldo pode chegar a ${brl.format(forecast[2].balance)} no trimestre.`;
  return `Você pode investir ${brl.format(Math.max(0, calc.finalMonth * 0.35))} este mês sem comprometer contas previstas.`;
}

function Alerts({ calc, categories, data }) {
  const top = categories[0];
  const alerts = [
    calc.pendingExpenses > calc.available && ['Conta em risco', 'Pagamentos pendentes superam dinheiro disponível.'],
    top && top.value > calc.totalIn * 0.25 && ['Gasto acima do normal', `${top.name} concentra parte alta do orçamento.`],
    data.cards.some((card) => card.purchases.reduce((s, p) => s + p.value, 0) > card.limit * 0.8) && ['Limite do cartão', 'Um cartão está perto do limite cadastrado.'],
    data.goals.some((g) => g.saved >= g.target) && ['Meta atingida', 'Uma meta financeira foi concluída.'],
    ['Backup automático', 'Dados persistidos na sua conta.']
  ].filter(Boolean);
  return <div className="list">{alerts.map(([title, text]) => <p key={title}><Bell size={16} /><span><strong>{title}</strong>{text}</span></p>)}</div>;
}

function MiniGoals({ goals }) {
  return <div className="list">{goals.map((goal) => <p key={goal.id}><Target size={16} /><span><strong>{goal.name}</strong><Progress value={goal.saved / goal.target * 100} label={`${brl.format(goal.saved)} de ${brl.format(goal.target)}`} /></span></p>)}</div>;
}

function FutureReceivables({ rows }) {
  return <div className="list">{rows.length ? rows.slice(0, 6).map((row) => <p key={row.id}><ArrowDownCircle size={16} /><span><strong>{row.description || row.category}</strong>{row.date} · {brl.format(row.value)}</span></p>) : <p><Check size={16} /><span><strong>Nada pendente</strong>Recebimentos futuros aparecerão aqui.</span></p>}</div>;
}

function FutureCards({ rows }) {
  return <div className="list">{rows.filter((row) => !row.paid).map((row) => <p key={row.id}><CreditCard size={16} /><span><strong>{row.description}</strong>{row.card} · fatura {monthName(monthDate(row.invoiceMonth))} · vence {row.dueDate} · {brl.format(row.value)}</span></p>)}</div>;
}

function Progress({ value, label }) {
  return <span className="progress"><i style={{ width: `${Math.min(100, value)}%` }} /><em>{label}</em></span>;
}

function Transactions({ type, title, rows, query, onAdd, onUpdate }) {
  const filtered = rows.filter((row) => JSON.stringify(row).toLowerCase().includes(query.toLowerCase()));
  return (
    <Panel title={title} action={<button className="primary" onClick={onAdd}><Plus size={16} /> Adicionar</button>}>
      <DataTable rows={filtered} columns={type === 'incomes' ? ['description', 'category', 'date', 'account', 'status', 'value'] : ['category', 'date', 'method', 'installments', 'status', 'value']} onDelete={(id) => onUpdate(rows.filter((row) => row.id !== id))} />
    </Panel>
  );
}

function FixedBills({ rows, onAdd, onUpdate }) {
  return <Panel title="Contas recorrentes" action={<button className="primary" onClick={onAdd}><Plus size={16} /> Conta fixa</button>}><DataTable rows={rows} columns={['name', 'category', 'dueDay', 'value', 'reminder', 'status']} onDelete={(id) => onUpdate(rows.filter((row) => row.id !== id))} /></Panel>;
}

function Cards({ data, cards, installments, onAdd, onPurchase, onPaidInvoice, updateData, onUpdate }) {
  const invoiceSummary = Object.values(installments.reduce((map, item) => {
    if (item.paid) return map;
    const key = `${item.card}-${item.invoiceMonth}`;
    map[key] ||= { id: key, card: item.card, invoiceMonth: item.invoiceMonth, periodStart: item.periodStart, periodEnd: item.periodEnd, closingDate: item.closingDate, dueDate: item.dueDate, total: 0, count: 0 };
    map[key].total += Number(item.value);
    map[key].count += 1;
    return map;
  }, {})).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 8);

  const removePurchase = (cardId, purchaseId) => {
    onUpdate(cards.map((card) => card.id === cardId ? { ...card, purchases: (card.purchases || []).filter((purchase) => purchase.id !== purchaseId) } : card));
  };

  const payInvoice = (invoice) => {
    const paidInvoice = {
      id: crypto.randomUUID(),
      card: invoice.card,
      invoiceMonth: invoice.invoiceMonth,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      closingDate: invoice.closingDate,
      dueDate: invoice.dueDate,
      paidAt: iso(today),
      value: Number(invoice.total),
      affectsBalance: true
    };
    updateData((current) => ({ ...current, paidInvoices: [...(current.paidInvoices || []), paidInvoice] }), 'Fatura paga');
  };

  return (
    <div className="grid-page">
      <section className="card-grid">{cards.map((card) => {
        const used = (card.purchases || []).reduce((sum, purchase) => {
          const info = cardPurchaseInfo(purchase, card);
          return sum + info.installmentValue * info.remainingInstallments;
        }, 0);
        return <div className="credit" key={card.id}><div><CreditCard /><strong>{card.name}</strong></div><p>Limite {brl.format(card.limit)}</p><Progress value={used / Math.max(1, card.limit) * 100} label={`Disponível ${brl.format(card.limit - used)}`} /><span>Melhor compra dia {card.bestDay} · Fecha dia {card.closingDay} · Vence dia {card.dueDay}</span><button className="ghost" onClick={() => onUpdate(cards.filter((c) => c.id !== card.id))}><X size={16} /> Remover</button></div>;
      })}</section>
      <Panel title="Faturas pendentes">
        <div className="invoice-grid">
          {invoiceSummary.length ? invoiceSummary.map((invoice) => (
            <div className="invoice" key={invoice.id}>
              <span>{invoice.card}</span>
              <strong>Fatura {monthName(monthDate(invoice.invoiceMonth))}</strong>
              <p>{brl.format(invoice.total)}</p>
              <em>{invoice.periodStart} até {invoice.periodEnd}</em>
              <em>Fecha {invoice.closingDate} · vence {invoice.dueDate}</em>
              <button className="primary" onClick={() => payInvoice(invoice)}><Check size={16} /> Pagar Fatura</button>
            </div>
          )) : <p className="empty">Cadastre um cartão e suas parcelas para ver as faturas futuras.</p>}
        </div>
      </Panel>
      <Panel title="Compras e parcelamentos cadastrados">
        <div className="purchase-list">
          {cards.flatMap((card) => (card.purchases || []).map((purchase) => ({ card, purchase }))).map(({ card, purchase }) => {
            const info = cardPurchaseInfo(purchase, card);
            return (
              <div className="purchase-item" key={purchase.id}>
                <div>
                  <strong>{purchase.description}</strong>
                  <span>{card.name} · {brl.format(info.installmentValue)} · paga {info.paidInstallments}/{info.installments} · termina na fatura {monthName(monthDate(info.stopMonth))}</span>
                </div>
                <button className="icon danger" onClick={() => removePurchase(card.id, purchase.id)} title="Remover compra"><X size={16} /></button>
              </div>
            );
          })}
          {!cards.some((card) => (card.purchases || []).length) && <p className="empty">Nenhuma compra cadastrada ainda.</p>}
        </div>
      </Panel>
      <Panel title="Compras e parcelas futuras" action={<><button onClick={onAdd}><Plus size={16} /> Cartão</button><button onClick={onPaidInvoice}><Plus size={16} /> Fatura paga antiga</button><button className="primary" onClick={onPurchase}><Plus size={16} /> Compra</button></>}>
        <DataTable rows={installments} columns={['card', 'description', 'invoiceMonth', 'periodEnd', 'date', 'installment', 'installments', 'value']} />
      </Panel>
      <Panel title="Faturas Pagas">
        <DataTable rows={[...(data.paidInvoices || [])].sort((a, b) => b.paidAt.localeCompare(a.paidAt))} columns={['card', 'invoiceMonth', 'periodStart', 'periodEnd', 'closingDate', 'dueDate', 'paidAt', 'value']} />
      </Panel>
    </div>
  );
}

function Planning({ calc, forecast, data, scenario, setScenario }) {
  const tri = forecast.slice(0, 3).reduce((sum, r) => sum + r.leftover, 0);
  const sem = forecast.slice(0, 6).reduce((sum, r) => sum + r.leftover, 0);
  const year = forecast.reduce((sum, r) => sum + r.leftover, 0);
  const scenarioResult = forecast.map((row, index) => ({ ...row, balance: row.balance + (scenario.save + scenario.extraIncome + scenario.cutExpense) * (index + 1) - scenario.debtPayoff }));
  return (
    <div className="grid-page">
      <section className="stats-grid compact"><Stat label="Sobra no mês" value={calc.totalIn - calc.totalOut} Icon={PiggyBank} /><Stat label="Trimestre" value={tri} Icon={LineChart} /><Stat label="Semestre" value={sem} Icon={CalendarDays} /><Stat label="Ano" value={year} Icon={Gauge} /></section>
      <Panel title="Fluxo de caixa projetado"><Bars rows={forecast} /></Panel>
      <Panel title="Simulador financeiro">
        <div className="simulator">
          <Range label="Guardar por mês" value={scenario.save} setValue={(save) => setScenario({ ...scenario, save })} max={3000} />
          <Range label="Aumentar renda" value={scenario.extraIncome} setValue={(extraIncome) => setScenario({ ...scenario, extraIncome })} max={5000} />
          <Range label="Cancelar gastos" value={scenario.cutExpense} setValue={(cutExpense) => setScenario({ ...scenario, cutExpense })} max={1500} />
          <Range label="Quitar dívida agora" value={scenario.debtPayoff} setValue={(debtPayoff) => setScenario({ ...scenario, debtPayoff })} max={data.debts.reduce((s, d) => s + d.remaining, 0)} />
        </div>
        <Bars rows={scenarioResult.slice(0, 6).map((r) => ({ ...r, in: r.balance, out: 0, leftover: r.balance }))} />
      </Panel>
    </div>
  );
}

function Range({ label, value, setValue, max }) {
  return <label className="range"><span>{label}<strong>{brl.format(value)}</strong></span><input type="range" min="0" max={max} step="50" value={value} onChange={(event) => setValue(Number(event.target.value))} /></label>;
}

function Reports({ calc, forecast, categories, data, selectedMonth }) {
  const csv = [
    ['tipo', 'descricao', 'categoria', 'data', 'valor'],
    ...data.incomes.map((i) => ['entrada', i.description, i.category, i.date, i.value]),
    ...data.expenses.map((e) => ['saida', e.notes, e.category, e.date, e.value])
  ].map((row) => row.join(';')).join('\n');
  const download = (name, content, type) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };
  const biggest = categories[0];
  const smallest = categories[categories.length - 1];
  return (
    <div className="grid-page">
      <section className="stats-grid compact"><Stat label="Total recebido" value={calc.totalIn} Icon={ArrowDownCircle} /><Stat label="Total gasto" value={calc.totalOut} Icon={ArrowUpCircle} /><Stat label="Economia" value={calc.totalIn - calc.totalOut} Icon={PiggyBank} /><Stat label="Média de gastos" value={calc.totalOut / Math.max(1, calc.monthExpenses.length + calc.monthBills.length)} Icon={Gauge} /></section>
      <section className="two-col">
        <Panel title="Fechamento do período"><div className="report"><p>Maior gasto: <strong>{biggest ? `${biggest.name} (${brl.format(biggest.value)})` : 'Sem dados'}</strong></p><p>Menor gasto: <strong>{smallest ? `${smallest.name} (${brl.format(smallest.value)})` : 'Sem dados'}</strong></p><p>Evolução anual prevista: <strong>{brl.format(forecast[11]?.balance || 0)}</strong></p><p>Essenciais x supérfluos: <strong>{Math.round(calc.essential / Math.max(calc.totalOut, 1) * 100)}% essenciais</strong></p></div></Panel>
        <Panel title="Exportar"><div className="actions"><button onClick={() => download(`relatorio-${selectedMonth}.csv`, csv, 'text/csv')}><Download size={16} /> CSV</button><button onClick={() => download(`relatorio-${selectedMonth}.xls`, csv, 'application/vnd.ms-excel')}><FileSpreadsheet size={16} /> Excel</button><button onClick={() => window.print()}><Download size={16} /> PDF</button></div></Panel>
      </section>
      <Panel title="Histórico anual"><Bars rows={forecast} /></Panel>
    </div>
  );
}

function Goals({ data, calc, onAdd, onUpdate }) {
  const avgExpenses = calc.totalOut || 1;
  const emergencyIdeal = avgExpenses * data.settings.emergencyMonths;
  const emergencyCurrent = data.accounts.find((a) => a.name.includes('Reserva'))?.balance || 0;
  return (
    <div className="grid-page">
      <Panel title="Reserva de emergência"><div className="reserve"><GaugeChart value={Math.round(Math.min(100, emergencyCurrent / emergencyIdeal * 100))} /><div><p>Valor ideal: <strong>{brl.format(emergencyIdeal)}</strong></p><p>Valor atual: <strong>{brl.format(emergencyCurrent)}</strong></p><p>Cobre <strong>{(emergencyCurrent / avgExpenses).toFixed(1)} meses</strong> de despesas.</p><p>Falta completar <strong>{brl.format(Math.max(0, emergencyIdeal - emergencyCurrent))}</strong>.</p></div></div></Panel>
      <Panel title="Objetivos financeiros" action={<button className="primary" onClick={onAdd}><Plus size={16} /> Meta</button>}>
        <div className="goal-grid">{data.goals.map((goal) => <div className="goal" key={goal.id}><h3>{goal.name}</h3><Progress value={goal.saved / goal.target * 100} label={`${Math.round(goal.saved / goal.target * 100)}%`} /><p>Faltam {brl.format(goal.target - goal.saved)}</p><p>Previsão: {Math.ceil((goal.target - goal.saved) / Math.max(goal.monthly, 1))} meses</p><button className="ghost" onClick={() => onUpdate(data.goals.filter((g) => g.id !== goal.id))}><X size={16} /> Remover</button></div>)}</div>
      </Panel>
    </div>
  );
}

function Debts({ debts, available, onAdd, onUpdate }) {
  const ranked = [...debts].sort((a, b) => (b.interest * b.remaining) - (a.interest * a.remaining));
  return (
    <Panel title="Ranking inteligente de quitação" action={<button className="primary" onClick={onAdd}><Plus size={16} /> Dívida</button>}>
      <div className="debt-list">{ranked.map((debt, index) => {
        const monthlyInterest = debt.remaining * debt.interest / 100;
        const payoff = available > debt.remaining;
        return <div className="debt" key={debt.id}><strong>#{index + 1} {debt.creditor}</strong><p>Restante {brl.format(debt.remaining)} · juros {debt.interest}% a.m. · economia potencial {brl.format(monthlyInterest * 3)}</p><span>{payoff ? 'Vale quitar agora: você tem caixa disponível.' : 'Priorize antecipar parcelas de maior juros.'}</span><button className="ghost" onClick={() => onUpdate(debts.filter((d) => d.id !== debt.id))}><X size={16} /> Remover</button></div>;
      })}</div>
    </Panel>
  );
}

function CalendarView({ calc, selectedMonth }) {
  const date = new Date(`${selectedMonth}-02T12:00:00`);
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const events = [
    ...calc.monthIncomes.map((i) => ({ day: Number(i.date.slice(8, 10)), title: i.description, type: 'in' })),
    ...calc.monthExpenses.map((e) => ({ day: Number(e.date.slice(8, 10)), title: e.category, type: 'out' })),
    ...calc.monthBills.map((b) => ({ day: Number(b.date.slice(8, 10)), title: b.name, type: 'bill' })),
    ...calc.monthCards.map((c) => ({ day: Number(c.date.slice(8, 10)), title: c.description, type: 'card' }))
  ];
  return <Panel title="Calendário financeiro"><div className="calendar">{Array.from({ length: days }, (_, i) => i + 1).map((day) => <div className="day" key={day}><strong>{day}</strong>{events.filter((e) => e.day === day).map((event) => <span className={event.type} key={event.title + event.type}>{event.title}</span>)}</div>)}</div></Panel>;
}

function Assets({ data, onAdd, onUpdate }) {
  return (
    <div className="grid-page">
      <section className="stats-grid compact"><Stat label="Investido" value={data.investments.reduce((s, i) => s + i.value, 0)} Icon={LineChart} /><Stat label="Patrimônio" value={data.assets.reduce((s, a) => s + a.value, 0)} Icon={PiggyBank} /><Stat label="Contas" value={data.accounts.reduce((s, a) => s + a.balance, 0)} Icon={Wallet} /><Stat label="Rendimento médio" value={data.investments.reduce((s, i) => s + i.yield, 0) / Math.max(1, data.investments.length) * 100} Icon={Gauge} /></section>
      <Panel title="Bens e patrimônio" action={<button className="primary" onClick={onAdd}><Plus size={16} /> Bem</button>}><DataTable rows={data.assets} columns={['type', 'name', 'value']} onDelete={(id) => onUpdate(data.assets.filter((a) => a.id !== id))} /></Panel>
    </div>
  );
}

function SettingsView({ data, updateData, onLogout, remote }) {
  const backup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'backup-financas.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  const importFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    file.text().then((text) => {
      try { updateData(JSON.parse(text), 'Backup importado'); } catch { alert('Arquivo inválido'); }
    });
  };
  return (
    <div className="grid-page">
      <Panel title="Segurança"><div className="settings-list"><p><ShieldCheck /> {remote ? 'Login com backend ativo' : 'Login local ativo'}</p><p><Lock /> {remote ? 'Senha protegida com bcrypt e cookie HttpOnly' : 'Senha validada localmente com hash SHA-256'}</p><p><Check /> Autenticação em duas etapas preparada para próxima etapa</p><p><Check /> Histórico de alterações ativo</p></div><div className="actions"><button onClick={backup}><Download size={16} /> Backup</button><label className="button"><Upload size={16} /> Importar backup<input hidden type="file" accept="application/json,.csv,.ofx" onChange={importFile} /></label><button onClick={onLogout}><Lock size={16} /> Sair</button></div></Panel>
      <Panel title="Histórico de alterações"><div className="list">{data.history.map((row) => <p key={row.at}><ClockIcon /><span><strong>{new Date(row.at).toLocaleString('pt-BR')}</strong>{row.action}</span></p>)}</div></Panel>
    </div>
  );
}

function ClockIcon() {
  return <CalendarDays size={16} />;
}

function DataTable({ rows, columns, onDelete }) {
  return <div className="table-wrap"><table><thead><tr>{columns.map((col) => <th key={col}>{label(col)}</th>)}{onDelete && <th />}</tr></thead><tbody>{rows.map((row) => <tr key={row.id}>{columns.map((col) => <td key={col}>{formatCell(row[col], col)}</td>)}{onDelete && <td><button className="icon danger" onClick={() => onDelete(row.id)}><X size={15} /></button></td>}</tr>)}</tbody></table></div>;
}

function label(key) {
  return ({ description: 'Descrição', category: 'Categoria', date: 'Data', account: 'Conta', status: 'Status', value: 'Valor', method: 'Pagamento', installments: 'Parcelas', currentInstallment: 'Atual', name: 'Nome', dueDay: 'Vencimento', reminder: 'Lembrete', card: 'Cartão', installment: 'Parcela', type: 'Tipo', installmentValue: 'Valor da parcela', totalInstallments: 'Total de parcelas', paidInstallments: 'Parcelas já pagas', firstDueMonth: 'Próxima fatura', invoiceMonth: 'Fatura', periodStart: 'Início', periodEnd: 'Fechamento', closingDate: 'Data de fechamento', dueDate: 'Vencimento', paidAt: 'Pago em' })[key] || key;
}

function formatCell(value, key) {
  if (['value', 'total', 'remaining', 'saved'].includes(key)) return brl.format(Number(value || 0));
  if (['invoiceMonth', 'firstDueMonth'].includes(key) && value) return monthName(monthDate(value));
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return value ?? '-';
}

function parseMoney(value) {
  if (typeof value === 'number') return value;
  const cleaned = String(value || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMoneyInput(value) {
  if (value === '' || value === null || value === undefined) return '';
  return brl.format(parseMoney(value));
}

function normalizeMoneyFields(form, fields) {
  const moneyNames = new Set(fields.filter((field) => field.type === 'money').map((field) => field.name));
  return Object.fromEntries(Object.entries(form).map(([key, value]) => [key, moneyNames.has(key) ? parseMoney(value) : value]));
}

function FinanceModal({ modal, data, close, updateData }) {
  const schema = getSchema(modal, data);
  const [form, setForm] = useState(schema.initial);
  const save = (event) => {
    event.preventDefault();
    const item = { ...normalizeMoneyFields(form, schema.fields), id: crypto.randomUUID() };
    updateData((current) => schema.save(current, item), schema.label);
    close();
  };
  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <form className="modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={save}>
        <div className="panel-head"><h2>{schema.title}</h2><button className="icon" type="button" onClick={close}><X size={18} /></button></div>
        <div className="form-grid">{schema.fields.map((field) => <label key={field.name}><span>{field.label}</span>{field.type === 'select' ? <select value={form[field.name]} onChange={(e) => setForm({ ...form, [field.name]: e.target.value })}>{field.options.map((option) => <option key={option}>{option}</option>)}</select> : field.type === 'money' ? <input className="money-input" type="text" inputMode="decimal" placeholder="Ex: 720,00" value={form[field.name] ?? ''} onChange={(e) => setForm({ ...form, [field.name]: e.target.value })} onBlur={() => setForm((current) => ({ ...current, [field.name]: formatMoneyInput(current[field.name]) }))} onFocus={() => setForm((current) => ({ ...current, [field.name]: current[field.name] ? String(current[field.name]).replace(/[^\d,.-]/g, '') : '' }))} /> : <input type={field.type || 'text'} value={form[field.name] ?? ''} onChange={(e) => setForm({ ...form, [field.name]: field.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })} />}</label>)}</div>
        <button className="primary wide" type="submit"><Check size={18} /> Salvar</button>
      </form>
    </div>
  );
}

function getSchema(modal, data) {
  const common = { date: iso(today), value: '' };
  const schemas = {
    quick: { title: 'Novo lançamento rápido', label: 'Lançamento rápido', initial: { ...common, category: 'Outros', description: 'Novo lançamento', account: 'Conta principal', recurring: false, status: 'pendente' }, fields: moneyFields(['description', 'value', 'date', 'category', 'account', 'status']), save: (d, item) => ({ ...d, expenses: [...d.expenses, { ...item, method: 'PIX', installments: 1, currentInstallment: 1, notes: item.description }] }) },
    income: { title: 'Adicionar entrada', label: 'Entrada adicionada', initial: { ...common, category: 'Salário', description: '', account: 'Conta principal', recurring: false, status: 'recebido' }, fields: moneyFields(['description', 'value', 'date', 'category', 'account', 'status']), save: (d, item) => ({ ...d, incomes: [...d.incomes, item] }) },
    expense: { title: 'Adicionar saída', label: 'Gasto adicionado', initial: { ...common, category: 'Mercado', method: 'PIX', installments: 1, currentInstallment: 1, notes: '', status: 'pendente', essential: false }, fields: moneyFields(['category', 'value', 'date', 'method', 'installments', 'currentInstallment', 'notes', 'status']), save: (d, item) => ({ ...d, expenses: [...d.expenses, item] }) },
    bill: { title: 'Adicionar despesa fixa', label: 'Conta fixa adicionada', initial: { name: '', category: 'Internet', value: '', dueDay: 10, monthly: true, reminder: true, status: 'pendente' }, fields: moneyFields(['name', 'category', 'value', 'dueDay', 'status']), save: (d, item) => ({ ...d, fixedBills: [...d.fixedBills, item] }) },
    card: { title: 'Adicionar cartão', label: 'Cartão adicionado', initial: { name: '', limit: '', bestDay: 8, closingDay: 7, dueDay: 14, purchases: [] }, fields: moneyFields(['name', 'limit', 'bestDay', 'closingDay', 'dueDay']), save: (d, item) => ({ ...d, cards: [...d.cards, item] }) },
    purchase: {
      title: 'Adicionar parcelamento no cartão',
      label: 'Parcelamento adicionado',
      initial: { card: data.cards[0]?.name || '', description: '', date: iso(today), installmentValue: '', totalInstallments: 1, paidInstallments: 0, firstDueMonth: ym(today), category: 'Compras' },
      fields: moneyFields(['card', 'description', 'date', 'installmentValue', 'totalInstallments', 'paidInstallments', 'firstDueMonth', 'category'], data),
      save: (d, item) => {
        const { card: cardName, ...purchase } = item;
        const normalized = {
          ...purchase,
          value: Number(purchase.installmentValue) * Number(purchase.totalInstallments),
          installments: Number(purchase.totalInstallments)
        };
        return { ...d, cards: d.cards.map((card) => card.name === cardName ? { ...card, purchases: [...(card.purchases || []), { ...normalized, id: crypto.randomUUID() }] } : card) };
      }
    },
    paidInvoice: {
      title: 'Adicionar fatura paga antiga',
      label: 'Fatura paga adicionada',
      initial: { card: data.cards[0]?.name || '', invoiceMonth: ym(addMonths(today, -1)), periodStart: iso(addMonths(today, -1)), periodEnd: iso(today), closingDate: iso(today), dueDate: iso(today), paidAt: iso(today), value: '' },
      fields: moneyFields(['card', 'invoiceMonth', 'periodStart', 'periodEnd', 'closingDate', 'dueDate', 'paidAt', 'value'], data),
      save: (d, item) => {
        const { card, ...invoice } = item;
        return { ...d, paidInvoices: [...(d.paidInvoices || []), { ...invoice, card, affectsBalance: false, id: crypto.randomUUID() }] };
      }
    },
    goal: { title: 'Adicionar meta', label: 'Meta adicionada', initial: { name: '', target: '', saved: '', monthly: '', deadline: iso(addMonths(today, 12)) }, fields: moneyFields(['name', 'target', 'saved', 'monthly', 'deadline']), save: (d, item) => ({ ...d, goals: [...d.goals, item] }) },
    debt: { title: 'Adicionar dívida', label: 'Dívida adicionada', initial: { creditor: '', total: '', remaining: '', installments: 1, interest: 0, date: iso(today) }, fields: moneyFields(['creditor', 'total', 'remaining', 'installments', 'interest', 'date']), save: (d, item) => ({ ...d, debts: [...d.debts, item] }) },
    asset: { title: 'Adicionar patrimônio', label: 'Bem adicionado', initial: { type: 'Dinheiro', name: '', value: '' }, fields: moneyFields(['type', 'name', 'value']), save: (d, item) => ({ ...d, assets: [...d.assets, item] }) }
  };
  return schemas[modal];
}

function moneyFields(keys, data = {}) {
  const money = new Set(['value', 'limit', 'target', 'saved', 'monthly', 'total', 'remaining', 'installmentValue']);
  const number = new Set(['installments', 'currentInstallment', 'dueDay', 'bestDay', 'closingDay', 'interest', 'totalInstallments', 'paidInstallments']);
  return keys.map((name) => {
    if (name === 'status') return { name, label: label(name), type: 'select', options: ['recebido', 'pendente', 'pago'] };
    if (name === 'card') return { name, label: 'Cartão', type: 'select', options: (data.cards || []).map((card) => card.name) };
    return { name, label: label(name), type: money.has(name) ? 'money' : ['date', 'deadline', 'periodStart', 'periodEnd', 'closingDate', 'dueDate', 'paidAt'].includes(name) ? 'date' : ['firstDueMonth', 'invoiceMonth'].includes(name) ? 'month' : number.has(name) ? 'number' : 'text' };
  });
}

createRoot(document.getElementById('root')).render(<App />);
