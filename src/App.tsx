import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { PortfolioProvider } from './context/PortfolioContext';
import { PortfolioDataBoundary } from './components/PortfolioDataBoundary';
import { HeroSection } from './components/HeroSection';
import { shouldPlayCharacterIntro } from './components/CharacterIntro';
import { MarqueeSection } from './components/MarqueeSection';
import { AboutSection } from './components/AboutSection';
import { SkillsSection } from './components/SkillsSection';
import { ServicesSection } from './components/ServicesSection';
import { ProjectsSection } from './components/ProjectsSection';
import { FooterSection } from './components/FooterSection';
import { ContactPage } from './components/ContactPage';
import { NotFoundPage } from './components/NotFoundPage';
import { ContactTransitionProvider } from './components/ContactTransition';

// Admin Components
import { AdminLogin } from './admin/AdminLogin';
import { AdminLayout } from './admin/AdminLayout';
import { AdminDashboard } from './admin/AdminDashboard';
import { AdminProjects } from './admin/AdminProjects';
import { AdminProjectForm } from './admin/AdminProjectForm';
import { AdminSkills } from './admin/AdminSkills';
import { AdminServices } from './admin/AdminServices';
import { AdminAbout } from './admin/AdminAbout';
import { AdminContact } from './admin/AdminContact';

function PublicPortfolio() {
  const [introActive, setIntroActive] = useState(shouldPlayCharacterIntro);

  return (
    <div className="bg-canvas text-champagne font-kanit overflow-x-clip w-full min-h-screen selection:bg-jade selection:text-ink">
      <HeroSection onIntroActiveChange={setIntroActive} />
      <div inert={introActive}>
        <MarqueeSection />
        <AboutSection />
        <SkillsSection />
        <ServicesSection />
        <ProjectsSection />
        <FooterSection />
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <PortfolioProvider>
        <ContactTransitionProvider>
        <Routes>
          {/* Public Portfolio Route */}
          <Route path="/" element={<PortfolioDataBoundary><PublicPortfolio /></PortfolioDataBoundary>} />

          {/* Dedicated Contact Page Route */}
          <Route path="/contact" element={<PortfolioDataBoundary><ContactPage /></PortfolioDataBoundary>} />

          {/* Admin Login Route */}
          <Route path="/admin/login" element={<AdminLogin />} />

          {/* Protected Admin Routes */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="projects/new" element={<AdminProjectForm />} />
            <Route path="projects/edit/:id" element={<AdminProjectForm />} />
            <Route path="skills" element={<AdminSkills />} />
            <Route path="services" element={<AdminServices />} />
            <Route path="about" element={<AdminAbout />} />
            <Route path="contact" element={<AdminContact />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Fallback Catch-All Page Not Found */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </ContactTransitionProvider>
      </PortfolioProvider>
    </BrowserRouter>
  );
}

export default App;
