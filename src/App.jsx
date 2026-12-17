// src/App.jsx
import AppRoutes from './routes/AppRoutes';
import ReloadPrompt from './components/common/ReloadPrompt';
import ConfirmationProvider from './components/common/ConfirmationProvider';

const DASHBOARDS = {
  ADMIN: '/admin/dashboard',
  STAFF: '/staff/dashboard',
  OWNER: '/store-owner/dashboard',
  SUPPLIER: '/supplier/dashboard',
};

// First part of the URL -> the only role allowed there
const SECTIONS = {
  admin: 'ADMIN',
  staff: 'STAFF',
  'store-owner': 'OWNER',
  supplier: 'SUPPLIER',
};

// Returns the signed-in role, or null if there is no valid token
function getSessionRole() {
  const token = localStorage.getItem('token');
  if (!token) return null;

  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(base64));
    if (exp && exp * 1000 < Date.now()) {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      return null;
    }
  } catch {
    return null;
  }

  const role = (localStorage.getItem('role') || '').toUpperCase();
  return DASHBOARDS[role] ? role : 'OWNER';
}

function guardRoute() {
  const path = window.location.pathname;
  const section = path.split('/')[1];
  const requiredRole = SECTIONS[section];
  const role = getSessionRole();

  // LOG-003: no session, so protected pages go to Login (Back button or pasted URL)
  if (!role) {
    if (requiredRole) window.location.replace('/login');
    return;
  }

  // LOG-002: a signed-in user who reopens the platform lands on their dashboard
  const isEntryPage = path === '/' || section === 'login';

  // LOG-005: a user cannot open another role's pages
  if (isEntryPage || (requiredRole && requiredRole !== role)) {
    window.location.replace(DASHBOARDS[role]);
  }
}

// Runs on page load, on Back/Forward, and when a cached page is restored
guardRoute();
window.addEventListener('popstate', guardRoute);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) guardRoute();
});

function App() {
  return (
    <div className="App">
      <ConfirmationProvider>
        <AppRoutes />
      </ConfirmationProvider>
      <ReloadPrompt />
    </div>
  );
}

export default App;