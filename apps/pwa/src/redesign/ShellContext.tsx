// What the whole app shares about its frame: which tabs apply, the sign out action, and a banner
// (ambulance alert, demo bar). App provides it once, so no screen has to pass these down.
import { createContext, useContext } from 'react';
import type { NavTab } from './Shell';

export interface ShellContextValue {
  tabs?: NavTab[];
  onSignOut?: (() => void) | null;
  banner?: React.ReactNode;
  /** Initials of the signed-in person, shown top right. */
  user?: string;
}

const Ctx = createContext<ShellContextValue>({});
export const ShellProvider = Ctx.Provider;
export const useShellContext = () => useContext(Ctx);
