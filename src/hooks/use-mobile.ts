"use client";

import * as React from "react";

const MOBILE_BREAKPOINT = 768;

/** What the server thinks the screen is, from the request (core/http/phone.ts). */
const Guess = React.createContext(false);

/** So that a phone draws the phone's page from the start, and not the computer's first. */
export function PhoneGuess({ phone, children }: { phone: boolean; children: React.ReactNode }) {
  return React.createElement(Guess.Provider, { value: phone }, children);
}

const onChange = (tell: () => void) => {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
  mql.addEventListener("change", tell);
  return () => mql.removeEventListener("change", tell);
};

/** Whether the screen is as narrow as a phone. A wrong guess is put right after the first draw. */
export function useIsMobile() {
  const guess = React.useContext(Guess);
  return React.useSyncExternalStore(
    onChange,
    () => window.innerWidth < MOBILE_BREAKPOINT,
    () => guess,
  );
}
