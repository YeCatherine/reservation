import React from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import ProviderPage from './pages/ProviderPage';
import ClientPage from './pages/ClientPage';
import NotFound from './pages/NotFound';
import BookPage from './pages/BookPage';
import AssistantPage from './pages/AssistantPage.tsx';
import SchedulePage from './pages/SchedulePage';
import Login from './components/Auth/Login.tsx';
import LayoutWrapper from './components/ui/LayoutWrapper.tsx';
import './App.css';

import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Providers, {
  LegacyDataProviders,
} from './components/ui/AppProviders.tsx';

const App: React.FC = () => {
  return (
    <Providers>
      <LayoutWrapper>
        <Routes>
          <Route path="/" element={<Navigate to="/login" />} />
          <Route
            element={
              <LegacyDataProviders>
                <Outlet />
              </LegacyDataProviders>
            }
          >
            <Route path="/provider" element={<ProviderPage />} />
            <Route path="/client" element={<ClientPage />} />
          </Route>
          <Route path="/book" element={<BookPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/schedule" element={<SchedulePage />} />
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <ToastContainer autoClose={500} />
      </LayoutWrapper>
    </Providers>
  );
};

export default App;
