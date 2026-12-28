import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

export type FeedMode = 'cards' | 'list';

type ToggleHandler = () => void;

type FeedModeContextValue = {
  mode: FeedMode;
  setMode: React.Dispatch<React.SetStateAction<FeedMode>>;
  toggleMode: () => void;
  registerToggleHandler: (handler: ToggleHandler | null) => () => void;
};

const FeedModeContext = createContext<FeedModeContextValue | null>(null);

export function FeedModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<FeedMode>('cards');
  const toggleHandlerRef = useRef<ToggleHandler | null>(null);

  const registerToggleHandler = useCallback((handler: ToggleHandler | null) => {
    toggleHandlerRef.current = handler;
    return () => {
      if (toggleHandlerRef.current === handler) {
        toggleHandlerRef.current = null;
      }
    };
  }, []);

  const toggleMode = useCallback(() => {
    const handler = toggleHandlerRef.current;
    if (handler) {
      handler();
      return;
    }
    setMode((previous) => (previous === 'cards' ? 'list' : 'cards'));
  }, []);

  const value = useMemo(
    () => ({ mode, setMode, toggleMode, registerToggleHandler }),
    [mode, toggleMode, registerToggleHandler]
  );

  return <FeedModeContext.Provider value={value}>{children}</FeedModeContext.Provider>;
}

export function useFeedMode() {
  const context = useContext(FeedModeContext);
  if (!context) {
    throw new Error('useFeedMode must be used within FeedModeProvider');
  }
  return context;
}
