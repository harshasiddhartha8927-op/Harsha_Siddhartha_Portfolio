import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { BorderGlow } from './BorderGlow';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-canvas text-champagne font-sans flex flex-col justify-center items-center px-4 relative overflow-hidden admin-bg-grid">
      {/* Ambient background glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-surface-raised/40 blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/3 right-1/4 w-80 h-80 rounded-full bg-surface-raised/40 blur-3xl pointer-events-none"></div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-lg relative z-10"
      >
        <BorderGlow
          backgroundColor="#7A2338"
          borderRadius={24}
          edgeSensitivity={25}
          glowColor="154 60 65"
          glowRadius={36}
          glowIntensity={1.1}
          colors={['#7FD1AE', '#065f46', '#34d399']}
          fillOpacity={0.4}
          className="w-full"
        >
          <div className="p-8 text-center space-y-6">
            <div className="inline-flex p-4 rounded-2xl bg-jade/10 border border-jade/40 text-jade mb-2">
              <ShieldAlert className="w-12 h-12" />
            </div>

            <div>
              <span className="text-5xl font-black font-mono text-jade">
                404
              </span>
              <h1 className="text-xl font-bold uppercase tracking-wider text-champagne mt-2">
                Page Not Found
              </h1>
              <p className="text-xs text-muted mt-2 leading-relaxed">
                The page you are looking for doesn't exist or has been moved to another route.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <BorderGlow
                inline
                backgroundColor="#7FD1AE"
                borderRadius={16}
                edgeSensitivity={15}
                glowColor="154 60 65"
                glowRadius={24}
                glowIntensity={1.15}
                colors={['#7FD1AE', '#065f46', '#34d399']}
                fillOpacity={0.3}
                className="w-full sm:w-auto"
              >
                <Link
                  to="/"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-jade text-ink text-xs uppercase tracking-widest font-semibold hover:opacity-90 transition-all"
                >
                  <Home className="w-4 h-4" /> Return to Portfolio
                </Link>
              </BorderGlow>

              <BorderGlow
                inline
                backgroundColor="#5A1428"
                borderRadius={16}
                edgeSensitivity={15}
                glowColor="154 60 65"
                glowRadius={24}
                glowIntensity={1.15}
                colors={['#7FD1AE', '#065f46', '#34d399']}
                fillOpacity={0.4}
                className="w-full sm:w-auto"
              >
                <Link
                  to="/admin/login"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-muted hover:text-champagne text-xs uppercase tracking-widest font-semibold transition-all hover:bg-champagne/10"
                >
                  <ArrowLeft className="w-4 h-4" /> Admin Portal
                </Link>
              </BorderGlow>
            </div>
          </div>
        </BorderGlow>
      </motion.div>
    </div>
  );
};
