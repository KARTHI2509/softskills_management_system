import React, { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { MainLayout } from '../shared/layouts/MainLayout';
import { AuthLayout } from '../shared/layouts/AuthLayout';
import { DashboardLayout } from '../shared/layouts/DashboardLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { PageSkeleton } from '../shared/components/Skeleton';

// Public Pages
const Landing = lazy(() => import('../features/public/pages/LandingPage'));
const About = lazy(() => import('../features/public/pages/AboutPage'));
const Contact = lazy(() => import('../features/public/pages/ContactPage'));
const NotFound = lazy(() => import('../features/public/pages/NotFoundPage'));
const VerifyCertificate = lazy(() => import('../features/public/pages/VerifyCertificatePage'));

// Auth Pages
const Login = lazy(() => import('../features/auth/pages/LoginPage'));
const Register = lazy(() => import('../features/auth/pages/RegisterPage'));
const ForgotPassword = lazy(() => import('../features/auth/pages/ForgotPasswordPage'));
const ResetPassword = lazy(() => import('../features/auth/pages/ResetPasswordPage'));

// Student Pages
const StudentDashboard = lazy(() => import('../features/student/pages/StudentDashboardPage'));
const StudentDrives = lazy(() => import('../features/placement/pages/StudentDrivesPage'));
const StudentTaskBoard = lazy(() => import('../features/tasks/pages/StudentTaskBoardPage'));
const CommunicationModule = lazy(() => import('../features/communication/pages/CommunicationPage'));
const MockInterview = lazy(() => import('../features/mock-interview/pages/MockInterviewPage'));
const ResumeBuilder = lazy(() => import('../features/resume/pages/ResumeBuilderPage'));
const Aptitude = lazy(() => import('../features/aptitude/pages/AptitudePage'));
const CodingArena = lazy(() => import('../features/coding/pages/CodingArenaPage'));
const CareerAdvisor = lazy(() => import('../features/advisor/pages/CareerAdvisorPage'));
const Leaderboard = lazy(() => import('../features/aptitude/pages/LeaderboardPage'));

// Faculty Pages
const FacultyDashboard = lazy(() => import('../features/faculty/pages/FacultyDashboardPage'));
const ManageQuestions = lazy(() => import('../features/faculty/pages/ManageQuestionsPage'));
const FacultyTaskManager = lazy(() => import('../features/tasks/pages/FacultyTaskManagerPage'));
const FacultyStudentProfile = lazy(
  () => import('../features/faculty/pages/FacultyStudentProfilePage')
);

// Placement & Admin Pages
const PlacementDashboard = lazy(() => import('../features/placement/pages/PlacementDashboardPage'));
const AdminDashboard = lazy(() => import('../features/admin/pages/AdminDashboardPage'));

// Shared Protected Pages
const LiveInterviewSchedule = lazy(
  () => import('../features/live/pages/LiveInterviewSchedulePage')
);
const LiveInterviewRoom = lazy(() => import('../features/live/pages/LiveInterviewRoomPage'));
const GroupDiscussion = lazy(
  () => import('../features/group-discussion/pages/GroupDiscussionPage')
);
const DiscussionForum = lazy(() => import('../features/forum/pages/DiscussionForumPage'));
const Reports = lazy(() => import('../features/reports/pages/ReportsPage'));
const Notifications = lazy(() => import('../features/notifications/pages/NotificationsPage'));
const Profile = lazy(() => import('../features/auth/pages/ProfilePage'));
const Settings = lazy(() => import('../features/auth/pages/SettingsPage'));

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/verify/:hash" element={<VerifyCertificate />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Route>

        <Route element={<DashboardLayout />}>
          {/* Student */}
          <Route
            path="/student/dashboard"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/communication"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <CommunicationModule />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mock-interview"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <MockInterview />
              </ProtectedRoute>
            }
          />
          <Route
            path="/resume-builder"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <ResumeBuilder />
              </ProtectedRoute>
            }
          />
          <Route
            path="/aptitude"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <Aptitude />
              </ProtectedRoute>
            }
          />
          <Route
            path="/coding"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <CodingArena />
              </ProtectedRoute>
            }
          />
          <Route
            path="/advisor"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <CareerAdvisor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/leaderboard"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <Leaderboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/tasks"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentTaskBoard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/drives"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentDrives />
              </ProtectedRoute>
            }
          />

          {/* Faculty */}
          <Route
            path="/faculty/dashboard"
            element={
              <ProtectedRoute allowedRoles={['FACULTY']}>
                <FacultyDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/faculty/questions"
            element={
              <ProtectedRoute allowedRoles={['FACULTY']}>
                <ManageQuestions />
              </ProtectedRoute>
            }
          />
          <Route
            path="/faculty/activities"
            element={
              <ProtectedRoute allowedRoles={['FACULTY']}>
                <FacultyDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/faculty/evaluations"
            element={
              <ProtectedRoute allowedRoles={['FACULTY']}>
                <FacultyDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/faculty/tasks"
            element={
              <ProtectedRoute allowedRoles={['FACULTY', 'ADMIN']}>
                <FacultyTaskManager />
              </ProtectedRoute>
            }
          />
          <Route
            path="/faculty/student/:id"
            element={
              <ProtectedRoute allowedRoles={['FACULTY', 'ADMIN']}>
                <FacultyStudentProfile />
              </ProtectedRoute>
            }
          />

          {/* Placement */}
          <Route
            path="/placement/dashboard"
            element={
              <ProtectedRoute allowedRoles={['PLACEMENT_OFFICER']}>
                <PlacementDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/placement/eligible"
            element={
              <ProtectedRoute allowedRoles={['PLACEMENT_OFFICER']}>
                <PlacementDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/placement/comparison"
            element={
              <ProtectedRoute allowedRoles={['PLACEMENT_OFFICER']}>
                <PlacementDashboard />
              </ProtectedRoute>
            }
          />

          {/* Admin */}
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Shared */}
          <Route
            path="/group-discussion"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <GroupDiscussion />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <Reports />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <Notifications />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <Settings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/forum"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <DiscussionForum />
              </ProtectedRoute>
            }
          />
          <Route
            path="/live-interview/schedule"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <LiveInterviewSchedule />
              </ProtectedRoute>
            }
          />
          <Route
            path="/live-interview/room/:sessionId"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'FACULTY', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <LiveInterviewRoom />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
