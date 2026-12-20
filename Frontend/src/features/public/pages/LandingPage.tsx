import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, Code2, FileText, Mic, ShieldCheck, Video } from 'lucide-react';
import { useAuth } from '../../auth/context/AuthContext';
import { getDashboardRouteForRole } from '../../auth/services/authService';

const FEATURES = [
  {
    icon: Video,
    title: 'Live 1-on-1 WebRTC Interviews',
    desc: 'Real-time faculty mock interviews with WebSocket signaling, screen sharing, and structured evaluation.'
  },
  {
    icon: Bot,
    title: 'Gemini AI Feedback & Career Coach',
    desc: 'Instant structured analysis on clarity, STAR structure, filler words, resumes, and GD arguments.'
  },
  {
    icon: FileText,
    title: 'ATS Resume Builder & PDF Export',
    desc: 'Build, score, AI-rewrite, and export clean placement-ready resumes to PDF in one click.'
  },
  {
    icon: Code2,
    title: 'Aptitude & Coding Arena',
    desc: 'Timed aptitude assessments, coding challenges, and department-wide readiness leaderboards.'
  },
  {
    icon: Mic,
    title: 'Communication & Group Discussions',
    desc: 'Practice verbal delivery, active listening, and structured GD arguments with AI coaching.'
  },
  {
    icon: ShieldCheck,
    title: 'Placement Readiness Analytics',
    desc: 'Real-time faculty task tracking, eligibility filters, and verifiable readiness certificates.'
  }
];

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            Campus Placement Readiness Platform
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
            Master soft skills, interviews, and placement readiness.
          </h1>
          <p className="mt-5 text-lg text-slate-600 dark:text-slate-300">
            SkillForge connects students, faculty mentors, and placement officers in one workspace
            for live WebRTC interviews, AI feedback, aptitude prep, coding, and resume building.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={isAuthenticated && user ? getDashboardRouteForRole(user.role) : '/register'}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Start Free Training'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/about"
              className="rounded-xl border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Explore Modules
            </Link>
          </div>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-500/40 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="mb-4 inline-flex rounded-xl bg-indigo-500/10 p-3 text-indigo-600 dark:text-indigo-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{f.title}</h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
