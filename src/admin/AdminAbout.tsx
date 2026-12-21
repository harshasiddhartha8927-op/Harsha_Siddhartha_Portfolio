import React, { useState } from 'react';
import { usePortfolio } from '../context/PortfolioContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, UserCheck, CheckCircle2, Sparkles, GraduationCap, Award } from 'lucide-react';
import type { AboutInfo } from '../types/portfolio';
import { ImageUploadInput } from './ImageUploadInput';

export const AdminAbout: React.FC = () => {
  const { about, updateAbout } = usePortfolio();

  const [formData, setFormData] = useState<AboutInfo>(about);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(false);
    if (!await updateAbout(formData)) return;
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3500);
  };

  const bioWordCount = formData.bio ? formData.bio.trim().split(/\s+/).filter(Boolean).length : 0;
  const bioCharCount = formData.bio ? formData.bio.length : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-champagne uppercase tracking-tight flex items-center gap-3">
          <UserCheck className="w-7 h-7 text-jade" /> Profile &amp; Bio Settings
        </h1>
        <p className="text-xs text-muted font-light mt-1">
          Update personal details, degree, specialization, avatar portrait, and scroll reveal introduction
        </p>
      </div>

      {/* Save Toast Notification */}
      <AnimatePresence>
        {savedSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 rounded-2xl bg-jade/10 border border-jade/30 text-jade text-xs flex items-center gap-3 shadow-sm"
          >
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-jade" />
            <span className="font-medium">
              Profile information saved to MongoDB. Public portfolio refresh requested.
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Form Container */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-surface backdrop-blur-xl border border-outline rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm"
        >
          <h2 className="text-lg font-bold text-champagne uppercase tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-jade" /> Personal Details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs uppercase tracking-wider text-muted mb-2 font-semibold">
                Full Name <span className="text-error-ink">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-muted mb-2 font-semibold">
                Portfolio Title / Role
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g. AI Specialist & Full-Stack Developer"
                className="w-full px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm transition-all"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-muted mb-2 font-semibold">
                Education / Degree <span className="text-error-ink">*</span>
              </label>
              <input
                type="text"
                value={formData.education}
                onChange={(e) => setFormData({ ...formData, education: e.target.value })}
                placeholder="B.Tech — Computer Science and Engineering"
                className="w-full px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-muted mb-2 font-semibold">
                Specialization <span className="text-error-ink">*</span>
              </label>
              <input
                type="text"
                value={formData.specialization}
                onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                placeholder="Generative AI"
                className="w-full px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm transition-all"
                required
              />
            </div>
          </div>

          <ImageUploadInput
            label="Profile Avatar / Portrait Image"
            value={formData.avatarUrl || ''}
            onChange={(url) => setFormData({ ...formData, avatarUrl: url })}
            helpText="Select your transparent PNG or high-res portrait photo."
          />

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs uppercase tracking-wider text-muted font-semibold">
                About Bio (Scroll Reveal Animated Paragraph)
              </label>
              <span className="text-[10px] text-muted font-mono">
                {bioWordCount} words &bull; {bioCharCount} chars
              </span>
            </div>
            <textarea
              rows={5}
              value={formData.bio}
              onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              placeholder="With passion for innovation and engineering, I specialize in Generative AI..."
              className="w-full px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm leading-relaxed transition-all"
            />
          </div>

          <div className="flex justify-end pt-4 border-t border-outline">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-10 py-3.5 rounded-2xl bg-jade text-ink font-semibold text-xs uppercase tracking-widest hover:opacity-90 transition-all shadow-sm shadow-jade/25 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save Changes
            </button>
          </div>
        </form>

        {/* Live Public Profile Simulation Card */}
        <div className="lg:col-span-4 space-y-4">
          <span className="text-xs uppercase tracking-widest font-bold text-muted block">
            Live Card Preview
          </span>

          <div className="admin-card-glow rounded-3xl p-6 text-center space-y-4 shadow-sm">
            <div className="relative inline-block mx-auto">
              <img
                src={
                  formData.avatarUrl ||
                  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055344_5eff02e0-87a5-41ce-b64f-eb08da8f33db.png&w=1280&q=85'
                }
                alt={formData.name}
                className="w-24 h-24 rounded-2xl object-cover border-2 border-jade/60 mx-auto shadow-sm"
              />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-jade border-2 border-surface led-pulse-green"></span>
            </div>

            <div>
              <h3 className="font-bold text-champagne text-lg uppercase">{formData.name}</h3>
              <p className="text-xs text-jade font-medium mt-0.5">{formData.title}</p>
            </div>

            <div className="space-y-2 pt-2 text-left border-t border-outline text-xs">
              <div className="flex items-center gap-2 text-muted">
                <GraduationCap className="w-4 h-4 text-jade shrink-0" />
                <span className="truncate">{formData.education}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Award className="w-4 h-4 text-jade shrink-0" />
                <span>{formData.specialization}</span>
              </div>
            </div>

            <p className="text-[11px] text-muted italic line-clamp-3 text-left pt-2 border-t border-outline">
              "{formData.bio}"
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

