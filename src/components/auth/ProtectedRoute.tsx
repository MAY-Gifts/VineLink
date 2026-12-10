import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F5EB] text-[#292D25]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-[#3F5135] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-medium text-[#74796D]">
            Loading VineLink — RCCG True Vine Assembly...
          </p>
        </div>
      </div>
    );
  }

  if (!user || !user.isActive) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};
