import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Megaphone,
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../context/AuthContext";
import { notificationsStorage } from "../../utils/notificationsStorage";
import settingsStorage from "../../utils/settingsStorage";

function TopNavbar({
  searchValue = "",
  onSearchChange,
  searchPlaceholder = "Search Transactions",
  showSearch = true,
  onNavigateToSale,
  onNavigateToPurchase,
  onNavigateToSettings,
  showAddSale = true,
  showAddPurchase = true,
  showQuickAdd = true,
  showMore = true,
  saleLabel = "Add Sale",
  purchaseLabel = "Add Purchase",
  rightActions,
  className = ""
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("ALL"); // ALL | UNREAD | ALERTS | FEATURES
  const [notifications, setNotifications] = useState(() => notificationsStorage.getAll());
  const [showNotificationToast, setShowNotificationToast] = useState("");
  
  // Modals for notification actions
  const [isRepeatModalOpen, setIsRepeatModalOpen] = useState(false);
  const [isIrnModalOpen, setIsIrnModalOpen] = useState(false);
  const [selectedIrnData, setSelectedIrnData] = useState(null);
  // Firm setting (Settings ▸ Transaction ▸ Repeat Invoices); follows the active firm.
  const [repeatInvoicesEnabled, setRepeatInvoicesEnabled] = useState(() => !!settingsStorage.getSetting("repeatInvoices", false));

  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  const auth = useAuth();
  const isReadOnly = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);
  const readOnlyTooltip = "Your subscription has expired. Renew your plan to perform this action.";

  const canAddSale = auth?.hasMenuAccess ? (auth.hasMenuAccess('sale.create-sale') || auth.hasMenuAccess('sale.sale-invoices')) : true;
  const canAddPurchase = auth?.hasMenuAccess ? (auth.hasMenuAccess('purchase.purchase-bills')) : true;
  const effectiveShowAddSale = showAddSale && canAddSale;
  const effectiveShowAddPurchase = showAddPurchase && canAddPurchase;

  // Sync notifications with storage
  useEffect(() => {
    const handleUpdate = () => {
      setNotifications(notificationsStorage.getAll());
    };
    window.addEventListener(notificationsStorage.EVENT_NAME, handleUpdate);
    return () => window.removeEventListener(notificationsStorage.EVENT_NAME, handleUpdate);
  }, []);

  // Listen for repeat invoices setting updates from other views
  useEffect(() => {
    const handleRepeatChanged = (e) => {
      if (typeof e.detail === "boolean") {
        setRepeatInvoicesEnabled(e.detail);
      }
    };
    window.addEventListener("taxzilla_repeat_invoices_changed", handleRepeatChanged);
    const unsubscribe = settingsStorage.subscribe((s) => setRepeatInvoicesEnabled(!!s?.repeatInvoices));
    return () => {
      window.removeEventListener("taxzilla_repeat_invoices_changed", handleRepeatChanged);
      unsubscribe();
    };
  }, []);

  const triggerToast = (msg, type = 'info') => {
    if (window.taxzillaNotify) {
      if (type === 'success' || msg.toLowerCase().includes('success') || msg.toLowerCase().includes('copied')) {
        window.taxzillaNotify.success(msg);
      } else if (type === 'error' || msg.toLowerCase().includes('fail') || msg.toLowerCase().includes('error')) {
        window.taxzillaNotify.error(msg);
      } else {
        window.taxzillaNotify.info(msg);
      }
    } else {
      setShowNotificationToast(msg);
      setTimeout(() => setShowNotificationToast(""), 3500);
    }
  };

  // Close 3-dots menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isMenuOpen]);

  const handleOpenSettings = (tabName = "GENERAL") => {
    setIsMenuOpen(false);
    try {
      sessionStorage.setItem("taxzilla_active_settings_tab", tabName);
      window.dispatchEvent(new CustomEvent("taxzilla_set_settings_tab", { detail: tabName }));
    } catch {}
    if (typeof onNavigateToSettings === "function") {
      onNavigateToSettings();
    }
    window.dispatchEvent(new CustomEvent("taxzilla_navigate", { detail: "settings" }));
  };

  const handleOpenNotifications = () => {
    setIsMenuOpen(false);
    setIsNotificationOpen(true);
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (activeTab === "UNREAD") return notifications.filter((n) => !n.isRead);
    if (activeTab === "ALERTS") return notifications.filter((n) => n.type === "alert" || n.type === "warning");
    if (activeTab === "FEATURES") return notifications.filter((n) => n.type === "announcement" || n.category === "Features");
    return notifications;
  }, [notifications, activeTab]);

  const alertsCount = useMemo(
    () => notifications.filter((n) => n.type === "alert" || n.type === "warning").length,
    [notifications]
  );

  const featuresCount = useMemo(
    () => notifications.filter((n) => n.type === "announcement" || n.category === "Features").length,
    [notifications]
  );

  // Toggle Repeat Invoices setting
  const handleToggleRepeatInvoices = () => {
    const nextVal = !repeatInvoicesEnabled;
    setRepeatInvoicesEnabled(nextVal);
    try {
      sessionStorage.setItem("taxzilla_repeat_invoices_enabled", nextVal ? "true" : "false");
      window.dispatchEvent(new CustomEvent("taxzilla_repeat_invoices_changed", { detail: nextVal }));
    } catch {}
    triggerToast(nextVal ? "Repeat Invoices activated in System Settings!" : "Repeat Invoices disabled.");
  };

  // Handle action clicks inside notifications
  const handleActionClick = (notif, action) => {
    notificationsStorage.markAsRead(notif.id);

    if (action.id === "details") {
      setIsRepeatModalOpen(true);
    } else if (action.id === "explore_repeat") {
      try {
        sessionStorage.setItem("taxzilla_repeat_invoices_enabled", "true");
        window.dispatchEvent(new CustomEvent("taxzilla_repeat_invoices_changed", { detail: true }));
        sessionStorage.setItem("taxzilla_active_settings_tab", "TRANSACTION");
      } catch {}
      setIsNotificationOpen(false);
      triggerToast("Repeat Invoices enabled! Navigating to Transaction Settings...");
      window.dispatchEvent(new CustomEvent("taxzilla_navigate", { detail: "settings" }));
    } else if (action.id === "send_reminder") {
      triggerToast(`Payment reminder with UPI link sent to ${action.party} (${action.phone}) via WhatsApp!`);
    } else if (action.id === "view_irn") {
      setSelectedIrnData({
        invoiceNo: action.invoiceNo || "INV-323",
        irn: "4f8992a7f5a89e924c5b364db621a69d80d28591ef5284fa6e812b18972e12a",
        ackNo: "112458920192",
        ackDate: "21/10/2026 11:30:15 AM",
        party: "Cash Sale",
        amount: "₹ 6,231.00"
      });
      setIsIrnModalOpen(true);
    } else if (action.target) {
      setIsNotificationOpen(false);
      window.dispatchEvent(new CustomEvent("taxzilla_navigate", { detail: action.target }));
    }
  };

  return (
    <div className={`no-print flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 bg-white px-3 sm:px-6 py-2 sm:py-2.5 border-b border-slate-200 shadow-2xs sticky top-0 z-39 shrink-0 ${className}`}>
      {showSearch ? (
        <div className="relative w-full sm:w-64 md:w-80 max-w-md order-2 sm:order-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchValue}
            onChange={onSearchChange || (() => {})}
            readOnly={!onSearchChange}
            placeholder={searchPlaceholder}
            className="w-full bg-slate-50 border border-slate-200 rounded-full pl-9 pr-4 py-1.5 text-xs text-slate-700 outline-none focus:border-[#753c8d] focus:bg-white focus:ring-2 focus:ring-[#753c8d]/20 transition"
          />
        </div>
      ) : (
        <div />
      )}

      <div className="flex items-center gap-1.5 sm:gap-2 ml-auto sm:ml-0 order-1 sm:order-2 shrink-0">
        {rightActions}

        {effectiveShowAddSale && (
          <button
            type="button"
            disabled={isReadOnly}
            title={isReadOnly ? readOnlyTooltip : undefined}
            onClick={(e) => {
              if (isReadOnly) {
                e.preventDefault();
                e.stopPropagation();
                window.dispatchEvent(
                  new CustomEvent('taxzilla:show_read_only_alert', {
                    detail: { message: readOnlyTooltip },
                  })
                );
                return;
              }
              if (typeof onNavigateToSale === 'function') onNavigateToSale();
            }}
            className={`flex items-center gap-1.5 bg-[var(--brand-purple-bg)] border border-theme-purple text-theme-purple-dark hover:bg-[#f7e1ff]
            font-bold text-xs px-2.5 sm:px-3.5 py-1.5 rounded-full transition shadow-2xs ${
              isReadOnly
                ? 'opacity-50 cursor-not-allowed hover:bg-[var(--brand-purple-bg)] filter grayscale-[25%]'
                : 'cursor-pointer'
            }`}
          > 
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span className="hidden sm:inline">{saleLabel}</span>
            <span className="sm:hidden">Sale</span>
          </button>
        )}

        {effectiveShowAddPurchase && (
          <button
            type="button"
            disabled={isReadOnly}
            title={isReadOnly ? readOnlyTooltip : undefined}
            onClick={(e) => {
              if (isReadOnly) {
                e.preventDefault();
                e.stopPropagation();
                window.dispatchEvent(
                  new CustomEvent('taxzilla:show_read_only_alert', {
                    detail: { message: readOnlyTooltip },
                  })
                );
                return;
              }
              if (typeof onNavigateToPurchase === 'function') onNavigateToPurchase();
            }}
            className={`flex items-center gap-1.5 bg-[#f4faed] border border-[#85c041]/30 text-[#85c041] hover:bg-[#e6f4d5] font-semibold text-xs px-2.5 sm:px-3.5 py-1.5 rounded-full transition ${
              isReadOnly
                ? 'opacity-50 cursor-not-allowed hover:bg-[#f4faed] filter grayscale-[25%]'
                : 'cursor-pointer'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{purchaseLabel}</span>
            <span className="sm:hidden">Purchase</span>
          </button>
        )}


        {/* 3-Dots Action Button & Dropdown */}
        {showMore && (
          <div className="relative">
            <button
              ref={buttonRef}
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className={`p-1.5 text-slate-500 hover:text-slate-700 rounded-lg transition cursor-pointer ${
                isMenuOpen ? "bg-slate-100 text-slate-900" : "hover:bg-slate-100"
              }`}
              title="More Actions"
            >
              <MoreVertical className="w-4 h-4 stroke-[2.2]" />
            </button>

            {/* Dropdown Menu */}
            {isMenuOpen && (
              <div
                ref={menuRef}
                className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs font-sans animate-in fade-in zoom-in-95 duration-150"
              >
                <button
                  type="button"
                  onClick={handleOpenNotifications}
                  className="w-full text-left px-4 py-2.5 flex items-center justify-between text-slate-700 hover:bg-slate-50 font-medium transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Bell className="w-4 h-4 text-slate-500" />
                    <span>Notifications</span>
                  </div>
                  {unreadCount > 0 && (
                    <span className="bg-[#753c8d]/10 text-[#753c8d] text-[11px] font-bold px-1.5 py-0.2 rounded-full">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenSettings("GENERAL")}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-3 text-slate-700 hover:bg-slate-50 font-medium transition cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-slate-500" />
                  <span>Settings</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---------------------------------------------------- */}
      {/* 1. Main Notifications Modal (Mounted via Portal).    */}
      {/* ---------------------------------------------------- */}
      {isNotificationOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[999999] bg-slate-900/40 backdrop-blur-[2px] flex items-start justify-center pt-16 sm:pt-20 p-4 animate-in fade-in duration-150"
            onClick={() => setIsNotificationOpen(false)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-white sticky top-0 z-10 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-purple-50 text-[#753c8d] flex items-center justify-center font-bold">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Notifications
                    </h3>
                    {unreadCount > 0 ? (
                      <span className="bg-rose-100 text-rose-700 text-[11px] font-bold px-2 py-0.5 rounded-full">
                        {unreadCount} unread
                      </span>
                    ) : (
                      <span className="bg-slate-100 text-slate-500 text-[11px] font-semibold px-2 py-0.5 rounded-full">
                        All read
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        notificationsStorage.markAllAsRead();
                        triggerToast("All notifications marked as read");
                      }}
                      className="flex items-center gap-1 text-xs text-slate-600 hover:text-[#753c8d] px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer font-medium"
                      title="Mark all as read"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-slate-500" />
                      <span className="hidden sm:inline">Mark read</span>
                    </button>
                  )}

                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        notificationsStorage.clearAll();
                        triggerToast("All notifications cleared");
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-full hover:bg-slate-100 transition cursor-pointer"
                      title="Clear all notifications"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsNotificationOpen(false)}
                    className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Tabs for Fast Filtering */}
              <div className="flex items-center gap-1 px-6 pt-3 pb-2 border-b border-slate-100 bg-slate-50/70 text-xs font-semibold shrink-0 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab("ALL")}
                  className={`px-3 py-1.5 rounded-full transition cursor-pointer ${
                    activeTab === "ALL"
                      ? "bg-white text-[#753c8d] shadow-2xs border border-purple-200"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  All ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("UNREAD")}
                  className={`px-3 py-1.5 rounded-full transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === "UNREAD"
                      ? "bg-white text-[#753c8d] shadow-2xs border border-purple-200"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <span>Unread</span>
                  {unreadCount > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                      {unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("ALERTS")}
                  className={`px-3 py-1.5 rounded-full transition cursor-pointer ${
                    activeTab === "ALERTS"
                      ? "bg-white text-[#753c8d] shadow-2xs border border-purple-200"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Alerts ({alertsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("FEATURES")}
                  className={`px-3 py-1.5 rounded-full transition cursor-pointer ${
                    activeTab === "FEATURES"
                      ? "bg-white text-[#753c8d] shadow-2xs border border-purple-200"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Features ({featuresCount})
                </button>
              </div>

              {/* Notifications List */}
              <div className="p-6 overflow-y-auto space-y-3.5 flex-1">
                {filteredNotifications.length > 0 ? (
                  filteredNotifications.map((notif) => {
                    // Pick Icon
                    let IconComponent = Megaphone;
                    let iconBg = "bg-sky-100 text-sky-600";
                    if (notif.icon === "clock") {
                      IconComponent = Clock;
                      iconBg = "bg-amber-100 text-amber-600";
                    } else if (notif.icon === "warning") {
                      IconComponent = AlertTriangle;
                      iconBg = "bg-rose-100 text-rose-600";
                    } else if (notif.icon === "check") {
                      IconComponent = CheckCircle2;
                      iconBg = "bg-emerald-100 text-emerald-600";
                    }

                    return (
                      <div
                        key={notif.id}
                        onClick={() => {
                          if (!notif.isRead) {
                            notificationsStorage.markAsRead(notif.id);
                          }
                        }}
                        className={`flex items-start gap-4 p-4 rounded-xl border transition relative ${
                          notif.isRead
                            ? "bg-white border-slate-100 hover:border-slate-200 shadow-2xs"
                            : "bg-purple-50/30 border-purple-100 hover:border-purple-200 shadow-xs"
                        }`}
                      >
                        {/* Icon badge */}
                        <div className={`w-11 h-11 rounded-full ${iconBg} flex items-center justify-center shrink-0`}>
                          <IconComponent className="w-5 h-5" />
                        </div>

                        <div className="flex-1 space-y-1.5 pr-6">
                          {/* Top Row: Category & Unread Indicator */}
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                              {notif.category || "Update"}
                            </span>
                            {!notif.isRead && (
                              <span className="w-2 h-2 rounded-full bg-theme-green-subtle" title="Unread" />
                            )}
                          </div>

                          {/* Title */}
                          <h4 className="text-sm font-bold text-slate-900 leading-snug">
                            {notif.title}
                          </h4>

                          {/* Message */}
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {notif.message}
                          </p>

                          {/* Timestamp */}
                          <div className="text-[11px] text-slate-400 font-medium pt-0.5">
                            {notif.timestamp}
                          </div>

                          {/* Action Buttons */}
                          {notif.actions && notif.actions.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2.5 pt-2.5">
                              {notif.actions.map((act) => {
                                const isPrimary = act.variant === "primary";
                                return (
                                  <button
                                    key={act.label}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleActionClick(notif, act);
                                    }}
                                    className={`px-3.5 py-1.5 rounded-full font-bold text-xs transition cursor-pointer flex items-center gap-1.5 ${
                                      isPrimary
                                        ? "bg-theme-purple hover:bg-theme-purple-dark text-white shadow-2xs"
                                        : "border border-slate-300 text-slate-700 hover:bg-slate-50"
                                    }`}
                                  >
                                    {act.id === "send_reminder" && <Send className="w-3 h-3" />}
                                    <span>{act.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Dismiss (X) Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            notificationsStorage.dismiss(notif.id);
                            triggerToast("Notification dismissed");
                          }}
                          className="absolute top-3.5 right-3.5 text-slate-300 hover:text-slate-600 transition cursor-pointer p-1 rounded-full hover:bg-slate-100"
                          title="Dismiss"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-xs text-slate-500 space-y-3">
                    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                      <Bell className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-800 text-sm">All caught up!</p>
                      <p className="text-slate-400 text-xs mt-0.5">No notifications in this view.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        notificationsStorage.resetDefaults();
                        triggerToast("Sample notifications restored");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#753c8d] bg-purple-50 hover:bg-purple-100 transition cursor-pointer mt-2"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restore sample notifications</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ---------------------------------------------------- */}
      {/* 2. Repeat Invoice Details & Setup Modal */}
      {/* ---------------------------------------------------- */}
      {isRepeatModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000000] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setIsRepeatModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Repeat Invoice Automation
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Automate recurring client billing on your schedule
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRepeatModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                {/* Highlights */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-purple-50/50 border border-purple-100 rounded-xl space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-[#753c8d]">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Cadence</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      Set weekly, monthly, or quarterly auto-invoicing.
                    </p>
                  </div>

                  <div className="p-3 bg-sky-50/50 border border-sky-100 rounded-xl space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-sky-700">
                      <Check className="w-3.5 h-3.5" />
                      <span>Zero Errors</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      Preserves line items, tax slabs, and payment terms.
                    </p>
                  </div>

                  <div className="p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-700">
                      <Send className="w-3.5 h-3.5" />
                      <span>Auto-Send</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      Dispatches PDF invoices to WhatsApp & Email.
                    </p>
                  </div>
                </div>

                {/* Live Feature Toggle */}
                <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <h5 className="font-bold text-slate-800 text-xs">
                      Feature Status in System Settings
                    </h5>
                    <p className="text-[11px] text-slate-500">
                      {repeatInvoicesEnabled
                        ? "Repeat Invoices is currently ENABLED in Transaction Settings."
                        : "Enable this switch to start scheduling recurring bills."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleRepeatInvoices}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      repeatInvoicesEnabled
                        ? "bg-emerald-600 text-white shadow-2xs hover:bg-emerald-700"
                        : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                    }`}
                  >
                    {repeatInvoicesEnabled ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-3" />
                        <span>Enabled</span>
                      </>
                    ) : (
                      <span>Enable Now</span>
                    )}
                  </button>
                </div>
              </div>

              <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsRepeatModalOpen(false)}
                  className="px-4 py-1.5 rounded-full border border-slate-300 text-slate-700 hover:bg-white text-xs font-semibold transition cursor-pointer"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsRepeatModalOpen(false);
                    setIsNotificationOpen(false);
                    handleOpenSettings("TRANSACTION");
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#753c8d] text-white hover:bg-[#632d78] text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Configure in Transaction Settings</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ---------------------------------------------------- */}
      {/* 3. e-Invoice IRN Details Modal */}
      {/* ---------------------------------------------------- */}
      {isIrnModalOpen &&
        selectedIrnData &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000000] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setIsIrnModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-emerald-50/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Government e-Invoice Verified
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Invoice: {selectedIrnData.invoiceNo}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsIrnModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-3.5 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 text-[11px] font-semibold uppercase">IRN Hash:</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedIrnData.irn);
                        triggerToast("IRN copied to clipboard!");
                      }}
                      className="text-[#753c8d] hover:underline flex items-center gap-1 font-semibold text-[11px] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy IRN</span>
                    </button>
                  </div>
                  <p className="font-mono text-[10px] text-slate-800 break-all select-all bg-white p-2 rounded border border-slate-200">
                    {selectedIrnData.irn}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-slate-700">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Ack Number</span>
                    <span className="font-semibold">{selectedIrnData.ackNo}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">Party & Total</span>
                    <span className="font-semibold">{selectedIrnData.party} · {selectedIrnData.amount}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-2.5 bg-emerald-50 text-emerald-800 rounded-lg text-[11px] font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Digitally signed QR code generated and saved to voucher history.</span>
                </div>
              </div>

              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsIrnModalOpen(false)}
                  className="px-4 py-1.5 rounded-full border border-slate-300 text-slate-700 hover:bg-white text-xs font-semibold transition cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsIrnModalOpen(false);
                    setIsNotificationOpen(false);
                    window.dispatchEvent(new CustomEvent("taxzilla_navigate", { detail: "/sale-invoices" }));
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#753c8d] text-white hover:bg-[#632d78] text-xs font-bold transition cursor-pointer"
                >
                  Open Sale Invoices
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ---------------------------------------------------- */}
      {/* 4. Global Action Toast (Mounted via Portal) */}
      {/* ---------------------------------------------------- */}
      {showNotificationToast &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed bottom-6 right-6 z-[1000001] bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150 border border-slate-700">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>{showNotificationToast}</span>
          </div>,
          document.body
        )}
    </div>
  );
}

export default TopNavbar;