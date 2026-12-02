import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function AdminRoute({ children }) {
  const { token, user } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  if (!user || !['staff', 'admin'].includes(user.role)) return <Navigate to="/products" replace />;
  return children;
}
