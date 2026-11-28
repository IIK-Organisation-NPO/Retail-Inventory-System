// src/App.jsx
import AppRoutes from './routes/AppRoutes';
import ReloadPrompt from './components/common/ReloadPrompt';
import OfflineStatus from './components/common/OfflineStatus';

function App() {
  return (
    <div className="App">
      <AppRoutes />
      <ReloadPrompt />
      <OfflineStatus />
    </div>
  );
}

export default App;
