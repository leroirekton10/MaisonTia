import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Home from './app/Home';
import CollectionsPage from './app/CollectionsPage';
import ProductDetail from './app/ProductDetail';
import ContactPage from './app/ContactPage';
import Header from './components/Header';
import ScrollToTop from './components/ScrollToTop';
import SmoothScroll from './providers/SmoothScroll';

function App() {
  return (
    <Router>
      <ScrollToTop />
      <SmoothScroll>
        <div className="min-h-screen bg-[#030303] text-[#FDFBF7] flex flex-col font-sans selection:bg-[#D4AF37]/30 selection:text-[#FDFBF7]">
          <Header />
          <div className="flex-grow pt-20">
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Home />} />
              <Route path="/collections" element={<CollectionsPage />} />
              <Route path="/product/:id" element={<ProductDetail />} />
              <Route path="/contact" element={<ContactPage />} />
              
              {/* Administration désactivée : l'ancienne authentification se faisait
                  uniquement dans le navigateur et n'était pas sûre. Elle sera
                  remplacée par un CMS avec authentification serveur (V2). */}

              {/* Catch-all fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </div>
      </SmoothScroll>
    </Router>
  );
}

export default App;

