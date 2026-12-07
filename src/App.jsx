// src/App.jsx
import AppRoutes from './routes/AppRoutes';
import ReloadPrompt from './components/common/ReloadPrompt';
import ConfirmationProvider from './components/common/ConfirmationProvider';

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
