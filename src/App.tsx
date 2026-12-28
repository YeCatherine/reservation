import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import NotFound from './pages/NotFound';
import BookPage from './pages/BookPage';
import AssistantPage from './pages/AssistantPage.tsx';
import SchedulePage from './pages/SchedulePage';
import ErrorBoundary from './components/ui/ErrorHandler.tsx';
import LayoutWrapper from './components/ui/LayoutWrapper.tsx';
import './App.css';

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <LayoutWrapper>
          <Routes>
            <Route path="/book" element={<BookPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/schedule" element={<SchedulePage />} />
            <Route path="/" element={<Navigate to="/book" replace />} />
            {/* Addresses of the first version's pages. */}
            <Route path="/login" element={<Navigate to="/book" replace />} />
            <Route path="/client" element={<Navigate to="/book" replace />} />
            <Route
              path="/provider"
              element={<Navigate to="/schedule" replace />}
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </LayoutWrapper>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
