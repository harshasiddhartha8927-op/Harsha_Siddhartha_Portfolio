import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePortfolio } from '../context/PortfolioContext';
import { motion } from 'framer-motion';
import {
  FolderKanban,
  CheckCircle,
  FileText,
  Sparkles,
  Cpu,
  Wrench,
  Plus,
  ArrowRight,
  Search,
  UserCheck,
  Mail,
  Edit2,
  TrendingUp,
  Activity,
  Zap,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { projects, skills, services, about } = usePortfolio();
  const [searchQuery, setSearchQuery] = useState('');

  const totalProjects = projects.length;
  const publishedProjects = projects.filter((p) => p.status === 'published').length;
  const draftProjects = projects.filter((p) => p.status === 'draft').length;
  const featuredProjects = projects.filter((p) => p.featured).length;
  const totalSkills = skills.length;

  const publishedPercent = totalProjects > 0 ? Math.round((publishedProjects / totalProjects) * 100) : 0;

  const filteredRecentProjects = projects
    .filter(
      (p) =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .slice(0, 5);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-8"
    >
      {/* Executive Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-surface border border-outline p-6 sm:p-8 shadow-sm">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-64 h-64 rounded-full bg-surface-raised/40 blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/3 -mb-10 w-48 h-48 rounded-full bg-surface-raised/40 blur-2xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              <img
                src={
                  about.avatarUrl ||
                  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055344_5eff02e0-87a5-41ce-b64f-eb08da8f33db.png&w=1280&q=85'
                }
                alt={about.name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-jade/60 shadow-sm shadow-jade/20"
              />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-jade border-2 border-surface led-pulse-green"></span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-jade/20 text-jade border border-jade/40 text-[10px] font-bold uppercase tracking-widest">
                  Executive Dashboard
                </span>
                <span className="text-[11px] text-jade font-mono font-medium flex items-center gap-1">
                  <Activity className="w-3 h-3 animate-pulse" /> System Optimal
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-champagne uppercase tracking-tight mt-1.5">
                Welcome back, {about.name}
              </h1>
              <p className="text-xs sm:text-sm text-muted font-light mt-1">
                {about.education} &bull; <span className="text-muted font-medium">{about.specialization}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <Link
              to="/admin/projects/new"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-jade text-ink font-semibold text-xs uppercase tracking-wider hover:opacity-90 transition-all shadow-sm shadow-jade/25 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add New Project
            </Link>
            <Link
              to="/"
              target="_blank"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-champagne/5 text-muted hover:text-champagne border border-outline hover:bg-champagne/10 font-semibold text-xs uppercase tracking-wider transition-all cursor-pointer"
            >
              Live Portfolio <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Metrics & Analytics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Metric 1 */}
        <div className="admin-card-glow rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold">Total Projects</span>
            <div className="p-2 rounded-xl bg-jade/20 text-jade border border-jade/30">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-champagne tracking-tight">{totalProjects}</span>
              <span className="text-[10px] text-jade font-mono font-semibold flex items-center gap-0.5">
                <TrendingUp className="w-3 h-3" /> Live
              </span>
            </div>
            <div className="w-full bg-champagne/5 rounded-full h-1.5 mt-3 overflow-hidden">
              <div className="bg-jade h-full rounded-full w-full"></div>
            </div>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="admin-card-glow rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold">Published</span>
            <div className="p-2 rounded-xl bg-jade/20 text-jade border border-jade/30">
              <CheckCircle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-champagne tracking-tight">{publishedProjects}</span>
              <span className="text-[10px] text-jade font-mono font-semibold">
                {publishedPercent}% ratio
              </span>
            </div>
            <div className="w-full bg-champagne/5 rounded-full h-1.5 mt-3 overflow-hidden">
              <div
                className="bg-jade h-full rounded-full transition-all duration-500"
                style={{ width: `${publishedPercent}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="admin-card-glow rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold">Drafts</span>
            <div className="p-2 rounded-xl bg-champagne/20 text-champagne border border-champagne/30">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-champagne tracking-tight">{draftProjects}</span>
              <span className="text-[10px] text-champagne font-mono font-semibold">Private</span>
            </div>
            <div className="w-full bg-champagne/5 rounded-full h-1.5 mt-3 overflow-hidden">
              <div
                className="bg-champagne h-full rounded-full transition-all duration-500"
                style={{ width: `${totalProjects > 0 ? (draftProjects / totalProjects) * 100 : 0}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Metric 4 */}
        <div className="admin-card-glow rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold">Featured Showcase</span>
            <div className="p-2 rounded-xl bg-jade/20 text-jade border border-jade/30">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-champagne tracking-tight">{featuredProjects}</span>
              <span className="text-[10px] text-jade font-mono font-semibold">Hero list</span>
            </div>
            <div className="w-full bg-champagne/5 rounded-full h-1.5 mt-3 overflow-hidden">
              <div
                className="bg-jade h-full rounded-full transition-all duration-500"
                style={{ width: `${totalProjects > 0 ? (featuredProjects / totalProjects) * 100 : 0}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Metric 5 */}
        <div className="admin-card-glow rounded-3xl p-5 flex flex-col justify-between sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-muted mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold">Total Skills</span>
            <div className="p-2 rounded-xl bg-jade/20 text-jade border border-jade/30">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-black text-champagne tracking-tight">{totalSkills}</span>
              <span className="text-[10px] text-jade font-mono font-semibold">Categorized</span>
            </div>
            <div className="w-full bg-champagne/5 rounded-full h-1.5 mt-3 overflow-hidden">
              <div className="bg-jade h-full rounded-full w-full"></div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions Hub Grid */}
      <div>
        <h2 className="text-xs font-bold text-muted uppercase tracking-widest mb-3 flex items-center gap-2">
          <Zap className="w-3.5 h-3.5 text-jade" /> Management Shortcuts
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Link
            to="/admin/projects/new"
            className="p-4 rounded-2xl bg-surface border border-outline hover:border-jade/40 hover:bg-champagne/[0.04] transition-all group flex items-center gap-3 cursor-pointer"
          >
            <div className="p-2.5 rounded-xl bg-jade/10 text-jade group-hover:scale-110 transition-transform">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-champagne uppercase group-hover:text-jade transition-colors">
                Add Project
              </h4>
              <p className="text-[10px] text-muted">Create showcase item</p>
            </div>
          </Link>

          <Link
            to="/admin/skills"
            className="p-4 rounded-2xl bg-surface border border-outline hover:border-jade/40 hover:bg-champagne/[0.04] transition-all group flex items-center gap-3 cursor-pointer"
          >
            <div className="p-2.5 rounded-xl bg-jade/10 text-jade group-hover:scale-110 transition-transform">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-champagne uppercase group-hover:text-jade transition-colors">
                Manage Skills
              </h4>
              <p className="text-[10px] text-muted">Add or edit tech stack</p>
            </div>
          </Link>

          <Link
            to="/admin/about"
            className="p-4 rounded-2xl bg-surface border border-outline hover:border-jade/40 hover:bg-champagne/[0.04] transition-all group flex items-center gap-3 cursor-pointer"
          >
            <div className="p-2.5 rounded-xl bg-jade/10 text-jade group-hover:scale-110 transition-transform">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-champagne uppercase group-hover:text-jade transition-colors">
                Edit Profile
              </h4>
              <p className="text-[10px] text-muted">Update bio & avatar</p>
            </div>
          </Link>

          <Link
            to="/admin/services"
            className="p-4 rounded-2xl bg-surface border border-outline hover:border-jade/40 hover:bg-champagne/[0.04] transition-all group flex items-center gap-3 cursor-pointer"
          >
            <div className="p-2.5 rounded-xl bg-jade/10 text-jade group-hover:scale-110 transition-transform">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-champagne uppercase group-hover:text-jade transition-colors">
                Manage Services
              </h4>
              <p className="text-[10px] text-muted">Edit offerings ({services.length})</p>
            </div>
          </Link>

          <Link
            to="/admin/contact"
            className="p-4 rounded-2xl bg-surface border border-outline hover:border-jade/40 hover:bg-champagne/[0.04] transition-all group flex items-center gap-3 cursor-pointer"
          >
            <div className="p-2.5 rounded-xl bg-jade/10 text-jade group-hover:scale-110 transition-transform">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-champagne uppercase group-hover:text-jade transition-colors">
                Contact Links
              </h4>
              <p className="text-[10px] text-muted">Social profiles & email</p>
            </div>
          </Link>
        </div>
      </div>

      {/* Recent Projects Table & Search */}
      <div className="bg-surface backdrop-blur-xl border border-outline rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-lg font-bold text-champagne uppercase tracking-tight flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-jade" /> Recent Projects Overview
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Quick access to recently updated portfolio projects
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {/* Quick Search Input */}
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-canvas border border-outline text-champagne placeholder-muted focus:outline-none focus:border-jade text-xs transition-all"
              />
            </div>

            <Link
              to="/admin/projects"
              className="inline-flex items-center gap-1.5 text-xs text-jade hover:underline uppercase tracking-wider font-semibold whitespace-nowrap"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-outline bg-canvas/20">
          <table className="w-full text-left text-xs text-muted">
            <thead className="bg-surface-raised uppercase text-[10px] tracking-wider text-muted border-b border-outline">
              <tr>
                <th className="py-3.5 px-5">Project Name</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Featured</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredRecentProjects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-muted">
                    No matching projects found.
                  </td>
                </tr>
              ) : (
                filteredRecentProjects.map((project) => (
                  <tr
                    key={project.id}
                    className="hover:bg-champagne/[0.03] transition-colors group"
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={project.thumbnailUrl}
                          alt={project.name}
                          className="w-12 h-9 rounded-lg object-cover bg-canvas border border-outline group-hover:scale-105 transition-transform"
                        />
                        <div>
                          <span className="font-bold text-champagne text-xs block group-hover:text-jade transition-colors">
                            {project.name}
                          </span>
                          <span className="text-[10px] text-muted block truncate max-w-xs font-light">
                            {project.shortDescription}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-muted font-medium">{project.category}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-wider ${
                          project.status === 'published'
                            ? 'bg-jade/10 text-jade border border-jade/30'
                            : 'bg-champagne/10 text-champagne border border-champagne/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            project.status === 'published'
                              ? 'bg-jade led-pulse-green'
                              : 'bg-champagne led-pulse-amber'
                          }`}
                        ></span>
                        {project.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {project.featured ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-jade/20 text-jade border border-jade/40 text-[10px] font-bold uppercase">
                          <Sparkles className="w-3 h-3" /> Featured
                        </span>
                      ) : (
                        <span className="text-muted text-[11px]">Standard</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <Link
                        to={`/admin/projects/edit/${project.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-champagne/5 hover:bg-jade/20 hover:text-champagne text-muted transition-all text-xs font-medium border border-outline"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> Edit
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
};

