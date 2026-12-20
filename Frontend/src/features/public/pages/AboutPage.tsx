import React from 'react';
import { Card } from '../../../shared/components/Card';

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">About SkillForge</h1>
      <p className="text-slate-600 dark:text-slate-300">
        SkillForge is a full-stack Smart Soft Skills and Placement Readiness platform built for
        universities and training cells to measure and accelerate student interview readiness.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-900 dark:text-white">For Students</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Practice mock interviews, communication drills, aptitude quizzes, coding challenges, and
            build ATS-ready resumes with Gemini AI feedback.
          </p>
        </Card>
        <Card>
          <h2 className="font-semibold text-slate-900 dark:text-white">
            For Faculty & Placement Cells
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Conduct live 1-on-1 WebRTC interviews, assign and grade tasks, import question banks,
            and track department-wide placement eligibility.
          </p>
        </Card>
      </div>
    </div>
  );
}
