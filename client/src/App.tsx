import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { PwaProvider } from '@/contexts/PwaContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { InstallAppSheet } from '@/components/shared/InstallAppPrompt';
import { AppRouter } from '@/routes/AppRouter';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppShellRoot() {
  const { theme } = useTheme();
  return (
    <PwaProvider>
      <AuthProvider>
        <AppRouter />
        <InstallAppSheet />
        <Toaster theme={theme} position="top-right" richColors closeButton />
      </AuthProvider>
    </PwaProvider>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AppShellRoot />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
