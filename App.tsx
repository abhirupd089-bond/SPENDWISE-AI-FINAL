
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  LayoutDashboard, 
  History, 
  Scan, 
  Settings as SettingsIcon, 
  Plus,
  Bell,
  Sparkles,
  CalendarDays,
  Mic,
  Utensils,
  Car,
  ShoppingBag,
  Zap,
  Award,
  LogOut,
  Trash2,
  Wallet,
  BrainCircuit,
  Sun,
  Moon,
  Users,
  Lock,
  Wand2,
  TreePine,
  Sun as SunIcon,
  Leaf,
  Flower2,
  Plane,
  Menu,
  User as UserIcon,
  Info,
  HelpCircle,
  AlertTriangle,
  XCircle,
  MessageSquare,
  ChevronRight,
  BookOpen,
  CalendarClock,
  Download,
  Trash,
  X,
  Gift,
  Share2,
  Copy
} from 'lucide-react';
import { Expense, AppSettings, AppTab, UserProfile, Subscription, PendingPurchase, UserStats, ViceGoal, CountryConfig, Reward, AppFeature } from './types';
import { STORAGE_KEY, SETTINGS_KEY, USER_KEY, SUBS_KEY, PENDING_KEY, STATS_KEY, VICE_GOAL_KEY, CATEGORIES, SUPPORTED_COUNTRIES, FEATURE_UNLOCKS, USERS_LIST_KEY } from './constants';
import Dashboard from './components/Dashboard';
import BillScanner from './components/BillScanner';
import ImageEditor from './components/ImageEditor';
import RegistrationForm from './components/RegistrationForm';
import Planner from './components/Planner';
import VoiceLogger from './components/VoiceLogger';
import Rewards from './components/Rewards';
import AffordabilityChecker from './components/AffordabilityChecker';
import BillSplitter from './components/BillSplitter';
import TravelManager from './components/TravelManager';
import HelpCenter from './components/HelpCenter';
import ProfileManager from './components/ProfileManager';
import { subMonths, isAfter, parseISO, format, startOfWeek, endOfWeek, isWithinInterval, differenceInHours } from 'date-fns';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

interface AppNotification {
  id: string;
  text: string;
  timestamp: number;
  isRead: boolean;
}

const NOTIFICATIONS_KEY = 'spendwise_notifications_v1';

