import React from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';

/** Subtle static background behind every page (zero GPU animation overhead). */
export const AmbientBackground: React.FC = () => null;

/** Hairline that fills as the page scrolls. */
export const ScrollProgress: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.3 });
  return <motion.div className="scroll-progress" style={{ scaleX }} aria-hidden />;
};
