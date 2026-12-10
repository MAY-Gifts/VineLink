import React from 'react';
import { Navigate } from 'react-router-dom';

export const Settings: React.FC = () => {
  return <Navigate to="/app/administration" replace />;
};
