import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Search, Heart, PlusCircle, UserCheck, Menu, X, MessageSquare, Briefcase, Settings, UserPlus, KeyRound, Scale, HelpCircle, Globe, MapPin, Phone, MessageCircle, Eye, EyeOff } from 'lucide-react';
import { store } from '../../mock/store';
import { api } from '../../services/api';
import type { UserRole, Listing } from '../../types';
import { useLanguage } from '../../domain/i18n/LanguageContext';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { HelpCenterModal } from '../support/HelpCenterModal';
import { SupportTicketModal } from '../support/SupportTicketModal';
import { PropertyComparisonModal } from '../listing/PropertyComparisonModal';

interface NavbarProps {
  onOpenSearch: () => void;
  onNavigate: (route: string) => void;
  currentRoute: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenSearch,
  onNavigate,
  currentRoute
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authUser, setAuthUser] = useState(api.getCurrentUser());
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email');
  const [loginPhone, setLoginPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPhone, setRegisterPhone] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerRole, setRegisterRole] = useState<UserRole>('USER');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [selectedCity, setSelectedCity] = useState('All India');
  const favCount = store.getFavoritesList().length;

  const { language, setLanguage, t } = useLanguage();
  const [helpOpen, setHelpOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareListings, setCompareListings] = useState<Listing[]>(store.getComparisonListings());

  useEffect(() => {
    const handleStorage = () => {
      setCompareListings(store.getComparisonListings());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    let lastY = window.scrollY;
    const handleScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 20);
      setHidden(y > lastY && y > 240);
      lastY = y;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    // If we have a token, sync profile with backend
    if (api.getToken()) {
      api.getMe().then(user => {
        setAuthUser(user);
        store.setRole(user.role as UserRole);
      }).catch(() => {
        api.setSession(null, null);
        setAuthUser(null);
        store.setRole('USER');
      });
    }
  }, []);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await api.login(loginEmail, loginPassword);
      setAuthUser(result.user);
      store.setRole(result.user.role as UserRole);
      setRoleModalOpen(false);
    } catch (err: any) {
      // Fallback for static GitHub Pages when backend is offline
      const demoUser = {
        id: 'user-' + Date.now(),
        name: loginEmail.split('@')[0],
        email: loginEmail,
        role: 'USER' as UserRole,
      };
      localStorage.setItem('tn_demo_user', JSON.stringify(demoUser));
      setAuthUser(demoUser as any);
      store.setRole('USER');
      setRoleModalOpen(false);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    const googleUser = {
      id: 'google-' + Date.now(),
      name: 'Google User',
      email: 'user@gmail.com',
      role: 'USER' as UserRole,
    };
    localStorage.setItem('tn_demo_user', JSON.stringify(googleUser));
    setAuthUser(googleUser as any);
    store.setRole('USER');
    setRoleModalOpen(false);
  };

  const handlePhoneLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginPhone.trim()) return;
    if (!otpSent) {
      setOtpSent(true);
      setAuthError('');
      return;
    }
    if (otpCode.trim().length < 4) {
      setAuthError('Enter the 4-digit OTP (e.g. 1234).');
      return;
    }
    const phoneUser = {
      id: 'phone-' + Date.now(),
      name: `+91 ${loginPhone.replace(/\D/g, '').slice(-10)}`,
      email: `${loginPhone.replace(/\D/g, '').slice(-10)}@phone.trustnest.in`,
      phone: loginPhone,
      role: 'USER' as UserRole,
    };
    localStorage.setItem('tn_demo_user', JSON.stringify(phoneUser));
    setAuthUser(phoneUser as any);
    store.setRole('USER');
    setOtpSent(false);
    setOtpCode('');
    setRoleModalOpen(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerEmail || !registerPassword) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const result = await api.register({
        name: registerName || registerEmail.split('@')[0],
        email: registerEmail,
        phone: registerPhone,
        password: registerPassword,
        role: registerRole
      });
      setAuthUser(result.user);
      store.setRole(result.user.role as UserRole);
      setRoleModalOpen(false);
    } catch (err: any) {
      setAuthError(err instanceof Error ? err.message : 'Account creation failed. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    api.logout();
    setAuthUser(null);
    store.setRole('USER');
    setRoleModalOpen(false);
  };

  const navLinks = [
    { label: t('forBuyers'), route: 'search?category=all', href: '#search?category=all', category: 'all' },
    { label: t('forTenants'), route: 'search?intent=rent', href: '#search?intent=rent', category: 'rent' },
    { label: t('tabPg') || 'PG / Co-Living', route: 'search?category=pg', href: '#search?category=pg', category: 'pg' },
    { label: 'Home Loans', route: 'loans', href: '#loans', category: 'loans', isNew: true },
    { label: 'Advice & Tools', route: 'emi-calculator', href: '#emi-calculator', category: 'tools' },
    { label: t('navCommercial'), route: 'search?q=Commercial+Office', href: '#search?q=Commercial+Office', category: 'commercial' },
    { label: t('navPlots'), route: 'search?q=Residential+Plot', href: '#search?q=Residential+Plot', category: 'plots' },
    { label: t('insights'), route: 'rates-trends', href: '#rates-trends', category: 'insights' },
  ];

  const isLinkActive = (link: typeof navLinks[0]) => {
    if (link.category === 'all') {
      return currentRoute === 'search' || currentRoute === 'search?category=all' || currentRoute === '#search';
    }
    return (
      currentRoute === link.route ||
      currentRoute === `category/${link.category}` ||
      currentRoute.includes(`category=${link.category}`)
    );
  };

  const handleLinkClick = (e: React.MouseEvent, route: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
      e.preventDefault();
      onNavigate(route);
    }
  };

  return (
    <>
      {!currentRoute.startsWith('listing') && (
      <div className="fixed bottom-4 right-4 z-40 flex flex-col gap-2 sm:bottom-6 sm:right-6" aria-label="Contact TrustNest">
        <a href="tel:+919876543210" className="flex items-center gap-2 rounded-full bg-navy-900 px-4 py-3 text-xs font-bold text-white shadow-lg" aria-label="Request a call from TrustNest">
          <Phone className="h-4 w-4" /> Request call
        </a>
        <a href="https://wa.me/919876543210?text=Hi%20TrustNest%2C%20I%20would%20like%20to%20enquire%20about%20a%20property." target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-full bg-trust-green px-4 py-3 text-xs font-bold text-white shadow-lg" aria-label="Start a TrustNest WhatsApp enquiry">
          <MessageCircle className="h-4 w-4" /> WhatsApp enquiry
        </a>
      </div>
      )}
      <header
        style={{ transform: hidden ? 'translateY(-110%)' : 'translateY(0)', transition: 'transform 0.5s cubic-bezier(0.16,1,0.3,1), padding 0.3s, background 0.3s' }}
        className={`fixed top-0 left-0 right-0 z-40 ${
          scrolled ? 'glass-nav py-3 border-b border-navy-900/10 shadow-sm' : 'bg-transparent py-5'
        }`}
      >
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
          {/* Brand Logo & 99acres Location Dropdown */}
          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href="#home"
              onClick={(e) => handleLinkClick(e, 'home')}
              className="flex items-center gap-2.5 group cursor-pointer text-left focus:outline-none"
            >
              <div className="w-10 h-10 rounded-2xl bg-navy-900 flex items-center justify-center text-orange-500 shadow-md group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 leading-none">
                  <span className="font-display text-2xl font-bold text-navy-900 tracking-tight">
                    TrustNest
                  </span>
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 bg-orange-500 text-white rounded-md tracking-wider">
                    {t('portalTag')}
                  </span>
                </div>
              </div>
            </a>

            {/* 99acres "All India ∨" Selector */}
            <div className="hidden sm:flex items-center gap-1 text-xs font-bold text-navy-900 bg-white/90 border border-navy-900/15 px-2.5 py-1.5 rounded-xl shadow-xs">
              <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <select
                value={selectedCity}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCity(val);
                  if (val === 'All India') {
                    onNavigate('search');
                  } else {
                    onNavigate(`search?city=${encodeURIComponent(val)}`);
                  }
                }}
                className="bg-transparent font-bold focus:outline-none cursor-pointer pr-1 text-xs text-navy-950"
                aria-label="Select City"
              >
                <option value="All India">{language === 'hi' ? 'पूरा भारत (All India)' : 'All India'}</option>
                <option value="Delhi NCR">Delhi NCR</option>
                <option value="Gurugram">Gurugram</option>
                <option value="Greater Noida">Greater Noida</option>
                <option value="Bengaluru">Bengaluru</option>
                <option value="Mumbai">Mumbai MMR</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Pune">Pune</option>
              </select>
            </div>
          </div>

          {/* Desktop Search Trigger */}
          <button
            onClick={onOpenSearch}
            className="hidden md:flex items-center gap-3 px-4 py-2 bg-white/80 border border-navy-900/15 rounded-full shadow-sm text-navy-700 hover:border-orange-500 hover:bg-white transition-all w-44 xl:w-52 text-sm cursor-pointer"
          >
            <Search className="w-4 h-4 text-orange-500 shrink-0" />
            <span className="text-navy-700/70 truncate">Search verified properties, cars, items...</span>
            <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-cream-200 text-navy-900 rounded border border-navy-900/10 ml-auto">
              ⌘K
            </kbd>
          </button>

          {/* Desktop Navigation Links */}
          <nav className="hidden 2xl:flex min-w-0 overflow-hidden whitespace-nowrap items-center gap-1 text-sm font-semibold text-navy-900">
            {navLinks.map(link => {
              const active = isLinkActive(link);
              return (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => handleLinkClick(e, link.route)}
                  className={`relative whitespace-nowrap px-3.5 py-1.5 rounded-full cursor-pointer transition-colors ${
                    active ? 'text-navy-950 font-bold' : 'hover:text-orange-600'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-0 rounded-full bg-amber-soft/80 -z-10"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span>{link.label}</span>
                  {(link as any).isNew && (
                    <span className="ml-1 text-[9px] font-black uppercase px-1.5 py-0.2 rounded-full bg-red-600 text-white tracking-wider animate-pulse">
                      NEW
                    </span>
                  )}
                </a>
              );
            })}
          </nav>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-200 hover:bg-orange-500 hover:text-white text-navy-900 text-xs font-extrabold transition-all cursor-pointer border border-navy-900/10 shadow-xs"
              title={language === 'en' ? 'Switch website to Hindi / हिन्दी में देखें' : 'Switch website to English'}
              aria-label="Toggle language"
            >
              <Globe className="w-3.5 h-3.5 text-orange-500 group-hover:text-white" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            {/* Notification Center */}
            <NotificationCenter onNavigate={onNavigate} />

            {/* Property Comparison Shortcut */}
            {compareListings.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="relative p-2.5 rounded-full hover:bg-cream-200 text-navy-900 transition-colors cursor-pointer"
                aria-label="Compare Properties"
                title="Compare Properties"
              >
                <Scale className="w-5 h-5 text-orange-500" />
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-navy-900 text-white text-[10px] font-bold flex items-center justify-center shadow">
                  {compareListings.length}
                </span>
              </button>
            )}

            {/* Help & FAQs */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="hidden sm:flex p-2.5 rounded-full hover:bg-cream-200 text-navy-900 transition-colors cursor-pointer"
              aria-label="Help & Knowledge Base"
              title="Help & FAQs"
            >
              <HelpCircle className="w-5 h-5 text-navy-900" />
            </button>

            {/* Messages Icon */}
            <a
              href="#messages"
              onClick={(e) => handleLinkClick(e, 'messages')}
              className={`relative p-2.5 rounded-full hover:bg-cream-200 text-navy-900 transition-colors cursor-pointer ${
                currentRoute === 'messages' ? 'bg-orange-500/15 text-orange-500 ring-2 ring-orange-500/30' : ''
              }`}
              aria-label="Messages"
              title="Messages"
            >
              <MessageSquare className={`w-5 h-5 ${currentRoute === 'messages' ? 'text-orange-500' : 'text-navy-900'}`} />
            </a>

            {/* Profile Icon */}
            <a
              href="#profile"
              onClick={(e) => handleLinkClick(e, 'profile')}
              className={`hidden sm:flex relative p-2.5 rounded-full hover:bg-cream-200 text-navy-900 transition-colors cursor-pointer ${
                currentRoute === 'profile' ? 'bg-orange-500/15 text-orange-500 ring-2 ring-orange-500/30' : ''
              }`}
              aria-label="Profile"
              title="User Profile"
            >
              <UserCheck className={`w-5 h-5 ${currentRoute === 'profile' ? 'text-orange-500' : 'text-navy-900'}`} />
            </a>

            {/* Favorites Icon */}
            <a
              href="#favorites"
              onClick={(e) => handleLinkClick(e, 'favorites')}
              className={`relative p-2.5 rounded-full hover:bg-cream-200 text-navy-900 transition-colors cursor-pointer ${
                currentRoute === 'favorites' ? 'bg-orange-500/15 text-orange-500 ring-2 ring-orange-500/30' : ''
              }`}
              aria-label="Favorites"
              title="View Saved Favorites"
            >
              <Heart className={`w-5 h-5 ${currentRoute === 'favorites' ? 'fill-orange-500 text-orange-500' : 'text-navy-900'}`} />
              {favCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                  {favCount}
                </span>
              )}
            </a>

            {/* Sign-in entry point */}
            <button
              type="button"
              onClick={() => { setAuthTab('login'); setAuthError(''); setRoleModalOpen(true); }}
              className="hidden sm:flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 bg-cream-200 text-navy-900 border border-navy-900/15 rounded-full text-xs font-bold hover:bg-cream-300 transition-colors cursor-pointer"
              aria-label={authUser ? 'Account settings' : 'Sign in'}
            >
              <UserCheck className="w-3.5 h-3.5 text-orange-500" />
              <span>{authUser ? authUser.name : 'Sign in'}</span>
            </button>

            {/* Post Listing CTA (99acres FREE badge style) */}
            <a
              href="#post"
              onClick={(e) => handleLinkClick(e, 'post')}
              className="flex items-center gap-1.5 whitespace-nowrap px-3.5 sm:px-4 py-2 bg-navy-900 hover:bg-navy-950 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md transition-all cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 text-orange-400 stroke-[2.5]" />
              <span className="hidden sm:inline">{language === 'hi' ? 'प्रॉपर्टी पोस्ट करें' : 'Post property'}</span>
              <span className="sm:hidden">{language === 'hi' ? 'पोस्ट' : 'Post'}</span>
              <span className="px-1.5 py-0.2 bg-emerald-500 text-white text-[10px] rounded font-black tracking-wider">
                FREE
              </span>
            </a>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="2xl:hidden p-2 rounded-xl text-navy-900 hover:bg-cream-200"
              aria-label="Open Menu"
            >
              <Menu className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="2xl:hidden bg-cream-50 border-b border-navy-900/10 p-4 space-y-3 animate-fadeIn shadow-lg absolute top-0 left-0 right-0 z-50">
            <div className="flex justify-end pb-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl text-navy-900 hover:bg-cream-200 cursor-pointer"
                aria-label="Close Menu"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => { onOpenSearch(); setMobileMenuOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-3 bg-white border border-navy-900/15 rounded-2xl text-navy-700 text-sm cursor-pointer"
            >
              <Search className="w-4 h-4 text-orange-500" />
              <span>Search listings, categories, locations...</span>
            </button>

            <button type="button" onClick={() => { setAuthTab('login'); setAuthError(''); setRoleModalOpen(true); setMobileMenuOpen(false); }} className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-navy-900 text-white rounded-2xl text-sm font-bold">
              <UserCheck className="w-4 h-4 text-orange-400" /> {authUser ? 'My account' : 'Sign in / Register'}
            </button>

            {/* Category Nav Links for Mobile Drawer */}
            <div className="grid grid-cols-2 gap-2 text-sm font-semibold text-navy-900 pt-1">
              {navLinks.map(link => (
                <a
                  key={link.route}
                  href={link.href}
                  onClick={(e) => { handleLinkClick(e, link.route); setMobileMenuOpen(false); }}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                    isLinkActive(link)
                      ? 'bg-navy-900 text-white border-orange-500 font-bold'
                      : 'bg-white border-navy-900/10 hover:border-orange-500'
                  }`}
                >
                  <span>{link.label}</span>
                </a>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-sm font-semibold text-navy-900 pt-2 border-t border-navy-900/10">
              <a
                href="#vendor-dashboard"
                onClick={(e) => { handleLinkClick(e, 'vendor-dashboard'); setMobileMenuOpen(false); }}
                className="p-3 bg-white rounded-xl border border-navy-900/10 text-left flex items-center justify-between cursor-pointer hover:border-orange-500"
              >
                <span>Vendor OS</span>
                <Briefcase className="w-4 h-4 text-orange-500" />
              </a>
              <a
                href="#admin"
                onClick={(e) => { handleLinkClick(e, 'admin'); setMobileMenuOpen(false); }}
                className="p-3 bg-white rounded-xl border border-navy-900/10 text-left flex items-center justify-between cursor-pointer hover:border-orange-500"
              >
                <span>Admin Portal</span>
                <Settings className="w-4 h-4 text-orange-500" />
              </a>
              <a
                href="#messages"
                onClick={(e) => { handleLinkClick(e, 'messages'); setMobileMenuOpen(false); }}
                className="p-3 bg-white rounded-xl border border-navy-900/10 text-left flex items-center justify-between cursor-pointer hover:border-orange-500"
              >
                <span>Messages</span>
                <MessageSquare className="w-4 h-4 text-orange-500" />
              </a>
              <a
                href="#profile"
                onClick={(e) => { handleLinkClick(e, 'profile'); setMobileMenuOpen(false); }}
                className="p-3 bg-white rounded-xl border border-navy-900/10 text-left flex items-center justify-between cursor-pointer hover:border-orange-500"
              >
                <span>Profile</span>
                <UserCheck className="w-4 h-4 text-orange-500" />
              </a>
              <a
                href="#favorites"
                onClick={(e) => { handleLinkClick(e, 'favorites'); setMobileMenuOpen(false); }}
                className="p-3 bg-white rounded-xl border border-navy-900/10 text-left flex items-center justify-between cursor-pointer hover:border-orange-500"
              >
                <span>Favorites ({favCount})</span>
                <Heart className="w-4 h-4 text-orange-500 fill-orange-500" />
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Account access modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-md">
          <div className="bg-cream-50 w-full max-w-lg rounded-3xl p-6 border border-navy-900/10 shadow-trust relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setRoleModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-cream-200 text-navy-900 cursor-pointer"
              aria-label="Close Authentication Modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-orange-500 font-bold text-xs uppercase tracking-wider mb-1">
              <ShieldCheck className="w-4 h-4" />
              Verified Access & Authentication
            </div>

            <h3 className="text-xl font-extrabold text-navy-900 mb-2">
              Sign in or create an account
            </h3>

            {authUser ? (
              <div className="mb-6 p-4 bg-white rounded-2xl border border-navy-900/10 shadow-sm flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-gray-500">Currently Logged In As:</div>
                  <div className="font-extrabold text-navy-900 text-base">{authUser.name}</div>
                  <div className="text-xs text-navy-700">{authUser.email} · <span className="font-bold text-orange-500 uppercase">{authUser.role}</span></div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3.5 py-1.5 bg-cream-200 hover:bg-red-600 hover:text-white text-navy-900 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Log Out
                </button>
              </div>
            ) : (
              <div className="mb-6 p-3 bg-amber-soft/30 rounded-2xl border border-orange-500/20 text-xs text-navy-800">
                You are browsing as a guest. Sign in to access your account.
              </div>
            )}

            {/* Tab Selection */}
            <div className="flex items-center gap-1.5 p-1 bg-cream-200 rounded-2xl mb-5">
              <button
                type="button"
                onClick={() => { setAuthTab('login'); setAuthError(''); }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  authTab === 'login'
                    ? 'bg-navy-900 text-white shadow'
                    : 'text-navy-700 hover:text-navy-900'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => { setAuthTab('register'); setAuthError(''); }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  authTab === 'register'
                    ? 'bg-navy-900 text-white shadow'
                    : 'text-navy-700 hover:text-navy-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Free</span>
              </button>
            </div>

            {authError && (
              <div className="mb-4 p-3 bg-red-100 border border-red-300 text-red-700 text-xs rounded-xl font-medium">
                {authError}
              </div>
            )}

            {authTab === 'login' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 px-4 bg-white hover:bg-gray-50 border border-navy-900/15 text-navy-900 font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
                  </svg>
                  Continue with Google
                </button>

                <div className="flex items-center gap-2 text-[11px] text-navy-600">
                  <div className="flex-1 h-px bg-navy-900/10" />
                  <span>or</span>
                  <div className="flex-1 h-px bg-navy-900/10" />
                </div>

                <div className="flex gap-1.5 p-1 bg-cream-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setLoginMethod('email')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${loginMethod === 'email' ? 'bg-white text-navy-900 shadow-xs' : 'text-navy-700'}`}
                  >
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginMethod('phone')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${loginMethod === 'phone' ? 'bg-white text-navy-900 shadow-xs' : 'text-navy-700'}`}
                  >
                    Phone Number
                  </button>
                </div>

                {loginMethod === 'email' ? (
                  <form onSubmit={handleManualLogin} className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="you@example.com"
                        value={loginEmail}
                        onChange={e => setLoginEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Password</label>
                      <div className="relative">
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          placeholder="Your password"
                          value={loginPassword}
                          onChange={e => setLoginPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 pr-10 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword(v => !v)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-600 hover:text-navy-900 cursor-pointer"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-orange-glow transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      {authLoading ? 'Signing In...' : 'Sign In with Email'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePhoneLogin} className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Mobile Number</label>
                      <input
                        type="tel"
                        required
                        placeholder="+91 98765 43210"
                        value={loginPhone}
                        onChange={e => setLoginPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    {otpSent && (
                      <div>
                        <label className="block text-[11px] font-bold text-navy-800 mb-1">Enter OTP (demo: 1234)</label>
                        <input
                          type="text"
                          required
                          placeholder="1234"
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-orange-glow transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      {otpSent ? 'Verify OTP & Sign In' : 'Send OTP'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Tab 3: Register Free (Real Email) */}
            {authTab === 'register' && (
              <div className="space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-navy-900">
                  Create a new account with your real email:
                </div>

                <form onSubmit={handleRegister} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Raj Gahoi"
                        value={registerName}
                        onChange={e => setRegisterName(e.target.value)}
                        className="w-full px-3.5 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Phone Number</label>
                      <input
                        type="tel"
                        placeholder="e.g. +91 98765 43210"
                        value={registerPhone}
                        onChange={e => setRegisterPhone(e.target.value)}
                        className="w-full px-3.5 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-navy-800 mb-1">Real Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="e.g. raj@gmail.com"
                      value={registerEmail}
                      onChange={e => setRegisterEmail(e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Account Role</label>
                      <select
                        value={registerRole}
                        onChange={e => setRegisterRole(e.target.value as UserRole)}
                        className="w-full px-3.5 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="USER">Verified Buyer</option>
                        <option value="SELLER">Verified Seller</option>
                        <option value="VENDOR_ADMIN">Vendor Agency / Dealership</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-navy-800 mb-1">Password</label>
                      <input
                        type="password"
                        required
                        placeholder="Choose a password"
                        value={registerPassword}
                        onChange={e => setRegisterPassword(e.target.value)}
                        className="w-full px-3.5 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-orange-glow transition-all cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{authLoading ? 'Creating Account...' : 'Register & Start Browsing'}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Help Center & Guidelines Modal */}
      <HelpCenterModal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        onOpenTicket={() => { setHelpOpen(false); setTicketOpen(true); }}
      />

      {/* Support Ticket Modal */}
      <SupportTicketModal
        isOpen={ticketOpen}
        onClose={() => setTicketOpen(false)}
      />

      {/* Side-by-Side Property Comparison Modal */}
      {compareModalOpen && (
        <PropertyComparisonModal
          listings={compareListings}
          onClose={() => setCompareModalOpen(false)}
          onRemoveListing={(id) => {
            store.removeFromComparison(id);
            setCompareListings(store.getComparisonListings());
          }}
          onOpenListingDetail={(listing) => {
            setCompareModalOpen(false);
            onNavigate(`listing/${listing.slug || listing.id}`);
          }}
        />
      )}
    </>
  );
};