const App: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [pendingPurchases, setPendingPurchases] = useState<PendingPurchase[]>([]);
  
  const [stats, setStats] = useState<UserStats>({
    points: 0,
    level: 1,
    badges: []
  });

  const [viceGoal, setViceGoal] = useState<ViceGoal>({
    goalName: 'New Goal',
    targetAmount: 5000,
    currentSavings: 0,
    viceName: 'Morning Snack',
    vicePrice: 100
  });

  const [settings, setSettings] = useState<AppSettings>({
    weeklyLimit: 5000,
    travelWeeklyLimit: 1000,
    phoneNumber: '',
    monthlyIncome: 30000,
    country: 'IN',
    currencySymbol: '₹',
    language: 'en',
    theme: 'light',
    seasonalTheme: 'winter'
  });

  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.DASHBOARD);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showVoiceLogger, setShowVoiceLogger] = useState(false);
  const [showSplitter, setShowSplitter] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showHelpCenter, setShowHelpCenter] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showReferral, setShowReferral] = useState(false);
  const [showBudgetWarning, setShowBudgetWarning] = useState(false);
  const [showLogReminder, setShowLogReminder] = useState(false);
  const [warningType, setWarningType] = useState<'general' | 'travel' | 'both' | null>(null);
  const [tooltip, setTooltip] = useState<{ text: string; visible: boolean }>({ text: '', visible: false });
  const hasCheckedThresholdRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);
  const tooltipTimerRef = useRef<number | null>(null);

  const [newExpense, setNewExpense] = useState<Partial<Expense>>({
    amount: 0,
    category: 'Other',
    description: '',
    date: new Date().toISOString()
  });
  
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Helper to generate user-specific keys
  const getUKey = useCallback((baseKey: string) => {
    if (!user) return baseKey;
    const safeMobile = user.mobile.replace(/[^a-zA-Z0-9]/g, '');
    return `${baseKey}_${safeMobile}`;
  }, [user]);

  const unreadCount = useMemo(() => notifications.filter(n => !n.isRead).length, [notifications]);

  const addNotification = (text: string) => {
    const newNote: AppNotification = {
      id: crypto.randomUUID(),
      text,
      timestamp: Date.now(),
      isRead: false
    };
    setNotifications(prev => [newNote, ...prev]);
  };

  const featureTooltips: Record<string, string> = {
    [AppTab.DASHBOARD]: "View your financial health level, current budget status, and category breakdowns at a glance.",
    [AppTab.ADVISOR]: "Consult Gemini to see if you can afford a specific purchase based on your current financial state.",
    [AppTab.TRAVEL]: "Manage your Travel expenses separately. Categorize transit costs here to monitor your specific journey budget.",
    [AppTab.REWARDS]: "Earn Financial Health Points (FHP) by staying under budget and redeem them for badges and perks.",
    [AppTab.HISTORY]: "A complete record of all your logged expenses, searchable and sorted by date.",
    [AppTab.PLANNER]: "Set dream goals and track how much you save by skipping daily vices like expensive coffee.",
    [AppTab.SCANNER]: "Snap a photo of any receipt, and our AI will automatically itemize and categorize the items for you.",
    [AppTab.SETTINGS]: "Customize your currency, budget limits, language, and choose your favorite seasonal theme.",
    'voiceLog': "Just tell SpendWise what you bought and how much it cost. AI handles the data entry.",
    'splitBill': "Quickly calculate shared expenses between friends, including tips, and share the results.",
    'plus': "Quickly log a manual expense by entering the amount, category, and a brief note."
  };

  const handleLongPress = (feature: string) => {
    const text = featureTooltips[feature] || "Explore this feature to manage your finances better.";
    setTooltip({ text, visible: true });
    if (navigator.vibrate) navigator.vibrate(50);
  };

  const startPress = (feature: string) => {
    tooltipTimerRef.current = window.setTimeout(() => {
      handleLongPress(feature);
    }, 600);
  };

  const endPress = () => {
    if (tooltipTimerRef.current) {
      clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
  };

  const closeTooltip = () => {
    setTooltip(prev => ({ ...prev, visible: false }));
  };

  // Calculate current week's decoupled spending
  const budgetStatus = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
    
    let genSpent = 0;
    let travSpent = 0;

    expenses.forEach(exp => {
      const date = parseISO(exp.date);
      if (isWithinInterval(date, { start: weekStart, end: weekEnd })) {
        const cat = exp.category.toLowerCase();
        if (cat === 'transport' || cat === 'travel') {
          travSpent += exp.amount;
        } else {
          genSpent += exp.amount;
        }
      }
    });

    return { genSpent, travSpent };
  }, [expenses]);

  const isFeatureUnlocked = useCallback((featureId: AppFeature): boolean => {
    const config = FEATURE_UNLOCKS.find(f => f.id === featureId);
    if (!config) return true; 
    return stats.points >= config.points;
  }, [stats.points]);

  const canAccessTab = (tab: AppTab): boolean => {
    if (tab === AppTab.ADVISOR) return isFeatureUnlocked('advisor');
    if (tab === AppTab.PLANNER) return isFeatureUnlocked('planner');
    if (tab === AppTab.EDITOR) return isFeatureUnlocked('editor');
    if (tab === AppTab.TRAVEL) return isFeatureUnlocked('travel');
    return true;
  };

  const countryConfig: CountryConfig = SUPPORTED_COUNTRIES[settings.country] || SUPPORTED_COUNTRIES.IN;
  const t = (key: string) => countryConfig.translations[key] || key;

  // Load User on Mount
  useEffect(() => {
    const storedUser = localStorage.getItem(USER_KEY);
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }
  }, []);

  // Load user-specific data when user changes
  useEffect(() => {
    if (!user) {
      // Clear current state on logout
      setExpenses([]);
      setSubscriptions([]);
      setPendingPurchases([]);
      setStats({ points: 0, level: 1, badges: [] });
      setViceGoal({ goalName: 'New Goal', targetAmount: 5000, currentSavings: 0, viceName: 'Morning Snack', vicePrice: 100 });
      setNotifications([]);
      return;
    }

    const storedExp = localStorage.getItem(getUKey(STORAGE_KEY));
    const storedSubs = localStorage.getItem(getUKey(SUBS_KEY));
    const storedPend = localStorage.getItem(getUKey(PENDING_KEY));
    const storedSett = localStorage.getItem(getUKey(SETTINGS_KEY));
    const storedStats = localStorage.getItem(getUKey(STATS_KEY));
    const storedGoal = localStorage.getItem(getUKey(VICE_GOAL_KEY));
    const storedNotes = localStorage.getItem(getUKey(NOTIFICATIONS_KEY));
    
    const config = SUPPORTED_COUNTRIES[user.country] || SUPPORTED_COUNTRIES.IN;
    
    if (storedSubs) setSubscriptions(JSON.parse(storedSubs));
    if (storedPend) setPendingPurchases(JSON.parse(storedPend));
    if (storedSett) {
      setSettings(prev => ({ ...prev, ...JSON.parse(storedSett) }));
    } else {
      setSettings(prev => ({
        ...prev,
        country: user.country,
        currencySymbol: config.symbol,
        monthlyIncome: user.monthlyIncome,
        phoneNumber: user.mobile
      }));
    }
    if (storedStats) setStats(JSON.parse(storedStats));
    if (storedGoal) setViceGoal(JSON.parse(storedGoal));
    if (storedNotes) setNotifications(JSON.parse(storedNotes));

    if (storedExp) {
      const parsed = JSON.parse(storedExp) as Expense[];
      const twoMonthsAgo = subMonths(new Date(), 2);
      const filtered = parsed.filter(e => isAfter(parseISO(e.date), twoMonthsAgo));
      setExpenses(filtered);
    }

    hasCheckedThresholdRef.current = false;
  }, [user, getUKey]);

  // Check for alerts
  useEffect(() => {
    if (user && !hasCheckedThresholdRef.current) {
      const genPercent = budgetStatus.genSpent / settings.weeklyLimit;
      const travPercent = budgetStatus.travSpent / settings.travelWeeklyLimit;
      const reachedGen = genPercent >= 0.7;
      const reachedTrav = travPercent >= 0.7;
      if (reachedGen || reachedTrav) {
        if (reachedGen && reachedTrav) setWarningType('both');
        else if (reachedGen) setWarningType('general');
        else setWarningType('travel');
        setShowBudgetWarning(true);
      }

      if (expenses.length > 0) {
        const lastLog = parseISO(expenses[0].date);
        const hoursSinceLastLog = differenceInHours(new Date(), lastLog);
        if (hoursSinceLastLog >= 24) {
          setShowLogReminder(true);
          addNotification("It's been over 24 hours since your last log. Keep up the streak! 📊");
        }
      } else {
        setShowLogReminder(true);
      }

      hasCheckedThresholdRef.current = true;
    }
  }, [user, budgetStatus, settings.weeklyLimit, settings.travelWeeklyLimit, expenses]);

  // Theme effect
  useEffect(() => {
    if (settings.theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.body.style.backgroundColor = '#020617';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.style.backgroundColor = '#f1f5f9';
    }
  }, [settings.theme]);

  // Click outside menus
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Save User specific data
  useEffect(() => {
    if (!user) return;

    localStorage.setItem(USER_KEY, JSON.stringify(user));
    // Update the list of all users
    const allUsers = JSON.parse(localStorage.getItem(USERS_LIST_KEY) || '[]');
    const idx = allUsers.findIndex((u: any) => u.mobile === user.mobile);
    if (idx !== -1) {
      allUsers[idx] = user;
      localStorage.setItem(USERS_LIST_KEY, JSON.stringify(allUsers));
    }

    localStorage.setItem(getUKey(STORAGE_KEY), JSON.stringify(expenses));
    localStorage.setItem(getUKey(SUBS_KEY), JSON.stringify(subscriptions));
    localStorage.setItem(getUKey(PENDING_KEY), JSON.stringify(pendingPurchases));
    localStorage.setItem(getUKey(SETTINGS_KEY), JSON.stringify(settings));
    localStorage.setItem(getUKey(STATS_KEY), JSON.stringify(stats));
    localStorage.setItem(getUKey(VICE_GOAL_KEY), JSON.stringify(viceGoal));
    localStorage.setItem(getUKey(NOTIFICATIONS_KEY), JSON.stringify(notifications));
  }, [expenses, settings, user, subscriptions, pendingPurchases, stats, viceGoal, notifications, getUKey]);

  const handleRegister = (profile: UserProfile) => {
    setUser(profile);
    setActiveTab(AppTab.DASHBOARD);
    addNotification(`Welcome to SpendWise AI, ${profile.name}! 🎉`);
  };

  const handleLogout = () => {
    localStorage.removeItem(USER_KEY);
    setUser(null);
    setShowMenu(false);
    hasCheckedThresholdRef.current = false;
  };

  const handleReset = () => {
    if (window.confirm("Are you sure? This will permanently delete ALL data for THIS account.")) {
      const keys = [STORAGE_KEY, SUBS_KEY, PENDING_KEY, SETTINGS_KEY, STATS_KEY, VICE_GOAL_KEY, NOTIFICATIONS_KEY];
      keys.forEach(k => localStorage.removeItem(getUKey(k)));
      window.location.reload();
    }
  };

  const addPoints = (amount: number) => {
    setStats(prev => {
      const newPoints = prev.points + amount;
      const newLevel = Math.floor(newPoints / 100) + 1;
      FEATURE_UNLOCKS.forEach(feature => {
        if (newPoints >= feature.points && prev.points < feature.points) {
          addNotification(`New Feature Unlocked: ${feature.name}! 🚀`);
        }
      });
      return { ...prev, points: newPoints, level: newLevel };
    });
  };

  const redeemReward = (reward: Reward) => {
    if (stats.points >= reward.cost) {
      setStats(prev => ({
        ...prev,
        points: prev.points - reward.cost,
        badges: [...prev.badges, reward.icon]
      }));
      addNotification(`Unlocked ${reward.name}! 🎉 Check your profile.`);
    }
  };

  const skipVice = () => {
    const newSavings = viceGoal.currentSavings + viceGoal.vicePrice;
    setViceGoal(prev => ({
      ...prev,
      currentSavings: newSavings
    }));
    addPoints(15);
    if (newSavings >= viceGoal.targetAmount && viceGoal.currentSavings < viceGoal.targetAmount) {
      addNotification(`DREAM GOAL ACHIEVED: ${viceGoal.goalName}! 🏆`);
    } else {
      addNotification(`Willpower XP Earned! +15 FHP 💎`);
    }
  };

  const addExpense = (exp: Partial<Expense>) => {
    const fullExpense: Expense = {
      id: crypto.randomUUID(),
      amount: exp.amount || 0,
      category: exp.category || 'Other',
      description: exp.description || '',
      date: exp.date || new Date().toISOString()
    };
    setExpenses(prev => [fullExpense, ...prev]);
    addPoints(10);
    setShowAddForm(false);
    setShowLogReminder(false);
    setActiveTab(AppTab.DASHBOARD);
  };

  const addMultipleExpenses = (exps: Partial<Expense>[]) => {
    const fullExps = exps.map(exp => ({
      id: crypto.randomUUID(),
      amount: exp.amount || 0,
      category: exp.category || 'Other',
      description: exp.description || '',
      date: exp.date || new Date().toISOString()
    }));
    setExpenses(prev => [...fullExps, ...prev]);
    addPoints(30);
    setShowLogReminder(false);
    setActiveTab(AppTab.DASHBOARD);
    addNotification(`Logged ${exps.length} items from receipt scanning. 🧾`);
  };

  const handleDownloadPDF = () => {
    if (expenses.length === 0) {
      alert("Nothing to export yet!");
      return;
    }
    const doc = new jsPDF() as any;
    const pageWidth = doc.internal.pageSize.getWidth();
    const curSym = settings.currencySymbol;
    doc.setFillColor(99, 102, 241);
    doc.rect(0, 0, pageWidth, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('SpendWise AI Report', 20, 25);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 20, 32);
    doc.setTextColor(51, 51, 51);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Account Details', 20, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(`Name: ${user?.name}`, 20, 62);
    doc.text(`Mobile: ${user?.mobile}`, 20, 69);
    doc.text(`Market: ${countryConfig.name} ${countryConfig.flag}`, 20, 76);
    const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
    doc.setFont('helvetica', 'bold');
    doc.text('Summary', pageWidth - 80, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(`Total Lifetime Logs: ${expenses.length}`, pageWidth - 80, 62);
    doc.setTextColor(239, 68, 68);
    doc.text(`Total Spent: ${curSym}${totalSpent.toLocaleString()}`, pageWidth - 80, 69);
    doc.setTextColor(51, 51, 51);
    const tableData = expenses.map(e => [
      format(parseISO(e.date), 'MMM d, yyyy HH:mm'),
      e.description || e.category,
      e.category,
      `${curSym}${e.amount.toLocaleString()}`
    ]);
    doc.autoTable({
      startY: 90,
      head: [['Date', 'Description', 'Category', 'Amount']],
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [99, 102, 241], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 247, 250] },
      margin: { left: 20, right: 20 }
    });
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Powered by Google Gemini AI - Page ${i} of ${pageCount}`, pageWidth / 2, doc.internal.pageSize.getHeight() - 10, { align: 'center' });
    }
    doc.save(`SpendWise_Report_${format(new Date(), 'yyyyMMdd')}.pdf`);
  };

  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    setShowNotifications(false);
  };

  const clearNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    setShowNotifications(false);
  };

  const handleReferralShare = async () => {
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = baseUrl.startsWith('http') ? baseUrl : 'https://spendwise-ai.app';
    const shareData = {
      title: 'Join SpendWise AI!',
      text: `Manage your money with AI! Register with SpendWise to track expenses, save for goals, and get smart financial advice.`,
      url: shareUrl
    };
    const copyText = `${shareData.text} Use my link to join: ${shareData.url}`;
    try {
      if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(copyText);
        alert("Referral link copied to clipboard!");
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.warn("Share API failed, falling back to clipboard:", err);
        await navigator.clipboard.writeText(copyText);
        alert("Referral link copied to clipboard!");
      }
    }
  };

  const handleClaimReferralReward = () => {
    addPoints(200);
    addNotification("Referral Reward claimed! +200 FHP 💎");
    setShowReferral(false);
  };

  const NavButton = ({ tab, icon: Icon, labelKey, customLabel }: { tab: AppTab, icon: any, labelKey?: string, customLabel?: string }) => {
    const unlocked = canAccessTab(tab);
    return (
      <button
        onMouseDown={() => startPress(tab)}
        onMouseUp={endPress}
        onMouseLeave={endPress}
        onTouchStart={() => startPress(tab)}
        onTouchEnd={endPress}
        onClick={() => unlocked && setActiveTab(tab)}
        className={`flex flex-col items-center py-2 px-3 transition-all relative ${
          activeTab === tab ? 'text-indigo-600' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'
        } ${!unlocked ? 'opacity-40 grayscale pointer-events-none' : ''}`}
      >
        <Icon size={22} className={activeTab === tab ? 'scale-110' : ''} />
        <span className="text-[10px] mt-1 font-black">{customLabel || (labelKey ? t(labelKey) : '')}</span>
        {!unlocked && <Lock size={10} className="absolute top-1 right-2 text-slate-500" />}
      </button>
    );
  };

  const renderBackground = () => {
    const elements = [...Array(40)];
    let type: string = 'snowflake';
    let content: string | null = null;
    switch (settings.seasonalTheme) {
      case 'spring':
        type = 'blossom';
        content = Math.random() > 0.5 ? '🌸' : '🌼';
        break;
      case 'summer':
        type = 'treat';
        content = Math.random() > 0.5 ? '🍦' : '🧇';
        break;
      case 'autumn':
        type = 'leaf';
        content = Math.random() > 0.5 ? '🍂' : '🍁';
        break;
      case 'winter':
      default:
        type = 'snowflake';
        content = null; 
        break;
    }
    return (
      <div className="seasonal-container pointer-events-none fixed inset-0 z-0">
        {elements.map((_, i) => {
          const itemContent = content || (settings.seasonalTheme === 'winter' && Math.random() > 0.95 ? '☃️' : null);
          return (
            <div key={i} className={`seasonal-item ${type}`} style={{
              left: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 15}s`,
              animationDuration: `${Math.random() * 10 + 10}s`,
              opacity: Math.random() * 0.5 + 0.2,
              fontSize: itemContent ? `${Math.random() * 15 + 15}px` : undefined,
              width: !itemContent ? `${Math.random() * 6 + 2}px` : undefined,
              height: !itemContent ? `${Math.random() * 6 + 2}px` : undefined,
            }}>
              {itemContent}
            </div>
          );
        })}
      </div>
    );
  };

  if (!user) return <RegistrationForm onRegister={handleRegister} />;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#f0f9ff] to-[#e0f2fe] dark:from-[#020617] dark:to-[#0f172a] transition-colors duration-300 pb-24 relative overflow-hidden">
      {renderBackground()}

      {tooltip.visible && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-6 animate-fade-in pointer-events-auto" onClick={closeTooltip}>
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"></div>
          <div className="bg-white dark:bg-slate-800 w-full max-sm rounded-[40px] p-8 shadow-2xl relative overflow-hidden transform animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="w-16 h-16 bg-indigo-100 dark:bg-indigo-900/40 rounded-3xl flex items-center justify-center mx-auto mb-6 text-indigo-600 dark:text-indigo-400">
              <MessageSquare size={32} />
            </div>
            <h3 className="text-xl font-black text-slate-900 dark:text-white text-center mb-4 uppercase tracking-tight">Feature Insight</h3>
            <p className="text-slate-600 dark:text-slate-300 font-medium text-sm text-center leading-relaxed">{tooltip.text}</p>
            <button onClick={closeTooltip} className="w-full mt-8 py-4 bg-indigo-600 text-white font-black rounded-3xl shadow-xl shadow-indigo-100 dark:shadow-none active:scale-95 transition-transform">Got it!</button>
          </div>
        </div>
      )}

      {showAbout && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-6 animate-fade-in pointer-events-auto" onClick={() => setShowAbout(false)}>
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"></div>
          <div className="bg-white dark:bg-slate-800 w-full max-w-lg max-h-[80vh] rounded-[40px] p-8 shadow-2xl relative overflow-hidden flex flex-col transform animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
               <h3 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tighter">About SpendWise AI</h3>
               <button onClick={() => setShowAbout(false)} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-full text-slate-500"><XCircle size={24} /></button>
            </div>
            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-6">
              {[
                { icon: LayoutDashboard, color: 'text-indigo-600', title: 'Dashboard', desc: 'Your financial nerve center. Tracks Health Level (FHP), current budgets, and monthly category breakdown.' },
                { icon: BrainCircuit, color: 'text-purple-600', title: 'Smart AI Advisor', desc: 'Uses Gemini Flash to analyze your query and give real-time affordability advice based on your actual budget.' },
                { icon: Mic, color: 'text-blue-600', title: 'Voice Log', desc: 'Natural language expense logging. Just say "Spent 500 on dinner" and AI does the work.' },
                { icon: Scan, color: 'text-emerald-600', title: 'AI Scanner', desc: 'OCR-powered receipt processing. Itemizes entire grocery bills automatically into your ledger.' },
                { icon: Plane, color: 'text-blue-500', title: 'Travel Manager', desc: 'A dedicated budget for transit and journeys, helping you keep travel costs separate from daily bills.' },
                { icon: CalendarDays, color: 'text-amber-600', title: 'Dream Planner', desc: 'Psychology-based savings tool. Converts "skipped habits" (like coffee) into progress toward a dream purchase.' },
                { icon: Award, color: 'text-amber-500', title: 'Rewards & FHP', desc: 'Earn points for healthy spending. Redeem FHP for exclusive badges and UI perks.' },
                { icon: Users, color: 'text-indigo-400', title: 'Bill Splitter', desc: 'Easily calculate shared costs among friends, including tips, and share results.' },
                { icon: Wand2, color: 'text-pink-500', title: 'Image Lab', desc: 'Gemini-powered creative tool to stylize your receipt photos or generate related art.' }
              ].map((item, idx) => (
                <div key={idx} className="flex gap-4 group">
                  <div className={`w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700 ${item.color}`}>
                    <item.icon size={24} />
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 dark:text-white uppercase text-[10px] tracking-widest mb-1">{item.title}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-700 text-center">
               <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Powered by Google Gemini 2.5/3.0</p>
               <button onClick={() => setShowAbout(false)} className="w-full mt-4 py-4 bg-indigo-600 text-white font-black rounded-3xl shadow-lg active:scale-95 transition-transform">Close Guide</button>
            </div>
          </div>
        </div>
      )}

      {showHelpCenter && <HelpCenter onClose={() => setShowHelpCenter(false)} />}
      {showProfile && user && <ProfileManager user={user} onUpdate={setUser} onClose={() => setShowProfile(false)} />}

      {showReferral && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-6 animate-fade-in pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setShowReferral(false)}></div>
          <div className="bg-white dark:bg-slate-800 w-full max-w-md rounded-[40px] p-8 shadow-2xl relative overflow-hidden transform animate-slide-up text-center" onClick={e => e.stopPropagation()}>
            <div className="absolute top-0 right-0 p-8 opacity-5 text-indigo-500"><Gift size={140} /></div>
            <div className="w-20 h-20 bg-indigo-100 dark:bg-indigo-900/40 rounded-full flex items-center justify-center mx-auto mb-6 text-indigo-600 dark:text-indigo-400"><Gift size={40} className="animate-bounce-short" /></div>
            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2 uppercase tracking-tighter">Refer & Earn</h3>
            <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mb-8 leading-relaxed">Invite a friend to SpendWise AI! Get <span className="text-indigo-600 dark:text-indigo-400 font-black">200 FHP</span> instantly when they join using your link.</p>
            <div className="space-y-3">
              <button onClick={handleReferralShare} className="w-full py-5 bg-indigo-600 text-white font-black rounded-3xl shadow-xl shadow-indigo-100 dark:shadow-none flex items-center justify-center gap-3 active:scale-95 transition-transform"><Share2 size={20} />Share Referral Link</button>
              <button onClick={handleClaimReferralReward} className="w-full py-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 font-black rounded-3xl flex items-center justify-center gap-2 border border-emerald-100 dark:border-emerald-800 active:scale-95 transition-all"><Award size={18} />Claim Friend Reward (+200 FHP)</button>
              <button onClick={() => setShowReferral(false)} className="w-full py-3 text-slate-400 font-black text-[10px] uppercase tracking-widest">Close</button>
            </div>
          </div>
        </div>
      )}

      {showBudgetWarning && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 w-full max-sm rounded-[40px] p-8 shadow-2xl relative overflow-hidden text-center transform animate-slide-up">
            <div className="absolute top-0 right-0 p-8 opacity-5 text-red-500"><AlertTriangle size={140} /></div>
            <div className="w-20 h-20 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-6 text-red-600 dark:text-red-400"><AlertTriangle size={40} className="animate-pulse" /></div>
            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-3">Budget Alert!</h3>
            <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mb-8 leading-relaxed">You've utilized over <span className="text-red-600 dark:text-red-400 font-black">70%</span> of your {warningType === 'both' ? ' Weekly Budget and Travel Margin' : warningType === 'general' ? ' Weekly Budget' : ' Travel Margin'}. Slow down to stay on track! 💸</p>
            <button onClick={() => setShowBudgetWarning(false)} className="w-full py-4 bg-red-600 text-white font-black rounded-3xl shadow-xl shadow-red-100 dark:shadow-none active:scale-95 transition-transform">I'll Be Careful</button>
            <button onClick={() => { setShowBudgetWarning(false); setActiveTab(AppTab.ADVISOR); }} className="w-full mt-3 py-4 text-slate-500 dark:text-slate-400 font-black text-xs uppercase tracking-widest hover:text-indigo-600 transition-colors">Consult AI Advisor</button>
          </div>
        </div>
      )}

      {showLogReminder && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 w-full max-sm rounded-[40px] p-8 shadow-2xl relative overflow-hidden text-center transform animate-slide-up border-b-8 border-amber-500">
            <div className="w-20 h-20 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center mx-auto mb-6 text-amber-600 dark:text-amber-400"><CalendarClock size={40} /></div>
            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-3 uppercase tracking-tighter">Logging Gap!</h3>
            <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mb-8 leading-relaxed">It's been over <span className="text-amber-600 font-black">24 hours</span> since your last log. Regular tracking is the key to financial health!</p>
            <button onClick={() => { setShowLogReminder(false); setShowAddForm(true); }} className="w-full py-4 bg-amber-500 text-white font-black rounded-3xl shadow-xl shadow-amber-100 dark:shadow-none active:scale-95 transition-transform">Log an Expense now</button>
            <button onClick={() => setShowLogReminder(false)} className="w-full mt-3 py-2 text-[10px] text-slate-400 font-black uppercase tracking-widest">Maybe Later</button>
          </div>
        </div>
      )}

      {showVoiceLogger && isFeatureUnlocked('voice') && <VoiceLogger onProcessed={addExpense} onClose={() => setShowVoiceLogger(false)} currencySymbol={settings.currencySymbol} />}
      {showSplitter && isFeatureUnlocked('splitter') && <BillSplitter onClose={() => setShowSplitter(false)} currencySymbol={settings.currencySymbol} />}

      <header className="bg-white/40 dark:bg-slate-800/40 backdrop-blur-xl border-b border-white/20 dark:border-slate-700/50 sticky top-0 z-40 px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center space-x-2">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg"><LayoutDashboard className="text-white" size={24} /></div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight tracking-tight">SpendWise AI</h1>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">{t('home')}, {user.name} {countryConfig.flag}</p>
          </div>
        </div>
        <div className="flex items-center space-x-1 relative">
          <div className="relative" ref={notificationRef}>
            <button onClick={() => { setShowNotifications(!showNotifications); setShowMenu(false); }} className={`relative p-2 transition-colors ${showNotifications ? 'text-indigo-600' : 'text-slate-400 dark:text-slate-500 hover:text-indigo-600'}`}>
              <Bell size={24} />
              {unreadCount > 0 && <span className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-black rounded-full border-2 border-white dark:border-slate-800 flex items-center justify-center animate-bounce-short">{unreadCount}</span>}
            </button>
            {showNotifications && (
              <div className="absolute top-full right-0 mt-2 w-80 bg-white/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[32px] shadow-2xl border border-white/40 dark:border-slate-700/50 overflow-hidden z-[100] animate-slide-up origin-top-right">
                <div className="p-5 border-b border-slate-100 dark:border-slate-700/50 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50">
                  <h4 className="text-[10px] font-black text-slate-900 dark:text-white uppercase tracking-widest">Notifications</h4>
                  <div className="flex gap-2"><button onClick={markAllRead} className="text-[9px] font-black text-indigo-600 uppercase">Mark All Read</button><button onClick={clearAllNotifications} className="text-[9px] font-black text-red-500 uppercase">Clear All</button></div>
                </div>
                <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                  {notifications.length === 0 ? <div className="p-12 text-center"><div className="w-12 h-12 bg-slate-50 dark:bg-slate-900 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-300"><Bell size={20} /></div><p className="text-xs font-bold text-slate-400 uppercase tracking-widest">No notifications yet</p></div> : notifications.map(note => (
                    <div key={note.id} className={`p-4 border-b border-slate-50 dark:border-slate-700/30 flex gap-3 group relative hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors ${!note.isRead ? 'bg-indigo-50/30 dark:bg-indigo-900/10' : ''}`}>
                      <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${!note.isRead ? 'bg-indigo-600' : 'bg-transparent'}`}></div>
                      <div className="flex-1"><p className="text-xs font-bold text-slate-700 dark:text-slate-200 leading-relaxed pr-6">{note.text}</p><p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2">{format(note.timestamp, 'p, MMM d')}</p></div>
                      <button onClick={() => clearNotification(note.id)} className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all opacity-0 group-hover:opacity-100"><X size={12} /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="relative" ref={menuRef}>
            <button onClick={() => { setShowMenu(!showMenu); setShowNotifications(false); }} className={`p-2 transition-colors ${showMenu ? 'text-indigo-600' : 'text-slate-400 dark:text-slate-500 hover:text-indigo-600'}`}><Menu size={24} /></button>
            {showMenu && (
              <div className="absolute top-full right-0 mt-2 w-56 bg-white/80 dark:bg-slate-800/80 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/40 dark:border-slate-700/50 overflow-hidden z-50 animate-slide-up origin-top-right">
                <div className="p-4 border-b border-slate-100 dark:border-slate-700/50">
                  <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Quick Actions</p>
                  <div className="flex items-center gap-3 mt-2">
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 border border-slate-100 dark:border-slate-700">{user.profilePicture ? <img src={user.profilePicture} alt="Profile" className="w-full h-full object-cover" /> : <UserIcon size={14} />}</div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{user.name}</span>
                  </div>
                </div>
                <div className="p-2">
                  <button onClick={() => { setShowProfile(true); setShowMenu(false); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors text-slate-700 dark:text-slate-300"><UserIcon size={18} /><span className="text-xs font-black uppercase tracking-widest">My Profile</span></button>
                  <button onClick={() => { setShowReferral(true); setShowMenu(false); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors text-indigo-600 dark:text-indigo-400"><Gift size={18} /><span className="text-xs font-black uppercase tracking-widest">Refer & Earn</span></button>
                  <button onClick={() => { setShowAbout(true); setShowMenu(false); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors text-slate-700 dark:text-slate-300"><BookOpen size={18} /><span className="text-xs font-black uppercase tracking-widest">About App</span></button>
                  <button onClick={() => { setSettings(prev => ({ ...prev, theme: prev.theme === 'light' ? 'dark' : 'light' })); setShowMenu(false); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors text-slate-700 dark:text-slate-300">{settings.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}<span className="text-xs font-black uppercase tracking-widest">{settings.theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span></button>
                  <button onMouseDown={() => startPress('splitBill')} onMouseUp={endPress} onMouseLeave={endPress} onTouchStart={() => startPress('splitBill')} onTouchEnd={endPress} onClick={() => { if (isFeatureUnlocked('splitter')) { setShowSplitter(true); setShowMenu(false); } }} className={`w-full flex items-center justify-between p-3 rounded-2xl transition-colors ${isFeatureUnlocked('splitter') ? 'hover:bg-indigo-50 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300' : 'opacity-50 cursor-not-allowed text-slate-400'}`}><div className="flex items-center gap-3"><Users size={18} /><span className="text-xs font-black uppercase tracking-widest">Split Bill</span></div>{!isFeatureUnlocked('splitter') && <Lock size={14} />}</button>
                  <button onMouseDown={() => startPress('voiceLog')} onMouseUp={endPress} onMouseLeave={endPress} onTouchStart={() => startPress('voiceLog')} onTouchEnd={endPress} onClick={() => { if (isFeatureUnlocked('voice')) { setShowVoiceLogger(true); setShowMenu(false); } }} className={`w-full flex items-center justify-between p-3 rounded-2xl transition-colors ${isFeatureUnlocked('voice') ? 'hover:bg-indigo-50 dark:hover:bg-slate-700/50 text-slate-700 dark:text-slate-300' : 'opacity-50 cursor-not-allowed text-slate-400'}`}><div className="flex items-center gap-3"><Mic size={18} /><span className="text-xs font-black uppercase tracking-widest">Voice Log</span></div>{!isFeatureUnlocked('voice') && <Lock size={14} />}</button>
                  <button onClick={() => { setActiveTab(AppTab.SETTINGS); setShowMenu(false); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors text-slate-700 dark:text-slate-300"><SettingsIcon size={18} /><span className="text-xs font-black uppercase tracking-widest">Settings</span></button>
                  <button onClick={() => { setShowHelpCenter(true); setShowMenu(false); }} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors text-slate-700 dark:text-slate-300"><HelpCircle size={18} /><span className="text-xs font-black uppercase tracking-widest">Help Center</span></button>
                  <div className="h-px bg-slate-100 dark:bg-slate-700/50 my-2 mx-2"></div>
                  <button onClick={handleLogout} className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors text-red-500"><LogOut size={18} /><span className="text-xs font-black uppercase tracking-widest">Logout</span></button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4 relative z-10">
        {activeTab === AppTab.DASHBOARD && (
          <div className="mb-6 flex gap-3 overflow-x-auto pb-2 custom-scrollbar items-center">
            {isFeatureUnlocked('voice') && <button onClick={() => setShowVoiceLogger(true)} className="flex-shrink-0 flex items-center gap-2 bg-indigo-600 text-white px-4 py-3 rounded-2xl shadow-lg shadow-indigo-100 dark:shadow-none active:scale-95 transition-all"><Mic size={18} fill="white" /><span className="text-sm font-black whitespace-nowrap">{t('voiceLog')}</span></button>}
            <div className="flex gap-2">
              {[
                { label: 'Food', icon: Utensils, cat: 'Food' },
                { label: 'Cab', icon: Car, cat: 'Transport' },
                { label: 'Shopping', icon: ShoppingBag, cat: 'Shopping' },
                { label: 'Bill', icon: Zap, cat: 'Utilities' },
                { label: 'Split', icon: Users, cat: 'Split', action: () => setShowSplitter(true), hidden: !isFeatureUnlocked('splitter'), id: 'splitBill' },
              ].filter(a => !a.hidden).map(action => (
                <button key={action.label} onClick={() => action.action ? action.action() : (setNewExpense({ ...newExpense, category: action.cat }), setShowAddForm(true))} className="flex-shrink-0 flex items-center gap-2 bg-white/60 dark:bg-slate-800/60 backdrop-blur-md border border-white/50 dark:border-slate-700 px-4 py-3 rounded-2xl shadow-sm text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all font-bold text-sm whitespace-nowrap"><action.icon size={16} />{action.label}</button>
              ))}
            </div>
          </div>
        )}

        {activeTab === AppTab.DASHBOARD && <Dashboard expenses={expenses} subscriptions={subscriptions} settings={settings} stats={stats} viceGoal={viceGoal} onSkipVice={skipVice} onClaimDailyBonus={() => addPoints(50)} onNavigateToPlanner={() => setActiveTab(AppTab.PLANNER)} onNavigateToAdvisor={() => setActiveTab(AppTab.ADVISOR)} t={t} isAdvisorUnlocked={isFeatureUnlocked('advisor')} isPlannerUnlocked={isFeatureUnlocked('planner')} />}
        {activeTab === AppTab.PLANNER && isFeatureUnlocked('planner') && <Planner viceGoal={viceGoal} onUpdateViceGoal={setViceGoal} currencySymbol={settings.currencySymbol} t={t} />}
        {activeTab === AppTab.ADVISOR && isFeatureUnlocked('advisor') && <AffordabilityChecker expenses={expenses} subscriptions={subscriptions} settings={settings} t={t} />}
        {activeTab === AppTab.SCANNER && <BillScanner onExpensesExtracted={addMultipleExpenses} currencySymbol={settings.currencySymbol} />}
        {activeTab === AppTab.REWARDS && <Rewards stats={stats} onRedeem={redeemReward} t={t} />}
        {activeTab === AppTab.EDITOR && isFeatureUnlocked('editor') && <ImageEditor />}
        {activeTab === AppTab.TRAVEL && isFeatureUnlocked('travel') && <TravelManager expenses={expenses} settings={settings} onUpdateSettings={(newSett) => setSettings({...settings, ...newSett})} t={t} />}

        {activeTab === AppTab.HISTORY && (
          <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-xl rounded-3xl shadow-sm border border-white/50 dark:border-slate-700 overflow-hidden animate-slide-up">
            <div className="px-6 py-4 border-b border-white/50 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 flex justify-between items-center"><div className="flex items-center gap-2"><History size={18} className="text-indigo-600" /><h3 className="font-bold text-black dark:text-white uppercase tracking-widest text-xs">{t('ledger')}</h3></div><button onClick={handleDownloadPDF} className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md hover:bg-indigo-700 active:scale-95 transition-all"><Download size={14} />Export PDF</button></div>
            <div className="divide-y divide-slate-100 dark:divide-slate-700">{expenses.length === 0 ? <div className="p-12 text-center text-slate-400">No history found.</div> : expenses.map(exp => (
              <div key={exp.id} className="p-4 flex items-center justify-between hover:bg-white/40 dark:hover:bg-slate-700 transition-colors">
                <div className="flex items-center space-x-4"><div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-900/30 rounded-full flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-black uppercase text-xs">{exp.category[0]}</div><div><p className="font-bold text-black dark:text-white">{exp.description || exp.category}</p><p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">{format(parseISO(exp.date), 'MMM d, h:mm a')}</p></div></div>
                <p className="font-black text-black dark:text-white">-{settings.currencySymbol}{exp.amount.toLocaleString()}</p>
              </div>
            ))}</div>
          </div>
        )}

        {activeTab === AppTab.SETTINGS && (
          <div className="max-w-lg mx-auto space-y-6 pb-12">
            <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-xl p-8 rounded-3xl shadow-sm border border-white/50 dark:border-slate-700 space-y-6">
              <div className="flex items-center gap-3 mb-2"><SettingsIcon className="text-indigo-600 dark:text-indigo-400" /><h3 className="text-xl font-extrabold text-black dark:text-white">App Settings</h3></div>
              <div className="grid gap-6">
                <div><label className="flex items-center gap-2 text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-3">Appearance</label><div className="grid grid-cols-2 gap-3 p-1 bg-slate-50/50 dark:bg-slate-900 rounded-2xl"><button onClick={() => setSettings({ ...settings, theme: 'light' })} className={`flex items-center justify-center gap-2 py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${settings.theme === 'light' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><Sun size={16} />Light</button><button onClick={() => setSettings({ ...settings, theme: 'dark' })} className={`flex items-center justify-center gap-2 py-3 rounded-xl font-black text-xs uppercase tracking-widest transition-all ${settings.theme === 'dark' ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><Moon size={16} />Dark</button></div></div>
                <div><label className="flex items-center gap-2 text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-3">Background Mode</label><div className="grid grid-cols-2 gap-3 p-1 bg-slate-50/50 dark:bg-slate-900 rounded-2xl"><button onClick={() => setSettings({ ...settings, seasonalTheme: 'spring' })} className={`flex items-center justify-center gap-2 py-3 rounded-xl font-black text-[10px] uppercase tracking-tighter transition-all ${settings.seasonalTheme === 'spring' ? 'bg-white dark:bg-slate-800 text-pink-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><Flower2 size={16} />Spring</button><button onClick={() => setSettings({ ...settings, seasonalTheme: 'summer' })} className={`flex items-center justify-center gap-2 py-3 rounded-xl font-black text-[10px] uppercase tracking-tighter transition-all ${settings.seasonalTheme === 'summer' ? 'bg-white dark:bg-slate-800 text-amber-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><SunIcon size={16} />Summer</button><button onClick={() => setSettings({ ...settings, seasonalTheme: 'autumn' })} className={`flex items-center justify-center gap-2 py-3 rounded-xl font-black text-[10px] uppercase tracking-tighter transition-all ${settings.seasonalTheme === 'autumn' ? 'bg-white dark:bg-slate-800 text-orange-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><Leaf size={16} />Autumn</button><button onClick={() => setSettings({ ...settings, seasonalTheme: 'winter' })} className={`flex items-center justify-center gap-2 py-3 rounded-xl font-black text-[10px] uppercase tracking-tighter transition-all ${settings.seasonalTheme === 'winter' ? 'bg-white dark:bg-slate-800 text-indigo-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}><TreePine size={16} />Winter</button></div></div>
                <div><label className="flex items-center gap-2 text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-2"><Zap size={14} className="text-amber-500" />Weekly Expense Limit ({settings.currencySymbol})</label><input type="number" value={settings.weeklyLimit} onChange={(e) => setSettings({...settings, weeklyLimit: Number(e.target.value)})} className="w-full p-4 bg-slate-50/50 dark:bg-slate-900 rounded-2xl text-black dark:text-white font-bold outline-none ring-1 ring-white/30 dark:ring-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all" /></div>
                <div><label className="flex items-center gap-2 text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-2"><Plane size={14} className="text-blue-500" />Weekly Travel Margin ({settings.currencySymbol})</label><input type="number" value={settings.travelWeeklyLimit} onChange={(e) => setSettings({...settings, travelWeeklyLimit: Number(e.target.value)})} className="w-full p-4 bg-slate-50/50 dark:bg-slate-900 rounded-2xl text-black dark:text-white font-bold outline-none ring-1 ring-white/30 dark:ring-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all" /></div>
                <div><label className="flex items-center gap-2 text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-2"><Wallet size={14} className="text-emerald-500" />{t('monthlyIncome')} ({settings.currencySymbol})</label><input type="number" value={settings.monthlyIncome} onChange={(e) => setSettings({...settings, monthlyIncome: Number(e.target.value)})} className="w-full p-4 bg-slate-50/50 dark:bg-slate-900 rounded-2xl text-black dark:text-white font-bold outline-none ring-1 ring-white/30 dark:ring-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all" /></div>
              </div>
            </div>
            <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-xl p-6 rounded-3xl shadow-sm border border-white/50 dark:border-slate-700 space-y-4">
              <h4 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest px-1">Session Control</h4>
              <button onClick={handleLogout} className="w-full py-4 bg-slate-50/50 dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 font-bold rounded-2xl border border-white/20 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-all active:scale-95"><LogOut size={18} />Log Out</button>
              <button onClick={handleReset} className="w-full py-4 text-red-500 font-bold border border-red-50 dark:border-red-900/30 rounded-2xl hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center gap-2 transition-all active:scale-95"><Trash2 size={18} />Reset Data & Clear Storage</button>
            </div>
          </div>
        )}
      </main>

      <button onClick={() => setShowAddForm(true)} className="fixed bottom-24 right-6 w-16 h-16 bg-indigo-600 text-white rounded-3xl shadow-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all z-40 border-4 border-white/50 dark:border-slate-900"><Plus size={32} /></button>

      <nav className="fixed bottom-0 left-0 right-0 bg-white/60 dark:bg-slate-800/60 backdrop-blur-xl border-t border-white/20 dark:border-slate-700 px-2 py-2 flex justify-around items-center z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <NavButton tab={AppTab.DASHBOARD} icon={LayoutDashboard} labelKey="home" />
        <NavButton tab={AppTab.ADVISOR} icon={BrainCircuit} labelKey="advisor" />
        <NavButton tab={AppTab.TRAVEL} icon={Plane} customLabel="Travel" />
        <NavButton tab={AppTab.REWARDS} icon={Award} labelKey="rewards" />
        <NavButton tab={AppTab.HISTORY} icon={History} labelKey="ledger" />
        <NavButton tab={AppTab.PLANNER} icon={CalendarDays} labelKey="plan" />
        <NavButton tab={AppTab.SCANNER} icon={Scan} labelKey="ocr" />
        <NavButton tab={AppTab.SETTINGS} icon={SettingsIcon} labelKey="prefs" />
      </nav>

      {showAddForm && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-md z-[60] flex items-end sm:items-center justify-center p-4">
          <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-2xl w-full max-w-md rounded-t-[40px] sm:rounded-[40px] p-8 shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center mb-6"><h3 className="text-2xl font-black text-black dark:text-white">{t('logExpense')}</h3><button onClick={() => setShowAddForm(false)} className="text-slate-400 dark:text-slate-500 font-bold uppercase text-xs">Close</button></div>
            <form onSubmit={(e) => { e.preventDefault(); addExpense(newExpense); }} className="space-y-4">
              <input required type="number" placeholder={`${settings.currencySymbol} Amount`} value={newExpense.amount || ''} onChange={(e) => setNewExpense({...newExpense, amount: Number(e.target.value)})} className="w-full p-6 bg-white/50 dark:bg-slate-900 rounded-3xl border-none ring-1 ring-white/40 dark:ring-slate-700 focus:ring-4 focus:ring-indigo-500/20 text-3xl font-black text-black dark:text-white text-center" />
              <select value={newExpense.category} onChange={(e) => setNewExpense({...newExpense, category: e.target.value})} className="w-full p-4 bg-white/50 dark:bg-slate-900 rounded-2xl text-black dark:text-white font-bold outline-none ring-1 ring-white/40 dark:ring-slate-700">{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select>
              <input type="text" placeholder="Note" value={newExpense.description} onChange={(e) => setNewExpense({...newExpense, description: e.target.value})} className="w-full p-4 bg-white/50 dark:bg-slate-900 rounded-2xl text-black dark:text-white font-bold outline-none ring-1 ring-white/40 dark:ring-slate-700" />
              <button className="w-full py-5 bg-indigo-600 text-white font-black rounded-3xl shadow-xl shadow-indigo-100 dark:shadow-none mt-4 active:scale-95 transition-transform">{t('logExpense')}</button>
            </form>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar { height: 4px; width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: #334155; }
        @keyframes slide-up { from { transform: translateY(100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .animate-slide-up { animation: slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        .animate-fade-in { animation: fade-in 0.2s ease-out; }
        @keyframes bounce-short { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        .animate-bounce-short { animation: bounce-short 1s ease-in-out; }
        @keyframes pulse-short { 0%, 100% { opacity: 1; } 50% { opacity: 0.8; } }
        .animate-pulse-short { animation: pulse-short 2s ease-in-out infinite; }
        .seasonal-item { position: absolute; top: -30px; animation-name: seasonal-fall; animation-timing-function: linear; animation-iteration-count: infinite; display: flex; align-items: center; justify-content: center; }
        .seasonal-item.snowflake { background-color: white; border-radius: 50%; }
        @keyframes seasonal-fall { 0% { transform: translateY(-10vh) rotate(0deg); } 100% { transform: translateY(110vh) rotate(360deg); } }
      `}} />
    </div>
  );
};

export default App;
