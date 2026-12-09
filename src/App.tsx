/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { UserDashboard } from './components/UserDashboard';
import { AdminDashboard } from './components/AdminDashboard';

function AppShell() {
  const { authReady, firebaseUser, profile, isAdmin, logout } = useAuth();
  const [workspaceMode, setWorkspaceMode] = useState<'user' | 'admin'>('user');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0B0F17] flex items-center justify-center px-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#1B315E] dark:border-[#C69749] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#575B66] dark:text-[#A6AEBE]">
            Loading Media Booster workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <LandingPage />;
  }

  if (profile.status === 'suspended') {
    return (
      <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0B0F17] flex items-center justify-center px-6">
        <div className="max-w-md w-full bg-white dark:bg-[#121824] border border-[#E2DDD2] dark:border-[#242E42] rounded-lg p-7 text-center space-y-3">
          <h2 className="text-xl font-bold text-[#181A1F] dark:text-[#F4F1EA]">
            Account Suspended
          </h2>
          <p className="text-xs text-[#575B66] dark:text-[#A6AEBE]">
            Your Media Booster account is currently suspended. Contact platform support for review.
          </p>
          <button
            type="button"
            onClick={logout}
            className="px-5 py-2 rounded-md bg-[#1B315E] hover:bg-[#142547] dark:bg-[#C69749] dark:hover:bg-[#B38438] text-white dark:text-[#0B0F17] text-xs font-semibold transition-colors"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (isAdmin && workspaceMode === 'admin') {
    return <AdminDashboard onSwitchToUser={() => setWorkspaceMode('user')} />;
  }

  return (
    <UserDashboard
      onSwitchToAdmin={isAdmin ? () => setWorkspaceMode('admin') : undefined}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
