import React, { useState } from 'react';
import { usePortfolio } from '../context/PortfolioContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, Mail, CheckCircle2, GitBranch, Share2, ExternalLink, Globe, MessageSquare } from 'lucide-react';
import type { ContactInfo } from '../types/portfolio';

export const AdminContact: React.FC = () => {
  const { contact, updateContact } = usePortfolio();

  const [formData, setFormData] = useState<ContactInfo>(contact);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(false);
    if (!await updateContact(formData)) return;
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3500);
  };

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
          <Mail className="w-7 h-7 text-jade" /> Contact &amp; Social Channels
        </h1>
        <p className="text-xs text-muted font-light mt-1">
          Manage email address and public social media links across your portfolio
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
              Contact links saved to MongoDB. Public portfolio refresh requested.
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <form
        onSubmit={handleSubmit}
        className="bg-surface backdrop-blur-xl border border-outline rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm"
      >
        <h2 className="text-lg font-bold text-champagne uppercase tracking-tight flex items-center gap-2">
          <Globe className="w-5 h-5 text-jade" /> Connected Outlets
        </h2>

        <div className="space-y-5">
          {/* Email */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-muted font-semibold mb-2 flex items-center gap-2">
              <Mail className="w-4 h-4 text-jade" /> Contact Email Address
            </label>
            <div className="flex items-center gap-3">
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="harshasiddhartha.p@gmail.com"
                className="flex-1 px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm font-mono transition-all"
              />
              {formData.email && (
                <a
                  href={`mailto:${formData.email}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-3 rounded-xl bg-champagne/5 hover:bg-champagne/10 border border-outline text-xs font-semibold uppercase text-muted hover:text-champagne transition-all flex items-center gap-1.5 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Test Mailto
                </a>
              )}
            </div>
          </div>

          {/* GitHub */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-muted font-semibold mb-2 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-jade" /> GitHub Profile Link
            </label>
            <div className="flex items-center gap-3">
              <input
                type="url"
                value={formData.github}
                onChange={(e) => setFormData({ ...formData, github: e.target.value })}
                placeholder="https://github.com/your-username"
                className="flex-1 px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm font-mono transition-all"
              />
              {formData.github && (
                <a
                  href={formData.github}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-3 rounded-xl bg-champagne/5 hover:bg-champagne/10 border border-outline text-xs font-semibold uppercase text-muted hover:text-champagne transition-all flex items-center gap-1.5 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Profile
                </a>
              )}
            </div>
          </div>

          {/* LinkedIn */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-muted font-semibold mb-2 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-jade" /> LinkedIn Profile Link
            </label>
            <div className="flex items-center gap-3">
              <input
                type="url"
                value={formData.linkedin}
                onChange={(e) => setFormData({ ...formData, linkedin: e.target.value })}
                placeholder="https://linkedin.com/in/your-username"
                className="flex-1 px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm font-mono transition-all"
              />
              {formData.linkedin && (
                <a
                  href={formData.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-3 rounded-xl bg-champagne/5 hover:bg-champagne/10 border border-outline text-xs font-semibold uppercase text-muted hover:text-champagne transition-all flex items-center gap-1.5 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Profile
                </a>
              )}
            </div>
          </div>

          {/* Twitter / X */}
          <div>
            <label className="block text-xs uppercase tracking-wider text-muted font-semibold mb-2 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-jade" /> X / Twitter Profile Link
            </label>
            <div className="flex items-center gap-3">
              <input
                type="url"
                value={formData.twitter || ''}
                onChange={(e) => setFormData({ ...formData, twitter: e.target.value })}
                placeholder="https://twitter.com/your-handle"
                className="flex-1 px-4 py-3 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-sm font-mono transition-all"
              />
              {formData.twitter && (
                <a
                  href={formData.twitter}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-3 rounded-xl bg-champagne/5 hover:bg-champagne/10 border border-outline text-xs font-semibold uppercase text-muted hover:text-champagne transition-all flex items-center gap-1.5 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Profile
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-4 border-t border-outline">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-10 py-3.5 rounded-2xl bg-jade text-ink font-semibold text-xs uppercase tracking-widest hover:opacity-90 transition-all shadow-sm shadow-jade/25 cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save Contact Links
          </button>
        </div>
      </form>
    </motion.div>
  );
};

