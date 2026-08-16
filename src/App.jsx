import { useState, useEffect, useRef } from "react";
import { Plus, X, Receipt, Trash2, LogOut, Loader2 } from "lucide-react";
import { supabase } from "./supabaseClient";

const CURRENCY = "₹";

function TornEdge({ fill, height = 14 }) {
  const teeth = 24;
  const pts = [];
  for (let i = 0; i <= teeth; i++) pts.push(`${(i * 100) / teeth},${i % 2 === 0 ? 0 : 10}`);
  return (
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" style={{ width: "100%", height, display: "block" }}>
      <polygon points={`0,0 ${pts.join(" ")} 100,0`} fill={fill} />
    </svg>
  );
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState(null);
  const [dataLoading, setDataLoading] = useState(false);

  const [authMode, setAuthMode] = useState("signin");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");

  const [budget, setBudget] = useState("");
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [activeTab, setActiveTab] = useState("all");

  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseCategory, setExpenseCategory] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const [formError, setFormError] = useState("");
  const [globalError, setGlobalError] = useState("");

  const budgetRef = useRef(budget);
  budgetRef.current = budget;

  // Restore session on load, then keep it in sync
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthChecked(true);
      if (s) loadData(s);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s) {
        loadData(s);
      } else {
        setBudget("");
        setCategories([]);
        setExpenses([]);
        setActiveTab("all");
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadData(sess) {
    setDataLoading(true);
    setGlobalError("");
    try {
      const [budgetRes, catRes, expRes] = await Promise.all([
        supabase.from("budgets").select("amount"),
        supabase.from("categories").select("*").order("created_at", { ascending: true }),
        supabase.from("expenses").select("*").order("created_at", { ascending: false }),
      ]);
      if (budgetRes.error) throw budgetRes.error;
      if (catRes.error) throw catRes.error;
      if (expRes.error) throw expRes.error;

      setBudget(budgetRes.data[0] ? String(budgetRes.data[0].amount) : "");
      setCategories(catRes.data);
      setExpenses(expRes.data.map((e) => ({ ...e, ts: new Date(e.created_at).getTime() })));
    } catch (e) {
      setGlobalError("Couldn't load your data: " + e.message);
    } finally {
      setDataLoading(false);
    }
  }

  async function handleAuthSubmit() {
    setAuthError("");
    setAuthNotice("");
    if (!authEmail || !authPassword) return setAuthError("Enter an email and password.");
    if (authPassword.length < 6) return setAuthError("Password must be at least 6 characters.");

    setAuthSubmitting(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: authEmail, password: authPassword });
        if (error) throw error;
        if (!data.session) {
          setAuthNotice("Check your email to confirm your account, then sign in.");
          setAuthMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword });
        if (error) throw error;
      }
    } catch (e) {
      setAuthError(e.message);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setAuthEmail("");
    setAuthPassword("");
  }

  async function saveBudget() {
    if (!session) return;
    const amt = parseFloat(budgetRef.current) || 0;
    const { error } = await supabase
      .from("budgets")
      .upsert({ user_id: session.user.id, amount: amt, updated_at: new Date().toISOString() });
    if (error) setGlobalError("Couldn't save budget: " + error.message);
  }

  const spent = expenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
  const budgetNum = parseFloat(budget) || 0;
  const remaining = budgetNum - spent;

  const openAddExpense = () => {
    setExpenseCategory(categories[0]?.id ?? "");
    setExpenseAmount("");
    setExpenseNote("");
    setFormError("");
    setShowAddExpense(true);
  };

  async function submitExpense() {
    if (categories.length === 0) return setFormError("Add a category first.");
    if (!expenseCategory) return setFormError("Choose a category.");
    const amt = parseFloat(expenseAmount);
    if (!amt || amt <= 0) return setFormError("Enter an amount greater than 0.");

    const { data, error } = await supabase
      .from("expenses")
      .insert({ category_id: expenseCategory, amount: amt, note: expenseNote.trim(), user_id: session.user.id })
      .select()
      .single();
    if (error) return setFormError(error.message);

    setExpenses((prev) => [{ ...data, ts: new Date(data.created_at).getTime() }, ...prev]);
    setShowAddExpense(false);
  }

  async function submitCategory() {
    const name = newCategoryName.trim();
    if (!name) return;
    const { data, error } = await supabase
      .from("categories")
      .insert({ name, user_id: session.user.id })
      .select()
      .single();
    if (error) return setGlobalError("Couldn't add category: " + error.message);

    setCategories((prev) => [...prev, data]);
    setNewCategoryName("");
    setShowAddCategory(false);
    setActiveTab(data.id);
  }

  async function deleteExpense(id) {
    const prev = expenses;
    setExpenses((cur) => cur.filter((e) => e.id !== id));
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) {
      setExpenses(prev);
      setGlobalError("Couldn't delete expense: " + error.message);
    }
  }

  const visibleExpenses = (activeTab === "all" ? expenses : expenses.filter((e) => e.category_id === activeTab))
    .slice()
    .sort((a, b) => b.ts - a.ts);

  const catName = (id) => categories.find((c) => c.id === id)?.name ?? "—";

  const fmt = (n) =>
    `${CURRENCY}${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const tokens = {
    "--bg-deep": "#153029",
    "--paper": "#F4EEDD",
    "--ink": "#20281F",
    "--ink-soft": "#5B6A57",
    "--brass": "#C9A227",
    "--clay": "#B5503A",
    "--sage": "#4F7C5C",
    "--line": "#D9CFAE",
    fontFamily: "'Inter', system-ui, sans-serif",
  };

  const themeStyles = (
    <style>{`
      .receipt-scroll::-webkit-scrollbar { height: 6px; }
      .receipt-scroll::-webkit-scrollbar-thumb { background: var(--line); border-radius: 999px; }
      .mono { font-family: 'JetBrains Mono', monospace; }
      .display { font-family: 'Space Grotesk', sans-serif; }
      .cat-tab { transition: background .15s ease, color .15s ease, transform .1s ease; }
      .cat-tab:active { transform: scale(0.97); }
      .fab { transition: transform .15s ease, box-shadow .15s ease; }
      .fab:hover { transform: scale(1.06); }
      .fab:active { transform: scale(0.96); }
      @keyframes riseIn { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
      .rise { animation: riseIn .18s ease-out; }
      @keyframes spin { to { transform: rotate(360deg); } }
      .spin { animation: spin 1s linear infinite; }
    `}</style>
  );

  if (!authChecked) {
    return (
      <div style={tokens}>
        {themeStyles}
        <div style={{ background: "var(--bg-deep)" }} className="w-full h-screen flex items-center justify-center">
          <Loader2 className="spin" color="var(--brass)" size={28} />
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div style={tokens} className="min-h-screen w-full flex items-center justify-center py-8 px-4">
        {themeStyles}
        <div style={{ background: "var(--bg-deep)" }} className="w-full max-w-md rounded-[28px] shadow-2xl overflow-hidden">
          <div className="px-6 pt-8 pb-2 flex items-center gap-2">
            <Receipt size={20} color="var(--brass)" strokeWidth={2} />
            <h1 className="display text-[#F4EEDD] text-lg tracking-wide">Expense Ledger</h1>
          </div>
          <div className="px-5 pt-4 pb-8">
            <div style={{ background: "var(--paper)" }} className="rounded-t-lg px-6 pt-7 pb-6">
              <h2 className="display text-lg mb-1" style={{ color: "var(--ink)" }}>
                {authMode === "signin" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="text-sm mb-5" style={{ color: "var(--ink-soft)" }}>
                {authMode === "signin" ? "Sign in to see your ledger." : "Set a password to start tracking."}
              </p>

              <label className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--ink-soft)" }}>
                Email
              </label>
              <input
                type="email"
                autoFocus
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full rounded-md px-3 py-2 mb-3 text-sm outline-none"
                style={{ background: "#fff", border: "1px solid var(--line)", color: "var(--ink)" }}
                placeholder="you@example.com"
              />

              <label className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--ink-soft)" }}>
                Password
              </label>
              <input
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAuthSubmit()}
                className="w-full rounded-md px-3 py-2 mb-4 text-sm outline-none"
                style={{ background: "#fff", border: "1px solid var(--line)", color: "var(--ink)" }}
                placeholder="At least 6 characters"
              />

              {authError && (
                <p className="text-xs mb-3" style={{ color: "var(--clay)" }}>
                  {authError}
                </p>
              )}
              {authNotice && (
                <p className="text-xs mb-3" style={{ color: "var(--sage)" }}>
                  {authNotice}
                </p>
              )}

              <button
                onClick={handleAuthSubmit}
                disabled={authSubmitting}
                className="w-full rounded-md py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
                style={{ background: "var(--sage)", color: "#fff", opacity: authSubmitting ? 0.7 : 1 }}
              >
                {authSubmitting && <Loader2 className="spin" size={15} />}
                {authMode === "signin" ? "Sign in" : "Sign up"}
              </button>

              <button
                onClick={() => {
                  setAuthMode(authMode === "signin" ? "signup" : "signin");
                  setAuthError("");
                  setAuthNotice("");
                }}
                className="w-full mt-3 text-xs text-center"
                style={{ color: "var(--ink-soft)" }}
              >
                {authMode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
              </button>
            </div>
            <TornEdge fill="var(--paper)" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={tokens} className="min-h-screen w-full flex justify-center py-8 px-4">
      {themeStyles}
      <div style={{ background: "var(--bg-deep)" }} className="relative w-full max-w-md rounded-[28px] pb-28 shadow-2xl overflow-hidden">
        <div className="px-6 pt-7 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt size={20} color="var(--brass)" strokeWidth={2} />
            <h1 className="display text-[#F4EEDD] text-lg tracking-wide">Expense Ledger</h1>
          </div>
          <button onClick={handleLogout} className="flex items-center gap-1 text-xs" style={{ color: "rgba(244,238,221,0.6)" }}>
            <LogOut size={13} /> Log out
          </button>
        </div>

        {dataLoading && (
          <div className="px-6 pb-3 flex items-center gap-2 text-xs" style={{ color: "rgba(244,238,221,0.6)" }}>
            <Loader2 className="spin" size={13} /> Syncing your ledger…
          </div>
        )}
        {globalError && (
          <p className="px-6 pb-3 text-xs" style={{ color: "var(--clay)" }}>
            {globalError}
          </p>
        )}

        <div className="px-5">
          <div style={{ background: "var(--paper)" }} className="rounded-t-lg px-6 pt-6 pb-4">
            <label htmlFor="budget" className="text-xs tracking-widest uppercase block mb-1" style={{ color: "var(--ink-soft)" }}>
              Monthly budget
            </label>
            <div className="flex items-center gap-1 mb-4">
              <span className="mono text-2xl" style={{ color: "var(--ink)" }}>
                {CURRENCY}
              </span>
              <input
                id="budget"
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="0.00"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                onBlur={saveBudget}
                className="mono text-2xl bg-transparent outline-none w-full"
                style={{ color: "var(--ink)", caretColor: "var(--clay)" }}
              />
            </div>

            <div style={{ borderTop: "1.5px dashed var(--line)" }} className="pt-4 space-y-3">
              <Row label="Spent so far" value={fmt(spent)} color="var(--clay)" />
              <Row label="Remaining" value={`${remaining < 0 ? "-" : ""}${fmt(remaining)}`} color={remaining < 0 ? "var(--clay)" : "var(--sage)"} />
            </div>

            {budgetNum > 0 && (
              <div className="mt-4">
                <div style={{ background: "var(--line)" }} className="h-1.5 w-full rounded-full overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, (spent / budgetNum) * 100)}%`, background: spent > budgetNum ? "var(--clay)" : "var(--brass)" }}
                    className="h-full rounded-full"
                  />
                </div>
              </div>
            )}
          </div>
          <TornEdge fill="var(--paper)" />
        </div>

        <div className="px-5 mt-5">
          <div className="receipt-scroll flex items-center gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "thin" }}>
            <button
              onClick={() => setShowAddCategory(true)}
              className="cat-tab shrink-0 flex items-center justify-center rounded-full"
              style={{ width: 34, height: 34, background: "var(--brass)", color: "var(--bg-deep)" }}
              aria-label="Add category"
            >
              <Plus size={18} strokeWidth={2.5} />
            </button>

            <button
              onClick={() => setActiveTab("all")}
              className="cat-tab shrink-0 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap"
              style={activeTab === "all" ? { background: "var(--paper)", color: "var(--ink)" } : { background: "rgba(244,238,221,0.12)", color: "var(--paper)" }}
            >
              All
            </button>

            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveTab(c.id)}
                className="cat-tab shrink-0 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap"
                style={activeTab === c.id ? { background: "var(--paper)", color: "var(--ink)" } : { background: "rgba(244,238,221,0.12)", color: "var(--paper)" }}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 mt-4">
          {categories.length === 0 && (
            <p className="text-sm mt-6 text-center" style={{ color: "rgba(244,238,221,0.55)" }}>
              Add a category with the + tab to start logging expenses.
            </p>
          )}
          {categories.length > 0 && visibleExpenses.length === 0 && (
            <p className="text-sm mt-6 text-center" style={{ color: "rgba(244,238,221,0.55)" }}>
              No expenses here yet. Tap the + button to add one.
            </p>
          )}

          <ul className="space-y-2 mt-2">
            {visibleExpenses.map((e) => (
              <li key={e.id} className="rise group flex items-center gap-3 rounded-lg px-4 py-3" style={{ background: "rgba(244,238,221,0.08)" }}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-medium truncate" style={{ color: "var(--paper)" }}>
                      {activeTab === "all" ? catName(e.category_id) : e.note || catName(e.category_id)}
                    </span>
                    <span className="flex-1 border-b border-dotted" style={{ borderColor: "rgba(244,238,221,0.25)", minWidth: 12 }} />
                  </div>
                  {activeTab === "all" && e.note && (
                    <span className="text-xs" style={{ color: "rgba(244,238,221,0.5)" }}>
                      {e.note}
                    </span>
                  )}
                  <div className="text-[11px]" style={{ color: "rgba(244,238,221,0.4)" }}>
                    {new Date(e.ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </div>
                </div>
                <span className="mono text-sm shrink-0" style={{ color: "var(--brass)" }}>
                  {fmt(e.amount)}
                </span>
                <button onClick={() => deleteExpense(e.id)} className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" aria-label="Delete expense">
                  <Trash2 size={15} color="rgba(244,238,221,0.6)" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <button
          onClick={openAddExpense}
          className="fab absolute bottom-6 right-6 rounded-full flex items-center justify-center shadow-lg"
          style={{ width: 56, height: 56, background: "var(--brass)", color: "var(--bg-deep)" }}
          aria-label="Add expense"
        >
          <Plus size={26} strokeWidth={2.5} />
        </button>
      </div>

      {showAddExpense && (
        <Modal onClose={() => setShowAddExpense(false)}>
          <h2 className="display text-lg mb-4" style={{ color: "var(--ink)" }}>
            Add your expense
          </h2>

          <label className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--ink-soft)" }}>
            Category
          </label>
          <select
            value={expenseCategory}
            onChange={(e) => setExpenseCategory(e.target.value)}
            className="w-full rounded-md px-3 py-2 mb-4 text-sm outline-none"
            style={{ background: "#fff", border: "1px solid var(--line)", color: "var(--ink)" }}
          >
            {categories.length === 0 && <option value="">No categories yet</option>}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--ink-soft)" }}>
            Amount
          </label>
          <div className="flex items-center gap-1 mb-4 rounded-md px-3 py-2" style={{ background: "#fff", border: "1px solid var(--line)" }}>
            <span className="mono" style={{ color: "var(--ink)" }}>
              {CURRENCY}
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              autoFocus
              placeholder="0.00"
              value={expenseAmount}
              onChange={(e) => setExpenseAmount(e.target.value)}
              className="mono w-full outline-none"
              style={{ color: "var(--ink)" }}
            />
          </div>

          <label className="text-xs uppercase tracking-widest block mb-1" style={{ color: "var(--ink-soft)" }}>
            Note (optional)
          </label>
          <input
            type="text"
            placeholder="e.g. Coffee with team"
            value={expenseNote}
            onChange={(e) => setExpenseNote(e.target.value)}
            className="w-full rounded-md px-3 py-2 mb-2 text-sm outline-none"
            style={{ background: "#fff", border: "1px solid var(--line)", color: "var(--ink)" }}
          />

          {formError && (
            <p className="text-xs mb-2" style={{ color: "var(--clay)" }}>
              {formError}
            </p>
          )}

          <button onClick={submitExpense} className="w-full mt-2 rounded-md py-2.5 text-sm font-semibold" style={{ background: "var(--sage)", color: "#fff" }}>
            Submit
          </button>
        </Modal>
      )}

      {showAddCategory && (
        <Modal onClose={() => setShowAddCategory(false)}>
          <h2 className="display text-lg mb-4" style={{ color: "var(--ink)" }}>
            New category
          </h2>
          <input
            type="text"
            autoFocus
            placeholder="e.g. Groceries"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitCategory()}
            className="w-full rounded-md px-3 py-2 mb-4 text-sm outline-none"
            style={{ background: "#fff", border: "1px solid var(--line)", color: "var(--ink)" }}
          />
          <button onClick={submitCategory} className="w-full rounded-md py-2.5 text-sm font-semibold" style={{ background: "var(--brass)", color: "var(--bg-deep)" }}>
            Add category
          </button>
        </Modal>
      )}
    </div>
  );
}

function Row({ label, value, color }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm" style={{ color: "var(--ink-soft)" }}>
        {label}
      </span>
      <span className="mono text-base font-medium" style={{ color }}>
        {value}
      </span>
    </div>
  );
}

function Modal({ children, onClose }) {
  return (
    <div className="fixed inset-0 flex items-end sm:items-center justify-center p-4 z-50" style={{ background: "rgba(21,48,41,0.55)" }} onClick={onClose}>
      <div className="rise w-full max-w-sm rounded-2xl px-6 py-6 relative" style={{ background: "var(--paper)" }} onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4" aria-label="Close">
          <X size={18} color="var(--ink-soft)" />
        </button>
        {children}
      </div>
    </div>
  );
}
