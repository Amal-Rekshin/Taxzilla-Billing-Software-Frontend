import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, authStore } from '../../services/api';
import TaxzillaLoader from '../loading/TaxzillaLoader';

function SignOutPage() {
  const navigate = useNavigate();
  useEffect(() => {
    try {
      authStore.clear();
      api.auth.logout();
      sessionStorage.removeItem('taxzilla_auth');
      sessionStorage.removeItem('taxzilla_auth_user');
      sessionStorage.removeItem('taxzilla_user');
      sessionStorage.removeItem('taxzilla_just_logged_in');
      sessionStorage.removeItem('taxzilla_just_logged_in_owner');
      sessionStorage.removeItem('taxzilla_just_logged_in_developer');
      sessionStorage.removeItem('taxzilla_just_logged_in_superadmin');
      sessionStorage.removeItem('taxzilla_just_logged_in_admin');
      sessionStorage.removeItem('taxzilla_last_page');
      localStorage.removeItem('taxzilla_last_page');
    } catch (e) {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: { loggedOut: true } }));
    }
    const timer = setTimeout(() => {
      navigate('/login', { replace: true });
    }, 150);
    return () => clearTimeout(timer);
  }, [navigate]);

  return <TaxzillaLoader message="Signing out..." fullScreen={true} />;
}

export default SignOutPage;
