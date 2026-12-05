import React, { useState } from 'react';
import { ArrowRight, ArrowUpRight, Building2, Trees, Factory, Home, Building, Sparkles } from 'lucide-react';
import { ListingCard } from '../components/listing/ListingCard';
import { SubscriptionModal } from '../components/monetization/SubscriptionModal';
import { NinetyNineAcresBillboardHero } from '../components/home/NinetyNineAcresBillboardHero';
import { store } from '../mock/store';
import { useLanguage } from '../domain/i18n/LanguageContext';
import type { Listing } from '../types';

interface HomePageProps {
  onNavigate: (route: string) => void;
  onOpenListingDetail: (listing: Listing) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onOpenListingDetail
}) => {
  const { t } = useLanguage();
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [activePropertyTab, setActivePropertyTab] = useState<'ALL' | 'COMMERCIAL' | 'AGRICULTURAL' | 'INDUSTRIAL' | 'PLOTS' | 'RESIDENTIAL' | 'PG'>('ALL');

  const listings = store.getPublishedListings();
  const cityCounts = store.getCitiesWithCounts();
  const headlineLines = [t('heroLine1'), t('heroLine2')];

  // Filter listings for the Real Estate showcase
  const displayedListings = listings.filter(l => {
    if (activePropertyTab === 'ALL') return true;
    const cat = (l.attributes?.propertyCategory || '').toUpperCase();
    const type = (l.attributes?.propertyType || '').toLowerCase();
    const zoning = (l.attributes?.zoning || '').toLowerCase();

    if (activePropertyTab === 'COMMERCIAL') {
      return cat.includes('COMMERCIAL') || type.includes('commercial') || type.includes('office') || zoning.includes('commerc');
    }
    if (activePropertyTab === 'AGRICULTURAL') {
      return cat.includes('AGRICULTURAL') || type.includes('agri') || type.includes('farm') || zoning.includes('agri');
    }
    if (activePropertyTab === 'INDUSTRIAL') {
      return cat.includes('INDUSTRIAL') || type.includes('indust') || zoning.includes('indust');
    }
    if (activePropertyTab === 'PLOTS') {
      return cat.includes('PLOT') || type.includes('plot') || type.includes('land');
    }
    if (activePropertyTab === 'RESIDENTIAL') {
      return cat.includes('RESIDENTIAL') || type.includes('villa') || type.includes('apartment') || type.includes('flat') || type.includes('penthouse');
    }
    if (activePropertyTab === 'PG') {
      return cat.includes('PG') || l.categorySlug === 'pg' || type.includes('pg') || type.includes('co-living') || l.title.toLowerCase().includes('pg');
    }
    return true;
  });


  // 6 Primary Real Estate Categories (replacing old classifieds)
  const REAL_ESTATE_CATEGORIES = [
    {
      id: 'cat-comm',
      title: t('catOfficeTitle'),
      subtitle: t('catOfficeSub'),
      count: listings.filter(l => (l.attributes?.propertyType || '').toLowerCase().includes('office')).length,
      image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=600&q=80',
      icon: Building2,
      tab: 'COMMERCIAL'
    },
    {
      id: 'cat-agri',
      title: t('catAgriTitle'),
      subtitle: t('catAgriSub'),
      count: listings.filter(l => (l.attributes?.propertyType || '').toLowerCase().includes('agri')).length,
      image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80',
      icon: Trees,
      tab: 'AGRICULTURAL'
    },
    {
      id: 'cat-ind',
      title: t('catIndTitle'),
      subtitle: t('catIndSub'),
      count: listings.filter(l => (l.attributes?.propertyType || '').toLowerCase().includes('indust')).length,
      image: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=600&q=80',
      icon: Factory,
      tab: 'INDUSTRIAL'
    },
    {
      id: 'cat-plot',
      title: t('catPlotTitle'),
      subtitle: t('catPlotSub'),
      count: listings.filter(l => (l.attributes?.propertyType || '').toLowerCase().includes('plot')).length,
      image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80',
      icon: Home,
      tab: 'PLOTS'
    },
    {
      id: 'cat-apt',
      title: t('catAptTitle'),
      subtitle: t('catAptSub'),
      count: listings.filter(l => (l.attributes?.propertyType || '').toLowerCase().includes('apartment')).length,
      image: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=600&q=80',
      icon: Building,
      tab: 'RESIDENTIAL'
    },
    {
      id: 'cat-villa',
      title: t('catVillaTitle'),
      subtitle: t('catVillaSub'),
      count: listings.filter(l => (l.attributes?.propertyType || '').toLowerCase().includes('villa')).length,
      image: 'https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=600&q=80',
      icon: Sparkles,
      tab: 'RESIDENTIAL'
    }
  ];

  return (
    <div className="space-y-12 pb-16">
      {/* 1. 99ACRES HERO PANORAMA BILLBOARD CAROUSEL & OVERLAPPING SEARCH CONSOLE */}
      <section className="pt-20 sm:pt-24">
        <NinetyNineAcresBillboardHero
          onSearch={(query, category, city) => {
            onNavigate(`search?q=${encodeURIComponent(query || '')}&category=${category || ''}&city=${city || ''}`);
          }}
          onNavigate={onNavigate}
        />
      </section>

      {/* Trust summary */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
        <div className="rounded-2xl border border-navy-900/10 bg-white p-5 shadow-sm">
          <h2 className="text-xl font-bold text-navy-900">{headlineLines.join(' ')}</h2>
          <p className="mt-1 text-sm text-navy-700">Browse property listings, compare details and contact the listing owner.</p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-navy-700">
            <span className="rounded-full bg-cream-100 px-3 py-1">{listings.length} listings</span>
            <span className="rounded-full bg-cream-100 px-3 py-1">{cityCounts.length} cities</span>
          </div>
        </div>
      </section>

      {/* 2. REAL ESTATE CATEGORY DISCOVERY RAILS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-8">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600 block mb-1">
              {t('categoriesTag')}
            </span>
            <h2 className="display-section text-navy-900">{t('categoriesTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="hidden sm:flex items-center gap-1.5 text-sm font-bold text-navy-900 hover:text-orange-500 transition-colors cursor-pointer"
          >
            <span>{t('seeAllListings')} ({listings.length})</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        {/* 6 Core Real Estate Segments */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {REAL_ESTATE_CATEGORIES.map(cat => {
            const Icon = cat.icon;
            return (
              <div
                key={cat.id}
                onClick={() => {
                  onNavigate(`search?category=${encodeURIComponent(String(cat.tab).toLowerCase())}`);
                }}
                className="group relative aspect-[3/4] rounded-2xl overflow-hidden cursor-pointer border border-navy-900/10 shadow-xs hover:shadow-lg transition-all card-hover-lift flex flex-col justify-between p-4"
              >
                <img
                  src={cat.image}
                  alt={cat.title}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/50 to-transparent" />

                <div className="relative z-10 w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center text-amber-soft group-hover:bg-orange-500 group-hover:text-white transition-colors">
                  <Icon className="w-5 h-5" />
                </div>

                <div className="relative z-10 text-white">
                  <h3 className="text-sm font-extrabold leading-tight group-hover:text-amber-soft transition-colors">
                    {cat.title}
                  </h3>
                  <p className="text-[10px] text-cream-200 line-clamp-1 mt-0.5">
                    {cat.count} listings
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Property listings */}
      <section id="property-showcase-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600 block mb-1">
              {t('portfolioTag')}
            </span>
            <h2 className="display-section text-navy-900">
                Property listings
            </h2>
            <p className="text-sm text-navy-700 mt-1">
              Browse listings and compare the details supplied by each owner.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubscriptionModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-navy-950 font-extrabold rounded-xl text-xs shadow-xs transition-colors cursor-pointer"
            >
              <span>{t('pricingPlans')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              <span>{t('navAll')} ({listings.length})</span>
              <ArrowRight className="w-3.5 h-3.5 text-orange-400" />
            </button>
          </div>
        </div>

        {/* Filter Segment Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6">
          {[
            { id: 'ALL', label: `${t('tabPortfolioAll')} (${listings.length})` },
            { id: 'COMMERCIAL', label: t('tabPortfolioCommercial') },
            { id: 'AGRICULTURAL', label: t('tabPortfolioAgri') },
            { id: 'INDUSTRIAL', label: t('tabPortfolioIndustrial') },
            { id: 'PLOTS', label: t('tabPortfolioPlots') },
            { id: 'RESIDENTIAL', label: t('tabPortfolioResidential') },
            { id: 'PG', label: t('tabPg') },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePropertyTab(tab.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                activePropertyTab === tab.id
                  ? 'bg-navy-900 text-cream-50 shadow-md ring-2 ring-orange-500/40'
                  : 'bg-white text-navy-800 border border-navy-900/10 hover:bg-cream-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Keep the homepage light; search pages handle the complete, paginated inventory. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {displayedListings.slice(0, 3).map(listing => (
            <ListingCard
              key={listing.id}
              listing={listing}
              onOpenListing={onOpenListingDetail}
              onOpenSubscriptionModal={() => setSubscriptionModalOpen(true)}
            />
          ))}
        </div>
      </section>

      {/* SUBSCRIPTION & PRICING PLANS MODAL */}
      <SubscriptionModal
        isOpen={subscriptionModalOpen}
        onClose={() => setSubscriptionModalOpen(false)}
        defaultAudience="BUYER"
      />

    </div>
  );
};
