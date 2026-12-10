import { createContext, useContext, useState, type ReactNode } from "react";
import { readSession, saveSession, type Session } from "./api";
const Context = createContext<{
  session: Session | null;
  setSession: (value: Session | null) => void;
}>({ session: null, setSession: () => {} });
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, update] = useState(readSession);
  function setSession(value: Session | null) {
    saveSession(value);
    update(value);
  }
  return (
    <Context.Provider value={{ session, setSession }}>
      {children}
    </Context.Provider>
  );
}
export const useSession = () => useContext(Context);
