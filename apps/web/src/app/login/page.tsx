'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthScreen } from '@/components/auth/auth-screen';
import { saveActiveUserSession, type FinanceUser } from '@/lib/supabase/client';

const THEME_KEY = 'financeflow_v3_theme';

export default function LoginPage() {
  const router = useRouter();
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(THEME_KEY);
    const prefersDark = savedTheme ? savedTheme === 'dark' : true;
    setIsDark(prefersDark);
    document.documentElement.classList.toggle('dark', prefersDark);
  }, []);

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    window.localStorage.setItem(THEME_KEY, nextDark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', nextDark);
  };

  const handleAuthenticated = (user: FinanceUser) => {
    saveActiveUserSession(user);
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('next') || '/';
    // Solo rutas internas: evita redirecciones abiertas hacia otros dominios (`//`, `https://`).
    const nextPath = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/';
    router.replace(nextPath);
    router.refresh();
  };

  return (
    <AuthScreen
      onAuthenticated={handleAuthenticated}
      isDark={isDark}
      onToggleTheme={handleToggleTheme}
    />
  );
}
