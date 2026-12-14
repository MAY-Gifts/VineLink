/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';

import { LandingPage } from './pages/LandingPage';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';

import { DashboardOverview } from './pages/app/DashboardOverview';
import { SendSMS } from './pages/app/SendSMS';
import { Campaigns } from './pages/app/Campaigns';
import { Contacts } from './pages/app/Contacts';
import { ContactGroups } from './pages/app/ContactGroups';
import { Programmes } from './pages/app/Programmes';
import { Reports } from './pages/app/Reports';
import { Wallet } from './pages/app/Wallet';
import { ScheduledMessages } from './pages/app/ScheduledMessages';
import { Administration } from './pages/app/Administration';
import { Settings } from './pages/app/Settings';

const RecoveryRedirectGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isPasswordRecovery } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (isPasswordRecovery && location.pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true });
    }
  }, [isPasswordRecovery, location.pathname, navigate]);

  return <>{children}</>;
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppProvider>
          <RecoveryRedirectGuard>
            <Routes>
              {/* Public Landing & Auth Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Authenticated Administrator Workspace */}
              <Route
                path="/app"
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardOverview />} />
                <Route path="send" element={<SendSMS />} />
                <Route path="campaigns" element={<Campaigns />} />
                <Route path="contacts" element={<Contacts />} />
                <Route path="contact-groups" element={<ContactGroups />} />
                <Route path="programmes" element={<Programmes />} />
                <Route path="reports" element={<Reports />} />
                <Route path="wallet" element={<Wallet />} />
                <Route path="scheduled" element={<ScheduledMessages />} />
                <Route path="administration" element={<Administration />} />
                <Route path="settings" element={<Settings />} />
                <Route path="transactions" element={<Navigate to="/app/wallet" replace />} />
              </Route>

              {/* Fallback redirect */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RecoveryRedirectGuard>
        </AppProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
