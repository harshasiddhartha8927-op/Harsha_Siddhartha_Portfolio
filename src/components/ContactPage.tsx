import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { usePortfolio } from '../context/PortfolioContext';
import { Mail, ArrowLeft, Send, CheckCircle2, AlertCircle, Copy, Check, Loader2 } from 'lucide-react';
import { BorderGlow } from './BorderGlow';
import { BrandLogo } from './BrandLogo';

export const ContactPage: React.FC = () => {
  const { contact, about } = usePortfolio();
  const targetEmail = contact.email;

  const [visitorEmail, setVisitorEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleCopyEmail = async () => {
    if (!targetEmail) return;
    try {
      await navigator.clipboard.writeText(targetEmail);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');
    if (!targetEmail) { setErrorMsg('Contact information is not available yet.'); return; }

    // Client validation
    if (!visitorEmail.trim() || !visitorEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (!subject.trim()) {
      setErrorMsg('Please enter a subject.');
      return;
    }

    if (!message.trim()) {
      setErrorMsg('Please enter your message.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorEmail: visitorEmail.trim(),
          subject: subject.trim(),
          message: message.trim(),
          honeypot: honeypot.trim(),
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSuccessMsg(data.message || 'Message sent successfully!');
        setVisitorEmail('');
        setSubject('');
        setMessage('');
      } else {
        setErrorMsg(data.error || 'Something went wrong. Please try again.');
      }
    } catch (err) {
      console.error('Contact form submission error:', err);
      setErrorMsg('Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-canvas text-champagne font-kanit min-h-screen w-full relative overflow-x-hidden flex flex-col justify-between selection:bg-jade selection:text-ink">
      {/* Background Ambient Glow Orbs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-surface-raised/40 blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] rounded-full bg-surface-raised/40 blur-3xl pointer-events-none"></div>

      {/* Top Header / Navigation */}
      <header className="w-full max-w-6xl mx-auto px-6 pt-8 pb-4 flex items-center justify-between relative z-20">
        <BorderGlow
          inline
          backgroundColor="#5A1428"
          borderRadius={9999}
          edgeSensitivity={15}
          glowColor="154 60 65"
          glowRadius={24}
          glowIntensity={1.15}
          colors={['#7FD1AE', '#065f46', '#34d399']}
          fillOpacity={0.35}
        >
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium uppercase tracking-wider text-champagne hover:bg-champagne/10 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-jade" />
            <span>Return to Portfolio</span>
          </Link>
        </BorderGlow>

        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted">
          <BrandLogo className="h-12 w-12" />
          <span className="hidden sm:inline">Direct Contact</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="w-full max-w-3xl mx-auto px-4 py-8 sm:py-12 relative z-10 my-auto">
        <motion.div
          initial={{ opacity: 0, y: 25, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4 }}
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
            <div className="p-6 sm:p-10 space-y-8">
          {/* Section Header */}
          <div className="text-center space-y-3">
            <div className="inline-flex p-3.5 rounded-2xl bg-jade text-ink shadow-sm shadow-jade/20 border border-outline mb-1">
              <Mail className="w-7 h-7" />
            </div>
            <h1 data-contact-heading tabIndex={-1} className="hero-heading font-black uppercase text-3xl sm:text-4xl md:text-5xl tracking-tight text-champagne leading-none">
              Get In Touch
            </h1>
            <p className="text-xs sm:text-sm text-muted max-w-md mx-auto font-light leading-relaxed">
              Have a project, opportunity, or idea? Send me a message directly and I will get back to you promptly.
            </p>
          </div>

          {/* Email Address Card */}
          <BorderGlow
            backgroundColor="#5A1428"
            borderRadius={16}
            edgeSensitivity={20}
            glowColor="154 60 65"
            glowRadius={28}
            glowIntensity={1.05}
            colors={['#7FD1AE', '#065f46', '#34d399']}
            fillOpacity={0.35}
          >
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-center sm:text-left min-w-0">
                <div className="p-2.5 rounded-xl bg-jade/20 border border-jade/30 text-jade flex-shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-muted block">
                    Portfolio Email
                  </span>
                  <a
                    href={targetEmail ? `mailto:${targetEmail}` : undefined}
                    className="text-sm sm:text-base font-medium text-champagne hover:text-jade transition-colors truncate block"
                  >
                    {targetEmail || 'Contact information coming soon'}
                  </a>
                </div>
              </div>

              <BorderGlow
                inline
                backgroundColor="#7A2338"
                borderRadius={12}
                edgeSensitivity={15}
                glowColor="154 60 65"
                glowRadius={20}
                glowIntensity={1.15}
                colors={['#7FD1AE', '#065f46', '#34d399']}
                fillOpacity={0.35}
                className="flex-shrink-0"
              >
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  disabled={!targetEmail}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs uppercase tracking-wider font-semibold text-muted hover:text-champagne transition-all cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-jade" />
                      <span className="text-jade">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-jade" />
                      <span>Copy Address</span>
                    </>
                  )}
                </button>
              </BorderGlow>
            </div>
          </BorderGlow>

          {/* Alert Messages */}
          <AnimatePresence mode="wait">
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="p-4 rounded-2xl bg-error/10 border border-error-ink/30 text-error-ink text-xs flex items-center gap-3"
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0 text-error-ink" />
                <span>{errorMsg}</span>
              </motion.div>
            )}

            {successMsg && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="p-5 rounded-2xl bg-jade/10 border border-jade/30 text-jade text-xs sm:text-sm flex items-center gap-3 shadow-sm shadow-jade/5"
              >
                <CheckCircle2 className="w-6 h-6 flex-shrink-0 text-jade" />
                <div>
                  <span className="font-bold block text-jade uppercase tracking-wider text-xs">
                    Message Delivered
                  </span>
                  <span>{successMsg}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Contact Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Honeypot hidden input for spam bots */}
            <input
              type="text"
              name="website_honeypot"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              style={{ display: 'none' }}
              tabIndex={-1}
              autoComplete="off"
            />

            {/* Visitor Email */}
            <div>
              <label className="block text-xs uppercase tracking-wider text-champagne font-semibold mb-2">
                Your Email Address <span className="text-jade">*</span>
              </label>
              <input
                type="email"
                maxLength={254}
                value={visitorEmail}
                onChange={(e) => setVisitorEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full px-4 py-3.5 rounded-2xl bg-canvas border border-outline text-champagne placeholder-muted/75 focus:outline-none focus:border-jade text-sm transition-all"
                disabled={isSubmitting}
                required
              />
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs uppercase tracking-wider text-champagne font-semibold mb-2">
                Subject <span className="text-jade">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Enter subject"
                maxLength={160}
                className="w-full px-4 py-3.5 rounded-2xl bg-canvas border border-outline text-champagne placeholder-muted/75 focus:outline-none focus:border-jade text-sm transition-all"
                disabled={isSubmitting}
                required
              />
            </div>

            {/* Message */}
            <div>
              <label className="block text-xs uppercase tracking-wider text-champagne font-semibold mb-2">
                Message <span className="text-jade">*</span>
              </label>
              <textarea
                rows={5}
                maxLength={10000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your message..."
                className="w-full px-4 py-3.5 rounded-2xl bg-canvas border border-outline text-champagne placeholder-muted/75 focus:outline-none focus:border-jade text-sm transition-all resize-none"
                disabled={isSubmitting}
                required
              />
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <BorderGlow
                backgroundColor="#7FD1AE"
                borderRadius={9999}
                edgeSensitivity={15}
                glowColor="154 60 65"
                glowRadius={28}
                glowIntensity={1.2}
                colors={['#7FD1AE', '#065f46', '#34d399']}
                fillOpacity={0.3}
                className="w-full"
              >
                <button
                  type="submit"
                  disabled={isSubmitting || !targetEmail}
                  className="button-primary w-full py-4 rounded-full uppercase tracking-widest text-xs sm:text-sm md:text-base cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2.5"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-champagne" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Message</span>
                    </>
                  )}
                </button>
              </BorderGlow>
            </div>
          </form>

          {/* Footer Back Link */}
          <div className="pt-4 border-t border-outline text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted hover:text-champagne transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-jade" />
              <span>← Return to Portfolio</span>
            </Link>
          </div>
            </div>
          </BorderGlow>
        </motion.div>
      </main>

      {/* Footer copyright */}
      <footer className="w-full text-center py-6 text-xs text-muted font-light border-t border-outline relative z-20">
        &copy; {new Date().getFullYear()} {about.name} &mdash; Portfolio Contact Portal.
      </footer>
    </div>
  );
};
