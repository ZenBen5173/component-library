"use client";

import * as React from "react";

const MOBILE_BREAKPOINT = 768;

/** What the server thinks the screen is, from the request (core/http/phone.ts). */
const Guess = React.createContext(false);

/** So that a phone draws the phone's page from the start, and not the computer's first. */
export function PhoneGuess({ phone, children }: { phone: boolean; children: React.ReactNode }) {
  return React.createElement(Guess.Provider, { value: phone }, children);
}

// Kept, and not read from the window each time: reading its width makes the browser lay the page out first.
let narrow: boolean | undefined;
const query = () => window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
const onChange = (tell: () => void) => {
  const mql = query();
  const changed = () => {
    narrow = mql.matches;
    tell();
  };
  changed();
  mql.addEventListener("change", changed);
  return () => mql.removeEventListener("change", changed);
};

/** Whether the screen is as narrow as a phone. A wrong guess is put right after the first draw. */
export function useIsMobile() {
  const guess = React.useContext(Guess);
  return React.useSyncExternalStore(
    onChange,
    () => (narrow ??= query().matches),
    () => guess,
  );
}
