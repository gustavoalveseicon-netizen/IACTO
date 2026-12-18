import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App.jsx';
import { AutenticacaoProvider } from './app/autenticacao/AutenticacaoProvider.jsx';
import { TemaProvider } from './app/tema/TemaProvider.jsx';
import './styles/global.css';
import './app/tema/estilos/tema-escuro.css';
import './app/tema/estilos/basico.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AutenticacaoProvider>
      <TemaProvider>
        <App />
      </TemaProvider>
    </AutenticacaoProvider>
  </React.StrictMode>,
);
