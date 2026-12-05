import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Sparkles } from 'lucide-react';

interface ProjectItem {
  id: string;
  name: string;
  locality: string;
  road: string;
  priceRange: string;
  image: string;
}

const FEATURED_PROJECTS: ProjectItem[] = [
  {
    id: 'proj-1',
    name: 'Mahindra AquaVista',
    locality: 'Mahindra City',
    road: '100 ft Wide GST Road',
    priceRange: '₹85 Lac - ₹2.40 Cr',
    image: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'proj-2',
    name: 'DLF CyberCity IT Towers',
    locality: 'DLF Phase 2, Sector 24',
    road: '100 ft Sector Arterial Road',
    priceRange: '₹4.20 Cr - ₹18.5 Cr',
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'proj-3',
    name: 'Godrej Palm Retreat & Golf Enclave',
    locality: 'Sector 150',
    road: '60m Noida-Greater Noida Expressway',
    priceRange: '₹1.75 Cr - ₹4.50 Cr',
    image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'proj-4',
    name: 'Prestige Golfshire Luxury Mansions',
    locality: 'Nandi Hills Road, Bengaluru',
    road: '80 ft Wide Avenue Boulevard',
    priceRange: '₹5.50 Cr - ₹12.0 Cr',
    image: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1600&q=80',
  },
  {
    id: 'proj-5',
    name: 'Ecotech Industrial & Logistics Corridor',
    locality: 'Greater Noida Industrial Zone',
    road: '80-100 ft Heavy Duty Industrial Corridor',
    priceRange: '₹2.50 Cr - ₹9.00 Cr',
    image: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1600&q=80',
  }
];

interface ProjectSpotlightCarouselProps {
  onExploreProject?: (query: string) => void;
}

export const ProjectSpotlightCarousel: React.FC<ProjectSpotlightCarouselProps> = ({
  onExploreProject
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<any>(null);

  // Auto-scroll every 4.5 seconds
  useEffect(() => {
    if (isPaused) return;

    timerRef.current = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % FEATURED_PROJECTS.length);
    }, 4500);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [currentIndex, isPaused]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex(prev => (prev === 0 ? FEATURED_PROJECTS.length - 1 : prev - 1));
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex(prev => (prev + 1) % FEATURED_PROJECTS.length);
  };

  const currentProject = FEATURED_PROJECTS[currentIndex];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping" />
          <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-widest text-navy-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-orange-500" />
            Featured projects
          </h3>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold text-navy-700">
          <span className="bg-navy-900 text-white px-2.5 py-1 rounded-lg font-mono text-[11px] shadow-xs">
            {currentIndex + 1} / {FEATURED_PROJECTS.length}
          </span>
        </div>
      </div>

      {/* Main 99acres Featured Banner Card */}
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative rounded-3xl overflow-hidden border border-gray-200 shadow-xl bg-slate-900 group select-none transition-all"
      >
        {/* Horizontal sliding track with smooth carousel transition */}
        <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full overflow-hidden">
          <div
            className="flex w-full h-full transition-transform duration-700 ease-in-out"
            style={{ transform: `translateX(-${currentIndex * 100}%)` }}
          >
            {FEATURED_PROJECTS.map((proj) => (
              <div
                key={proj.id}
                onClick={() => onExploreProject && onExploreProject(proj.name)}
                className="w-full h-full shrink-0 relative overflow-hidden cursor-pointer"
              >
                {/* Cinematic Project Image (Bright Sunlit View) */}
                <img
                  src={proj.image}
                  alt={proj.name}
                  className="w-full h-full object-cover filter brightness-[0.92] contrast-[1.02] saturate-110 transition-transform duration-1000 ease-out group-hover:scale-105"
                />

                {/* Soft Transparent Scrim (More light, crystal clear architecture) */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />

                {/* Top Left Branding Overlay (Exact 99acres style) */}
                <div className="absolute top-4 sm:top-7 left-4 sm:left-7 z-10 text-white max-w-xl">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[10px] sm:text-xs font-extrabold uppercase px-3 py-1 rounded-full bg-[#D92228] text-white shadow-md">
                      Featured Project
                    </span>
                    <span className="text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-600/90 text-white backdrop-blur-md">
Browse listings
                    </span>
                  </div>

                  <h2
                    style={{ color: '#ffffff' }}
                    className="font-display text-2xl sm:text-4xl font-black tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]"
                  >
                    {proj.name}
                  </h2>

                  <p className="text-xs sm:text-sm font-semibold text-gray-100 mt-1 flex items-center gap-1.5 drop-shadow">
                    <MapPin className="w-3.5 h-3.5 text-[#E4222D] shrink-0" />
                    <span>{proj.locality}, {proj.road}</span>
                  </p>

                  {/* Price & Road Access highlights */}
                  <div className="mt-3 hidden sm:flex items-center gap-2 flex-wrap">
                    <span className="px-3.5 py-1.5 rounded-xl bg-black/50 backdrop-blur-md text-[#FBBF24] font-black text-xs border border-white/20 shadow-md">
                      💰 {proj.priceRange}
                    </span>
                    <span className="px-3.5 py-1.5 rounded-xl bg-black/50 backdrop-blur-md text-gray-100 font-bold text-xs border border-white/20 shadow-md">
                      🛣️ {proj.road}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Left Arrow Button (Circular like 99acres) */}
          <button
            type="button"
            onClick={handlePrev}
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-navy-900 shadow-xl flex items-center justify-center transition-all cursor-pointer hover:scale-110 z-20 active:scale-95"
            aria-label="Previous Project"
          >
            <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
          </button>

          {/* Right Arrow Button (Circular like 99acres) */}
          <button
            type="button"
            onClick={handleNext}
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-navy-900 shadow-xl flex items-center justify-center transition-all cursor-pointer hover:scale-110 z-20 active:scale-95"
            aria-label="Next Project"
          >
            <ChevronRight className="w-6 h-6 stroke-[2.5]" />
          </button>

          {/* Bottom Dots Indicator Bar */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5">
            {FEATURED_PROJECTS.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`transition-all rounded-full cursor-pointer ${currentIndex === idx
                    ? 'w-7 h-2 bg-[#D92228] shadow-sm scale-105'
                    : 'w-2 h-2 bg-white/50 hover:bg-white'
                  }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>
        </div>

        <div className="mt-4 flex justify-end">
        <button type="button" onClick={() => onExploreProject?.(currentProject.name)} className="rounded-xl bg-[#D92228] px-6 py-3 text-sm font-bold text-white shadow-lg">
          Browse matching listings
        </button>
      </div>
      </div>
    </div>
  );
};
